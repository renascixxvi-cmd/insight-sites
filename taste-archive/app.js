"use strict";

/* ============================================================
   취향 아카이브 — static app
   GitHub = code + deploy (GitHub Pages)
   Supabase = original DB (later). Fill CONFIG to read live data;
   empty CONFIG falls back to the embedded example data (data.js).
   Never put a service-role key or any secret here — anon key only,
   protected by Row Level Security.
   ============================================================ */
const CONFIG = {
  supabaseUrl: "",      // e.g. "https://<project>.supabase.co"
  supabaseAnonKey: "",  // public anon key (RLS-protected), not a secret
  table: "items"
};

const CATEGORIES = {
  book:      { label: "도서", creatorLabel: "저자" },
  film:      { label: "영화", creatorLabel: "감독" },
  music:     { label: "음악", creatorLabel: "아티스트" },
  fashion:   { label: "패션", creatorLabel: "브랜드" },
  furniture: { label: "가구", creatorLabel: "디자이너" }
};
const STATUS_LABEL = { owned: "소장", experienced: "경험함", wish: "위시", reference: "레퍼런스" };

const $ = (s) => document.querySelector(s);
const roomEl = $("#room"), shelfEl = $("#shelf"), detailEl = $("#detail");
const trackEl = $("#track");

let allItems = Array.isArray(window.TASTE_DATA) ? window.TASTE_DATA : [];
let currentCat = null;
let shelfItems = [];
let pos = 0;            // float index of shelf center
let velocity = 0;       // items per second
let lastCaption = -1;
let dragging = false;
let rafId = null;
let animTarget = null;      // item index the spring is settling to
let lean = 0, leanVel = 0;  // rotation-only lag spring (deg)
let press = 0, pressVel = 0, pressTarget = 0; // finger-hold depth 0..1
let lastTickIndex = 0, lastTickAt = 0, hapticsArmed = false, settleHaptic = false;
const REDUCED = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function hapticTick(ms) {
  if (REDUCED || !hapticsArmed || !navigator.vibrate) return;
  const now = performance.now();
  if (now - lastTickAt < 90) return; // ticks blur into buzz if too dense
  lastTickAt = now;
  try { navigator.vibrate(ms); } catch (e) { /* unsupported */ }
}
function checkCenterTick() {
  const ci = Math.round(pos);
  if (ci !== lastTickIndex) {
    lastTickIndex = ci;
    if (Math.abs(velocity) > 0.3) hapticTick(5); // selection tick ~8ms@0.3 native
  }
}

/* ---------------- data loading (Supabase-ready) ---------------- */
async function loadData() {
  if (CONFIG.supabaseUrl && CONFIG.supabaseAnonKey) {
    try {
      const res = await fetch(
        `${CONFIG.supabaseUrl}/rest/v1/${CONFIG.table}?select=*&state=eq.confirmed&order=created_at.asc`,
        { headers: { apikey: CONFIG.supabaseAnonKey, Authorization: `Bearer ${CONFIG.supabaseAnonKey}` } }
      );
      if (res.ok) {
        const rows = await res.json();
        if (Array.isArray(rows) && rows.length) {
          allItems = rows.map((r) => ({
            category: r.category, title: r.title, creator: r.creator || "",
            year: r.year ?? null, status: r.status || "reference",
            why: r.why || "", tags: r.tags || [], source: r.source || "",
            imageUrl: r.image_url || r.imageUrl || ""
          }));
        }
      }
    } catch (e) { /* fall back to embedded example data */ }
  }
}

/* ---------------- room decoration ---------------- */
function decorateRoom() {
  const spineColors = ["#6b4a3a","#44546a","#7a6a52","#5a4632","#3f5a4a","#8a6a42","#6b3a3a","#4a4a42","#71563a","#39424e"];
  let s = "", seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  [322, 438, 554].forEach((shelfY) => {
    let x = 140;
    while (x < 372) {
      const w = 9 + rnd() * 13, h = 78 + rnd() * 30;
      s += `<rect x="${x.toFixed(1)}" y="${(shelfY - h).toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" fill="${spineColors[Math.floor(rnd() * spineColors.length)]}"/>`;
      x += w + 2.5;
    }
  });
  $("#spines").innerHTML = s;

  let c = "";
  for (let i = 0; i < 7; i++) {
    const x = 772 + i * 26;
    c += `<rect x="${x}" y="${586 - (i % 3) * 5}" width="20" height="104" fill="${spineColors[(i * 3) % spineColors.length]}" transform="rotate(${-4 + i} ${x + 10} 690)"/>`;
  }
  c += `<path d="M760 640 H966 L956 696 H770 Z" fill="#241708"/>`;
  $("#crate").innerHTML = c;

  const garments = [
    ["M1086 252 q14 -12 28 0 l10 150 h-48 Z", "#4a4238"],
    ["M1134 252 q14 -12 28 0 l8 190 h-44 Z", "#2e3138"],
    ["M1180 252 q14 -12 28 0 l10 132 h-48 Z", "#6b5a44"]
  ];
  $("#garments").innerHTML = garments.map(([d, f]) =>
    `<path d="M${d.slice(1, 9)}" stroke="#8a8378" stroke-width="3" fill="none"/><path d="${d}" fill="${f}"/>`
  ).join("");
}

/* ---------------- navigation / motion ---------------- */
function openCategory(cat, objEl) {
  currentCat = cat;
  if (objEl) {
    const r = objEl.getBoundingClientRect(), st = $("#stage").getBoundingClientRect();
    const ox = ((r.left + r.width / 2 - st.left) / st.width) * 100;
    const oy = ((r.top + r.height / 2 - st.top) / st.height) * 100;
    $("#roomSvg").style.transformOrigin = `${ox}% ${oy}%`;
  }
  roomEl.classList.add("zooming");
  setTimeout(() => {
    roomEl.hidden = true;
    roomEl.classList.remove("zooming");
    buildShelf(cat);
    shelfEl.hidden = false;
    wakeChrome();
  }, 1120);
}

function backToRoom() {
  if (rafId !== null) cancelAnimationFrame(rafId); rafId = null; animTarget = null;
  shelfEl.hidden = true;
  detailEl.hidden = true;
  detailEl.classList.remove("open");
  roomEl.hidden = false;
  wakeChrome();
}

function buildShelf(cat) {
  shelfItems = allItems.filter((i) => i.category === cat);
  pos = 0; velocity = 0; animTarget = null; lean = leanVel = press = pressVel = pressTarget = 0; lastTickIndex = 0;
  $("#shelfTitle").textContent = CATEGORIES[cat].label;
  $("#shelfCount").textContent = shelfItems.length ? `${shelfItems.length}개` : "";
  $("#emptyState").hidden = shelfItems.length > 0;
  $("#emptyTitle").textContent = CATEGORIES[cat].label;
  lastCaption = -1;
  trackEl.innerHTML = shelfItems.map((item, i) => `
    <div class="item ${cat}" data-i="${i}" style="--hvar:${cat === "book" ? (0.93 + ((i * 37) % 8) / 100).toFixed(2) : 1}">
      <div class="spine l" ${item.imageUrl ? `style="background-image:url('${item.imageUrl}')"` : ""}></div><div class="spine r" ${item.imageUrl ? `style="background-image:url('${item.imageUrl}')"` : ""}></div>
      <div class="face">${item.imageUrl
        ? `<img src="${item.imageUrl}" alt="${escapeHtml(item.title)}" loading="lazy" onerror="this.outerHTML='<div class=fallback>${escapeHtml(item.title)}</div>'">`
        : `<div class="fallback">${escapeHtml(item.title)}</div>`}<div class="sheen"></div><div class="shade"></div></div>
    </div>`).join("");
  document.body.classList.add("hint-on");
  setTimeout(() => document.body.classList.remove("hint-on"), 2400);
  layoutShelf();
}

function shelfSpacing() {
  const base = Math.max(72, Math.min($("#stage").clientWidth * 0.14, 118));
  return currentCat === "music" ? base * 1.38 : base;
}
function syncStageSize() {
  document.documentElement.style.setProperty("--stage-h", $("#stage").clientHeight + "px");
}

function layoutShelf() {
  syncStageSize();
  const els = trackEl.children;
  const spacing = shelfSpacing();
  const stageH = $("#stage").clientHeight || 390;
  const speed = Math.abs(velocity);
  // spacing compresses with speed like sleeves pressed together mid-flip
  const compression = 1 - Math.min(speed * 0.02, 0.09);
  const speedFade = Math.min(speed / 5, 1); // motion-blur illusion on neighbors
  for (let i = 0; i < els.length; i++) {
    const off = i - pos;
    const abs = Math.abs(off);
    const spread = abs <= 1 ? abs : 1 + (abs - 1) * 0.58;
    // neighbors are physically pushed aside as an item takes the center,
    // like pulling one record out of a crate opens a gap around it
    const push = Math.sign(off) * spacing * 0.07 * Math.exp(-Math.pow(abs - 1, 2) / 0.4);
    const x = Math.sign(off) * spread * spacing * 1.28 * compression + push;
    const rotY = -72 * Math.tanh(off * 1.35);
    const centerF = Math.exp(-abs * abs * 1.6); // 1 at center -> 0 away
    const scale = (0.78 + 0.22 * Math.exp(-abs * 0.55)) * (1 - 0.015 * press * centerF);
    const lift = centerF * stageH * 0.02 * (1 - 0.55 * press); // pulled toward viewer
    const shade = 0.68 * (1 - Math.exp(-abs * 0.85));
    // light sweeps across the face as it turns through center
    const sheen = Math.max(0, 1 - abs) * 0.14;
    const sheenX = Math.max(-1, Math.min(1, off)) * 130;
    els[i].style.transform =
      `translate(-50%,-100%) translateX(${x.toFixed(2)}px) translateY(${(-lift).toFixed(2)}px) translateZ(${(-abs * 46 + centerF * 30).toFixed(1)}px) rotateY(${rotY.toFixed(2)}deg) rotateZ(${lean.toFixed(3)}deg) scale(${scale.toFixed(4)})`;
    els[i].style.setProperty("--shade", shade.toFixed(3));
    els[i].style.setProperty("--lift", centerF.toFixed(3));
    els[i].style.setProperty("--sheen", sheen.toFixed(3));
    els[i].style.setProperty("--sheen-x", sheenX.toFixed(1) + "%");
    els[i].style.zIndex = String(100 - Math.round(abs * 10));
    const op = abs > 4.6 ? 0 : 1 - 0.14 * speedFade * (1 - centerF);
    els[i].style.opacity = op.toFixed(3);
    els[i].style.pointerEvents = abs > 4.6 ? "none" : "auto";
  }
  const ci = Math.round(pos);
  if (ci !== lastCaption) {
    lastCaption = ci;
    const center = shelfItems[ci];
    const cap = $("#centerCaption");
    cap.style.opacity = "0.25";
    requestAnimationFrame(() => { cap.style.opacity = "1"; });
    cap.innerHTML = center
      ? `${escapeHtml(center.title)}${center.creator ? `<span>${escapeHtml(center.creator)}</span>` : ""}`
      : "";
  }
}

/* Unified physics tick: position spring (critically damped, no overshoot),
   lean spring (underdamped, rotation only), press spring. Transform/opacity
   only, so it holds 60fps. */
let lastTickT = 0;
function physicsTick(now) {
  rafId = null;
  const dt = Math.min((now - lastTickT) / 1000 || 0.016, 0.05);
  lastTickT = now;
  let active = false;

  if (!dragging && animTarget !== null) {
    const k = 30, c = 2 * Math.sqrt(k); // zeta = 1: glide in, never bounce back
    velocity += (-k * (pos - animTarget) - c * velocity) * dt;
    pos += velocity * dt;
    if (Math.abs(animTarget - pos) < 0.0008 && Math.abs(velocity) < 0.004) {
      pos = animTarget; velocity = 0; animTarget = null;
      if (settleHaptic) { settleHaptic = false; hapticTick(7); }
    } else active = true;
  }

  if (!REDUCED) {
    // tops lag behind travel, then settle upright with a whisper of oscillation
    const leanTarget = Math.max(-2.1, Math.min(2.1, velocity * 0.5));
    const w = 9, zeta = 0.38;
    leanVel += (-w * w * (lean - leanTarget) - 2 * zeta * w * leanVel) * dt;
    lean += leanVel * dt;
    if (Math.abs(lean - leanTarget) > 0.005 || Math.abs(leanVel) > 0.02) active = true;
    else { lean = leanTarget; leanVel = 0; }
  } else lean = 0;

  const pw = 14;
  pressVel += (-pw * pw * (press - pressTarget) - 2 * 0.9 * pw * pressVel) * dt;
  press += pressVel * dt;
  if (Math.abs(press - pressTarget) > 0.004 || Math.abs(pressVel) > 0.02) active = true;
  else { press = pressTarget; pressVel = 0; }

  layoutShelf();
  checkCenterTick();
  if (active || dragging) rafId = requestAnimationFrame(physicsTick);
}
function startPhysics() {
  if (rafId === null) { lastTickT = performance.now(); rafId = requestAnimationFrame(physicsTick); }
}

function animateShelf(targetOverride) {
  // Project where inertia would land (integral of exponential decay,
  // tau ~0.45s: between iOS .normal 0.5s and .fast 0.1s, weighted heavy),
  // snap there once, and let the spring inherit release velocity so
  // there is no velocity jump at finger-lift.
  const landing = pos + velocity * 0.45;
  animTarget = Math.max(0, Math.min(shelfItems.length - 1,
    targetOverride !== undefined ? targetOverride : Math.round(landing)));
  if (REDUCED) { pos = animTarget; velocity = 0; animTarget = null; layoutShelf(); return; }
  startPhysics();
}

/* Velocity tracker after Flutter/Android LeastSquaresVelocityTracker:
   quadratic least-squares fit over the last 100ms, recent samples weighted
   heavier; a >40ms pause before lift reports zero, not stale velocity. */
function trackVelocity(samples, now) {
  const usable = [];
  for (let i = samples.length - 1; i >= 0; i--) {
    const age = now - samples[i].t;
    if (age > 110) break;
    if (usable.length && samples[i + 1].t - samples[i].t > 40) break;
    usable.push(samples[i]);
  }
  if (usable.length < 2) return 0;
  if (now - usable[0].t > 40) return 0; // finger stopped, then lifted
  if (usable.length === 2) {
    const dt = (usable[0].t - usable[1].t) / 1000;
    return dt > 0 ? (usable[0].a - usable[1].a) / dt : 0;
  }
  // weighted normal equations for a = c0 + c1*u + c2*u^2, u in seconds rel. now
  const S = [0,0,0,0,0], T = [0,0,0];
  for (const s of usable) {
    const u = (s.t - now) / 1000;
    const w = Math.exp((s.t - now) / 70);
    const p = [1, u, u * u, u * u * u, u * u * u * u];
    for (let i = 0; i < 5; i++) S[i] += w * p[i];
    for (let i = 0; i < 3; i++) T[i] += w * p[i] * s.a;
  }
  const A = [[S[0],S[1],S[2],T[0]],[S[1],S[2],S[3],T[1]],[S[2],S[3],S[4],T[2]]];
  for (let col = 0; col < 3; col++) {
    let piv = col;
    for (let r = col + 1; r < 3; r++) if (Math.abs(A[r][col]) > Math.abs(A[piv][col])) piv = r;
    if (Math.abs(A[piv][col]) < 1e-9) return 0;
    [A[col], A[piv]] = [A[piv], A[col]];
    for (let r = 0; r < 3; r++) {
      if (r === col) continue;
      const f = A[r][col] / A[col][col];
      for (let cc = col; cc < 4; cc++) A[r][cc] -= f * A[col][cc];
    }
  }
  return A[1][3] / A[1][1]; // px per second at release
}

/* iOS rubber band: offset = (1 - 1/(x*c/d + 1)) * d, c = 0.55.
   Here in item units with d = 0.9 items: initial slope 0.55, saturating. */
function rubberBand(overshoot) {
  const c = 0.55, d = 0.9, x = Math.abs(overshoot);
  return Math.sign(overshoot) * (1 - 1 / (x * c / d + 1)) * d;
}

/* drag / swipe with velocity */
(function initDrag() {
  const stage = $("#shelfStage");
  const SLOP = 6; // px before a touch becomes a drag: taps feel intentional
  let startA = 0, startPos = 0, moved = 0, engaged = false, samples = [];
  // In CSS-rotated landscape the stage's local +x runs down the screen,
  // so the finger axis is clientY there and clientX otherwise.
  const axis = (e) => document.body.classList.contains("rotated") ? e.clientY : e.clientX;
  stage.addEventListener("pointerdown", (e) => {
    if (!shelfItems.length) return;
    dragging = true; engaged = false; moved = 0;
    startA = axis(e); startPos = pos;
    samples = [{ t: performance.now(), a: startA }];
    animTarget = null; settleHaptic = false;
    hapticsArmed = true; lastTickIndex = Math.round(pos);
    pressTarget = 1; // finger holds the record: slight press-in
    stage.setPointerCapture(e.pointerId);
    wakeChrome(); startPhysics();
  });
  stage.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    const events = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    for (const ev of events) samples.push({ t: performance.now(), a: axis(ev) });
    if (samples.length > 24) samples.splice(0, samples.length - 24);
    const spacing = shelfSpacing();
    const d = axis(e) - startA;
    moved = Math.max(moved, Math.abs(d));
    if (!engaged && moved < SLOP) return;
    if (!engaged) { engaged = true; startA += Math.sign(d) * SLOP; }
    // 1:1 finger tracking inside the range, iOS curve past the edges
    const raw = startPos - (axis(e) - startA) / spacing;
    const maxPos = shelfItems.length - 1;
    pos = raw < 0 ? rubberBand(raw) : raw > maxPos ? maxPos + rubberBand(raw - maxPos) : raw;
    velocity = -trackVelocity(samples, performance.now()) / spacing;
    layoutShelf(); checkCenterTick();
  });
  const end = (e) => {
    if (!dragging) return;
    dragging = false; pressTarget = 0;
    if (!engaged) {
      const itemEl = e.target.closest(".item");
      velocity = 0;
      if (itemEl) {
        const i = Number(itemEl.dataset.i);
        if (i === Math.round(pos)) { openDetail(shelfItems[i]); return; }
        velocity = (i - pos) * 2.4; settleHaptic = true; animateShelf(i); return;
      }
      animateShelf(Math.round(pos)); return;
    }
    velocity = Math.max(-8, Math.min(8, -trackVelocity(samples, performance.now()) / shelfSpacing()));
    settleHaptic = true;
    animateShelf();
  };
  stage.addEventListener("pointerup", end);
  stage.addEventListener("pointercancel", end);

  // trackpad / wheel: same physics, settle after the gesture quiets
  let wheelTimer = null;
  stage.addEventListener("wheel", (e) => {
    if (!shelfItems.length || dragging) return;
    e.preventDefault();
    const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    const maxPos = shelfItems.length - 1;
    const raw = pos + delta / shelfSpacing();
    pos = raw < 0 ? rubberBand(raw) : raw > maxPos ? maxPos + rubberBand(raw - maxPos) : raw;
    velocity = Math.max(-8, Math.min(8, delta / shelfSpacing() * 6));
    animTarget = null;
    layoutShelf(); startPhysics();
    clearTimeout(wheelTimer);
    wheelTimer = setTimeout(() => animateShelf(), 90);
  }, { passive: false });
})();

/* ---------------- detail ---------------- */
function openDetail(item) {
  if (!item) return;
  const cat = CATEGORIES[item.category];
  $("#dCat").textContent = cat.label;
  $("#dTitle").textContent = item.title;
  $("#dCreator").textContent = item.creator || "";
  const meta = [];
  if (item.year) meta.push(["연도", item.year]);
  if (item.status) meta.push(["상태", STATUS_LABEL[item.status] || item.status]);
  $("#dMeta").innerHTML = meta.map(([k, v]) => `<div><dt>${k}</dt><dd>${escapeHtml(String(v))}</dd></div>`).join("");
  $("#dWhy").textContent = item.why || "";
  $("#dTags").innerHTML = (item.tags || []).map((t) => `<span>${escapeHtml(t)}</span>`).join("");
  $("#dSource").textContent = item.source ? `출처 · ${item.source}` : "";
  const img = $("#detailImg");
  img.src = item.imageUrl || "";
  img.alt = item.title;
  $("#detailBg").style.backgroundImage = item.imageUrl ? `url("${item.imageUrl}")` : "none";
  shelfEl.hidden = true;
  detailEl.hidden = false;
  requestAnimationFrame(() => requestAnimationFrame(() => detailEl.classList.add("open")));
  wakeChrome();
}

function backToShelf() {
  detailEl.classList.remove("open");
  setTimeout(() => { detailEl.hidden = true; shelfEl.hidden = false; layoutShelf(); }, 780);
}

/* ---------------- chrome idle fade ---------------- */
let idleTimer = null;
function wakeChrome() {
  document.body.classList.remove("idle");
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => document.body.classList.add("idle"), 1800);
}
["pointermove", "pointerdown", "keydown"].forEach((ev) =>
  document.addEventListener(ev, wakeChrome, { passive: true }));

/* ---------------- portrait / rotate ---------------- */
function checkOrientation() {
  const portrait = window.innerHeight > window.innerWidth;
  $("#rotateGuide").hidden = !(portrait && !document.body.classList.contains("rotated"));
  $("#exitRotate").hidden = !document.body.classList.contains("rotated");
}
$("#rotateBtn").addEventListener("click", async () => {
  try { await document.documentElement.requestFullscreen(); } catch (e) { /* CSS fallback below */ }
  document.body.classList.add("rotated");
  checkOrientation(); layoutShelf();
});
$("#exitRotate").addEventListener("click", async () => {
  document.body.classList.remove("rotated");
  try { if (document.fullscreenElement) await document.exitFullscreen(); } catch (e) {}
  checkOrientation(); layoutShelf();
});
window.addEventListener("resize", () => { checkOrientation(); syncStageSize(); if (!shelfEl.hidden) layoutShelf(); });

/* ---------------- wiring ---------------- */
document.querySelectorAll(".obj").forEach((el) => {
  el.addEventListener("click", () => openCategory(el.dataset.cat, el));
  el.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openCategory(el.dataset.cat, el); }
  });
});
$("#backToRoom").addEventListener("click", backToRoom);
$("#backToShelf").addEventListener("click", backToShelf);
document.addEventListener("keydown", (e) => {
  if (!detailEl.hidden && e.key === "Escape") backToShelf();
  else if (!shelfEl.hidden && e.key === "Escape") backToRoom();
  else if (!shelfEl.hidden && (e.key === "ArrowRight" || e.key === "ArrowLeft")) {
    const t = Math.max(0, Math.min(shelfItems.length - 1,
      Math.round(pos) + (e.key === "ArrowRight" ? 1 : -1)));
    velocity = (t - pos) * 2.6;
    animateShelf(t);
  } else if (!shelfEl.hidden && e.key === "Enter") {
    openDetail(shelfItems[Math.round(pos)]);
  }
});

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

decorateRoom();
syncStageSize();
checkOrientation();
wakeChrome();
loadData();
