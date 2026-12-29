// SPDX-License-Identifier: MIT OR Apache-2.0
// CDN browser IIFE entry (`https://bloodprint.dev/bp.js` and `/bp/v2.js`).
// Exposes `window.bp` (primary shorthand) and `window.BloodprintCollector` (alias),
// attaches passive kinematics listeners, and pre-warms static probes during browser idle time.
import { bp } from "./index.ts";

const win = globalThis as unknown as {
  bp?: typeof bp;
  BloodprintCollector?: typeof bp;
};

win.bp = bp;
win.BloodprintCollector = bp;
bp.warm();
