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
  supabaseUrl: "https://ynelintrgvgrgdisbmfe.supabase.co",
  supabaseAnonKey: "sb_publishable_9F1lsVAVx6K3kwV1uj5FVQ_lwChorA5", // public publishable key (RLS-protected), not a secret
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
const $$ = (s) => Array.from(document.querySelectorAll(s));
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
let entry = null;      // category entry choreography {cat,start,amp}
let discAngle = 0;     // LP rotation, shared by shelf center + turntable
let detailState = null; // {item, rotY, rotX, velY, playing, speed, raf, last, showPhoto}
let navToken = 0;      // invalidates stale navigation timers
let navigating = false;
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
  updateRoomCounts();
  if (CONFIG.supabaseUrl && CONFIG.supabaseAnonKey) {
    try {
      const base = CONFIG.supabaseUrl.replace(/\/+$/, "");
      const headers = { apikey: CONFIG.supabaseAnonKey };
      // Publishable keys (sb_publishable_...) use apikey header; legacy JWT anon keys also send Bearer
      if (!CONFIG.supabaseAnonKey.startsWith("sb_publishable_")) {
        headers.Authorization = `Bearer ${CONFIG.supabaseAnonKey}`;
      }
      const res = await fetch(
        `${base}/rest/v1/${CONFIG.table}?select=*&state=eq.confirmed&order=created_at.asc`,
        { headers }
      );
      if (res.ok) {
        const rows = await res.json();
        if (Array.isArray(rows) && rows.length) {
          const live = rows.map((r) => ({
            id: r.id,
            category: r.category,
            title: r.title,
            creator: r.creator || "",
            year: r.year ?? null,
            status: r.status || "reference",
            why: r.why || "",
            tags: Array.isArray(r.tags) ? r.tags : [],
            source: r.source || "",
            sourceUrl: r.source_url || "",
            externalId: r.external_id || "",
            form: r.form || "",
            imageUrl: r.image_url || r.imageUrl || "",
            frontImageUrl: r.front_image_url || "",
            backImageUrl: r.back_image_url || "",
            metadata: r.metadata || {}
          }));
          const liveCats = new Set(live.map((i) => i.category));
          const fallback = (Array.isArray(window.TASTE_DATA) ? window.TASTE_DATA : [])
            .filter((i) => !liveCats.has(i.category));
          allItems = [...live, ...fallback];
        }
      }
    } catch (e) { /* fall back to embedded example data */ }
  }
  updateRoomCounts();
}

function updateRoomCounts() {
  const counts = {};
  for (const it of allItems) counts[it.category] = (counts[it.category] || 0) + 1;
  document.querySelectorAll(".obj-count[data-count]").forEach((el) => {
    const n = counts[el.dataset.count] || 0;
    el.textContent = n > 0 ? ` · ${n}` : "";
  });
  if (typeof syncRoomLayout === "function") syncRoomLayout();
}

/* ---------------- room atmosphere: subtle 3D parallax + volumetric spotlight dust ---------------- */
let roomAtmosRaf = null;
function startRoomAtmosphere() {
  if (REDUCED || roomAtmosRaf !== null || roomEl.hidden) return;
  const stageEl = $("#roomStage");
  const canvas = $("#roomDust");
  if (!stageEl || !canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  if (!canvas._motes) {
    // 36 whisper-soft dust motes drifting inside the 5 overhead spotlight cones
    const cones = [0.16, 0.35, 0.538, 0.715, 0.885];
    canvas._motes = Array.from({ length: 36 }, (_, idx) => {
      const cx = cones[idx % cones.length];
      return {
        cx,
        ox: (Math.random() - 0.5) * 0.14,
        y: 0.13 + Math.random() * 0.68,
        r: 0.7 + Math.random() * 1.45,
        vy: -(0.005 + Math.random() * 0.011),
        vx: (Math.random() - 0.5) * 0.004,
        phase: Math.random() * Math.PI * 2,
        speed: 0.6 + Math.random() * 1.1,
        alpha: 0.10 + Math.random() * 0.22,
      };
    });
  }
  const ptr = (canvas._ptr = canvas._ptr || { tx: 0, ty: 0, x: 0, y: 0 });
  if (!canvas._wired) {
    canvas._wired = true;
    roomEl.addEventListener("pointermove", (e) => {
      if (roomEl.hidden || roomEl.classList.contains("zooming")) return;
      const r = roomEl.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const nx = ((e.clientX - r.left) / r.width) * 2 - 1;
      const ny = ((e.clientY - r.top) / r.height) * 2 - 1;
      ptr.tx = Math.max(-1, Math.min(1, nx));
      ptr.ty = Math.max(-1, Math.min(1, ny));
      roomEl.classList.add("parallax-live");
    }, { passive: true });
    roomEl.addEventListener("pointerleave", () => { ptr.tx = 0; ptr.ty = 0; }, { passive: true });
  }

  let last = performance.now();
  function tick(now) {
    if (roomEl.hidden) { roomAtmosRaf = null; return; }
    const dt = Math.min((now - last) / 1000 || 0.016, 0.05);
    last = now;

    // Smooth critically-damped spatial parallax (freezes during dolly zoom)
    if (!roomEl.classList.contains("zooming")) {
      const ease = 1 - Math.exp(-dt * 4.2);
      ptr.x += (ptr.tx - ptr.x) * ease;
      ptr.y += (ptr.ty - ptr.y) * ease;
      stageEl.style.setProperty("--px", (-ptr.x * 9).toFixed(2) + "px");
      stageEl.style.setProperty("--py", (-ptr.y * 4.5).toFixed(2) + "px");
      stageEl.style.setProperty("--ry", (ptr.x * 0.85).toFixed(3) + "deg");
      stageEl.style.setProperty("--rx", (-ptr.y * 0.45).toFixed(3) + "deg");
    }

    // Resize canvas cleanly to stage
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
    const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }

    ctx.clearRect(0, 0, w, h);
    if (!roomEl.classList.contains("zooming")) {
      const t = now / 1000;
      for (const m of canvas._motes) {
        m.y += m.vy * dt;
        m.ox += (m.vx + Math.sin(t * m.speed + m.phase) * 0.0022) * dt;
        if (m.y < 0.12) { m.y = 0.81; m.ox = (Math.random() - 0.5) * 0.14; }
        if (Math.abs(m.ox) > 0.11) m.ox *= 0.96;
        const px = (m.cx + m.ox) * w;
        const py = m.y * h;
        const twinkle = 0.55 + 0.45 * Math.sin(t * m.speed * 1.6 + m.phase);
        const fadeEdge = Math.min(1, (m.y - 0.12) * 7, (0.82 - m.y) * 5);
        const a = m.alpha * twinkle * Math.max(0, fadeEdge);
        const rad = m.r * dpr;
        const g = ctx.createRadialGradient(px, py, 0, px, py, rad * 2.8);
        g.addColorStop(0, `rgba(255,244,216,${a.toFixed(3)})`);
        g.addColorStop(1, "rgba(255,244,216,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(px, py, rad * 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    roomAtmosRaf = requestAnimationFrame(tick);
  }
  roomAtmosRaf = requestAnimationFrame(tick);
}

/* ---------------- room decoration ---------------- */
function decorateRoom() {
  startRoomAtmosphere();
  const spinesEl = $("#spines"), crateEl = $("#crate"), garmentsEl = $("#garments");
  if (!spinesEl && !crateEl && !garmentsEl) return;
  const spineColors = ["#6b4a3a","#44546a","#7a6a52","#5a4632","#3f5a4a","#8a6a42","#6b3a3a","#4a4a42","#71563a","#39424e"];
  let s = "", seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  if (spinesEl) {
    [322, 438, 554].forEach((shelfY) => {
      let x = 140;
      while (x < 372) {
        const w = 9 + rnd() * 13, h = 78 + rnd() * 30;
        s += `<rect x="${x.toFixed(1)}" y="${(shelfY - h).toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" fill="${spineColors[Math.floor(rnd() * spineColors.length)]}"/>`;
        x += w + 2.5;
      }
    });
    spinesEl.innerHTML = s;
  }
  if (crateEl) {
    let c = "";
    for (let i = 0; i < 7; i++) {
      const x = 772 + i * 26;
      c += `<rect x="${x}" y="${586 - (i % 3) * 5}" width="20" height="104" fill="${spineColors[(i * 3) % spineColors.length]}" transform="rotate(${-4 + i} ${x + 10} 690)"/>`;
    }
    c += `<path d="M760 640 H966 L956 696 H770 Z" fill="#241708"/>`;
    crateEl.innerHTML = c;
  }
  if (garmentsEl) {
    const garments = [
      ["M1086 252 q14 -12 28 0 l10 150 h-48 Z", "#4a4238"],
      ["M1134 252 q14 -12 28 0 l8 190 h-44 Z", "#2e3138"],
      ["M1180 252 q14 -12 28 0 l10 132 h-48 Z", "#6b5a44"]
    ];
    garmentsEl.innerHTML = garments.map(([d, f], i) =>
      `<g class="garment" style="animation-delay:${(i * 0.09).toFixed(2)}s"><path d="M${d.slice(1, 9)}" stroke="#8a8378" stroke-width="3" fill="none"/><path d="${d}" fill="${f}"/></g>`
    ).join("");
  }
}

/* ---------------- navigation / motion ----------------
   Entering a category should feel like handling the real object:
   the room object reacts in character (spotlight blooms, projector warms,
   lamp glows) while the camera dollies in, then shelf items arrive with
   per-category physics. */
const ENTRY = {
  // dur/stagger in ms; roomMs = full object transition breath before room is put away (~0.88–0.92s)
  book:      { dur: 880, stagger: 50, roomMs: 900 },
  music:     { dur: 800, stagger: 54, roomMs: 900 },
  film:      { dur: 960, stagger: 44, roomMs: 920 },
  fashion:   { dur: 920, stagger: 60, roomMs: 920 },
  furniture: { dur: 960, stagger: 60, roomMs: 920 }
};

function openCategory(cat, objEl) {
  if (navigating) return;
  navigating = true;
  const token = ++navToken;
  currentCat = cat;
  hapticsArmed = true; // the tap that opens a category arms the arrival tick
  $$(".obj").forEach((el) => el.removeAttribute("data-active"));
  if (objEl) objEl.setAttribute("data-active", "1");

  syncStageSize(); // keep --stage-w/--stage-h fresh so mobile/rotated overlays size correctly
  const stage = $("#roomStage");
  // aim the dolly at the object's declared focus point (data-ox / data-oy in 1600x900 room space),
  // mapped through the same slice + safe-scale transform the SVG backdrop uses.
  let ox = 50, oy = 50;
  if (objEl && stage) {
    const W = stage.clientWidth, H = stage.clientHeight;
    const map = roomMapper(W, H);
    const dx = parseFloat(objEl.dataset.ox), dy = parseFloat(objEl.dataset.oy);
    if (isFinite(dx) && isFinite(dy) && W && H) {
      ox = (map.x((dx / 100) * ROOM_VIEW.w) / W) * 100;
      oy = (map.y((dy / 100) * ROOM_VIEW.h) / H) * 100;
    } else {
      const r = objEl.getBoundingClientRect(), st = $("#stage").getBoundingClientRect();
      ox = ((r.left + r.width / 2 - st.left) / st.width) * 100;
      oy = ((r.top + r.height * 0.44 - st.top) / st.height) * 100;
    }
    ox = Math.max(0, Math.min(100, ox));
    oy = Math.max(0, Math.min(100, oy));
    // Move the transform-origin to the focus point now, with a compensating translate
    // ((centre - origin) * (1 - baseScale)) so the resting framing does not jump.
    stage.style.transition = "none";
    stage.style.transformOrigin = `${ox.toFixed(2)}% ${oy.toFixed(2)}%`;
    roomEl.style.setProperty("--zoom-tx", ((0.5 - ox / 100) * W * (1 - ROOM_VIEW.k)).toFixed(2) + "px");
    roomEl.style.setProperty("--zoom-ty", ((0.5 - oy / 100) * H * (1 - ROOM_VIEW.k)).toFixed(2) + "px");
    // start the dolly from dead centre (drop any live pointer/gyro parallax offsets)
    stage.style.setProperty("--px", "0px"); stage.style.setProperty("--py", "0px");
    stage.style.setProperty("--ry", "0deg"); stage.style.setProperty("--rx", "0deg");
    // signature-light anchors in stage space: projector lens (444,544), brass lamp shade (1299,424)
    // and the 2.39:1 cinema letterbox bar height for this viewport.
    const mapPt = (x, y) => [
      ((map.x(x) / W) * 100).toFixed(2) + "%",
      ((map.y(y) / H) * 100).toFixed(2) + "%"
    ];
    const lens = mapPt(444, 544), lamp = mapPt(1299, 424);
    roomEl.style.setProperty("--lens-x", lens[0]); roomEl.style.setProperty("--lens-y", lens[1]);
    roomEl.style.setProperty("--lamp-x", lamp[0]); roomEl.style.setProperty("--lamp-y", lamp[1]);
    const barPct = Math.max(0, (H - W / 2.39) / 2 / H * 100);
    roomEl.style.setProperty("--film-bar", barPct.toFixed(2) + "%");
    void stage.getBoundingClientRect();
    stage.style.transition = "";
  }
  roomEl.style.setProperty("--fx", `${ox.toFixed(2)}%`);
  roomEl.style.setProperty("--fy", `${oy.toFixed(2)}%`);
  roomEl.dataset.cat = cat;
  roomEl.classList.remove("parallax-live", "returning", "zooming");

  // Stage 1: tactile tap — soft focus vignette + ripple burst
  roomEl.classList.add("elevating");
  hapticTick(5);

  const dollyAt = REDUCED ? 10 : 70;
  const revealAt = REDUCED ? 40 : Math.max(200, ENTRY[cat].roomMs - 300);

  // Stage 2: one restrained camera dolly — scale ~1.46, rack-focus blur 0→8px (6px on mobile), warm matte dissolve, ~0.9s total
  setTimeout(() => {
    if (token !== navToken) return;
    roomEl.classList.remove("elevating");
    roomEl.classList.add("zooming");
  }, dollyAt);

  // Stage 3: shelf arrives as the breath lands
  setTimeout(() => {
    if (token !== navToken) return;
    buildShelf(cat);
    shelfEl.classList.remove("receded");
    shelfEl.hidden = false;
    requestAnimationFrame(() => shelfEl.classList.add("shelf-in"));
    // fashion: the veils part and the hung clothes catch a soft sway impulse
    if (cat === "fashion" && window.__tiltDebug && typeof window.__tiltDebug.shake === "function") {
      window.__tiltDebug.shake(0.5);
    }
    wakeChrome();
  }, revealAt);

  setTimeout(() => {
    if (token !== navToken) return;
    roomEl.hidden = true;
    roomEl.classList.remove("elevating", "zooming");
    $$(".obj").forEach((el) => el.removeAttribute("data-active"));
    navigating = false;
    hapticTick(7); // arrival: the object is in hand
  }, REDUCED ? 80 : ENTRY[cat].roomMs);
}

function backToRoom() {
  const token = ++navToken;
  navigating = false;
  if (rafId !== null) cancelAnimationFrame(rafId); rafId = null; animTarget = null; entry = null;
  if (detailState && detailState.raf !== null) cancelAnimationFrame(detailState.raf);
  if (detailState) detailState.raf = null;
  detailEl.hidden = true;
  detailEl.classList.remove("open");
  // putting it back: the room reappears one step in front of the work, soft and dim,
  // then takes a gentle step back to the full gallery panorama (scale 1.06→1.0, blur 4px→0)
  roomEl.hidden = false;
  roomEl.classList.remove("elevating", "zooming", "parallax-live");
  $$(".obj").forEach((el) => el.removeAttribute("data-active"));
  const stage = $("#roomStage");
  roomEl.style.removeProperty("--zoom-tx");
  roomEl.style.removeProperty("--zoom-ty");
  if (stage) {
    stage.style.transformOrigin = "50% 50%";
    stage.style.transition = "none";
    if (!REDUCED) {
      stage.style.transform = "translate3d(0,0,0) scale(calc(var(--room-scale,1.06) * 1.06)) translate3d(0,0,0) rotateY(0deg) rotateX(0deg)";
      stage.style.filter = "blur(4px) brightness(.84)";
    }
    void stage.getBoundingClientRect();
    stage.style.transition = "";
    if (!REDUCED) requestAnimationFrame(() => { stage.style.transform = ""; stage.style.filter = ""; });
    else { stage.style.transform = ""; stage.style.filter = ""; }
  }
  roomEl.classList.add("returning");
  setTimeout(() => { if (token === navToken) roomEl.classList.remove("returning"); }, REDUCED ? 60 : 780);
  startRoomAtmosphere();
  shelfEl.classList.remove("shelf-in", "entering", "receded");
  setTimeout(() => { if (token === navToken) shelfEl.hidden = true; }, REDUCED ? 40 : 560);
  wakeChrome();
}

/* ---- procedural object renderers (no external 3D lib) ----
   Furniture is built from CSS-3D planes/boxes per form; fashion is a
   clipped silhouette with woven texture over the product photo;
   music gets a real disc element behind the sleeve. */
function furnitureModelHTML(form) {
  if (form === "table") return `<div class="furn-model table">
    <div class="fm-shadow"></div>
    <div class="fm-leg leg-a"></div><div class="fm-leg leg-b"></div>
    <div class="fm-pivot"></div>
    <div class="fm-glass"></div><div class="fm-glass-edge"></div></div>`;
  if (form === "lamp") return `<div class="furn-model lamp">
    <div class="fm-shadow"></div>
    <svg class="fm-arc" viewBox="0 0 200 200" preserveAspectRatio="none" aria-hidden="true">
      <path d="M34 196 L40 84 Q46 18 118 10 Q176 4 184 44" fill="none" stroke="#b9b4aa" stroke-width="3.4" stroke-linecap="round"/>
      <path d="M34 196 L40 84 Q46 18 118 10 Q176 4 184 44" fill="none" stroke="#e8e2d4" stroke-width="1.1" stroke-linecap="round" opacity=".7"/></svg>
    <div class="fm-shade"></div><div class="fm-glow"></div>
    <div class="fm-marble"><span class="fm-hole"></span></div></div>`;
  return `<div class="furn-model chair">
    <div class="fm-shadow"></div>
    <div class="fm-shell back-shell"></div>
    <div class="fm-cushion head"></div><div class="fm-cushion back"></div>
    <div class="fm-arm arm-l"></div><div class="fm-arm arm-r"></div>
    <div class="fm-cushion seat"></div>
    <div class="fm-stem"></div>
    <div class="fm-star s1"></div><div class="fm-star s2"></div><div class="fm-star s3"></div>
    <div class="fm-ottoman"><div class="fm-cushion otto-top"></div><div class="fm-stem otto-stem"></div></div></div>`;
}
/* Fashion: 2D Musinsa front + back cutouts materialized into real 3D
   volumetric garments via Fashion3D (WebGL) on walnut/metal hangers.
   Each piece keeps its own natural silhouette and proportions. */
let shelfFashionViewers = [];
let rackSpin = [];
let shelfBuildToken = 0;
function destroyShelfFashionViewers() {
  for (const v of shelfFashionViewers) if (v) v.destroy();
  shelfFashionViewers = [];
  rackSpin = [];
}
const KNOWN_FASHION_FORMS = new Set([
  "outer", "top", "bottom", "bag", "cap", "shoes",
  "knit-cream", "knit-charcoal", "jeans"
]);
const FASHION_WIDTH_MAP = {
  "outer": 0.56,
  "top": 0.54,
  "bottom": 0.42,
  "bag": 0.44,
  "cap": 0.42,
  "shoes": 0.48,
  "knit-cream": 0.552,
  "knit-charcoal": 0.516,
  "jeans": 0.394
};
function resolveFashionForm(item) {
  if (item && item.form && KNOWN_FASHION_FORMS.has(item.form)) return item.form;
  const meta = (item && item.metadata) || {};
  const text = [
    item && item.title,
    meta.item_type,
    meta.musinsa_category,
    Array.isArray(item && item.tags) ? item.tags.join(" ") : ""
  ].filter(Boolean).join(" ");
  if (/볼\s*캡|볼캡|모자|비니|버킷햇|headwear|\bcap\b|\bhat\b/i.test(text)) return "cap";
  if (/신발|슬립온|더비|로퍼|부츠|스니커즈|구두|운동화|shoes|loafer|derby|sneaker|boot/i.test(text)) return "shoes";
  if (/토트백|백팩|크로스백|숄더백|가방|\bbag\b|tote|backpack/i.test(text)) return "bag";
  if (/팬츠|바지|데님\s*팬츠|청바지|슬랙스|트라우저|쇼츠|스커트|pants|jeans|trouser|shorts|skirt/i.test(text)) return "bottom";
  if (/패딩|자켓|재킷|봄버|코트|점퍼|아우터|블루종|무스탕|jacket|coat|bomber|padding|outer|parka/i.test(text)) return "outer";
  return "top";
}
function garmentHTML(item) {
  const form = resolveFashionForm(item);
  const fb = item.frontImageUrl || item.imageUrl || "";
  return `<div class="garment-wrap ${form}">
    <canvas class="garment-3d-canvas" aria-hidden="true"></canvas>
    ${fb ? `<img class="garment-fallback" src="${fb}" alt="" decoding="async" draggable="false">` : ""}
  </div>`;
}
function bookModelHTML(item) {
  const front = item.imageUrl || "";
  const spine = (item.metadata && item.metadata.spine_url) || item.spineUrl || front;
  const back = (item.metadata && item.metadata.back_url) || item.backImageUrl || "";
  const fStyle = front ? `style="background-image:url('${escapeHtml(front)}')"` : "";
  const sStyle = spine ? `style="background-image:url('${escapeHtml(spine)}')"` : "";
  const bStyle = back ? `style="background-image:url('${escapeHtml(back)}')"` : fStyle;
  return `<div class="book-3d">
    <div class="bk-shadow"></div>
    <div class="bk-face bk-front" ${fStyle}></div>
    <div class="bk-face bk-back${back ? "" : " no-back"}" ${bStyle}></div>
    <div class="bk-spine" ${sStyle}></div>
    <div class="bk-fore"></div>
    <div class="bk-top"></div>
    <div class="bk-bottom"></div>
  </div>`;
}
function shelfItemHTML(item, i, cat) {
  const img = item.imageUrl
    ? `<img src="${item.imageUrl}" alt="${escapeHtml(item.title)}" loading="lazy" decoding="async" draggable="false" onerror="this.outerHTML='<div class=fallback>${escapeHtml(item.title)}</div>'">`
    : `<div class="fallback">${escapeHtml(item.title)}</div>`;
  const face = `<div class="face">${img}<div class="hinge"></div><div class="sheen"></div><div class="shade"></div></div>`;
  if (cat === "music") return `
    <div class="lp-disc" aria-hidden="true"><div class="lp-spin"><div class="lp-grooves"></div><div class="lp-label" ${item.imageUrl ? `style="background-image:url('${item.imageUrl}')"` : ""}></div></div><div class="lp-glint"></div></div>${face}`;
  if (cat === "book") {
    const spine = (item.metadata && item.metadata.spine_url) || item.spineUrl || "";
    const back = (item.metadata && item.metadata.back_url) || item.backImageUrl || "";
    const front = item.imageUrl || "";
    const sStyle = spine
      ? `style="background-image:url('${escapeHtml(spine)}')"`
      : (front ? `style="--cover-img:url('${escapeHtml(front)}')"` : "");
    const bStyle = back
      ? `style="background-image:url('${escapeHtml(back)}')"`
      : (front ? `style="background-image:url('${escapeHtml(front)}')"` : "");
    return `
      <div class="bk-back${back ? "" : " no-back"}" ${bStyle} aria-hidden="true"></div>
      <div class="bk-spine${spine ? "" : " no-spine"}" ${sStyle} aria-hidden="true">${spine ? "" : `<span class="bk-spine-title">${escapeHtml(item.title)}</span>`}</div>
      <div class="bk-fore" aria-hidden="true"></div>
      <div class="bk-top" aria-hidden="true"></div>
      <div class="bk-bottom" aria-hidden="true"></div>
      ${face}`;
  }
  if (cat === "furniture") return `${furnitureModelHTML(item.form || "chair")}<div class="shade model-shade"></div>`;
  if (cat === "fashion") return `${garmentHTML(item)}<div class="shade model-shade"></div>`;
  return `
    <div class="spine l" ${item.imageUrl ? `style="background-image:url('${item.imageUrl}')"` : ""}></div><div class="spine r" ${item.imageUrl ? `style="background-image:url('${item.imageUrl}')"` : ""}></div>${face}`;
}

let bookViewMode = "3d";
try {
  const savedView = localStorage.getItem("taste_book_view_v1");
  if (savedView === "years" || savedView === "3d") bookViewMode = savedView;
} catch (e) {}

function getBookShelfYear(item) {
  const md = (item && item.metadata) || {};
  const rawDate = md.read_year || md.read_at || md.finished_at || md.highlight_latest_at || "";
  if (rawDate) {
    const m = String(rawDate).match(/(19|20)\d{2}/);
    if (m) return m[0];
  }
  if (item && item.year && /^\d{4}$/.test(String(item.year))) return String(item.year);
  return "기타";
}

function renderBookYearShelf(books) {
  const groupsEl = $("#ysGroups");
  const summaryEl = $("#ysSummary");
  if (!groupsEl) return;
  const totalPages = books.reduce((acc, b) => acc + (Number(b.metadata && b.metadata.pages) || 0), 0);
  if (summaryEl) {
    summaryEl.textContent = books.length
      ? `총 ${books.length}권${totalPages ? ` · ${totalPages.toLocaleString()}p` : ""}`
      : "";
  }
  if (!books.length) {
    groupsEl.innerHTML = `<div class="ys-empty">아직 꽂힌 책이 없습니다.<br>인박스에서 도서를 확정하면 연도별로 여기에 쌓입니다.</div>`;
    return;
  }

  const byYear = new Map();
  books.forEach((b, idx) => {
    const yr = getBookShelfYear(b);
    if (!byYear.has(yr)) byYear.set(yr, []);
    byYear.get(yr).push({ item: b, idx });
  });
  const sortedYears = Array.from(byYear.keys()).sort((a, b) => {
    if (a === "기타") return 1;
    if (b === "기타") return -1;
    return Number(b) - Number(a);
  });

  groupsEl.innerHTML = sortedYears.map((yr) => {
    const list = byYear.get(yr);
    const yrPages = list.reduce((s, x) => s + (Number(x.item.metadata && x.item.metadata.pages) || 0), 0);
    const yrHighlights = list.reduce((s, x) => s + (Number(x.item.metadata && x.item.metadata.highlight_count) || 0), 0);
    const spines = list.map(({ item, idx }) => {
      const md = item.metadata || {};
      const pages = Number(md.pages) || 0;
      const hMm = Number(md.height_mm) || 0;
      const tMm = Number(md.thickness_mm) || 0;
      const h = hMm ? Math.max(150, Math.min(228, Math.round(hMm * 0.90))) : (174 + ((idx * 29) % 26));
      const w = (hMm && tMm)
        ? Math.max(18, Math.min(54, Math.round(h * (tMm / hMm))))
        : (pages ? Math.max(20, Math.min(46, Math.round(pages * 0.082))) : (24 + ((idx * 17) % 14)));
      const spineUrl = md.spine_url || item.spineUrl || "";
      const frontUrl = item.imageUrl || "";
      const coverVar = frontUrl ? `--cover-img:url('${escapeHtml(frontUrl)}');` : "";
      const hasMm = !!(hMm && tMm);
      return `<button class="ys-spine${spineUrl ? "" : " no-spine"}" type="button" data-i="${idx}" data-has-mm="${hasMm ? "1" : "0"}" style="${coverVar}--sw:${w}px;--sh:${h}px" aria-label="${escapeHtml(item.title)}">
        ${spineUrl
          ? `<img class="ys-spine-img" src="${escapeHtml(spineUrl)}" alt="" loading="lazy" decoding="async" draggable="false">`
          : `<span class="ys-spine-title">${escapeHtml(item.title)}</span>`}
      </button>`;
    }).join("");
    const rightMeta = [
      yrPages ? `페이지 ${yrPages.toLocaleString()}p` : "",
      yrHighlights ? `밑줄 ${yrHighlights.toLocaleString()}개` : ""
    ].filter(Boolean).join(" · ");
    return `<div class="ys-year-block">
      <h2 class="ys-year-title">${escapeHtml(yr)}</h2>
      <div class="ys-row-wrap"><div class="ys-row">${spines}</div></div>
      <div class="ys-stats">
        <span><strong>${list.length}권</strong></span>
        <span>${escapeHtml(rightMeta)}</span>
      </div>
    </div>`;
  }).join("");

  // Sync real spine aspect ratio on load (when mm dimensions aren't explicit) & fallback cleanly on error
  groupsEl.querySelectorAll(".ys-spine-img").forEach((img) => {
    const sp = img.closest(".ys-spine");
    if (!sp) return;
    const applyRatio = () => {
      if (img.naturalWidth < 12 || img.naturalHeight < 40) {
        onFail();
        return;
      }
      if (sp.dataset.hasMm !== "1") {
        const h = parseFloat(sp.style.getPropertyValue("--sh")) || 188;
        const w = Math.max(18, Math.min(54, Math.round(h * (img.naturalWidth / img.naturalHeight))));
        sp.style.setProperty("--sw", `${w}px`);
      }
    };
    const onFail = () => {
      const item = shelfItems[Number(sp.dataset.i)];
      img.remove();
      sp.classList.add("no-spine");
      if (item && !sp.querySelector(".ys-spine-title")) {
        const span = document.createElement("span");
        span.className = "ys-spine-title";
        span.textContent = item.title;
        sp.appendChild(span);
      }
    };
    img.addEventListener("load", applyRatio, { once: true });
    img.addEventListener("error", onFail, { once: true });
    if (img.complete) {
      if (img.naturalWidth > 0) applyRatio();
      else onFail();
    }
  });
}

function setBookViewMode(mode) {
  bookViewMode = mode === "years" ? "years" : "3d";
  try { localStorage.setItem("taste_book_view_v1", bookViewMode); } catch (e) {}
  const isYears = currentCat === "book" && bookViewMode === "years";
  shelfEl.classList.toggle("year-view", isYears);
  const ys = $("#bookYearShelf");
  if (ys) ys.hidden = !isYears;
  const pop = $("#spinePopover");
  if (pop) pop.hidden = true;
  $$("#bookViewSwitch .vs-btn").forEach((b) => {
    const active = b.dataset.view === bookViewMode;
    b.classList.toggle("active", active);
    b.setAttribute("aria-selected", String(active));
  });
  if (isYears) renderBookYearShelf(shelfItems);
  else if (currentCat === "book") { layoutShelf(); startPhysics(); }
}

(function initBookYearShelf() {
  const sw = $("#bookViewSwitch");
  if (sw) {
    sw.addEventListener("click", (e) => {
      const btn = e.target.closest(".vs-btn[data-view]");
      if (!btn) return;
      setBookViewMode(btn.dataset.view);
    });
  }
  const ys = $("#bookYearShelf");
  const pop = $("#spinePopover");
  if (!ys || !pop) return;
  let activeSpine = null;
  function positionPopover(spEl) {
    const r = spEl.getBoundingClientRect();
    const pw = 214, ph = 340;
    let left = r.right + 14;
    if (left + pw > window.innerWidth - 16) left = r.left - pw - 14;
    if (left < 12) left = Math.max(12, (window.innerWidth - pw) / 2);
    let top = r.top - 24;
    if (top + ph > window.innerHeight - 16) top = window.innerHeight - ph - 16;
    if (top < 54) top = 54;
    pop.style.left = `${Math.round(left)}px`;
    pop.style.top = `${Math.round(top)}px`;
  }
  function showPopover(spEl) {
    const item = shelfItems[Number(spEl.dataset.i)];
    if (!item) return;
    activeSpine = spEl;
    const md = item.metadata || {};
    const img = $("#spImg");
    img.src = item.imageUrl || "";
    img.hidden = !item.imageUrl;
    $("#spTitle").textContent = item.title;
    $("#spCreator").textContent = item.creator || "";
    const parts = [
      item.year ? String(item.year) : "",
      md.pages ? `${md.pages}p` : "",
      item.status ? (STATUS_LABEL[item.status] || item.status) : ""
    ].filter(Boolean);
    $("#spSub").textContent = parts.join(" · ");
    pop.hidden = false;
    positionPopover(spEl);
  }
  ys.addEventListener("pointerover", (e) => {
    const sp = e.target.closest(".ys-spine");
    if (sp && sp !== activeSpine) showPopover(sp);
  });
  ys.addEventListener("pointerout", (e) => {
    const sp = e.target.closest(".ys-spine");
    if (sp && (!e.relatedTarget || !sp.contains(e.relatedTarget))) {
      activeSpine = null;
      pop.hidden = true;
    }
  });
  ys.addEventListener("scroll", () => { pop.hidden = true; activeSpine = null; }, { passive: true });
  ys.addEventListener("click", (e) => {
    const sp = e.target.closest(".ys-spine");
    if (!sp) return;
    pop.hidden = true;
    activeSpine = null;
    const item = shelfItems[Number(sp.dataset.i)];
    if (item) openDetail(item);
  });
})();

function buildShelf(cat, amp = 1) {
  const buildToken = ++shelfBuildToken;
  destroyShelfFashionViewers();
  shelfItems = allItems.filter((i) => i.category === cat);
  pos = 0; velocity = 0; animTarget = null; lean = leanVel = press = pressVel = pressTarget = 0; lastTickIndex = 0;
  shelfEl.dataset.cat = cat;
  trackEl.dataset.cat = cat;
  entry = REDUCED ? null : { cat, start: performance.now(), amp };
  shelfEl.classList.toggle("entering", !!entry);
  trackEl.classList.toggle("entering", !!entry);
  $("#shelfTitle").textContent = CATEGORIES[cat].label;
  $("#shelfCount").textContent = shelfItems.length ? `${shelfItems.length}개` : "";
  const bookSwitch = $("#bookViewSwitch");
  if (bookSwitch) bookSwitch.hidden = cat !== "book";
  $("#emptyState").hidden = shelfItems.length > 0;
  $("#emptyTitle").textContent = CATEGORIES[cat].label;
  if (cat === "film" && window.FilmEnhance) shelfItems = window.FilmEnhance.applyView(shelfItems);
  lastCaption = -1;
  trackEl.innerHTML = shelfItems.map((item, i) => {
    const formCls = cat === "fashion" ? resolveFashionForm(item) : (item.form || "");
    let styleVars = "--hvar:1";
    if (cat === "book") {
      const md = item.metadata || {};
      const hMm = Number(md.height_mm) || 0;
      const tMm = Number(md.thickness_mm) || 0;
      const hvar = hMm ? Math.max(0.86, Math.min(1.12, hMm / 212)) : (0.94 + ((i * 37) % 7) / 100);
      const tvar = tMm ? Math.max(0.65, Math.min(1.65, tMm / 24)) : (0.86 + ((i * 53) % 33) / 100);
      styleVars = `--hvar:${hvar.toFixed(2)};--tvar:${tvar.toFixed(2)}`;
    }
    return `
    <div class="item ${cat}${formCls ? " " + formCls : ""}" data-i="${i}" style="${styleVars}">
      ${shelfItemHTML(item, i, cat)}
    </div>`;
  }).join("");
  if (cat === "fashion" && window.Fashion3D) {
    // Create the WebGL garment viewers one per tick so shader setup never blocks the
    // room→shelf transition on mobile GPUs (fallback cutouts show until each canvas is ready).
    shelfFashionViewers = shelfItems.map(() => null);
    rackSpin = shelfItems.map(() => ({ rotY: 0, velY: 0, targetRotY: null, dragging: false }));
    const flipBtn = $("#rackFlipBtn");
    if (flipBtn) flipBtn.textContent = "뒷면 보기";
    let nextViewer = 0;
    const makeNextViewer = () => {
      if (buildToken !== shelfBuildToken || shelfEl.hidden) return;
      while (nextViewer < shelfItems.length) {
        const idx = nextViewer++;
        const row = trackEl.children[idx];
        const cv = row && row.querySelector(".garment-3d-canvas");
        const item = shelfItems[idx];
        if (!cv || !item) continue;
        shelfFashionViewers[idx] = window.Fashion3D.createViewer(cv, { ...item, form: resolveFashionForm(item) });
        if (nextViewer < shelfItems.length) setTimeout(makeNextViewer, 60);
        return;
      }
    };
    // start after the room→shelf breath has fully landed (fallback cutouts cover the gap)
    setTimeout(makeNextViewer, 360);
  }
  const isYears = cat === "book" && bookViewMode === "years";
  shelfEl.classList.toggle("year-view", isYears);
  const ys = $("#bookYearShelf");
  if (ys) ys.hidden = !isYears;
  if (isYears) renderBookYearShelf(shelfItems);
  $("#shelfHint").textContent = cat === "furniture" ? "밀어서 넘기고, 가운데를 눌러 돌려보기"
    : cat === "fashion" ? "밀어서 행거 넘기고, 아래 바로 360° 돌리거나 눌러 꺼내기"
    : cat === "music" ? "밀어서 크레이트 넘기고, 가운데를 눌러 턴테이블에 올리기"
    : "밀어서 넘기고, 가운데를 눌러 꺼내기";
  document.body.classList.add("hint-on");
  setTimeout(() => document.body.classList.remove("hint-on"), 2400);
  layoutShelf();
  if (entry || cat === "music" || cat === "furniture" || cat === "fashion") startPhysics();
  if (window.FilmEnhance) window.FilmEnhance.onShelfBuilt(cat);
}

function shelfSpacing() {
  const stageH = $("#stage").clientHeight || 390;
  const stageW = $("#stage").clientWidth || 844;
  // Scale spacing directly with item width (proportional to stageH),
  // clamped only by stageW so PC monitors and phones share identical Cover Flow proportions.
  if (currentCat === "music")     return Math.min(stageH * 0.385, stageW * 0.27);
  if (currentCat === "furniture") return Math.min(stageH * 0.405, stageW * 0.29);
  if (currentCat === "fashion") {
    const unit = Math.min(stageH, stageW * 0.72, 760);
    return unit * 0.54;
  }
  // book & film (2:3 aspect, height = 0.56 * stageH -> width = 0.373 * stageH)
  return Math.min(stageH * 0.265, stageW * 0.20);
}
function syncStageSize() {
  const st = $("#stage");
  document.documentElement.style.setProperty("--stage-h", st.clientHeight + "px");
  document.documentElement.style.setProperty("--stage-w", st.clientWidth + "px");
  // fashion unit: garments scale with the smaller stage dimension and
  // cap out on desktop so the rail composition stays centered
  const unit = Math.min(st.clientHeight, st.clientWidth * 0.72, 760);
  document.documentElement.style.setProperty("--fashion-unit", unit + "px");
}

/* ---------------- responsive room layout: in-scene pills vs. bottom dock ----------------
   #roomSvg uses viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" inside #roomStage
   (base transform scale(1.032)). On screens wider than 16:9 the slice crops the top and bottom
   of the scene, which used to cut the five in-scene pills off the bottom edge. Measure the
   rendered pill boxes the same way the browser maps the SVG and, when any pill would clip or
   get too small to read, fall back to a bottom dock whose buttons stay centred under each bay. */
let roomSafeProbe = null;
function readSafeInsets() {
  if (!roomSafeProbe) {
    roomSafeProbe = document.createElement("div");
    roomSafeProbe.setAttribute("aria-hidden", "true");
    roomSafeProbe.style.cssText = "position:absolute;top:0;left:0;width:0;height:0;visibility:hidden;" +
      "pointer-events:none;padding:var(--pad-t) var(--pad-r) var(--pad-b) var(--pad-l)";
    document.body.appendChild(roomSafeProbe);
  }
  const cs = getComputedStyle(roomSafeProbe);
  return { t: parseFloat(cs.paddingTop) || 0, r: parseFloat(cs.paddingRight) || 0,
           b: parseFloat(cs.paddingBottom) || 0, l: parseFloat(cs.paddingLeft) || 0 };
}
const ROOM_VIEW = { w: 1600, h: 900, k: 1.06 };
function roomMapper(W, H) {
  const s = Math.max(W / ROOM_VIEW.w, H / ROOM_VIEW.h); // preserveAspectRatio="xMidYMid slice"
  const offX = (W - ROOM_VIEW.w * s) / 2, offY = (H - ROOM_VIEW.h * s) / 2;
  return {
    s,
    x: (x) => W / 2 + (offX + x * s - W / 2) * ROOM_VIEW.k,
    y: (y) => H / 2 + (offY + y * s - H / 2) * ROOM_VIEW.k
  };
}
function roomPillsFit(map, W, H, pad) {
  const m = 8, objs = $$("#roomSvg .obj");
  for (const g of objs) {
    const pill = g.querySelector(".bay-pill");
    if (!pill) continue;
    const x = parseFloat(pill.getAttribute("x")), y = parseFloat(pill.getAttribute("y"));
    const w = parseFloat(pill.getAttribute("width")), h = parseFloat(pill.getAttribute("height"));
    const l = map.x(x), r = map.x(x + w), t = map.y(y), b = map.y(y + h);
    if (b - t < 26) return false; // too small to read on a phone
    if (l < pad.l + m || r > W - pad.r - m || t < pad.t + m || b > H - pad.b - m) return false;
  }
  return true;
}
function syncRoomLayout() {
  const st = $("#stage"), svg = $("#roomSvg"), dock = $("#roomDock");
  if (!st || !svg || !roomEl || !dock) return;
  const W = st.clientWidth, H = st.clientHeight;
  if (!W || !H) return;
  const pad = readSafeInsets();
  const map = roomMapper(W, H);
  const portrait = H > W;
  const dockOn = !portrait && !roomPillsFit(map, W, H, pad);
  roomEl.classList.toggle("dock-on", dockOn);
  if (!dockOn) return;
  const gap = 6;
  let prevRight = -Infinity;
  dock.querySelectorAll(".dock-pill").forEach((btn) => {
    const g = svg.querySelector(`.obj[data-cat="${btn.dataset.cat}"]`);
    const pool = g && g.querySelector(".bay-pool");
    const bayX = pool ? parseFloat(pool.getAttribute("cx")) : ROOM_VIEW.w / 2;
    const w = btn.offsetWidth || 78;
    let left = map.x(bayX);
    const min = pad.l + 10 + w / 2, max = W - pad.r - 10 - w / 2;
    left = Math.max(min, Math.min(max, left));
    if (left - w / 2 < prevRight + gap) left = prevRight + gap + w / 2; // no overlap after clamping
    if (left + w / 2 > W - pad.r - 6) left = W - pad.r - 6 - w / 2;
    prevRight = left + w / 2;
    btn.style.left = left.toFixed(1) + "px";
  });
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
  const nowMs = performance.now();
  for (let i = 0; i < els.length; i++) {
    const off = i - pos;
    const abs = Math.abs(off);
    const spread = abs <= 1 ? abs : 1 + (abs - 1) * 0.58;
    // neighbors are physically pushed aside as an item takes the center,
    // like pulling one record out of a crate opens a gap around it
    const push = Math.sign(off) * spacing * 0.07 * Math.exp(-Math.pow(abs - 1, 2) / 0.4);
    let x = Math.sign(off) * spread * spacing * 1.28 * compression + push;
    if (currentCat === "fashion") {
      // garments keep their own widths: rail spacing follows each piece,
      // centers accumulate by half-widths + a breathing gap
      const unit = Math.min(stageH, $("#stage").clientWidth * 0.72, 760);
      const widths = shelfItems.map((it) => unit * (FASHION_WIDTH_MAP[resolveFashionForm(it)] || 0.52));
      const centers = [0];
      for (let j = 1; j < widths.length; j++)
        centers[j] = centers[j - 1] + (widths[j - 1] + widths[j]) / 2 + unit * 0.05;
      const lo = Math.max(0, Math.min(centers.length - 1, Math.floor(pos)));
      const hi = Math.min(centers.length - 1, lo + 1);
      const atPos = centers[lo] + (centers[hi] - centers[lo]) * (pos - lo);
      x = (centers[i] - atPos) * compression + push * 0.4;
    }
    // furniture/fashion stand more frontal; books turn like YES24 3D volumes
    // showing a crisp 3/4 spine at center and full spine / page block on swipe
    const centerF = Math.exp(-abs * abs * 1.6); // 1 at center -> 0 away
    const rotY = currentCat === "furniture" ? -30 * Math.tanh(off * 1.2)
      : currentCat === "fashion" ? -34 * Math.tanh(off * 1.25)
      : currentCat === "book" ? -68 * Math.tanh(off * 1.22) + 14 * centerF
      : -72 * Math.tanh(off * 1.35);
    const scale = (0.78 + 0.22 * Math.exp(-abs * 0.55)) * (1 - 0.015 * press * centerF);
    const lift = currentCat === "fashion" ? 0 : centerF * stageH * 0.02 * (1 - 0.55 * press); // hangers stay on rail
    const shade = 0.68 * (1 - Math.exp(-abs * 0.85));
    // light sweeps across the face as it turns through center
    const sheen = Math.max(0, 1 - abs) * 0.14;
    const sheenX = Math.max(-1, Math.min(1, off)) * 130;
    /* category entry choreography, layered on the resting layout.
       q = 1 at arrival start, easing to 0 with a long tail; every
       offset vanishes at q=0 so browsing physics is untouched. */
    let ex = 0, ey = 0, ez = 0, erx = 0, erz = 0, esc = 1, eop = 1, ery = 0;
    if (entry) {
      const cfg = ENTRY[entry.cat];
      const delay = entry.cat === "music" ? i * cfg.stagger : abs * cfg.stagger;
      const p = Math.max(0, Math.min(1, (nowMs - entry.start - delay) / cfg.dur));
      const ease = 1 - Math.pow(1 - p, 3), q = 1 - ease, a = entry.amp;
      if (entry.cat === "book") {
        // books glide smoothly out from the bookcase and turn into YES24 3/4 view
        ey = q * stageH * 0.042 * a;
        ez = -q * 72 * a;
        ery = (off === 0 ? 22 : Math.sign(off) * 14) * q * a;
        erz = (off === 0 ? -1.4 : Math.sign(off) * 2.2) * q * a;
        ex = -Math.sign(off) * q * 16 * a;
        esc = 1 - q * 0.04 * a; eop = 1 - q * 0.85;
      } else if (entry.cat === "music") {
        // thumbing the crate: sleeves flip forward in sequence,
        // the center LP lifts out and settles back
        erx = -q * 42 * a;
        ey = q * 14 * a - Math.sin(ease * Math.PI) * stageH * 0.05 * a * (i === Math.round(pos) ? 1 : 0.22);
        esc = 1 - q * 0.03 * a; eop = 1 - q * 0.8;
      } else if (entry.cat === "film") {
        // posters unfurl downward and sway from the top edge, decaying
        ey = -q * stageH * 0.032 * a + (1 - scale) * stageH * 0.56; // top-origin compensation
        erz = Math.sin(ease * Math.PI * 1.5) * 1.6 * (1 - ease) * a * (off >= 0 ? 1 : -1);
        esc = 1 - q * 0.03 * a; eop = ease;
      } else if (entry.cat === "fashion") {
        erz = Math.sin(ease * Math.PI * 2) * 2.2 * (1 - ease) * a; // hanger pendulum
        ey = -q * 10 * a; eop = 1 - q * 0.8;
      } else { // furniture: pieces rise and rotate in like showroom turntables
        ey = q * stageH * 0.035 * a; esc = 1 - q * 0.05 * a; eop = ease;
        ery = -q * 52 * a;
      }
    }
    const ty = currentCat === "fashion" ? "0%" : "-100%"; // garments hang from the rail
    // Fashion uses true WebGL 3D rotation inside each canvas, so keep CSS plane flat in Y
    const cssRotY = currentCat === "fashion" ? 0 : rotY + (currentCat === "book" ? ery : 0);
    const cssRotX = erx + (currentCat === "book" ? -2.8 * (0.4 + 0.6 * centerF) : 0);
    const cssRotZ = currentCat === "fashion" ? 0 : lean + erz;
    els[i].style.transform =
      `translate(-50%,${ty}) translateX(${(x + ex).toFixed(2)}px) translateY(${(-lift + ey).toFixed(2)}px) translateZ(${(-abs * 46 + centerF * 30 + ez).toFixed(1)}px) rotateY(${cssRotY.toFixed(2)}deg) rotateX(${cssRotX.toFixed(2)}deg) rotateZ(${cssRotZ.toFixed(3)}deg) scale(${(scale * esc).toFixed(4)})`;
    els[i].style.setProperty("--shade", shade.toFixed(3));
    // per-object life: LP slides out + spins at center, book opens a
    // whisper showing its page block, furniture turntable-sways,
    // garments pendulum + turn in true 3D (supporting full 360° back view on the rack!)
    els[i].style.setProperty("--disc-out", centerF.toFixed(3));
    els[i].style.setProperty("--disc-rot", discAngle.toFixed(1) + "deg");
    els[i].style.setProperty("--open", centerF.toFixed(3));
    const sway = REDUCED ? 0 : Math.sin(nowMs / 1150 + i * 1.7) * 17 * centerF;
    els[i].style.setProperty("--model-rot", (sway + ery + off * -14).toFixed(2) + "deg");
    const pend = REDUCED ? 0 : Math.sin(nowMs / 1080 + i * 2.1) * 1.9 * centerF + lean * 0.65;
    if (currentCat === "fashion" && shelfFashionViewers[i]) {
      const sp = rackSpin[i];
      const fSwayY = REDUCED || (sp && sp.dragging) ? 0 : Math.sin(nowMs / 1600 + i * 1.9) * 10 * centerF;
      const spinY = sp ? sp.rotY : 0;
      const cloth = REDUCED ? null : {
        time: nowMs / 1000 + i * 1.7,
        bendX: Math.max(-1.4, Math.min(1.4, -lean * 0.14 + Math.sin(nowMs / 1080 - 0.65 + i * 2.1) * 0.16 * centerF)),
        twistY: sp ? Math.max(-1.5, Math.min(1.5, -sp.velY / 180)) : 0,
      };
      shelfFashionViewers[i].render(rotY + fSwayY + spinY, 2.2, pend + erz, shade, cloth);
    }
    els[i].style.setProperty("--lift", centerF.toFixed(3));
    els[i].style.setProperty("--sheen", sheen.toFixed(3));
    els[i].style.setProperty("--sheen-x", sheenX.toFixed(1) + "%");
    els[i].style.zIndex = String(100 - Math.round(abs * 10));
    const op = (abs > 4.6 ? 0 : 1 - 0.14 * speedFade * (1 - centerF)) * eop;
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

  if (entry) {
    const cfg = ENTRY[entry.cat];
    const total = Math.max(cfg.dur + cfg.stagger * Math.max(shelfItems.length, 4),
      shelfItems.length ? 0 : 1700); // empty-state sway/spotlight runs longer
    if (now - entry.start < total) active = true;
    else { // choreography done: drop entry classes in the same frame
      entry = null;            // the offsets reach zero, so no jump
      shelfEl.classList.remove("entering");
      trackEl.classList.remove("entering");
    }
  }

  if (currentCat === "fashion" && rackSpin.length) {
    for (let i = 0; i < rackSpin.length; i++) {
      const sp = rackSpin[i];
      if (!sp || sp.dragging) continue;
      if (sp.targetRotY !== null) {
        const diff = sp.targetRotY - sp.rotY;
        sp.rotY += diff * (1 - Math.exp(-dt * 6.5));
        if (Math.abs(diff) < 0.25) { sp.rotY = sp.targetRotY; sp.targetRotY = null; }
        else active = true;
      } else if (Math.abs(sp.velY) > 0.35) {
        sp.rotY += sp.velY * dt;
        sp.velY *= Math.exp(-dt * 2.6);
        active = true;
      } else {
        sp.velY = 0;
      }
    }
    const ci = Math.max(0, Math.min(rackSpin.length - 1, Math.round(pos)));
    const spC = rackSpin[ci];
    const flipBtn = $("#rackFlipBtn");
    if (spC && flipBtn) {
      const norm = (((spC.rotY % 360) + 360) % 360);
      const want = norm > 90 && norm < 270 ? "앞면 보기" : "뒷면 보기";
      if (flipBtn.textContent !== want) flipBtn.textContent = want;
    }
  }

  // ambient life keeps the tick alive on object shelves: the center LP
  // turns slowly (well under 33rpm, luxury pace), furniture sways on
  // its turntable, garments pendulum. Detail covers the shelf -> stop.
  if (!REDUCED && !shelfEl.hidden && detailEl.hidden &&
      (currentCat === "music" || currentCat === "furniture" || currentCat === "fashion")) {
    active = true;
    if (currentCat === "music") {
      const cf = Math.exp(-Math.pow(pos - Math.round(pos), 2) * 1.6);
      discAngle = (discAngle + dt * 30 * cf) % 360;
    }
  }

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
  let startA = 0, startB = 0, startPos = 0, moved = 0, engaged = false, spinMode = false, spinIdx = -1, lastB = 0;
  let downItem = null, samples = [], spinSamples = [];
  // In CSS-rotated landscape the stage's local +x runs down the screen,
  // so the finger axis is clientY there and clientX otherwise.
  const axis = (e) => document.body.classList.contains("rotated") ? e.clientY : e.clientX;
  const cross = (e) => document.body.classList.contains("rotated") ? -e.clientX : e.clientY;
  stage.addEventListener("pointerdown", (e) => {
    if (!shelfItems.length) return;
    downItem = e.target.closest(".item");
    dragging = true; engaged = false; spinMode = false; spinIdx = -1; moved = 0;
    startA = axis(e); startB = lastB = cross(e); startPos = pos;
    samples = [{ t: performance.now(), a: startA }];
    spinSamples = [{ t: performance.now(), a: startB }];
    animTarget = null; settleHaptic = false;
    hapticsArmed = true; lastTickIndex = Math.round(pos);
    pressTarget = 1; // finger holds the record: slight press-in
    stage.setPointerCapture(e.pointerId);
    wakeChrome(); startPhysics();
  });
  stage.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    const now = performance.now();
    const events = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    for (const ev of events) samples.push({ t: now, a: axis(ev) });
    if (samples.length > 24) samples.splice(0, samples.length - 24);
    const dx = axis(e) - startA, dy = cross(e) - startB;
    moved = Math.max(moved, Math.hypot(dx, dy));
    if (!engaged && moved < SLOP) return;
    if (!engaged) {
      engaged = true;
      // On fashion rack: dragging vertically on the center garment spins it 360° in place
      const ci = Math.round(pos);
      if (currentCat === "fashion" && rackSpin[ci] && Math.abs(dy) > Math.abs(dx) * 1.15) {
        spinMode = true; spinIdx = ci;
        rackSpin[ci].dragging = true; rackSpin[ci].velY = 0; rackSpin[ci].targetRotY = null;
        lastB = cross(e);
        spinSamples = [{ t: now, a: lastB }];
        pressTarget = 0;
        return;
      }
      startA += Math.sign(dx || 1) * SLOP;
    }
    if (spinMode && rackSpin[spinIdx]) {
      const b = cross(e);
      rackSpin[spinIdx].rotY += (b - lastB) * 0.65;
      lastB = b;
      spinSamples.push({ t: now, a: b });
      if (spinSamples.length > 20) spinSamples.shift();
      layoutShelf();
      return;
    }
    const spacing = shelfSpacing();
    // 1:1 finger tracking inside the range, iOS curve past the edges
    const raw = startPos - (axis(e) - startA) / spacing;
    const maxPos = shelfItems.length - 1;
    pos = raw < 0 ? rubberBand(raw) : raw > maxPos ? maxPos + rubberBand(raw - maxPos) : raw;
    velocity = -trackVelocity(samples, now) / spacing;
    layoutShelf(); checkCenterTick();
  });
  const end = (e) => {
    if (!dragging) return;
    dragging = false; pressTarget = 0;
    if (spinMode && rackSpin[spinIdx]) {
      const sp = rackSpin[spinIdx];
      sp.dragging = false;
      sp.velY = Math.max(-280, Math.min(280, trackVelocity(spinSamples, performance.now()) * 0.55));
      spinMode = false; spinIdx = -1;
      startPhysics();
      return;
    }
    if (!engaged) {
      const itemEl = downItem || e.target.closest(".item");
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

  // Fashion rack 360° drag bar & 180° front/back flip button
  const turnBar = $("#rackTurnBar");
  const flipBtn = $("#rackFlipBtn");
  if (turnBar) {
    let tDown = false, tLast = 0, tIdx = 0, tSamples = [];
    turnBar.addEventListener("pointerdown", (e) => {
      if (currentCat !== "fashion" || !rackSpin.length) return;
      e.stopPropagation();
      tIdx = Math.max(0, Math.min(rackSpin.length - 1, Math.round(pos)));
      const sp = rackSpin[tIdx];
      if (!sp) return;
      tDown = true; tLast = axis(e);
      tSamples = [{ t: performance.now(), a: tLast }];
      sp.dragging = true; sp.velY = 0; sp.targetRotY = null;
      turnBar.classList.add("active");
      turnBar.setPointerCapture(e.pointerId);
      wakeChrome(); startPhysics();
    });
    turnBar.addEventListener("pointermove", (e) => {
      if (!tDown || !rackSpin[tIdx]) return;
      const a = axis(e);
      rackSpin[tIdx].rotY += (a - tLast) * 0.85;
      tLast = a;
      tSamples.push({ t: performance.now(), a });
      if (tSamples.length > 20) tSamples.shift();
      layoutShelf();
    });
    const tEnd = () => {
      if (!tDown) return;
      tDown = false;
      turnBar.classList.remove("active");
      if (rackSpin[tIdx]) {
        rackSpin[tIdx].dragging = false;
        rackSpin[tIdx].velY = Math.max(-320, Math.min(320, trackVelocity(tSamples, performance.now()) * 0.65));
      }
      startPhysics();
    };
    turnBar.addEventListener("pointerup", tEnd);
    turnBar.addEventListener("pointercancel", tEnd);
  }
  if (flipBtn) {
    flipBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (currentCat !== "fashion" || !rackSpin.length) return;
      const ci = Math.max(0, Math.min(rackSpin.length - 1, Math.round(pos)));
      const sp = rackSpin[ci];
      if (!sp) return;
      const base = Math.round(sp.rotY / 180) * 180;
      sp.velY = 0;
      sp.targetRotY = base + 180;
      hapticTick(5);
      wakeChrome(); startPhysics();
    });
  }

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
  const md = (item.metadata && typeof item.metadata === "object") ? item.metadata : {};
  $("#dCat").textContent = cat.label;
  $("#dTitle").textContent = item.title;
  $("#dCreator").textContent = item.creator || "";
  const meta = [];
  if (item.year) meta.push(["연도", item.year]);
  if (md.runtime_min) meta.push(["러닝타임", `${md.runtime_min}분`]);
  const country = md.country || (Array.isArray(md.nations) ? md.nations.join(" · ") : "");
  if (country) meta.push(["국가", country]);
  const genres = Array.isArray(md.genres) ? md.genres.join(" · ") : (md.genre || "");
  if (genres) meta.push(["장르", genres]);
  if (md.avg_rating || md.rating) meta.push(["평점", `★ ${md.avg_rating || md.rating}`]);
  else if (md.expected_rating) meta.push(["예상", `★ ${md.expected_rating}`]);
  if (item.status) meta.push(["상태", STATUS_LABEL[item.status] || item.status]);
  $("#dMeta").innerHTML = meta.map(([k, v]) => `<div><dt>${k}</dt><dd>${escapeHtml(String(v))}</dd></div>`).join("");

  const synopsis = md.synopsis || md.description || md.overview || "";
  const synEl = $("#dSynopsis");
  if (synEl) {
    synEl.textContent = synopsis;
    synEl.hidden = !synopsis;
  }
  const castArr = Array.isArray(md.cast) ? md.cast : (typeof md.cast === "string" && md.cast ? [md.cast] : []);
  const castEl = $("#dCast");
  if (castEl) {
    castEl.textContent = castArr.length ? `출연 · ${castArr.slice(0, 6).join(", ")}` : "";
    castEl.hidden = !castArr.length;
  }

  const whyText = (md.my_comment || item.why || "").trim();
  const isGenericWatcha = synopsis && /^왓챠피디아\s*(보고싶어요|컬렉션)/.test(whyText);
  $("#dWhy").textContent = isGenericWatcha ? "" : whyText;
  $("#dWhy").hidden = !$("#dWhy").textContent;
  $("#dTags").innerHTML = (item.tags || []).map((t) => `<span>${escapeHtml(t)}</span>`).join("");
  const srcEl = $("#dSource");
  if (item.source && item.sourceUrl) {
    srcEl.innerHTML = `출처 · <a href="${escapeHtml(item.sourceUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.source)} ↗</a>`;
  } else {
    srcEl.textContent = item.source ? `출처 · ${item.source}` : "";
  }
  const img = $("#detailImg");
  img.decoding = "async"; img.src = item.imageUrl || "";
  img.alt = item.title;
  $("#detailBg").style.backgroundImage = item.imageUrl ? `url("${item.imageUrl}")` : "none";
  // object detail: furniture = drag-rotatable 3D model, fashion = 360° 3D garment
  // on its line (front + back), music = turntable. Books show clean flat cover in detail
  // (YES24 3D volume effect lives on the bookshelf).
  const modelEl = $("#detailModel"), thumb = $("#detailThumb"), toggle = $("#detailToggle"), flip = $("#detailFlip");
  const isObject = item.category === "furniture" || item.category === "fashion";
  if (detailState && detailState.fashionViewer) { detailState.fashionViewer.destroy(); detailState.fashionViewer = null; }
  modelEl.innerHTML = item.category === "furniture" ? furnitureModelHTML(item.form || "chair")
    : item.category === "fashion" ? garmentHTML(item) : "";
  const fashionViewer = item.category === "fashion" && window.Fashion3D
    ? window.Fashion3D.createViewer(modelEl.querySelector(".garment-3d-canvas"), { ...item, form: resolveFashionForm(item) })
    : null;
  modelEl.hidden = !isObject;
  img.hidden = isObject || item.category === "music";
  thumb.decoding = "async"; thumb.loading = "lazy"; thumb.src = item.imageUrl || ""; thumb.alt = item.title;
  thumb.hidden = !(isObject || item.category === "music") || !item.imageUrl;
  toggle.hidden = !isObject;
  toggle.textContent = "사진 보기";
  flip.hidden = item.category !== "fashion";
  flip.textContent = "뒷면 보기";
  const delBtn = $("#detailDelete");
  if (delBtn) delBtn.hidden = typeof item.id !== "number";
  detailEl.classList.remove("show-photo", "playing");
  const label = $("#turntable .tt-label");
  label.style.backgroundImage = item.imageUrl ? `url("${item.imageUrl}")` : "none";
  const ci = Math.max(0, Math.min(rackSpin.length - 1, Math.round(pos)));
  const initRotY = item.category === "fashion" ? (rackSpin[ci] ? rackSpin[ci].rotY : -12) : -16;
  detailState = { item, rotY: initRotY, rotX: 3, velY: 0,
    targetRotY: null, fashionViewer, playing: item.category === "music" && !REDUCED,
    speed: 0, raf: null, last: performance.now(), showPhoto: false, swayPhase: Math.random() * 6 };
  if (detailState.playing) detailEl.classList.add("playing");
  startDetailTick();
  detailEl.dataset.cat = item.category;
  detailEl.dataset.form = item.category === "fashion" ? resolveFashionForm(item) : (item.form || ""); // hinge / disc / push-in choreography in CSS
  const token = ++navToken;
  shelfEl.classList.add("receded"); // shelf softly recedes in depth as the item comes forward
  detailEl.hidden = false; // shelf stays beneath while detail dims over it
  requestAnimationFrame(() => requestAnimationFrame(() => detailEl.classList.add("open")));
  setTimeout(() => { if (token === navToken) shelfEl.hidden = true; }, REDUCED ? 60 : 820);
  setTimeout(() => { if (token === navToken) hapticTick(5); }, REDUCED ? 0 : 520); // object in hand
  wakeChrome();
  if (window.FilmEnhance) window.FilmEnhance.onDetailOpen(item);
}

/* Detail object tick: furniture/fashion 3D inertia rotation, LP spin-up/down,
   garment pendulum. Transform/opacity only. */
function detailTick(now) {
  const st = detailState;
  if (!st || detailEl.hidden) { if (st) st.raf = null; return; }
  const dt = Math.min((now - st.last) / 1000 || 0.016, 0.05);
  st.last = now;
  const cover = $("#detailCover");
  const is3D = st.item.category === "furniture" || st.item.category === "fashion";
  if (is3D && !st.dragging) {
    if (st.targetRotY !== null) {
      const diff = st.targetRotY - st.rotY;
      st.rotY += diff * (1 - Math.exp(-dt * 6.5));
      if (Math.abs(diff) < 0.25) { st.rotY = st.targetRotY; st.targetRotY = null; }
    } else {
      st.rotY += st.velY * dt;
      st.velY *= Math.exp(-dt * 2.4); // heavy piece: long, quiet glide
      if (Math.abs(st.velY) < 0.6 && !REDUCED) {
        // settle into a slow ambient sway around whichever face (front or back) is nearer
        const base = Math.round(st.rotY / 180) * 180;
        const amp = st.item.category === "fashion" ? 11 : 14;
        st.rotY += (base + Math.sin(now / 2600) * amp - st.rotY) * dt * 0.35;
      }
    }
  }
  if (st.item.category === "music") {
    const target = st.playing && !REDUCED ? 36 : 0; // deg/s, well under 33rpm
    st.speed += (target - st.speed) * (1 - Math.exp(-dt * 0.9)); // platter inertia
    discAngle = (discAngle + st.speed * dt) % 360;
    cover.style.setProperty("--disc-rot", discAngle.toFixed(1) + "deg");
  }
  if (st.item.category === "fashion") {
    const pend = REDUCED ? 0 : Math.sin(now / 1150 + st.swayPhase) * 1.4;
    if (st.fashionViewer && !st.showPhoto) {
      const cloth = REDUCED ? null : {
        time: now / 1000 + st.swayPhase,
        bendX: Math.sin(now / 1150 - 0.65 + st.swayPhase) * 0.14,
        twistY: Math.max(-1.5, Math.min(1.5, -st.velY / 180)),
      };
      st.fashionViewer.render(st.rotY, st.rotX, pend, 0, cloth);
    }
    // Keep front/back flip button label synced with current facing side
    const norm = (((st.rotY % 360) + 360) % 360);
    const showingBack = norm > 90 && norm < 270;
    const flipBtn = $("#detailFlip");
    const wantLabel = showingBack ? "앞면 보기" : "뒷면 보기";
    if (flipBtn.textContent !== wantLabel) flipBtn.textContent = wantLabel;
  }
  cover.style.setProperty("--model-rot", st.rotY.toFixed(2) + "deg");
  cover.style.setProperty("--model-rot-x", st.rotX.toFixed(2) + "deg");
  st.raf = requestAnimationFrame(detailTick);
}
function startDetailTick() {
  if (detailState && detailState.raf === null) {
    detailState.last = performance.now();
    detailState.raf = requestAnimationFrame(detailTick);
  }
}
(function initDetailObject() {
  const cover = $("#detailCover");
  let downAt = 0, lastX = 0, lastY = 0, moved = 0, samples = [];
  const axisX = (e) => document.body.classList.contains("rotated") ? e.clientY : e.clientX;
  const axisY = (e) => document.body.classList.contains("rotated") ? -e.clientX : e.clientY;
  cover.addEventListener("pointerdown", (e) => {
    if (!detailState || e.target.closest(".detail-actions")) return;
    downAt = performance.now(); moved = 0;
    lastX = axisX(e); lastY = axisY(e);
    samples = [{ t: downAt, a: lastX }];
    detailState.dragging = true; detailState.velY = 0; detailState.targetRotY = null;
    cover.setPointerCapture(e.pointerId);
  });
  cover.addEventListener("pointermove", (e) => {
    const st = detailState;
    if (!st || !st.dragging) return;
    const x = axisX(e), y = axisY(e);
    moved = Math.max(moved, Math.abs(x - samples[0].a));
    if ((st.item.category === "furniture" || st.item.category === "fashion") && !st.showPhoto) {
      st.rotY += (x - lastX) * 0.48;
      st.rotX = Math.max(-10, Math.min(14, st.rotX + (y - lastY) * 0.12));
      samples.push({ t: performance.now(), a: x });
      if (samples.length > 20) samples.shift();
    }
    lastX = x; lastY = y;
  });
  const end = () => {
    const st = detailState;
    if (!st || !st.dragging) return;
    st.dragging = false;
    if ((st.item.category === "furniture" || st.item.category === "fashion") && !st.showPhoto && moved >= 6) {
      st.velY = Math.max(-280, Math.min(280, trackVelocity(samples, performance.now()) * 0.45));
    } else if (st.item.category === "music" && moved < 6 && performance.now() - downAt < 450) {
      st.playing = !st.playing; // tap the platter: spin up / wind down, no audio
      detailEl.classList.toggle("playing", st.playing);
      hapticTick(5);
    }
  };
  cover.addEventListener("pointerup", end);
  cover.addEventListener("pointercancel", end);
  $("#detailFlip").addEventListener("click", () => {
    const st = detailState;
    if (!st || st.item.category !== "fashion" || st.showPhoto) return;
    st.velY = 0;
    const base = Math.round(st.rotY / 180) * 180;
    st.targetRotY = base + 180;
    hapticTick(5);
  });
  $("#detailToggle").addEventListener("click", () => {
    const st = detailState;
    if (!st) return;
    st.showPhoto = !st.showPhoto;
    detailEl.classList.toggle("show-photo", st.showPhoto);
    $("#detailToggle").textContent = st.showPhoto ? "3D 보기" : "사진 보기";
    $("#detailFlip").hidden = st.item.category !== "fashion" || st.showPhoto;
    $("#detailImg").hidden = st.showPhoto ? false : true;
    $("#detailModel").hidden = st.showPhoto;
  });
})();

function backToShelf() {
  const token = ++navToken;
  if (window.FilmEnhance) window.FilmEnhance.onDetailClose();
  if (detailState && detailState.raf !== null) cancelAnimationFrame(detailState.raf);
  if (detailState && detailState.fashionViewer) { detailState.fashionViewer.destroy(); detailState.fashionViewer = null; }
  if (detailState) detailState.raf = null;
  shelfEl.hidden = false;
  shelfEl.classList.add("shelf-in");
  requestAnimationFrame(() => shelfEl.classList.remove("receded"));
  detailEl.classList.remove("open"); // cover hinge closes, disc slides home, bars retract
  const wait = REDUCED ? 60 : detailEl.dataset.cat === "film" ? 980 : 860;
  // putting it back on the shelf: same choreography at half amplitude,
  // started while the detail is still fading so there is no pop
  if (!REDUCED && currentCat) {
    setTimeout(() => {
      if (token !== navToken) return;
      entry = { cat: currentCat, start: performance.now(), amp: 0.45 };
      shelfEl.classList.add("entering");
      trackEl.classList.add("entering");
      layoutShelf(); startPhysics();
    }, Math.max(0, wait - 380));
  }
  setTimeout(() => {
    if (token !== navToken) return;
    detailEl.hidden = true;
    layoutShelf(); startPhysics(); // ambient LP/sway/pendulum resumes
  }, wait);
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
  syncRoomLayout();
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
window.addEventListener("resize", () => { checkOrientation(); syncStageSize(); syncRoomLayout(); if (!shelfEl.hidden) layoutShelf(); });
window.addEventListener("orientationchange", () => { checkOrientation(); syncStageSize(); syncRoomLayout(); if (!shelfEl.hidden) layoutShelf(); });

/* ---------------- wiring ---------------- */
document.querySelectorAll(".obj").forEach((el) => {
  el.addEventListener("click", () => openCategory(el.dataset.cat, el));
  el.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openCategory(el.dataset.cat, el); }
  });
});
// bottom dock (wide/short screens): same rooms, HTML buttons — light the matching bay on hover/focus
document.querySelectorAll("#roomDock .dock-pill").forEach((btn) => {
  const cat = btn.dataset.cat;
  const objEl = document.querySelector(`#roomSvg .obj[data-cat="${cat}"]`);
  const hot = (on) => { if (objEl) objEl.classList.toggle("hot", on); };
  btn.addEventListener("pointerenter", () => hot(true));
  btn.addEventListener("pointerleave", () => hot(false));
  btn.addEventListener("focus", () => hot(true));
  btn.addEventListener("blur", () => hot(false));
  btn.addEventListener("click", () => { hot(false); openCategory(cat, objEl); });
});
$("#backToRoom").addEventListener("click", backToRoom);
$("#backToShelf").addEventListener("click", backToShelf);
document.addEventListener("keydown", (e) => {
  const inbox = $("#inboxModal");
  if (inbox && !inbox.hidden) {
    if (e.key === "Escape") closeInboxModal();
    return;
  }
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

/* ---------------- inbox (link-drop & candidate -> confirmed) ---------------- */
const OWNER_KEY_STORAGE = "taste_archive_owner_key";
function getOwnerKey() {
  try { return localStorage.getItem(OWNER_KEY_STORAGE) || ""; } catch (e) { return ""; }
}
function setOwnerKey(k) {
  try { if (k) localStorage.setItem(OWNER_KEY_STORAGE, k); else localStorage.removeItem(OWNER_KEY_STORAGE); } catch (e) {}
}
async function callCurate(payload, keyOverride) {
  const key = keyOverride || getOwnerKey();
  if (!CONFIG.supabaseUrl || !key) throw new Error("큐레이션 키가 필요합니다.");
  const base = CONFIG.supabaseUrl.replace(/\/+$/, "");
  const res = await fetch(`${base}/functions/v1/taste-curate`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-api-key": key },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}
let inboxData = { candidates: [], confirmed: [], counts: { candidate: 0, confirmed: 0 } };
let inboxTab = "candidate";
let inboxFilterCat = "";
const inboxSelected = new Set();

function getFilteredInboxItems() {
  const list = inboxTab === "confirmed" ? (inboxData.confirmed || []) : (inboxData.candidates || []);
  return inboxFilterCat ? list.filter((it) => it.category === inboxFilterCat) : list;
}

function syncInboxSelectionUI() {
  const items = getFilteredInboxItems();
  const visibleIds = new Set(items.map((it) => it.id));
  for (const id of Array.from(inboxSelected)) {
    if (!visibleIds.has(id)) inboxSelected.delete(id);
  }
  const selCount = inboxSelected.size;
  const confBtn = $("#inboxConfirmSelected");
  if (confBtn) {
    confBtn.hidden = inboxTab !== "candidate";
    confBtn.disabled = selCount === 0;
    confBtn.textContent = selCount > 0 ? `선택 담기 (${selCount})` : "선택 담기";
  }
  const delBtn = $("#inboxDeleteSelected");
  if (delBtn) {
    delBtn.disabled = selCount === 0;
    delBtn.textContent = selCount > 0 ? `선택 삭제 (${selCount})` : "선택 삭제";
  }
  const allCb = $("#inboxSelectAll");
  if (allCb) {
    allCb.checked = items.length > 0 && selCount === items.length;
    allCb.indeterminate = selCount > 0 && selCount < items.length;
  }
}

function renderInboxList() {
  const listEl = $("#inboxList");
  const countsEl = $("#inboxCounts");
  const counts = inboxData.counts || {};
  const candLen = counts.candidate ?? (inboxData.candidates || []).length;
  const confLen = counts.confirmed ?? (inboxData.confirmed || []).length;
  if (countsEl) countsEl.textContent = `후보 ${candLen}개 · 확정 ${confLen}개`;
  const tabCand = $("#tabCandCount"), tabConf = $("#tabConfCount");
  if (tabCand) tabCand.textContent = String(candLen);
  if (tabConf) tabConf.textContent = String(confLen);

  $$(".inbox-tab").forEach((b) => {
    const active = b.dataset.tab === inboxTab;
    b.classList.toggle("active", active);
    b.setAttribute("aria-selected", String(active));
  });

  const items = getFilteredInboxItems();
  syncInboxSelectionUI();

  if (!items.length) {
    listEl.innerHTML = inboxTab === "confirmed"
      ? `<div class="inbox-empty">표시할 확정 아카이브 항목이 없습니다.</div>`
      : `<div class="inbox-empty">대기 중인 후보가 없습니다.<br>위에서 링크를 던지거나 AI 에이전트(피클 등)가 가져오면 여기에 쌓입니다.</div>`;
    return;
  }
  listEl.innerHTML = items.map((c) => {
    const catLabel = (CATEGORIES[c.category] && CATEGORIES[c.category].label) || c.category;
    const src = [c.source, c.imported_by].filter(Boolean).join(" · ");
    const thumb = c.image_url
      ? `<img class="inbox-thumb" src="${escapeHtml(c.image_url)}" alt="" loading="lazy">`
      : `<div class="inbox-thumb"></div>`;
    const checked = inboxSelected.has(c.id);
    const actions = inboxTab === "confirmed"
      ? `<button class="inbox-delete" type="button" data-act="delete" data-id="${c.id}">삭제</button>`
      : `<button class="inbox-confirm" type="button" data-act="confirm" data-id="${c.id}">확정</button>
         <button class="inbox-archive" type="button" data-act="archive" data-id="${c.id}">보관</button>
         <button class="inbox-delete" type="button" data-act="delete" data-id="${c.id}">삭제</button>`;
    return `<div class="inbox-card${checked ? " selected" : ""}" data-id="${c.id}">
      <input class="inbox-check" type="checkbox" data-id="${c.id}" aria-label="${escapeHtml(c.title)} 선택"${checked ? " checked" : ""}>
      ${thumb}
      <div class="inbox-meta">
        <div class="inbox-meta-top">
          <span class="inbox-cat-pill">${escapeHtml(catLabel)}</span>
          <span>${escapeHtml(c.creator || src || "")}</span>
        </div>
        <div class="inbox-item-title">${escapeHtml(c.title)}</div>
        ${c.why ? `<div class="inbox-item-why">${escapeHtml(c.why)}</div>` : ""}
      </div>
      <div class="inbox-card-actions">${actions}</div>
    </div>`;
  }).join("");
}

function sanitizeOwnerKey(raw) {
  return String(raw || "").replace(/[\s\u200B-\u200D\uFEFF`'"]+/g, "");
}

async function refreshInbox(keyOverride) {
  const data = await callCurate({ action: "list" }, keyOverride);
  inboxData = {
    candidates: data.candidates || [],
    confirmed: data.confirmed || [],
    counts: data.counts || { candidate: (data.candidates || []).length, confirmed: (data.confirmed || []).length },
  };
  try {
    renderInboxList();
  } catch (renderErr) {
    console.error("renderInboxList error:", renderErr);
    const listEl = $("#inboxList");
    if (listEl) listEl.innerHTML = `<div class="inbox-empty">목록 렌더링 오류: ${escapeHtml(String(renderErr.message || renderErr))}</div>`;
  }
  return data;
}
function setInboxUnlocked(unlocked) {
  $("#inboxUnlockForm").hidden = unlocked;
  $("#inboxBody").hidden = !unlocked;
  $("#inboxLockBtn").hidden = !unlocked;
}
async function openInboxModal(initialTab) {
  const modal = $("#inboxModal");
  if (!modal) return;
  if (initialTab === "candidate" || initialTab === "confirmed") inboxTab = initialTab;
  modal.hidden = false;
  $("#inboxLockMsg").textContent = "";
  $("#inboxFormMsg").textContent = "";
  const saved = sanitizeOwnerKey(getOwnerKey());
  if (saved) {
    setInboxUnlocked(true);
    try {
      await refreshInbox(saved);
    } catch (e) {
      if (/401|Unauthorized/i.test(String(e.message))) {
        setOwnerKey("");
        setInboxUnlocked(false);
        $("#inboxLockMsg").textContent = "저장된 키가 유효하지 않습니다. 다시 입력해 주세요.";
        $("#inboxLockMsg").classList.add("err");
      } else {
        $("#inboxFormMsg").textContent = `불러오기 오류: ${e.message}`;
        $("#inboxFormMsg").classList.add("err");
      }
    }
  } else {
    setInboxUnlocked(false);
    setTimeout(() => $("#inboxKeyInput").focus(), 40);
  }
}
function closeInboxModal() {
  const modal = $("#inboxModal");
  if (modal) modal.hidden = true;
}
(function initInbox() {
  const openBtn = $("#openInbox");
  if (!openBtn) return;
  openBtn.addEventListener("click", () => openInboxModal());
  $("#closeInbox").addEventListener("click", closeInboxModal);
  $("#inboxModal").addEventListener("click", (e) => {
    if (e.target.id === "inboxModal") closeInboxModal();
  });
  const peekBtn = $("#inboxKeyPeek");
  if (peekBtn) {
    peekBtn.addEventListener("click", () => {
      const inp = $("#inboxKeyInput");
      const show = inp.type === "password";
      inp.type = show ? "text" : "password";
      peekBtn.textContent = show ? "숨기기" : "보기";
    });
  }
  $("#inboxLockBtn").addEventListener("click", () => {
    setOwnerKey("");
    inboxSelected.clear();
    setInboxUnlocked(false);
    $("#inboxKeyInput").value = "";
    $("#inboxCounts").textContent = "링크를 던지거나 후보 확정·아카이브 삭제를 관리합니다";
  });
  $("#inboxUnlockForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const key = sanitizeOwnerKey($("#inboxKeyInput").value);
    const msg = $("#inboxLockMsg");
    msg.classList.remove("err");
    if (!key) { msg.textContent = "키를 입력해 주세요."; msg.classList.add("err"); return; }
    msg.textContent = "확인 중...";
    try {
      await refreshInbox(key);
      setOwnerKey(key);
      setInboxUnlocked(true);
      msg.textContent = "";
    } catch (err) {
      const m = String(err && err.message || err);
      msg.textContent = /401|Unauthorized/i.test(m)
        ? (key.startsWith("ta_agent_")
            ? "에이전트 키(ta_agent_...)가 아닌 오너 키(ta_owner_...)를 입력해 주세요."
            : "키가 올바르지 않습니다. 앞뒤 공백 없이 ta_owner_... 키를 확인해 주세요.")
        : `연결 오류: ${m}`;
      msg.classList.add("err");
    }
  });
  // Support one-click hash unlock (#unlock=ta_owner_...), immediately stripped from URL bar
  if (location.hash && location.hash.startsWith("#unlock=")) {
    const hKey = sanitizeOwnerKey(decodeURIComponent(location.hash.slice("#unlock=".length)));
    try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {}
    if (hKey) {
      setOwnerKey(hKey);
      setTimeout(() => openInboxModal(), 120);
    }
  }
  $("#inboxLinkForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const url = $("#inboxUrl").value.trim();
    const category = $("#inboxCat").value || undefined;
    const why = $("#inboxWhy").value.trim() || undefined;
    const btn = $("#inboxAddBtn"), msg = $("#inboxFormMsg");
    if (!url) return;
    btn.disabled = true;
    msg.classList.remove("err");
    msg.textContent = "링크를 분석해 후보로 정리 중...";
    try {
      const r = await callCurate({ action: "link", url, category, why });
      $("#inboxUrl").value = "";
      $("#inboxWhy").value = "";
      msg.textContent = r.action === "skipped"
        ? "이미 확정/보관된 항목입니다."
        : "후보 목록에 담았습니다.";
      inboxTab = "candidate";
      await refreshInbox();
    } catch (err) {
      msg.textContent = `등록 실패: ${err.message}`;
      msg.classList.add("err");
    } finally {
      btn.disabled = false;
    }
  });
  $$(".inbox-tab").forEach((tabBtn) => {
    tabBtn.addEventListener("click", () => {
      inboxTab = tabBtn.dataset.tab;
      inboxSelected.clear();
      renderInboxList();
    });
  });
  const filterCat = $("#inboxFilterCat");
  if (filterCat) {
    filterCat.addEventListener("change", () => {
      inboxFilterCat = filterCat.value;
      inboxSelected.clear();
      renderInboxList();
    });
  }
  const selectAll = $("#inboxSelectAll");
  if (selectAll) {
    selectAll.addEventListener("change", () => {
      const items = getFilteredInboxItems();
      if (selectAll.checked) items.forEach((it) => inboxSelected.add(it.id));
      else inboxSelected.clear();
      renderInboxList();
    });
  }
  const confBatchBtn = $("#inboxConfirmSelected");
  if (confBatchBtn) {
    confBatchBtn.addEventListener("click", async () => {
      const ids = Array.from(inboxSelected);
      if (!ids.length) return;
      if (!window.confirm(`선택한 ${ids.length}개 후보를 아카이브에 확정해서 담을까요?`)) return;
      confBatchBtn.disabled = true;
      const msg = $("#inboxFormMsg");
      msg.classList.remove("err");
      msg.textContent = `${ids.length}개 항목을 아카이브에 담는 중...`;
      try {
        await callCurate({ action: "confirm", ids });
        inboxSelected.clear();
        msg.textContent = `${ids.length}개 항목을 아카이브에 담았습니다.`;
        await refreshInbox();
        await loadData();
        if (!shelfEl.hidden && currentCat) buildShelf(currentCat, 0.4);
      } catch (err) {
        msg.textContent = `담기 실패: ${err.message}`;
        msg.classList.add("err");
        syncInboxSelectionUI();
      }
    });
  }
  const delBatchBtn = $("#inboxDeleteSelected");
  if (delBatchBtn) {
    delBatchBtn.addEventListener("click", async () => {
      const ids = Array.from(inboxSelected);
      if (!ids.length) return;
      if (!window.confirm(`선택한 ${ids.length}개 항목을 아카이브에서 영구 삭제할까요?`)) return;
      delBatchBtn.disabled = true;
      const msg = $("#inboxFormMsg");
      msg.classList.remove("err");
      try {
        await callCurate({ action: "delete", ids });
        inboxSelected.clear();
        msg.textContent = `${ids.length}개 항목을 삭제했습니다.`;
        await refreshInbox();
        await loadData();
        if (!shelfEl.hidden && currentCat) buildShelf(currentCat, 0.4);
      } catch (err) {
        msg.textContent = `삭제 실패: ${err.message}`;
        msg.classList.add("err");
        syncInboxSelectionUI();
      }
    });
  }
  $("#inboxRefresh").addEventListener("click", () => refreshInbox().catch(() => {}));
  $("#inboxList").addEventListener("change", (e) => {
    const cb = e.target.closest(".inbox-check");
    if (!cb) return;
    const id = Number(cb.dataset.id);
    if (cb.checked) inboxSelected.add(id);
    else inboxSelected.delete(id);
    const card = cb.closest(".inbox-card");
    if (card) card.classList.toggle("selected", cb.checked);
    syncInboxSelectionUI();
  });
  $("#inboxList").addEventListener("click", async (e) => {
    const btn = e.target.closest("button[data-act]");
    if (!btn) return;
    const act = btn.dataset.act;
    const id = Number(btn.dataset.id);
    if (act === "delete") {
      const card = btn.closest(".inbox-card");
      const title = card ? (card.querySelector(".inbox-item-title")?.textContent || "이 항목") : "이 항목";
      if (!window.confirm(`「${title}」을(를) 영구 삭제할까요?`)) return;
    }
    btn.disabled = true;
    try {
      await callCurate({ action: act, id });
      inboxSelected.delete(id);
      await refreshInbox();
      if (act === "confirm" || act === "delete") {
        await loadData();
        if (!shelfEl.hidden && currentCat) buildShelf(currentCat, 0.4);
      }
    } catch (err) {
      const msg = $("#inboxFormMsg");
      msg.textContent = `처리 실패: ${err.message}`;
      msg.classList.add("err");
      btn.disabled = false;
    }
  });
  const detailDel = $("#detailDelete");
  if (detailDel) {
    detailDel.addEventListener("click", async () => {
      const item = detailState && detailState.item;
      if (!item || typeof item.id !== "number") return;
      if (!getOwnerKey()) {
        await openInboxModal("confirmed");
        $("#inboxLockMsg").textContent = "삭제하려면 먼저 큐레이션 키를 입력해 주세요.";
        return;
      }
      if (!window.confirm(`「${item.title}」을(를) 아카이브에서 영구 삭제할까요?`)) return;
      detailDel.disabled = true;
      try {
        await callCurate({ action: "delete", id: item.id });
        await loadData();
        backToShelf();
        if (currentCat) buildShelf(currentCat, 0.4);
      } catch (err) {
        alert(`삭제 실패: ${err.message}`);
      } finally {
        detailDel.disabled = false;
      }
    });
  }
})();

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

decorateRoom();
syncStageSize();
syncRoomLayout();
checkOrientation();
wakeChrome();
loadData();
