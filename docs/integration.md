# Integrate Open-Source Bloodprint (Blood, WebAssembly, and Browser Collector)

The [`core`](../core/) package has zero external dependencies and requests zero host capabilities.

## 1. Call from Blood

```blood
let request = r#"{"version":3,"browser":{"user_agent":"Claude-Code/1.5"},"network":{"signature_agent":"Claude-Code","signature_verified":true}}"#
let .Some(report) = bloodprint.identify_v3(request) else { return 2 }
```

## 2. Build & Call from WebAssembly

```sh
export PATH=/opt/homebrew/opt/lld@22/bin:/opt/homebrew/opt/llvm@22/bin:$PATH
mkdir -p build
blood build bpwasm --release --opt=s --target wasm32-unknown-unknown --emit cdylib -o build/bloodprint.wasm
```

Exported C-ABI signature:

```text
bloodprint_identify_v3(input_ptr: i32, input_len: i32, output_ptr: i32, output_capacity: i32) -> i32
```

1. Allocate two disjoint 65536-byte scratch buffers via `blood_alloc(65536, 16)`.
2. Write up to 65536 bytes of UTF-8 JSON (`{"version":3,...}`) into `input_ptr`.
3. Call `bloodprint_identify_v3(input_ptr, input_len, output_ptr, 65536)`.
4. Read `n` bytes (`1..=65536`) from `output_ptr` as UTF-8 JSON. Zero means invalid input or insufficient output space.
5. Free both buffers with `blood_free(ptr, 65536)`.

## 3. TypeScript SDK & Non-Blocking Browser Collector

Install `@hematype/bloodprint` or load the pre-warmed CDN bundle (`https://bloodprint.dev/bp.js`, rolling v3 `https://bloodprint.dev/bp/v3.js`, or immutable `https://bloodprint.dev/bp/v3.0.0.js`):

```html
<link rel="preconnect" href="https://bloodprint.dev" crossorigin>
<script async src="https://bloodprint.dev/bp.js"></script>
```

```ts
import { bp } from "@hematype/bloodprint";

// Pre-warm static probes on idle, then collect + seal in one call at login or checkout:
const { sealed_token } = await bp.seal({ event_type: "login" });

// Or collect raw signals locally to feed into your own bloodprint.wasm module:
const { payload } = await bp.collect({ event_type: "identify" });
```

Static hardware and graphics probes run once per page load with frame-yielding between heavy steps so `bp.collect()` and `bp.seal()` do not stall page rendering or form input. Zero device-ID hashing, classification, or scoring runs in JavaScript.

On your server (Node 20+, Cloudflare Workers, Deno, Bun), use `@hematype/bloodprint/server`:

```ts
import { Bloodprint, verifyWebhookSignature } from "@hematype/bloodprint/server";

const client = new Bloodprint({ apiKey: process.env.BLOODPRINT_API_KEY! });
const report = await client.evaluate({ sealed_token, event_type: "login" });
```

## 4. First-Party Proxy on Cloudflare Workers

To keep collection on your own origin without losing edge TLS, mTLS, RTT, or country telemetry, mount `@hematype/bloodprint/cloudflare` in front of your app:

```ts
import { createBloodprintProxy } from "@hematype/bloodprint/cloudflare";

const proxy = createBloodprintProxy({
  proxyKeyId: env.BLOODPRINT_PROXY_KEY_ID,
  proxySecret: env.BLOODPRINT_PROXY_SECRET,
  prefix: "/_bp",
});
```

Requests to `/_bp/bp.js` stream the collector from Bloodprint, and requests to `/_bp/collect` attach an HMAC-SHA256 `X-Bloodprint-Edge` header before forwarding to Bloodprint Cloud.
