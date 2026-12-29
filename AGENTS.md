# Bloodprint (Open Core)

Read `../AGENTS.md` for Hematype's organization rules, naming policy, and the
strict open-core vs. Bloodprint Cloud boundary.

## Scope & boundary

This repository is **public (MIT OR Apache-2.0)**. It owns:
- `core/`: Blood 0.0.26 local cookieless `device_id` + 6 component buckets (`fingerprint.blood`), open v2 signal schema (`signals.blood`), and baseline public bot/crawler/AI agent classification (`classifier.blood`).
- `cli/` & `wasm/`: Native CLI (`bpcli.main`) and standalone zero-import Wasm module (`bpwasm`).
- `sdk/`: `@hematype/bloodprint` — slim browser collector (`src/index.ts`, `src/probes.ts`, `src/behavior.ts`), typed server client (`src/server.ts`), and signed first-party Cloudflare Workers proxy (`src/cloudflare.ts`).

**Do NOT put in this repository:**
- Risk scores, numeric weights, decision thresholds, or policy decisioning.
- Proprietary rotating anti-stealth browser probes, stealth-driver evasion checklists (`Patchright`, `Camoufox`, `Nodriver`), or VLM/APP-scam behavioral verdict heuristics. Those belong exclusively in `../platform/collector/` and `../platform/engine-blood/`.
- "Hematype Cloud" copy — always refer to the hosted service as **Bloodprint Cloud**.

## Verification before commit or publish

```sh
blood check && blood lint && blood test --timeout 15
mkdir -p build
blood build bpcli.main --release -o build/bloodprint
python3 tests/conformance.py
export PATH=/opt/homebrew/opt/lld@22/bin:/opt/homebrew/opt/llvm@22/bin:$PATH
blood build bpwasm --release --opt=s --target wasm32-unknown-unknown --emit cdylib -o build/bloodprint.wasm
cd sdk && npm run typecheck && npm run build && npm test
```

Ensure `blood lint` reports `0 lint findings`, conformance passes, and `sdk/dist/` builds cleanly before publishing `@hematype/bloodprint`.
