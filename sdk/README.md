# `@hematype/bloodprint`

Non-blocking browser signal collector, one-line sealed observation helper, signed Cloudflare Workers first-party proxy connector, and typed server client for [Bloodprint](https://bloodprint.dev).

- **Zero runtime dependencies**
- **Built with `tsdown` + `rolldown`** (~4.4 KB Brotli slim OSS bundle; hosted `https://bloodprint.dev/bp.js` is ~7.7 KB Brotli with Cloud anti-stealth probes)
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

For rolling v2 caching or exact-version immutable caching with Subresource Integrity (SRI):

```html
<!-- Rolling v2 (1h browser cache, 24h edge, 7d SWR) -->
<script async src="https://bloodprint.dev/bp/v2.js"></script>

<!-- Exact immutable version (1-year cache + SRI) -->
<script
  async
  src="https://bloodprint.dev/bp/v2.4.0.js"
  integrity="sha384-5SW2t4zreyp1NQHGbDLi1Tj930enNhPlJXSHonLpr9hv+TCRMePtdDXj6edm4oI7"
  crossorigin="anonymous"
></script>
```

## Browser: one-line sealed observation

```ts
import { bp } from "@hematype/bloodprint";

// Optional: pre-warm static probes during idle time before form submission
bp.warm();

// At login, signup, payee add, or checkout: collect + seal at the edge in one call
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

## Server: typed evaluation, policies, evidence packs & webhook verification

```ts
import { Bloodprint, verifyWebhookSignature } from "@hematype/bloodprint/server";

const bloodprint = new Bloodprint({
  apiKey: process.env.BLOODPRINT_API_KEY!,
});

// Inline synchronous decision (Pro+) or headless signals-only enrichment (Free+)
const result = await bloodprint.evaluate({
  observation_token,
  action: "payment",
  transaction: { amount_minor: 75000, currency: "USD" },
});

console.log(
  result.device.device_id,
  result.actor.kind,
  result.decision.action,
  result.decision.decision_confidence,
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

const { observation_token } = await bp.seal({
  action: "login",
  endpoint: "/_bp/collect",
});
```

## License

Dual-licensed under `MIT OR Apache-2.0`.
