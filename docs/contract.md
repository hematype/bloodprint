# Bloodprint JSON v1

Use `observe` to inspect the local process. Use `assess` to explain an action. Both commands run offline and print one JSON line on success. Treat any report you receive from elsewhere as an unsigned claim.

## Observe the local process

```sh
build/bloodprint observe
```

One run on an Apple silicon Mac with redirected streams produced this report.

```json
{"version":1,"observed":{"os":"macos","arch":"aarch64","terminal":{"stdin":false,"stdout":false,"stderr":false}},"claimed":{},"unknown":["browser","agent","harness"]}
```

- `os` names the build target. `arch` names the CPU architecture the OS reports to the process. An unrecognized architecture appears in `unknown` instead.
- Each `terminal` flag says whether that stream connects to a terminal. Redirected streams can belong to people, scripts or agents.
- The command reads no standard input or environment variables. It cannot identify a physical device, browser, agent or harness.

An observation has no action. Passing it directly to `assess` fails. If you send a local fact to another process, treat it there as a claim.

## Assess one action

Pass one UTF-8 JSON object of at most 4096 bytes on standard input. Whitespace counts toward the limit. Reject unknown keys, duplicate keys, extra documents and unsupported versions. For optional fields, omission and JSON `null` both mean unknown.

```sh
build/bloodprint assess < fixtures/payment.json
```

```json
{
  "version": 1,
  "action": "payment",
  "amount_minor": 75000,
  "currency": "USD",
  "claimed_limit_minor": 50000,
  "device": "server",
  "agent": "purchasing-agent",
  "harness": "build-runner"
}
```

| Field | Accepted value |
| --- | --- |
| `version` | Integer `1` |
| `action` | `login` or `payment` |
| `amount_minor` | Required for payment. Integer from 1 through 9007199254740991 in the currency’s minor units. |
| `currency` | Required for payment. Three uppercase ASCII letters. The host must check that the currency exists. |
| `claimed_limit_minor` | Optional payment ceiling in the same units. Integer from 0 through 9007199254740991. |
| `device`, `browser` | Optional device class and browser family labels, such as `phone` and `Safari`. |
| `agent`, `harness` | Optional agent and execution environment labels. |
| `webdriver` | Optional boolean claim about browser automation. A false value gives no assurance of human control. |

Use 1 to 32 ASCII letters, digits, periods, underscores or hyphens per label. Omit all payment values for login.

```sh
printf '%s\n' '{"version":1,"action":"login","browser":"Safari","webdriver":true}' | build/bloodprint assess
```

Expect `challenge` with `login_unsubstantiated` and `webdriver_declared`. Bloodprint does not inspect a browser or infer who operates it.

## Read a report

Every report has `version: 1`, `advisory: true`, the requested action, a decision and an array of reason codes. Payments also echo the requested amount and currency. These describe the input only.

- `claimed` contains the supplied labels, WebDriver flag and any claimed ceiling as `limit_minor`.
- `unknown` lists missing client details and, for payments, any missing independent ceiling as `verified_limit_minor`.
- `substantiated` is empty for the CLI and Wasm. Only a [trusted Blood caller](integration.md#compare-an-independent-limit) can supply an external ceiling.

Every payment requires approval. Every login requires a challenge. Reason codes explain the evidence available for that recommendation. Match codes by value and ignore their order.

| Stable v1 code | Meaning |
| --- | --- |
| `claimed_limit_exceeded` | The amount exceeds the caller’s stated ceiling. |
| `limit_unsubstantiated` | No usable external ceiling applies. |
| `login_unsubstantiated` | The report contains no proof of authentication. |
| `agent_context_declared` | The caller named an agent or harness. |
| `webdriver_declared` | The caller reported WebDriver activity. |
| `limit_expired` | The host clock reached or passed the external ceiling’s expiry. |
| `currency_mismatch` | The external ceiling uses another currency. |
| `verified_limit_exceeded` | The amount exceeds the ceiling from the host verifier. |
| `within_verified_limit` | The amount is at or below that ceiling. Approval still applies. |

## Handle errors

Exit code 2 means invalid input or usage. Exit code 1 means an I/O error. Discard output after any error. On success, exit code 0 means only that the command completed. Never interpret an error, absent report or unknown decision as permission.
