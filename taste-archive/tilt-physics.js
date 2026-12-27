/* ============================================================
   취향 아카이브 — tilt-physics.js
   Smartphone tilt & shake physics, independent of app.js.

   - Android Chrome (HTTPS): deviceorientation / devicemotion arrive directly.
   - iOS Safari: when DeviceOrientationEvent.requestPermission is a function,
     ask once on the first user gesture; denials / unsupported devices are ignored.
   - Damped pendulum + spring (requestAnimationFrame, low-pass tilt filter).
   - Outputs CSS custom properties on #stage so existing transforms are untouched:
       --tilt-x / --tilt-y              (deg, ±4°, shelf items & detail cover)
       --tilt-axis-x / -y / --tilt-angle (axis-angle rotation for whole items)
       --room-tilt-x / --room-tilt-y    (deg, room parallax, gated while transitioning)
       --gyro-tx / --gyro-ty            (px, room parallax ±10 / ±6)
       --gyro-z                         (px, depth shift)
       --sway-deg                       (deg, hanger pendulum ±9°)
       --bounce-y                       (px, spring bounce ±8)
   - Disabled under prefers-reduced-motion: reduce.
   - No UI. QA hook: window.__tiltDebug.setTilt(gamma, beta) / shake(strength) / reset() / getState()
   ============================================================ */
(function () {
  "use strict";

  const stage = document.getElementById("stage");
  if (!stage) return;
  const roomEl = document.getElementById("room");

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const reducedMq = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
  let disabled = !!(reducedMq && reducedMq.matches);

  /* ---------------- state ---------------- */
  let tx = 0, ty = 0;          // target normalized tilt (x = left/right, y = front/back)
  let cx = 0, cy = 0;          // smoothed tilt
  let sway = 0, swayV = 0;     // hanger pendulum (deg, deg/s)
  let by = 0, bv = 0;          // spring bounce (px, px/s)
  let inputMode = "none";      // none | sensor | debug
  let lastSensorAt = 0, lastKick = 0, lastMotionKick = 0;
  let raf = null, lastT = 0;
  let written = {};
  let base = null;             // first orientation reading = neutral holding pose
  let prevG = null, prevB = null, prevT = 0;
  let grav = null;             // low-pass gravity estimate for devicemotion fallback
  let attached = false;

  /* ---------------- CSS variable output ---------------- */
  function setVar(name, val, force) {
    if (!force && written[name] === val) return;
    written[name] = val;
    stage.style.setProperty(name, val);
  }

  function writeVars(force) {
    const tiltX = cy * 4.0;   // ±4° full scale
    const tiltY = cx * 4.0;
    const mag = Math.sqrt(tiltX * tiltX + tiltY * tiltY);
    const ax = mag > 0.01 ? tiltX / mag : 0;
    const ay = mag > 0.01 ? tiltY / mag : 1;
    const ang = mag > 0.01 ? mag : 0;
    const roomActive = !!roomEl && !roomEl.hidden &&
      !roomEl.classList.contains("zooming") &&
      !roomEl.classList.contains("elevating") &&
      !roomEl.classList.contains("returning");
    const roomX = roomActive ? tiltX : 0;
    const roomY = roomActive ? tiltY : 0;
    const gx = roomActive ? -cx * 10 : 0;   // ±10px
    const gy = roomActive ? -cy * 6 : 0;    // ±6px
    const gz = cy * 6;                      // ±6px depth
    setVar("--tilt-x", tiltX.toFixed(2) + "deg", force);
    setVar("--tilt-y", tiltY.toFixed(2) + "deg", force);
    setVar("--tilt-axis-x", ax.toFixed(3), force);
    setVar("--tilt-axis-y", ay.toFixed(3), force);
    setVar("--tilt-angle", ang.toFixed(2) + "deg", force);
    setVar("--room-tilt-x", roomX.toFixed(2) + "deg", force);
    setVar("--room-tilt-y", roomY.toFixed(2) + "deg", force);
    setVar("--gyro-tx", gx.toFixed(2) + "px", force);
    setVar("--gyro-ty", gy.toFixed(2) + "px", force);
    setVar("--gyro-z", gz.toFixed(2) + "px", force);
    setVar("--sway-deg", sway.toFixed(2) + "deg", force);
    setVar("--bounce-y", by.toFixed(2) + "px", force);
    if (roomEl) {
      const live = roomActive &&
        (Math.abs(gx) > 0.05 || Math.abs(gy) > 0.05 ||
          Math.abs(roomX) > 0.005 || Math.abs(roomY) > 0.005);
      roomEl.classList.toggle("tilt-live", live);
    }
  }

  /* ---------------- physics loop ---------------- */
  function ensureLoop() {
    if (disabled || raf !== null) return;
    lastT = performance.now();
    raf = requestAnimationFrame(frame);
  }

  function frame(now) {
    raf = null;
    if (disabled) return;
    const dt = clamp((now - lastT) / 1000 || 0.016, 0.001, 0.05);
    lastT = now;

    // sensor silence → let the tilt targets relax toward neutral
    if (inputMode === "sensor" && now - lastSensorAt > 350) { tx = 0; ty = 0; }

    // smooth low-pass tilt (no overshoot)
    const k = 1 - Math.exp(-dt * 6.5);
    cx += (tx - cx) * k;
    cy += (ty - cy) * k;

    // light spring bounce (sleeves / depth)
    const wb = 9.0, zb = 0.30;
    bv += (-wb * wb * by - 2 * zb * wb * bv) * dt;
    by += bv * dt;
    if (by > 8) { by = 8; if (bv > 0) bv = 0; }
    if (by < -8) { by = -8; if (bv < 0) bv = 0; }

    // damped hanger pendulum: side-tilt bias + shake impulse, clamped ±9°
    const wp = 3.6, zp = 0.14;
    const bias = -cx * 4.6;
    swayV += (-wp * wp * (sway - bias) - 2 * zp * wp * swayV) * dt;
    sway += swayV * dt;
    if (sway > 9) { sway = 9; if (swayV > 0) swayV = 0; }
    if (sway < -9) { sway = -9; if (swayV < 0) swayV = 0; }

    writeVars(false);

    const busy = Math.abs(tx) > 0.001 || Math.abs(ty) > 0.001 ||
      Math.abs(cx) > 0.001 || Math.abs(cy) > 0.001 ||
      Math.abs(by) > 0.02 || Math.abs(bv) > 0.2 ||
      Math.abs(sway) > 0.02 || Math.abs(swayV) > 0.2 ||
      (inputMode === "sensor" && now - lastSensorAt < 700);
    if (busy) {
      raf = requestAnimationFrame(frame);
    } else {
      tx = ty = cx = cy = 0; sway = swayV = by = bv = 0;
      writeVars(true);
    }
  }

  /* ---------------- impulses ---------------- */
  function kickSway(strength) {
    if (disabled) return;
    swayV = clamp(swayV + 38 * strength, -340, 340);
    ensureLoop();
  }
  function kickBounce(strength) {
    if (disabled) return;
    bv = clamp(bv + 60 * Math.abs(strength), -240, 240);
    ensureLoop();
  }

  /* ---------------- sensor handlers ---------------- */
  function applyAxes(dx, dy) {
    if (document.body.classList.contains("rotated")) {
      // stage is CSS-rotated 90° clockwise: the UI's horizontal axis is the device's
      // front/back tilt (beta) and its vertical axis is the device's left/right tilt (gamma).
      // Tilting the phone toward screen-left (device top edge down, beta↓) moves the scene left.
      tx = clamp(-dy, -1, 1);
      ty = clamp(dx, -1, 1);
    } else {
      tx = clamp(dx, -1, 1);
      ty = clamp(dy, -1, 1);
    }
  }

  function onOrientation(e) {
    if (disabled) return;
    if (e.gamma == null && e.beta == null) return;
    const g = Number(e.gamma || 0), b = Number(e.beta || 0);
    if (base === null) {
      base = { g: g, b: b };
      prevG = g; prevB = b; prevT = performance.now();
    }
    applyAxes((g - base.g) / 22, (b - base.b) / 22);
    const now = performance.now();
    const dtE = Math.max(0.008, (now - prevT) / 1000);
    const jerk = Math.abs(g - prevG) + Math.abs(b - prevB);
    const rate = jerk / dtE; // deg/s
    if (rate > 420 && now - lastKick > 110) {
      lastKick = now;
      const dir = Math.sign(g - prevG) || 1;
      kickSway(dir * clamp((rate - 300) / 900, 0.15, 1));
    }
    prevG = g; prevB = b; prevT = now;
    inputMode = "sensor";
    lastSensorAt = now;
    ensureLoop();
  }

  function onMotion(e) {
    if (disabled) return;
    const acc = e.accelerationIncludingGravity || e.acceleration;
    if (!acc || acc.x == null || acc.y == null || acc.z == null) return;
    let lx, ly, lz;
    if (e.acceleration && e.acceleration.x != null) {
      lx = Number(e.acceleration.x) || 0;
      ly = Number(e.acceleration.y) || 0;
      lz = Number(e.acceleration.z) || 0;
    } else {
      if (!grav) grav = { x: acc.x, y: acc.y, z: acc.z };
      const k = 0.14;
      grav.x += (acc.x - grav.x) * k;
      grav.y += (acc.y - grav.y) * k;
      grav.z += (acc.z - grav.z) * k;
      lx = acc.x - grav.x; ly = acc.y - grav.y; lz = acc.z - grav.z;
    }
    const mag = Math.sqrt(lx * lx + ly * ly + lz * lz);
    const now = performance.now();
    if (mag > 3.4 && now - lastMotionKick > 140) {
      lastMotionKick = now;
      const s = clamp((mag - 2.8) / 9, 0.12, 1);
      const dir = Math.sign(lx || ly) || 1;
      kickSway(dir * s);
      kickBounce(s);
    }
    inputMode = "sensor";
    lastSensorAt = now;
    ensureLoop();
  }

  function attachSensors() {
    if (attached || disabled) return;
    attached = true;
    window.addEventListener("deviceorientation", onOrientation, true);
    window.addEventListener("devicemotion", onMotion, true);
  }

  /* ---------------- iOS permission (silent, once per gesture) ---------------- */
  const DOE = window.DeviceOrientationEvent;
  const needsPerm = !!(DOE && typeof DOE.requestPermission === "function");
  let iosPerm = needsPerm ? "unknown" : "granted";

  // Listeners are inert until the OS delivers events, so attach them right away
  // (Android Chrome / desktop deliver events directly; iOS Safari only after permission).
  attachSensors();
  if (needsPerm) {
    const ask = () => {
      window.removeEventListener("pointerdown", ask, true);
      window.removeEventListener("touchend", ask, true);
      window.removeEventListener("click", ask, true);
      window.removeEventListener("keydown", ask, true);
      try {
        Promise.resolve(DOE.requestPermission()).then((res) => {
          iosPerm = res === "granted" ? "granted" : "denied";
        }).catch(() => { iosPerm = "denied"; });
      } catch (e) { iosPerm = "denied"; }
    };
    window.addEventListener("pointerdown", ask, true);
    window.addEventListener("touchend", ask, true);
    window.addEventListener("click", ask, true);
    window.addEventListener("keydown", ask, true);
  }

  /* ---------------- reduced motion ---------------- */
  function resetAll() {
    if (raf !== null) { cancelAnimationFrame(raf); raf = null; }
    tx = ty = cx = cy = 0; sway = swayV = by = bv = 0;
    written = {};
    [
      "--tilt-x", "--tilt-y", "--tilt-axis-x", "--tilt-axis-y", "--tilt-angle",
      "--room-tilt-x", "--room-tilt-y", "--gyro-tx", "--gyro-ty", "--gyro-z",
      "--sway-deg", "--bounce-y"
    ].forEach((n) => stage.style.removeProperty(n));
    if (roomEl) roomEl.classList.remove("tilt-live");
  }

  function onReducedChange() {
    disabled = !!(reducedMq && reducedMq.matches);
    if (disabled) resetAll();
    else attachSensors();
  }
  if (reducedMq) {
    if (reducedMq.addEventListener) reducedMq.addEventListener("change", onReducedChange);
    else if (reducedMq.addListener) reducedMq.addListener(onReducedChange);
  }

  /* ---------------- debug / QA hook (no UI) ---------------- */
  function snapshot() {
    const tiltX = cy * 4.0, tiltY = cx * 4.0;
    const roomActive = !!roomEl && !roomEl.hidden &&
      !roomEl.classList.contains("zooming") &&
      !roomEl.classList.contains("elevating") &&
      !roomEl.classList.contains("returning");
    return {
      enabled: !disabled,
      tx: +tx.toFixed(4), ty: +ty.toFixed(4),
      cx: +cx.toFixed(4), cy: +cy.toFixed(4),
      tiltX: +tiltX.toFixed(3), tiltY: +tiltY.toFixed(3),
      gyroTx: +(roomActive ? -cx * 10 : 0).toFixed(2),
      gyroTy: +(roomActive ? -cy * 6 : 0).toFixed(2),
      gyroZ: +(cy * 6).toFixed(2),
      sway: +sway.toFixed(3), bounce: +by.toFixed(3),
      roomActive: roomActive
    };
  }

  window.__tiltDebug = {
    setTilt: function (gamma, beta) {
      if (disabled) return snapshot();
      inputMode = "debug";
      lastSensorAt = 0;
      tx = clamp((Number(gamma) || 0) / 20, -1, 1);
      ty = clamp((Number(beta) || 0) / 20, -1, 1);
      ensureLoop();
      return snapshot();
    },
    shake: function (strength) {
      if (disabled) return snapshot();
      const s = clamp(Number(strength) || 1, 0, 3);
      inputMode = "debug";
      lastSensorAt = 0;
      kickSway(s);
      kickBounce(s);
      return snapshot();
    },
    reset: function () {
      if (disabled) return snapshot();
      tx = ty = cx = cy = 0; sway = swayV = by = bv = 0;
      inputMode = "debug"; lastSensorAt = 0;
      writeVars(true);
      ensureLoop();
      return snapshot();
    },
    getState: snapshot,
    get enabled() { return !disabled; }
  };
})();
