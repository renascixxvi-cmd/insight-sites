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
  cancelAnimationFrame(rafId);
  shelfEl.hidden = true;
  detailEl.hidden = true;
  detailEl.classList.remove("open");
  roomEl.hidden = false;
  wakeChrome();
}

function buildShelf(cat) {
  shelfItems = allItems.filter((i) => i.category === cat);
  pos = 0; velocity = 0;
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
        : `<div class="fallback">${escapeHtml(item.title)}</div>`}<div class="shade"></div></div>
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
  const compression = 1 - Math.min(Math.abs(velocity) * 0.028, 0.06);
  const tilt = Math.max(-1.6, Math.min(1.6, velocity * -0.55));
  for (let i = 0; i < els.length; i++) {
    const off = i - pos;
    const abs = Math.abs(off);
    const spread = abs <= 1 ? abs : 1 + (abs - 1) * 0.58;
    const x = Math.sign(off) * spread * spacing * 1.28 * compression;
    const rotY = -72 * Math.tanh(off * 1.5);
    const scale = 0.76 + 0.24 * Math.exp(-abs * 0.62);
    const shade = 0.68 * (1 - Math.exp(-abs * 0.85));
    els[i].style.transform =
      `translate(-50%,-100%) translateX(${x.toFixed(1)}px) translateZ(${(-abs * 46).toFixed(1)}px) rotateY(${rotY.toFixed(1)}deg) rotateZ(${tilt.toFixed(2)}deg) scale(${scale.toFixed(3)})`;
    els[i].style.setProperty("--shade", shade.toFixed(3));
    els[i].style.zIndex = String(100 - Math.round(abs * 10));
    els[i].style.opacity = abs > 4.6 ? "0" : "1";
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

function animateShelf(targetOverride) {
  cancelAnimationFrame(rafId);
  // Project where inertia would land (integral of exp decay), snap there once.
  const landing = pos + velocity / 1.55;
  const target = Math.max(0, Math.min(shelfItems.length - 1,
    targetOverride !== undefined ? targetOverride : Math.round(landing)));
  let last = performance.now();
  const step = (now) => {
    if (dragging) return;
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    // critically damped spring carrying release velocity: long glide, one settle
    const k = 34, c = 2 * Math.sqrt(k);
    velocity += (-k * (pos - target) - c * velocity) * dt;
    pos += velocity * dt;
    if (Math.abs(target - pos) < 0.0008 && Math.abs(velocity) < 0.004) {
      pos = target; velocity = 0;
    }
    layoutShelf();
    if (velocity !== 0 || pos !== target) rafId = requestAnimationFrame(step);
  };
  rafId = requestAnimationFrame(step);
}

/* drag / swipe with velocity */
(function initDrag() {
  const stage = $("#shelfStage");
  let startA = 0, startPos = 0, lastA = 0, lastT = 0, moved = 0;
  // In CSS-rotated landscape the stage's local +x runs down the screen,
  // so the finger axis is clientY there and clientX otherwise.
  const axis = (e) => document.body.classList.contains("rotated") ? e.clientY : e.clientX;
  stage.addEventListener("pointerdown", (e) => {
    if (!shelfItems.length) return;
    dragging = true; moved = 0;
    startA = lastA = axis(e); startPos = pos; lastT = performance.now();
    velocity = 0; cancelAnimationFrame(rafId);
    stage.setPointerCapture(e.pointerId);
    wakeChrome();
  });
  stage.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    const spacing = shelfSpacing();
    const d = axis(e) - startA;
    moved = Math.max(moved, Math.abs(d));
    const raw = startPos - d / spacing, maxPos = shelfItems.length - 1;
    pos = raw < 0 ? raw * 0.32 : raw > maxPos ? maxPos + (raw - maxPos) * 0.32 : raw;
    const now = performance.now();
    if (now > lastT) {
      const inst = (-(axis(e) - lastA) / spacing) / ((now - lastT) / 1000);
      velocity = velocity * 0.65 + inst * 0.35;
    }
    lastA = axis(e); lastT = now;
    layoutShelf();
  });
  const end = (e) => {
    if (!dragging) return;
    dragging = false;
    if (moved < 8) {
      const itemEl = e.target.closest(".item");
      if (itemEl) {
        const i = Number(itemEl.dataset.i);
        if (i === Math.round(pos)) { velocity = 0; openDetail(shelfItems[i]); return; }
        velocity = (i - pos) * 2.4; animateShelf(i); return;
      } else velocity = 0;
    }
    velocity = Math.max(-7, Math.min(7, velocity));
    animateShelf();
  };
  stage.addEventListener("pointerup", end);
  stage.addEventListener("pointercancel", end);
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
