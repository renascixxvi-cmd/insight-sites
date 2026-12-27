"use strict";

/* ============================================================
   취향 아카이브 — 영화(film) 전용 UI 개선 (film-enhance.js)
   - 상세 화면 좌우 스와이프 · ‹ / › 버튼 · ← / → 키로 이전·다음 영화
   - 영화 선반 필터·정렬 툴바 (상태 · 장르 · 국가 · 시대 · 영감 태그 · 정렬)
   - 상세 화면 풍부한 메타데이터 (줄거리 · 러닝타임 · 장르 · 국가 · 출연 ·
     평점 · 관람가 · 원제 등 — 없는 값은 절대 지어내지 않는다)
   - 영감 태그(#공간·빛 #색감·미술 #대사·리듬 #형식실험 #감독아카이브) 선택
     (localStorage 저장, Supabase 스키마 변경 없음)
   - '비슷한 결'(Similar Vibe) 영화 추천 — 같은 감독 · 장르 · 국가 · 태그 · 시대
   app.js의 최소 훅(applyView / onShelfBuilt / onDetailOpen / onDetailClose)으로만
   연결되며, 도서·음악·패션·가구 방에는 어떤 동작도 하지 않는다.
   ============================================================ */
(function () {
  const CRAFT_TAGS = ["공간·빛", "색감·미술", "대사·리듬", "형식실험", "감독아카이브"];
  const CRAFT_STORAGE = "taste_film_craft_tags_v1";
  const FILM_STATUS_LABEL = { experienced: "봤음", wish: "보고 싶음", reference: "레퍼런스", owned: "소장" };
  const STATUS_ORDER = ["experienced", "wish", "reference", "owned"];
  const SORT_OPTIONS = [
    ["default", "기본"],
    ["year_desc", "개봉 연도 최신순"],
    ["year_asc", "개봉 연도 오래된순"],
    ["avg_rating", "평균 별점순"],
    ["my_rating", "내 별점순"],
    ["creator", "감독명순"],
    ["title", "제목순"],
    ["runtime", "러닝타임순"]
  ];
  const state = { status: "", genre: "", country: "", decade: "", craft: "", sort: "default" };

  /* ---------------- small helpers ---------------- */
  const esc = (s) => escapeHtml(String(s));
  const mdOf = (it) => (it && it.metadata && typeof it.metadata === "object") ? it.metadata : {};
  function num(v) {
    if (v === null || v === undefined || v === "") return null;
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? n : null;
  }
  function uniq(arr) { return Array.from(new Set(arr)); }
  function norm(s) { return String(s || "").toLowerCase().replace(/[\s.,·:;'"()[\]-]/g, ""); }
  function itemKey(it) {
    if (!it) return "";
    return it.id != null ? "id:" + it.id : "ext:" + (it.externalId || it.title || "");
  }
  function genresOf(it) {
    const md = mdOf(it);
    let g = md.genres;
    if (typeof g === "string") g = g.split(/[,/·]/);
    if (!Array.isArray(g)) g = md.genre ? [md.genre] : [];
    return uniq(g.map((x) => String(x).trim()).filter(Boolean));
  }
  function countriesOf(it) {
    const md = mdOf(it);
    let c = md.country;
    if (!c && Array.isArray(md.nations)) c = md.nations;
    if (!c) return [];
    const arr = Array.isArray(c) ? c : String(c).split(/[,/·]/);
    return uniq(arr.map((x) => String(x).trim()).filter(Boolean));
  }
  function decadeOf(it) {
    const y = Number(it && it.year);
    if (!Number.isFinite(y) || y < 1900) return "";
    return Math.floor(y / 10) * 10 + "년대";
  }
  function avgRatingOf(it) {
    const md = mdOf(it);
    return num(md.avg_rating) ?? num(md.watcha_avg_rating);
  }
  function myRatingOf(it) {
    const md = mdOf(it);
    return num(md.my_rating) ?? num(md.rating);
  }
  function runtimeOf(it) { return num(mdOf(it).runtime_min); }
  function yearOf(it) { const y = num(it && it.year); return y && y >= 1800 ? Math.round(y) : null; }
  function formatCount(n) {
    const v = Number(n);
    if (!Number.isFinite(v) || v <= 0) return "";
    if (v >= 10000) return (v / 10000).toFixed(1).replace(/\.0$/, "") + "만명";
    return v.toLocaleString("ko-KR") + "명";
  }

  /* ---------------- inspiration (craft) tags — localStorage only ---------------- */
  let craftMap = {};
  try {
    const raw = JSON.parse(localStorage.getItem(CRAFT_STORAGE) || "{}");
    if (raw && typeof raw === "object") craftMap = raw;
  } catch (e) { craftMap = {}; }
  function saveCraft() { try { localStorage.setItem(CRAFT_STORAGE, JSON.stringify(craftMap)); } catch (e) {} }
  function activeCraft(it) {
    const k = itemKey(it);
    if (Object.prototype.hasOwnProperty.call(craftMap, k)) {
      return (Array.isArray(craftMap[k]) ? craftMap[k] : []).filter((t) => CRAFT_TAGS.includes(t));
    }
    return (Array.isArray(it.tags) ? it.tags : []).filter((t) => CRAFT_TAGS.includes(t));
  }
  function syncCraft(it) {
    const k = itemKey(it);
    if (!Object.prototype.hasOwnProperty.call(craftMap, k)) return;
    const want = activeCraft(it);
    const rest = (Array.isArray(it.tags) ? it.tags : []).filter((t) => !CRAFT_TAGS.includes(t));
    it.tags = rest.concat(want);
  }
  function toggleCraft(it, tag) {
    if (!CRAFT_TAGS.includes(tag)) return;
    const cur = activeCraft(it).slice();
    const i = cur.indexOf(tag);
    if (i >= 0) cur.splice(i, 1); else cur.push(tag);
    cur.sort((a, b) => CRAFT_TAGS.indexOf(a) - CRAFT_TAGS.indexOf(b));
    craftMap[itemKey(it)] = cur;
    saveCraft();
    syncCraft(it);
  }

  /* ---------------- film pool, filter, sort ---------------- */
  function filmsOf() {
    return (Array.isArray(allItems) ? allItems : []).filter((i) => i && i.category === "film");
  }
  function countBy(films, fn) {
    const m = new Map();
    films.forEach((it) => fn(it).forEach((v) => m.set(v, (m.get(v) || 0) + 1)));
    return m;
  }
  function sortedFacet(map, mode) {
    const arr = Array.from(map.entries());
    if (mode === "decade") arr.sort((a, b) => parseInt(a[0], 10) - parseInt(b[0], 10));
    else arr.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "ko"));
    return arr;
  }
  function pruneState(films) {
    if (state.status && !films.some((it) => it.status === state.status)) state.status = "";
    if (state.genre && !films.some((it) => genresOf(it).includes(state.genre))) state.genre = "";
    if (state.country && !films.some((it) => countriesOf(it).includes(state.country))) state.country = "";
    if (state.decade && !films.some((it) => decadeOf(it) === state.decade)) state.decade = "";
    if (state.craft && !films.some((it) => activeCraft(it).includes(state.craft))) state.craft = "";
  }
  function filtersActive() {
    return !!(state.status || state.genre || state.country || state.decade || state.craft);
  }
  function clearFilters() { state.status = state.genre = state.country = state.decade = state.craft = ""; }
  function filterFilms(films) {
    return films.filter((it) => {
      if (state.status && it.status !== state.status) return false;
      if (state.genre && !genresOf(it).includes(state.genre)) return false;
      if (state.country && !countriesOf(it).includes(state.country)) return false;
      if (state.decade && decadeOf(it) !== state.decade) return false;
      if (state.craft && !activeCraft(it).includes(state.craft)) return false;
      return true;
    });
  }
  function cmpNum(a, b, dir) {
    if (a == null && b == null) return 0;
    if (a == null) return 1;
    if (b == null) return -1;
    return (a - b) * dir;
  }
  function byTitle(a, b) { return String(a.title || "").localeCompare(String(b.title || ""), "ko"); }
  function sortFilms(list) {
    const arr = list.slice();
    switch (state.sort) {
      case "year_desc":
        arr.sort((a, b) => cmpNum(yearOf(a), yearOf(b), -1) || byTitle(a, b)); break;
      case "year_asc":
        arr.sort((a, b) => cmpNum(yearOf(a), yearOf(b), 1) || byTitle(a, b)); break;
      case "avg_rating":
        arr.sort((a, b) => cmpNum(avgRatingOf(a), avgRatingOf(b), -1)
          || cmpNum(yearOf(a), yearOf(b), -1) || byTitle(a, b)); break;
      case "my_rating":
        arr.sort((a, b) => cmpNum(myRatingOf(a), myRatingOf(b), -1)
          || cmpNum(avgRatingOf(a), avgRatingOf(b), -1) || byTitle(a, b)); break;
      case "creator":
        arr.sort((a, b) => {
          const ca = String(a.creator || "").trim(), cb = String(b.creator || "").trim();
          if (!ca && cb) return 1;
          if (ca && !cb) return -1;
          return ca.localeCompare(cb, "ko") || byTitle(a, b);
        }); break;
      case "title":
        arr.sort(byTitle); break;
      case "runtime":
        arr.sort((a, b) => cmpNum(runtimeOf(a), runtimeOf(b), 1) || byTitle(a, b)); break;
      default:
        break; // "default": 원래 순서 유지 (Array.sort is stable)
    }
    return arr;
  }
  function viewOf(films) { return sortFilms(filterFilms(films)); }

  /* ---------------- film shelf toolbar ---------------- */
  let toolbarEl = null;
  function chipHTML(facet, value, label, count, active) {
    return `<button type="button" class="ft-chip${active ? " active" : ""}" data-facet="${facet}"
      data-value="${esc(value)}" aria-pressed="${active ? "true" : "false"}">${esc(label)}${
      count != null ? `<span class="ft-n">${count}</span>` : ""}</button>`;
  }
  function ensureToolbar() {
    if (toolbarEl) return toolbarEl;
    toolbarEl = document.createElement("div");
    toolbarEl.id = "filmToolbar";
    toolbarEl.setAttribute("role", "region");
    toolbarEl.setAttribute("aria-label", "영화 필터와 정렬");
    toolbarEl.innerHTML = `
      <div class="ft-top">
        <div class="ft-status" id="ftStatus" role="group" aria-label="상태 필터"></div>
        <label class="ft-sort-wrap"><span>정렬</span>
          <select id="ftSort" aria-label="영화 정렬">
            ${SORT_OPTIONS.map(([v, l]) => `<option value="${v}">${l}</option>`).join("")}
          </select>
        </label>
        <button type="button" class="ft-reset" id="ftReset" hidden>필터 초기화</button>
      </div>
      <div class="ft-facets" id="ftFacets"></div>
      <p class="ft-empty" id="ftEmpty" hidden>조건에 맞는 영화가 없어요.
        <button type="button" id="ftEmptyReset">필터 초기화</button></p>`;
    shelfEl.appendChild(toolbarEl);
    toolbarEl.addEventListener("click", (e) => {
      const chip = e.target.closest(".ft-chip[data-facet]");
      if (chip) {
        const f = chip.dataset.facet;
        const v = chip.dataset.value || "";
        if (f === "status" || f === "genre" || f === "country" || f === "decade" || f === "craft") {
          state[f] = (state[f] === v && v !== "") ? "" : v;
          renderFilmShelf();
          // keep keyboard focus on the same chip after the toolbar re-renders
          const again = toolbarEl.querySelector(`.ft-chip[data-facet="${f}"][data-value="${CSS.escape(v)}"]`);
          if (again) again.focus({ preventScroll: true });
        }
        return;
      }
      if (e.target.closest("#ftReset, #ftEmptyReset")) {
        clearFilters();
        renderFilmShelf();
      }
    });
    const sel = toolbarEl.querySelector("#ftSort");
    sel.value = state.sort;
    sel.addEventListener("change", () => {
      state.sort = sel.value || "default";
      renderFilmShelf();
    });
    return toolbarEl;
  }
  function renderToolbar() {
    if (!toolbarEl) return;
    const films = filmsOf();
    // status chips — only statuses that actually exist in the room (+ 전체)
    const sc = new Map();
    films.forEach((it) => { const s = it.status || ""; sc.set(s, (sc.get(s) || 0) + 1); });
    let stHTML = chipHTML("status", "", "전체", films.length, state.status === "");
    STATUS_ORDER.forEach((s) => {
      const n = sc.get(s) || 0;
      if (n > 0) stHTML += chipHTML("status", s, FILM_STATUS_LABEL[s] || s, n, state.status === s);
    });
    const stEl = toolbarEl.querySelector("#ftStatus");
    if (stEl) stEl.innerHTML = stHTML;

    // facet rows — empty groups and empty chips are hidden
    const genreEntries = sortedFacet(countBy(films, (it) => genresOf(it)), "count");
    const countryEntries = sortedFacet(countBy(films, (it) => countriesOf(it)), "count");
    const decadeEntries = sortedFacet(countBy(films, (it) => { const d = decadeOf(it); return d ? [d] : []; }), "decade");
    const craftEntries = CRAFT_TAGS
      .map((t) => [t, films.filter((it) => activeCraft(it).includes(t)).length])
      .filter(([, n]) => n > 0);
    const facets = [
      ["genre", "장르", genreEntries],
      ["country", "국가", countryEntries],
      ["decade", "시대", decadeEntries],
      ["craft", "영감 태그", craftEntries]
    ];
    const fEl = toolbarEl.querySelector("#ftFacets");
    if (fEl) {
      fEl.innerHTML = facets
        .filter(([, , entries]) => entries.length > 0)
        .map(([key, label, entries]) => `
          <div class="ft-row">
            <span class="ft-label">${label}</span>
            <div class="ft-chips" role="group" aria-label="${label} 필터">
              ${entries.map(([v, n]) => chipHTML(key, v, key === "craft" ? "#" + v : v, n, state[key] === v)).join("")}
            </div>
          </div>`).join("");
    }
    const resetBtn = toolbarEl.querySelector("#ftReset");
    if (resetBtn) resetBtn.hidden = !filtersActive();
    const emptyEl = toolbarEl.querySelector("#ftEmpty");
    if (emptyEl) emptyEl.hidden = !(films.length > 0 && shelfItems.length === 0);
    const sel = toolbarEl.querySelector("#ftSort");
    if (sel && sel.value !== state.sort) sel.value = state.sort;
  }

  /* ---------------- shelf track (film only) ---------------- */
  function updateCount() {
    const cnt = $("#shelfCount");
    if (!cnt) return;
    const total = filmsOf().length, n = shelfItems.length;
    cnt.textContent = total ? (n === total ? `${total}개` : `${n} / ${total}개`) : "";
  }
  function retrack(posIndex) {
    entry = null;
    shelfEl.classList.remove("entering");
    trackEl.classList.remove("entering");
    shelfEl.dataset.cat = "film";
    trackEl.dataset.cat = "film";
    trackEl.innerHTML = shelfItems
      .map((item, i) => `<div class="item film" data-i="${i}" style="--hvar:1">${shelfItemHTML(item, i, "film")}</div>`)
      .join("");
    pos = posIndex != null ? posIndex : 0;
    velocity = 0; animTarget = null; lean = leanVel = press = pressVel = pressTarget = 0;
    lastTickIndex = Math.round(pos); lastCaption = -1;
    const emptyEl = $("#emptyState");
    if (emptyEl) emptyEl.hidden = filmsOf().length > 0;
    updateCount();
    renderToolbar();
    layoutShelf();
    startPhysics();
  }
  function renderFilmShelf() {
    const films = filmsOf();
    films.forEach(syncCraft);
    pruneState(films);
    shelfItems = viewOf(films);
    retrack(0);
  }
  function applyView(list) {
    const films = Array.isArray(list) ? list.slice() : [];
    films.forEach(syncCraft);
    pruneState(films);
    return viewOf(films);
  }
  function onShelfBuilt(cat) {
    if (cat !== "film") return;
    ensureToolbar();
    updateCount();
    renderToolbar();
  }

  /* ---------------- film detail: rich metadata ---------------- */
  function filmMetaHTML(item) {
    const md = mdOf(item);
    const rows = [];
    if (yearOf(item)) rows.push(["개봉", `${yearOf(item)}년`]);
    const rt = runtimeOf(item);
    if (rt) rows.push(["러닝타임", `${rt}분`]);
    const cs = countriesOf(item);
    if (cs.length) rows.push(["국가", cs.join(" · ")]);
    const gs = genresOf(item);
    if (gs.length) rows.push(["장르", gs.join(" · ")]);
    if (md.age_rating) rows.push(["관람가", String(md.age_rating)]);
    const orig = md.original_title ? String(md.original_title).trim() : "";
    if (orig && norm(orig) !== norm(item.title)) rows.push(["원제", orig]);
    const avg = avgRatingOf(item);
    if (avg != null) {
      const cnt = formatCount(md.avg_rating_count)
        || (typeof md.watcha_avg_count === "string" ? md.watcha_avg_count.trim() : "");
      rows.push(["평균 별점", `★ ${avg}${cnt ? ` · ${cnt} 평가` : ""}`]);
    }
    const mine = myRatingOf(item);
    if (mine != null) rows.push(["내 별점", `★ ${mine}`]);
    if (avg == null && mine == null) {
      const exp = num(md.expected_rating);
      if (exp != null) rows.push(["예상 별점", `★ ${exp}`]);
    }
    if (item.status) rows.push(["상태", FILM_STATUS_LABEL[item.status] || item.status]);
    return rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("");
  }

  /* ---------------- film detail: similar vibe ---------------- */
  function similarFor(item) {
    const films = filmsOf();
    films.forEach(syncCraft);
    const myGenres = new Set(genresOf(item));
    const myCountries = new Set(countriesOf(item));
    const myCraft = new Set(activeCraft(item));
    const myDecade = decadeOf(item);
    const myCreator = norm(item.creator);
    const selfKey = itemKey(item);
    const scored = films.filter((it) => itemKey(it) !== selfKey).map((it) => {
      let score = 0;
      const bits = [];
      if (myCreator && norm(it.creator) === myCreator) { score += 6; bits.push([50, "같은 감독"]); }
      const sg = genresOf(it).filter((g) => myGenres.has(g));
      if (sg.length) { score += Math.min(sg.length, 3) * 2; bits.push([20, sg.slice(0, 2).join("·")]); }
      const sc = countriesOf(it).filter((c) => myCountries.has(c));
      if (sc.length) { score += 2; bits.push([10, sc[0]]); }
      const sk = activeCraft(it).filter((t) => myCraft.has(t));
      if (sk.length) { score += 3 * Math.min(sk.length, 2); bits.push([30, "#" + sk[0]]); }
      const d = decadeOf(it);
      if (myDecade && d === myDecade) { score += 1; bits.push([5, d]); }
      return { it, score, bits, avg: avgRatingOf(it) || 0, year: yearOf(it) || 0 };
    });
    scored.sort((a, b) => b.score - a.score || b.avg - a.avg || b.year - a.year || byTitle(a.it, b.it));
    const picked = scored.filter((x) => x.score > 0).slice(0, 5);
    if (picked.length < 3) { // fill to 3 with the best-rated remaining films, if the room has them
      for (const x of scored) {
        if (picked.length >= 3) break;
        if (x.score <= 0 && !picked.includes(x)) picked.push(x);
      }
    }
    return picked.slice(0, 5).map((x) => ({
      item: x.it,
      why: x.bits.sort((a, b) => b[0] - a[0]).slice(0, 3).map((b) => b[1]).join(" · ") || "함께 보기 좋은 작품"
    }));
  }
  function renderSimilar(item) {
    const refs = ensureDetailUI();
    const list = similarFor(item);
    if (!list.length) { refs.similar.hidden = true; return; }
    refs.row.innerHTML = list.map(({ item: it, why }) => `
      <button type="button" class="fs-card" data-key="${esc(itemKey(it))}" aria-label="${esc(it.title)}">
        <span class="fs-poster">${it.imageUrl
          ? `<img src="${esc(it.imageUrl)}" alt="" loading="lazy" decoding="async" draggable="false">` : ""}</span>
        <span class="fs-name">${esc(it.title)}</span>
        <span class="fs-why">${esc(why)}</span>
      </button>`).join("");
    refs.similar.hidden = false;
  }
  function renderCraft(item) {
    const refs = ensureDetailUI();
    const active = new Set(activeCraft(item));
    refs.craft.innerHTML = `
      <div class="fc-top"><span class="fc-label">영감 태그</span><span class="fc-hint">복수 선택 · 이 브라우저에 저장</span></div>
      <div class="fc-chips">${CRAFT_TAGS.map((t) => `<button type="button" class="fc-chip${active.has(t) ? " active" : ""}"
        data-tag="${esc(t)}" aria-pressed="${active.has(t) ? "true" : "false"}">#${esc(t)}</button>`).join("")}</div>`;
  }

  /* ---------------- film detail: prev/next, swipe, keyboard ---------------- */
  let detailRefs = null;
  let lastDetailItem = null;
  function ensureDetailUI() {
    if (detailRefs) return detailRefs;
    const prev = document.createElement("button");
    prev.type = "button"; prev.id = "filmPrev"; prev.className = "film-nav film-nav-prev";
    prev.setAttribute("aria-label", "이전 영화"); prev.textContent = "‹"; prev.hidden = true;
    const next = document.createElement("button");
    next.type = "button"; next.id = "filmNext"; next.className = "film-nav film-nav-next";
    next.setAttribute("aria-label", "다음 영화"); next.textContent = "›"; next.hidden = true;
    const count = document.createElement("span");
    count.id = "filmNavCount"; count.className = "film-nav-count"; count.hidden = true;
    detailEl.appendChild(prev);
    detailEl.appendChild(count);
    detailEl.appendChild(next);

    const info = $("#detailInfo");
    const craft = document.createElement("div");
    craft.id = "filmCraft"; craft.className = "film-craft"; craft.hidden = true;
    const similar = document.createElement("div");
    similar.id = "filmSimilar"; similar.className = "film-similar"; similar.hidden = true;
    similar.setAttribute("aria-label", "비슷한 결 영화");
    similar.innerHTML = `<div class="fs-head"><span class="fs-title">비슷한 결</span><span class="fs-sub">Similar Vibe</span></div>
      <div class="fs-row" id="fsRow"></div>`;
    if (info) { info.appendChild(craft); info.appendChild(similar); }

    // long synopsis: clamp by default, expand on demand (film only)
    const synMore = document.createElement("button");
    synMore.type = "button"; synMore.id = "filmSynMore"; synMore.className = "film-syn-more";
    synMore.textContent = "줄거리 더 보기"; synMore.hidden = true;
    const syn = $("#dSynopsis");
    if (syn && syn.parentNode) syn.parentNode.insertBefore(synMore, syn.nextSibling);
    synMore.addEventListener("click", (e) => {
      e.stopPropagation();
      if (!syn) return;
      const expanded = syn.classList.toggle("is-clamped") === false;
      synMore.textContent = expanded ? "줄거리 접기" : "줄거리 더 보기";
      synMore.setAttribute("aria-expanded", String(expanded));
    });

    prev.addEventListener("click", (e) => { e.stopPropagation(); goFilm(-1); });
    next.addEventListener("click", (e) => { e.stopPropagation(); goFilm(1); });
    craft.addEventListener("click", (e) => {
      const btn = e.target.closest(".fc-chip[data-tag]");
      if (!btn) return;
      const it = detailState && detailState.item;
      if (!it || it.category !== "film") return;
      toggleCraft(it, btn.dataset.tag);
      renderCraft(it);
      renderSimilar(it);
      hapticTick(5);
    });
    similar.addEventListener("click", (e) => {
      const card = e.target.closest(".fs-card[data-key]");
      if (!card) return;
      const key = card.dataset.key;
      const target = filmsOf().find((it) => itemKey(it) === key);
      if (target) switchToFilm(target);
    });

    detailRefs = { prev, next, count, craft, similar, row: similar.querySelector("#fsRow"), info, synMore };
    return detailRefs;
  }
  function updateNav(idx) {
    const refs = ensureDetailUI();
    const n = shelfItems.length;
    refs.prev.disabled = idx <= 0;
    refs.next.disabled = idx < 0 || idx >= n - 1;
    refs.count.textContent = idx >= 0 ? `${idx + 1} / ${n}` : `${n}`;
  }
  function preloadNeighbors(idx) {
    if (idx < 0) return;
    [idx - 1, idx + 1].forEach((i) => {
      const it = shelfItems[i];
      if (it && it.imageUrl) { const im = new Image(); im.src = it.imageUrl; }
    });
  }
  function onDetailOpen(item) {
    const refs = ensureDetailUI();
    const isFilm = !!(item && item.category === "film");
    lastDetailItem = isFilm ? item : null;
    if (!isFilm) {
      refs.prev.hidden = true; refs.next.hidden = true; refs.count.hidden = true;
      refs.craft.hidden = true; refs.similar.hidden = true;
      refs.synMore.hidden = true;
      const dSyn = $("#dSynopsis");
      if (dSyn) dSyn.classList.remove("is-clamped");
      const dTags = $("#dTags");
      if (dTags) dTags.hidden = false; // app.js re-rendered #dTags for the other rooms
      return;
    }
    const idx = shelfItems.indexOf(item);
    const dSyn = $("#dSynopsis");
    if (dSyn) dSyn.classList.remove("is-clamped");
    const synLen = (dSyn && !dSyn.hidden) ? dSyn.textContent.trim().length : 0;
    const clampSyn = synLen > 200;
    if (dSyn && clampSyn) dSyn.classList.add("is-clamped");
    refs.synMore.hidden = !clampSyn;
    refs.synMore.textContent = "줄거리 더 보기";
    refs.synMore.setAttribute("aria-expanded", "false");
    const dMeta = $("#dMeta");
    if (dMeta) dMeta.innerHTML = filmMetaHTML(item);
    const dTags = $("#dTags");
    if (dTags) { // craft tags get their own interactive row below
      const plain = (item.tags || []).filter((t) => !CRAFT_TAGS.includes(t));
      dTags.innerHTML = plain.map((t) => `<span>${esc(t)}</span>`).join("");
      dTags.hidden = plain.length === 0;
    }
    const img = $("#detailImg");
    if (img) img.draggable = false;
    const infoEl = $("#detailInfo");
    if (infoEl) infoEl.scrollTop = 0; // each film starts from the top of its info column
    refs.prev.hidden = false; refs.next.hidden = false; refs.count.hidden = false;
    refs.craft.hidden = false; refs.similar.hidden = false;
    renderCraft(item);
    renderSimilar(item);
    updateNav(idx);
    preloadNeighbors(idx);
  }
  function onDetailClose() {
    detailEl.classList.remove("film-swap");
    if (currentCat !== "film") return;
    const prevItem = lastDetailItem;
    const films = filmsOf();
    films.forEach(syncCraft);
    pruneState(films);
    const view = viewOf(films);
    const unchanged = view.length === shelfItems.length && view.every((it, i) => it === shelfItems[i]);
    if (unchanged) {
      updateCount();
      renderToolbar();
      return;
    }
    const keep = prevItem ? Math.max(0, view.indexOf(prevItem)) : 0;
    shelfItems = view;
    retrack(keep);
  }
  function switchToFilm(target) {
    if (!target) return;
    let idx = shelfItems.indexOf(target);
    if (idx < 0) { // related film is outside the active filter — clear filters so shelf stays in sync
      clearFilters();
      const films = filmsOf();
      films.forEach(syncCraft);
      shelfItems = viewOf(films);
      idx = shelfItems.indexOf(target);
      if (idx < 0) return;
      retrack(idx);
    } else {
      pos = idx; velocity = 0; animTarget = null; lastCaption = -1;
      if (!shelfEl.hidden) layoutShelf();
    }
    openDetail(target);
    detailEl.classList.remove("film-swap");
    void detailEl.offsetWidth; // restart swap animation
    detailEl.classList.add("film-swap");
    hapticTick(4);
  }
  function goFilm(delta) {
    const cur = detailState && detailState.item;
    if (!cur || cur.category !== "film") return;
    const idx = shelfItems.indexOf(cur);
    if (idx < 0) return;
    const n = idx + delta;
    if (n < 0 || n >= shelfItems.length) return;
    switchToFilm(shelfItems[n]);
  }

  /* ---------------- gesture + keyboard wiring ---------------- */
  (function initFilmSwipe() {
    let active = false, pid = null, sx = 0, sy = 0, st = 0;
    detailEl.addEventListener("pointerdown", (e) => {
      if (!detailRefs || detailEl.hidden || detailEl.dataset.cat !== "film") return;
      if (e.pointerType === "mouse" && e.button !== 0) return;
      if (e.target.closest && e.target.closest("button, a, input, select, textarea, .detail-actions, .fs-row, .fc-chips")) return;
      active = true; pid = e.pointerId; sx = e.clientX; sy = e.clientY; st = performance.now();
    });
    detailEl.addEventListener("pointerup", (e) => {
      if (!active || e.pointerId !== pid) return;
      active = false;
      if (detailEl.hidden || detailEl.dataset.cat !== "film") return;
      const dx = e.clientX - sx, dy = e.clientY - sy;
      if (performance.now() - st > 900) return;
      if (Math.abs(dx) < 56 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
      goFilm(dx < 0 ? 1 : -1);
    });
    detailEl.addEventListener("pointercancel", () => { active = false; });
    detailEl.addEventListener("dragstart", (e) => { // keep mouse drags as swipes, not text/image drags
      if (detailEl.dataset.cat === "film") e.preventDefault();
    });
  })();

  document.addEventListener("keydown", (e) => {
    const inbox = $("#inboxModal");
    if (inbox && !inbox.hidden) return;
    if (!detailRefs || detailEl.hidden || detailEl.dataset.cat !== "film") return;
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    const t = e.target;
    if (t && t.closest && t.closest("input, select, textarea")) return;
    if (e.key === "ArrowLeft") { e.preventDefault(); e.stopPropagation(); goFilm(-1); }
    else if (e.key === "ArrowRight") { e.preventDefault(); e.stopPropagation(); goFilm(1); }
  }, true);

  window.FilmEnhance = {
    applyView,
    onShelfBuilt,
    onDetailOpen,
    onDetailClose,
    _state: state,
    _similarFor: similarFor,
    _CRAFT_TAGS: CRAFT_TAGS
  };
})();
