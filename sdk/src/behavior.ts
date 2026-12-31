// SPDX-License-Identifier: MIT OR Apache-2.0
// Open-core passive interaction summary (NO key values, NO clipboard content, NO PII).
// Advanced computer-use kinematics and APP-scam behavioral detectors live exclusively
// in the hosted Bloodprint Cloud bp.js bundle.
import type { BehaviorSignals } from "./types.ts";

interface OpenBehaviorState {
  startedAt: number;
  seenMouse: boolean;
  seenTouch: boolean;
  seenKeyboard: boolean;
  pointerEvents: number;
  keyEvents: number;
  visibilitySwitches: number;
  pasteDetected: boolean;
  composing: boolean;
}

function createInitialState(): OpenBehaviorState {
  return {
    startedAt: Date.now(),
    seenMouse: false,
    seenTouch: false,
    seenKeyboard: false,
    pointerEvents: 0,
    keyEvents: 0,
    visibilitySwitches: 0,
    pasteDetected: false,
    composing: false,
  };
}

let beh: OpenBehaviorState = createInitialState();

let listenersInstalled = false;

export function resetBehaviorState(): void {
  beh = createInitialState();
}

export function ensureBehaviorListeners(): void {
  if (listenersInstalled || typeof globalThis.addEventListener !== "function") {
    return;
  }
  listenersInstalled = true;

  globalThis.addEventListener(
    "pointermove",
    (e: Event) => {
      const pe = e as PointerEvent;
      if (pe.pointerType === "touch") beh.seenTouch = true;
      else beh.seenMouse = true;
      beh.pointerEvents++;
    },
    { passive: true },
  );

  globalThis.addEventListener(
    "pointerdown",
    (e: Event) => {
      const pe = e as PointerEvent;
      if (pe.pointerType === "touch") beh.seenTouch = true;
      else if (pe.pointerType === "mouse") beh.seenMouse = true;
    },
    { passive: true },
  );

  globalThis.addEventListener(
    "keydown",
    (e: Event) => {
      const ke = e as KeyboardEvent;
      if (ke.repeat || ke.isComposing || beh.composing) return;
      beh.seenKeyboard = true;
      beh.keyEvents++;
    },
    { passive: true },
  );

  globalThis.addEventListener(
    "compositionstart",
    () => {
      beh.composing = true;
    },
    { passive: true },
  );

  globalThis.addEventListener(
    "compositionend",
    () => {
      beh.composing = false;
    },
    { passive: true },
  );

  globalThis.addEventListener(
    "blur",
    () => {
      beh.composing = false;
    },
    { passive: true },
  );

  globalThis.addEventListener(
    "paste",
    () => {
      beh.pasteDetected = true;
    },
    { passive: true },
  );

  if (typeof globalThis.document !== "undefined") {
    globalThis.document.addEventListener(
      "visibilitychange",
      () => {
        beh.visibilitySwitches++;
        if (globalThis.document?.hidden) {
          beh.composing = false;
        }
      },
      { passive: true },
    );
  }
}

export function summarizeBehavior(): BehaviorSignals {
  let mod: BehaviorSignals["input_modality"] = "none";
  const modes =
    (beh.seenMouse ? 1 : 0) +
    (beh.seenTouch ? 1 : 0) +
    (beh.seenKeyboard ? 1 : 0);
  if (modes > 1) mod = "mixed";
  else if (beh.seenMouse) mod = "mouse";
  else if (beh.seenTouch) mod = "touch";
  else if (beh.seenKeyboard) mod = "keyboard";

  return {
    input_modality: mod,
    pointer_events: beh.pointerEvents,
    key_events: beh.keyEvents,
    visibility_switches: beh.visibilitySwitches,
    paste_detected: beh.pasteDetected,
    dwell_ms: Math.max(0, Date.now() - beh.startedAt),
  };
}
