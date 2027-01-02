// SPDX-License-Identifier: MIT OR Apache-2.0

export type EventType =
  | "identify"
  | "login"
  | "signup"
  | "payee_add"
  | "payment"
  | "checkout"
  | "api_call";

export interface DeviceSignals {
  platform?: string;
  arch?: string;
  hardware_concurrency?: number;
  device_memory_gb?: number;
  max_touch_points?: number;
  screen_width?: number;
  screen_height?: number;
  color_depth?: number;
  pixel_ratio_x100?: number;
  pointer_type?: string;
  color_gamut?: string;
  dynamic_range?: string;
  incognito_likely?: boolean;
  cookies_enabled?: boolean;
  client_net_rtt_ms?: number;
  audio_sample_rate?: number;
  audio_channels?: number;
  pdf_viewer_enabled?: boolean;
  any_hover?: boolean;
  client_clock_unix?: number;
  timezone_dst_mismatch?: boolean;
}

export interface BrowserSignals {
  user_agent?: string;
  ch_ua?: string;
  ch_platform?: string;
  ch_mobile?: boolean;
  vendor?: string;
  language?: string;
  languages_count?: number;
  timezone?: string;
  timezone_offset_min?: number;
  calendar?: string;
  numbering_system?: string;
  math_hash?: string;
  voices_count?: number;
  voices_hash?: string;
  js_engine?: "v8" | "spidermonkey" | "jsc";
}

export interface GraphicsSignals {
  webgl_vendor?: string;
  webgl_renderer?: string;
  webgl_caps_hash?: string;
  webgl_extensions_hash?: string;
  webgl_precision_hash?: string;
  worker_webgl_mismatch?: boolean;
  webgpu_vendor?: string;
  webgpu_arch?: string;
  webgpu_limits_hash?: string;
  canvas_geometry_hash?: string;
  canvas_hash?: string;
  canvas_unstable?: boolean;
  audio_hash?: string;
  fonts_hash?: string;
  font_count?: number;
}

export interface AutomationSignals {
  webdriver?: boolean;
  cdp_detected?: boolean;
  playwright_detected?: boolean;
  puppeteer_detected?: boolean;
  selenium_detected?: boolean;
  phantom_detected?: boolean;
  worker_navigator_mismatch?: boolean;
  iframe_navigator_mismatch?: boolean;
  chrome_runtime_missing?: boolean;
  plugins_count?: number;
  permission_inconsistency?: boolean;
  zero_outer_dimensions?: boolean;
  native_fn_tampered?: boolean;
  prototype_lies_count?: number;
  eval_length_anomaly?: boolean;
  own_prop_lies_count?: number;
  webdriver_descriptor_tampered?: boolean;
  headless_window_geometry?: boolean;
  bidi_or_stealth_detected?: boolean;
}

export interface BehaviorSignals {
  input_modality?: "none" | "mouse" | "touch" | "keyboard" | "mixed";
  pointer_events?: number;
  mouse_entropy?: number;
  straightness_x100?: number;
  no_path_click_rate_x100?: number;
  center_click_ratio_x100?: number;
  fast_fitts_ratio_x100?: number;
  apparent_jump_count?: number;
  untrusted_events?: number;
  zero_movement_move_ratio_x100?: number;
  median_click_hold_ms?: number;
  sub10ms_click_hold_ratio_x100?: number;
  dead_still_think_pauses?: number;
  scroll_synthetic_ratio_x100?: number;
  key_events?: number;
  median_key_hold_ms?: number;
  sub10ms_hold_ratio_x100?: number;
  avg_key_cadence_ms?: number;
  iki_std_ms?: number;
  pause_burst_cycles?: number;
  segmented_entry_bursts?: number;
  programmatic_fill_count?: number;
  session_handoff_detected?: boolean;
  visibility_switches?: number;
  paste_detected?: boolean;
  paste_field_count?: number;
  hesitation_before_submit_ms?: number;
  dwell_ms?: number;
  active_call_or_screenshare?: boolean;
}

export interface NetworkSignals {
  http_protocol?: string;
  tls_version?: string;
  tls_cipher?: string;
  tls_ciphers_sha1?: string;
  tls_extensions_sha1?: string;
  tls_hello_len?: number;
  tls_kex_group?: string;
  mtls_cert_sha256?: string;
  mtls_verified?: boolean;
  ja3_hash?: string;
  ja4_hash?: string;
  ja4_browser_ratio_x100?: number;
  ja4_heuristic_ratio_x100?: number;
  cf_bot_score?: number;
  cf_verified_bot?: boolean;
  cf_signed_agent?: boolean;
  cf_corporate_proxy?: boolean;
  verified_bot_category?: string;
  client_rtt_ms?: number;
  request_priority?: string;
  accept_encoding?: string;
  edge_timezone?: string;
  asn?: number;
  as_org?: string;
  country?: string;
  is_datacenter?: boolean;
  is_vpn?: boolean;
  is_proxy?: boolean;
  is_tor?: boolean;
  privacy_relay?: boolean;
  sec_fetch_present?: boolean;
  accept_language_present?: boolean;
  accept_prefers_markdown?: boolean;
  foil_aap_present?: boolean;
  signature_agent?: string;
  signature_verified?: boolean;
  signature_protocol?: string;
}

export interface SignalPayload {
  version: 3;
  event_type: EventType;
  device: DeviceSignals;
  browser: BrowserSignals;
  graphics: GraphicsSignals;
  automation: AutomationSignals;
  behavior: BehaviorSignals;
}

export interface CollectOptions {
  event_type?: EventType;
  /** Force a fresh probe pass instead of reusing cached static hardware/graphics signals. */
  fresh?: boolean;
}

export interface CollectResult {
  collect_ms: number;
  payload: SignalPayload;
}

export interface SealOptions extends CollectOptions {
  /** Override the collection endpoint (defaults to https://bloodprint.dev/v1/collect). */
  endpoint?: string;
  /** Abort the network request after this many milliseconds (defaults to 4000). */
  timeoutMs?: number;
  /** Custom fetch implementation for testing or non-browser runtimes. */
  fetch?: typeof fetch;
}

export interface SealResult {
  sealed_token: string;
  expires_in: number;
  collect_ms: number;
}

export interface TransactionContext {
  amount_minor?: number;
  currency?: string;
  payee_is_new?: boolean;
  account_age_days?: number;
}

export interface AgentMandate {
  /** Signed JWS mandate token (Stripe SPT, Google AP2, Visa TAP, Mastercard Agent Pay). */
  token?: string;
  agent_id?: string;
  max_amount_minor?: number;
  currency?: string;
  allowed_actions?: string[];
  human_present?: boolean;
  expires_at?: number;
  verified?: boolean;
}

export interface VelocitySignals {
  device_seen_count?: number;
  device_first_seen_age_hours?: number;
  accounts_on_device_24h?: number;
  failed_logins_1h?: number;
  payments_1h?: number;
  signups_1h?: number;
  distinct_ips_24h?: number;
}

export type PolicyProfile = "default" | "strict_banking" | "agent_commerce";
export type PolicyMode = "enforce" | "shadow" | "signals_only";
export type CapBehavior = "hard_cap" | "soft_cap_alert";
export type DecisionEffect = "allow" | "step_up" | "hold" | "block";

export interface CustomPolicyRule {
  id: string;
  event_type?: EventType | "*";
  actor_kind?:
    | "human"
    | "ai_agent"
    | "crawler"
    | "automation_bot"
    | "monitoring"
    | "unknown"
    | "*";
  require_reason?: string;
  min_risk_score?: number;
  min_amount_minor?: number;
  effect: DecisionEffect;
  mode?: "enforce" | "shadow";
  enabled?: boolean;
}

export interface PolicyOptions {
  profile?: PolicyProfile;
  mode?: PolicyMode;
  block_unverified_agents?: boolean;
  allow_verified_agents?: boolean;
  block_threshold?: number;
  hold_threshold?: number;
  step_up_threshold?: number;
  high_value_minor?: number;
  cap_behavior?: CapBehavior;
  /**
   * Selective Day-31 rule ramp: when `mode: "shadow"`, rules listed here still enforce
   * live while all other rules remain shadow-scored.
   */
  enforced_rules?: string[];
  custom_rules?: CustomPolicyRule[];
}

export interface EvaluateInput {
  sealed_token?: string;
  version?: 3;
  event_type?: EventType;
  now_unix?: number;
  device?: DeviceSignals;
  browser?: BrowserSignals;
  graphics?: GraphicsSignals;
  automation?: AutomationSignals;
  behavior?: BehaviorSignals;
  network?: NetworkSignals;
  transaction?: TransactionContext;
  mandate?: AgentMandate;
  velocity?: VelocitySignals;
  policy?: PolicyOptions;
  subject?: { account_ref?: string };
  outcome?: { failed_login?: boolean };
}

export interface DeviceSummary {
  /** `dev_` plus 24 lowercase Crockford Base32 characters for every persistence level. */
  device_id: string;
  credential_id?: string;
  persistence: "strong" | "moderate" | "edge_only";
  confidence: number;
  signal_coverage: number;
  cookieless: boolean;
  incognito_resilient: boolean;
  os: string;
  browser: string;
  device_class: string;
  signal_count: number;
  components: {
    hardware?: string;
    graphics?: string;
    render?: string;
    locale?: string;
    browser?: string;
    network?: string;
  };
}

export interface ActorSummary {
  kind:
    | "human"
    | "ai_agent"
    | "crawler"
    | "automation_bot"
    | "monitoring"
    | "unknown";
  is_bot: boolean;
  is_ai_agent: boolean;
  is_crawler: boolean;
  verification:
    | "verified"
    | "observed"
    | "claimed"
    | "inferred"
    | "spoofed"
    | "unknown";
  automation_mode: string;
  confidence: number;
  name?: string;
  provider?: string;
  category?: string;
  harness?: string;
  signature_protocol?: string;
}

export interface EnvironmentSummary {
  kind: string;
  headless: boolean;
  incognito: boolean;
  vm_or_emulator: boolean;
  software_rendering: boolean;
}

export interface NetworkSummary {
  country?: string;
  as_org?: string;
  proxy_or_vpn: boolean;
  privacy_relay?: boolean;
  datacenter_origin: boolean;
  timezone_mismatch: boolean;
  mtls_verified: boolean;
  http_protocol?: string;
  tls_version?: string;
  tls_cipher?: string;
  tls_fingerprint?: string;
  client_rtt_ms?: number;
}

export interface IntegritySummary {
  detected: boolean;
  status:
    | "consistent"
    | "inconsistent"
    | "restricted"
    | "unstable"
    | "unavailable";
  score: number;
  flags: string[];
}

export interface BehavioralSummary {
  mode: string;
  input_modality: string;
  handoff_detected: boolean;
  signals: string[];
}

export interface DecisionResult {
  action: "allow" | "step_up" | "hold" | "block" | "none";
  recommended_action: "allow" | "step_up" | "hold" | "block" | null;
  downgraded_from?: string;
  confidence_gated?: boolean;
  shadow_mode: boolean;
  signals_only: boolean;
  policy_profile: string;
  risk_score: number | null;
  risk_level: "low" | "moderate" | "elevated" | "high" | "critical" | null;
  confidence?: number;
  false_positive_risk?: "low" | "moderate" | "elevated";
  reason_codes: string[];
  matched_rules: Array<{ rule_id: string; effect: string; reason: string }>;
  factors: Array<{
    code: string;
    layer: string;
    delta: number;
    detail: string;
  }>;
}

export interface DeviceHistory {
  device_id: string;
  match_status: "exact" | "fuzzy" | "new";
  changed_components: string[];
  visit_count: number;
  first_seen_at: number;
  first_seen_age_hours: number;
  returning: boolean;
}

export interface MandateSummary {
  status: "verified" | "declared" | "unverified" | "invalid";
  protocol: string | null;
  issuer: string | null;
}

export interface EvaluationResponse {
  id: string;
  /** Exact observation ID with `evt_` plus 24 lowercase Crockford Base32 characters. */
  event_id: string;
  plan: string;
  signal_source: "first_party_proxy" | "browser_sdk" | "server_only";
  mandate?: MandateSummary;
  version: 3;
  engine: string;
  status: "complete" | "partial";
  degraded: string[];
  event_type: string;
  device: DeviceSummary;
  actor: ActorSummary;
  environment: EnvironmentSummary;
  network: NetworkSummary;
  integrity: IntegritySummary;
  behavioral: BehavioralSummary;
  decision: DecisionResult;
  device_history?: DeviceHistory;
}

export type ConsortiumPool = "commercial" | "financial_314b";

export interface ConsortiumConsent {
  contribute: boolean;
  consume: boolean;
  pool?: ConsortiumPool;
}

export interface PolicyResponse {
  plan: string;
  policy: PolicyOptions;
  consortium: ConsortiumConsent;
}

export interface SimulatePolicyResponse {
  sample_size: number;
  candidate_thresholds: {
    step_up_threshold: number;
    hold_threshold: number;
    block_threshold: number;
    block_unverified_agents: boolean;
    enforced_rules?: string[];
  };
  changed_decisions: number;
  before_distribution: Record<string, number>;
  after_distribution: Record<string, number>;
}

export interface EvaluationAuditRow {
  id: string;
  device_id: string;
  event_type: string;
  actor_kind: string;
  actor_name: string | null;
  verification: string;
  risk_score: number | null;
  enforced_action: string;
  recommended_action: string | null;
  shadow_mode: number;
  policy_profile: string;
  downgraded_from: string | null;
  reason_codes_json: string;
  matched_rules_json: string;
  created_at: number;
}

export interface LiftAnalyticsResponse {
  window_days: number;
  total_evaluations: number;
  shadow_evaluations: number;
  projected_rates_pct: {
    block: number;
    hold: number;
    step_up: number;
    total_intervention: number;
  };
  outcomes: {
    labeled_events: number;
    confirmed_fraud_caught: number;
    confirmed_fraud_missed: number;
    false_positives: number;
    false_positives_per_fraud_caught: number | null;
  };
  label_maturity: string;
  actor_breakdown: Record<string, number>;
  top_firing_rules: Array<{ rule_id: string; count: number }>;
}

export interface ListEntry {
  id: string;
  list_kind: "allow" | "block";
  entity_type: "device_id" | "agent_name" | "asn";
  entity_value: string;
  reason: string;
  owner: string;
  expires_at: number;
  hit_count: number;
  created_at: number;
}

export interface AddListEntryInput {
  list_kind: "allow" | "block";
  entity_type: "device_id" | "agent_name" | "asn";
  entity_value: string;
  reason: string;
  owner: string;
  ttl_days?: number;
}

export type WebhookFilterExpression =
  | "all"
  | "decision.action == 'block'"
  | "decision.action == 'hold'"
  | "decision.action == 'step_up'"
  | "decision.action != 'allow'"
  | "actor.is_ai_agent"
  | "actor.is_bot"
  | "shadow_matched"
  | `rule:${string}`;

export interface WebhookEndpoint {
  id: string;
  url: string;
  event_types: string | string[];
  filter_expr: string;
  active?: number;
  created_at?: number;
}

export interface CreatedWebhookEndpoint extends WebhookEndpoint {
  secret: string;
  event_types: string[];
}

export interface WebhookDelivery {
  id: string;
  delivery_id?: string;
  endpoint_id: string;
  event_id: string;
  event_type: string;
  status: string;
  attempts: number;
  last_http_status: number | null;
  created_at: number;
  delivered_at: number | null;
}

export interface CreateWebhookInput {
  url: string;
  filter_expr?: WebhookFilterExpression;
  event_types?: Array<"evaluation.completed" | "evaluation.shadow_matched" | "*">;
}

export interface ReplayWebhookResponse {
  delivery_id: string;
  status: "delivered" | "failed";
  http_status: number | null;
}

export type FeedbackLabel =
  | "confirmed_fraud"
  | "chargeback"
  | "false_positive"
  | "authorized_agent"
  | "legitimate";

export interface FeedbackInput {
  device_id: string;
  label: FeedbackLabel;
  evaluation_id?: string;
  assessment?: "correct" | "incorrect" | "unknown";
  confidence?: "confirmed" | "suspected";
  external_id?: string;
}

export interface FeedbackResponse {
  id: string;
  recorded: boolean;
  label: FeedbackLabel;
  assessment: string;
  confidence: string;
}

export interface TenantDomain {
  id: string;
  hostname: string;
  status: "pending" | "verified";
  cname_target: string;
  verification_token: string;
  created_at: number;
  verified_at: number | null;
}

export interface ProxyKeyInfo {
  key_id: string;
  secret?: string;
  created_at: number;
}

export interface EvidencePackResponse {
  schema_version: string;
  engine: string;
  generated_at: string;
  window_days: number;
  intended_use: string;
  limitations: string[];
  active_policy: Record<string, unknown>;
  consortium: ConsortiumConsent;
  summary: {
    total_evaluations: number;
    shadow_evaluations: number;
    decision_distribution: Record<string, number>;
    actor_distribution: Record<string, number>;
    confidence_gate_downgrades: number;
    lift: Pick<
      LiftAnalyticsResponse,
      "projected_rates_pct" | "outcomes" | "label_maturity"
    >;
  };
  zero_pii_attestation: boolean;
}

export interface BloodprintClientOptions {
  /** Server-side Bloodprint Cloud secret key. Live keys start with `bp_sk_live_`. */
  apiKey: string;
  /** Defaults to https://bloodprint.dev */
  baseUrl?: string;
  /** Request timeout in milliseconds (defaults to 5000). */
  timeoutMs?: number;
  /** Custom fetch implementation for testing or custom transports. */
  fetch?: typeof fetch;
}
