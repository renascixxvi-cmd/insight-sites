/* 공간 미감 연습실 — 공간 외곽선(네모·ㄱ자·둥근 모서리·자유 모양)
   점 {x, y, r: 모서리 둥글기(cm), b: 다음 점까지 벽이 휘는 정도(cm)} 로 한 바퀴를 적어요. */
window.SP = window.SP || {};
(function () {
  function base(sc) {
    if (sc.v) return sc.v;
    const W = sc.W, H = sc.H, P = (x, y) => ({ x, y }), n = sc.notch;
    if (!n) return [P(0, 0), P(W, 0), P(W, H), P(0, H)];
    const w = Math.min(n.w, W - 100), h = Math.min(n.h, H - 100);
    if (n.c === 'tl') return [P(w, 0), P(W, 0), P(W, H), P(0, H), P(0, h), P(w, h)];
    if (n.c === 'tr') return [P(0, 0), P(W - w, 0), P(W - w, h), P(W, h), P(W, H), P(0, H)];
    if (n.c === 'br') return [P(0, 0), P(W, 0), P(W, H - h), P(W - w, H - h), P(W - w, H), P(0, H)];
    return [P(0, 0), P(W, 0), P(W, H), P(w, H), P(w, H - h), P(0, H - h)];
  }
  const signed = p => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;
  const quad = (a, c, b, t) => [0, 1].map(k => (1 - t) * (1 - t) * a[k] + 2 * (1 - t) * t * c[k] + t * t * b[k]);
  const cache = new Map();
  /* 곡선까지 잘게 나눈 점 목록 (화면 좌표에서 시계 방향) */
  function outline(sc) {
    const v = base(sc), key = JSON.stringify(v);
    if (cache.has(key)) return cache.get(key);
    const n = v.length, at = i => v[(i + n) % n], out = [];
    const len = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
    const corner = v.map((p, i) => {
      const a = at(i - 1), c = at(i + 1), me = [p.x, p.y];
      const t = a.b || p.b ? 0 : Math.min(p.r || 0, len(a, p) / 2, len(p, c) / 2);
      if (t < 2) return [me];
      const p1 = [p.x + (a.x - p.x) * t / len(a, p), p.y + (a.y - p.y) * t / len(a, p)];
      const p2 = [p.x + (c.x - p.x) * t / len(p, c), p.y + (c.y - p.y) * t / len(p, c)];
      return Array.from({ length: 9 }, (_, k) => quad(p1, me, p2, k / 8));
    });
    v.forEach((p, i) => {
      out.push(...corner[i]);
      if (p.b) {
        const q = at(i + 1), L = len(p, q) || 1;
        const a = [p.x, p.y], b = [q.x, q.y], c = [(p.x + q.x) / 2 + (q.y - p.y) / L * p.b * 2, (p.y + q.y) / 2 - (q.x - p.x) / L * p.b * 2];
        for (let k = 1; k < 16; k++) out.push(quad(a, c, b, k / 16));
      }
    });
    if (cache.size > 200) cache.clear();
    cache.set(key, out);
    return out;
  }
  function inside(poly, x, y) {
    let c = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i], b = poly[j];
      if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
    }
    return c;
  }
  /* 네모가 방 안에 다 들어가는지 */
  function fits(sc, r, slack) {
    const p = outline(sc), s = slack === undefined ? 1.5 : slack;
    const x0 = r.x0 + s, x1 = r.x1 - s, y0 = r.y0 + s, y1 = r.y1 - s, mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
    if (![[x0, y0], [x1, y0], [x1, y1], [x0, y1], [mx, y0], [mx, y1], [x0, my], [x1, my]].every(q => inside(p, q[0], q[1]))) return false;
    return !p.some(q => q[0] > x0 && q[0] < x1 && q[1] > y0 && q[1] < y1);
  }
  /* 위(t)·아래(b)·왼(l)·오른(r)쪽에서 봤을 때, t 위치의 벽 좌표 */
  function edgeAt(sc, wall, t) {
    const p = outline(sc), horiz = wall === 't' || wall === 'b', k = horiz ? 0 : 1, L = horiz ? sc.W : sc.H;
    t = Math.max(0.5, Math.min(L - 0.5, t));
    const hits = [];
    p.forEach((a, i) => {
      const b = p[(i + 1) % p.length];
      if ((a[k] > t) !== (b[k] > t)) hits.push(a[1 - k] + (b[1 - k] - a[1 - k]) * (t - a[k]) / (b[k] - a[k]));
    });
    if (!hits.length) return wall === 'b' ? sc.H : wall === 'r' ? sc.W : 0;
    return (wall === 't' || wall === 'l' ? Math.min : Math.max)(...hits);
  }
  /* 벽 조각: 문·창 자리에서 끊고, 각 조각이 어느 쪽 벽인지와 문·창 여부를 붙여요 */
  function segments(sc) {
    const p = outline(sc), res = [];
    const dir = signed(p) >= 0 ? 1 : -1;
    const ops = sc.doors.map(o => Object.assign({ kind: 'door' }, o)).concat(sc.wins.map(o => Object.assign({ kind: 'win' }, o)));
    p.forEach((a, i) => {
      const b = p[(i + 1) % p.length], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
      if (L < 0.5) return;
      const nx = dy / L * dir, ny = -dx / L * dir; // 바깥 방향
      const side = Math.abs(nx) > Math.abs(ny) + 0.01 ? (nx < 0 ? 'l' : 'r') : (ny < 0 ? 't' : 'b');
      const k = side === 't' || side === 'b' ? 0 : 1, d = b[k] - a[k];
      const cuts = [0, 1];
      ops.forEach(o => { if (o.wall === side && Math.abs(d) > 0.01) [o.at - o.w / 2, o.at + o.w / 2].forEach(v => { const t = (v - a[k]) / d; if (t > 0.001 && t < 0.999) cuts.push(t); }); });
      cuts.sort((x, y) => x - y);
      for (let j = 0; j < cuts.length - 1; j++) {
        const s = [a[0] + dx * cuts[j], a[1] + dy * cuts[j]], e = [a[0] + dx * cuts[j + 1], a[1] + dy * cuts[j + 1]];
        const mid = [(s[0] + e[0]) / 2, (s[1] + e[1]) / 2];
        const o = ops.find(o => o.wall === side && Math.abs(mid[k] - o.at) < o.w / 2 && Math.abs(mid[1 - k] - edgeAt(sc, side, mid[k])) < 3);
        res.push({ i, a: s, b: e, n: [nx, ny], side, op: o ? o.kind : null });
      }
    });
    return res;
  }
  const area = sc => Math.abs(signed(outline(sc)));
  /* 벽끼리 꼬였는지 */
  function crosses(sc) {
    const p = outline(sc), n = p.length;
    const o = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
    for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
      if (!i && j === n - 1) continue;
      const a = p[i], b = p[(i + 1) % n], c = p[j], d = p[(j + 1) % n];
      if (o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0) return true;
    }
    return false;
  }
  const V = (list, W, H) => list.map(([x, y, r, b]) => Object.assign({ x: Math.round(x * W), y: Math.round(y * H) }, r ? { r } : {}, b ? { b } : {}));
  /* 한 번에 바꾸는 모양 */
  const PRESETS = [
    ['rect', '네모', (W, H) => V([[0, 0], [1, 0], [1, 1], [0, 1]], W, H)],
    ['round', '둥근 모서리', (W, H) => { const r = Math.round(Math.min(W, H) * 0.25); return V([[0, 0, r], [1, 0, r], [1, 1, r], [0, 1, r]], W, H); }],
    ['bay', '곡선 벽', (W, H) => { const k = Math.round(H * 0.15), v = V([[0, 0], [1, 0], [1, 1], [0, 1]], W, H); v[0].y = v[1].y = k; v[0].b = k; return v; }],
    ['slant', '사선 벽', (W, H) => V([[0, 0], [0.65, 0], [1, 0.3], [1, 1], [0, 1]], W, H)],
    ['oval', '원형', (W, H) => { const r = Math.round(Math.max(W, H)); return V([[0.3, 0, r], [0.7, 0, r], [1, 0.3, r], [1, 0.7, r], [0.7, 1, r], [0.3, 1, r], [0, 0.7, r], [0, 0.3, r]], W, H); }]
  ];
  /* 저장한 점 목록이 쓸 만한지 */
  const valid = v => Array.isArray(v) && v.length >= 3 && v.length <= 24 && v.every(p => p && isFinite(p.x) && isFinite(p.y) && p.x >= 0 && p.y >= 0 && p.x <= 1300 && p.y <= 1300 && (p.r === undefined || (p.r >= 0 && p.r <= 2000)) && (p.b === undefined || Math.abs(p.b) <= 600));
  SP.shape = { base, outline, inside, fits, edgeAt, segments, area, crosses, PRESETS, valid };
})();
