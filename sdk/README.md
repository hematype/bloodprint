# `@hematype/bloodprint`

Non-blocking browser signal collector, one-line sealed observation helper, and typed server client for [Bloodprint](https://bloodprint.dev).

- **Zero runtime dependencies**
- **Built with `tsdown` + `rolldown`**
- **Idle pre-warming & frame-yielding** so static hardware/graphics probes run once per page load without stalling input or rendering
- **Dual exports**: browser (`@hematype/bloodprint`) and runtime-agnostic server (`@hematype/bloodprint/server` for Node 20+, Cloudflare Workers, Deno, Bun)

## Install

```bash
npm install @hematype/bloodprint
```

Or drop the pre-warmed CDN bundle into HTML:

```html
<link rel="preconnect" href="https://bloodprint.dev" crossorigin>
<script async src="https://bloodprint.dev/bp.js"></script>
```

For rolling v2 caching or exact-version immutable caching with Subresource Integrity (SRI):

```html
<!-- Rolling v2 (1h browser cache, 24h edge, 7d SWR) -->
<script async src="https://bloodprint.dev/bp/v2.js"></script>

<!-- Exact immutable version (1-year cache + SRI) -->
<script
  async
  src="https://bloodprint.dev/bp/v2.2.2.js"
  integrity="sha384-Sxvjxkfgce/96urQGD/Z4UtkX7FaE1CuK1kywFojyUOeyWkCjzMn/n4ChlqMKIgV"
  crossorigin="anonymous"
></script>
```

## Browser: one-line sealed observation

```ts
import { bp } from "@hematype/bloodprint";

// Optional: pre-warm static probes during idle time before form submission
bp.warm();

// At login, signup, or checkout: collect + seal at the edge in one call
const { observation_token } = await bp.seal({ action: "login" });

// Send only the opaque observation_token to your own backend
await fetch("/api/login", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ email, observation_token }),
});
```

Using the CDN script tag directly:

```js
const { observation_token } = await window.bp.seal({ action: "login" });
```

## Server: typed evaluation & webhook verification

```ts
import { Bloodprint, verifyWebhookSignature } from "@hematype/bloodprint/server";

const bloodprint = new Bloodprint({
  apiKey: process.env.BLOODPRINT_API_KEY!,
});

const result = await bloodprint.evaluate({
  observation_token,
  action: "payment",
  transaction: { amount_minor: 75000, currency: "USD" },
});

console.log(result.device.device_id, result.actor.kind, result.decision.action);

// Verify incoming Webhook-Signature headers
const valid = await verifyWebhookSignature(
  rawBody,
  req.headers.get("webhook-signature"),
  process.env.BLOODPRINT_WEBHOOK_SECRET!,
);
```

## License

Dual-licensed under `MIT OR Apache-2.0`.
