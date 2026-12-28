# Call Bloodprint from Blood or Wasm

The [core package](../core/) owns the JSON decoder and policy. It requests no host capabilities. The CLI reads local facts separately. The Wasm export accepts only the [v1 action object](contract.md).

## Assess a request in Blood

In a Blood 0.0.26 workspace, add `core` as a member. Declare `Dep { name: "bloodprint", caps: [] }` in the consuming package. See the [CLI manifest](../cli/package.blood) for a working example.

```blood
let request = r#"{"version":1,"action":"login","browser":"Safari"}"#
let .Some(report) = bloodprint.assess(request) else { return 2 }
```

The function returns `Option<str>`. A valid input yields a single JSON report without a newline. Reject the request on `.None`. The example assumes a caller that returns a process exit code.

## Compare an independent limit

Only call `bloodprint.assess_with_limit` after your verifier checks the source, validity period, revocation status and scope of a delegation. Bind it to the principal, agent, payee and exact payment request. Supply the host clock in Unix seconds. Keep the verifier and its secrets outside the client.

The following example uses a synthetic ceiling and clock. The host has independently established a USD 500.00 ceiling. The agent requests USD 750.00.

```blood
let request = r#"{"version":1,"action":"payment","currency":"USD","amount_minor":75000}"#
let limit = bloodprint.VerifiedLimit {
    currency: "USD", limit_minor: 50000, expires_at: 100,
}
let .Some(report) = bloodprint.assess_with_limit(request, limit, 99) else { return 2 }
```

Expect `require_approval`, `verified_limit_exceeded` and `substantiated.limit_minor` equal to 50000. At time 100, expect `limit_expired` and `limit_unsubstantiated` with an empty `substantiated` object. A currency mismatch also excludes the ceiling. A zero clock, out-of-range ceiling or login returns `.None`.

Bloodprint trusts the host to construct `VerifiedLimit` correctly. The type has no JSON decoder. Never populate it from a request body or a client report. If verification fails, use the claims-only function or reject the request.

## Run the same policy in a Worker

Put Clang and `wasm-ld` on your path. On Apple silicon with Homebrew LLVM 22 and LLD 22, use the following path.

```sh
export PATH=/opt/homebrew/opt/lld@22/bin:/opt/homebrew/opt/llvm@22/bin:$PATH
```

Build the portable module from the workspace root.

```sh
mkdir -p build
blood build bpwasm --target wasm32-unknown-unknown --emit cdylib -o build/bloodprint.wasm
```

Load the resulting file as a compiled Wasm module. The module requires no imports. The host handles transport and memory. The Blood export handles validation and assessment.

```text
bloodprint_assess_v1(input_ptr: i32, input_len: i32, output_ptr: i32, output_capacity: i32) -> i32
```

1. Limit the raw request to 4096 bytes. Preserve duplicate keys by passing the original UTF-8 bytes.
2. Instantiate the module with empty imports. Call `__wasm_call_ctors()` once per instance.
3. Call `blood_alloc(4096, 16)` twice for disjoint input and output buffers. Treat pointers as unsigned offsets. Reject zero.
4. Copy the request into the input buffer in exported `memory`. Pass its actual byte count and an output capacity of 4096.
5. Call `bloodprint_assess_v1` synchronously. Refresh memory views after calls because the memory may grow.
6. For a result from 1 through 4096, copy exactly that many output bytes. The report has no terminator.
7. Release each successful allocation with `blood_free(pointer, 4096)` after copying the result, including on ordinary errors.

Zero means invalid input or insufficient space. Discard the output on zero, an unexpected length or a trap. After a trap, discard the instance. Never share live buffers across concurrent requests.

Compare both [example inputs](../fixtures/) against their matching `.report.json` files as JSON values. An empty object must return zero. Ignore client-supplied reports and run the assessment inside your own trust boundary.
