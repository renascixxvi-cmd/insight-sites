/* 공간 미감 연습실 — 탭 전환과 저장 */
window.SP = window.SP || {};
(function () {
  const KEY = 'space-practice-v1';
  const TABS = ['layout', 'color', 'quiz'];

  function show(tab) {
    if (!TABS.includes(tab)) tab = 'layout';
    document.body.dataset.tab = tab;
    document.querySelectorAll('.view').forEach(v => v.classList.toggle('on', v.id === 'v-' + tab));
    document.querySelectorAll('.tab').forEach(b => b.setAttribute('aria-selected', b.dataset.t === tab));
    if (tab === 'layout') SP.layout.render();
    if (tab === 'color') SP.color.render();
  }

  function snapshot() {
    const L = SP.layout.st, C = SP.color.st;
    return { scen: L.scen, plan: L.plan, alts: L.alts, notes: L.notes, layouts: L.layouts, rooms: L.rooms, showPaths: L.showPaths, color: C.s, act: C.act };
  }
  function restore(d) {
    if (!d || typeof d !== 'object') return;
    const L = SP.layout.st, C = SP.color.st;
    const okItem = it => it && SP.DEF[it.k] && isFinite(it.x) && isFinite(it.y) && [0, 90, 180, 270].includes(it.rot) && ['w', 'd', 'h'].every(k => it[k] === undefined || (isFinite(it[k]) && it[k] >= 1 && it[k] <= 600));
    SP.SCEN.forEach(s => {
      const id = s.id;
      if (d.plan && ['A', 'B', 'C'].includes(d.plan[id])) L.plan[id] = d.plan[id];
      const n = d.notes && d.notes[id];
      if (n) L.notes[id] = { c: String(n.c || ''), w: String(n.w || ''), s: String(n.s || '') };
      const alts = d.alts && d.alts[id];
      if (alts) ['A', 'B', 'C'].forEach(p => {
        const v = alts[p];
        if (v && Array.isArray(v.l)) (L.alts[id] || (L.alts[id] = {}))[p] = { l: v.l.filter(okItem), r: v.r && v.r.W >= 200 && v.r.H >= 200 && Array.isArray(v.r.doors) && v.r.doors.length && Array.isArray(v.r.wins) && (v.r.v === undefined || SP.shape.valid(v.r.v)) ? v.r : null };
      });
    });
    if (d.layouts && typeof d.layouts === 'object') {
      Object.keys(d.layouts).forEach(k => {
        if (Array.isArray(d.layouts[k])) L.layouts[k] = d.layouts[k].filter(okItem);
      });
    }
    if (d.rooms && typeof d.rooms === 'object') {
      const num = (v, a, b) => typeof v === 'number' && isFinite(v) && v >= a && v <= b;
      const op = o => o && ['t', 'b', 'l', 'r'].includes(o.wall) && num(o.at, 0, 1300) && num(o.w, 20, 500);
      SP.SCEN.forEach(s => {
        const r = d.rooms[s.id];
        if (!r || !num(r.W, 200, 1200) || !num(r.H, 200, 1200) || !Array.isArray(r.doors) || !r.doors.length || !r.doors.every(op) || !Array.isArray(r.wins) || !r.wins.every(op)) return;
        const room = { W: r.W, H: r.H, doors: r.doors.map(o => ({ wall: o.wall, at: o.at, w: o.w })), wins: r.wins.map(o => ({ wall: o.wall, at: o.at, w: o.w })) };
        if (SP.shape.valid(r.v)) room.v = r.v.map(p => Object.assign({ x: p.x, y: p.y }, p.r ? { r: p.r } : {}, p.b ? { b: p.b } : {}));
        if (r.notch && ['tl', 'tr', 'bl', 'br'].includes(r.notch.c) && num(r.notch.w, 50, 1200) && num(r.notch.h, 50, 1200)) room.notch = { c: r.notch.c, w: r.notch.w, h: r.notch.h };
        if (Array.isArray(r.fx) && r.fx.length === s.fixed.length && r.fx.every(f => f && num(f.x, 0, 1300) && num(f.y, 0, 1300) && [0, 90, 180, 270].includes(f.rot))) room.fx = r.fx.map(f => ({ x: f.x, y: f.y, rot: f.rot }));
        L.rooms[s.id] = room;
      });
    }
    if (Number.isInteger(d.scen) && d.scen >= 0 && d.scen < SP.SCEN.length) L.scen = d.scen;
    if (typeof d.showPaths === 'boolean') L.showPaths = d.showPaths;
    if (d.color && typeof d.color === 'object') {
      const ok = v => typeof v === 'string' && (/^#[0-9a-f]{6}$/i.test(v) || v === 'same');
      Object.keys(C.s).forEach(k => {
        const v = d.color[k];
        if (k === 'accentOn') { if (typeof v === 'boolean') C.s[k] = v; }
        else if (k === 'pattern') { if (SP.PATTERNS.some(p => p[0] === v)) C.s[k] = v; }
        else if (k === 'floorType') { if (SP.FLOORS.some(p => p[0] === v)) C.s[k] = v; }
        else if (ok(v)) C.s[k] = v;
      });
    }
    if (SP.SURF.some(x => x[0] === d.act)) C.act = d.act;
  }

  let ready = false, t = 0;
  SP.save = function () {
    if (!ready) return;
    clearTimeout(t);
    t = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(snapshot())); } catch (e) { /* 저장 불가 환경 */ } }, 300);
  };

  function start(hot) {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { saved = null; }
    restore(saved);
    if (hot && Object.keys(hot).length) restore(hot);
    SP.layout.init();
    SP.color.init();
    SP.quiz.init();
    document.querySelectorAll('.tab').forEach(b => b.addEventListener('click', () => { location.hash = b.dataset.t; show(b.dataset.t); }));
    addEventListener('hashchange', () => show(location.hash.slice(1)));
    ready = true;
    show(location.hash.slice(1));
    window.claude && window.claude.hot && window.claude.hot.snapshot && window.claude.hot.snapshot(snapshot);
  }

  const h = window.claude && window.claude.hot;
  const boot = () => (h && h.ready) ? h.ready(d => start(d || {})) : start((h && h.data) || {});
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
