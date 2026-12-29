// SPDX-License-Identifier: MIT OR Apache-2.0
// Zero-dependency typed server client and webhook signature verifier for Bloodprint Cloud.
// Works identically in Node 20+, Cloudflare Workers, Deno, and Bun.
import type {
  AddListEntryInput,
  BloodprintClientOptions,
  ConsortiumConsent,
  CreatedWebhookEndpoint,
  CreateWebhookInput,
  EvaluateInput,
  EvaluationAuditRow,
  EvaluationResponse,
  EvidencePackResponse,
  FeedbackInput,
  FeedbackResponse,
  LiftAnalyticsResponse,
  ListEntry,
  PolicyOptions,
  PolicyResponse,
  ProxyKeyInfo,
  ReplayWebhookResponse,
  SimulatePolicyResponse,
  TenantDomain,
  WebhookDelivery,
  WebhookEndpoint,
} from "./types.ts";

export * from "./types.ts";

const DEFAULT_BASE_URL = "https://bloodprint.dev";
const DEFAULT_TIMEOUT_MS = 5000;

export class BloodprintError extends Error {
  readonly status: number;
  readonly code: string;
  readonly feature?: string;
  readonly planRequired?: string;

  constructor(
    status: number,
    code: string,
    extra?: { feature?: string; plan_required?: string },
  ) {
    super(
      extra?.plan_required
        ? `Bloodprint API error (${status}): ${code} (requires ${extra.plan_required} plan)`
        : `Bloodprint API error (${status}): ${code}`,
    );
    this.name = "BloodprintError";
    this.status = status;
    this.code = code;
    this.feature = extra?.feature;
    this.planRequired = extra?.plan_required;
  }
}

export class Bloodprint {
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly fetchFn: typeof fetch;

  constructor(options: BloodprintClientOptions) {
    if (!options?.apiKey) {
      throw new Error("Bloodprint client requires an apiKey");
    }
    this.apiKey = options.apiKey;
    this.baseUrl = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, "");
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.fetchFn = options.fetch ?? globalThis.fetch;
    if (typeof this.fetchFn !== "function") {
      throw new Error("Bloodprint client requires a fetch implementation");
    }
  }

  private async request<T>(
    method: "GET" | "POST" | "PUT" | "DELETE",
    path: string,
    body?: unknown,
  ): Promise<T> {
    const controller =
      typeof AbortController !== "undefined" ? new AbortController() : undefined;
    const timer = controller
      ? setTimeout(() => controller.abort(), this.timeoutMs)
      : undefined;

    try {
      const headers: Record<string, string> = {
        Authorization: `Bearer ${this.apiKey}`,
        Accept: "application/json",
      };
      const init: RequestInit = {
        method,
        headers,
        signal: controller?.signal,
      };
      if (body !== undefined) {
        headers["Content-Type"] = "application/json";
        init.body = JSON.stringify(body);
      }
      const resp = await this.fetchFn(`${this.baseUrl}${path}`, init);
      if (!resp.ok) {
        let code = `http_${resp.status}`;
        let extra: { feature?: string; plan_required?: string } | undefined;
        try {
          const err = (await resp.json()) as {
            error?: string;
            feature?: string;
            plan_required?: string;
          };
          if (err?.error) code = err.error;
          extra = { feature: err?.feature, plan_required: err?.plan_required };
        } catch {
          // Keep status code.
        }
        throw new BloodprintError(resp.status, code, extra);
      }
      return (await resp.json()) as T;
    } finally {
      if (timer !== undefined) clearTimeout(timer);
    }
  }

  /** Evaluate a `sealed_token` or direct server-side signal payload (`POST /v1/evaluate`). */
  evaluate(input: EvaluateInput): Promise<EvaluationResponse> {
    return this.request<EvaluationResponse>("POST", "/v1/evaluate", {
      version: 3,
      ...input,
    });
  }

  /** Read the current tenant policy and consortium consent (`GET /v1/policies`). */
  getPolicy(): Promise<PolicyResponse> {
    return this.request<PolicyResponse>("GET", "/v1/policies");
  }

  /** Update the tenant policy and optional consortium consent (`PUT /v1/policies`). */
  setPolicy(
    input: PolicyOptions & { consortium?: ConsortiumConsent },
  ): Promise<PolicyResponse> {
    return this.request<PolicyResponse>("PUT", "/v1/policies", input);
  }

  /** Simulate a candidate policy against recent evaluations (`POST /v1/policies/simulate`). */
  simulatePolicy(input: PolicyOptions): Promise<SimulatePolicyResponse> {
    return this.request<SimulatePolicyResponse>(
      "POST",
      "/v1/policies/simulate",
      input,
    );
  }

  /** Query recent evaluations from the decision explorer (`GET /v1/evaluations`). */
  listEvaluations(params?: {
    event_type?: string;
    decision?: string;
    actor_kind?: string;
    limit?: number;
  }): Promise<{ evaluations: EvaluationAuditRow[] }> {
    const qs = new URLSearchParams();
    if (params?.event_type) qs.set("event_type", params.event_type);
    if (params?.decision) qs.set("decision", params.decision);
    if (params?.actor_kind) qs.set("actor_kind", params.actor_kind);
    if (typeof params?.limit === "number") qs.set("limit", String(params.limit));
    const suffix = qs.size ? `?${qs.toString()}` : "";
    return this.request("GET", `/v1/evaluations${suffix}`);
  }

  /** Fetch 30-day shadow-mode lift analytics (`GET /v1/analytics/lift`). */
  getShadowLift(days = 30): Promise<LiftAnalyticsResponse> {
    return this.request(
      "GET",
      `/v1/analytics/lift?days=${encodeURIComponent(String(days))}`,
    );
  }

  /** List active expiring allowlist and blocklist entries (`GET /v1/lists`). */
  listEntries(): Promise<{ entries: ListEntry[] }> {
    return this.request("GET", "/v1/lists");
  }

  /** Create or update an expiring allowlist/blocklist entry (`POST /v1/lists`). */
  addListEntry(entry: AddListEntryInput): Promise<{ entry: ListEntry }> {
    return this.request("POST", "/v1/lists", entry);
  }

  /** Delete an allowlist/blocklist entry (`DELETE /v1/lists?id=...`). */
  deleteListEntry(id: string): Promise<{ deleted: boolean; id: string }> {
    return this.request("DELETE", `/v1/lists?id=${encodeURIComponent(id)}`);
  }

  /** List registered webhook endpoints and recent delivery attempts (`GET /v1/webhooks`). */
  listWebhooks(): Promise<{
    webhooks: WebhookEndpoint[];
    deliveries: WebhookDelivery[];
  }> {
    return this.request("GET", "/v1/webhooks");
  }

  /** Register a conditional signed webhook endpoint (`POST /v1/webhooks`). */
  createWebhook(input: CreateWebhookInput): Promise<CreatedWebhookEndpoint> {
    return this.request("POST", "/v1/webhooks", input);
  }

  /** Delete a webhook endpoint (`DELETE /v1/webhooks?id=...`). */
  deleteWebhook(id: string): Promise<{ deleted: boolean; id: string }> {
    return this.request("DELETE", `/v1/webhooks?id=${encodeURIComponent(id)}`);
  }

  /** Replay a prior webhook delivery (`POST /v1/webhooks/replay`). */
  replayWebhook(deliveryId: string): Promise<ReplayWebhookResponse> {
    return this.request("POST", "/v1/webhooks/replay", {
      delivery_id: deliveryId,
    });
  }

  /** Submit a post-event fraud or false-positive outcome label (`POST /v1/feedback`). */
  sendFeedback(input: FeedbackInput): Promise<FeedbackResponse> {
    return this.request("POST", "/v1/feedback", input);
  }

  /** Export a zero-PII Model-Risk Evidence Pack (`GET /v1/evidence-pack`, Business+). */
  getEvidencePack(days = 30): Promise<EvidencePackResponse> {
    return this.request(
      "GET",
      `/v1/evidence-pack?days=${encodeURIComponent(String(days))}`,
    );
  }

  /** List managed first-party subdomains (`GET /v1/domains`, Scale+). */
  listDomains(): Promise<{ domains: TenantDomain[] }> {
    return this.request("GET", "/v1/domains");
  }

  /** Register a managed first-party subdomain (`POST /v1/domains`, Scale+). */
  createDomain(hostname: string): Promise<{ domain: TenantDomain }> {
    return this.request("POST", "/v1/domains", { hostname });
  }

  /** Delete a managed first-party subdomain (`DELETE /v1/domains?id=...`, Scale+). */
  deleteDomain(id: string): Promise<{ deleted: boolean; id: string }> {
    return this.request("DELETE", `/v1/domains?id=${encodeURIComponent(id)}`);
  }

  /** Read the current first-party proxy signing key metadata (`GET /v1/proxy-key`, Pro+). */
  getProxyKey(): Promise<{ proxy_key: ProxyKeyInfo | null }> {
    return this.request("GET", "/v1/proxy-key");
  }

  /** Create or rotate the first-party proxy signing key (`POST /v1/proxy-key`, Pro+). */
  rotateProxyKey(): Promise<{ proxy_key: ProxyKeyInfo }> {
    return this.request("POST", "/v1/proxy-key");
  }
}

const utf8 = new TextEncoder();

function timingSafeHexEqual(aHex: string, bHex: string): boolean {
  if (aHex.length !== bHex.length || aHex.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < aHex.length; i++) {
    diff |= aHex.charCodeAt(i) ^ bHex.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * Verify a Bloodprint `Webhook-Signature` header (`t=<unix>,v1=<hex HMAC-SHA256>`).
 * Uses Web Crypto so it works identically in Node 20+, Cloudflare Workers, Deno, and Bun.
 */
export async function verifyWebhookSignature(
  rawBody: string,
  signatureHeader: string | null | undefined,
  secret: string,
  toleranceSec = 300,
  nowSec = Math.floor(Date.now() / 1000),
): Promise<boolean> {
  if (!signatureHeader || !secret) return false;

  let timestamp: number | null = null;
  const signatures: string[] = [];

  for (const part of signatureHeader.split(",")) {
    const eq = part.indexOf("=");
    if (eq <= 0) continue;
    const key = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    if (key === "t" && /^\d+$/.test(val)) {
      timestamp = Number(val);
    } else if (key === "v1" && /^[0-9a-f]{64}$/i.test(val)) {
      signatures.push(val.toLowerCase());
    }
  }

  if (timestamp === null || signatures.length === 0) return false;
  if (toleranceSec > 0 && Math.abs(nowSec - timestamp) > toleranceSec) {
    return false;
  }

  const cryptoApi = globalThis.crypto?.subtle;
  if (!cryptoApi) {
    throw new Error("Web Crypto subtle API is required to verify webhook signatures");
  }

  const key = await cryptoApi.importKey(
    "raw",
    utf8.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sigBuf = await cryptoApi.sign(
    "HMAC",
    key,
    utf8.encode(`${timestamp}.${rawBody}`),
  );
  const bytes = new Uint8Array(sigBuf);
  let expectedHex = "";
  for (let i = 0; i < bytes.length; i++) {
    expectedHex += bytes[i].toString(16).padStart(2, "0");
  }

  return signatures.some((sig) => timingSafeHexEqual(sig, expectedHex));
}
