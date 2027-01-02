import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHmac } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import {
  createBloodprintProxy,
  extractCfEdgeTelemetry,
  signEdgeTelemetry,
} from "@hematype/bloodprint/cloudflare";
import { bp, collect, preseal, resetCache, seal } from "../dist/index.mjs";
import {
  Bloodprint,
  BloodprintError,
  verifyWebhookSignature,
} from "../dist/server.mjs";

test("collect() returns valid v3 payload and caches static probes", async () => {
  resetCache();
  const first = await collect({ event_type: "login" });
  assert.equal(first.payload.version, 3);
  assert.equal(first.payload.event_type, "login");
  assert.equal(typeof first.collect_ms, "number");
  assert.equal(typeof first.payload.browser.math_hash, "string");
  assert.equal(first.payload.browser.math_hash.length, 8);

  const second = await collect({ event_type: "payment" });
  assert.equal(second.payload.event_type, "payment");
  assert.equal(second.payload.browser.math_hash, first.payload.browser.math_hash);
  // Cached call should resolve in well under 5 ms with no re-probing.
  assert.ok(second.collect_ms < 10, `expected cached collect < 10ms, got ${second.collect_ms}`);
});

test("seal() posts collected payload without CORS preflight headers and returns sealed_token", async () => {
  let seenUrl = "";
  let seenHeaders = null;
  let seenBody = null;
  const mockFetch = async (url, init) => {
    seenUrl = String(url);
    seenHeaders = init.headers;
    seenBody = JSON.parse(String(init.body));
    return new Response(
      JSON.stringify({ sealed_token: "bp_tok_test.sig", expires_in: 120 }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  };

  const sealed = await seal({
    event_type: "checkout",
    endpoint: "https://example.test/v1/collect",
    fetch: mockFetch,
  });

  assert.equal(seenUrl, "https://example.test/v1/collect");
  assert.equal(seenHeaders["Content-Type"], "text/plain;charset=UTF-8");
  assert.equal(seenBody.version, 3);
  assert.equal(seenBody.event_type, "checkout");
  assert.equal(sealed.sealed_token, "bp_tok_test.sig");
  assert.equal(sealed.expires_in, 120);
  assert.equal(typeof sealed.collect_ms, "number");
});

test("seal() surfaces structured API errors", async () => {
  const mockFetch = async () =>
    new Response(JSON.stringify({ error: "body_too_large" }), { status: 413 });

  await assert.rejects(
    () => bp.seal({ endpoint: "https://example.test/v1/collect", fetch: mockFetch }),
    /413.*body_too_large/,
  );
});

test("CDN IIFE bundle exposes window.bp and window.BloodprintCollector", async () => {
  const code = await readFile(new URL("../dist/bp.min.js", import.meta.url), "utf8");
  const sandbox = {
    console,
    setTimeout,
    clearTimeout,
    Date,
    Math,
    Object,
    Array,
    String,
    Number,
    Boolean,
    Promise,
    Intl,
    Function,
    performance,
  };
  sandbox.globalThis = sandbox;
  sandbox.window = sandbox;
  vm.runInNewContext(code, sandbox);
  assert.equal(typeof sandbox.bp?.collect, "function");
  assert.equal(typeof sandbox.bp?.seal, "function");
  assert.equal(typeof sandbox.bp?.warm, "function");
  assert.equal(typeof sandbox.bp?.resetBehavior, "function");
  assert.equal(sandbox.BloodprintCollector, sandbox.bp);
});

test("Bloodprint server client sends Bearer auth and parses structured errors", async () => {
  const calls = [];
  const mockFetch = async (url, init) => {
    calls.push({ url: String(url), method: init.method, headers: init.headers, body: init.body });
    if (String(url).endsWith("/v1/evaluate")) {
      return new Response(
        JSON.stringify({
          id: "eval_1",
          event_id: "evt_wfxkt9x2wx6wrrma96ewtrw0",
          plan: "pro",
          signal_source: "browser_sdk",
          version: 3,
          engine: "bloodprint-cloud-v3",
          status: "complete",
          degraded: [],
          event_type: "payment",
          device: { device_id: "dev_fwf7crxr1dg7zrk2d4k1p428" },
          actor: { kind: "human", verification: "observed" },
          decision: { action: "allow", risk_score: 0 },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
    return new Response(
      JSON.stringify({
        error: "upgrade_required",
        feature: "custom_policies",
        plan_required: "pro",
      }),
      { status: 402, headers: { "Content-Type": "application/json" } },
    );
  };

  const client = new Bloodprint({
    apiKey: "bp_sk_live_test",
    baseUrl: "https://bloodprint.dev/",
    fetch: mockFetch,
  });

  const res = await client.evaluate({
    sealed_token: "bp_tok_abc.def",
    event_type: "payment",
    transaction: { amount_minor: 5000, currency: "USD" },
  });
  assert.equal(res.id, "eval_1");
  assert.equal(calls[0].url, "https://bloodprint.dev/v1/evaluate");
  assert.equal(calls[0].headers.Authorization, "Bearer bp_sk_live_test");
  assert.equal(JSON.parse(calls[0].body).version, 3);

  await assert.rejects(
    () => client.setPolicy({ mode: "shadow" }),
    (err) =>
      err instanceof BloodprintError &&
      err.status === 402 &&
      err.code === "upgrade_required" &&
      err.planRequired === "pro",
  );
});

test("verifyWebhookSignature validates HMAC-SHA256, rejects tampering and replay expiry", async () => {
  const secret = "whsec_test_1234567890";
  const body = JSON.stringify({ id: "evt_1", type: "evaluation.completed" });
  const nowSec = 1_750_000_000;
  const sigHex = createHmac("sha256", secret)
    .update(`${nowSec}.${body}`)
    .digest("hex");
  const header = `t=${nowSec},v1=${sigHex}`;

  assert.equal(
    await verifyWebhookSignature(body, header, secret, 300, nowSec + 10),
    true,
  );
  // Supports secret rotation with multiple v1 entries.
  assert.equal(
    await verifyWebhookSignature(
      body,
      `t=${nowSec},v1=${"0".repeat(64)},v1=${sigHex}`,
      secret,
      300,
      nowSec + 10,
    ),
    true,
  );
  // Tampered body fails.
  assert.equal(
    await verifyWebhookSignature(body + " ", header, secret, 300, nowSec + 10),
    false,
  );
  // Expired timestamp outside tolerance fails.
  assert.equal(
    await verifyWebhookSignature(body, header, secret, 300, nowSec + 301),
    false,
  );
  // Wrong secret fails.
  assert.equal(
    await verifyWebhookSignature(body, header, "whsec_wrong", 300, nowSec + 10),
    false,
  );
  // Missing header fails.
  assert.equal(
    await verifyWebhookSignature(body, null, secret, 300, nowSec),
    false,
  );
});

const origin = "https://shop.example";
const privateHeaders = {
  Cookie: "session=private",
  Authorization: "Bearer private",
  "CF-Connecting-IP": "192.0.2.1",
  "X-Bloodprint-Edge": "forged",
};

test("Cloudflare proxy leaves unrelated routes to the Worker", async () => {
  const proxy = createBloodprintProxy({ fetch: () => assert.fail("unexpected fetch") });
  for (const path of ["/", "/bp.js", "/_bp/bp.js.map", "/_bp/collect/", "/_bp2/collect"]) {
    assert.equal(await proxy(new Request(origin + path)), null);
  }
});

test("Cloudflare proxy serves GET and HEAD scripts without customer credentials", async () => {
  for (const [method, path] of [["GET", "/bp.js"], ["HEAD", "/bp/v3.js"], ["HEAD", "/bp/v2.js"]]) {
    const proxy = createBloodprintProxy({
      fetch: async (url, init) => {
        const sent = new Request(url, init);
        assert.equal(sent.url, "https://bloodprint.dev" + path);
        assert.equal(sent.method, method);
        assert.deepEqual(Object.fromEntries(sent.headers), { "accept-encoding": "gzip" });
        return new Response(method === "HEAD" ? null : "window.bp = {}", {
          headers: {
            "Content-Type": "application/javascript",
            "Cache-Control": "public, max-age=300",
            "Set-Cookie": "upstream=private",
          },
        });
      },
    });
    const response = await proxy(new Request(origin + "/_bp" + path + "?secret=1", {
      method,
      headers: { ...privateHeaders, "Accept-Encoding": "gzip" },
    }));
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("content-type"), "application/javascript");
    assert.equal(response.headers.get("cache-control"), "public, max-age=300");
    assert.equal(response.headers.has("set-cookie"), false);
    assert.equal(await response.text(), method === "HEAD" ? "" : "window.bp = {}");
  }
});

test("Cloudflare proxy handles same-origin preflight locally", async () => {
  const proxy = createBloodprintProxy({ fetch: () => assert.fail("unexpected fetch") });
  const response = await proxy(new Request(origin + "/_bp/collect", {
    method: "OPTIONS",
    headers: { Origin: origin },
  }));
  assert.equal(response.status, 204);
  assert.equal(response.headers.get("access-control-allow-origin"), origin);
  assert.match(response.headers.get("access-control-allow-methods"), /POST/);
  assert.match(response.headers.get("access-control-allow-headers"), /content-type/i);
});

test("listEvaluations accepts unscored and scored audit rows under strict null checks", () => {
  execFileSync(process.execPath, [
    "node_modules/typescript/bin/tsc", "--noEmit", "--strict", "--module", "NodeNext",
    "--target", "ES2022", "test/audit.ts",
  ]);
});

test("signed proxy strips referrer paths and omits unavailable or private origins", async () => {
  for (const [headers, expected] of [
    [{ Referer: "https://SHOP.Example.:8443/cart?token=private" }, { origin_host: "shop.example" }],
    [{ Origin: "null", Referer: "https://shop.example/private" }, {}],
    [{ Origin: "data:text/plain,private" }, {}],
    [{ Origin: "https://192.0.2.1" }, {}],
    [{ Referer: "https://[2001:db8::1]/" }, {}],
    [{ Referer: "not a URL" }, {}],
  ]) {
    const proxy = createBloodprintProxy({
      proxyKeyId: "edge_2", proxySecret: "test-secret",
      fetch: async (_, init) => {
        const sent = new Headers(init.headers);
        assert.equal(sent.has("referer"), false);
        assert.equal(sent.has("origin"), false);
        const encoded = /,p=([^,]+)/.exec(sent.get("X-Bloodprint-Edge"))[1];
        assert.deepEqual(JSON.parse(Buffer.from(encoded, "base64url")), {
          key_id: "edge_2", ip_key_ver: "edge_2", ...expected,
        });
        return Response.json({});
      },
    });
    await proxy(new Request(origin + "/_bp/collect", { method: "POST", headers, body: "{}" }));
  }
});

test("Cloudflare proxy signs only edge telemetry and forwards only browser signals", async () => {
  const safeHeaders = {
    "user-agent": "Browser",
    accept: "application/json",
    "accept-language": "fr",
    "sec-ch-ua": '"Browser"',
    "sec-ch-ua-platform": '"Linux"',
    "sec-ch-ua-mobile": "?0",
    "sec-fetch-site": "same-origin",
    "sec-fetch-mode": "cors",
    signature: "sig=:abc:",
    "signature-input": 'sig=("@method")',
    "signature-agent": '"https://agent.example"',
    "foil-agent-grant": "grant",
    "foil-agent-status": "status",
  };
  const body = '{"version":3,"event_type":"login"}';
  const request = new Request(origin + "/signals/collect?secret=1", {
    method: "POST",
    headers: { ...privateHeaders, ...safeHeaders, Origin: "https://Pay.Example:8443", Referer: "https://shop.example/private" },
    body,
  });
  const fingerprint = "ab".repeat(32);
  request.cf = {
    httpProtocol: "HTTP/3",
    tlsVersion: "TLSv1.3",
    tlsCipher: "AEAD-AES128-GCM-SHA256",
    tlsClientCiphersSha1: "cipher-sha1",
    tlsClientExtensionsSha1: "ext-sha1",
    tlsClientHelloLength: "520",
    tlsClientKeyExchangeGroup: "X25519",
    tlsClientAuth: {
      certPresented: "1", certVerified: "SUCCESS", certRevoked: "0",
      certFingerprintSHA256: fingerprint, certSubjectDN: "private",
    },
    clientQuicRtt: 12, clientTcpRtt: 50,
    timezone: "Europe/Paris", asn: 64496, asOrganization: "Réseau", country: "FR",
    botManagement: {
      score: 97, verifiedBot: false, signedAgent: true, corporateProxy: false,
      ja3Hash: "ja3", ja4: "ja4", detectionIds: [123],
    },
    clientIp: "192.0.2.1",
  };
  const proxy = createBloodprintProxy({
    prefix: "/signals/",
    upstream: "https://collector.example/",
    proxyKeyId: "edge_1",
    proxySecret: "test-secret",
    nowSec: () => 1750000000,
    fetch: async (url, init) => {
      const sent = new Request(url, init);
      assert.equal(sent.url, "https://collector.example/v1/collect");
      assert.equal(sent.method, "POST");
      assert.equal(await sent.text(), body);
      const headers = Object.fromEntries(sent.headers);
      const edge = headers["x-bloodprint-edge"];
      delete headers["x-bloodprint-edge"];
      assert.deepEqual(headers, { ...safeHeaders, "content-type": "text/plain;charset=UTF-8" });
      const match = /^t=1750000000,kid=edge_1,p=([\w-]+),v1=([a-f0-9]{64})$/.exec(edge);
      assert.ok(match, "expected a signed edge header without base64 padding");
      const [, encoded, signature] = match;
      const expected = createHmac("sha256", "test-secret")
        .update("1750000000.edge_1." + encoded)
        .digest("hex");
      assert.equal(signature, expected);
      assert.deepEqual(JSON.parse(Buffer.from(encoded, "base64url")), {
        origin_host: "pay.example", key_id: "edge_1", ip_key_ver: "edge_1",
        client_ip_hmac: createHmac("sha256", "test-secret").update("client_ip:192.0.2.1").digest("hex"),
        http_protocol: "HTTP/3", tls_version: "TLSv1.3", tls_cipher: "AEAD-AES128-GCM-SHA256",
        tls_ciphers_sha1: "cipher-sha1", tls_extensions_sha1: "ext-sha1",
        tls_hello_len: 520, tls_kex_group: "X25519",
        mtls_verified: true, mtls_cert_sha256: fingerprint,
        client_rtt_ms: 12, edge_timezone: "Europe/Paris",
        asn: 64496, as_org: "Réseau", country: "FR",
        cf_bot_score: 97, cf_verified_bot: false, cf_signed_agent: true,
        cf_corporate_proxy: false, ja3_hash: "ja3", ja4_hash: "ja4",
      });
      return Response.json({ sealed_token: "sealed" });
    },
  });
  const response = await proxy(request);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { sealed_token: "sealed" });
});

test("Cloudflare proxy caps unsigned bodies at 65536 bytes and drops forged signatures", async () => {
  const proxy = createBloodprintProxy({
    fetch: async (url, init) => {
      const sent = new Request(url, init);
      assert.equal(sent.headers.has("x-bloodprint-edge"), false);
      assert.equal((await sent.arrayBuffer()).byteLength, 65536);
      return Response.json({ sealed_token: "sealed" });
    },
  });
  const url = origin + "/_bp/collect";
  const accepted = await proxy(new Request(url, {
    method: "POST", headers: privateHeaders, body: "é".repeat(32768),
  }));
  assert.equal(accepted.status, 200);
  const tooLarge = await proxy(new Request(url, {
    method: "POST",
    duplex: "half",
    body: new ReadableStream({
      start(controller) {
        controller.enqueue(new Uint8Array(65536));
        controller.enqueue(new Uint8Array(1));
        controller.close();
      },
    }),
  }));
  assert.equal(tooLarge.status, 413);
});

test("extractCfEdgeTelemetry omits malformed fields and revoked certificates", () => {
  assert.deepEqual(extractCfEdgeTelemetry(undefined), {});
  assert.deepEqual(extractCfEdgeTelemetry({
    httpProtocol: "HTTP/4", tlsVersion: "TLSv1.4", tlsClientHelloLength: -1,
    asn: 1.5, country: "USA", clientTcpRtt: 19,
    tlsClientAuth: {
      certPresented: "1", certVerified: "SUCCESS", certRevoked: "1",
      certFingerprintSHA256: "ab".repeat(32),
    },
    botManagement: { score: 200, signedAgent: "true" },
  }), { mtls_verified: false, client_rtt_ms: 19 });
  assert.deepEqual(extractCfEdgeTelemetry({ country: "T1", clientQuicRtt: 0 }), {
    country: "T1", client_rtt_ms: 0,
  });
});

test("signEdgeTelemetry signs compact UTF-8 JSON as unpadded base64url", async () => {
  const encoded = Buffer.from('{"as_org":"東京"}').toString("base64url");
  const mac = createHmac("sha256", "secret").update("123.key." + encoded).digest("hex");
  assert.equal(
    await signEdgeTelemetry({ as_org: "東京" }, "key", "secret", 123),
    `t=123,kid=key,p=${encoded},v1=${mac}`,
  );
});

test("v3 probes report client_clock_unix, mountPath alias, JA4 signals, and server endpoints", async () => {
  resetCache();
  const res = await collect({ event_type: "login" });
  assert.equal(typeof res.payload.device.client_clock_unix, "number");

  const proxy = createBloodprintProxy({
    mountPath: "/telemetry",
    fetch: async () => Response.json({ sealed_token: "ok" }),
  });
  const hit = await proxy(new Request(origin + "/telemetry/collect", { method: "POST", body: "{}" }));
  assert.equal(hit?.status, 200);
  assert.equal(await proxy(new Request(origin + "/_bp/collect", { method: "POST", body: "{}" })), null);

  const cf = extractCfEdgeTelemetry({
    requestPriority: "u=0, i",
    clientAcceptEncoding: "gzip, br, zstd",
    botManagement: {
      score: 42,
      verifiedBot: false,
      verifiedBotCategory: "AI Crawler",
      ja4Signals: { browser_ratio_1h: 0.87, heuristic_ratio_1h: 0.04 },
    },
  });
  assert.equal(cf.request_priority, "u=0, i");
  assert.equal(cf.accept_encoding, "gzip, br, zstd");
  assert.equal(cf.verified_bot_category, "AI Crawler");
  assert.equal(cf.ja4_browser_ratio_x100, 87);
  assert.equal(cf.ja4_heuristic_ratio_x100, 4);

  const seen = [];
  const client = new Bloodprint({
    apiKey: "bp_sk_live_test",
    fetch: async (url, init) => {
      seen.push(`${init.method} ${url}`);
      return Response.json({ ok: true });
    },
  });
  await client.getEvidencePack(14);
  await client.listDomains();
  await client.rotateProxyKey();
  assert.deepEqual(seen, [
    "GET https://bloodprint.dev/v1/evidence-pack?days=14",
    "GET https://bloodprint.dev/v1/domains",
    "POST https://bloodprint.dev/v1/proxy-key",
  ]);
});

test("preseal() prefetches once, seal() consumes it once with zero network wait, and next seal() fetches fresh token", async () => {
  resetCache();
  let calls = 0;
  const mockFetch = async () => {
    calls++;
    return Response.json({ sealed_token: `tok_${calls}`, expires_in: 120 });
  };

  const p1 = preseal({ event_type: "login", endpoint: "https://bloodprint.dev/v1/collect", fetch: mockFetch });
  const p2 = preseal({ event_type: "login", endpoint: "https://bloodprint.dev/v1/collect", fetch: mockFetch });
  const [r1, r2] = await Promise.all([p1, p2]);
  assert.equal(calls, 1);
  assert.equal(r1.sealed_token, "tok_1");
  assert.equal(r2.sealed_token, "tok_1");

  // Consuming via seal() returns the pre-sealed token with 0 extra fetches.
  const consumed = await seal({ event_type: "login", endpoint: "https://bloodprint.dev/v1/collect", fetch: mockFetch });
  assert.equal(calls, 1);
  assert.equal(consumed.sealed_token, "tok_1");

  // A subsequent seal() MUST fetch a fresh single-use token (never reusing tok_1).
  const next = await seal({ event_type: "login", endpoint: "https://bloodprint.dev/v1/collect", fetch: mockFetch });
  assert.equal(calls, 2);
  assert.equal(next.sealed_token, "tok_2");
});

async function withMockBrowserEnv(caseName, fn) {
  const winListeners = new Map();
  const docListeners = new Map();
  let winListenerAdds = 0;
  let docListenerAdds = 0;
  let matchMediaCalls = 0;
  let nowMs = 1_700_000_000_000;

  const origAdd = globalThis.addEventListener;
  const origDoc = globalThis.document;
  const origMatchMedia = globalThis.matchMedia;
  const origIdle = globalThis.requestIdleCallback;
  const origDateNow = Date.now;

  const addTo = (map, type, listener) => {
    const list = map.get(type) ?? [];
    list.push(listener);
    map.set(type, list);
  };
  const dispatchTo = (map, type, event = {}) => {
    for (const listener of map.get(type) ?? []) {
      listener(event);
    }
  };

  globalThis.addEventListener = (type, listener) => {
    winListenerAdds++;
    addTo(winListeners, type, listener);
  };
  const mockDoc = {
    hidden: false,
    addEventListener: (type, listener) => {
      docListenerAdds++;
      addTo(docListeners, type, listener);
    },
  };
  globalThis.document = mockDoc;
  globalThis.matchMedia = () => {
    matchMediaCalls++;
    return { matches: false };
  };
  globalThis.requestIdleCallback = (cb) => {
    cb();
    return 1;
  };
  Date.now = () => nowMs;

  try {
    const mod = await import(
      new URL(`../dist/index.mjs?case=${caseName}`, import.meta.url).href
    );
    await fn({
      mod,
      advance: (ms) => {
        nowMs += ms;
      },
      dispatch: (type, event) => dispatchTo(winListeners, type, event),
      dispatchDoc: (type, event) => dispatchTo(docListeners, type, event),
      doc: mockDoc,
      getListenerAdds: () => winListenerAdds + docListenerAdds,
      getMatchMediaCalls: () => matchMediaCalls,
    });
  } finally {
    globalThis.addEventListener = origAdd;
    globalThis.document = origDoc;
    globalThis.matchMedia = origMatchMedia;
    globalThis.requestIdleCallback = origIdle;
    Date.now = origDateNow;
  }
}

test("resetBehavior() clears behavior and invalidates unused preseal without dropping warm probes or duplicating listeners", async () => {
  await withMockBrowserEnv("open-reset-behavior", async ({
    mod,
    advance,
    dispatch,
    dispatchDoc,
    getListenerAdds,
    getMatchMediaCalls,
  }) => {
    assert.equal(typeof mod.bp.resetBehavior, "function");
    assert.equal(typeof mod.resetBehavior, "function");

    mod.bp.warm();
    const warmListeners = getListenerAdds();
    await mod.bp.collect({ event_type: "identify" });
    const warmProbeCalls = getMatchMediaCalls();
    assert.ok(warmListeners > 0, "expected warm() to install listeners");
    assert.ok(warmProbeCalls > 0, "expected warm() to run static probes");

    dispatch("pointermove", { pointerType: "mouse" });
    dispatch("keydown", { repeat: false, isComposing: false });
    dispatch("paste", {});
    dispatchDoc("visibilitychange", {});
    advance(2_000);

    const postedPayloads = [];
    const mockFetch = async (_url, init) => {
      postedPayloads.push(JSON.parse(String(init.body)));
      return Response.json({
        sealed_token: `tok_${postedPayloads.length}`,
        expires_in: 120,
      });
    };

    const pre = await mod.bp.preseal({
      event_type: "checkout",
      endpoint: "https://example.test/v1/collect",
      fetch: mockFetch,
    });
    assert.equal(pre.sealed_token, "tok_1");
    assert.equal(postedPayloads[0].behavior.key_events, 1);

    // Start a fresh interaction without dropping warm probes or duplicating listeners.
    mod.bp.resetBehavior();
    assert.equal(getListenerAdds(), warmListeners);
    assert.equal(getMatchMediaCalls(), warmProbeCalls);

    const cleared = await mod.bp.collect({ event_type: "checkout" });
    assert.equal(getMatchMediaCalls(), warmProbeCalls);
    assert.equal(cleared.payload.behavior.key_events, 0);
    assert.equal(cleared.payload.behavior.pointer_events, 0);
    assert.equal(cleared.payload.behavior.paste_detected, false);
    assert.equal(cleared.payload.behavior.visibility_switches, 0);
    assert.equal(cleared.payload.behavior.input_modality, "none");
    assert.equal(cleared.payload.behavior.dwell_ms, 0);

    // Subsequent input is counted once (no duplicate listeners) and seal() ignores the invalidated preseal.
    advance(150);
    dispatch("keydown", { repeat: false, isComposing: false });
    dispatch("keydown", { repeat: false, isComposing: false });

    const sealed = await mod.bp.seal({
      event_type: "checkout",
      endpoint: "https://example.test/v1/collect",
      fetch: mockFetch,
    });
    assert.equal(sealed.sealed_token, "tok_2");
    assert.equal(postedPayloads.length, 2);
    assert.equal(postedPayloads[1].behavior.key_events, 2);
    assert.equal(postedPayloads[1].behavior.dwell_ms, 150);
    assert.equal(getMatchMediaCalls(), warmProbeCalls);
  });
});

test("open collector ignores key autorepeat and composition events as independent presses", async () => {
  await withMockBrowserEnv("open-repeat-composition", async ({ mod, dispatch }) => {
    mod.bp.warm();

    const guardedKeyEvent = (extra = {}) =>
      Object.defineProperties(
        { repeat: false, isComposing: false, ...extra },
        {
          key: { get() { throw new Error("must not read key"); } },
          code: { get() { throw new Error("must not read code"); } },
          keyCode: { get() { throw new Error("must not read keyCode"); } },
          which: { get() { throw new Error("must not read which"); } },
        },
      );

    // 1 real press + 3 autorepeats -> should count 1.
    dispatch("keydown", guardedKeyEvent());
    dispatch("keydown", guardedKeyEvent({ repeat: true }));
    dispatch("keydown", guardedKeyEvent({ repeat: true }));
    dispatch("keydown", guardedKeyEvent({ repeat: true }));

    // Composition lifecycle (including a keydown with isComposing: false during composition) -> 0 presses.
    dispatch("compositionstart", {});
    dispatch("keydown", guardedKeyEvent({ isComposing: false }));
    dispatch("keydown", guardedKeyEvent({ isComposing: true }));
    dispatch("compositionend", {});

    // Standalone isComposing keydown -> 0 presses.
    dispatch("keydown", guardedKeyEvent({ isComposing: true }));

    // Clean press after compositionend -> counts (2).
    dispatch("keydown", guardedKeyEvent());

    // Blur mid-composition recovers cleanly for the next press -> counts (3).
    dispatch("compositionstart", {});
    dispatch("blur", {});
    dispatch("keydown", guardedKeyEvent());

    const { payload } = await mod.bp.collect({ event_type: "checkout" });
    assert.equal(payload.behavior.key_events, 3);
    assert.equal(payload.behavior.input_modality, "keyboard");
  });
});

test("open collector avoids clean-Chrome false positives and tolerates 55ms WebGPU adapter init", async () => {
  await withMockBrowserEnv("chrome-webgpu-stability", async ({ mod }) => {
    const origChrome = globalThis.chrome;
    const origUa = Object.getOwnPropertyDescriptor(globalThis.navigator, "userAgent");
    const origGpu = Object.getOwnPropertyDescriptor(globalThis.navigator, "gpu");
    try {
      Object.defineProperty(globalThis.navigator, "userAgent", {
        configurable: true,
        value:
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36",
      });
      // Clean Chrome 120+ profile: window.chrome exists, chrome.runtime is undefined.
      globalThis.chrome = {};
      Object.defineProperty(globalThis.navigator, "gpu", {
        configurable: true,
        value: {
          requestAdapter: () =>
            new Promise((resolve) =>
              setTimeout(
                () =>
                  resolve({
                    info: { vendor: "apple", architecture: "metal-3" },
                    limits: {
                      maxTextureDimension2D: 16384,
                      maxBindGroups: 4,
                      maxBufferSize: 268435456,
                      maxComputeInvocationsPerWorkgroup: 1024,
                      maxComputeWorkgroupStorageSize: 32768,
                    },
                  }),
                55,
              ),
            ),
        },
      });
      const clean = await mod.bp.collect({ event_type: "identify", fresh: true });
      assert.equal(clean.payload.automation.chrome_runtime_missing, false);
      assert.equal(clean.payload.graphics.webgpu_vendor, "apple");
      assert.equal(clean.payload.graphics.webgpu_arch, "metal-3");
      assert.ok(clean.payload.graphics.webgpu_limits_hash);

      // Missing window.chrome on desktop Chrome still flags true.
      delete globalThis.chrome;
      const missing = await mod.bp.collect({ event_type: "identify", fresh: true });
      assert.equal(missing.payload.automation.chrome_runtime_missing, true);

      // Mobile Chrome without window.chrome must not flag false positive.
      Object.defineProperty(globalThis.navigator, "userAgent", {
        configurable: true,
        value:
          "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Mobile Safari/537.36",
      });
      const mobile = await mod.bp.collect({ event_type: "identify", fresh: true });
      assert.equal(mobile.payload.automation.chrome_runtime_missing, false);

      // Background / prerendered tabs with 0x0 outer dimensions must not flag zero_outer_dimensions.
      const origOw = globalThis.outerWidth;
      const origOh = globalThis.outerHeight;
      const origVis = Object.getOwnPropertyDescriptor(globalThis.document, "visibilityState");
      const origPre = Object.getOwnPropertyDescriptor(globalThis.document, "prerendering");
      try {
        globalThis.outerWidth = 0;
        globalThis.outerHeight = 0;
        Object.defineProperty(globalThis.document, "visibilityState", {
          configurable: true,
          value: "hidden",
        });
        const hiddenTab = await mod.bp.collect({ event_type: "identify", fresh: true });
        assert.equal(hiddenTab.payload.automation.zero_outer_dimensions, false);

        Object.defineProperty(globalThis.document, "visibilityState", {
          configurable: true,
          value: "visible",
        });
        Object.defineProperty(globalThis.document, "prerendering", {
          configurable: true,
          value: true,
        });
        const prerenderTab = await mod.bp.collect({ event_type: "identify", fresh: true });
        assert.equal(prerenderTab.payload.automation.zero_outer_dimensions, false);

        Object.defineProperty(globalThis.document, "prerendering", {
          configurable: true,
          value: false,
        });
        const visibleZero = await mod.bp.collect({ event_type: "identify", fresh: true });
        assert.equal(visibleZero.payload.automation.zero_outer_dimensions, true);
      } finally {
        globalThis.outerWidth = origOw;
        globalThis.outerHeight = origOh;
        if (origVis) Object.defineProperty(globalThis.document, "visibilityState", origVis);
        else delete globalThis.document.visibilityState;
        if (origPre) Object.defineProperty(globalThis.document, "prerendering", origPre);
        else delete globalThis.document.prerendering;
      }
    } finally {
      if (origChrome === undefined) delete globalThis.chrome;
      else globalThis.chrome = origChrome;
      if (origUa) Object.defineProperty(globalThis.navigator, "userAgent", origUa);
      else delete globalThis.navigator.userAgent;
      if (origGpu) Object.defineProperty(globalThis.navigator, "gpu", origGpu);
      else delete globalThis.navigator.gpu;
    }
  });
});
