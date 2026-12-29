# Bloodprint Open-Source Signal Contract (v3)

Open-source Bloodprint evaluates structured L1–L3 device, browser, graphics, automation, and network signals into a deterministic local identification report (`version: 3`, `engine: "bloodprint-oss-v3"`):

- **Cookieless local `device_id`** (`bp_dev_*` when hardware/graphics signals are present; `bp_edge_*` for HTTP-edge-only requests), top-level exact `event_id` (`bp_evt_*`), optional mTLS `credential_id`, and 6 drift-tolerant component buckets (`hardware`, `graphics`, `render`, `locale`, `browser`, `network`).
- **Public actor classification** (`human`, `ai_agent`, `crawler`, `automation_bot`, `monitoring`, `unknown`) with exact agent/crawler/harness identification and `actor.verification` (`verified`, `observed`, `claimed`, `inferred`, `spoofed`, `unknown`).
- **Separated `environment` and `network` profiles** distinguishing browser/OS runtime attributes (`kind`, `headless`, `incognito`, `vm_or_emulator`, `software_rendering`) from transport and IP telemetry (`country`, `as_org`, `proxy_or_vpn`, `datacenter_origin`, `timezone_mismatch`, `mtls_verified`, `http_protocol`, `tls_version`, `tls_fingerprint`, `client_rtt_ms`).
- **Non-punitive `integrity` observations** (`consistent`, `inconsistent`, `restricted`, `unavailable`) separating privacy randomization and software rendering from deterministic mismatches.

Risk scoring, stealth/behavioral/scam heuristics, cross-session fuzzy device stitching, custom policies, agent mandate enforcement, shadow mode, and webhooks are server-side commercial capabilities hosted at [bloodprint.dev](https://bloodprint.dev/).

## Identify a v3 signal payload

```sh
build/bloodprint identify < fixtures/identify-agent.json
```

Pass one UTF-8 JSON object up to **65,536 bytes** on standard input with `"version": 3`.

> **Trust boundary:** Set `network.signature_verified = true` and `network.mtls_verified = true` **only** inside your trusted backend after cryptographically verifying HTTP Message Signatures (RFC 9421 / Web Bot Auth / Visa TAP) or edge mTLS certificates. Never trust client-supplied verification flags.
