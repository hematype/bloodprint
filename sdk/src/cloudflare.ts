// SPDX-License-Identifier: MIT OR Apache-2.0

export interface CloudflareProxyOptions {
  /** Mount path prefix (defaults to "/_bp"). */
  prefix?: string;
  /** Alias for `prefix` for ergonomic compatibility. */
  mountPath?: string;
  upstream?: string;
  proxyKeyId?: string;
  proxySecret?: string;
  fetch?: typeof fetch;
  nowSec?: () => number;
}

const MAX_BODY_BYTES = 65536;
const COLLECT_HEADERS = [
  "User-Agent", "Accept", "Accept-Language", "Accept-Encoding", "Priority",
  "Sec-CH-UA", "Sec-CH-UA-Platform", "Sec-CH-UA-Mobile",
  "Sec-Fetch-Site", "Sec-Fetch-Mode",
  "Signature", "Signature-Input", "Signature-Agent",
  "Foil-Agent-Grant", "Foil-Agent-Status",
];
const utf8 = new TextEncoder();

function transportInt(value: unknown, max: number): number | undefined {
  // Workers can supply the TLS hello length as a decimal string.
  const n = typeof value === "string" && /^\d{1,7}$/.test(value) ? Number(value) : value;
  if (typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= max) return n;
}

/** Only copy known transport fields, never the full Workers cf object. */
export function extractCfEdgeTelemetry(
  cf: Record<string, unknown> | undefined,
): Record<string, unknown> {
  const edge: Record<string, unknown> = {};
  if (!cf) return edge;

  function copyString(name: string, value: unknown, limit: number) {
    if (typeof value !== "string") return;
    const clean = value.replace(/[\r\n\0<>]/g, "").trim().slice(0, limit);
    if (clean) edge[name] = clean;
  }

  if (
    typeof cf.httpProtocol === "string" &&
    /^HTTP\/(?:1\.[01]|[23](?:\.0)?)$/.test(cf.httpProtocol)
  ) {
    edge.http_protocol = cf.httpProtocol;
  }
  if (typeof cf.tlsVersion === "string" && /^TLSv1\.[0-3]$/.test(cf.tlsVersion)) {
    edge.tls_version = cf.tlsVersion;
  }
  copyString("tls_cipher", cf.tlsCipher, 64);
  copyString("tls_ciphers_sha1", cf.tlsClientCiphersSha1, 64);
  copyString("tls_extensions_sha1", cf.tlsClientExtensionsSha1, 64);
  const helloLength = transportInt(cf.tlsClientHelloLength, 65535);
  if (helloLength) edge.tls_hello_len = helloLength;
  copyString("tls_kex_group", cf.tlsClientKeyExchangeGroup, 48);

  const cert = cf.tlsClientAuth as Record<string, unknown> | undefined;
  if (cert) {
    edge.mtls_verified = cert.certPresented === "1" &&
      cert.certVerified === "SUCCESS" && cert.certRevoked === "0";
    if (edge.mtls_verified) copyString("mtls_cert_sha256", cert.certFingerprintSHA256, 128);
  }

  const rtt = transportInt(cf.clientQuicRtt, 60000) ?? transportInt(cf.clientTcpRtt, 60000);
  if (rtt !== undefined) edge.client_rtt_ms = rtt;
  copyString("request_priority", cf.requestPriority, 96);
  copyString("accept_encoding", cf.clientAcceptEncoding, 96);
  copyString("edge_timezone", cf.timezone, 64);
  if (typeof cf.asn === "number" && Number.isSafeInteger(cf.asn) && cf.asn > 0) {
    edge.asn = cf.asn;
  }
  copyString("as_org", cf.asOrganization, 96);
  if (typeof cf.country === "string" && /^(?:[A-Z]{2}|T1)$/.test(cf.country)) {
    edge.country = cf.country;
  }

  const bot = cf.botManagement as Record<string, unknown> | undefined;
  if (bot) {
    if (
      typeof bot.score === "number" && Number.isInteger(bot.score) &&
      bot.score >= 1 && bot.score <= 99
    ) {
      edge.cf_bot_score = bot.score;
    }
    if (typeof bot.verifiedBot === "boolean") edge.cf_verified_bot = bot.verifiedBot;
    if (typeof bot.signedAgent === "boolean") edge.cf_signed_agent = bot.signedAgent;
    if (typeof bot.corporateProxy === "boolean") edge.cf_corporate_proxy = bot.corporateProxy;
    copyString("verified_bot_category", bot.verifiedBotCategory, 64);
    copyString("ja3_hash", bot.ja3Hash, 64);
    copyString("ja4_hash", bot.ja4, 64);
    const ja4Sig = bot.ja4Signals as Record<string, unknown> | undefined;
    if (ja4Sig) {
      if (typeof ja4Sig.browser_ratio_1h === "number" && Number.isFinite(ja4Sig.browser_ratio_1h)) {
        edge.ja4_browser_ratio_x100 = Math.max(0, Math.min(100, Math.round(ja4Sig.browser_ratio_1h * 100)));
      }
      if (typeof ja4Sig.heuristic_ratio_1h === "number" && Number.isFinite(ja4Sig.heuristic_ratio_1h)) {
        edge.ja4_heuristic_ratio_x100 = Math.max(0, Math.min(100, Math.round(ja4Sig.heuristic_ratio_1h * 100)));
      }
    }
  }
  return edge;
}

function originHost(headers: Headers): string | undefined {
  const raw = headers.get("Origin") ?? headers.get("Referer");
  if (!raw) return;
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" && url.protocol !== "http:") return;
    const host = url.hostname.toLowerCase().replace(/\.$/, "");
    // URL normalizes numeric IPv4 spellings. IPv6 literals include brackets.
    if (host.length > 253 || /^[\d.]+$/.test(host) || !/^[a-z0-9.-]+$/.test(host)) return;
    return host;
  } catch {
    return;
  }
}

function importProxyKey(secret: string) {
  return crypto.subtle.importKey(
    "raw", utf8.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
}

async function hmacHex(key: CryptoKey, message: string): Promise<string> {
  const mac = await crypto.subtle.sign("HMAC", key, utf8.encode(message));
  let hex = "";
  for (const byte of new Uint8Array(mac)) hex += byte.toString(16).padStart(2, "0");
  return hex;
}

async function signedHeader(
  payload: Record<string, unknown>,
  proxyKeyId: string,
  key: CryptoKey,
  timestampSec = Math.floor(Date.now() / 1000),
): Promise<string> {
  let binary = "";
  for (const byte of utf8.encode(JSON.stringify(payload))) {
    binary += String.fromCharCode(byte);
  }
  const p = btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const hex = await hmacHex(key, `${timestampSec}.${proxyKeyId}.${p}`);
  return `t=${timestampSec},kid=${proxyKeyId},p=${p},v1=${hex}`;
}

export async function signEdgeTelemetry(
  payload: Record<string, unknown>,
  proxyKeyId: string,
  proxySecret: string,
  timestampSec?: number,
): Promise<string> {
  return signedHeader(payload, proxyKeyId, await importProxyKey(proxySecret), timestampSec);
}

function selectHeaders(source: Headers, names: string[]): Headers {
  const headers = new Headers();
  for (const name of names) {
    const value = source.get(name);
    if (value !== null) headers.set(name, value);
  }
  return headers;
}

async function readCollectBody(request: Request): Promise<Uint8Array<ArrayBuffer> | null> {
  if (Number(request.headers.get("Content-Length")) > MAX_BODY_BYTES) return null;
  if (!request.body) return new Uint8Array(0);
  const reader = request.body.getReader();
  const bytes = new Uint8Array(MAX_BODY_BYTES);
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return bytes.subarray(0, length);
      if (length + value.byteLength > MAX_BODY_BYTES) {
        // Cancellation of a cloned request can wait for the other branch.
        void reader.cancel().catch(() => {});
        return null;
      }
      bytes.set(value, length);
      length += value.byteLength;
    }
  } finally {
    reader.releaseLock();
  }
}

/** Mount the SDK routes on a Worker, returning null for the application's other paths. */
export function createBloodprintProxy(
  options: CloudflareProxyOptions = {},
): (request: Request) => Promise<Response | null> {
  const rawPrefix = options.prefix ?? options.mountPath ?? "_bp";
  const prefix = ("/" + rawPrefix).replace(/^\/+/, "/").replace(/\/+$/, "");
  const upstream = (options.upstream ?? "https://bloodprint.dev").replace(/\/+$/, "");
  const fetchFn = options.fetch ?? globalThis.fetch;
  const { proxyKeyId, proxySecret, nowSec } = options;

  return async (request) => {
    const { pathname, origin } = new URL(request.url);
    const { method } = request;
    if (
      pathname === `${prefix}/bp.js` ||
      pathname === `${prefix}/bp/v3.js` ||
      pathname === `${prefix}/bp/v2.js`
    ) {
      if (method !== "GET" && method !== "HEAD") {
        return new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } });
      }
      const script = await fetchFn(upstream + pathname.slice(prefix.length), {
        method,
        headers: selectHeaders(request.headers, ["Accept-Encoding"]),
        redirect: "manual",
      });
      return new Response(method === "HEAD" ? null : script.body, {
        status: script.status,
        headers: selectHeaders(script.headers, [
          "Cache-Control", "Content-Type", "ETag", "Last-Modified", "Vary",
        ]),
      });
    }
    if (pathname !== `${prefix}/collect`) return null;
    if (method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": origin,
          "Access-Control-Allow-Methods": "POST, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type",
        },
      });
    }
    if (method !== "POST") {
      return new Response(null, { status: 405, headers: { Allow: "POST, OPTIONS" } });
    }

    const body = await readCollectBody(request);
    if (!body) return Response.json({ error: "body_too_large" }, { status: 413 });
    const headers = selectHeaders(request.headers, COLLECT_HEADERS);
    headers.set("Content-Type", "text/plain;charset=UTF-8");
    if (proxyKeyId && proxySecret) {
      const { cf } = request as Request & { cf?: Record<string, unknown> };
      const key = await importProxyKey(proxySecret);
      const edge = extractCfEdgeTelemetry(cf);
      edge.key_id = proxyKeyId;
      // Rotation issues a fresh key ID, which identifies the IP hashing key.
      edge.ip_key_ver = proxyKeyId;
      edge.origin_host = originHost(request.headers);
      const ip = request.headers.get("CF-Connecting-IP")?.trim();
      if (ip && /^[0-9a-f:.]{2,45}$/i.test(ip)) {
        edge.client_ip_hmac = await hmacHex(key, "client_ip:" + ip);
      }
      const signature = await signedHeader(edge, proxyKeyId, key, nowSec?.());
      headers.set("X-Bloodprint-Edge", signature);
    }
    const response = await fetchFn(`${upstream}/v1/collect`, {
      method, headers, body, redirect: "manual",
    });
    return new Response(response.body, {
      status: response.status,
      headers: selectHeaders(response.headers, ["Cache-Control", "Content-Type"]),
    });
  };
}
