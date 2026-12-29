// SPDX-License-Identifier: MIT OR Apache-2.0
// Passive accessibility-safe interaction kinematics (NO key values, NO clipboard content, NO PII).
import type { BehaviorSignals } from "./types.ts";

interface BehaviorState {
  startedAt: number;
  seenMouse: boolean;
  seenTouch: boolean;
  seenKeyboard: boolean;
  pointerEvents: number;
  pathLen: number;
  firstX: number;
  firstY: number;
  lastX: number;
  lastY: number;
  moveStartAt: number;
  moveStartX: number;
  moveStartY: number;
  angleChanges: number;
  movesSinceClick: number;
  mouseClicks: number;
  noPathClicks: number;
  centerClicks: number;
  fittsEligible: number;
  fittsFast: number;
  apparentJumps: number;
  keyEvents: number;
  lastKeyAt: number;
  ikis: number[];
  keyDownAt: number;
  holds: number[];
  sub10Holds: number;
  segmentedBursts: number;
  keysInCurrentBurst: number;
  lastActionAt: number;
  recentGapWasThink: boolean;
  burstActionsAfterGap: number;
  pauseBurstCycles: number;
  programmaticFills: number;
  lastPasteAt: number;
  visibilitySwitches: number;
  pasteDetected: boolean;
  earlyHumanSamples: number;
  lateAgenticSignals: number;
}

function createInitialState(): BehaviorState {
  return {
    startedAt: Date.now(),
    seenMouse: false,
    seenTouch: false,
    seenKeyboard: false,
    pointerEvents: 0,
    pathLen: 0,
    firstX: -1,
    firstY: -1,
    lastX: -1,
    lastY: -1,
    moveStartAt: 0,
    moveStartX: -1,
    moveStartY: -1,
    angleChanges: 0,
    movesSinceClick: 0,
    mouseClicks: 0,
    noPathClicks: 0,
    centerClicks: 0,
    fittsEligible: 0,
    fittsFast: 0,
    apparentJumps: 0,
    keyEvents: 0,
    lastKeyAt: 0,
    ikis: [],
    keyDownAt: 0,
    holds: [],
    sub10Holds: 0,
    segmentedBursts: 0,
    keysInCurrentBurst: 0,
    lastActionAt: 0,
    recentGapWasThink: false,
    burstActionsAfterGap: 0,
    pauseBurstCycles: 0,
    programmaticFills: 0,
    lastPasteAt: 0,
    visibilitySwitches: 0,
    pasteDetected: false,
    earlyHumanSamples: 0,
    lateAgenticSignals: 0,
  };
}

const beh: BehaviorState = createInitialState();
let listenersInstalled = false;

function noteActionTiming(): void {
  const now = Date.now();
  if (beh.lastActionAt > 0) {
    const gap = now - beh.lastActionAt;
    if (gap >= 800 && gap <= 8000) {
      beh.recentGapWasThink = true;
      beh.burstActionsAfterGap = 1;
    } else if (beh.recentGapWasThink && gap < 350) {
      beh.burstActionsAfterGap++;
      if (beh.burstActionsAfterGap === 3) {
        beh.pauseBurstCycles++;
        if (beh.earlyHumanSamples >= 15) beh.lateAgenticSignals++;
        beh.recentGapWasThink = false;
      }
    } else if (gap > 8000) {
      beh.recentGapWasThink = false;
    }
  }
  beh.lastActionAt = now;
}

/**
 * Install passive interaction listeners once in browser environments.
 * Safe to call repeatedly and a no-op during SSR / Node execution.
 */
export function ensureBehaviorListeners(): void {
  if (listenersInstalled || typeof globalThis.addEventListener !== "function") {
    return;
  }
  listenersInstalled = true;

  globalThis.addEventListener(
    "pointermove",
    (e: Event) => {
      const pe = e as PointerEvent;
      const now = Date.now();
      if (pe.pointerType === "touch") beh.seenTouch = true;
      else beh.seenMouse = true;
      beh.pointerEvents++;
      if (beh.movesSinceClick === 0) {
        beh.moveStartAt = now;
        beh.moveStartX = pe.clientX;
        beh.moveStartY = pe.clientY;
      }
      beh.movesSinceClick++;
      if (beh.firstX < 0) {
        beh.firstX = pe.clientX;
        beh.firstY = pe.clientY;
      }
      if (beh.lastX >= 0) {
        const dx = pe.clientX - beh.lastX;
        const dy = pe.clientY - beh.lastY;
        const dist = Math.hypot(dx, dy);
        beh.pathLen += dist;
        if (dist > 2) {
          beh.angleChanges++;
          if (beh.pointerEvents <= 40) beh.earlyHumanSamples++;
        }
        if (dist > 350 && beh.movesSinceClick <= 2) beh.apparentJumps++;
      }
      beh.lastX = pe.clientX;
      beh.lastY = pe.clientY;
    },
    { passive: true },
  );

  globalThis.addEventListener(
    "pointerdown",
    (e: Event) => {
      const pe = e as PointerEvent;
      const now = Date.now();
      if (pe.pointerType === "touch") {
        beh.seenTouch = true;
      } else if (pe.pointerType === "mouse") {
        beh.seenMouse = true;
        beh.mouseClicks++;
        if (beh.movesSinceClick === 0) {
          beh.noPathClicks++;
          if (beh.earlyHumanSamples >= 15) beh.lateAgenticSignals++;
        }
        try {
          const target = pe.target as HTMLElement | null;
          if (target && typeof target.getBoundingClientRect === "function") {
            const r = target.getBoundingClientRect();
            if (r.width >= 16 && r.height >= 16 && r.width <= 600 && r.height <= 300) {
              const cx = r.left + r.width / 2;
              const cy = r.top + r.height / 2;
              const normR = Math.hypot(
                (pe.clientX - cx) / (r.width / 2),
                (pe.clientY - cy) / (r.height / 2),
              );
              if (normR < 0.14) beh.centerClicks++;
              if (beh.moveStartAt > 0 && beh.moveStartX >= 0) {
                const d = Math.hypot(pe.clientX - beh.moveStartX, pe.clientY - beh.moveStartY);
                const w = Math.min(r.width, r.height);
                const id = Math.log2(1 + d / Math.max(w, 1));
                const mt = now - beh.moveStartAt;
                if (id >= 3.0) {
                  beh.fittsEligible++;
                  if (mt > 0 && mt < 35) beh.fittsFast++;
                }
              }
            }
          }
        } catch {
          // Ignore detached or cross-realm elements.
        }
      }
      beh.movesSinceClick = 0;
      beh.moveStartAt = 0;
      noteActionTiming();
    },
    { passive: true },
  );

  globalThis.addEventListener(
    "keydown",
    (e: Event) => {
      const ke = e as KeyboardEvent;
      if (ke.isComposing) return;
      beh.seenKeyboard = true;
      const now = Date.now();
      beh.keyEvents++;
      beh.keyDownAt = now;
      if (beh.lastKeyAt > 0) {
        const delta = now - beh.lastKeyAt;
        if (delta >= 1200 && delta <= 4500 && beh.keysInCurrentBurst >= 2 && beh.keysInCurrentBurst <= 6) {
          beh.segmentedBursts++;
          beh.keysInCurrentBurst = 1;
        } else if (delta < 1200) {
          beh.keysInCurrentBurst++;
        } else {
          beh.keysInCurrentBurst = 1;
        }
        if (delta > 0 && delta < 2000 && beh.ikis.length < 64) {
          beh.ikis.push(delta);
        }
      } else {
        beh.keysInCurrentBurst = 1;
      }
      beh.lastKeyAt = now;
      noteActionTiming();
    },
    { passive: true },
  );

  globalThis.addEventListener(
    "keyup",
    () => {
      if (beh.keyDownAt > 0) {
        const hold = Date.now() - beh.keyDownAt;
        if (hold >= 0 && hold < 1500 && beh.holds.length < 64) {
          beh.holds.push(hold);
          if (hold < 10) beh.sub10Holds++;
        }
        beh.keyDownAt = 0;
      }
    },
    { passive: true },
  );

  globalThis.addEventListener(
    "paste",
    () => {
      beh.pasteDetected = true;
      beh.lastPasteAt = Date.now();
    },
    { passive: true },
  );

  globalThis.addEventListener(
    "input",
    (e: Event) => {
      const ie = e as InputEvent;
      const now = Date.now();
      const data = typeof ie.data === "string" ? ie.data : "";
      const type = typeof ie.inputType === "string" ? ie.inputType : "";
      if (
        data.length >= 5 &&
        !type.includes("Paste") &&
        !type.includes("Replacement") &&
        now - beh.lastPasteAt > 500 &&
        now - beh.lastKeyAt > 250
      ) {
        beh.programmaticFills++;
        if (beh.earlyHumanSamples >= 15) beh.lateAgenticSignals++;
      }
    },
    { passive: true },
  );

  if (typeof globalThis.document !== "undefined") {
    globalThis.document.addEventListener(
      "visibilitychange",
      () => {
        beh.visibilitySwitches++;
      },
      { passive: true },
    );
  }
}

export function summarizeBehavior(): BehaviorSignals {
  let mod: BehaviorSignals["input_modality"] = "none";
  const modes = (beh.seenMouse ? 1 : 0) + (beh.seenTouch ? 1 : 0) + (beh.seenKeyboard ? 1 : 0);
  if (modes > 1) mod = "mixed";
  else if (beh.seenMouse) mod = "mouse";
  else if (beh.seenTouch) mod = "touch";
  else if (beh.seenKeyboard) mod = "keyboard";

  let straightness: number | undefined;
  if (beh.pathLen > 20 && beh.firstX >= 0 && beh.lastX >= 0) {
    const direct = Math.hypot(beh.lastX - beh.firstX, beh.lastY - beh.firstY);
    straightness = Math.min(100, Math.round((direct / beh.pathLen) * 100));
  }

  let avgIki: number | undefined;
  let stdIki: number | undefined;
  if (beh.ikis.length >= 2) {
    let sum = 0;
    for (let i = 0; i < beh.ikis.length; i++) sum += beh.ikis[i];
    const mean = sum / beh.ikis.length;
    let variance = 0;
    for (let i = 0; i < beh.ikis.length; i++) {
      variance += (beh.ikis[i] - mean) ** 2;
    }
    stdIki = Math.round(Math.sqrt(variance / beh.ikis.length));
    avgIki = Math.round(mean);
  }

  let medianHold: number | undefined;
  let sub10Ratio: number | undefined;
  if (beh.holds.length >= 1) {
    const sorted = beh.holds.slice().sort((a, b) => a - b);
    medianHold = sorted[Math.floor(sorted.length / 2)];
    sub10Ratio = Math.round((beh.sub10Holds / beh.holds.length) * 100);
  }

  return {
    input_modality: mod,
    pointer_events: beh.pointerEvents,
    mouse_entropy: beh.angleChanges,
    straightness_x100: straightness,
    no_path_click_rate_x100:
      beh.mouseClicks > 0 ? Math.round((beh.noPathClicks / beh.mouseClicks) * 100) : undefined,
    center_click_ratio_x100:
      beh.mouseClicks >= 3 ? Math.round((beh.centerClicks / beh.mouseClicks) * 100) : undefined,
    fast_fitts_ratio_x100:
      beh.fittsEligible >= 2 ? Math.round((beh.fittsFast / beh.fittsEligible) * 100) : undefined,
    apparent_jump_count: beh.apparentJumps,
    key_events: beh.keyEvents,
    median_key_hold_ms: medianHold,
    sub10ms_hold_ratio_x100: sub10Ratio,
    avg_key_cadence_ms: avgIki,
    iki_std_ms: stdIki,
    pause_burst_cycles: beh.pauseBurstCycles,
    segmented_entry_bursts: beh.segmentedBursts,
    programmatic_fill_count: beh.programmaticFills,
    session_handoff_detected: beh.earlyHumanSamples >= 15 && beh.lateAgenticSignals >= 2,
    visibility_switches: beh.visibilitySwitches,
    paste_detected: beh.pasteDetected,
    dwell_ms: Math.max(0, Date.now() - beh.startedAt),
  };
}
