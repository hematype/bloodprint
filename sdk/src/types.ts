// SPDX-License-Identifier: MIT OR Apache-2.0

export type ActionKind =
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
}

export interface GraphicsSignals {
  webgl_vendor?: string;
  webgl_renderer?: string;
  webgl_caps_hash?: string;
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
  client_rtt_ms?: number;
  edge_timezone?: string;
  asn?: number;
  as_org?: string;
  country?: string;
  is_datacenter?: boolean;
  is_vpn?: boolean;
  is_proxy?: boolean;
  is_tor?: boolean;
  accept_prefers_markdown?: boolean;
  foil_aap_present?: boolean;
  signature_agent?: string;
  signature_verified?: boolean;
  signature_protocol?: string;
}

export interface SignalPayload {
  version: 2;
  action: ActionKind;
  device: DeviceSignals;
  browser: BrowserSignals;
  graphics: GraphicsSignals;
  automation: AutomationSignals;
  behavior: BehaviorSignals;
}

export interface CollectOptions {
  action?: ActionKind;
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
  observation_token: string;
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
  distinct_ips_24h?: number;
}

export type PolicyProfile = "default" | "strict_banking" | "agent_commerce";
export type PolicyMode = "enforce" | "shadow" | "signals_only";

export interface PolicyOptions {
  profile?: PolicyProfile;
  mode?: PolicyMode;
  block_unverified_agents?: boolean;
  allow_verified_agents?: boolean;
  block_threshold?: number;
  hold_threshold?: number;
  step_up_threshold?: number;
  high_value_minor?: number;
}

export interface EvaluateInput {
  observation_token?: string;
  version?: 2;
  action?: ActionKind;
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
}

export interface DeviceSummary {
  device_id: string;
  observation_id: string;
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
  identity_assurance:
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

export interface RuntimeSummary {
  environment: string;
  vm_or_emulator: boolean;
  software_rendering: boolean;
  headless: boolean;
  datacenter_origin: boolean;
  proxy_or_vpn: boolean;
  timezone_mismatch: boolean;
  incognito: boolean;
  mtls_verified: boolean;
  http_protocol?: string;
  tls_version?: string;
  tls_cipher?: string;
  tls_fingerprint?: string;
  client_rtt_ms?: number;
  as_org?: string;
  country?: string;
}

export interface TamperingSummary {
  detected: boolean;
  integrity_status:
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
  would_decide: "allow" | "step_up" | "hold" | "block" | null;
  gated_from?: string;
  shadow_mode: boolean;
  signals_only: boolean;
  policy_profile: string;
  risk_score: number | null;
  risk_band: "low" | "moderate" | "elevated" | "high" | "critical" | null;
  reasons: string[];
  rule_hits: Array<{ rule_id: string; effect: string; reason: string }>;
  factors: Array<{
    code: string;
    layer: string;
    delta: number;
    detail: string;
  }>;
}

export interface DeviceHistory {
  device_id: string;
  match_status: "exact" | "fuzzy_drift" | "new_device";
  drift_components: string[];
  visit_count: number;
  first_seen_at: number;
  first_seen_age_hours: number;
  returning: boolean;
}

export interface EvaluationResponse {
  id: string;
  plan: string;
  transport_provenance: "sealed_browser_receipt" | "direct_request";
  version: 2;
  engine: string;
  status: "complete" | "partial";
  degraded: string[];
  action: string;
  device: DeviceSummary;
  actor: ActorSummary;
  runtime: RuntimeSummary;
  tampering: TamperingSummary;
  behavioral: BehavioralSummary;
  decision: DecisionResult;
  device_history?: DeviceHistory;
}

export interface ConsortiumConsent {
  contribute: boolean;
  consume: boolean;
}

export interface PolicyResponse {
  plan: string;
  policy: PolicyOptions;
  consortium: ConsortiumConsent;
}

export interface SimulatePolicyResponse {
  evaluated_count: number;
  changed_count: number;
  current_distribution: Record<string, number>;
  simulated_distribution: Record<string, number>;
  changes: Array<{
    evaluation_id: string;
    device_id: string;
    action: string;
    risk_score: number;
    from: string;
    to: string;
  }>;
}

export interface EvaluationAuditRow {
  id: string;
  device_id: string;
  action: string;
  actor_kind: string;
  actor_name: string | null;
  decision_action: string;
  would_decide: string;
  gated_from: string | null;
  shadow_mode: number;
  risk_score: number;
  reasons_json: string;
  created_at: number;
}

export interface LiftAnalyticsResponse {
  window_days: number;
  total_evaluations: number;
  shadow_evaluations: number;
  projected_would_block: number;
  projected_would_hold: number;
  projected_would_step_up: number;
  confirmed_fraud_caught: number;
  confirmed_false_positives: number;
  label_maturity_note?: string;
}

export interface ListEntry {
  id: string;
  list_kind: "allow" | "block";
  entity_type: "device_id" | "agent_name" | "asn";
  entity_value: string;
  reason: string;
  owner: string;
  expires_at: number;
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

export interface BloodprintClientOptions {
  apiKey: string;
  /** Defaults to https://bloodprint.dev */
  baseUrl?: string;
  /** Request timeout in milliseconds (defaults to 5000). */
  timeoutMs?: number;
  /** Custom fetch implementation for testing or custom transports. */
  fetch?: typeof fetch;
}
