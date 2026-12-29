import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import { bp, collect, resetCache, seal } from "../dist/index.mjs";
import {
  Bloodprint,
  BloodprintError,
  verifyWebhookSignature,
} from "../dist/server.mjs";

test("collect() returns valid v2 payload and caches static probes", async () => {
  resetCache();
  const first = await collect({ action: "login" });
  assert.equal(first.payload.version, 2);
  assert.equal(first.payload.action, "login");
  assert.equal(typeof first.collect_ms, "number");
  assert.equal(typeof first.payload.browser.math_hash, "string");
  assert.equal(first.payload.browser.math_hash.length, 8);

  const second = await collect({ action: "payment" });
  assert.equal(second.payload.action, "payment");
  assert.equal(second.payload.browser.math_hash, first.payload.browser.math_hash);
  // Cached call should resolve in well under 5 ms with no re-probing.
  assert.ok(second.collect_ms < 10, `expected cached collect < 10ms, got ${second.collect_ms}`);
});

test("seal() posts collected payload without CORS preflight headers and returns observation_token", async () => {
  let seenUrl = "";
  let seenHeaders = null;
  let seenBody = null;
  const mockFetch = async (url, init) => {
    seenUrl = String(url);
    seenHeaders = init.headers;
    seenBody = JSON.parse(String(init.body));
    return new Response(
      JSON.stringify({ observation_token: "bp_tok_test.sig", expires_in: 120 }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  };

  const sealed = await seal({
    action: "checkout",
    endpoint: "https://example.test/v1/collect",
    fetch: mockFetch,
  });

  assert.equal(seenUrl, "https://example.test/v1/collect");
  assert.equal(seenHeaders["Content-Type"], "text/plain;charset=UTF-8");
  assert.equal(seenBody.version, 2);
  assert.equal(seenBody.action, "checkout");
  assert.equal(sealed.observation_token, "bp_tok_test.sig");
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
          plan: "pro",
          transport_provenance: "sealed_browser_receipt",
          version: 2,
          engine: "bloodprint-cloud-v2",
          status: "complete",
          degraded: [],
          action: "payment",
          device: { device_id: "bp_dev_123" },
          actor: { kind: "human" },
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
    apiKey: "bp_live_test",
    baseUrl: "https://bloodprint.dev/",
    fetch: mockFetch,
  });

  const res = await client.evaluate({
    observation_token: "bp_tok_abc.def",
    action: "payment",
    transaction: { amount_minor: 5000, currency: "USD" },
  });
  assert.equal(res.id, "eval_1");
  assert.equal(calls[0].url, "https://bloodprint.dev/v1/evaluate");
  assert.equal(calls[0].headers.Authorization, "Bearer bp_live_test");
  assert.equal(JSON.parse(calls[0].body).version, 2);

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
