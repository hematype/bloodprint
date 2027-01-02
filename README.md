# Bloodprint

[![MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE-MIT)
[![Apache 2.0](https://img.shields.io/badge/license-Apache--2.0-blue)](LICENSE-APACHE)

**Sub-millisecond open-source cookieless Device ID, Public Bot/Crawler/AI Agent Detection, and Open Signal Standard — written in [Blood](https://blood-lang.org/), compiled to native and zero-import WebAssembly.**

Bloodprint is the open-source identification and signal engine behind [bloodprint.dev](https://bloodprint.dev/):

1. **Local Cookieless Device ID (L2)**. Bloodprint uses a pure Blood SHA-256 implementation with zero heap allocations for hashing. The device ID (`dev_`) and event ID (`evt_`) each have a 24-character lowercase Crockford Base32 suffix. The device ID excludes cookies, IP addresses, browser zoom DPR, and DST-sensitive timezone offsets. Reports include an optional mTLS `credential_id` and six drift-tolerant buckets (`hardware`, `graphics`, `render`, `locale`, `browser`, `network`).
2. **Fast-Path Public Bot, Crawler & Major AI Agent Detection (L3)** — Deterministic classification for browsers, OS, search/social crawlers (`Googlebot`, `Bingbot`, `Applebot`, `TelegramBot`, `Slackbot`), standard headless frameworks (`Playwright`, `Puppeteer`, `Selenium`, `HeadlessChrome`, `curl`), cloud browser infrastructure (`Browserbase`, `AWS AgentCore`), and major self-identifying AI agents (`ChatGPT Agent` / `Signature-Agent: https://chatgpt.com`, `Skydive`, `Codex`, `Claude Agent`, `Claude Code`, `Claude Desktop`, `Google Agent`, `Project Mariner`, `Grok Bot`, `Perplexity-User`, `MistralAI-User`, `Meta ExternalFetcher`, `Amazonbot`, `Foil AAP`). Clearly separates `verified` cryptographic signatures from `claimed`, `inferred`, and `spoofed` verification statuses.
3. **Non-Punitive Baseline Integrity Observations** — Separates `restricted` privacy randomization (e.g. Brave canvas noise) and `software_rendering` from deterministic mismatches (`ua_platform_mismatch`, `worker_navigator_mismatch`, `iframe_navigator_mismatch`, `timezone_geo_mismatch`).
4. **Open Signal Schema & TypeScript SDK (`@hematype/bloodprint@3.3.0`)** — [`sdk/`](sdk/) ships a slim (~4.3 KB Brotli), non-blocking, zero-dependency browser collector (`bp.warm()`, `bp.collect()`, `bp.seal()`) with idle pre-warming, frame-yielding, WebGL extension/precision probes, and basic passive interaction summaries (zero PII/key values); a typed server client (`@hematype/bloodprint/server`); and a signed Cloudflare Workers first-party proxy connector (`@hematype/bloodprint/cloudflare`). Hosted `https://bloodprint.dev/bp.js` (~7.6 KB Brotli) extends the open collector with Bloodprint Cloud's rotating anti-stealth and computer-use behavioral telemetry. Zero classification or scoring logic runs in the browser.

> **Looking for server-side L4/L5 risk scoring, calibrated decision confidence, stealth/computer-use/APP-scam detection, fuzzy cross-session device persistence, custom per-event rules, selective Day-31 shadow-to-enforce rule ramps, cryptographic AI agent mandates (Stripe SPT, Google AP2, Visa TAP, Mastercard Agent Pay), opt-in Commercial & 314(b) Network Intelligence (Consortium) pools, and conditional signed webhooks?** Those proprietary server-side capabilities are hosted on [Bloodprint Cloud](https://bloodprint.dev/pricing/) so scoring weights and anti-evasion heuristics stay protected server-side.

## Quick start (TypeScript SDK & CDN)

```sh
npm install @hematype/bloodprint
```

Browser (one-line sealed token):

```ts
import { bp } from "@hematype/bloodprint";

const { sealed_token } = await bp.seal({ event_type: "login" });
```

Or drop the pre-warmed CDN bundle into HTML:

```html
<link rel="preconnect" href="https://bloodprint.dev" crossorigin>
<script async src="https://bloodprint.dev/bp.js"></script>
```

Server (Node 20+, Cloudflare Workers, Deno, Bun):

```ts
import { Bloodprint } from "@hematype/bloodprint/server";

// Store your live secret key (bp_sk_live_…) in the server environment.
const bloodprint = new Bloodprint({ apiKey: process.env.BLOODPRINT_API_KEY! });
const result = await bloodprint.evaluate({ sealed_token, event_type: "login" });
console.log(result.device.device_id, result.event_id, result.device.persistence);
```

First-party Cloudflare Workers proxy (same-origin `/_bp/bp.js` + signed `X-Bloodprint-Edge` forwarding):

```ts
import { createBloodprintProxy } from "@hematype/bloodprint/cloudflare";

const proxy = createBloodprintProxy({
  proxyKeyId: env.BLOODPRINT_PROXY_KEY_ID,
  proxySecret: env.BLOODPRINT_PROXY_SECRET,
  prefix: "/_bp",
});
```

## Quick start (CLI & Benchmark)

Requires [Blood 0.0.26](https://github.com/anomalyco/blood/releases/tag/v0.0.26) and Clang 16+.

```sh
mkdir -p build
blood build bpcli.main --release -o build/bloodprint

# Run 1,000 in-process v3 identifications
build/bloodprint bench

# Identify a JSON v3 signal payload
build/bloodprint identify < fixtures/identify-agent.json

# Inspect local process environment
build/bloodprint observe
```

## Build standalone WebAssembly (zero imports)

```sh
export PATH=/opt/homebrew/opt/lld@22/bin:/opt/homebrew/opt/llvm@22/bin:$PATH
blood build bpwasm --release --opt=s --target wasm32-unknown-unknown --emit cdylib -o build/bloodprint.wasm
```

Exports:
- `bloodprint_identify_v3(input_ptr, input_len, output_ptr, output_capacity) -> u32` — Open-source cookieless device ID, 6 component buckets, public bot/crawler/AI agent classification, split `environment` + `network` profiles, and `integrity` summary (up to 64 KiB).

## Verify

```sh
blood check
blood lint
blood test --timeout 15
python3 tests/conformance.py

cd sdk && npm ci && npm run typecheck && npm run build && npm test
```

## License

Dual-licensed under [MIT](LICENSE-MIT) or [Apache-2.0](LICENSE-APACHE), at your option.

SPDX-License-Identifier: MIT OR Apache-2.0
