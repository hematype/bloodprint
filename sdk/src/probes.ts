// SPDX-License-Identifier: MIT OR Apache-2.0
// Open-core non-blocking browser signal probes for cookieless device ID and standard automation signals.
// Proprietary anti-stealth and evasion probes live exclusively in the hosted Bloodprint Cloud bp.js bundle.
import type {
  AutomationSignals,
  BrowserSignals,
  DeviceSignals,
  GraphicsSignals,
} from "./types.ts";

type AnyRecord = Record<string, unknown>;

interface NavigatorWithExtras extends Navigator {
  deviceMemory?: number;
  connection?: { rtt?: number };
  gpu?: {
    requestAdapter?: () => Promise<{
      info?: { vendor?: string; architecture?: string };
      limits?: Record<string, unknown>;
    } | null>;
  };
  userAgentData?: {
    platform?: string;
    mobile?: boolean;
    getHighEntropyValues?: (hints: string[]) => Promise<{ architecture?: string }>;
  };
}

interface GlobalWithExtras {
  navigator?: NavigatorWithExtras;
  document?: Document;
  screen?: Screen;
  devicePixelRatio?: number;
  outerWidth?: number;
  outerHeight?: number;
  matchMedia?: (query: string) => MediaQueryList;
  speechSynthesis?: SpeechSynthesis;
  OfflineAudioContext?: typeof OfflineAudioContext;
  webkitOfflineAudioContext?: typeof OfflineAudioContext;
  scheduler?: { yield?: () => Promise<void> };
  requestIdleCallback?: (cb: () => void, opts?: { timeout?: number }) => number;
  chrome?: { runtime?: unknown };
  _selenium?: unknown;
  __selenium_unwrapped?: unknown;
  __webdriver_evaluate?: unknown;
  __driver_evaluate?: unknown;
  __playwright?: unknown;
  __pw_manual?: unknown;
  __PW_inspect?: unknown;
  __puppeteer_evaluation_script__?: unknown;
  _phantom?: unknown;
  callPhantom?: unknown;
}

const g = globalThis as unknown as GlobalWithExtras;

function fnv1a32(str: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

function yieldFrame(): Promise<void> {
  if (typeof g.scheduler?.yield === "function") {
    return g.scheduler.yield();
  }
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function probeWebGL(): Pick<
  GraphicsSignals,
  | "webgl_vendor"
  | "webgl_renderer"
  | "webgl_caps_hash"
  | "webgl_extensions_hash"
  | "webgl_precision_hash"
> {
  try {
    if (typeof g.document?.createElement !== "function") return {};
    const canvas = g.document.createElement("canvas");
    const gl = (canvas.getContext("webgl2") ||
      canvas.getContext("webgl") ||
      canvas.getContext("experimental-webgl")) as WebGLRenderingContext | null;
    if (!gl) return {};
    const dbg = gl.getExtension("WEBGL_debug_renderer_info");
    const vendor = dbg
      ? gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL)
      : gl.getParameter(gl.VENDOR);
    const renderer = dbg
      ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)
      : gl.getParameter(gl.RENDERER);
    const caps = [
      gl.getParameter(gl.MAX_TEXTURE_SIZE),
      gl.getParameter(gl.MAX_CUBE_MAP_TEXTURE_SIZE),
      gl.getParameter(gl.MAX_RENDERBUFFER_SIZE),
      gl.getParameter(gl.MAX_VERTEX_ATTRIBS),
      gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS),
      gl.getParameter(gl.MAX_COMBINED_TEXTURE_IMAGE_UNITS),
    ];
    let extHash: string | undefined;
    try {
      const exts = gl.getSupportedExtensions();
      if (Array.isArray(exts) && exts.length > 0) {
        extHash = fnv1a32(exts.slice().sort().join(","));
      }
    } catch {
      // Ignore restricted extension queries.
    }
    let precHash: string | undefined;
    try {
      if (typeof gl.getShaderPrecisionFormat === "function") {
        const p1 = gl.getShaderPrecisionFormat(gl.VERTEX_SHADER, gl.HIGH_FLOAT);
        const p2 = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT);
        const p3 = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_INT);
        precHash = fnv1a32(
          [
            p1?.rangeMin, p1?.rangeMax, p1?.precision,
            p2?.rangeMin, p2?.rangeMax, p2?.precision,
            p3?.rangeMin, p3?.rangeMax, p3?.precision,
          ].join("|"),
        );
      }
    } catch {
      // Ignore precision query errors.
    }
    return {
      webgl_vendor: typeof vendor === "string" ? vendor.slice(0, 128) : undefined,
      webgl_renderer:
        typeof renderer === "string" ? renderer.slice(0, 128) : undefined,
      webgl_caps_hash: fnv1a32(caps.join("|")),
      webgl_extensions_hash: extHash,
      webgl_precision_hash: precHash,
    };
  } catch {
    return {};
  }
}

function probeWebGPU(): Promise<
  Pick<GraphicsSignals, "webgpu_vendor" | "webgpu_arch" | "webgpu_limits_hash">
> {
  return new Promise((resolve) => {
    try {
      const gpu = g.navigator?.gpu;
      if (!gpu || typeof gpu.requestAdapter !== "function") {
        resolve({});
        return;
      }
      let done = false;
      const timer = setTimeout(() => {
        if (!done) {
          done = true;
          resolve({});
        }
      }, 150);
      gpu
        .requestAdapter()
        .then((adapter) => {
          if (done) return;
          done = true;
          clearTimeout(timer);
          if (!adapter) {
            resolve({});
            return;
          }
          const info = adapter.info || {};
          const lim = adapter.limits || {};
          const limStr = [
            lim.maxTextureDimension2D,
            lim.maxBindGroups,
            lim.maxBufferSize,
            lim.maxComputeInvocationsPerWorkgroup,
            lim.maxComputeWorkgroupStorageSize,
          ].join("|");
          resolve({
            webgpu_vendor:
              typeof info.vendor === "string" && info.vendor
                ? info.vendor.slice(0, 64)
                : undefined,
            webgpu_arch:
              typeof info.architecture === "string" && info.architecture
                ? info.architecture.slice(0, 64)
                : undefined,
            webgpu_limits_hash: fnv1a32(limStr),
          });
        })
        .catch(() => {
          if (!done) {
            done = true;
            clearTimeout(timer);
            resolve({});
          }
        });
    } catch {
      resolve({});
    }
  });
}

function drawCanvasGeometry(): string | undefined {
  if (typeof g.document?.createElement !== "function") return undefined;
  const c = g.document.createElement("canvas");
  c.width = 160;
  c.height = 48;
  const ctx = c.getContext("2d");
  if (!ctx) return undefined;
  ctx.fillStyle = "#f4ecee";
  ctx.fillRect(0, 0, 160, 48);
  ctx.strokeStyle = "rgba(158, 11, 37, 0.8)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(42, 24, 16, 0, Math.PI * 1.5, false);
  ctx.lineTo(128, 36);
  ctx.bezierCurveTo(108, 6, 76, 42, 58, 12);
  ctx.stroke();
  return fnv1a32(c.toDataURL());
}

function probeCanvas(): Pick<
  GraphicsSignals,
  "canvas_geometry_hash" | "canvas_hash" | "canvas_unstable"
> {
  try {
    const g1 = drawCanvasGeometry();
    const g2 = drawCanvasGeometry();
    const unstable = Boolean(g1 && g2 && g1 !== g2);

    let textHash: string | undefined;
    if (typeof g.document?.createElement === "function") {
      const c = g.document.createElement("canvas");
      c.width = 240;
      c.height = 60;
      const ctx = c.getContext("2d");
      if (ctx) {
        ctx.textBaseline = "alphabetic";
        ctx.fillStyle = "#f4ecee";
        ctx.fillRect(0, 0, 240, 60);
        ctx.fillStyle = "#9e0b25";
        ctx.font = "16px 'Helvetica Neue', Arial, sans-serif";
        ctx.fillText("Bloodprint\u2009v2\u26650123456789", 8, 28);
        textHash = fnv1a32(c.toDataURL());
      }
    }
    return {
      canvas_geometry_hash: unstable ? undefined : g1,
      canvas_hash: unstable ? undefined : textHash,
      canvas_unstable: unstable,
    };
  } catch {
    return {};
  }
}

function probeFonts(): Pick<GraphicsSignals, "fonts_hash" | "font_count"> {
  try {
    if (typeof g.document?.createElement !== "function") return {};
    const c = g.document.createElement("canvas");
    const ctx = c.getContext("2d");
    if (!ctx) return {};
    const sample = "mmlliWW01@#";
    const bases = ["monospace", "sans-serif", "serif"];
    const baseWidths: Record<string, number> = {};
    for (let i = 0; i < bases.length; i++) {
      ctx.font = `72px ${bases[i]}`;
      baseWidths[bases[i]] = ctx.measureText(sample).width;
    }
    const candidates = [
      "Arial", "Avenir", "Calibri", "Cambria", "Cantarell", "Consolas",
      "Courier New", "DejaVu Sans", "Fira Sans", "Georgia", "Helvetica Neue",
      "Inter", "Liberation Sans", "Menlo", "Monaco", "Noto Sans", "Optima",
      "Palatino", "Roboto", "Segoe UI", "SF Pro Display", "Times New Roman",
      "Trebuchet MS", "Ubuntu", "Verdana",
    ];
    const found: string[] = [];
    for (let j = 0; j < candidates.length; j++) {
      const name = candidates[j];
      let detected = false;
      for (let k = 0; k < bases.length; k++) {
        ctx.font = `72px '${name}', ${bases[k]}`;
        if (Math.abs(ctx.measureText(sample).width - baseWidths[bases[k]]) > 0.01) {
          detected = true;
          break;
        }
      }
      if (detected) found.push(name);
    }
    return {
      fonts_hash: fnv1a32(found.join(",")),
      font_count: found.length,
    };
  } catch {
    return {};
  }
}

function probeVoices(): Pick<BrowserSignals, "voices_count" | "voices_hash"> {
  try {
    const ss = g.speechSynthesis;
    if (!ss || typeof ss.getVoices !== "function") return {};
    const vs = ss.getVoices();
    if (!Array.isArray(vs) || vs.length === 0) return {};
    const sig = vs
      .slice(0, 40)
      .map((v) => `${v.lang || ""}:${v.localService ? "L" : "R"}`)
      .sort()
      .join("|");
    return {
      voices_count: vs.length,
      voices_hash: fnv1a32(sig),
    };
  } catch {
    return {};
  }
}

function probeMathHash(): string | undefined {
  try {
    const vals = [
      Math.acos(0.12312423423423424),
      Math.acosh(1e308),
      Math.asinh(1),
      Math.atanh(0.5),
      Math.cbrt(100),
      Math.cosh(10),
      Math.expm1(1),
      Math.sinh(1),
      Math.tan(-1e300),
    ];
    return fnv1a32(vals.map(String).join("|"));
  } catch {
    return undefined;
  }
}

function probeMedia(): Pick<
  DeviceSignals,
  "pointer_type" | "color_gamut" | "dynamic_range" | "any_hover"
> {
  try {
    const mm = g.matchMedia;
    if (typeof mm !== "function") return {};
    const pointer = mm("(pointer: fine)").matches
      ? "fine"
      : mm("(pointer: coarse)").matches
        ? "coarse"
        : "none";
    const gamut = mm("(color-gamut: rec2020)").matches
      ? "rec2020"
      : mm("(color-gamut: p3)").matches
        ? "p3"
        : mm("(color-gamut: srgb)").matches
          ? "srgb"
          : undefined;
    const dyn = mm("(dynamic-range: high)").matches ? "high" : "standard";
    const anyHover = mm("(any-hover: hover)").matches;
    return {
      pointer_type: pointer,
      color_gamut: gamut,
      dynamic_range: dyn,
      any_hover: anyHover,
    };
  } catch {
    return {};
  }
}

interface AudioProbeResult {
  audioHash: string | undefined;
  sampleRate: number | undefined;
  channels: number | undefined;
}

function probeAudio(): Promise<AudioProbeResult> {
  return new Promise((resolve) => {
    try {
      const Ctx = g.OfflineAudioContext || g.webkitOfflineAudioContext;
      if (!Ctx) {
        resolve({ audioHash: undefined, sampleRate: undefined, channels: undefined });
        return;
      }
      const ctx = new Ctx(1, 4410, 44100);
      const sampleRate =
        typeof ctx.sampleRate === "number" ? Math.round(ctx.sampleRate) : undefined;
      const channels =
        typeof ctx.destination?.maxChannelCount === "number"
          ? ctx.destination.maxChannelCount
          : undefined;
      const osc = ctx.createOscillator();
      osc.type = "triangle";
      osc.frequency.value = 10000;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -50;
      comp.knee.value = 40;
      comp.ratio.value = 12;
      comp.attack.value = 0;
      comp.release.value = 0.25;
      osc.connect(comp);
      comp.connect(ctx.destination);
      osc.start(0);
      let done = false;
      const timer = setTimeout(() => {
        if (!done) {
          done = true;
          resolve({ audioHash: undefined, sampleRate, channels });
        }
      }, 70);
      ctx.oncomplete = (ev) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        try {
          const ch = ev.renderedBuffer.getChannelData(0);
          let sum = 0;
          for (let i = 450; i < 550 && i < ch.length; i++) sum += Math.abs(ch[i]);
          resolve({
            audioHash: fnv1a32(sum.toFixed(10)),
            sampleRate,
            channels,
          });
        } catch {
          resolve({ audioHash: undefined, sampleRate, channels });
        }
      };
      ctx.startRendering();
    } catch {
      resolve({ audioHash: undefined, sampleRate: undefined, channels: undefined });
    }
  });
}

function probeIncognito(): Promise<boolean> {
  return new Promise((resolve) => {
    try {
      const storage = g.navigator?.storage;
      if (storage && typeof storage.estimate === "function") {
        let done = false;
        const timer = setTimeout(() => {
          if (!done) {
            done = true;
            resolve(false);
          }
        }, 40);
        storage
          .estimate()
          .then((est) => {
            if (done) return;
            done = true;
            clearTimeout(timer);
            resolve(
              typeof est.quota === "number" &&
                est.quota > 0 &&
                est.quota < 120 * 1024 * 1024,
            );
          })
          .catch(() => {
            if (!done) {
              done = true;
              clearTimeout(timer);
              resolve(false);
            }
          });
        return;
      }
    } catch {
      // Fall through to false.
    }
    resolve(false);
  });
}

function probeHighEntropyArch(): Promise<string | undefined> {
  return new Promise((resolve) => {
    try {
      const uad = g.navigator?.userAgentData;
      if (!uad || typeof uad.getHighEntropyValues !== "function") {
        resolve(undefined);
        return;
      }
      let done = false;
      const timer = setTimeout(() => {
        if (!done) {
          done = true;
          resolve(undefined);
        }
      }, 40);
      uad
        .getHighEntropyValues(["architecture"])
        .then((hi) => {
          if (done) return;
          done = true;
          clearTimeout(timer);
          resolve(hi?.architecture ? String(hi.architecture) : undefined);
        })
        .catch(() => {
          if (!done) {
            done = true;
            clearTimeout(timer);
            resolve(undefined);
          }
        });
    } catch {
      resolve(undefined);
    }
  });
}

export interface StaticProbeSnapshot {
  gl: ReturnType<typeof probeWebGL>;
  wgpu: Awaited<ReturnType<typeof probeWebGPU>>;
  canvas: ReturnType<typeof probeCanvas>;
  fonts: ReturnType<typeof probeFonts>;
  voices: ReturnType<typeof probeVoices>;
  mathHash: string | undefined;
  media: ReturnType<typeof probeMedia>;
  audio: AudioProbeResult;
  incognitoLikely: boolean;
  chArch: string | undefined;
  tz: string | undefined;
  calendar: string | undefined;
  numberingSystem: string | undefined;
}

let cachedStaticPromise: Promise<StaticProbeSnapshot> | null = null;
let warmScheduled = false;

async function runStaticProbes(urgent: boolean): Promise<StaticProbeSnapshot> {
  let tz: string | undefined;
  let calendar: string | undefined;
  let numberingSystem: string | undefined;
  try {
    const opts = Intl.DateTimeFormat().resolvedOptions();
    tz = opts.timeZone;
    calendar = opts.calendar;
    numberingSystem = opts.numberingSystem;
  } catch {
    // Ignore missing Intl.
  }

  const gl = probeWebGL();
  const asyncBatch = Promise.all([
    probeAudio(),
    probeIncognito(),
    probeWebGPU(),
    probeHighEntropyArch(),
  ]);

  if (!urgent) await yieldFrame();
  const canvas = probeCanvas();
  if (!urgent) await yieldFrame();
  const fonts = probeFonts();
  if (!urgent) await yieldFrame();

  const voices = probeVoices();
  const mathHash = probeMathHash();
  const media = probeMedia();
  const [audio, incognitoLikely, wgpu, chArch] = await asyncBatch;

  return {
    gl,
    wgpu,
    canvas,
    fonts,
    voices,
    mathHash,
    media,
    audio,
    incognitoLikely,
    chArch,
    tz,
    calendar,
    numberingSystem,
  };
}

export async function getStaticProbes(
  fresh = false,
  urgent = false,
): Promise<StaticProbeSnapshot> {
  if (fresh || !cachedStaticPromise) {
    cachedStaticPromise = runStaticProbes(urgent);
  }
  return cachedStaticPromise;
}

export function scheduleIdleWarm(): void {
  if (warmScheduled || cachedStaticPromise) return;
  warmScheduled = true;
  const run = () => {
    void getStaticProbes(false, false);
  };
  if (typeof g.requestIdleCallback === "function") {
    g.requestIdleCallback(run, { timeout: 1200 });
  } else {
    setTimeout(run, 80);
  }
}

export function resetProbeCache(): void {
  cachedStaticPromise = null;
  warmScheduled = false;
}

export function probeAutomation(): AutomationSignals {
  const nav = (g.navigator || {}) as Partial<NavigatorWithExtras>;
  const doc = (g.document || {}) as unknown as AnyRecord;

  const hasSelenium = Boolean(
    g._selenium ||
      g.__selenium_unwrapped ||
      g.__webdriver_evaluate ||
      g.__driver_evaluate ||
      doc.__webdriver_script_fn ||
      doc.$cdc_asdjflasutopfhvcZLmcfl_,
  );
  const hasPlaywright = Boolean(g.__playwright || g.__pw_manual || g.__PW_inspect);
  const hasPuppeteer = Boolean(g.__puppeteer_evaluation_script__);
  const hasPhantom = Boolean(g._phantom || g.callPhantom);

  const ua = nav.userAgent || "";
  // Modern Chrome (120+) omits window.chrome.runtime unless an extension with
  // externally_connectable is active; check window.chrome itself on desktop Chrome only.
  const isDesktopChromeUa =
    /Chrome\//.test(ua) && !/Edg\/|OPR\/|Mobile|Android|iPhone|iPad/.test(ua);
  const chromeRuntimeMissing = isDesktopChromeUa && !g.chrome;
  // Background tabs, Chrome omnibox prerenders, and minimized windows legitimately
  // report 0x0 outer dimensions; only flag when the document is actively visible.
  const isPageVisible =
    (typeof doc.visibilityState !== "string" || doc.visibilityState === "visible") &&
    !(doc as { prerendering?: boolean }).prerendering;
  const zeroOuter =
    isPageVisible &&
    typeof g.outerWidth === "number" &&
    typeof g.outerHeight === "number" &&
    g.outerWidth === 0 &&
    g.outerHeight === 0;

  return {
    webdriver: Boolean(nav.webdriver),
    playwright_detected: hasPlaywright,
    puppeteer_detected: hasPuppeteer,
    selenium_detected: hasSelenium,
    phantom_detected: hasPhantom,
    chrome_runtime_missing: chromeRuntimeMissing,
    plugins_count: nav.plugins ? nav.plugins.length : 0,
    zero_outer_dimensions: zeroOuter,
  };
}
