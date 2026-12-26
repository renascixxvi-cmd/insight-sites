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
            form: r.form || "",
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
  $("#garments").innerHTML = garments.map(([d, f], i) =>
    `<g class="garment" style="animation-delay:${(i * 0.09).toFixed(2)}s"><path d="M${d.slice(1, 9)}" stroke="#8a8378" stroke-width="3" fill="none"/><path d="${d}" fill="${f}"/></g>`
  ).join("");
}

/* ---------------- navigation / motion ----------------
   Entering a category should feel like handling the real object:
   the room object reacts in character (spines part, sleeves flip,
   projector warms, hangers swing, lamp blooms) while the camera
   dollies in, then shelf items arrive with per-category physics. */
const ENTRY = {
  // dur/stagger in ms; roomMs = dolly before the room is put away
  book:      { dur: 800, stagger: 48, roomMs: 1080 },
  music:     { dur: 740, stagger: 54, roomMs: 1040 },
  film:      { dur: 920, stagger: 44, roomMs: 1180 },
  fashion:   { dur: 900, stagger: 60, roomMs: 1120 },
  furniture: { dur: 950, stagger: 60, roomMs: 1120 }
};

function openCategory(cat, objEl) {
  if (navigating) return;
  navigating = true;
  const token = ++navToken;
  currentCat = cat;
  hapticsArmed = true; // the tap that opens a category arms the arrival tick
  if (objEl) {
    const r = objEl.getBoundingClientRect(), st = $("#stage").getBoundingClientRect();
    const ox = ((r.left + r.width / 2 - st.left) / st.width) * 100;
    const oy = ((r.top + r.height / 2 - st.top) / st.height) * 100;
    $("#roomSvg").style.transformOrigin = `${ox}% ${oy}%`;
  }
  roomEl.dataset.cat = cat;
  roomEl.classList.add("zooming");
  const reveal = REDUCED ? 40 : 560; // shelf fades in over the still-dollying room
  setTimeout(() => {
    if (token !== navToken) return;
    buildShelf(cat);
    shelfEl.hidden = false;
    requestAnimationFrame(() => shelfEl.classList.add("shelf-in"));
    wakeChrome();
  }, reveal);
  setTimeout(() => {
    if (token !== navToken) return;
    roomEl.hidden = true;
    roomEl.classList.remove("zooming");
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
  // putting it back: room reappears close and dim, shelf fades off it
  // while the camera pulls back to the panorama
  roomEl.hidden = false;
  roomEl.classList.remove("zooming");
  const svg = $("#roomSvg");
  if (!REDUCED) {
    svg.style.transition = "none";
    svg.style.transform = "scale(1.48)";
    svg.style.filter = "brightness(.55)";
    void svg.getBoundingClientRect();
    svg.style.transition = "";
    requestAnimationFrame(() => { svg.style.transform = ""; svg.style.filter = ""; });
  }
  shelfEl.classList.remove("shelf-in", "entering");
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
/* Fashion: each garment is drawn to its own silhouette (no photo
   clipped into a card, no background bleeding outside the cloth).
   Cream cable knit = thick & short, charcoal knit = loose & long,
   jeans = long & narrow with two legs. Photo stays as reference. */
let garmentSeq = 0;
function knitSVG(form, uid) {
  const cream = form === "knit-cream";
  const vb = cream ? "0 0 280 270" : "0 0 260 340";
  const cx = cream ? 140 : 130;
  const body = cream
    ? "M112 42 Q140 60 168 42 L212 58 Q232 66 242 92 L254 162 Q255 176 242 178 L214 180 Q205 180 203 169 L196 120 L198 228 Q198 242 184 243 L96 243 Q82 242 82 228 L84 120 L77 169 Q75 180 66 180 L38 178 Q25 176 26 162 L38 92 Q48 66 68 58 Z"
    : "M100 40 Q130 58 160 40 L204 56 Q224 64 234 94 L244 208 Q245 222 232 224 L206 226 Q197 226 195 215 L188 132 L192 292 Q192 307 177 308 L83 308 Q68 307 68 292 L72 132 L65 215 Q63 226 54 226 L28 224 Q15 222 16 208 L26 94 Q36 64 56 56 Z";
  const base = cream ? ["#e9dfc9", "#d8c8a8", "#b39b72"] : ["#4a4a4e", "#343438", "#1d1d20"];
  const dark = cream ? "rgba(122,96,58," : "rgba(0,0,0,";
  const lite = cream ? "rgba(255,250,238," : "rgba(210,214,224,";
  // cable columns (cream) / fine rib + jacquard diamonds (charcoal)
  let texture = "";
  if (cream) {
    for (const x of [108, 140, 172]) {
      let d1 = `M${x - 7} 66`, d2 = `M${x + 7} 66`;
      for (let y = 66; y < 226; y += 16) {
        d1 += ` Q${x + 8} ${y + 8} ${x - 7} ${y + 16}`;
        d2 += ` Q${x - 8} ${y + 8} ${x + 7} ${y + 16}`;
      }
      texture += `<path d="${d1}" fill="none" stroke="${dark}.22)" stroke-width="3.2" stroke-linecap="round"/>
        <path d="${d2}" fill="none" stroke="${lite}.34)" stroke-width="3.2" stroke-linecap="round"/>`;
    }
    for (let x = 88; x <= 192; x += 8)
      texture += `<path d="M${x} 222 V242" stroke="${dark}.28)" stroke-width="2.4"/>`;
    for (let y = 74; y < 218; y += 9)
      texture += `<path d="M84 ${y} H196" stroke="${dark}.07)" stroke-width="2"/>`;
  } else {
    for (let x = 34; x <= 226; x += 5)
      texture += `<path d="M${x} 52 V306" stroke="${dark}.15)" stroke-width="1.2"/>`;
    for (let y = 96; y < 280; y += 34) for (let x = 92; x <= 168; x += 26)
      texture += `<path d="M${x} ${y} l9 11 l-9 11 l-9 -11 Z" fill="none" stroke="${lite}.10)" stroke-width="1.6"/>`;
    for (let x = 74; x <= 186; x += 6)
      texture += `<path d="M${x} 284 V306" stroke="${dark}.4)" stroke-width="2.2"/>`;
  }
  const hemY = cream ? 220 : 282, cuffY = cream ? 158 : 204;
  const folds = (cream ? [96, 122, 158, 186] : [86, 112, 148, 176]).map((x, i) =>
    `<path d="M${x} ${cream ? 70 : 66} Q${x + (i % 2 ? 7 : -7)} ${hemY * .55} ${x + (i % 2 ? 3 : -3)} ${hemY}"
      fill="none" stroke="${i % 2 ? lite + ".16)" : dark + ".20)"}" stroke-width="11" filter="url(#soft${uid})"/>`).join("");
  return `<svg class="garment-svg" viewBox="${vb}" aria-hidden="true">
    <defs>
      <linearGradient id="fab${uid}" x1="0" x2="1">
        <stop offset="0" stop-color="${base[2]}"/><stop offset=".22" stop-color="${base[0]}"/>
        <stop offset=".52" stop-color="${base[1]}"/><stop offset=".8" stop-color="${base[0]}"/>
        <stop offset="1" stop-color="${base[2]}"/></linearGradient>
      <clipPath id="sil${uid}"><path d="${body}"/></clipPath>
      <linearGradient id="side${uid}" x1="0" x2="1">
        <stop offset="0" stop-color="${dark}.34)"/><stop offset=".14" stop-color="${dark}0)"/>
        <stop offset=".86" stop-color="${dark}0)"/><stop offset="1" stop-color="${dark}.30)"/></linearGradient>
      <filter id="soft${uid}" x="-40%" y="-10%" width="180%" height="120%">
        <feGaussianBlur stdDeviation="5"/></filter>
    </defs>
    <path d="${body}" fill="url(#fab${uid})"/>
    <g clip-path="url(#sil${uid})">
      ${folds}${texture}
      <ellipse cx="${cx}" cy="${cream ? 52 : 50}" rx="${cream ? 34 : 36}" ry="13" fill="${dark}.30)" filter="url(#soft${uid})"/>
      <path d="M${cream ? 84 : 72} 118 Q${cream ? 96 : 88} 140 ${cream ? 88 : 78} 168" fill="none" stroke="${dark}.26)" stroke-width="9" filter="url(#soft${uid})"/>
      <path d="M${cream ? 196 : 188} 118 Q${cream ? 184 : 172} 140 ${cream ? 192 : 182} 168" fill="none" stroke="${dark}.26)" stroke-width="9" filter="url(#soft${uid})"/>
      <rect x="0" y="${hemY}" width="280" height="34" fill="${dark}.14)"/>
      <rect x="0" y="${cuffY}" width="280" height="24" fill="${dark}.12)"/>
      <rect x="0" y="0" width="280" height="${cream ? 270 : 340}" fill="url(#side${uid})"/>
      <rect x="0" y="${hemY - 16}" width="280" height="18" fill="${dark}.16)" filter="url(#soft${uid})"/>
      <ellipse cx="${cx}" cy="${cream ? 58 : 56}" rx="${cream ? 27 : 29}" ry="9" fill="${dark}.42)" filter="url(#soft${uid})"/>
      <path d="M${cream ? 40 : 30} ${cream ? 96 : 98} L${cream ? 52 : 42} ${cuffY + 16}" stroke="${dark}.30)" stroke-width="13" filter="url(#soft${uid})" fill="none"/>
      <path d="M${cream ? 240 : 230} ${cream ? 96 : 98} L${cream ? 228 : 218} ${cuffY + 16}" stroke="${dark}.22)" stroke-width="13" filter="url(#soft${uid})" fill="none"/>
      <path d="M${cream ? 240 : 232} 96 L${cream ? 252 : 242} ${cuffY + 14}" stroke="${lite}.38)" stroke-width="2.4" fill="none"/>
    </g>
    <path d="M${cream ? 112 : 100} ${cream ? 42 : 40} Q${cx} ${cream ? 62 : 60} ${cream ? 168 : 160} ${cream ? 42 : 40}"
      fill="none" stroke="${base[2]}" stroke-width="9" stroke-linecap="round"/>
    <path d="M${cream ? 112 : 100} ${cream ? 42 : 40} Q${cx} ${cream ? 62 : 60} ${cream ? 168 : 160} ${cream ? 42 : 40}"
      fill="none" stroke="${dark}.35)" stroke-width="9" stroke-dasharray="2.5 3.5" stroke-linecap="round"/>
    <path d="${body}" fill="none" stroke="${dark}.30)" stroke-width="1.4"/>
  </svg>`;
}
function jeansSVG(uid) {
  const body = "M28 44 L152 44 L148 128 Q146 210 142 356 L104 356 Q98 250 90 158 Q82 250 76 354 L38 354 Q34 210 32 128 Z";
  let whisk = "";
  for (let i = 0; i < 4; i++) {
    whisk += `<path d="M38 ${92 + i * 9} Q62 ${100 + i * 9} 84 ${94 + i * 8}" fill="none" stroke="rgba(190,205,228,.11)" stroke-width="2.6" filter="url(#soft${uid})"/>
      <path d="M142 ${92 + i * 9} Q118 ${100 + i * 9} 96 ${94 + i * 8}" fill="none" stroke="rgba(190,205,228,.11)" stroke-width="2.6" filter="url(#soft${uid})"/>`;
  }
  let twill = "";
  for (let x = -360; x < 180; x += 5)
    twill += `<path d="M${x} 380 L${x + 360} 20" stroke="rgba(210,226,248,.05)" stroke-width="1.6"/>`;
  const stitch = "rgba(198,150,92,.52)";
  return `<svg class="garment-svg" viewBox="0 0 180 380" aria-hidden="true">
    <defs>
      <linearGradient id="fab${uid}" x1="0" x2="1">
        <stop offset="0" stop-color="#1c2c4c"/><stop offset=".24" stop-color="#2b4266"/>
        <stop offset=".5" stop-color="#243c66"/><stop offset=".78" stop-color="#2e4668"/>
        <stop offset="1" stop-color="#16233e"/></linearGradient>
      <radialGradient id="fade${uid}" cx=".5" cy=".5" r=".5">
        <stop offset="0" stop-color="rgba(190,205,228,.20)"/><stop offset="1" stop-color="rgba(198,216,242,0)"/></radialGradient>
      <clipPath id="sil${uid}"><path d="${body}"/></clipPath>
      <linearGradient id="side${uid}" x1="0" x2="1">
        <stop offset="0" stop-color="rgba(5,9,20,.42)"/><stop offset=".16" stop-color="rgba(5,9,20,0)"/>
        <stop offset=".84" stop-color="rgba(5,9,20,0)"/><stop offset="1" stop-color="rgba(5,9,20,.38)"/></linearGradient>
      <filter id="soft${uid}" x="-40%" y="-10%" width="180%" height="120%">
        <feGaussianBlur stdDeviation="4"/></filter>
    </defs>
    <path d="${body}" fill="url(#fab${uid})"/>
    <g clip-path="url(#sil${uid})">
      ${twill}
      <ellipse cx="58" cy="176" rx="26" ry="72" fill="url(#fade${uid})"/>
      <ellipse cx="122" cy="176" rx="26" ry="72" fill="url(#fade${uid})"/>
      <ellipse cx="57" cy="272" rx="20" ry="30" fill="url(#fade${uid})" opacity=".7"/>
      <ellipse cx="123" cy="272" rx="20" ry="30" fill="url(#fade${uid})" opacity=".7"/>
      ${whisk}
      <path d="M57 150 Q54 250 56 350" fill="none" stroke="rgba(8,14,28,.4)" stroke-width="5" filter="url(#soft${uid})"/>
      <path d="M123 150 Q126 250 124 352" fill="none" stroke="rgba(8,14,28,.4)" stroke-width="5" filter="url(#soft${uid})"/>
      <path d="M90 158 Q88 250 84 352" fill="none" stroke="rgba(5,9,20,.55)" stroke-width="7" filter="url(#soft${uid})"/>
      <path d="M90 158 Q92 250 96 354" fill="none" stroke="rgba(5,9,20,.55)" stroke-width="7" filter="url(#soft${uid})"/>
      <rect x="0" y="42" width="180" height="30" fill="rgba(10,18,36,.34)"/>
      <rect x="0" y="70" width="180" height="7" fill="rgba(5,9,20,.4)" filter="url(#soft${uid})"/>
      <rect x="0" y="0" width="180" height="380" fill="url(#side${uid})"/>
      <ellipse cx="90" cy="146" rx="17" ry="26" fill="rgba(5,9,20,.42)" filter="url(#soft${uid})"/>
      <path d="M36 82 Q44 108 66 112 M144 82 Q136 108 114 112" fill="none" stroke="rgba(5,9,20,.4)" stroke-width="6" filter="url(#soft${uid})"/>
      <rect x="30" y="326" width="120" height="14" fill="rgba(5,9,20,.22)" filter="url(#soft${uid})"/>
      <path d="M62 158 Q60 250 61 344 M118 158 Q120 250 119 346" fill="none" stroke="rgba(196,214,238,.13)" stroke-width="3" filter="url(#soft${uid})"/>
    </g>
    <path d="M28 72 H152" stroke="${stitch}" stroke-width="1.25" stroke-dasharray="3 2.4"/>
    <path d="M34 74 Q40 104 66 108 L66 82" fill="none" stroke="${stitch}" stroke-width="1.25" stroke-dasharray="3 2.4"/>
    <path d="M146 74 Q140 104 114 108 L114 82" fill="none" stroke="${stitch}" stroke-width="1.25" stroke-dasharray="3 2.4"/>
    <path d="M90 74 V118 Q90 132 102 136" fill="none" stroke="${stitch}" stroke-width="1.25" stroke-dasharray="3 2.4"/>
    <path d="M36 130 Q34 240 40 348 M144 130 Q146 240 140 350" fill="none" stroke="${stitch}" stroke-width="1.1" stroke-dasharray="3 2.4" opacity=".5"/>
    <path d="M38 340 H76 M104 342 H142" stroke="${stitch}" stroke-width="1.25" stroke-dasharray="3 2.4"/>
    ${[40, 66, 108, 134].map(x => `<rect x="${x}" y="42" width="8" height="32" rx="2" fill="#22365c" stroke="rgba(216,164,92,.5)" stroke-width="1"/>`).join("")}
    <circle cx="90" cy="57" r="5.5" fill="#b9b4aa"/><circle cx="90" cy="57" r="2.2" fill="#6f6a60"/>
    <circle cx="66" cy="104" r="2.6" fill="#c8a15e"/><circle cx="114" cy="104" r="2.6" fill="#c8a15e"/>
    <path d="${body}" fill="none" stroke="rgba(5,9,20,.55)" stroke-width="1.4"/>
  </svg>`;
}
function hangerSVG(form) {
  if (form === "jeans") return `<svg class="hanger-svg" viewBox="0 0 180 380" aria-hidden="true">
    <path d="M90 34 V22 Q90 7 103 7 Q114 7 112 17 Q110 25 101 26" fill="none" stroke="#a49c8c" stroke-width="3" stroke-linecap="round"/>
    <rect x="22" y="32" width="136" height="5" rx="2.5" fill="#8a8378"/>
    <rect x="22" y="32" width="136" height="2" rx="1" fill="#d8d2c4"/>
    <g fill="#3a362e"><rect x="42" y="30" width="13" height="30" rx="3"/><rect x="125" y="30" width="13" height="30" rx="3"/></g>
    <g fill="#cfc8ba"><rect x="44" y="32" width="9" height="7" rx="2"/><rect x="127" y="32" width="9" height="7" rx="2"/></g>
    <g stroke="#141210" stroke-width="1.6"><path d="M45 52 h7 M128 52 h7"/></g></svg>`;
  const cream = form === "knit-cream", vb = cream ? "0 0 280 270" : "0 0 260 340";
  const cx = cream ? 140 : 130, tipY = cream ? 66 : 64, tipX = cream ? 66 : 58;
  return `<svg class="hanger-svg" viewBox="${vb}" aria-hidden="true">
    <path d="M${cx} 40 V26 Q${cx} 9 ${cx + 14} 9 Q${cx + 26} 9 ${cx + 24} 20 Q${cx + 22} 29 ${cx + 12} 30"
      fill="none" stroke="#a49c8c" stroke-width="3.2" stroke-linecap="round"/>
    <path d="M${cx} 40 L${tipX} ${tipY} M${cx} 40 L${cx * 2 - tipX} ${tipY}"
      stroke="#6b5136" stroke-width="8" stroke-linecap="round"/>
    <path d="M${cx} 38 L${tipX + 4} ${tipY - 3} M${cx} 38 L${cx * 2 - tipX - 4} ${tipY - 3}"
      stroke="#9a7a52" stroke-width="2.6" stroke-linecap="round"/>
    <path d="M${tipX + 16} ${tipY + 12} H${cx * 2 - tipX - 16}" stroke="#7a6a52" stroke-width="4" stroke-linecap="round"/>
  </svg>`;
}
function garmentHTML(item) {
  const form = item.form || "knit-cream";
  const uid = ++garmentSeq;
  const cloth = form === "jeans" ? jeansSVG(uid) : knitSVG(form, uid);
  return `<div class="garment-wrap ${form}">${hangerSVG(form)}${cloth}</div>`;
}
function shelfItemHTML(item, i, cat) {
  const img = item.imageUrl
    ? `<img src="${item.imageUrl}" alt="${escapeHtml(item.title)}" loading="lazy" decoding="async" draggable="false" onerror="this.outerHTML='<div class=fallback>${escapeHtml(item.title)}</div>'">`
    : `<div class="fallback">${escapeHtml(item.title)}</div>`;
  const face = `<div class="face">${img}<div class="hinge"></div><div class="sheen"></div><div class="shade"></div></div>`;
  if (cat === "music") return `
    <div class="lp-disc" aria-hidden="true"><div class="lp-label" ${item.imageUrl ? `style="background-image:url('${item.imageUrl}')"` : ""}></div></div>${face}`;
  if (cat === "book") return `
    <div class="spine l" ${item.imageUrl ? `style="background-image:url('${item.imageUrl}')"` : ""}></div>
    <div class="pages" aria-hidden="true"></div><div class="page-top" aria-hidden="true"></div>${face}`;
  if (cat === "furniture") return `${furnitureModelHTML(item.form || "chair")}<div class="shade model-shade"></div>`;
  if (cat === "fashion") return `${garmentHTML(item)}<div class="shade model-shade"></div>`;
  return `
    <div class="spine l" ${item.imageUrl ? `style="background-image:url('${item.imageUrl}')"` : ""}></div><div class="spine r" ${item.imageUrl ? `style="background-image:url('${item.imageUrl}')"` : ""}></div>${face}`;
}

function buildShelf(cat, amp = 1) {
  shelfItems = allItems.filter((i) => i.category === cat);
  pos = 0; velocity = 0; animTarget = null; lean = leanVel = press = pressVel = pressTarget = 0; lastTickIndex = 0;
  shelfEl.dataset.cat = cat;
  trackEl.dataset.cat = cat;
  entry = REDUCED ? null : { cat, start: performance.now(), amp };
  shelfEl.classList.toggle("entering", !!entry);
  trackEl.classList.toggle("entering", !!entry);
  $("#shelfTitle").textContent = CATEGORIES[cat].label;
  $("#shelfCount").textContent = shelfItems.length ? `${shelfItems.length}개` : "";
  $("#emptyState").hidden = shelfItems.length > 0;
  $("#emptyTitle").textContent = CATEGORIES[cat].label;
  lastCaption = -1;
  trackEl.innerHTML = shelfItems.map((item, i) => `
    <div class="item ${cat}${item.form ? " " + item.form : ""}" data-i="${i}" style="--hvar:${cat === "book" ? (0.93 + ((i * 37) % 8) / 100).toFixed(2) : 1};--thick:${cat === "book" ? 11 + ((i * 53) % 13) : 9}px">
      ${shelfItemHTML(item, i, cat)}
    </div>`).join("");
  $("#shelfHint").textContent = cat === "furniture" ? "밀어서 넘기고, 가운데를 눌러 돌려보기"
    : cat === "fashion" ? "밀어서 행거 넘기고, 가운데를 눌러 꺼내기"
    : cat === "music" ? "밀어서 크레이트 넘기고, 가운데를 눌러 턴테이블에 올리기"
    : "밀어서 넘기고, 가운데를 눌러 꺼내기";
  document.body.classList.add("hint-on");
  setTimeout(() => document.body.classList.remove("hint-on"), 2400);
  layoutShelf();
  if (entry || cat === "music" || cat === "furniture" || cat === "fashion") startPhysics();
}

function shelfSpacing() {
  const base = Math.max(72, Math.min($("#stage").clientWidth * 0.14, 118));
  if (currentCat === "music") return base * 1.38;
  if (currentCat === "furniture") return base * 1.62; // showroom pieces need air
  if (currentCat === "fashion") return base * 1.5;    // garments on a rail
  return base;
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
      const widths = shelfItems.map((it) => unit *
        (it.form === "jeans" ? 0.322 : it.form === "knit-charcoal" ? 0.486 : 0.55));
      const centers = [0];
      for (let j = 1; j < widths.length; j++)
        centers[j] = centers[j - 1] + (widths[j - 1] + widths[j]) / 2 + unit * 0.055;
      const lo = Math.max(0, Math.min(centers.length - 1, Math.floor(pos)));
      const hi = Math.min(centers.length - 1, lo + 1);
      const atPos = centers[lo] + (centers[hi] - centers[lo]) * (pos - lo);
      x = (centers[i] - atPos) * compression + push * 0.4;
    }
    // furniture/fashion stand more frontal; books/film/music keep the spine grammar
    const rotY = currentCat === "furniture" ? -30 * Math.tanh(off * 1.2)
      : currentCat === "fashion" ? -38 * Math.tanh(off * 1.25)
      : -72 * Math.tanh(off * 1.35);
    const centerF = Math.exp(-abs * abs * 1.6); // 1 at center -> 0 away
    const scale = (0.78 + 0.22 * Math.exp(-abs * 0.55)) * (1 - 0.015 * press * centerF);
    const lift = centerF * stageH * 0.02 * (1 - 0.55 * press); // pulled toward viewer
    const shade = 0.68 * (1 - Math.exp(-abs * 0.85));
    // light sweeps across the face as it turns through center
    const sheen = Math.max(0, 1 - abs) * 0.14;
    const sheenX = Math.max(-1, Math.min(1, off)) * 130;
    /* category entry choreography, layered on the resting layout.
       q = 1 at arrival start, easing to 0 with a long tail; every
       offset vanishes at q=0 so browsing physics is untouched. */
    let ex = 0, ey = 0, erx = 0, erz = 0, esc = 1, eop = 1, ery = 0;
    if (entry) {
      const cfg = ENTRY[entry.cat];
      const delay = entry.cat === "music" ? i * cfg.stagger : abs * cfg.stagger;
      const p = Math.max(0, Math.min(1, (nowMs - entry.start - delay) / cfg.dur));
      const ease = 1 - Math.pow(1 - p, 3), q = 1 - ease, a = entry.amp;
      if (entry.cat === "book") {
        // books rise from the shelf and straighten; neighbors part
        ey = q * stageH * 0.045 * a;
        erz = (off === 0 ? -1.8 : Math.sign(off) * 2.6) * q * a;
        ex = -Math.sign(off) * q * 12 * a;
        esc = 1 - q * 0.04 * a; eop = 1 - q * 0.82;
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
    els[i].style.transform =
      `translate(-50%,${ty}) translateX(${(x + ex).toFixed(2)}px) translateY(${(-lift + ey).toFixed(2)}px) translateZ(${(-abs * 46 + centerF * 30).toFixed(1)}px) rotateY(${rotY.toFixed(2)}deg) rotateX(${erx.toFixed(2)}deg) rotateZ(${(lean + erz).toFixed(3)}deg) scale(${(scale * esc).toFixed(4)})`;
    els[i].style.setProperty("--shade", shade.toFixed(3));
    // per-object life: LP slides out + spins at center, book opens a
    // whisper showing its page block, furniture turntable-sways,
    // garments pendulum with cloth lag behind the hanger
    els[i].style.setProperty("--disc-out", centerF.toFixed(3));
    els[i].style.setProperty("--disc-rot", discAngle.toFixed(1) + "deg");
    els[i].style.setProperty("--open", centerF.toFixed(3));
    const sway = REDUCED ? 0 : Math.sin(nowMs / 1150 + i * 1.7) * 17 * centerF;
    els[i].style.setProperty("--model-rot", (sway + ery + off * -14).toFixed(2) + "deg");
    const pend = REDUCED ? 0 : Math.sin(nowMs / 980 + i * 2.1) * 1.5 * centerF + lean * 0.55;
    els[i].style.setProperty("--sway", pend.toFixed(3) + "deg");
    // segmented cloth: body lags the hanger, hem lags further still
    const clothLag = REDUCED ? 0 : Math.sin(nowMs / 980 - 0.55 + i * 2.1) * 1.05 * centerF - lean * 0.3;
    const hemLag = REDUCED ? 0 : Math.sin(nowMs / 980 - 1.15 + i * 2.1) * 1.5 * centerF - lean * 0.45;
    els[i].style.setProperty("--cloth", clothLag.toFixed(3) + "deg");
    els[i].style.setProperty("--hem", hemLag.toFixed(3) + "deg");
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
  img.decoding = "async"; img.src = item.imageUrl || "";
  img.alt = item.title;
  $("#detailBg").style.backgroundImage = item.imageUrl ? `url("${item.imageUrl}")` : "none";
  // object detail: furniture = drag-rotatable 3D model, fashion = garment
  // on its hanger, music = turntable. Photo stays as a reference thumb;
  // furniture/fashion can toggle to the full photo.
  const modelEl = $("#detailModel"), thumb = $("#detailThumb"), toggle = $("#detailToggle");
  const isObject = item.category === "furniture" || item.category === "fashion";
  modelEl.innerHTML = item.category === "furniture" ? furnitureModelHTML(item.form || "chair")
    : item.category === "fashion" ? garmentHTML(item) : "";
  modelEl.hidden = !isObject;
  img.hidden = isObject || item.category === "music";
  thumb.decoding = "async"; thumb.loading = "lazy"; thumb.src = item.imageUrl || ""; thumb.alt = item.title;
  thumb.hidden = !(isObject || item.category === "music") || !item.imageUrl;
  toggle.hidden = !isObject;
  toggle.textContent = "사진 보기";
  detailEl.classList.remove("show-photo", "playing");
  const label = $("#turntable .tt-label");
  label.style.backgroundImage = item.imageUrl ? `url("${item.imageUrl}")` : "none";
  detailState = { item, rotY: -16, rotX: 4, velY: 0, playing: item.category === "music" && !REDUCED,
    speed: 0, raf: null, last: performance.now(), showPhoto: false, swayPhase: Math.random() * 6 };
  if (detailState.playing) detailEl.classList.add("playing");
  startDetailTick();
  detailEl.dataset.cat = item.category;
  detailEl.dataset.form = item.form || ""; // hinge / disc / push-in choreography in CSS
  const token = ++navToken;
  detailEl.hidden = false; // shelf stays beneath while detail dims over it
  requestAnimationFrame(() => requestAnimationFrame(() => detailEl.classList.add("open")));
  setTimeout(() => { if (token === navToken) shelfEl.hidden = true; }, REDUCED ? 60 : 760);
  setTimeout(() => { if (token === navToken) hapticTick(5); }, REDUCED ? 0 : 520); // object in hand
  wakeChrome();
}

/* Detail object tick: furniture inertia rotation, LP spin-up/down,
   garment pendulum. Transform/opacity only. */
function detailTick(now) {
  const st = detailState;
  if (!st || detailEl.hidden) { if (st) st.raf = null; return; }
  const dt = Math.min((now - st.last) / 1000 || 0.016, 0.05);
  st.last = now;
  const cover = $("#detailCover");
  if (st.item.category === "furniture" && !st.dragging) {
    st.rotY += st.velY * dt;
    st.velY *= Math.exp(-dt * 2.4); // heavy piece: long, quiet glide
    if (Math.abs(st.velY) < 0.6 && !REDUCED) // settle into a slow turntable sway
      st.rotY += (Math.sin(now / 2600) * 14 - st.rotY) * dt * 0.35;
  }
  if (st.item.category === "music") {
    const target = st.playing && !REDUCED ? 36 : 0; // deg/s, well under 33rpm
    st.speed += (target - st.speed) * (1 - Math.exp(-dt * 0.9)); // platter inertia
    discAngle = (discAngle + st.speed * dt) % 360;
    cover.style.setProperty("--disc-rot", discAngle.toFixed(1) + "deg");
  }
  if (st.item.category === "fashion" && !REDUCED) {
    const pend = Math.sin(now / 1050 + st.swayPhase) * 1.7;
    cover.style.setProperty("--sway", pend.toFixed(3) + "deg");
    cover.style.setProperty("--cloth",
      (Math.sin(now / 1050 - 0.55 + st.swayPhase) * 1.15).toFixed(3) + "deg");
    cover.style.setProperty("--hem",
      (Math.sin(now / 1050 - 1.15 + st.swayPhase) * 1.6).toFixed(3) + "deg");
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
    if (!detailState || e.target.closest("#detailToggle")) return;
    downAt = performance.now(); moved = 0;
    lastX = axisX(e); lastY = axisY(e);
    samples = [{ t: downAt, a: lastX }];
    detailState.dragging = true; detailState.velY = 0;
    cover.setPointerCapture(e.pointerId);
  });
  cover.addEventListener("pointermove", (e) => {
    const st = detailState;
    if (!st || !st.dragging) return;
    const x = axisX(e), y = axisY(e);
    moved = Math.max(moved, Math.abs(x - samples[0].a));
    if (st.item.category === "furniture" && !st.showPhoto) {
      st.rotY += (x - lastX) * 0.42;
      st.rotX = Math.max(-8, Math.min(14, st.rotX + (y - lastY) * 0.12));
      samples.push({ t: performance.now(), a: x });
      if (samples.length > 20) samples.shift();
    }
    lastX = x; lastY = y;
  });
  const end = () => {
    const st = detailState;
    if (!st || !st.dragging) return;
    st.dragging = false;
    if (st.item.category === "furniture" && !st.showPhoto && moved >= 6) {
      st.velY = Math.max(-260, Math.min(260, trackVelocity(samples, performance.now()) * 0.42));
    } else if (st.item.category === "music" && moved < 6 && performance.now() - downAt < 450) {
      st.playing = !st.playing; // tap the platter: spin up / wind down, no audio
      detailEl.classList.toggle("playing", st.playing);
      hapticTick(5);
    }
  };
  cover.addEventListener("pointerup", end);
  cover.addEventListener("pointercancel", end);
  $("#detailToggle").addEventListener("click", () => {
    const st = detailState;
    if (!st) return;
    st.showPhoto = !st.showPhoto;
    detailEl.classList.toggle("show-photo", st.showPhoto);
    $("#detailToggle").textContent = st.showPhoto ? (st.item.category === "fashion" ? "옷 보기" : "3D 보기") : "사진 보기";
    $("#detailImg").hidden = st.showPhoto ? false : true;
    $("#detailModel").hidden = st.showPhoto;
  });
})();

function backToShelf() {
  const token = ++navToken;
  if (detailState && detailState.raf !== null) cancelAnimationFrame(detailState.raf);
  if (detailState) detailState.raf = null;
  shelfEl.hidden = false;
  shelfEl.classList.add("shelf-in");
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
