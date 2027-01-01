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
  const def = it => SP.DEF[it.k];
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
  function doorSwing(sc, d) {
    const s = d.at - d.w / 2, e = d.at + d.w / 2;
    if (d.wall === 'b') return { x0: s, y0: sc.H - d.w, x1: e, y1: sc.H };
    if (d.wall === 't') return { x0: s, y0: 0, x1: e, y1: d.w };
    if (d.wall === 'l') return { x0: 0, y0: s, x1: d.w, y1: e };
    return { x0: sc.W - d.w, y0: s, x1: sc.W, y1: e };
  }
  function doorIn(sc, d) {
    if (d.wall === 'b') return [d.at, sc.H];
    if (d.wall === 't') return [d.at, 0];
    if (d.wall === 'l') return [0, d.at];
    return [sc.W, d.at];
  }
  function winZone(sc, w) {
    const s = w.at - w.w / 2, e = w.at + w.w / 2, z = 40;
    if (w.wall === 't') return { x0: s, y0: 0, x1: e, y1: z };
    if (w.wall === 'b') return { x0: s, y0: sc.H - z, x1: e, y1: sc.H };
    if (w.wall === 'l') return { x0: 0, y0: s, x1: z, y1: e };
    return { x0: sc.W - z, y0: s, x1: sc.W, y1: e };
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
    const nr = notchRect(sc), d = def(it), hw = d.w / 2, hd = d.d / 2, others = all.filter(o => o !== it && !def(o).floor && !(ignore || []).includes(def(o).kind));
    const max = 200;
    for (let k = 5; k <= max; k += 5) {
      let r;
      if (side === 'front') r = wrect(it, -hw, hd, hw, hd + k);
      else if (side === 'back') r = wrect(it, -hw, -hd - k, hw, -hd);
      else if (side === 'left') r = wrect(it, -hw - k, -hd + 50, -hw, hd);
      else r = wrect(it, hw, -hd + 50, hw + k, hd);
      if (r.x0 < -0.5 || r.y0 < -0.5 || r.x1 > sc.W + 0.5 || r.y1 > sc.H + 0.5) return k - 5;
      if (nr && overlap(r, nr)) return k - 5;
      for (const o of others) if (overlap(r, hard(o))) return k - 5;
    }
    return max;
  }

  /* ---------- 동선(가장 넓은 길) ---------- */
  function widestPaths(sc, all) {
    const W = sc.W, H = sc.H;
    const nx = Math.ceil((W + 2 * M) / G), ny = Math.ceil((H + 2 * M) / G), n = nx * ny;
    const obs = wallRects(sc, M).concat(all.filter(o => !def(o).floor).map(hard));
    if (notchRect(sc)) obs.push(notchRect(sc));
    const cx = i => -M + G / 2 + (i % nx) * G, cy = i => -M + G / 2 + Math.floor(i / nx) * G;
    const cap = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = cx(i), y = cy(i);
      let m = 250;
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
    const nr = notchRect(sc);
    solid.forEach(it => {
      const r = hard(it);
      if (r.x0 < -1 || r.y0 < -1 || r.x1 > sc.W + 1 || r.y1 > sc.H + 1 || (nr && overlap(r, nr))) E(`${nm(it)}이(가) 벽 밖으로 나가 있어요.`, it);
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
      const wd = dir[1] < 0 ? hp[1] : dir[1] > 0 ? sc.H - hp[1] : dir[0] < 0 ? hp[0] : sc.W - hp[0];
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
  const FILL = { bed: 'f-bed', side: 'f-wood', storage: 'f-wood', desk: 'f-wood', sofa: 'f-soft', chair: 'f-soft', ctable: 'f-wood', tv: 'f-dark', rug: 'f-rug', plant: 'f-plant', lamp: 'f-lamp', kitchen: 'f-fix', table: 'f-wood', counter: 'f-dark' };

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
    let s = `<rect class="floor" x="0" y="0" width="${W}" height="${H}"/>`;
    for (let x = 50; x < W; x += 50) s += `<line class="${x % 100 ? 'g1' : 'g2'}" x1="${x}" y1="0" x2="${x}" y2="${H}"/>`;
    for (let y = 50; y < H; y += 50) s += `<line class="${y % 100 ? 'g1' : 'g2'}" x1="0" y1="${y}" x2="${W}" y2="${y}"/>`;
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
      if (d.wall === 'b') p = `M${a} ${H} L${a} ${H - d.w} A${d.w} ${d.w} 0 0 1 ${b} ${H}`;
      else if (d.wall === 't') p = `M${a} 0 L${a} ${d.w} A${d.w} ${d.w} 0 0 0 ${b} 0`;
      else if (d.wall === 'l') p = `M0 ${a} L${d.w} ${a} A${d.w} ${d.w} 0 0 1 0 ${b}`;
      else p = `M${W} ${a} L${W - d.w} ${a} A${d.w} ${d.w} 0 0 0 ${W} ${b}`;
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
    // 벽·창
    wallRects(sc, th).forEach(r => s += `<rect class="wall" x="${r.x0}" y="${r.y0}" width="${r.x1 - r.x0}" height="${r.y1 - r.y0}"/>`);
    const nr = notchRect(sc);
    if (nr) s += `<rect class="notch" x="${nr.x0}" y="${nr.y0}" width="${nr.x1 - nr.x0}" height="${nr.y1 - nr.y0}"/>`;
    sc.wins.forEach(w => {
      const a = w.at - w.w / 2;
      let r;
      if (w.wall === 't') r = [a, -th, w.w, th]; else if (w.wall === 'b') r = [a, H, w.w, th];
      else if (w.wall === 'l') r = [-th, a, th, w.w]; else r = [W, a, th, w.w];
      s += `<rect class="win" x="${r[0]}" y="${r[1]}" width="${r[2]}" height="${r[3]}"/>`;
      if (r[2] > r[3]) s += `<line class="winl" x1="${r[0]}" y1="${r[1] + th / 2}" x2="${r[0] + r[2]}" y2="${r[1] + th / 2}"/>`;
      else s += `<line class="winl" x1="${r[0] + th / 2}" y1="${r[1]}" x2="${r[0] + th / 2}" y2="${r[1] + r[3]}"/>`;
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
    return { vb, body: s };
  }

  /* ---------- 화면 ---------- */
  const st = { scen: 0, layouts: {}, rooms: {}, sel: -1, showPaths: true, example: false, view3d: false, undo: {}, last: null };
  let svg, drag = null;

  // 사용자가 바꾼 크기·구조를 덮어쓴 공간
  function scenFor(i, useBase) {
    const b = SP.SCEN[i], r = st.rooms[b.id];
    if (useBase || !r) return b;
    const s = Object.assign({}, b, r);
    s.fixed = b.fixed.map(f => Object.assign({}, f, f.ax === 'r' ? { x: s.W - (b.W - f.x) } : {}));
    return s;
  }
  const sc = () => scenFor(st.scen, st.example);
  const items = () => st.example ? SP.SCEN[st.scen].example : (st.layouts[sc().id] || (st.layouts[sc().id] = []));
  const clone = a => a.map(o => Object.assign({}, o));
  function pushUndo() {
    const k = sc().id, u = st.undo[k] || (st.undo[k] = []);
    u.push(clone(items())); if (u.length > 40) u.shift();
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
    if (st.view3d) { if (!drag && SP.three && document.body.dataset.tab === 'layout') SP.three.show(v3, { sc: s, items: list, colors: SP.color.st.s, bg: getComputedStyle(v3).backgroundColor }); }
    else {
      const r = planSVG(s, list, { sel: selIt, bad: ev.bad, paths: st.showPaths && !drag ? ev.paths : null, fs: fontSize() });
      svg.setAttribute('viewBox', r.vb);
      svg.innerHTML = r.body;
    }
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
    scEl.textContent = ev.score;
    document.getElementById('verdict').textContent = st.example ? '예시 배치예요' : ev.score >= 90 ? '아주 좋아요' : ev.score >= 75 ? '좋아요. 조금만 다듬어 봐요' : ev.score >= 50 ? '고칠 곳이 몇 군데 있어요' : '다시 배치해 봐요';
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
    const selIt = st.example ? null : items()[st.sel];
    const sp = document.getElementById('selPanel');
    if (selIt && !st.view3d) {
      const d = def(selIt);
      sp.hidden = false;
      document.getElementById('selName').textContent = `${d.n} ${d.w}×${d.d}cm`;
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
  }

  function addItem(k) {
    if (st.example) return;
    pushUndo();
    const s = sc(), list = items(), it = { k, x: s.W / 2, y: s.H / 2, rot: 0 };
    const all = s.fixed.map(f => Object.assign({ fixed: 1 }, f)).concat(list).filter(o => !def(o).floor);
    const nr = notchRect(s);
    if (!def(it).floor) {
      outer: for (let y = 40; y < s.H; y += 20) for (let x = 40; x < s.W; x += 20) {
        it.x = x; it.y = y; const r = hard(it);
        if (r.x0 < 0 || r.y0 < 0 || r.x1 > s.W || r.y1 > s.H) continue;
        if (!all.some(o => overlap(r, hard(o))) && !(nr && overlap(r, nr))) break outer;
        it.x = s.W / 2; it.y = s.H / 2;
      }
    }
    clampSnap(it);
    list.push(it); st.sel = list.length - 1; render(true);
  }
  function rotateSel() { const it = items()[st.sel]; if (!it || st.example) return; pushUndo(); it.rot = (it.rot + 90) % 360; clampSnap(it); render(true); }
  function delSel() { if (st.example || !items()[st.sel]) return; pushUndo(); items().splice(st.sel, 1); st.sel = -1; render(true); }
  function dupSel() { const it = items()[st.sel]; if (!it || st.example) return; addItem(it.k); const n = items()[st.sel]; n.rot = it.rot; clampSnap(n); render(true); }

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
    box.innerHTML = `<fieldset ${st.example ? 'disabled' : ''}>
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
  function readRoom() {
    const base = SP.SCEN[st.scen], v = id => document.getElementById(id);
    const W = +v('reW').value, H = +v('reH').value;
    const place = (wall, p, width) => { const L = (wall === 't' || wall === 'b') ? W : H, ww = Math.min(width, L - 20); return { wall, w: ww, at: Math.round(ww / 2 + (L - ww) * p / 100) }; };
    const door = place(v('reDW').value, +v('reD').value, base.doors[0].w);
    const wins = [];
    if (v('reWW').value) wins.push(place(v('reWW').value, +v('reWp').value, +v('reWs').value));
    base.wins.slice(1).forEach(o => { const L = (o.wall === 't' || o.wall === 'b') ? W : H; if (L > o.w + 20) wins.push(Object.assign({}, o, { at: Math.min(Math.max(o.at, o.w / 2), L - o.w / 2) })); });
    const room = { W, H, doors: [door], wins };
    if (v('reN').value) room.notch = { c: v('reN').value, w: +v('reNW').value, h: +v('reNH').value };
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

  function init() {
    svg = document.getElementById('plan');
    const re = document.getElementById('roomEdit');
    re.addEventListener('input', onRoomInput);
    re.addEventListener('change', onRoomInput);
    re.addEventListener('click', e => { if (e.target.id === 'reReset') { delete st.rooms[SP.SCEN[st.scen].id]; reKey = ''; render(true); } });
    document.getElementById('v3dBtn').onclick = () => { st.view3d = !st.view3d; st.sel = -1; if (!st.view3d && SP.three) SP.three.hide(); render(true); };
    document.getElementById('scens').innerHTML = SP.SCEN.map((s, i) => `<button type="button" class="scen" data-s="${i}">${s.n}</button>`).join('');
    document.getElementById('scens').addEventListener('click', e => {
      const b = e.target.closest('.scen'); if (!b) return;
      st.scen = +b.dataset.s; st.sel = -1; st.example = false; render(true);
    });
    document.getElementById('lib').addEventListener('click', e => { const b = e.target.closest('.libbtn'); if (b) addItem(b.dataset.k); });
    document.getElementById('rotBtn').onclick = rotateSel;
    document.getElementById('delBtn').onclick = delSel;
    document.getElementById('dupBtn').onclick = dupSel;
    document.getElementById('undoBtn').onclick = () => { const u = st.undo[sc().id]; if (u && u.length) { st.layouts[sc().id] = u.pop(); st.sel = -1; render(true); } };
    document.getElementById('resetBtn').onclick = () => { pushUndo(); st.layouts[sc().id] = []; st.sel = -1; render(true); };
    document.getElementById('pathBtn').onclick = () => { st.showPaths = !st.showPaths; render(false); };
    document.getElementById('exBtn').onclick = () => { st.example = !st.example; st.sel = -1; render(true); };
    document.getElementById('copyEx').onclick = () => { pushUndo(); st.layouts[sc().id] = clone(sc().example); st.example = false; st.sel = -1; render(true); };
    document.querySelector('.feedback').addEventListener('click', e => {
      const l = e.target.closest('[data-sel]'); if (!l) return;
      const i = +l.dataset.sel; if (i >= 0) { st.sel = i; render(false); }
    });
    svg.addEventListener('pointerdown', e => {
      if (st.example) return;
      const g = e.target.closest('.item');
      if (!g || g.classList.contains('fixed')) { st.sel = -1; render(false); return; }
      const i = +g.dataset.i, it = items()[i];
      const [px, py] = svgPt(e);
      st.sel = i;
      drag = { it, ox: px - it.x, oy: py - it.y, moved: false, before: clone(items()) };
      svg.setPointerCapture(e.pointerId);
      render(false);
    });
    svg.addEventListener('pointermove', e => {
      if (!drag) return;
      const [px, py] = svgPt(e);
      drag.it.x = px - drag.ox; drag.it.y = py - drag.oy; drag.moved = true;
      clampSnap(drag.it);
      render(false);
    });
    const end = () => {
      if (!drag) return;
      const moved = drag.moved, before = drag.before;
      drag = null;
      if (moved) { const u = st.undo[sc().id] || (st.undo[sc().id] = []); u.push(before); }
      render(moved);
    };
    svg.addEventListener('pointerup', end);
    svg.addEventListener('pointercancel', end);
    document.addEventListener('keydown', e => {
      if (document.body.dataset.tab !== 'layout' || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
      const it = items()[st.sel]; if (!it || st.example) return;
      const mv = { ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowUp: [0, -5], ArrowDown: [0, 5] }[e.key];
      if (e.key === 'r' || e.key === 'R') { rotateSel(); e.preventDefault(); }
      else if (e.key === 'Delete' || e.key === 'Backspace') { delSel(); e.preventDefault(); }
      else if (mv) { pushUndo(); it.x += mv[0]; it.y += mv[1]; clampSnap(it); render(true); e.preventDefault(); }
    });
    const ro = new ResizeObserver(() => render(false));
    ro.observe(svg);
    render(true);
  }

  // 색 조합 탭의 3D 보기에 쓸 공간: 거실(바꾼 크기 반영) + 내 배치, 비어 있으면 예시
  function colorRoom() {
    const i = SP.SCEN.findIndex(x => x.id === 'living'), s = scenFor(i), mine = st.layouts.living || [];
    return mine.length ? { sc: s, items: mine } : { sc: SP.SCEN[i], items: SP.SCEN[i].example };
  }
  SP.layout = { init, st, evaluate, notchRect, colorRoom, render: () => render(true) };
})();
