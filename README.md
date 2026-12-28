# Bloodprint

[![MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE-MIT)
[![Apache 2.0](https://img.shields.io/badge/license-Apache--2.0-blue)](LICENSE-APACHE)

Bloodprint explains the evidence behind a login or payment. It runs offline as a Blood library, a native CLI or a WebAssembly module. The client needs no JavaScript, account or network access.

An agent asks to spend **75000 USD minor units** ($750.00). It reports a spending limit of **50000** ($500.00). Bloodprint recommends `require_approval` and explains both gaps.

- `claimed_limit_exceeded` means the request exceeds even the agent’s own stated limit.
- `limit_unsubstantiated` means no independent source confirmed the limit.

Raising the claim to 100000 removes the first reason. Approval still applies.

## Try the examples

Install [Blood 0.0.26](https://github.com/anomalyco/blood/releases/tag/v0.0.26) and Clang 16 or later. Keep the compiler beside its matching `std-store`. Run these commands from the repository root on macOS or Linux.

```sh
mkdir -p build
blood build bpcli.main -o build/bloodprint
build/bloodprint observe
build/bloodprint assess < fixtures/payment.json
build/bloodprint assess < fixtures/login.json
```

1. Inspect the [local observations](docs/contract.md#observe-the-local-process) for this process.
2. Compare the payment result with the [approval report](fixtures/payment.report.json).
3. Check the [login report](fixtures/login.report.json) for `challenge`. A browser name and device description cannot authenticate the person or agent behind the request.

**Exit status 0 means the CLI printed a result.** Bloodprint never authorizes a login, moves money or identifies a human. Your application owns verification, approval and enforcement.

## Integrate Bloodprint

- [JSON v1 and reason codes](docs/contract.md) cover the CLI, input limits and evidence sources.
- [Blood and Wasm integration](docs/integration.md) shows how to call the same policy from a native application or Worker.
- [Example inputs and expected reports](fixtures/) give you a small conformance set.

The client sends no telemetry and generates no tracking ID. Reports repeat the labels you supply. Keep account identifiers, tokens and personal details out of those fields.

## Check a change

Use Python 3.9 or later for the CLI checks. The Blood tests cover the library, CLI behavior and export boundary.

```sh
blood check
blood lint
blood test --timeout 15
mkdir -p build
blood build bpcli.main -o build/bloodprint
python3 tests/conformance.py
```

## License

You may use Bloodprint under either the [MIT License](LICENSE-MIT) or the [Apache License, Version 2.0](LICENSE-APACHE), at your choice.

SPDX-License-Identifier: MIT OR Apache-2.0
