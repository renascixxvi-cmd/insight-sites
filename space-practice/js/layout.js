/* 공간 미감 연습실 — 가구 배치 연습
   평면 그리기, 끌어서 옮기기, 통로 폭·간격 평가를 맡아요. */
window.SP = window.SP || {};
(function () {
  const M = 60;      // 방 바깥 여백(cm)
  const G = 10;      // 동선 계산 격자(cm)
  const CH = 50;     // 의자 깊이(cm)

  /* ---------- 기하 ---------- */
  function rotPt(x, y, r) {
    if (r === 90) return [-y, x];
    if (r === 180) return [-x, -y];
    if (r === 270) return [y, -x];
    return [x, y];
  }
  function wrect(it, l, t, r, b) {
    const a = rotPt(l, t, it.rot), c = rotPt(r, b, it.rot);
    return { x0: it.x + Math.min(a[0], c[0]), y0: it.y + Math.min(a[1], c[1]), x1: it.x + Math.max(a[0], c[0]), y1: it.y + Math.max(a[1], c[1]) };
  }
  function ext(def) {
    let l = -def.w / 2, r = def.w / 2, t = -def.d / 2, b = def.d / 2;
    if (def.chairs === 'both') { t -= CH; b += CH; }
    else if (def.chairs === 'front') { b += CH; }
    else if (def.chairs === 'round') { t -= 45; b += 45; l -= 45; r += 45; }
    return { l, t, r, b };
  }
  // 치수를 바꾼 가구는 그 값을 써요
  const def = it => it.w || it.d ? Object.assign({}, SP.DEF[it.k], { w: it.w || SP.DEF[it.k].w, d: it.d || SP.DEF[it.k].d }) : SP.DEF[it.k];
  function hard(it) { const e = ext(def(it)); return wrect(it, e.l, e.t, e.r, e.b); }
  function body(it) { const d = def(it); return wrect(it, -d.w / 2, -d.d / 2, d.w / 2, d.d / 2); }
  const overlap = (a, b) => a.x0 < b.x1 - 1 && a.x1 > b.x0 + 1 && a.y0 < b.y1 - 1 && a.y1 > b.y0 + 1;
  function rdist(px, py, r) {
    const dx = Math.max(r.x0 - px, 0, px - r.x1), dy = Math.max(r.y0 - py, 0, py - r.y1);
    return Math.hypot(dx, dy);
  }
  function rgap(a, b) {
    const dx = Math.max(a.x0 - b.x1, b.x0 - a.x1, 0), dy = Math.max(a.y0 - b.y1, b.y0 - a.y1, 0);
    return Math.hypot(dx, dy);
  }
  function segDist(px, py, ax, ay, bx, by) {
    const vx = bx - ax, vy = by - ay, L = vx * vx + vy * vy;
    let t = L ? ((px - ax) * vx + (py - ay) * vy) / L : 0;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (ax + t * vx), py - (ay + t * vy));
  }
  function wpt(it, x, y) { const p = rotPt(x, y, it.rot); return [it.x + p[0], it.y + p[1]]; }

  /* 벽에서 문 구간을 뺀 선분들 */
  function wallSegs(sc, wall, a0, a1) {
    let segs = [[a0, a1]];
    sc.doors.filter(d => d.wall === wall).forEach(d => {
      const s = d.at - d.w / 2, e = d.at + d.w / 2;
      segs = segs.flatMap(([p, q]) => {
        const r = [];
        if (s > p) r.push([p, Math.min(q, s)]);
        if (e < q) r.push([Math.max(p, e), q]);
        return r;
      });
    });
    return segs.filter(([p, q]) => q > p);
  }
  function wallRects(sc, th) {
    const W = sc.W, H = sc.H, R = [];
    wallSegs(sc, 't', -th, W + th).forEach(([p, q]) => R.push({ x0: p, y0: -th, x1: q, y1: 0 }));
    wallSegs(sc, 'b', -th, W + th).forEach(([p, q]) => R.push({ x0: p, y0: H, x1: q, y1: H + th }));
    wallSegs(sc, 'l', -th, H + th).forEach(([p, q]) => R.push({ x0: -th, y0: p, x1: 0, y1: q }));
    wallSegs(sc, 'r', -th, H + th).forEach(([p, q]) => R.push({ x0: W, y0: p, x1: W + th, y1: q }));
    return R;
  }
  // 문·창이 놓이는 벽 좌표(문 폭 중 방 안쪽 값)
  function wallPos(sc, o) {
    const E = SP.shape.edgeAt, v = [E(sc, o.wall, o.at - o.w / 2 + 2), E(sc, o.wall, o.at + o.w / 2 - 2)];
    return o.wall === 't' || o.wall === 'l' ? Math.max(...v) : Math.min(...v);
  }
  function doorSwing(sc, d) {
    const s = d.at - d.w / 2, e = d.at + d.w / 2, c = wallPos(sc, d);
    if (d.wall === 'b') return { x0: s, y0: c - d.w, x1: e, y1: c };
    if (d.wall === 't') return { x0: s, y0: c, x1: e, y1: c + d.w };
    if (d.wall === 'l') return { x0: c, y0: s, x1: c + d.w, y1: e };
    return { x0: c - d.w, y0: s, x1: c, y1: e };
  }
  function doorIn(sc, d) {
    const c = SP.shape.edgeAt(sc, d.wall, d.at);
    return d.wall === 'b' || d.wall === 't' ? [d.at, c] : [c, d.at];
  }
  function winZone(sc, w) {
    const s = w.at - w.w / 2, e = w.at + w.w / 2, z = 40, c = wallPos(sc, w);
    if (w.wall === 't') return { x0: s, y0: c, x1: e, y1: c + z };
    if (w.wall === 'b') return { x0: s, y0: c - z, x1: e, y1: c };
    if (w.wall === 'l') return { x0: c, y0: s, x1: c + z, y1: e };
    return { x0: c - z, y0: s, x1: c, y1: e };
  }

  /* ㄱ자 모양: 한 모서리를 막은 부분 */
  function notchRect(sc) {
    const n = sc.notch; if (!n) return null;
    const w = Math.min(n.w, sc.W - 100), h = Math.min(n.h, sc.H - 100);
    const x0 = n.c[1] === 'l' ? 0 : sc.W - w, y0 = n.c[0] === 't' ? 0 : sc.H - h;
    return { x0, y0, x1: x0 + w, y1: y0 + h };
  }

  /* 가구 한쪽 면 앞에 비어 있는 깊이(cm) */
  function freeDepth(sc, all, it, side, ignore) {
    const d = def(it), hw = d.w / 2, hd = d.d / 2, others = all.filter(o => o !== it && !def(o).floor && !(ignore || []).includes(def(o).kind));
    const max = 200;
    for (let k = 5; k <= max; k += 5) {
      let r;
      if (side === 'front') r = wrect(it, -hw, hd, hw, hd + k);
      else if (side === 'back') r = wrect(it, -hw, -hd - k, hw, -hd);
      else if (side === 'left') r = wrect(it, -hw - k, -hd + 50, -hw, hd);
      else r = wrect(it, hw, -hd + 50, hw + k, hd);
      if (!SP.shape.fits(sc, r)) return k - 5;
      for (const o of others) if (overlap(r, hard(o))) return k - 5;
    }
    return max;
  }

  /* ---------- 동선(가장 넓은 길) ---------- */
  function widestPaths(sc, all) {
    const W = sc.W, H = sc.H;
    const nx = Math.ceil((W + 2 * M) / G), ny = Math.ceil((H + 2 * M) / G), n = nx * ny;
    const obs = all.filter(o => !def(o).floor).map(hard);
    const poly = SP.shape.outline(sc), walls = SP.shape.segments(sc).filter(g => g.op !== 'door');
    // 문 바깥으로 이어지는 통로
    const outs = sc.doors.map(d => {
      const s = d.at - d.w / 2, e = d.at + d.w / 2, c = wallPos(sc, d);
      if (d.wall === 'b') return { x0: s, y0: c - 5, x1: e, y1: H + M };
      if (d.wall === 't') return { x0: s, y0: -M, x1: e, y1: c + 5 };
      if (d.wall === 'l') return { x0: -M, y0: s, x1: c + 5, y1: e };
      return { x0: c - 5, y0: s, x1: W + M, y1: e };
    });
    const cx = i => -M + G / 2 + (i % nx) * G, cy = i => -M + G / 2 + Math.floor(i / nx) * G;
    const cap = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = cx(i), y = cy(i);
      let m = 250;
      const within = SP.shape.inside(poly, x, y);
      if (!within && !outs.some(r => rdist(x, y, r) === 0)) { cap[i] = 0; continue; }
      for (const g of walls) { const v = segDist(x, y, g.a[0], g.a[1], g.b[0], g.b[1]); if (v < m) m = v; }
      for (const r of obs) { const v = rdist(x, y, r); if (v < m) { m = v; if (!m) break; } }
      cap[i] = m;
    }
    const d0 = sc.doors[0];
    let sx, sy;
    if (d0.wall === 'b') { sx = d0.at; sy = H + M - 5; }
    else if (d0.wall === 't') { sx = d0.at; sy = -M + 5; }
    else if (d0.wall === 'l') { sx = -M + 5; sy = d0.at; }
    else { sx = W + M - 5; sy = d0.at; }
    const si = Math.min(ny - 1, Math.max(0, Math.floor((sy + M) / G))) * nx + Math.min(nx - 1, Math.max(0, Math.floor((sx + M) / G)));
    const best = new Float32Array(n).fill(-1), par = new Int32Array(n).fill(-1);
    // 최대 힙
    const hv = [], hi = [];
    const push = (v, i) => {
      hv.push(v); hi.push(i); let c = hv.length - 1;
      while (c > 0) { const p = (c - 1) >> 1; if (hv[p] >= hv[c]) break; [hv[p], hv[c]] = [hv[c], hv[p]]; [hi[p], hi[c]] = [hi[c], hi[p]]; c = p; }
    };
    const pop = () => {
      const v = hv[0], i = hi[0], lv = hv.pop(), li = hi.pop();
      if (hv.length) {
        hv[0] = lv; hi[0] = li; let c = 0;
        for (;;) {
          const l = 2 * c + 1, r = l + 1; let m = c;
          if (l < hv.length && hv[l] > hv[m]) m = l;
          if (r < hv.length && hv[r] > hv[m]) m = r;
          if (m === c) break;
          [hv[m], hv[c]] = [hv[c], hv[m]]; [hi[m], hi[c]] = [hi[c], hi[m]]; c = m;
        }
      }
      return [v, i];
    };
    best[si] = cap[si]; push(best[si], si);
    const done = new Uint8Array(n);
    while (hv.length) {
      const [v, i] = pop();
      if (done[i]) continue; done[i] = 1;
      if (v < 15) continue;
      const x = i % nx, y = (i / nx) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const X = x + dx, Y = y + dy;
        if (X < 0 || Y < 0 || X >= nx || Y >= ny) continue;
        const j = Y * nx + X, nv = Math.min(v, cap[j]);
        if (nv > best[j]) { best[j] = nv; par[j] = i; push(nv, j); }
      }
    }
    // 그 폭이 지나가는 칸만으로 가장 짧은 길을 찾고, 곧게 펴요
    function shortPath(ti, thr) {
      const ok = i => cap[i] >= thr - 0.01;
      const dist = new Float32Array(n).fill(Infinity), pr = new Int32Array(n).fill(-1), fin = new Uint8Array(n);
      const qv = [], qi = [];
      const qpush = (v, i) => { qv.push(v); qi.push(i); let c = qv.length - 1; while (c > 0) { const p = (c - 1) >> 1; if (qv[p] <= qv[c]) break; [qv[p], qv[c]] = [qv[c], qv[p]]; [qi[p], qi[c]] = [qi[c], qi[p]]; c = p; } };
      const qpop = () => { const v = qv[0], i = qi[0], lv = qv.pop(), li = qi.pop(); if (qv.length) { qv[0] = lv; qi[0] = li; let c = 0; for (;;) { const l = 2 * c + 1, r = l + 1; let m = c; if (l < qv.length && qv[l] < qv[m]) m = l; if (r < qv.length && qv[r] < qv[m]) m = r; if (m === c) break; [qv[m], qv[c]] = [qv[c], qv[m]]; [qi[m], qi[c]] = [qi[c], qi[m]]; c = m; } } return [v, i]; };
      dist[si] = 0; qpush(0, si);
      while (qv.length) {
        const [v, i] = qpop();
        if (fin[i]) continue; fin[i] = 1;
        if (i === ti) break;
        const x = i % nx, y = (i / nx) | 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const X = x + dx, Y = y + dy;
          if (X < 0 || Y < 0 || X >= nx || Y >= ny) continue;
          const j = Y * nx + X;
          if (!ok(j)) continue;
          const nv = v + (dx && dy ? 1.414 : 1);
          if (nv < dist[j]) { dist[j] = nv; pr[j] = i; qpush(nv, j); }
        }
      }
      if (!fin[ti]) return [];
      const cells = []; for (let c = ti; c >= 0; c = pr[c]) cells.push(c);
      const see = (a, b) => { // a→b 직선 위 칸이 모두 그 폭을 지나가는지
        const ax = a % nx, ay = (a / nx) | 0, bx = b % nx, by = (b / nx) | 0, st = Math.max(Math.abs(bx - ax), Math.abs(by - ay)) * 2 || 1;
        for (let k = 1; k < st; k++) { const X = Math.round(ax + (bx - ax) * k / st), Y = Math.round(ay + (by - ay) * k / st); if (!ok(Y * nx + X)) return false; }
        return true;
      };
      const keep = [cells[0]];
      let i = 0;
      while (i < cells.length - 1) { let j = cells.length - 1; while (j > i + 1 && !see(cells[i], cells[j])) j--; keep.push(cells[j]); i = j; }
      const pts = keep.map(c => [cx(c), cy(c)]);
      // 방 안쪽만 그려요 (문턱에서 시작)
      const inside = pts.filter(q => q[0] >= 0 && q[1] >= 0 && q[0] <= W && q[1] <= H);
      inside.push(doorIn(sc, d0));
      return inside;
    }
    // 가구별 목표 영역
    const res = [];
    all.forEach(it => {
      const d = def(it);
      if (!d.access) return;
      let segs;
      const hw = d.w / 2, hd = d.d / 2;
      if (d.access === 'front') {
        const a = wpt(it, -hw, hd), b = wpt(it, hw, hd); segs = [[a, b]];
      } else if (d.access === 'sides') {
        segs = [[wpt(it, -hw, -hd + 50), wpt(it, -hw, hd)], [wpt(it, hw, -hd + 50), wpt(it, hw, hd)]];
      } else {
        const r = hard(it);
        segs = [[[r.x0, r.y0], [r.x1, r.y0]], [[r.x1, r.y0], [r.x1, r.y1]], [[r.x1, r.y1], [r.x0, r.y1]], [[r.x0, r.y1], [r.x0, r.y0]]];
      }
      // 목표 영역 안에서 가장 넓게 닿는 폭(bv)을 찾고, 그 폭으로 닿는 칸 중 가구에 가장 가까운 칸을 끝점으로
      const cand = [];
      let bv = -1, bi = -1;
      for (let i = 0; i < n; i++) {
        if (best[i] < 15) continue;
        const x = cx(i), y = cy(i);
        if (x < 0 || y < 0 || x > W || y > H) continue;
        let m = 1e9, sc2 = 1e9;
        for (const s of segs) {
          const dd = segDist(x, y, s[0][0], s[0][1], s[1][0], s[1][1]);
          if (dd < m) m = dd;
          sc2 = Math.min(sc2, dd + 0.3 * Math.hypot(x - (s[0][0] + s[1][0]) / 2, y - (s[0][1] + s[1][1]) / 2));
        }
        if (m <= 70) { cand.push([i, sc2]); if (best[i] > bv) bv = best[i]; }
      }
      let bm = 1e9;
      cand.forEach(([i, m]) => { if (best[i] >= bv - 0.01 && m < bm) { bm = m; bi = i; } });
      res.push({ it, w: bv < 0 ? 0 : Math.round(bv * 2), pts: bi >= 0 ? shortPath(bi, bv) : [] });
    });
    return res;
  }

  /* ---------- 평가 ---------- */
  function evaluate(sc, items) {
    const fixed = sc.fixed.map(f => Object.assign({ fixed: 1 }, f));
    const all = fixed.concat(items);
    const out = { err: [], warn: [], good: [], paths: [], bad: new Set(), seats: 0 };
    const E = (t, it) => { out.err.push({ t, it }); if (it) out.bad.add(it); };
    const Wn = (t, it) => out.warn.push({ t, it });
    const Gd = (t, it) => out.good.push({ t, it });
    const nm = it => def(it).n;

    // 필수 가구
    sc.req.forEach(([kind, label]) => {
      if (!all.some(it => def(it).kind === kind)) E(`${label}이(가) 아직 없어요. 이 공간에 꼭 필요해요.`);
    });
    // 방 밖, 겹침, 문
    const solid = all.filter(it => !def(it).floor);
    solid.forEach(it => {
      if (!SP.shape.fits(sc, hard(it))) E(`${nm(it)}이(가) 벽 밖으로 나가 있어요.`, it);
    });
    for (let i = 0; i < solid.length; i++) for (let j = i + 1; j < solid.length; j++) {
      if (overlap(hard(solid[i]), hard(solid[j]))) { E(`${nm(solid[i])}와(과) ${nm(solid[j])}이(가) 겹쳐요.`, solid[i]); out.bad.add(solid[j]); }
    }
    sc.doors.forEach(d => {
      const z = doorSwing(sc, d);
      solid.forEach(it => { if (overlap(hard(it), z)) E(`${nm(it)}이(가) 문이 열리는 자리를 막아요.`, it); });
    });
    // 창 앞 키 큰 가구
    sc.wins.forEach(w => {
      const z = winZone(sc, w);
      solid.forEach(it => { if (def(it).tall && overlap(body(it), z)) Wn(`${nm(it)}처럼 키 큰 가구가 창을 가려 빛이 줄어요.`, it); });
    });
    // 앞 여유
    const why = { storage: '문을 열고 서 있기 편해요', desk: '의자를 빼고 앉기 편해요', kitchen: '요리하며 뒤로 물러서기 편해요', counter: '손님이 줄 서고 주문하기 편해요' };
    all.forEach(it => {
      const d = def(it);
      if (!d.front) return;
      const f = freeDepth(sc, all, it, 'front');
      if (f < d.front * 0.5) E(`${nm(it)} 앞이 ${f}cm뿐이에요. ${d.front}cm는 비워야 ${why[d.kind] || '쓰기 편해요'}.`, it);
      else if (f < d.front) Wn(`${nm(it)} 앞 여유가 ${f}cm예요. ${d.front}cm면 ${why[d.kind] || '쓰기 편해요'}.`, it);
      else if (['kitchen', 'counter', 'storage'].includes(d.kind) && !out.good.some(g => g.it && def(g.it).kind === d.kind)) Gd(`${nm(it)} 앞에 ${d.front}cm 이상 비어 있어요.`, it);
      if (d.back) {
        const b = freeDepth(sc, all, it, 'back');
        if (b < d.back) Wn(`${nm(it)} 뒤 작업 공간이 ${b}cm예요. 직원이 움직이려면 ${d.back}~100cm가 필요해요.`, it);
        else Gd(`${nm(it)} 뒤에 작업 공간 ${Math.min(b, 150)}cm가 있어요.`, it);
      }
    });
    // 침대
    if (sc.rules.includes('bed')) all.filter(it => def(it).kind === 'bed').forEach(it => {
      const d = def(it);
      const dir = rotPt(0, -1, it.rot), hp = wpt(it, 0, -d.d / 2);
      const side = dir[1] < 0 ? 't' : dir[1] > 0 ? 'b' : dir[0] < 0 ? 'l' : 'r';
      const horiz = side === 't' || side === 'b';
      const wd = Math.abs((horiz ? hp[1] : hp[0]) - SP.shape.edgeAt(sc, side, horiz ? hp[0] : hp[1]));
      if (wd > 15) Wn('침대 머리가 벽에 붙어 있지 않아요. 머리 쪽을 벽에 대면 안정감이 생기고 협탁도 두기 좋아요.', it);
      else Gd('침대 머리가 벽에 붙어 있어요.', it);
      const L = freeDepth(sc, all, it, 'left', ['side']), R = freeDepth(sc, all, it, 'right', ['side']);
      const mx = Math.max(L, R);
      if (mx < 40) E(`침대 옆에 오르내릴 자리가 ${mx}cm뿐이에요. 한쪽은 60cm 이상 비워요.`, it);
      else if (mx < 60) Wn(`침대 옆 여유가 ${mx}cm예요. 60cm면 편하게 오르내려요.`, it);
      else Gd(`침대 옆에 ${Math.min(mx, 200)}cm 통로가 있어요.`, it);
      if (it.k === 'bedQ' && Math.min(L, R) < 45) Wn('퀸 침대는 두 사람이 쓰기 쉬워요. 양쪽 모두 45cm 이상이면 서로 넘어가지 않아도 돼요.', it);
    });
    // 원룸: 현관과 침대 거리
    if (sc.rules.includes('doorBed')) {
      const bed = all.find(it => def(it).kind === 'bed');
      if (bed) {
        const [dx, dy] = doorIn(sc, sc.doors[0]);
        const dist = Math.hypot(bed.x - dx, bed.y - dy);
        if (dist < 250) Wn('침대가 현관에서 가까워요. 잠자리는 문에서 먼 안쪽에 두면 더 아늑해요.', bed);
        else Gd('잠자리가 현관에서 먼 안쪽에 있어요.', bed);
      }
    }
    // 거실
    if (sc.rules.includes('living')) {
      const sofa = all.find(it => def(it).kind === 'sofa'), tv = all.find(it => def(it).kind === 'tv'), ct = all.find(it => def(it).kind === 'ctable');
      if (sofa && tv) {
        const sp = wpt(sofa, 0, def(sofa).d / 2), tp = wpt(tv, 0, def(tv).d / 2);
        const sd = rotPt(0, 1, sofa.rot), td = rotPt(0, 1, tv.rot);
        const vx = tp[0] - sp[0], vy = tp[1] - sp[1], L = Math.hypot(vx, vy) || 1;
        const face = (sd[0] * vx + sd[1] * vy) / L > 0.7 && (td[0] * -vx + td[1] * -vy) / L > 0.7;
        if (!face) Wn('소파와 TV가 서로 정면으로 마주 보지 않아요. 회전해서 마주 보게 해 봐요.', sofa);
        const dist = Math.round(L);
        if (dist < 200) Wn(`소파와 TV 사이가 ${dist}cm로 가까워요. 2~3.8m가 보기 편해요.`, sofa);
        else if (dist > 380) Wn(`소파와 TV 사이가 ${dist}cm로 멀어요. 2~3.8m가 보기 편해요.`, sofa);
        else if (face) Gd(`소파와 TV가 마주 보고, 거리 ${(dist / 100).toFixed(1)}m로 보기 편해요.`, sofa);
      }
      if (sofa && ct) {
        const sd = rotPt(0, 1, sofa.rot);
        const inFront = (sd[0] * (ct.x - sofa.x) + sd[1] * (ct.y - sofa.y)) > 0;
        const g = Math.round(rgap(body(sofa), body(ct)));
        if (!inFront) Wn('커피테이블이 소파 앞에 있지 않아요.', ct);
        else if (g < 30 || g > 55) Wn(`소파와 커피테이블 사이가 ${g}cm예요. 30~50cm가 손이 닿고 다리도 편해요.`, ct);
        else Gd(`커피테이블이 소파에서 ${g}cm, 손이 닿는 거리예요.`, ct);
      }
    }
    // 좌석
    out.seats = all.reduce((s, it) => s + (def(it).seats || 0), 0);
    if (sc.seatsMin) {
      if (out.seats < sc.seatsMin) Wn(`좌석이 ${out.seats}석이에요. 목표는 ${sc.seatsMin}석 이상이에요.`);
      else Gd(`좌석 ${out.seats}석으로 목표 ${sc.seatsMin}석을 넘었어요.`);
    }
    // 동선
    if (!out.err.length || out.err.every(e => !e.it)) {
      out.paths = widestPaths(sc, all);
      const shop = sc.type === 'shop', ok = Math.min(shop ? 90 : 75, sc.doors[0].w - 15);
      let fine = 0;
      out.paths.forEach(p => {
        const name = nm(p.it);
        p.st = p.w < 60 ? 'bad' : p.w < ok ? 'warn' : 'good';
        if (p.w < 60) E(`입구에서 ${name}까지 지나갈 길이 막혔어요. 통로는 최소 60cm가 필요해요.`, p.it);
        else if (p.w < ok) Wn(`${name}까지 가장 좁은 곳이 ${p.w}cm예요. ${shop ? '손님·서빙 통로는 90cm' : '생활 동선은 75~90cm'}면 편해요.`, p.it);
        else fine++;
      });
      if (out.paths.length && fine === out.paths.length) Gd(`입구에서 모든 가구까지 ${ok}cm 이상 통로로 닿아요.`);
    } else {
      Wn('겹치거나 막힌 곳을 먼저 고치면 동선을 계산해 드려요.');
    }
    out.score = Math.max(0, 100 - 15 * out.err.length - 6 * out.warn.length);
    return out;
  }

  /* ---------- 그리기 ---------- */
  const FILL = { bed: 'f-bed', side: 'f-wood', storage: 'f-wood', desk: 'f-wood', sofa: 'f-soft', chair: 'f-soft', ctable: 'f-wood', tv: 'f-dark', rug: 'f-rug', plant: 'f-plant', lamp: 'f-lamp', art: 'f-dark', pedestal: 'f-bed', bench: 'f-wood', kitchen: 'f-fix', table: 'f-wood', counter: 'f-dark' };

  function itemSVG(it, sel, bad, idx) {
    const d = def(it), w = d.w, h = d.d, x = -w / 2, y = -h / 2;
    let s = '';
    const cls = `${FILL[d.kind] || 'f-wood'}${it.fixed ? ' f-fixed' : ''}`;
    // 의자
    if (d.chairs) {
      const ch = (cx, cy, rot) => `<rect class="chair" x="${cx - 20}" y="${cy - 20}" width="40" height="40" rx="8" transform="rotate(${rot} ${cx} ${cy})"/>`;
      if (d.chairs === 'round') { [[0, -h / 2 - 25], [w / 2 + 25, 0], [0, h / 2 + 25], [-w / 2 - 25, 0]].forEach(p => s += ch(p[0], p[1], 0)); }
      else {
        const per = d.chairs === 'both' ? d.seats / 2 : d.seats;
        for (let i = 0; i < per; i++) {
          const cx = x + (w / per) * (i + 0.5);
          s += ch(cx, h / 2 + 25, 0);
          if (d.chairs === 'both') s += ch(cx, -h / 2 - 25, 0);
        }
      }
    }
    if (d.chairs === 'round') s += `<circle class="body ${cls}" r="${w / 2}"/>`;
    else if (d.kind === 'plant' || d.kind === 'lamp') s += `<circle class="body ${cls}" r="${w / 2}"/><circle class="leaf" r="${w / 4}"/>`;
    else s += `<rect class="body ${cls}" x="${x}" y="${y}" width="${w}" height="${h}" rx="${d.kind === 'rug' ? 2 : 5}"/>`;
    // 디테일
    if (d.kind === 'bed') {
      const pw = it.k === 'bedQ' ? 2 : 1, gap = 8, pwid = (w - gap * (pw + 1)) / pw;
      for (let i = 0; i < pw; i++) s += `<rect class="pillow" x="${x + gap + i * (pwid + gap)}" y="${y + 8}" width="${pwid}" height="30" rx="8"/>`;
      s += `<line class="det" x1="${x}" y1="${y + 70}" x2="${x + w}" y2="${y + 70}"/>`;
    } else if (d.kind === 'sofa' || d.kind === 'chair') {
      s += `<rect class="det-f" x="${x}" y="${y}" width="${w}" height="22" rx="5"/><rect class="det-f" x="${x}" y="${y}" width="16" height="${h}" rx="5"/><rect class="det-f" x="${x + w - 16}" y="${y}" width="16" height="${h}" rx="5"/>`;
    } else if (d.kind === 'storage' || d.kind === 'kitchen' || d.kind === 'counter') {
      s += `<line class="front" x1="${x + 4}" y1="${h / 2 - 3}" x2="${x + w - 4}" y2="${h / 2 - 3}"/>`;
      if (it.k === 'sink') s += `<rect class="det" x="${-30}" y="${y + 12}" width="60" height="${h - 26}" rx="6"/>`;
    } else if (d.kind === 'tv') {
      s += `<line class="front" x1="${x + 20}" y1="${h / 2 - 3}" x2="${x + w - 20}" y2="${h / 2 - 3}"/>`;
    } else if (d.kind === 'desk') {
      s += `<circle class="chair" cx="0" cy="${h / 2 + 30}" r="20"/>`;
    } else if (d.kind === 'rug') {
      s += `<rect class="det" x="${x + 8}" y="${y + 8}" width="${w - 16}" height="${h - 16}" rx="2"/>`;
    }
    const c = sel ? ' sel' : bad ? ' bad' : '';
    return `<g class="item${c}${it.fixed ? ' fixed' : ''}" data-i="${idx}" transform="translate(${it.x} ${it.y}) rotate(${it.rot})">${s}</g>`;
  }

  function planSVG(sc, items, opt) {
    const W = sc.W, H = sc.H, th = 14;
    const vb = `${-M} ${-M} ${W + 2 * M} ${H + 2 * M}`;
    const fs = opt.fs || 14;
    const poly = SP.shape.outline(sc), path = 'M' + poly.map(p => p.join(' ')).join('L') + 'Z';
    const clip = 'clip' + (opt.handles ? 'e' : 'v') + (opt.id || '');
    let s = `<clipPath id="${clip}"><path d="${path}"/></clipPath><path class="floor" d="${path}"/><g clip-path="url(#${clip})">`;
    for (let x = 50; x < W; x += 50) s += `<line class="${x % 100 ? 'g1' : 'g2'}" x1="${x}" y1="0" x2="${x}" y2="${H}"/>`;
    for (let y = 50; y < H; y += 50) s += `<line class="${y % 100 ? 'g1' : 'g2'}" x1="0" y1="${y}" x2="${W}" y2="${y}"/>`;
    s += '</g>';
    // 선택한 가구의 앞 여유 표시
    if (opt.sel) {
      const d = def(opt.sel);
      if (d.front) {
        const z = wrect(opt.sel, -d.w / 2, d.d / 2, d.w / 2, d.d / 2 + d.front);
        s += `<rect class="zone" x="${z.x0}" y="${z.y0}" width="${z.x1 - z.x0}" height="${z.y1 - z.y0}"/>`;
      }
    }
    // 문 열리는 자리
    sc.doors.forEach(d => {
      const z = doorSwing(sc, d), a = d.at - d.w / 2, b = d.at + d.w / 2;
      let p;
      const c = wallPos(sc, d);
      if (d.wall === 'b') p = `M${a} ${c} L${a} ${c - d.w} A${d.w} ${d.w} 0 0 1 ${b} ${c}`;
      else if (d.wall === 't') p = `M${a} ${c} L${a} ${c + d.w} A${d.w} ${d.w} 0 0 0 ${b} ${c}`;
      else if (d.wall === 'l') p = `M${c} ${a} L${c + d.w} ${a} A${d.w} ${d.w} 0 0 1 ${c} ${b}`;
      else p = `M${c} ${a} L${c - d.w} ${a} A${d.w} ${d.w} 0 0 0 ${c} ${b}`;
      s += `<rect class="swing" x="${z.x0}" y="${z.y0}" width="${z.x1 - z.x0}" height="${z.y1 - z.y0}"/><path class="door" d="${p}"/>`;
      const [tx, ty] = doorIn(sc, d);
      const off = d.wall === 'b' ? [0, 38] : d.wall === 't' ? [0, -26] : d.wall === 'l' ? [-34, 5] : [34, 5];
      s += `<text class="lab mute" x="${tx + off[0]}" y="${ty + off[1]}" font-size="${fs}" text-anchor="middle">입구</text>`;
    });
    // 가구
    const order = items.map((it, i) => [it, i]).sort((a, b) => (def(b[0]).floor || 0) - (def(a[0]).floor || 0));
    const fixed = sc.fixed.map(f => Object.assign({ fixed: 1 }, f));
    fixed.forEach((f, i) => s += itemSVG(f, false, false, 'f' + i));
    order.forEach(([it, i]) => s += itemSVG(it, opt.sel === it, opt.bad && opt.bad.has(it), i));
    // 동선
    if (opt.paths) opt.paths.forEach(p => {
      if (p.pts.length < 2) return;
      s += `<polyline class="path p-${p.st}" points="${p.pts.map(q => q.join(',')).join(' ')}"/>`;
      const e = p.pts[0];
      s += `<circle class="pdot p-${p.st}" cx="${e[0]}" cy="${e[1]}" r="${fs * 0.45}"/>`;
    });
    // 벽·창: 외곽선을 따라 바깥으로 두께를 줘요
    const segs = SP.shape.segments(sc), N = segs.length;
    const off = (p, n1, n2) => { const k = th / Math.max(0.35, 1 + n1[0] * n2[0] + n1[1] * n2[1]); return [p[0] + (n1[0] + n2[0]) * k, p[1] + (n1[1] + n2[1]) * k]; };
    segs.forEach((g, i) => {
      if (g.op === 'door') return;
      const q = [g.a, g.b, off(g.b, g.n, segs[(i + 1) % N].n), off(g.a, segs[(i + N - 1) % N].n, g.n)];
      s += `<polygon class="${g.op === 'win' ? 'win' : 'wall'}" points="${q.map(p => p.join(',')).join(' ')}"/>`;
      if (g.op === 'win') s += `<line class="winl" x1="${g.a[0] + g.n[0] * th / 2}" y1="${g.a[1] + g.n[1] * th / 2}" x2="${g.b[0] + g.n[0] * th / 2}" y2="${g.b[1] + g.n[1] * th / 2}"/>`;
    });
    // 이름표 (회전하지 않게 따로)
    fixed.concat(items).forEach(it => {
      const d = def(it);
      if (d.kind === 'plant' || d.kind === 'lamp' || d.kind === 'side' || d.floor) return;
      const b = body(it), bw = b.x1 - b.x0;
      const f = Math.min(fs, bw / (d.n.length * 0.95));
      if (f < fs * 0.55) return;
      s += `<text class="lab" x="${it.x}" y="${it.y + f * 0.35}" font-size="${f}" text-anchor="middle">${d.n}</text>`;
    });
    s += `<text class="lab mute" x="${W / 2}" y="${-th - 14}" font-size="${fs}" text-anchor="middle">${(W / 100).toFixed(1)} m</text>`;
    s += `<text class="lab mute" x="${-th - 14}" y="${H / 2}" font-size="${fs}" text-anchor="middle" transform="rotate(-90 ${-th - 14} ${H / 2})">${(H / 100).toFixed(1)} m</text>`;
    // 고른 가구에서 네 벽까지 거리
    if (opt.sel) {
      const b = body(opt.sel), mx = (b.x0 + b.x1) / 2, my = (b.y0 + b.y1) / 2;
      const E = SP.shape.edgeAt;
      [[E(sc, 'l', my), my, b.x0, my], [b.x1, my, E(sc, 'r', my), my], [mx, E(sc, 't', mx), mx, b.y0], [mx, b.y1, mx, E(sc, 'b', mx)]].forEach(([x0, y0, x1, y1]) => {
        const len = Math.round(Math.abs(x1 - x0) + Math.abs(y1 - y0));
        if (len < 5) return;
        s += `<line class="dimline" x1="${x0}" y1="${y0}" x2="${x1}" y2="${y1}"/><text class="lab dimtx" x="${(x0 + x1) / 2}" y="${(y0 + y1) / 2 - 4}" font-size="${fs}" text-anchor="middle">${len}cm</text>`;
      });
    }
    // 끌어서 바꾸는 손잡이
    if (opt.handles) {
      const u = fs / 12; // 화면의 1px
      const bar = (h, x, y, vert) => {
        const w = (vert ? 10 : 46) * u, hh = (vert ? 46 : 10) * u;
        s += `<g class="hd ${vert ? 'ew' : 'ns'}" data-h="${h}"><rect class="hit" x="${x - (vert ? 15 : 30) * u}" y="${y - (vert ? 30 : 15) * u}" width="${(vert ? 30 : 60) * u}" height="${(vert ? 60 : 30) * u}"/><rect class="grip" x="${x - w / 2}" y="${y - hh / 2}" width="${w}" height="${hh}" rx="${5 * u}"/></g>`;
      };
      // 문·창과 겹치지 않는 자리를 골라요
      const free = (wall, len) => {
        const ops = sc.doors.concat(sc.wins).filter(o => o.wall === wall);
        return [0.5, 0.18, 0.82, 0.32, 0.68, 0.08, 0.92].map(t => t * len).find(p => ops.every(o => Math.abs(p - o.at) > o.w / 2 + 28 * u)) || len * 0.08;
      };
      if (!sc.v) {
        bar('wl', 0, free('l', H), true); bar('wr', W, free('r', H), true);
        bar('wt', free('t', W), 0, false); bar('wb', free('b', W), H, false);
      }
      const op = (o, h) => {
        const p = doorIn(sc, { wall: o.wall, at: o.at });
        s += `<g class="hd mv" data-h="${h}"><circle class="hit" cx="${p[0]}" cy="${p[1]}" r="${18 * u}"/><circle class="knob" cx="${p[0]}" cy="${p[1]}" r="${8 * u}"/></g>`;
      };
      sc.doors.forEach((o, i) => op(o, 'd' + i));
      sc.wins.forEach((o, i) => op(o, 'w' + i));
      const nr = notchRect(sc);
      const corner = (h, x, y) => { s += `<g class="hd mv" data-h="${h}"><circle class="hit" cx="${x}" cy="${y}" r="${20 * u}"/><rect class="grip" x="${x - 8 * u}" y="${y - 8 * u}" width="${16 * u}" height="${16 * u}" rx="${3 * u}"/></g>`; };
      if (sc.v) {
        const v = sc.v, n = v.length;
        v.forEach((p, i) => {
          const q = v[(i + 1) % n], L = Math.hypot(q.x - p.x, q.y - p.y) || 1, nx = (q.y - p.y) / L, ny = -(q.x - p.x) / L, b = p.b || 0;
          const at = t => [p.x + (q.x - p.x) * t + nx * 4 * t * (1 - t) * b, p.y + (q.y - p.y) * t + ny * 4 * t * (1 - t) * b];
          const m = at(0.5);
          s += `<g class="hd mv curve" data-h="e${i}"><circle class="hit" cx="${m[0]}" cy="${m[1]}" r="${14 * u}"/><circle class="bend" cx="${m[0]}" cy="${m[1]}" r="${7 * u}"/></g>`;
          if (L > 100) { const a = at(0.25); s += `<g class="hd add" data-h="a${i}"><circle class="hit" cx="${a[0]}" cy="${a[1]}" r="${12 * u}"/><circle class="plus" cx="${a[0]}" cy="${a[1]}" r="${8 * u}"/><path class="plusl" d="M${a[0] - 5 * u} ${a[1]}h${10 * u}M${a[0]} ${a[1] - 5 * u}v${10 * u}"/></g>`; }
        });
        v.forEach((p, i) => { corner('v' + i, p.x, p.y); });
      }
      else [['tl', 0, 0], ['tr', W, 0], ['bl', 0, H], ['br', W, H]].forEach(([c, x, y]) => {
        if (nr && sc.notch.c === c) corner('c' + c, c[1] === 'l' ? nr.x1 : nr.x0, c[0] === 't' ? nr.y1 : nr.y0);
        else corner('c' + c, x, y);
      });
    }
    return { vb, body: s };
  }

  /* ---------- 화면 ---------- */
  const st = { scen: 0, layouts: {}, rooms: {}, sel: -1, showPaths: true, example: false, view3d: false, undo: {}, last: null, plan: {}, alts: {}, notes: {} };
  let svg, drag = null;

  // 사용자가 바꾼 크기·구조를 덮어쓴 공간
  function scenFor(i, useBase) {
    const b = SP.SCEN[i], r = st.rooms[b.id];
    if (useBase || !r) return b;
    const s = Object.assign({}, b, r);
    if (r.v) delete s.notch;
    s.fixed = b.fixed.map((f, n) => {
      const o = Object.assign({}, f, f.ax === 'r' ? { x: s.W - (b.W - f.x) } : {}, r.fx && r.fx[n] ? r.fx[n] : {});
      const q = hard(o);
      if (q.x1 > s.W) o.x -= q.x1 - s.W; if (q.y1 > s.H) o.y -= q.y1 - s.H;
      pushIn(s, o);
      return o;
    });
    return s;
  }
  // 방 밖으로 나간 가구는 가운데 쪽으로 조금씩 데려와요
  function pushIn(s, it) {
    if (def(it).floor) return;
    const p = SP.shape.outline(s), cx = p.reduce((a, q) => a + q[0], 0) / p.length, cy = p.reduce((a, q) => a + q[1], 0) / p.length;
    for (let i = 0; i < 150 && !SP.shape.fits(s, hard(it), 0.5); i++) {
      const dx = cx - it.x, dy = cy - it.y, L = Math.hypot(dx, dy);
      if (L < 5) break;
      it.x = Math.round((it.x + dx / L * 5) * 10) / 10; it.y = Math.round((it.y + dy / L * 5) * 10) / 10;
    }
  }
  const sc = () => scenFor(st.scen, st.example);
  const items = () => st.example ? SP.SCEN[st.scen].example : (st.layouts[sc().id] || (st.layouts[sc().id] = []));
  const clone = a => a.map(o => Object.assign({}, o));
  const snap = () => ({ l: clone(items()), r: st.rooms[sc().id] ? JSON.parse(JSON.stringify(st.rooms[sc().id])) : null });
  function pushUndo(v) {
    const k = sc().id, u = st.undo[k] || (st.undo[k] = []);
    u.push(v || snap()); if (u.length > 40) u.shift();
  }
  function undo() {
    const k = sc().id, u = st.undo[k];
    if (!u || !u.length) return;
    const v = u.pop();
    st.layouts[k] = v.l;
    if (v.r) st.rooms[k] = v.r; else delete st.rooms[k];
    st.sel = -1; reKey = ''; render(true);
  }
  // 지금 공간을 바꿀 수 있는 사본으로 만들어요
  function ensureRoom() {
    const s = sc();
    return st.rooms[s.id] || (st.rooms[s.id] = JSON.parse(JSON.stringify(Object.assign({ W: s.W, H: s.H, doors: s.doors, wins: s.wins }, s.notch ? { notch: s.notch } : {}, s.v ? { v: s.v } : {}))));
  }
  // 예시를 보다가 끌면 내 배치로 가져와서 이어서 고쳐요
  function adoptExample() {
    const b = SP.SCEN[st.scen];
    st.example = false;
    pushUndo();
    st.layouts[b.id] = clone(b.example);
    delete st.rooms[b.id];
    reKey = '';
  }

  function fontSize() {
    const s = sc(), w = svg.clientWidth || 600, h = svg.clientHeight || 500;
    const scale = Math.min(w / (s.W + 2 * M), h / (s.H + 2 * M));
    return 12 / scale;
  }

  function render(recalc) {
    const s = sc(), list = items(), selIt = st.example ? null : list[st.sel] || null;
    if (recalc || !st.last) st.last = evaluate(s, list);
    const ev = st.last;
    const v3 = document.getElementById('v3d');
    svg.toggleAttribute('hidden', !!st.view3d); v3.hidden = !st.view3d;
    if (st.view3d) { if (!drag && SP.three && document.body.dataset.tab === 'layout') SP.three.show(v3, { sc: s, items: list, colors: SP.color.st.s, bg: getComputedStyle(v3).backgroundColor, drag: drag3d, example: st.example }); }
    else {
      const r = planSVG(s, list, { sel: selIt, bad: ev.bad, paths: st.showPaths && !drag ? ev.paths : null, fs: drag && drag.fs ? drag.fs : fontSize(), handles: !st.example });
      // 벽을 끄는 동안에는 화면 배율을 고정해서 손을 그대로 따라오게 해요
      svg.setAttribute('viewBox', drag && drag.vb ? `${drag.vb[0] + (drag.side.includes('l') ? s.W - drag.W : 0)} ${drag.vb[1] + (drag.side.includes('t') ? s.H - drag.H : 0)} ${drag.vb[2]} ${drag.vb[3]}` : r.vb);
      svg.innerHTML = r.body;
    }
    const m2 = SP.shape.area(s) / 10000;
    renderShape(s);
    document.getElementById('areaInfo').textContent = `${(s.W / 100).toFixed(1)} × ${(s.H / 100).toFixed(1)}m · 면적 ${m2.toFixed(1)}㎡ (약 ${(m2 / 3.3058).toFixed(1)}평)`;
    if (!drag) { renderSide(ev); SP.save && SP.save(); }
  }

  function renderSide(ev) {
    const s = sc();
    renderRoomEdit();
    document.getElementById('scenBrief').textContent = s.brief;
    document.getElementById('scenGoal').textContent = s.goal;
    document.getElementById('lib').innerHTML = s.lib.map(k => {
      const d = SP.DEF[k];
      return `<button type="button" class="libbtn" data-k="${k}" ${st.example ? 'disabled' : ''}><b>${d.n}</b><span>${d.w}×${d.d}</span></button>`;
    }).join('');
    const scEl = document.getElementById('score');
    const blank = !s.req.length && !items().length;
    scEl.textContent = blank ? '–' : ev.score;
    document.getElementById('verdict').textContent = st.example ? '예시 배치예요' : blank ? '가구를 놓아 보세요' : ev.score >= 90 ? '아주 좋아요' : ev.score >= 75 ? '좋아요. 조금만 다듬어 봐요' : ev.score >= 50 ? '고칠 곳이 몇 군데 있어요' : '다시 배치해 봐요';
    document.getElementById('meter').style.width = ev.score + '%';
    const li = (arr, cls) => arr.map(m => `<li class="${cls}" ${m.it && !m.it.fixed && !st.example ? `data-sel="${items().indexOf(m.it)}"` : ''}>${m.t}</li>`).join('');
    document.getElementById('fix').innerHTML = li(ev.err, 'err') + li(ev.warn, 'warn') || '<li class="none">고칠 점이 없어요.</li>';
    document.getElementById('goodList').innerHTML = li(ev.good, 'good') || '<li class="none">가구를 놓으면 잘한 점이 여기에 나와요.</li>';
    document.getElementById('seatInfo').textContent = s.seatsMin ? `좌석 ${ev.seats} / ${s.seatsMin}석` : '';
    document.getElementById('princ').innerHTML = s.principles.map(p => `<li>${p}</li>`).join('');
    const ex = document.getElementById('exWhy');
    ex.hidden = !st.example;
    ex.innerHTML = st.example ? '<h3>이 배치가 좋은 이유</h3><ul>' + s.why.map(w => `<li>${w}</li>`).join('') + '</ul>' : '';
    document.getElementById('exBtn').textContent = st.example ? '내 배치로 돌아가기' : '좋은 예시 보기';
    document.getElementById('exBtn').setAttribute('aria-pressed', st.example);
    document.getElementById('pathBtn').setAttribute('aria-pressed', st.showPaths);
    document.getElementById('pathBtn').disabled = st.view3d;
    document.getElementById('v3dBtn').setAttribute('aria-pressed', st.view3d);
    document.getElementById('v3dBtn').textContent = st.view3d ? '평면으로' : '3D로 보기';
    document.getElementById('hint2d').hidden = st.view3d;
    document.getElementById('hint3d').hidden = !st.view3d;
    const cur = st.plan[s.id] || 'A';
    document.querySelectorAll('[data-plan]').forEach(b => { b.setAttribute('aria-pressed', b.dataset.plan === cur); b.disabled = st.example; });
    const note = st.notes[s.id] || {};
    ['c', 'w', 's'].forEach(k => { const e = document.getElementById('note-' + k); if (document.activeElement !== e) e.value = note[k] || ''; });
    const selIt = st.example ? null : items()[st.sel];
    const sp = document.getElementById('selPanel');
    if (selIt) {
      const d = def(selIt);
      sp.hidden = false;
      document.getElementById('selName').textContent = d.n;
      [['iw', d.w], ['id', d.d], ['ih', selIt.h || SP.defH(selIt.k)]].forEach(([id, v]) => { const e = document.getElementById(id); if (document.activeElement !== e) e.value = v; });
    } else sp.hidden = true;
    document.querySelectorAll('.scen').forEach((b, i) => b.setAttribute('aria-pressed', i === st.scen));
    ['undoBtn', 'resetBtn'].forEach(id => document.getElementById(id).disabled = st.example);
  }

  function svgPt(e) {
    const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY;
    const m = svg.getScreenCTM(); if (!m) return [0, 0];
    const q = p.matrixTransform(m.inverse()); return [q.x, q.y];
  }
  function clampSnap(it) {
    const s = sc();
    it.x = Math.round(it.x / 5) * 5; it.y = Math.round(it.y / 5) * 5;
    let r = hard(it);
    if (r.x0 < 0) it.x -= r.x0; if (r.y0 < 0) it.y -= r.y0;
    r = hard(it);
    if (r.x1 > s.W) it.x -= r.x1 - s.W; if (r.y1 > s.H) it.y -= r.y1 - s.H;
    r = hard(it);
    if (r.x0 < 12) it.x -= r.x0; else if (s.W - r.x1 < 12) it.x += s.W - r.x1;
    if (r.y0 < 12) it.y -= r.y0; else if (s.H - r.y1 < 12) it.y += s.H - r.y1;
    pushIn(s, it);
  }

  function addItem(k) {
    if (st.example) return;
    pushUndo();
    const s = sc(), list = items(), it = { k, x: s.W / 2, y: s.H / 2, rot: 0 };
    const all = s.fixed.map(f => Object.assign({ fixed: 1 }, f)).concat(list).filter(o => !def(o).floor);
    if (!def(it).floor) {
      outer: for (let y = 40; y < s.H; y += 20) for (let x = 40; x < s.W; x += 20) {
        it.x = x; it.y = y; const r = hard(it);
        if (!SP.shape.fits(s, r)) continue;
        if (!all.some(o => overlap(r, hard(o)))) break outer;
        it.x = s.W / 2; it.y = s.H / 2;
      }
    }
    clampSnap(it);
    list.push(it); st.sel = list.length - 1; render(true);
  }
  function rotateSel() { const it = items()[st.sel]; if (!it || st.example) return; pushUndo(); it.rot = (it.rot + 90) % 360; clampSnap(it); render(true); }
  function delSel() { if (st.example || !items()[st.sel]) return; pushUndo(); items().splice(st.sel, 1); st.sel = -1; render(true); }
  function dupSel() { const it = items()[st.sel]; if (!it || st.example) return; addItem(it.k); const n = items()[st.sel]; n.rot = it.rot; ['w', 'd', 'h'].forEach(k => { if (it[k]) n[k] = it[k]; }); clampSnap(n); render(true); }

  /* ---------- 공간 크기·구조 바꾸기 ---------- */
  const WALLN = [['t', '위'], ['b', '아래'], ['l', '왼쪽'], ['r', '오른쪽']];
  const NOTCH = [['', '네모(없음)'], ['tl', '왼쪽 위'], ['tr', '오른쪽 위'], ['bl', '왼쪽 아래'], ['br', '오른쪽 아래']];
  let reKey = '';
  const wallLen = (s, w) => (w === 't' || w === 'b') ? s.W : s.H;
  const pct = (s, o) => { const L = wallLen(s, o.wall) - o.w; return L > 0 ? Math.round((o.at - o.w / 2) / L * 100) : 50; };
  const opts = (arr, v) => arr.map(([k, n]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${n}</option>`).join('');
  function renderRoomEdit() {
    const box = document.getElementById('roomEdit'), s = sc();
    const key = s.id + st.example + JSON.stringify(st.rooms[s.id] || 0);
    if (key === reKey) return;
    reKey = key;
    const d = s.doors[0], w = s.wins[0], n = s.notch || { c: '', w: 200, h: 200 };
    const rng = (id, min, max, step, v, unit) => `<input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${v}"><output id="${id}o">${v}${unit}</output>`;
    box.innerHTML = `<fieldset class="${s.v ? 'free' : ''}" ${st.example ? 'disabled' : ''}>
      ${st.example ? '<p class="note">예시는 원래 크기로 보여요. 내 배치로 돌아가면 바꿀 수 있어요.</p>' : ''}
      <label>가로 ${rng('reW', 200, 1200, 10, s.W, 'cm')}</label>
      <label>세로 ${rng('reH', 200, 1200, 10, s.H, 'cm')}</label>
      <label>문 벽 <select id="reDW">${opts(WALLN, d.wall)}</select></label>
      <label>문 위치 ${rng('reD', 0, 100, 1, pct(s, d), '%')}</label>
      <label>창 벽 <select id="reWW">${opts([['', '창 없음']].concat(WALLN), w ? w.wall : '')}</select></label>
      <label>창 위치 ${rng('reWp', 0, 100, 1, w ? pct(s, w) : 50, '%')}</label>
      <label>창 폭 ${rng('reWs', 60, 400, 10, w ? w.w : 150, 'cm')}</label>
      <label>모양 <select id="reN">${opts(NOTCH, n.c)}</select></label>
      <label>꺾인 폭 ${rng('reNW', 50, Math.max(60, s.W - 100), 10, Math.min(n.w, s.W - 100), 'cm')}</label>
      <label>꺾인 깊이 ${rng('reNH', 50, Math.max(60, s.H - 100), 10, Math.min(n.h, s.H - 100), 'cm')}</label>
      <button type="button" id="reReset" class="ghost">원래 크기·구조로</button>
    </fieldset>`;
  }
  /* ---------- 자유 모양 ---------- */
  let vsel = -1;
  // 점들이 (0,0)에서 시작하게 맞추고, 문·창·가구도 같이 옮겨요
  function normalize(r, list, fx) {
    let o = SP.shape.outline(r);
    const x0 = Math.min(...o.map(p => p[0]), ...r.v.map(p => p.x)), y0 = Math.min(...o.map(p => p[1]), ...r.v.map(p => p.y));
    r.v.forEach(p => { p.x = Math.round(p.x - x0); p.y = Math.round(p.y - y0); });
    o = SP.shape.outline(r);
    r.W = Math.round(Math.max(...o.map(p => p[0]))); r.H = Math.round(Math.max(...o.map(p => p[1])));
    r.doors.concat(r.wins).forEach(q => { q.at -= (q.wall === 't' || q.wall === 'b') ? x0 : y0; });
    list.forEach(it => { it.x -= x0; it.y -= y0; });
    (fx || []).forEach(f => { f.x -= x0; f.y -= y0; });
    fitOpenings(r);
  }
  const okShape = r => r.W >= 200 && r.W <= 1200 && r.H >= 200 && r.H <= 1200 && !SP.shape.crosses(r) && SP.shape.area(r) >= 30000;
  // 지금 모양을 바꾸고 한 번에 되돌릴 수 있게 저장해요
  function editShape(change) {
    if (st.example) return;
    const before = snap(), s = sc(), r = JSON.parse(JSON.stringify(ensureRoom()));
    if (!r.v) r.v = SP.shape.base(s).map(p => Object.assign({}, p));
    delete r.notch;
    const list = clone(items()), fx = s.fixed.map(f => ({ x: f.x, y: f.y, rot: f.rot }));
    change(r);
    normalize(r, list, fx);
    if (!okShape(r)) { if (before.r) st.rooms[s.id] = before.r; else delete st.rooms[s.id]; flash('벽이 꼬이거나 너무 작아져서 바꾸지 않았어요.'); reKey = ''; render(false); return; }
    if (fx.length) r.fx = fx;
    st.rooms[s.id] = r; st.layouts[s.id] = list;
    items().forEach(clampSnap);
    pushUndo(before); reKey = ''; render(true);
  }
  function flash(t) { const e = document.getElementById('shapeMsg'); e.textContent = t; setTimeout(() => { if (e.textContent === t) e.textContent = ''; }, 3000); }
  function renderShape(s) {
    const box = document.getElementById('shapeBox');
    box.hidden = st.example || st.view3d;
    const free = !!s.v;
    document.getElementById('freeBtn').setAttribute('aria-pressed', free);
    if (vsel >= (s.v || []).length) vsel = -1;
    const rad = document.getElementById('radAll');
    if (document.activeElement !== rad) rad.value = Math.max(0, ...(s.v || []).map(p => Math.min(p.r || 0, 200)));
    document.getElementById('radAllO').textContent = rad.value + 'cm';
    const one = document.getElementById('vtx');
    one.hidden = !free || vsel < 0;
    if (!one.hidden) {
      const e = document.getElementById('radOne');
      if (document.activeElement !== e) e.value = Math.min(s.v[vsel].r || 0, 300);
      document.getElementById('radOneO').textContent = e.value + 'cm';
      document.getElementById('vDel').disabled = s.v.length <= 3;
    }
  }
  // 슬라이더를 끄는 동안은 한 번의 되돌리기로 묶어요
  let radBefore = null;
  function setRadius(value, idx) {
    if (st.example) return;
    const s = sc();
    if (!radBefore) radBefore = snap();
    const r = ensureRoom();
    if (!r.v) r.v = SP.shape.base(s).map(p => Object.assign({}, p));
    delete r.notch;
    r.v.forEach((p, i) => { if (idx < 0 || i === idx) { p.r = +value; if (+value) { delete p.b; delete r.v[(i + r.v.length - 1) % r.v.length].b; } } });
    reKey = ''; render(true);
  }
  function endRadius() {
    if (!radBefore) return;
    items().forEach(clampSnap);
    pushUndo(radBefore); radBefore = null; render(true);
  }
  function initShape() {
    document.getElementById('freeBtn').onclick = () => {
      if (sc().v) { vsel = -1; editShape(r => { r.v = SP.shape.PRESETS[0][2](r.W, r.H); }); }
      else editShape(() => {});
    };
    const pre = document.getElementById('presetsShape');
    pre.innerHTML = SP.shape.PRESETS.map(p => `<button type="button" data-shape="${p[0]}">${p[1]}</button>`).join('');
    pre.onclick = e => { const b = e.target.closest('[data-shape]'); if (!b) return; vsel = -1; const p = SP.shape.PRESETS.find(x => x[0] === b.dataset.shape); editShape(r => { r.v = p[2](r.W, r.H); }); };
    const all = document.getElementById('radAll'), one = document.getElementById('radOne');
    all.oninput = () => setRadius(all.value, -1); all.onchange = endRadius;
    one.oninput = () => setRadius(one.value, vsel); one.onchange = endRadius;
    document.getElementById('vDel').onclick = () => { const i = vsel; vsel = -1; editShape(r => { if (r.v.length > 3) { r.v.splice(i, 1); delete r.v[(i + r.v.length - 1) % r.v.length].b; } }); };
  }

  function readRoom() {
    const base = SP.SCEN[st.scen], v = id => document.getElementById(id);
    const W = +v('reW').value, H = +v('reH').value;
    const place = (wall, p, width) => { const L = (wall === 't' || wall === 'b') ? W : H, ww = Math.min(width, L - 20); return { wall, w: ww, at: Math.round(ww / 2 + (L - ww) * p / 100) }; };
    const door = place(v('reDW').value, +v('reD').value, base.doors[0].w);
    const wins = [];
    if (v('reWW').value) wins.push(place(v('reWW').value, +v('reWp').value, +v('reWs').value));
    sc().wins.slice(1).forEach(o => { const L = (o.wall === 't' || o.wall === 'b') ? W : H; if (L > o.w + 20) wins.push(Object.assign({}, o, { at: Math.min(Math.max(o.at, o.w / 2), L - o.w / 2) })); });
    const room = { W, H, doors: [door], wins };
    const cur = sc();
    if (cur.v) {
      const kx = W / cur.W, ky = H / cur.H;
      room.v = cur.v.map(p => Object.assign({}, p, { x: Math.round(p.x * kx), y: Math.round(p.y * ky) }));
    } else if (v('reN').value) room.notch = { c: v('reN').value, w: +v('reNW').value, h: +v('reNH').value };
    if (st.rooms[base.id] && st.rooms[base.id].fx) room.fx = st.rooms[base.id].fx;
    st.rooms[base.id] = room;
  }
  let reTimer = 0;
  function onRoomInput(e) {
    if (!e.target.closest('#roomEdit')) return;
    if (e.target.id === 'reReset') return;
    const o = document.getElementById(e.target.id + 'o');
    if (o) o.textContent = e.target.value + (/reD$|reWp$/.test(e.target.id) ? '%' : 'cm');
    readRoom();
    st.sel = -1;
    clearTimeout(reTimer);
    reTimer = setTimeout(() => { reKey = sc().id + st.example + JSON.stringify(st.rooms[sc().id] || 0); render(true); }, st.view3d ? 120 : 30);
  }

  const cl = (v, a, b) => Math.max(a, Math.min(b, v));
  const step = v => Math.round(v / 10) * 10;
  function fitOpenings(r) {
    r.doors.concat(r.wins).forEach(o => {
      const L = (o.wall === 't' || o.wall === 'b') ? r.W : r.H;
      o.w = Math.min(o.w, L - 20);
      o.at = cl(o.at, o.w / 2, L - o.w / 2);
    });
  }
  function startRoomDrag(e, h) {
    const p = svgPt(e), s = sc(), vb = svg.getAttribute('viewBox').split(' ').map(Number);
    const side = h[0] === 'w' && isNaN(h[1]) ? h[1] : h[0] === 'c' ? h.slice(1) : '';
    if (h[0] === 'v') vsel = +h.slice(1);
    const before = snap();
    ensureRoom();
    drag = { h, p, m: svg.getScreenCTM().inverse(), fs: fontSize(), W: s.W, H: s.H, side, before, moved: false,
      room: JSON.parse(JSON.stringify(st.rooms[s.id])), items: clone(items()), fx: s.fixed.map(f => ({ x: f.x, y: f.y, rot: f.rot })) };
    // 벽·모서리를 끌 때만 배율을 고정해요
    if (/^(w[lrtb]|c|v|e)/.test(h)) drag.vb = vb;
  }
  function moveRoom(e) {
    const q = svg.createSVGPoint(); q.x = e.clientX; q.y = e.clientY;
    const p = q.matrixTransform(drag.m), dx = p.x - drag.p[0], dy = p.y - drag.p[1];
    const b = SP.SCEN[st.scen], r = JSON.parse(JSON.stringify(drag.room)), h = drag.h;
    const list = items();
    const resize = side => {
      let sx = 0, sy = 0;
      if (side === 'r') r.W = cl(step(drag.W + dx), 200, 1200);
      if (side === 'b') r.H = cl(step(drag.H + dy), 200, 1200);
      if (side === 'l') { r.W = cl(step(drag.W - dx), 200, 1200); sx = r.W - drag.W; }
      if (side === 't') { r.H = cl(step(drag.H - dy), 200, 1200); sy = r.H - drag.H; }
      return [sx, sy];
    };
    if (h[0] === 'v' || h[0] === 'e') {
      const i = +h.slice(1);
      if (h[0] === 'v') {
        r.v[i].x = cl(step(drag.room.v[i].x + dx), -600, 1800); r.v[i].y = cl(step(drag.room.v[i].y + dy), -600, 1800);
      } else {
        const a = r.v[i], c = r.v[(i + 1) % r.v.length], L = Math.hypot(c.x - a.x, c.y - a.y) || 1;
        const off = ((p.x - (a.x + c.x) / 2) * (c.y - a.y) - (p.y - (a.y + c.y) / 2) * (c.x - a.x)) / L;
        a.b = Math.abs(off) < 12 ? 0 : cl(step(off), -400, 400);
        if (a.b) { delete a.r; delete c.r; } else delete a.b;
      }
      // 끄는 동안에는 좌표를 그대로 두고, 손을 떼면 (0,0)에 맞춰요
      const o = SP.shape.outline(r);
      r.W = Math.max(...o.map(q => q[0])); r.H = Math.max(...o.map(q => q[1]));
      if (SP.shape.crosses(r)) return;
    } else if (h[0] === 'c') {
      // 모서리를 안쪽으로 끌면 그만큼 꺾여요 (ㄱ자)
      const c = h.slice(1), W = drag.W, H = drag.H;
      const n0 = drag.room.notch && drag.room.notch.c === c ? drag.room.notch : null;
      const w = step((n0 ? n0.w : 0) + (c[1] === 'l' ? dx : -dx)), hh = step((n0 ? n0.h : 0) + (c[0] === 't' ? dy : -dy));
      if (w >= 50 && hh >= 50) r.notch = { c, w: Math.min(w, W - 100), h: Math.min(hh, H - 100) };
      else if (n0 || !r.notch) delete r.notch;
    } else if (h[0] === 'w' && isNaN(h[1])) {
      const [sx, sy] = resize(h[1]);
      // 왼쪽·위쪽 벽을 밀면 안의 것들은 제자리에 있게 같이 옮겨요
      r.doors.concat(r.wins).forEach(o => { o.at += (o.wall === 't' || o.wall === 'b') ? sx : sy; });
      list.forEach((it, i) => { it.x = drag.items[i].x + sx; it.y = drag.items[i].y + sy; });
      if (b.fixed.length) r.fx = drag.fx.map(f => ({ x: f.x + sx, y: f.y + sy, rot: f.rot }));
      fitOpenings(r);
    } else {
      // 문·창: 가장 가까운 벽을 따라 움직여요
      const o = (h[0] === 'd' ? r.doors : r.wins)[+h.slice(1)];
      const near = [['t', Math.abs(p.y)], ['b', Math.abs(p.y - r.H)], ['l', Math.abs(p.x)], ['r', Math.abs(p.x - r.W)]].sort((a, z) => a[1] - z[1])[0][0];
      o.wall = near;
      o.at = step((near === 't' || near === 'b') ? p.x : p.y);
      fitOpenings(r);
    }
    st.rooms[b.id] = r;
    drag.moved = true;
    render(true);
  }
  function endRoomDrag() {
    const moved = drag.moved, before = drag.before;
    drag = null;
    if (!moved) { const k = sc().id; if (before.r) st.rooms[k] = before.r; else delete st.rooms[k]; render(false); return; }
    const id = SP.SCEN[st.scen].id, r = st.rooms[id];
    if (r.v) {
      const fx = r.fx || sc().fixed.map(f => ({ x: f.x, y: f.y, rot: f.rot }));
      normalize(r, items(), fx);
      if (fx.length) r.fx = fx;
      if (!okShape(r)) {
        if (before.r) st.rooms[id] = before.r; else delete st.rooms[id];
        st.layouts[id] = before.l; flash('너무 크거나 작아져서 바꾸지 않았어요.'); reKey = ''; render(true); return;
      }
    }
    // 줄어든 공간 밖으로 나간 가구는 안으로 데려와요
    items().forEach(clampSnap);
    pushUndo(before);
    reKey = '';
    render(true);
  }
  function moveFixed(n, x, y) {
    const r = ensureRoom(), s = sc();
    if (!r.fx) r.fx = s.fixed.map(f => ({ x: f.x, y: f.y, rot: f.rot }));
    const o = { k: s.fixed[n].k, x, y, rot: r.fx[n].rot };
    clampSnap(o);
    r.fx[n] = { x: o.x, y: o.y, rot: o.rot };
  }

  function switchPlan(p) {
    const id = SP.SCEN[st.scen].id, cur = st.plan[id] || 'A';
    if (st.example || p === cur) return;
    const alts = st.alts[id] || (st.alts[id] = {});
    alts[cur] = snap();
    // 처음 여는 안은 지금 배치를 복사해서 시작해요
    const next = JSON.parse(JSON.stringify(alts[p] || alts[cur]));
    st.layouts[id] = next.l;
    if (next.r) st.rooms[id] = next.r; else delete st.rooms[id];
    st.plan[id] = p; st.undo[id] = []; st.sel = -1; reKey = ''; render(true);
  }
  function resizeSel(key, input) {
    const it = items()[st.sel]; if (!it || st.example) return;
    const v = Math.round(Math.max(+input.min, Math.min(+input.max, +input.value || 0)));
    pushUndo(); it[key] = v; input.value = v; clampSnap(it); render(true);
  }
  function makeBoard() {
    const s = sc(), list = items(), ev = evaluate(s, list), note = st.notes[s.id] || {};
    const r = planSVG(s, list, { id: 'b', fs: Math.max(14, Math.max(s.W, s.H) / 40) });
    const count = {};
    list.forEach(it => { const n = def(it).n; count[n] = (count[n] || 0) + 1; });
    const b = document.getElementById('board');
    b.innerHTML = `<div class="in"><button type="button" id="boardX">닫기</button><h2></h2><p class="meta"></p><div class="two"><svg class="planimg" viewBox="${r.vb}" role="img" aria-label="평면">${r.body}</svg><img id="boardImg" alt="3D 보기" hidden></div><dl></dl></div>`;
    b.querySelector('h2').textContent = `${s.n} · ${st.example ? '예시' : (st.plan[s.id] || 'A') + '안'}`;
    b.querySelector('.meta').textContent = document.getElementById('areaInfo').textContent + ` · 점수 ${!s.req.length && !list.length ? '–' : ev.score}`;
    const dl = b.querySelector('dl');
    [['콘셉트', note.c], ['사용자', note.w], ['핵심 장면', note.s], ['가구', Object.entries(count).map(([k, v]) => k + ' ' + v).join(', ')]].forEach(([k, v]) => {
      const dt = document.createElement('dt'), dd = document.createElement('dd');
      dt.textContent = k; dd.textContent = v || '(아직 없음)'; dl.append(dt, dd);
    });
    b.hidden = false;
    document.getElementById('boardX').onclick = () => { b.hidden = true; };
    SP.three.shot({ sc: s, items: list, colors: SP.color.st.s }).then(url => { const img = document.getElementById('boardImg'); if (img && url) { img.src = url; img.hidden = false; } });
  }

  function init() {
    document.querySelectorAll('[data-plan]').forEach(b => { b.onclick = () => switchPlan(b.dataset.plan); });
    ['iw', 'id', 'ih'].forEach(id => { const e = document.getElementById(id); e.onchange = () => resizeSel(id[1], e); });
    ['c', 'w', 's'].forEach(k => { document.getElementById('note-' + k).oninput = e => { const id = SP.SCEN[st.scen].id; (st.notes[id] || (st.notes[id] = {}))[k] = e.target.value; SP.save && SP.save(); }; });
    document.getElementById('boardBtn').onclick = makeBoard;
    svg = document.getElementById('plan');
    const re = document.getElementById('roomEdit');
    re.addEventListener('input', onRoomInput);
    re.addEventListener('change', onRoomInput);
    re.addEventListener('click', e => { if (e.target.id === 'reReset') { delete st.rooms[SP.SCEN[st.scen].id]; reKey = ''; render(true); } });
    document.getElementById('v3dBtn').onclick = () => { st.view3d = !st.view3d; st.sel = -1; if (!st.view3d && SP.three) SP.three.hide(); render(true); };
    document.getElementById('scens').innerHTML = SP.SCEN.map((s, i) => `<button type="button" class="scen" data-s="${i}">${s.n}</button>`).join('');
    document.getElementById('scens').addEventListener('click', e => {
      const b = e.target.closest('.scen'); if (!b) return;
      st.scen = +b.dataset.s; vsel = -1; st.sel = -1; st.example = false; render(true);
    });
    document.getElementById('lib').addEventListener('click', e => { const b = e.target.closest('.libbtn'); if (b) addItem(b.dataset.k); });
    document.getElementById('rotBtn').onclick = rotateSel;
    document.getElementById('delBtn').onclick = delSel;
    document.getElementById('dupBtn').onclick = dupSel;
    document.getElementById('undoBtn').onclick = undo;
    document.getElementById('resetBtn').onclick = () => { pushUndo(); st.layouts[sc().id] = []; st.sel = -1; render(true); };
    document.getElementById('pathBtn').onclick = () => { st.showPaths = !st.showPaths; render(false); };
    document.getElementById('exBtn').onclick = () => { st.example = !st.example; st.sel = -1; render(true); };
    document.getElementById('copyEx').onclick = () => { pushUndo(); st.layouts[sc().id] = clone(sc().example); st.example = false; st.sel = -1; render(true); };
    document.querySelector('.feedback').addEventListener('click', e => {
      const l = e.target.closest('[data-sel]'); if (!l) return;
      const i = +l.dataset.sel; if (i >= 0) { st.sel = i; render(false); }
    });
    svg.addEventListener('pointerdown', e => {
      const hd = e.target.closest('.hd');
      if (hd && hd.dataset.h[0] === 'a' && !st.example) {
        const i = +hd.dataset.h.slice(1);
        vsel = i + 1; st.sel = -1;
        editShape(r => {
          const a = r.v[i], c = r.v[(i + 1) % r.v.length];
          delete a.b;
          r.v.splice(i + 1, 0, { x: Math.round((a.x + c.x) / 2), y: Math.round((a.y + c.y) / 2) });
        });
        return;
      }
      if (hd && !st.example) { st.sel = -1; startRoomDrag(e, hd.dataset.h); svg.setPointerCapture(e.pointerId); return; }
      let g = e.target.closest('.item');
      if (!g) { st.sel = -1; render(false); return; }
      const key = g.dataset.i;
      if (st.example) adoptExample();
      const [px, py] = svgPt(e);
      if (key[0] === 'f') {
        const n = +key.slice(1), f = sc().fixed[n];
        st.sel = -1;
        drag = { fix: n, ox: px - f.x, oy: py - f.y, moved: false, before: snap() };
      } else {
        const i = +key, it = items()[i];
        st.sel = i;
        drag = { it, ox: px - it.x, oy: py - it.y, moved: false, before: snap() };
      }
      svg.setPointerCapture(e.pointerId);
      render(true);
    });
    svg.addEventListener('pointermove', e => {
      if (!drag) return;
      if (drag.h) { moveRoom(e); return; }
      const [px, py] = svgPt(e);
      if (drag.fix !== undefined) { moveFixed(drag.fix, px - drag.ox, py - drag.oy); drag.moved = true; render(true); return; }
      drag.it.x = px - drag.ox; drag.it.y = py - drag.oy; drag.moved = true;
      clampSnap(drag.it);
      render(false);
    });
    const end = () => {
      if (!drag) return;
      if (drag.h) { endRoomDrag(); return; }
      const moved = drag.moved, before = drag.before;
      drag = null;
      if (moved) pushUndo(before);
      render(moved);
    };
    svg.addEventListener('pointerup', end);
    svg.addEventListener('pointercancel', end);
    document.addEventListener('keydown', e => {
      if (document.body.dataset.tab !== 'layout' || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
      if (st.view3d && e.key !== 'Delete' && e.key !== 'Backspace') return;
      const it = items()[st.sel]; if (!it || st.example) return;
      const mv = { ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowUp: [0, -5], ArrowDown: [0, 5] }[e.key];
      if (e.key === 'r' || e.key === 'R') { rotateSel(); e.preventDefault(); }
      else if (e.key === 'Delete' || e.key === 'Backspace') { delSel(); e.preventDefault(); }
      else if (mv) { pushUndo(); it.x += mv[0]; it.y += mv[1]; clampSnap(it); render(true); e.preventDefault(); }
    });
    initShape();
    const ro = new ResizeObserver(() => { if (!drag) render(false); });
    ro.observe(svg);
    render(true);
  }

  // 색 조합 탭의 3D 보기에 쓸 공간: 거실(바꾼 크기 반영) + 내 배치, 비어 있으면 예시
  function colorRoom() {
    const i = SP.SCEN.findIndex(x => x.id === 'living'), s = scenFor(i), mine = st.layouts.living || [];
    return mine.length ? { sc: s, items: mine } : { sc: SP.SCEN[i], items: SP.SCEN[i].example };
  }
  // 3D에서 가구를 끌 때: 옮기고, 끝나면 한 번에 되돌릴 수 있게 저장해요
  const drag3d = {
    start(key) { const b = snap(); return { key, before: b }; },
    move(d, x, y) {
      if (d.key[0] === 'f') moveFixed(+d.key.slice(1), x, y);
      else { const it = items()[+d.key]; if (!it) return; it.x = x; it.y = y; clampSnap(it); }
    },
    end(d, moved) { if (moved) pushUndo(d.before); st.sel = d.key[0] === 'f' ? -1 : +d.key; render(true); }
  };
  SP.layout = { init, st, drag3d, adoptExample, evaluate, notchRect, colorRoom, render: () => render(true) };
})();
