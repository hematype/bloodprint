# `@hematype/bloodprint`

Non-blocking browser signal collector, one-line sealed token helper, signed Cloudflare Workers first-party proxy connector, and typed server client for [Bloodprint](https://bloodprint.dev).

- **Zero runtime dependencies**
- **Built with `tsdown` + `rolldown`** (~4.3 KB Brotli slim OSS bundle; hosted `https://bloodprint.dev/bp.js` is ~7.6 KB Brotli with Cloud anti-stealth probes)
- **Idle pre-warming & frame-yielding** so static hardware/graphics/cross-realm probes run once per page load without stalling input or rendering
- **Three runtime exports**: browser (`@hematype/bloodprint`), server (`@hematype/bloodprint/server` for Node 20+, Cloudflare Workers, Deno, Bun), and Cloudflare first-party signed proxy connector (`@hematype/bloodprint/cloudflare`)

## Install

```bash
npm install @hematype/bloodprint
```

Or drop the pre-warmed CDN bundle into HTML:

```html
<link rel="preconnect" href="https://bloodprint.dev" crossorigin>
<script async src="https://bloodprint.dev/bp.js"></script>
```

For rolling v3 caching or exact-version immutable caching with Subresource Integrity (SRI):

```html
<!-- Rolling v3 (1h browser cache, 24h edge, 7d SWR) -->
<script async src="https://bloodprint.dev/bp/v3.js"></script>

<!-- Exact immutable version (1-year cache + SRI) -->
<script
  async
  src="https://bloodprint.dev/bp/v3.1.1.js"
  integrity="sha384-nIfxc7a4rzwHkhd6wSUvgyoTAYeJyb4G9MxzD4CVlFNyiaZswA6v6kYU9kMrFPk8"
  crossorigin="anonymous"
></script>
```

## Browser: one-line sealed token

```ts
import { bp } from "@hematype/bloodprint";

// Optional: pre-warm static probes during idle time, or preseal on form focus
// so the subsequent bp.seal() resolves immediately from memory
bp.warm();
formEl.addEventListener("focusin", () => void bp.preseal({ event_type: "login" }), { once: true });

// At login, signup, payee add, or checkout: collect + seal at the edge in one call
const { sealed_token } = await bp.seal({ event_type: "login" });

// Send only the opaque sealed_token to your own backend
await fetch("/api/login", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ email, sealed_token }),
});
```

Using the CDN script tag directly:

```js
const { sealed_token } = await window.bp.seal({ event_type: "login" });
```

## Server: typed evaluation, policies, evidence packs & webhook verification

```ts
import { Bloodprint, verifyWebhookSignature } from "@hematype/bloodprint/server";

const bloodprint = new Bloodprint({
  apiKey: process.env.BLOODPRINT_API_KEY!,
});

// Inline synchronous decision (Pro+) or headless signals-only enrichment (Free+)
const result = await bloodprint.evaluate({
  sealed_token,
  event_type: "payment",
  transaction: { amount_minor: 75000, currency: "USD" },
});

console.log(
  result.device.device_id,
  result.actor.kind,
  result.actor.verification,
  result.decision.action,
  result.decision.risk_level,
  result.decision.confidence,
);

// Verify incoming Webhook-Signature headers (asynchronous case/ops workflows)
const valid = await verifyWebhookSignature(
  rawBody,
  req.headers.get("webhook-signature"),
  process.env.BLOODPRINT_WEBHOOK_SECRET!,
);
```

## First-party Cloudflare proxy (`@hematype/bloodprint/cloudflare`)

Mount Bloodprint on your own origin (for example `https://app.example.com/_bp/bp.js` and `https://app.example.com/_bp/collect`) to preserve same-origin collection against third-party tracker blockers while forwarding HMAC-signed edge telemetry (`X-Bloodprint-Edge`) to Bloodprint Cloud:

```ts
import { createBloodprintProxy } from "@hematype/bloodprint/cloudflare";

export default {
  async fetch(request: Request, env: Env) {
    const proxy = createBloodprintProxy({
      proxyKeyId: env.BLOODPRINT_PROXY_KEY_ID,
      proxySecret: env.BLOODPRINT_PROXY_SECRET,
      prefix: "/_bp",
    });
    const proxied = await proxy(request);
    if (proxied) return proxied;

    return new Response("Your app");
  },
};
```

Then point the browser collector at your first-party mount:

```ts
import { bp } from "@hematype/bloodprint";

const { sealed_token } = await bp.seal({
  event_type: "login",
  endpoint: "/_bp/collect",
});
```

## License

Dual-licensed under `MIT OR Apache-2.0`.
