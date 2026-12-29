# Bloodprint

[![MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE-MIT)
[![Apache 2.0](https://img.shields.io/badge/license-Apache--2.0-blue)](LICENSE-APACHE)

**Sub-millisecond open-source cookieless Device ID, Public Bot/Crawler/AI Agent Detection, and Open Signal Standard — written in [Blood](https://blood-lang.org/), compiled to native and zero-import WebAssembly.**

Bloodprint is the open-core identification and signal engine behind [bloodprint.dev](https://bloodprint.dev/):

1. **Local Cookieless Device ID (L2)** — Pure-Blood SHA-256 `device_id` (`bp_dev_*`), exact `observation_id`, optional mTLS `credential_id`, and 5 drift-tolerant family buckets (`hardware`, `graphics`, `render`, `locale`, `browser`). Excludes cookies, IP addresses, browser zoom DPR, and DST-sensitive timezone offsets.
2. **Public Bot, Crawler & 2026 AI Agent Detection (L3)** — Fast deterministic classification for browsers, OS, search/preview crawlers (`Googlebot`, `Bingbot`, `Applebot`), standard headless frameworks (`Playwright`, `Puppeteer`, `Selenium`, `HeadlessChrome`, `curl`), and the public 2026 AI Agent Registry (`ChatGPT Agent` / `Signature-Agent: https://chatgpt.com`, `Claude-Agent`, `Claude-User`, `Google-Agent`, `Perplexity-User`, `MistralAI-User`, `Meta ExternalFetcher`, `Amazonbot`, `Browserbase`, `Skydive`). Clearly distinguishes `verified` cryptographic signatures from `claimed`, `inferred`, and `spoofed` identities.
3. **Non-Punitive Integrity Observations** — Separates `restricted` privacy randomization (e.g., Brave canvas noise) and `software_rendering` from deterministic mismatches (`ua_platform_mismatch`, `worker_navigator_mismatch`, `timezone_geo_mismatch`).
4. **Open Signal Schema & TypeScript SDK (`@hematype/bloodprint`)** — [`sdk/`](sdk/) ships a non-blocking, zero-dependency browser collector (`bp.warm()`, `bp.collect()`, `bp.seal()`) with idle pre-warming, frame-yielding, and per-page static caching, a typed server client (`@hematype/bloodprint/server`), a signed Cloudflare Workers first-party proxy connector (`@hematype/bloodprint/cloudflare`), and a minified CDN bundle (`https://bloodprint.dev/bp.js`, ~6 kB Brotli) built with `tsdown` and `rolldown`. Zero classification or scoring logic runs in the browser.

> **Looking for server-side L4/L5 risk scoring, stealth/behavioral/scam detection, fuzzy cross-session device persistence, custom per-journey policies, AI agent mandates, 30-day shadow mode, and conditional signed webhooks?** Those proprietary server-side capabilities are hosted on [Hematype / Bloodprint Cloud](https://bloodprint.dev/pricing/) so scoring weights and anti-evasion heuristics stay protected server-side.

## Quick start (TypeScript SDK & CDN)

```sh
npm install @hematype/bloodprint
```

Browser (one-line sealed observation):

```ts
import { bp } from "@hematype/bloodprint";

const { observation_token } = await bp.seal({ action: "login" });
```

Or drop the pre-warmed CDN bundle into HTML:

```html
<link rel="preconnect" href="https://bloodprint.dev" crossorigin>
<script async src="https://bloodprint.dev/bp.js"></script>
```

Server (Node 20+, Cloudflare Workers, Deno, Bun):

```ts
import { Bloodprint } from "@hematype/bloodprint/server";

const bloodprint = new Bloodprint({ apiKey: process.env.BLOODPRINT_API_KEY! });
const result = await bloodprint.evaluate({ observation_token, action: "login" });
```

First-party Cloudflare Workers proxy (same-origin `/_bp/bp.js` + signed `X-Bloodprint-Edge` forwarding):

```ts
import { createBloodprintProxy } from "@hematype/bloodprint/cloudflare";

const proxy = createBloodprintProxy({
  proxyKeyId: env.BLOODPRINT_PROXY_KEY_ID,
  proxySecret: env.BLOODPRINT_PROXY_SECRET,
  mountPath: "/_bp",
});
```

## Quick start (CLI & Benchmark)

Requires [Blood 0.0.26](https://github.com/anomalyco/blood/releases/tag/v0.0.26) and Clang 16+.

```sh
mkdir -p build
blood build bpcli.main --release -o build/bloodprint

# Run 1,000 in-process v2 identifications
build/bloodprint bench

# Identify a JSON v2 signal payload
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
- `bloodprint_identify_v2(input_ptr, input_len, output_ptr, output_capacity) -> u32` — Open-core cookieless device ID, component buckets, public bot/crawler/AI agent classification, and environment integrity (up to 64 KiB).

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
