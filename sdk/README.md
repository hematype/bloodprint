# `@hematype/bloodprint`

Non-blocking browser signal collector, one-line sealed token helper, signed Cloudflare Workers first-party proxy connector, and typed server client for [Bloodprint](https://bloodprint.dev) and **Bloodprint Cloud**.

- **Zero runtime dependencies**
- **Built with `tsdown` + `rolldown`** (slim open-source bundle; hosted `https://bloodprint.dev/bp.js` adds Bloodprint Cloud edge/browser telemetry)
- **Idle pre-warming & frame-yielding** so static hardware and graphics probes run once per page load without stalling input or rendering
- **Three runtime exports**: browser (`@hematype/bloodprint`), server (`@hematype/bloodprint/server` for Node 20+, Cloudflare Workers, Deno, Bun), and Cloudflare first-party signed proxy connector (`@hematype/bloodprint/cloudflare`)

## Install

```bash
npm install @hematype/bloodprint
```

Or load the hosted Bloodprint Cloud bundle into HTML:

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
  src="https://bloodprint.dev/bp/v3.3.0.js"
  integrity="sha384-25q6nHfPX/G6swHZLhryB6D7sfk4r8PEPWYj5VBSB6trL7Mp6Nwda6uPPlwfcJHj"
  crossorigin="anonymous"
></script>
```

## Browser: one-line sealed token & SPA behavior resets

```ts
import { bp } from "@hematype/bloodprint";

// Optional: pre-warm static probes during idle time.
bp.warm();

// On SPA navigation into a checkout, login, or payee-add flow, clear prior
// interaction buffers and any unused preseal cache:
bp.resetBehavior();

// Call bp.seal() at submit time after the user completes form input.
// Reserve bp.preseal() for low-interaction flows where submit-time input timing
// is not needed; premature preseal() on focus omits subsequent checkout typing.
const { sealed_token } = await bp.seal({ event_type: "checkout" });

// Send only the opaque sealed_token to your own backend
await fetch("/api/checkout", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ orderId, sealed_token }),
});
```

Neither the open-source SDK nor hosted `bp.js` ever reads typed characters, key identities (`key`, `code`, `keyCode`, `which`, `charCode`, `location`), clipboard contents, passwords, or raw payment card numbers.

Using the CDN script tag directly:

```js
window.bp.resetBehavior();
const { sealed_token } = await window.bp.seal({ event_type: "login" });
```

## Server: typed evaluation, audit rows, policies & webhook verification

```ts
import { Bloodprint, verifyWebhookSignature } from "@hematype/bloodprint/server";

// Store your live secret key (bp_sk_live_…) in the server environment.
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
  result.device.persistence,
  result.event_id,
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

Device IDs start with `dev_` and event IDs start with `evt_`. Each prefix precedes 24 lowercase Crockford Base32 characters.
Read `result.device.persistence` to distinguish `strong`, `moderate`, and `edge_only` observations.

### Nullable `signals_only` audit fields

When listing stored evaluations (`EvaluationAuditRow`), `signals_only` rows carry no L5 risk score or recommendation:

- `risk_score: number | null` (`null` for `signals_only` evaluations)
- `recommended_action: string | null` (`null` for `signals_only` evaluations)

Handle `null` explicitly instead of treating unscored rows as `0` or `"allow"`.

## First-party Cloudflare proxy (`@hematype/bloodprint/cloudflare`)

Mount Bloodprint on your own origin (for example `https://app.example.com/_bp/bp.js` and `https://app.example.com/_bp/collect`) to preserve same-origin collection against third-party blockers while forwarding HMAC-SHA256 signed edge telemetry (`X-Bloodprint-Edge`) to Bloodprint Cloud:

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

### Signed browser provenance & proxy-key rotation

`createBloodprintProxy` includes two privacy-preserving provenance fields inside the HMAC-SHA256 signed `X-Bloodprint-Edge` JSON payload (alongside proxy key ID/version):

- `origin_host`: normalized hostname extracted from `Origin` or `Referer` (never raw URL paths, query strings, or IP literals).
- `client_ip_hmac`: keyed HMAC-SHA256 derived from browser `cf-connecting-ip` using `proxySecret` (zero raw client IP is sent on the wire).

> **Proxy-key rotation warning:** Rotating your proxy key starts a drain of up to 30 seconds across edge isolates before the previous signing secret expires, and changes the keyed `client_ip_hmac` scope for subsequent collections. Update `BLOODPRINT_PROXY_KEY_ID` and `BLOODPRINT_PROXY_SECRET` in your Worker right away after rotating, and do not compare proxy IP hashes across key versions.

## License

Dual-licensed under `MIT OR Apache-2.0`.
