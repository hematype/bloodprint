# Bloodprint Open-Core Signal Contract (v2)

Bloodprint open-core evaluates structured L1–L3 device, browser, graphics, automation, and network signals into a deterministic local identification report:

- **Cookieless local `device_id`** (`bp_dev_*` when hardware/graphics signals are present; `bp_edge_*` for HTTP-edge-only requests), exact `observation_id`, optional mTLS `credential_id`, and 5 drift-tolerant component buckets (`hardware`, `graphics`, `render`, `locale`, `browser`).
- **Public actor classification** (`human`, `ai_agent`, `crawler`, `automation_bot`, `monitoring`, `unknown`) with exact agent/crawler/harness identification and `identity_assurance` (`verified`, `observed`, `claimed`, `inferred`, `spoofed`, `unknown`).
- **Non-punitive integrity observations** (`consistent`, `inconsistent`, `restricted`, `unavailable`) separating privacy randomization and software rendering from deterministic mismatches.

Risk scoring, stealth/behavioral/scam heuristics, cross-session fuzzy device stitching, custom policies, agent mandate enforcement, shadow mode, and webhooks are server-side commercial capabilities hosted at [bloodprint.dev](https://bloodprint.dev/).

## Identify a v2 signal payload

```sh
build/bloodprint identify < fixtures/identify-agent.json
```

Pass one UTF-8 JSON object up to **65,536 bytes** on standard input with `"version": 2`.

> **Trust boundary:** Set `network.signature_verified = true` and `network.mtls_verified = true` **only** inside your trusted backend after cryptographically verifying HTTP Message Signatures (RFC 9421 / Web Bot Auth / Visa TAP) or edge mTLS certificates. Never trust client-supplied verification flags.

## Legacy v1 compatibility

`bloodprint assess` and `bloodprint_assess_v1` remain supported unchanged for v1 payloads (`version: 1`, up to 4096 bytes).
