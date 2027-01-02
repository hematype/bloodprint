# Bloodprint Open-Source Signal Contract (v3)

Open-source Bloodprint evaluates structured L1–L3 device, browser, graphics, automation, and network signals into a deterministic local identification report (`version: 3`, `engine: "bloodprint-oss-v3"`):

- **Cookieless local identification**. The report includes `device.device_id`, the top-level `event_id`, and an optional mTLS `credential_id`. The six component buckets are `hardware`, `graphics`, `render`, `locale`, `browser`, and `network`.
- **Public actor classification** (`human`, `ai_agent`, `crawler`, `automation_bot`, `monitoring`, `unknown`) with exact agent/crawler/harness identification and `actor.verification` (`verified`, `observed`, `claimed`, `inferred`, `spoofed`, `unknown`).
- **Separated `environment` and `network` profiles** distinguishing browser/OS runtime attributes (`kind`, `headless`, `incognito`, `vm_or_emulator`, `software_rendering`) from transport and IP telemetry (`country`, `as_org`, `proxy_or_vpn`, `datacenter_origin`, `timezone_mismatch`, `mtls_verified`, `http_protocol`, `tls_version`, `tls_fingerprint`, `client_rtt_ms`).
- **Non-punitive `integrity` observations** (`consistent`, `inconsistent`, `restricted`, `unavailable`) separating privacy randomization and software rendering from deterministic mismatches.

Risk scoring, stealth/behavioral/scam heuristics, cross-session fuzzy device stitching, custom policies, agent mandate enforcement, shadow mode, and webhooks are server-side commercial capabilities hosted at [bloodprint.dev](https://bloodprint.dev/).

## Device and event IDs

Each ID contains a four-character prefix and 24 lowercase Crockford Base32 characters.
Bloodprint encodes the first 15 bytes of each SHA-256 digest, most significant bit first.
The alphabet is `0123456789abcdefghjkmnpqrstvwxyz`.

| Field | Example |
| --- | --- |
| `device.device_id` | `dev_fwf7crxr1dg7zrk2d4k1p428` |
| `event_id` | `evt_wfxkt9x2wx6wrrma96ewtrw0` |

All device IDs start with `dev_`. Read `device.persistence` for the persistence level (`strong`, `moderate`, or `edge_only`).
The event ID includes volatile observations, so it can change while the device ID stays the same.

## Identify a v3 signal payload

```sh
build/bloodprint identify < fixtures/identify-agent.json
```

Pass one UTF-8 JSON object up to **65,536 bytes** on standard input with `"version": 3`.

> **Trust boundary:** Set `network.signature_verified = true` and `network.mtls_verified = true` **only** inside your trusted backend after cryptographically verifying HTTP Message Signatures (RFC 9421 / Web Bot Auth / Visa TAP) or edge mTLS certificates. Never trust client-supplied verification flags.
