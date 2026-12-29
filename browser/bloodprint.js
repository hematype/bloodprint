// SPDX-License-Identifier: MIT OR Apache-2.0
// Bloodprint thin browser signal collector (v2.2).
// Collects raw hardware, WebGL2 + WebGPU adapter capabilities, canvas geometry
// repeatability, audio, batched font metrics, SpeechSynthesis voices, CSS/Intl
// invariants, Dedicated-Worker & same-origin iframe realm consistency, non-destructive
// prototype checks, and accessibility-safe interaction kinematics.
// Zero device-ID hashing, zero bot classification, and zero decision logic in JS.
(function (globalScope) {
  "use strict";

  function fnv1a32(str) {
    var h = 0x811c9dc5;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return (h >>> 0).toString(16).padStart(8, "0");
  }

  function probeWebGL() {
    try {
      var canvas = document.createElement("canvas");
      var gl =
        canvas.getContext("webgl2") ||
        canvas.getContext("webgl") ||
        canvas.getContext("experimental-webgl");
      if (!gl) return {};
      var dbg = gl.getExtension("WEBGL_debug_renderer_info");
      var vendor = dbg
        ? gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL)
        : gl.getParameter(gl.VENDOR);
      var renderer = dbg
        ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)
        : gl.getParameter(gl.RENDERER);
      var caps = [
        gl.getParameter(gl.MAX_TEXTURE_SIZE),
        gl.getParameter(gl.MAX_CUBE_MAP_TEXTURE_SIZE),
        gl.getParameter(gl.MAX_RENDERBUFFER_SIZE),
        gl.getParameter(gl.MAX_VERTEX_ATTRIBS),
        gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS),
        gl.getParameter(gl.MAX_COMBINED_TEXTURE_IMAGE_UNITS),
      ];
      return {
        webgl_vendor: typeof vendor === "string" ? vendor.slice(0, 128) : undefined,
        webgl_renderer: typeof renderer === "string" ? renderer.slice(0, 128) : undefined,
        webgl_caps_hash: fnv1a32(caps.join("|")),
      };
    } catch (_) {
      return {};
    }
  }

  // Non-blocking WebGPU adapter & limits probe (35ms cap).
  function probeWebGPU() {
    return new Promise(function (resolve) {
      try {
        var nav = globalScope.navigator;
        if (!nav || !nav.gpu || typeof nav.gpu.requestAdapter !== "function") {
          return resolve({});
        }
        var done = false;
        var timer = setTimeout(function () {
          if (!done) { done = true; resolve({}); }
        }, 35);
        nav.gpu.requestAdapter().then(function (adapter) {
          if (done) return;
          done = true;
          clearTimeout(timer);
          if (!adapter) return resolve({});
          var info = adapter.info || {};
          var lim = adapter.limits || {};
          var limStr = [
            lim.maxTextureDimension2D,
            lim.maxBindGroups,
            lim.maxBufferSize,
            lim.maxComputeInvocationsPerWorkgroup,
            lim.maxComputeWorkgroupStorageSize,
          ].join("|");
          resolve({
            webgpu_vendor: typeof info.vendor === "string" && info.vendor ? info.vendor.slice(0, 64) : undefined,
            webgpu_arch: typeof info.architecture === "string" && info.architecture ? info.architecture.slice(0, 64) : undefined,
            webgpu_limits_hash: fnv1a32(limStr),
          });
        }).catch(function () {
          if (!done) { done = true; clearTimeout(timer); resolve({}); }
        });
      } catch (_) {
        resolve({});
      }
    });
  }

  function drawCanvasGeometry() {
    var c = document.createElement("canvas");
    c.width = 160;
    c.height = 48;
    var ctx = c.getContext("2d");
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

  function probeCanvas() {
    try {
      var g1 = drawCanvasGeometry();
      var g2 = drawCanvasGeometry();
      var unstable = Boolean(g1 && g2 && g1 !== g2);

      var c = document.createElement("canvas");
      c.width = 240;
      c.height = 60;
      var ctx = c.getContext("2d");
      var textHash;
      if (ctx) {
        ctx.textBaseline = "alphabetic";
        ctx.fillStyle = "#f4ecee";
        ctx.fillRect(0, 0, 240, 60);
        ctx.fillStyle = "#9e0b25";
        ctx.font = "16px 'Helvetica Neue', Arial, sans-serif";
        ctx.fillText("Bloodprint\u2009v2\u26650123456789", 8, 28);
        textHash = fnv1a32(c.toDataURL());
      }
      return {
        canvas_geometry_hash: unstable ? undefined : g1,
        canvas_hash: unstable ? undefined : textHash,
        canvas_unstable: unstable,
      };
    } catch (_) {
      return {};
    }
  }

  // Batched offscreen canvas font width signature (zero DOM layout reflow).
  function probeFonts() {
    try {
      var c = document.createElement("canvas");
      var ctx = c.getContext("2d");
      if (!ctx) return {};
      var sample = "mmlliWW01@#";
      var bases = ["monospace", "sans-serif", "serif"];
      var baseWidths = {};
      for (var i = 0; i < bases.length; i++) {
        ctx.font = "72px " + bases[i];
        baseWidths[bases[i]] = ctx.measureText(sample).width;
      }
      var candidates = [
        "Arial", "Avenir", "Calibri", "Cambria", "Cantarell", "Consolas",
        "Courier New", "DejaVu Sans", "Fira Sans", "Georgia", "Helvetica Neue",
        "Inter", "Liberation Sans", "Menlo", "Monaco", "Noto Sans", "Optima",
        "Palatino", "Roboto", "Segoe UI", "SF Pro Display", "Times New Roman",
        "Trebuchet MS", "Ubuntu", "Verdana"
      ];
      var found = [];
      for (var j = 0; j < candidates.length; j++) {
        var name = candidates[j];
        var detected = false;
        for (var k = 0; k < bases.length; k++) {
          ctx.font = "72px '" + name + "', " + bases[k];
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
    } catch (_) {
      return {};
    }
  }

  function probeVoices() {
    try {
      var ss = globalScope.speechSynthesis;
      if (!ss || typeof ss.getVoices !== "function") return {};
      var vs = ss.getVoices();
      if (!Array.isArray(vs) || vs.length === 0) return {};
      var sig = vs.slice(0, 40).map(function (v) {
        return (v.lang || "") + ":" + (v.localService ? "L" : "R");
      }).sort().join("|");
      return {
        voices_count: vs.length,
        voices_hash: fnv1a32(sig),
      };
    } catch (_) {
      return {};
    }
  }

  function probeMathHash() {
    try {
      var vals = [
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
      return fnv1a32(vals.map(function (v) { return String(v); }).join("|"));
    } catch (_) {
      return undefined;
    }
  }

  function probeMedia() {
    try {
      var mm = globalScope.matchMedia;
      if (typeof mm !== "function") return {};
      var pointer = mm("(pointer: fine)").matches
        ? "fine"
        : mm("(pointer: coarse)").matches
          ? "coarse"
          : "none";
      var gamut = mm("(color-gamut: rec2020)").matches
        ? "rec2020"
        : mm("(color-gamut: p3)").matches
          ? "p3"
          : mm("(color-gamut: srgb)").matches
            ? "srgb"
            : undefined;
      var dyn = mm("(dynamic-range: high)").matches ? "high" : "standard";
      return { pointer_type: pointer, color_gamut: gamut, dynamic_range: dyn };
    } catch (_) {
      return {};
    }
  }

  function probeAudioHash() {
    return new Promise(function (resolve) {
      try {
        var Ctx = globalScope.OfflineAudioContext || globalScope.webkitOfflineAudioContext;
        if (!Ctx) return resolve(undefined);
        var ctx = new Ctx(1, 4410, 44100);
        var osc = ctx.createOscillator();
        osc.type = "triangle";
        osc.frequency.value = 10000;
        var comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -50;
        comp.knee.value = 40;
        comp.ratio.value = 12;
        comp.attack.value = 0;
        comp.release.value = 0.25;
        osc.connect(comp);
        comp.connect(ctx.destination);
        osc.start(0);
        var done = false;
        var timer = setTimeout(function () {
          if (!done) { done = true; resolve(undefined); }
        }, 70);
        ctx.oncomplete = function (ev) {
          if (done) return;
          done = true;
          clearTimeout(timer);
          try {
            var ch = ev.renderedBuffer.getChannelData(0);
            var sum = 0;
            for (var i = 450; i < 550 && i < ch.length; i++) sum += Math.abs(ch[i]);
            resolve(fnv1a32(sum.toFixed(10)));
          } catch (_) {
            resolve(undefined);
          }
        };
        ctx.startRendering();
      } catch (_) {
        resolve(undefined);
      }
    });
  }

  function probeIncognito() {
    return new Promise(function (resolve) {
      try {
        if (navigator.storage && navigator.storage.estimate) {
          navigator.storage.estimate().then(function (est) {
            resolve(typeof est.quota === "number" && est.quota > 0 && est.quota < 120 * 1024 * 1024);
          }).catch(function () { resolve(false); });
          return;
        }
      } catch (_) {}
      resolve(false);
    });
  }

  // Dedicated Worker vs Window navigator consistency (catches Window-only spoofers).
  function probeWorkerConsistency() {
    return new Promise(function (resolve) {
      try {
        if (typeof Worker !== "function" || typeof Blob !== "function" || typeof URL === "undefined") {
          return resolve(undefined);
        }
        var code = "self.postMessage({p:navigator.platform,c:navigator.hardwareConcurrency,l:navigator.language,u:navigator.userAgent});";
        var url = URL.createObjectURL(new Blob([code], { type: "application/javascript" }));
        var w = new Worker(url);
        var done = false;
        var timer = setTimeout(function () {
          if (!done) {
            done = true;
            try { w.terminate(); URL.revokeObjectURL(url); } catch (_) {}
            resolve(undefined);
          }
        }, 50);
        w.onmessage = function (ev) {
          if (done) return;
          done = true;
          clearTimeout(timer);
          try { w.terminate(); URL.revokeObjectURL(url); } catch (_) {}
          var d = ev.data || {};
          var nav = globalScope.navigator || {};
          var mismatch = Boolean(
            (d.p && nav.platform && d.p !== nav.platform) ||
            (d.c && nav.hardwareConcurrency && d.c !== nav.hardwareConcurrency) ||
            (d.u && nav.userAgent && d.u !== nav.userAgent)
          );
          resolve(mismatch);
        };
        w.onerror = function () {
          if (done) return;
          done = true;
          clearTimeout(timer);
          try { w.terminate(); URL.revokeObjectURL(url); } catch (_) {}
          resolve(undefined);
        };
      } catch (_) {
        resolve(undefined);
      }
    });
  }

  // Same-origin iframe realm consistency check (CreepJS pattern, non-destructive).
  function probeIframeRealmMismatch() {
    try {
      var doc = globalScope.document;
      if (!doc || !doc.body) return undefined;
      var f = doc.createElement("iframe");
      f.style.cssText = "display:none;width:0;height:0;border:0;";
      f.setAttribute("aria-hidden", "true");
      doc.body.appendChild(f);
      var fnav = f.contentWindow && f.contentWindow.navigator;
      var nav = globalScope.navigator || {};
      var mismatch = Boolean(
        fnav && (
          (fnav.platform && nav.platform && fnav.platform !== nav.platform) ||
          (fnav.hardwareConcurrency && nav.hardwareConcurrency && fnav.hardwareConcurrency !== nav.hardwareConcurrency) ||
          (fnav.userAgent && nav.userAgent && fnav.userAgent !== nav.userAgent)
        )
      );
      doc.body.removeChild(f);
      return mismatch;
    } catch (_) {
      return undefined;
    }
  }

  // Non-destructive native function & prototype descriptor integrity check.
  function probePrototypeLies() {
    var lies = 0;
    try {
      var fnToStr = Function.prototype.toString;
      var targets = [
        Object.getOwnPropertyDescriptor,
        HTMLCanvasElement && HTMLCanvasElement.prototype && HTMLCanvasElement.prototype.toDataURL,
        globalScope.Permissions && globalScope.Permissions.prototype && globalScope.Permissions.prototype.query,
      ];
      for (var i = 0; i < targets.length; i++) {
        if (typeof targets[i] === "function" && !/\[native code\]/.test(fnToStr.call(targets[i]))) {
          lies++;
        }
      }
      if (globalScope.Navigator && globalScope.Navigator.prototype) {
        var wdDesc = Object.getOwnPropertyDescriptor(globalScope.Navigator.prototype, "webdriver");
        if (wdDesc && typeof wdDesc.get === "function" && !/\[native code\]/.test(fnToStr.call(wdDesc.get))) {
          lies++;
        }
      }
    } catch (_) {}
    return lies;
  }

  function probeAutomation(workerMismatch) {
    var w = globalScope;
    var nav = w.navigator || {};
    var doc = w.document || {};
    var hasSelenium = Boolean(
      w._selenium ||
      w.__selenium_unwrapped ||
      w.__webdriver_evaluate ||
      w.__driver_evaluate ||
      doc.__webdriver_script_fn ||
      doc.$cdc_asdjflasutopfhvcZLmcfl_
    );
    var hasPlaywright = Boolean(w.__playwright || w.__pw_manual || w.__PW_inspect);
    var hasPuppeteer = Boolean(w.__puppeteer_evaluation_script__);
    var hasPhantom = Boolean(w._phantom || w.callPhantom);
    var hasCdp = false;
    try {
      for (var key in doc) {
        if (key.indexOf("cdc_") === 0 || key.indexOf("$cdc_") === 0) {
          hasCdp = true;
          break;
        }
      }
    } catch (_) {}

    var isChromeUa = /Chrome\//.test(nav.userAgent || "") && !/Edg\/|OPR\//.test(nav.userAgent || "");
    var chromeRuntimeMissing = isChromeUa && (!w.chrome || typeof w.chrome.runtime === "undefined");
    var zeroOuter = typeof w.outerWidth === "number" && typeof w.outerHeight === "number" && w.outerWidth === 0 && w.outerHeight === 0;
    var protoLies = probePrototypeLies();

    return {
      webdriver: Boolean(nav.webdriver),
      cdp_detected: hasCdp,
      playwright_detected: hasPlaywright,
      puppeteer_detected: hasPuppeteer,
      selenium_detected: hasSelenium,
      phantom_detected: hasPhantom,
      worker_navigator_mismatch: workerMismatch,
      iframe_navigator_mismatch: probeIframeRealmMismatch(),
      chrome_runtime_missing: chromeRuntimeMissing,
      plugins_count: nav.plugins ? nav.plugins.length : 0,
      zero_outer_dimensions: zeroOuter,
      native_fn_tampered: protoLies > 0,
      prototype_lies_count: protoLies,
    };
  }

  // Passive accessibility-safe interaction kinematics (NO key values, NO clipboard content, NO PII).
  var beh = {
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

  function noteActionTiming() {
    var now = Date.now();
    if (beh.lastActionAt > 0) {
      var gap = now - beh.lastActionAt;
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

  if (typeof globalScope.addEventListener === "function") {
    globalScope.addEventListener("pointermove", function (e) {
      var now = Date.now();
      if (e.pointerType === "touch") beh.seenTouch = true;
      else beh.seenMouse = true;
      beh.pointerEvents++;
      if (beh.movesSinceClick === 0) {
        beh.moveStartAt = now;
        beh.moveStartX = e.clientX;
        beh.moveStartY = e.clientY;
      }
      beh.movesSinceClick++;
      if (beh.firstX < 0) { beh.firstX = e.clientX; beh.firstY = e.clientY; }
      if (beh.lastX >= 0) {
        var dx = e.clientX - beh.lastX;
        var dy = e.clientY - beh.lastY;
        var dist = Math.hypot(dx, dy);
        beh.pathLen += dist;
        if (dist > 2) {
          beh.angleChanges++;
          if (beh.pointerEvents <= 40) beh.earlyHumanSamples++;
        }
        if (dist > 350 && beh.movesSinceClick <= 2) beh.apparentJumps++;
      }
      beh.lastX = e.clientX;
      beh.lastY = e.clientY;
    }, { passive: true });

    globalScope.addEventListener("pointerdown", function (e) {
      var now = Date.now();
      if (e.pointerType === "touch") {
        beh.seenTouch = true;
      } else if (e.pointerType === "mouse") {
        beh.seenMouse = true;
        beh.mouseClicks++;
        if (beh.movesSinceClick === 0) {
          beh.noPathClicks++;
          if (beh.earlyHumanSamples >= 15) beh.lateAgenticSignals++;
        }
        // Vision-grounded center-of-box & Fitts's Law acquisition check.
        try {
          var target = e.target;
          if (target && typeof target.getBoundingClientRect === "function") {
            var r = target.getBoundingClientRect();
            if (r.width >= 16 && r.height >= 16 && r.width <= 600 && r.height <= 300) {
              var cx = r.left + r.width / 2;
              var cy = r.top + r.height / 2;
              var normR = Math.hypot((e.clientX - cx) / (r.width / 2), (e.clientY - cy) / (r.height / 2));
              if (normR < 0.14) beh.centerClicks++;
              if (beh.moveStartAt > 0 && beh.moveStartX >= 0) {
                var d = Math.hypot(e.clientX - beh.moveStartX, e.clientY - beh.moveStartY);
                var w = Math.min(r.width, r.height);
                var id = Math.log2(1 + d / Math.max(w, 1));
                var mt = now - beh.moveStartAt;
                if (id >= 3.0) {
                  beh.fittsEligible++;
                  if (mt > 0 && mt < 35) beh.fittsFast++;
                }
              }
            }
          }
        } catch (_) {}
      }
      beh.movesSinceClick = 0;
      beh.moveStartAt = 0;
      noteActionTiming();
    }, { passive: true });

    globalScope.addEventListener("keydown", function (e) {
      if (e.isComposing) return;
      beh.seenKeyboard = true;
      var now = Date.now();
      beh.keyEvents++;
      beh.keyDownAt = now;
      if (beh.lastKeyAt > 0) {
        var delta = now - beh.lastKeyAt;
        if (delta >= 1200 && delta <= 4500 && beh.keysInCurrentBurst >= 2 && beh.keysInCurrentBurst <= 6) {
          beh.segmentedBursts++;
          beh.keysInCurrentBurst = 1;
        } else if (delta < 1200) {
          beh.keysInCurrentBurst++;
        } else {
          beh.keysInCurrentBurst = 1;
        }
        if (delta > 0 && delta < 2000 && beh.ikis.length < 64) beh.ikis.push(delta);
      } else {
        beh.keysInCurrentBurst = 1;
      }
      beh.lastKeyAt = now;
      noteActionTiming();
    }, { passive: true });

    globalScope.addEventListener("keyup", function () {
      if (beh.keyDownAt > 0) {
        var hold = Date.now() - beh.keyDownAt;
        if (hold >= 0 && hold < 1500 && beh.holds.length < 64) {
          beh.holds.push(hold);
          if (hold < 10) beh.sub10Holds++;
        }
        beh.keyDownAt = 0;
      }
    }, { passive: true });

    globalScope.addEventListener("paste", function () {
      beh.pasteDetected = true;
      beh.lastPasteAt = Date.now();
    }, { passive: true });

    // Detect programmatic whole-string fill (e.g. locator.fill) without keydown or paste.
    globalScope.addEventListener("input", function (e) {
      var now = Date.now();
      var data = e && typeof e.data === "string" ? e.data : "";
      var type = e && typeof e.inputType === "string" ? e.inputType : "";
      if (
        data.length >= 5 &&
        type.indexOf("Paste") === -1 &&
        type.indexOf("Replacement") === -1 &&
        now - beh.lastPasteAt > 500 &&
        now - beh.lastKeyAt > 250
      ) {
        beh.programmaticFills++;
        if (beh.earlyHumanSamples >= 15) beh.lateAgenticSignals++;
      }
    }, { passive: true });

    if (globalScope.document) {
      globalScope.document.addEventListener("visibilitychange", function () {
        beh.visibilitySwitches++;
      }, { passive: true });
    }
  }

  function summarizeBehavior() {
    var mod = "none";
    var modes = (beh.seenMouse ? 1 : 0) + (beh.seenTouch ? 1 : 0) + (beh.seenKeyboard ? 1 : 0);
    if (modes > 1) mod = "mixed";
    else if (beh.seenMouse) mod = "mouse";
    else if (beh.seenTouch) mod = "touch";
    else if (beh.seenKeyboard) mod = "keyboard";

    var straightness;
    if (beh.pathLen > 20 && beh.firstX >= 0 && beh.lastX >= 0) {
      var direct = Math.hypot(beh.lastX - beh.firstX, beh.lastY - beh.firstY);
      straightness = Math.min(100, Math.round((direct / beh.pathLen) * 100));
    }

    var avgIki;
    var stdIki;
    if (beh.ikis.length >= 2) {
      var sum = 0;
      for (var i = 0; i < beh.ikis.length; i++) sum += beh.ikis[i];
      avgIki = sum / beh.ikis.length;
      var v = 0;
      for (var j = 0; j < beh.ikis.length; j++) v += Math.pow(beh.ikis[j] - avgIki, 2);
      stdIki = Math.round(Math.sqrt(v / beh.ikis.length));
      avgIki = Math.round(avgIki);
    }

    var medianHold;
    var sub10Ratio;
    if (beh.holds.length >= 1) {
      var sorted = beh.holds.slice().sort(function (a, b) { return a - b; });
      medianHold = sorted[Math.floor(sorted.length / 2)];
      sub10Ratio = Math.round((beh.sub10Holds / beh.holds.length) * 100);
    }

    return {
      input_modality: mod,
      pointer_events: beh.pointerEvents,
      mouse_entropy: beh.angleChanges,
      straightness_x100: straightness,
      no_path_click_rate_x100: beh.mouseClicks > 0 ? Math.round((beh.noPathClicks / beh.mouseClicks) * 100) : undefined,
      center_click_ratio_x100: beh.mouseClicks >= 3 ? Math.round((beh.centerClicks / beh.mouseClicks) * 100) : undefined,
      fast_fitts_ratio_x100: beh.fittsEligible >= 2 ? Math.round((beh.fittsFast / beh.fittsEligible) * 100) : undefined,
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

  async function collect(options) {
    var t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
    var nav = globalScope.navigator || {};
    var scr = globalScope.screen || {};
    var gl = probeWebGL();
    var fonts = probeFonts();
    var voices = probeVoices();
    var canvas = probeCanvas();
    var mathHash = probeMathHash();
    var media = probeMedia();
    var results = await Promise.all([
      probeAudioHash(),
      probeIncognito(),
      probeWorkerConsistency(),
      probeWebGPU(),
    ]);
    var audioHash = results[0];
    var incognitoLikely = results[1];
    var workerMismatch = results[2];
    var wgpu = results[3] || {};

    var tz;
    var calendar;
    var numberingSystem;
    try {
      var opts = Intl.DateTimeFormat().resolvedOptions();
      tz = opts.timeZone;
      calendar = opts.calendar;
      numberingSystem = opts.numberingSystem;
    } catch (_) {}

    var chPlatform;
    var chMobile;
    var chArch;
    try {
      if (nav.userAgentData) {
        chPlatform = nav.userAgentData.platform || undefined;
        chMobile = typeof nav.userAgentData.mobile === "boolean" ? nav.userAgentData.mobile : undefined;
        if (typeof nav.userAgentData.getHighEntropyValues === "function") {
          var hi = await nav.userAgentData.getHighEntropyValues(["architecture"]).catch(function () { return {}; });
          if (hi && hi.architecture) chArch = String(hi.architecture);
        }
      }
    } catch (_) {}

    var dpr = typeof globalScope.devicePixelRatio === "number" ? Math.round(globalScope.devicePixelRatio * 100) : undefined;
    var connRtt = nav.connection && typeof nav.connection.rtt === "number" ? Math.round(nav.connection.rtt) : undefined;
    var elapsed = Math.round(((typeof performance !== "undefined" ? performance.now() : Date.now()) - t0) * 100) / 100;

    return {
      collect_ms: elapsed,
      payload: {
        version: 2,
        action: (options && options.action) || "identify",
        device: {
          platform: nav.platform || undefined,
          arch: chArch,
          hardware_concurrency: typeof nav.hardwareConcurrency === "number" ? nav.hardwareConcurrency : undefined,
          device_memory_gb: typeof nav.deviceMemory === "number" ? Math.round(nav.deviceMemory) : undefined,
          max_touch_points: typeof nav.maxTouchPoints === "number" ? nav.maxTouchPoints : undefined,
          screen_width: typeof scr.width === "number" ? scr.width : undefined,
          screen_height: typeof scr.height === "number" ? scr.height : undefined,
          color_depth: typeof scr.colorDepth === "number" ? scr.colorDepth : undefined,
          pixel_ratio_x100: dpr,
          pointer_type: media.pointer_type,
          color_gamut: media.color_gamut,
          dynamic_range: media.dynamic_range,
          incognito_likely: incognitoLikely,
          cookies_enabled: typeof nav.cookieEnabled === "boolean" ? nav.cookieEnabled : undefined,
          client_net_rtt_ms: connRtt,
        },
        browser: {
          user_agent: nav.userAgent || undefined,
          ch_platform: chPlatform,
          ch_mobile: chMobile,
          vendor: nav.vendor || undefined,
          language: nav.language || undefined,
          languages_count: Array.isArray(nav.languages) ? nav.languages.length : undefined,
          timezone: tz,
          timezone_offset_min: new Date().getTimezoneOffset(),
          calendar: calendar,
          numbering_system: numberingSystem,
          math_hash: mathHash,
          voices_count: voices.voices_count,
          voices_hash: voices.voices_hash,
        },
        graphics: {
          webgl_vendor: gl.webgl_vendor,
          webgl_renderer: gl.webgl_renderer,
          webgl_caps_hash: gl.webgl_caps_hash,
          webgpu_vendor: wgpu.webgpu_vendor,
          webgpu_arch: wgpu.webgpu_arch,
          webgpu_limits_hash: wgpu.webgpu_limits_hash,
          canvas_geometry_hash: canvas.canvas_geometry_hash,
          canvas_hash: canvas.canvas_hash,
          canvas_unstable: canvas.canvas_unstable,
          audio_hash: audioHash,
          fonts_hash: fonts.fonts_hash,
          font_count: fonts.font_count,
        },
        automation: probeAutomation(workerMismatch),
        behavior: summarizeBehavior(),
      },
    };
  }

  globalScope.BloodprintCollector = { collect: collect };
})(typeof window !== "undefined" ? window : globalThis);
