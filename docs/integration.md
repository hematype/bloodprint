# Integrate Bloodprint Open-Core (Blood, WebAssembly, and Browser Collector)

The [`core`](../core/) package has zero external dependencies and requests zero host capabilities.

## 1. Call from Blood

```blood
let request = r#"{"version":2,"browser":{"user_agent":"Claude-Code/1.5"},"network":{"signature_agent":"Claude-Code","signature_verified":true}}"#
let .Some(report) = bloodprint.identify_v2(request) else { return 2 }
```

## 2. Build & Call from WebAssembly

```sh
export PATH=/opt/homebrew/opt/lld@22/bin:/opt/homebrew/opt/llvm@22/bin:$PATH
mkdir -p build
blood build bpwasm --release --opt=s --target wasm32-unknown-unknown --emit cdylib -o build/bloodprint.wasm
```

Exported C-ABI signature:

```text
bloodprint_identify_v2(input_ptr: i32, input_len: i32, output_ptr: i32, output_capacity: i32) -> i32
```

1. Allocate two disjoint 65536-byte scratch buffers via `blood_alloc(65536, 16)`.
2. Write up to 65536 bytes of UTF-8 JSON (`{"version":2,...}`) into `input_ptr`.
3. Call `bloodprint_identify_v2(input_ptr, input_len, output_ptr, 65536)`.
4. Read `n` bytes (`1..=65536`) from `output_ptr` as UTF-8 JSON. Zero means invalid input or insufficient output space.
5. Free both buffers with `blood_free(ptr, 65536)`.

## 3. Thin Browser Collector

Load [`browser/bloodprint.js`](../browser/bloodprint.js) in the browser to collect raw hardware, WebGL2 capability, canvas geometry/repeatability, audio, batched font metrics, CSS/Intl, Dedicated-Worker, and passive interaction telemetry with zero classification or scoring logic in JavaScript. Feed the collected payload into your local `bloodprint.wasm` module or to the hosted [Bloodprint Cloud API](https://bloodprint.dev/docs/hosted/) (`POST /v1/collect` + `POST /v1/evaluate`).
