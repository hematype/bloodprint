// SPDX-License-Identifier: MIT OR Apache-2.0
// Bloodprint thin browser signal collector & sealed observation helper.
import { ensureBehaviorListeners, summarizeBehavior } from "./behavior.ts";
import {
  getStaticProbes,
  probeAutomation,
  resetProbeCache,
  scheduleIdleWarm,
} from "./probes.ts";
import type {
  CollectOptions,
  CollectResult,
  SealOptions,
  SealResult,
  SignalPayload,
} from "./types.ts";

export * from "./types.ts";

const DEFAULT_COLLECT_ENDPOINT = "https://bloodprint.dev/v1/collect";
const DEFAULT_SEAL_TIMEOUT_MS = 4000;

interface NavigatorWithExtras extends Navigator {
  deviceMemory?: number;
  connection?: { rtt?: number };
  userAgentData?: {
    platform?: string;
    mobile?: boolean;
  };
}

/**
 * Start idle pre-warming of static hardware and graphics probes and attach
 * passive interaction listeners. Safe to call in SSR/Node (no-op outside browsers).
 */
export function warm(): void {
  if (typeof globalThis.document === "undefined") return;
  ensureBehaviorListeners();
  scheduleIdleWarm();
}

/**
 * Collect the version-2 Bloodprint signal payload.
 * Static hardware/graphics probes are computed once per page load (with main-thread
 * frame yielding) and cached, so subsequent calls complete in sub-millisecond time.
 */
export async function collect(options?: CollectOptions): Promise<CollectResult> {
  const now = () =>
    typeof performance !== "undefined" ? performance.now() : Date.now();
  const t0 = now();

  ensureBehaviorListeners();
  const snap = await getStaticProbes(Boolean(options?.fresh));

  const nav = (globalThis.navigator || {}) as Partial<NavigatorWithExtras>;
  const scr = (globalThis.screen || {}) as Partial<Screen>;

  let chPlatform: string | undefined;
  let chMobile: boolean | undefined;
  if (nav.userAgentData) {
    chPlatform = nav.userAgentData.platform || undefined;
    chMobile =
      typeof nav.userAgentData.mobile === "boolean"
        ? nav.userAgentData.mobile
        : undefined;
  }

  const dpr =
    typeof globalThis.devicePixelRatio === "number"
      ? Math.round(globalThis.devicePixelRatio * 100)
      : undefined;
  const connRtt =
    nav.connection && typeof nav.connection.rtt === "number"
      ? Math.round(nav.connection.rtt)
      : undefined;

  const payload: SignalPayload = {
    version: 2,
    action: options?.action || "identify",
    device: {
      platform: nav.platform || undefined,
      arch: snap.chArch,
      hardware_concurrency:
        typeof nav.hardwareConcurrency === "number"
          ? nav.hardwareConcurrency
          : undefined,
      device_memory_gb:
        typeof nav.deviceMemory === "number"
          ? Math.round(nav.deviceMemory)
          : undefined,
      max_touch_points:
        typeof nav.maxTouchPoints === "number" ? nav.maxTouchPoints : undefined,
      screen_width: typeof scr.width === "number" ? scr.width : undefined,
      screen_height: typeof scr.height === "number" ? scr.height : undefined,
      color_depth:
        typeof scr.colorDepth === "number" ? scr.colorDepth : undefined,
      pixel_ratio_x100: dpr,
      pointer_type: snap.media.pointer_type,
      color_gamut: snap.media.color_gamut,
      dynamic_range: snap.media.dynamic_range,
      any_hover: snap.media.any_hover,
      incognito_likely: snap.incognitoLikely,
      cookies_enabled:
        typeof nav.cookieEnabled === "boolean" ? nav.cookieEnabled : undefined,
      pdf_viewer_enabled:
        typeof nav.pdfViewerEnabled === "boolean"
          ? nav.pdfViewerEnabled
          : undefined,
      client_net_rtt_ms: connRtt,
      audio_sample_rate: snap.audio.sampleRate,
      audio_channels: snap.audio.channels,
      client_clock_unix: Math.floor(Date.now() / 1000),
    },
    browser: {
      user_agent: nav.userAgent || undefined,
      ch_platform: chPlatform,
      ch_mobile: chMobile,
      vendor: nav.vendor || undefined,
      language: nav.language || undefined,
      languages_count: Array.isArray(nav.languages)
        ? nav.languages.length
        : undefined,
      timezone: snap.tz,
      timezone_offset_min: new Date().getTimezoneOffset(),
      calendar: snap.calendar,
      numbering_system: snap.numberingSystem,
      math_hash: snap.mathHash,
      voices_count: snap.voices.voices_count,
      voices_hash: snap.voices.voices_hash,
    },
    graphics: {
      webgl_vendor: snap.gl.webgl_vendor,
      webgl_renderer: snap.gl.webgl_renderer,
      webgl_caps_hash: snap.gl.webgl_caps_hash,
      webgl_extensions_hash: snap.gl.webgl_extensions_hash,
      webgl_precision_hash: snap.gl.webgl_precision_hash,
      webgpu_vendor: snap.wgpu.webgpu_vendor,
      webgpu_arch: snap.wgpu.webgpu_arch,
      webgpu_limits_hash: snap.wgpu.webgpu_limits_hash,
      canvas_geometry_hash: snap.canvas.canvas_geometry_hash,
      canvas_hash: snap.canvas.canvas_hash,
      canvas_unstable: snap.canvas.canvas_unstable,
      audio_hash: snap.audio.audioHash,
      fonts_hash: snap.fonts.fonts_hash,
      font_count: snap.fonts.font_count,
    },
    automation: probeAutomation(),
    behavior: summarizeBehavior(),
  };

  const elapsed = Math.round((now() - t0) * 100) / 100;
  return { collect_ms: elapsed, payload };
}

/**
 * Collect signals and obtain a short-lived HMAC-sealed `observation_token` from
 * the Bloodprint edge endpoint (`POST /v1/collect`) in a single call.
 * Send the returned `observation_token` to your backend and pass it to `POST /v1/evaluate`.
 */
export async function seal(options?: SealOptions): Promise<SealResult> {
  const { collect_ms, payload } = await collect(options);
  const endpoint = options?.endpoint ?? DEFAULT_COLLECT_ENDPOINT;
  const fetchFn = options?.fetch ?? globalThis.fetch;
  if (typeof fetchFn !== "function") {
    throw new Error("Bloodprint seal() requires a fetch implementation");
  }

  const timeoutMs = options?.timeoutMs ?? DEFAULT_SEAL_TIMEOUT_MS;
  const controller =
    typeof AbortController !== "undefined" ? new AbortController() : undefined;
  const timer = controller
    ? setTimeout(() => controller.abort(), timeoutMs)
    : undefined;

  try {
    // Use CORS-safelisted text/plain so cross-origin browsers skip the OPTIONS preflight RTT.
    const resp = await fetchFn(endpoint, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=UTF-8" },
      body: JSON.stringify(payload),
      signal: controller?.signal,
    });
    if (!resp.ok) {
      let code = `http_${resp.status}`;
      try {
        const errBody = (await resp.json()) as { error?: string };
        if (errBody?.error) code = errBody.error;
      } catch {
        // Keep HTTP status code.
      }
      throw new Error(`Bloodprint collect failed (${resp.status}): ${code}`);
    }
    const data = (await resp.json()) as {
      observation_token?: string;
      expires_in?: number;
    };
    if (!data?.observation_token) {
      throw new Error("Bloodprint collect returned no observation_token");
    }
    return {
      observation_token: data.observation_token,
      expires_in: typeof data.expires_in === "number" ? data.expires_in : 120,
      collect_ms,
    };
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

/** Clear the cached static probe snapshot (useful in tests or SPA hardware changes). */
export function resetCache(): void {
  resetProbeCache();
}

/** Shorthand namespace exported as `bp` in ESM and `window.bp` via the CDN bundle. */
export const bp = {
  warm,
  collect,
  seal,
  resetCache,
} as const;

export default bp;
