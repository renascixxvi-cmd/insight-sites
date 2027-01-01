/* 공간 미감 연습실 — 색 조합 연습
   투시도 방 그리기, 색 분석(60·30·10, 명도 대비, 온도감), 과제를 맡아요. */
window.SP = window.SP || {};
(function () {
  /* ---------- 색 계산 ---------- */
  function rgb(h) { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  function hex(r, g, b) { return '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join(''); }
  function lab(h) {
    const [r, g, b] = rgb(h).map(v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
    const X = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047, Y = 0.2126 * r + 0.7152 * g + 0.0722 * b, Z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
    const f = t => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
    const fx = f(X), fy = f(Y), fz = f(Z);
    const L = 116 * fy - 16, A = 500 * (fx - fy), B = 200 * (fy - fz);
    return { L, a: A, b: B, C: Math.hypot(A, B), h: (Math.atan2(B, A) * 180 / Math.PI + 360) % 360 };
  }
  const dE = (p, q) => { const a = lab(p), b = lab(q); return Math.hypot(a.L - b.L, a.a - b.a, a.b - b.b); };
  const hdiff = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };
  function shade(h, k) { // k>0 밝게, k<0 어둡게 (0~1)
    const c = rgb(h);
    return k >= 0 ? hex(...c.map(v => v + (255 - v) * k)) : hex(...c.map(v => v * (1 + k)));
  }
  const tone = h => lab(h).L > 55 ? shade(h, -0.08) : shade(h, 0.1);

  /* ---------- 면 목록과 면적 비율 ---------- */
  function surfaces(s) {
    const ceil = s.ceiling === 'same' ? s.wall : s.ceiling;
    const out = [{ k: 'ceiling', n: '천장', c: ceil, w: 14 }];
    if (s.pattern === 'wainscot') { out.push({ k: 'wall', n: '벽', c: s.wall, w: 19 }, { k: 'accentWall', n: '하부 패널', c: s.accentWall, w: 11 }); }
    else out.push({ k: 'wall', n: '벽', c: s.wall, w: 30 });
    if (s.accentOn) out.push({ k: 'accentWall', n: '포인트 벽', c: s.accentWall, w: 12 });
    else if (s.pattern === 'wainscot') out.push({ k: 'wall', n: '옆벽', c: s.wall, w: 8 }, { k: 'accentWall', n: '옆벽 패널', c: s.accentWall, w: 4 });
    else out.push({ k: 'wall', n: '옆벽', c: s.wall, w: 12 });
    out.push({ k: 'floor', n: '바닥', c: s.floor, w: 20 }, { k: 'rug', n: '러그', c: s.rug, w: 8 }, { k: 'sofa', n: '소파', c: s.sofa, w: 9 }, { k: 'wood', n: '나무 가구', c: s.wood, w: 4 }, { k: 'accent', n: '포인트 소품', c: s.accent, w: 3 });
    return out;
  }

  function analyze(s) {
    const sf = surfaces(s);
    const groups = [];
    sf.slice().sort((a, b) => b.w - a.w).forEach(x => {
      const g = groups.find(g => dE(g.c, x.c) < 14);
      if (g) { g.w += x.w; g.names.push(x.n); } else groups.push({ c: x.c, w: x.w, names: [x.n] });
    });
    groups.sort((a, b) => b.w - a.w);
    const res = { groups, good: [], warn: [], info: [] };
    const top = groups[0], sec = groups[1];
    const ceil = s.ceiling === 'same' ? s.wall : s.ceiling;
    const Lw = lab(s.wall), Lf = lab(s.floor), Lc = lab(ceil), Ls = lab(s.sofa), La = lab(s.accent);

    if (top.w < 45) res.warn.push('넓은 면의 색이 여러 갈래로 나뉘어 산만해요. 벽·천장·바닥 중 두 곳의 톤을 맞춰 바탕색을 정해 봐요.');
    else if (top.w > 85) res.warn.push('거의 한 가지 색이라 밋밋할 수 있어요. 바닥이나 소파로 보조색 30% 정도를 만들어 봐요.');
    else res.good.push(`주조색이 ${top.w}%로 공간의 바탕이 안정적이에요.`);
    if (sec && sec.w >= 15 && sec.w <= 40) res.good.push(`보조색이 ${sec.w}%로 바탕을 받쳐 줘요.`);
    const accentG = groups.slice(1).find(g => g.w <= 12 && (lab(g.c).C >= 25 || Math.abs(lab(g.c).L - lab(top.c).L) >= 30));
    const twin = sf.find(x => x.k !== 'accent' && x.w > 3 && dE(x.c, s.accent) < 10);
    if (twin) res.warn.push(`포인트 소품이 ${twin.n}와(과) 같은 색이라 포인트 역할을 못 해요. 다른 색상이나 보색을 골라 봐요.`);
    else if (accentG) res.good.push(`${accentG.names.join('·')}이(가) ${accentG.w}% 면적의 포인트가 돼요.`);
    else res.warn.push('눈에 띄는 포인트가 없어요. 쿠션·액자 같은 작은 면적에 채도 있는 색을 넣어 봐요.');
    if (groups.length >= 7) res.warn.push(`색이 ${groups.length}갈래로 많아요. 비슷한 색끼리 묶어 3~5가지로 줄이면 정돈돼 보여요.`);
    else if (groups.length >= 3) res.good.push(`쓰인 색이 ${groups.length}갈래로 정리돼 있어요.`);

    const loud = sf.filter(x => lab(x.c).C > 45).reduce((a, x) => a + x.w, 0);
    if (loud > 25) res.warn.push(`채도 높은 색이 ${loud}%나 돼요. 벽·바닥 같은 넓은 면은 차분하게, 강한 색은 10% 안팎으로.`);

    const dl = Math.abs(Lw.L - Lf.L);
    if (dl < 15) res.warn.push('벽과 바닥의 밝기가 비슷해 경계가 흐려요. 바닥을 벽보다 확실히 어둡게(또는 밝게) 해 봐요.');
    else res.good.push('벽과 바닥의 밝기 차이로 공간의 형태가 또렷해요.');
    if (Lc.L < Lw.L - 3) res.warn.push('천장이 벽보다 어두워 층고가 낮아 보여요. 천장은 벽과 같거나 더 밝게.');
    else res.good.push('천장이 밝아 위로 트여 보여요.');
    if (dE(s.sofa, s.wall) < 8) res.warn.push('소파가 벽과 같은 색이라 배경에 묻혀요. 밝기를 한두 단계 다르게 하면 가구의 형태가 살아나요.');
    else if (dE(s.sofa, s.wall) < 15) res.info.push('소파가 벽과 비슷한 톤이에요. 톤온톤을 노린 거라면 소재(패브릭·가죽)로 차이를 주세요.');
    else res.good.push('소파가 벽에서 드러나 가구의 형태가 보여요.');

    const warmCool = x => { const c = lab(x.c); if (c.C < 12) return 'n'; return (c.h < 110 || c.h > 330) ? 'w' : (c.h > 150 && c.h < 310) ? 'c' : 'n'; };
    const big = sf.filter(x => x.w >= 8 && warmCool(x) !== 'n');
    const hasW = big.some(x => warmCool(x) === 'w'), hasC = big.some(x => warmCool(x) === 'c');
    if (hasW && hasC) res.warn.push('따뜻한 색과 차가운 색이 큰 면적에서 부딪혀요. 한쪽 온도를 바탕으로 깔고, 다른 쪽은 작은 포인트로만.');
    else res.good.push(`큰 면의 온도감이 ${hasW ? '따뜻하게' : hasC ? '차갑게' : '중립으로'} 맞춰져 있어요.`);

    const chroma = sf.filter(x => x.k !== 'accent' && lab(x.c).C >= 12).sort((a, b) => b.w - a.w)[0];
    if (chroma && La.C >= 20) {
      const d = hdiff(lab(chroma.c).h, La.h);
      const rel = d < 35 ? '유사색이라 차분하게 이어져요' : d >= 150 ? '보색이라 서로를 선명하게 살려 줘요' : d >= 100 ? '분리 보색에 가까워 경쾌해요' : '색상 차이가 어중간해요. 더 가깝게(유사색) 또는 더 멀게(보색) 골라 봐요';
      res.info.push(`포인트 색과 ${chroma.n} 색은 ${rel}.`);
    }
    const woody = h => { const c = lab(h); return c.h > 35 && c.h < 95 && c.C > 8 && c.C < 50; };
    if (woody(s.floor) && woody(s.wood)) {
      const a1 = lab(s.floor), a2 = lab(s.wood);
      if (hdiff(a1.h, a2.h) >= 12 && dE(s.floor, s.wood) >= 8 && Math.abs(a1.L - a2.L) < 35) res.warn.push('바닥과 나무 가구의 나무 톤(노란빛·붉은빛)이 서로 달라요. 같은 톤으로 맞추거나, 밝은 바닥 + 아주 짙은 가구처럼 확실히 다르게.');
      else res.good.push('바닥과 나무 가구의 나무 톤이 어울려요.');
    }
    res.score = Math.max(0, 100 - 10 * res.warn.length);
    res.L = { wall: Lw, floor: Lf, sofa: Ls, accent: La };
    res.loud = loud;
    res.mainHue = chroma ? lab(chroma.c).h : null;
    return res;
  }

  /* ---------- 과제 ---------- */
  const TASKS = [
    { n: '60·30·10 지키기', d: '가장 넓은 색 55~68%, 두 번째 20~38%, 그리고 12% 이하의 포인트 하나.',
      ok: (s, a) => a.groups[0].w >= 55 && a.groups[0].w <= 68 && a.groups[1] && a.groups[1].w >= 20 && a.groups[1].w <= 38 && a.good.some(t => t.includes('포인트가 돼요')) },
    { n: '톤온톤 거실', d: '색이 있는 면은 모두 색상 차이 40° 이내, 밝기는 가장 밝은 곳과 어두운 곳이 35 이상 차이.',
      ok: s => { const c = surfaces(s).map(x => lab(x.c)); const ch = c.filter(x => x.C > 8); if (ch.length < 2) return false; const h0 = ch[0].h; const Ls = c.map(x => x.L); return ch.every(x => hdiff(x.h, h0) <= 40) && Math.max(...Ls) - Math.min(...Ls) >= 35; } },
    { n: '보색 포인트 하나', d: '주된 색과 반대편(150~210°)인 포인트 색을 작은 면적에만.',
      ok: (s, a) => a.mainHue !== null && lab(s.accent).C >= 25 && hdiff(a.mainHue, lab(s.accent).h) >= 150 && a.loud <= 12 },
    { n: '무채색 + 나무 하나', d: '벽·천장·소파·러그·포인트는 무채색, 색은 바닥이나 나무 가구에서만.',
      ok: s => ['wall', 'ceiling', 'sofa', 'rug', 'accent'].every(k => lab(s[k] === 'same' ? s.wall : s[k]).C < 8) && (lab(s.wood).C >= 10 || lab(s.floor).C >= 10) },
    { n: '따뜻한 뉴트럴', d: '색이 있는 면은 모두 따뜻한 쪽, 포인트 말고는 채도 40 이하.',
      ok: s => surfaces(s).every(x => { const c = lab(x.c); if (c.C < 10) return true; const warm = c.h < 110 || c.h > 330; return warm && (x.k === 'accent' || c.C <= 40); }) }
  ];

  /* ---------- 방 그리기 (한 점 투시) ---------- */
  // 오른쪽 벽 위의 점: u(0 앞~1 안쪽), v(0 위~1 아래)
  const rw = (u, v) => { const x = 800 - 220 * u, t = 90 * u, b = 520 - 190 * u; return [x, t + (b - t) * v]; };
  const lw = (u, v) => { const x = 220 * u, t = 90 * u, b = 520 - 190 * u; return [x, t + (b - t) * v]; };
  const poly = pts => pts.map(p => p.join(',')).join(' ');

  function patternDef(id, base, kind) {
    const t = tone(base);
    if (kind === 'stripe') return `<pattern id="${id}" width="36" height="36" patternUnits="userSpaceOnUse"><rect width="36" height="36" fill="${base}"/><rect width="16" height="36" fill="${t}"/></pattern>`;
    if (kind === 'check') return `<pattern id="${id}" width="28" height="28" patternUnits="userSpaceOnUse"><rect width="28" height="28" fill="${base}"/><path d="M0 0H28M0 0V28" stroke="${t}" stroke-width="3"/></pattern>`;
    if (kind === 'dot') return `<pattern id="${id}" width="26" height="26" patternUnits="userSpaceOnUse"><rect width="26" height="26" fill="${base}"/><circle cx="13" cy="13" r="3.2" fill="${t}"/></pattern>`;
    if (kind === 'diamond') return `<pattern id="${id}" width="30" height="30" patternUnits="userSpaceOnUse"><rect width="30" height="30" fill="${base}"/><path d="M15 0L30 15L15 30L0 15Z" fill="none" stroke="${t}" stroke-width="1.6"/></pattern>`;
    if (kind === 'linen') return `<pattern id="${id}" width="6" height="6" patternUnits="userSpaceOnUse"><rect width="6" height="6" fill="${base}"/><path d="M0 3H6M3 0V6" stroke="${t}" stroke-width=".7" opacity=".7"/></pattern>`;
    return '';
  }

  function roomSVG(s, pre) {
    const ceil = s.ceiling === 'same' ? s.wall : s.ceiling;
    const pat = ['stripe', 'check', 'dot', 'diamond', 'linen'].includes(s.pattern);
    const wallFill = pat ? `url(#${pre}wp)` : s.wall;
    const leftFill = s.accentOn ? s.accentWall : wallFill;
    let d = `<defs>${pat ? patternDef(pre + 'wp', s.wall, s.pattern) : ''}
      <linearGradient id="${pre}fl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity=".16"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient>
      <linearGradient id="${pre}sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cfe3f2"/><stop offset="1" stop-color="#f4f8fb"/></linearGradient>
      <filter id="${pre}nz"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="3"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .18 0"/></filter>
      <filter id="${pre}bl"><feGaussianBlur stdDeviation="8"/></filter></defs>`;
    let g = '';
    // 천장
    g += `<polygon data-s="ceiling" points="0,0 800,0 580,90 220,90" fill="${ceil}"/><polygon points="0,0 800,0 580,90 220,90" fill="#fff" opacity=".08" pointer-events="none"/>`;
    // 벽
    g += `<rect data-s="wall" x="220" y="90" width="360" height="240" fill="${wallFill}"/>`;
    g += `<polygon data-s="wall" points="800,0 580,90 580,330 800,520" fill="${wallFill}"/><polygon points="800,0 580,90 580,330 800,520" fill="#000" opacity=".035" pointer-events="none"/>`;
    g += `<polygon data-s="${s.accentOn ? 'accentWall' : 'wall'}" points="0,0 220,90 220,330 0,520" fill="${leftFill}"/><polygon points="0,0 220,90 220,330 0,520" fill="#000" opacity=".07" pointer-events="none"/>`;
    // 웨인스코팅
    if (s.pattern === 'wainscot') {
      const v = 0.62, p = s.accentWall, ln = tone(p);
      g += `<rect data-s="accentWall" x="220" y="${330 - 240 * (1 - v)}" width="360" height="${240 * (1 - v)}" fill="${p}"/>`;
      g += `<polygon data-s="accentWall" points="${poly([rw(0, v), rw(1, v), rw(1, 1), rw(0, 1)])}" fill="${p}"/>`;
      if (!s.accentOn) g += `<polygon data-s="accentWall" points="${poly([lw(0, v), lw(1, v), lw(1, 1), lw(0, 1)])}" fill="${p}" />`;
      for (let i = 0; i < 4; i++) { const x0 = 232 + i * 88; g += `<rect x="${x0}" y="${330 - 240 * (1 - v) + 14}" width="76" height="${240 * (1 - v) - 30}" fill="none" stroke="${ln}" stroke-width="2" pointer-events="none"/>`; }
      g += `<line x1="220" y1="${330 - 240 * (1 - v)}" x2="580" y2="${330 - 240 * (1 - v)}" stroke="${ln}" stroke-width="4" pointer-events="none"/>`;
    }
    // 창 (오른쪽 벽)
    const wp = [rw(0.22, 0.2), rw(0.62, 0.2), rw(0.62, 0.66), rw(0.22, 0.66)];
    g += `<polygon points="${poly(wp)}" fill="url(#${pre}sky)" stroke="#fff" stroke-width="6"/>`;
    g += `<line x1="${rw(0.42, 0.2)[0]}" y1="${rw(0.42, 0.2)[1]}" x2="${rw(0.42, 0.66)[0]}" y2="${rw(0.42, 0.66)[1]}" stroke="#fff" stroke-width="5"/>`;
    // 바닥
    g += `<polygon data-s="floor" points="0,520 800,520 580,330 220,330" fill="${s.floor}"/>`;
    const lc = lab(s.floor).L > 50 ? 'rgba(0,0,0,.14)' : 'rgba(255,255,255,.1)';
    if (s.floorType === 'plank' || s.floorType === 'tile') {
      const N = s.floorType === 'tile' ? 8 : 12;
      for (let i = 1; i < N; i++) { const t = i / N; g += `<line x1="${220 + 360 * t}" y1="330" x2="${800 * t}" y2="520" stroke="${lc}" stroke-width="1.4" pointer-events="none"/>`; }
      const M = s.floorType === 'tile' ? 6 : 0;
      for (let k = 1; k < M; k++) { const y = 330 + 190 * (k / M) ** 1.6, f = (y - 330) / 190; g += `<line x1="${220 - 220 * f}" y1="${y}" x2="${580 + 220 * f}" y2="${y}" stroke="${lc}" stroke-width="1.4" pointer-events="none"/>`; }
    } else if (s.floorType === 'concrete') {
      g += `<polygon points="0,520 800,520 580,330 220,330" filter="url(#${pre}nz)" pointer-events="none"/>`;
    }
    g += `<polygon points="0,520 800,520 580,330 220,330" fill="url(#${pre}fl)" pointer-events="none"/>`;
    // 창빛
    g += `<polygon points="${poly([rw(0.22, 1.1), rw(0.62, 1.05), [430, 470], [300, 520]])}" fill="#fff" opacity=".12" filter="url(#${pre}bl)" pointer-events="none"/>`;
    // 걸레받이
    g += `<line x1="220" y1="328" x2="580" y2="328" stroke="${tone(s.wall)}" stroke-width="5" pointer-events="none"/>`;
    // 선반 (왼쪽 벽)
    [0.42, 0.58].forEach((v, i) => {
      const a = lw(0.38, v), b = lw(0.72, v);
      g += `<polygon data-s="wood" points="${a[0]},${a[1]} ${b[0]},${b[1]} ${b[0]},${b[1] + 7} ${a[0]},${a[1] + 9}" fill="${s.wood}"/>`;
      const books = i ? [[0.44, 26, s.accent], [0.5, 30, '#e9e5dc'], [0.55, 22, '#3a3a3a']] : [[0.6, 24, '#d8d2c6'], [0.65, 32, s.accent]];
      books.forEach(([u, h, c]) => { const p = lw(u, v); g += `<rect x="${p[0] - 5}" y="${p[1] - h}" width="10" height="${h}" fill="${c}" data-s="${c === s.accent ? 'accent' : ''}"/>`; });
    });
    // 액자
    g += `<rect data-s="wood" x="340" y="128" width="120" height="92" fill="${s.wood}"/><rect x="348" y="136" width="104" height="76" fill="#f7f4ee"/>`;
    g += `<circle data-s="accent" cx="380" cy="176" r="22" fill="${s.accent}"/><rect x="398" y="156" width="40" height="46" fill="${s.sofa}" opacity=".9"/><line x1="356" y1="200" x2="444" y2="200" stroke="#333" stroke-width="1.5"/>`;
    // 러그
    g += `<polygon data-s="rug" points="232,362 568,362 650,474 150,474" fill="${s.rug}"/><polygon points="250,368 550,368 622,466 178,466" fill="none" stroke="${tone(s.rug)}" stroke-width="3" pointer-events="none"/>`;
    // 소파
    g += `<ellipse cx="400" cy="350" rx="170" ry="14" fill="#000" opacity=".18" filter="url(#${pre}bl)" pointer-events="none"/>`;
    g += `<g data-s="sofa"><rect x="266" y="240" width="268" height="62" rx="16" fill="${s.sofa}"/><rect x="258" y="292" width="284" height="50" rx="12" fill="${shade(s.sofa, lab(s.sofa).L > 50 ? -0.05 : 0.06)}"/>
      <rect x="244" y="266" width="40" height="80" rx="14" fill="${s.sofa}"/><rect x="516" y="266" width="40" height="80" rx="14" fill="${s.sofa}"/></g>`;
    g += `<rect data-s="wood" x="264" y="342" width="8" height="14" fill="${s.wood}"/><rect data-s="wood" x="528" y="342" width="8" height="14" fill="${s.wood}"/>`;
    g += `<rect data-s="accent" x="296" y="252" width="62" height="48" rx="12" fill="${s.accent}" transform="rotate(-6 327 276)"/><rect x="440" y="254" width="58" height="46" rx="12" fill="${shade(s.accent, 0.45)}" transform="rotate(5 469 277)" data-s="accent"/>`;
    // 커피테이블
    g += `<polygon data-s="wood" points="330,388 470,388 492,410 308,410" fill="${s.wood}"/><rect data-s="wood" x="308" y="410" width="184" height="8" fill="${shade(s.wood, -0.18)}"/>`;
    g += `<rect x="318" y="418" width="7" height="30" fill="${shade(s.wood, -0.25)}"/><rect x="475" y="418" width="7" height="30" fill="${shade(s.wood, -0.25)}"/>`;
    g += `<ellipse data-s="accent" cx="420" cy="392" rx="16" ry="5" fill="${s.accent}"/><rect data-s="accent" x="408" y="368" width="24" height="24" rx="10" fill="${s.accent}"/>`;
    // 화분, 스탠드
    g += `<path d="M78 470 L118 470 L112 508 L84 508 Z" fill="#6b5a4a"/><g fill="#5f7a54"><ellipse cx="98" cy="430" rx="16" ry="40" transform="rotate(-20 98 430)"/><ellipse cx="102" cy="436" rx="14" ry="36" transform="rotate(25 102 436)"/><ellipse cx="96" cy="420" rx="10" ry="34"/></g>`;
    g += `<line x1="610" y1="200" x2="610" y2="360" stroke="#2a2a2a" stroke-width="3"/><path d="M584 168 L636 168 L646 204 L574 204 Z" fill="#f3ecdf"/><ellipse cx="610" cy="362" rx="18" ry="5" fill="#2a2a2a"/>`;
    return `<svg viewBox="0 0 800 520" role="img" aria-label="색을 입힌 거실 투시도">${d}${g}</svg>`;
  }

  /* ---------- 화면 ---------- */
  const st = { s: Object.assign({}, SP.PRESETS[0].s), act: 'wall', v3d: false };

  function swatchFor(k) { return SP.SWATCH[k] || []; }
  function render() {
    const s = st.s;
    const rb = document.getElementById('roomBox'), c3 = document.getElementById('c3d');
    rb.hidden = st.v3d; c3.hidden = !st.v3d;
    document.getElementById('cv2d').setAttribute('aria-pressed', !st.v3d);
    document.getElementById('cv3d').setAttribute('aria-pressed', st.v3d);
    document.getElementById('chint').textContent = st.v3d ? '거실 평면(가구 배치 탭의 내 거실, 비어 있으면 예시)에 지금 고른 색을 입혔어요. 한 손가락으로 돌리고 두 손가락으로 확대해요.' : '방의 벽·바닥·소파를 누르면 그 면의 색을 고를 수 있어요.';
    if (st.v3d) { if (SP.three && document.body.dataset.tab === 'color') { const r = SP.layout.colorRoom(); SP.three.show(c3, { sc: r.sc, items: r.items, colors: s, bg: getComputedStyle(c3).backgroundColor }); } }
    else rb.innerHTML = roomSVG(s, 'm');
    document.getElementById('surfs').innerHTML = SP.SURF.map(([k, n]) => {
      const c = k === 'ceiling' && s.ceiling === 'same' ? s.wall : s[k];
      return `<button type="button" class="surf" data-k="${k}" aria-pressed="${st.act === k}"><i style="background:${c}"></i>${n}</button>`;
    }).join('');
    const act = st.act, cur = act === 'ceiling' && s.ceiling === 'same' ? s.wall : s[act];
    document.getElementById('editTitle').textContent = SP.SURF.find(x => x[0] === act)[1];
    document.getElementById('pick').value = cur;
    document.getElementById('hexOut').textContent = cur.toUpperCase();
    document.getElementById('chips').innerHTML = swatchFor(act).map(([n, c]) =>
      `<button type="button" class="chip" data-c="${c}" title="${n}"><i style="background:${c === 'same' ? s.wall : c}"></i>${n}</button>`).join('');
    document.getElementById('accentOn').checked = !!s.accentOn;
    document.getElementById('pattern').value = s.pattern;
    document.getElementById('floorType').value = s.floorType;
    // 분석
    const a = analyze(s);
    document.getElementById('cScore').textContent = a.score;
    document.getElementById('cMeter').style.width = a.score + '%';
    document.getElementById('bar').innerHTML = a.groups.map((g, i) => {
      const L = lab(g.c).L;
      return `<div style="width:${g.w}%;background:${g.c};color:${L > 60 ? '#141414' : '#fff'}" title="${g.names.join(', ')}"><b>${g.w}%</b><span>${i === 0 ? '주조' : i === 1 ? '보조' : (g.w <= 12 && (lab(g.c).C >= 25 || Math.abs(lab(g.c).L - lab(a.groups[0].c).L) >= 30)) ? '포인트' : ''}</span></div>`;
    }).join('');
    document.getElementById('barNames').innerHTML = a.groups.map(g => `<li><i style="background:${g.c}"></i>${g.names.join('·')} <b>${g.w}%</b></li>`).join('');
    document.getElementById('cFeed').innerHTML = a.warn.map(t => `<li class="warn">${t}</li>`).join('') + a.info.map(t => `<li class="info">${t}</li>`).join('') + a.good.map(t => `<li class="good">${t}</li>`).join('');
    document.getElementById('tasks').innerHTML = TASKS.map(t => {
      const ok = t.ok(s, a);
      return `<li class="${ok ? 'done' : ''}"><b>${ok ? '통과' : '도전'}</b><div><strong>${t.n}</strong><p>${t.d}</p></div></li>`;
    }).join('');
    SP.save && SP.save();
  }

  function set(k, v) { st.s[k] = v; render(); }

  function randomize() {
    const pick = a => a[Math.floor(Math.random() * a.length)][1];
    const s = st.s;
    ['wall', 'floor', 'sofa', 'rug', 'wood', 'accent'].forEach(k => s[k] = pick(SP.SWATCH[k]));
    s.accentWall = pick(SP.SWATCH.accentWall); s.accentOn = Math.random() < 0.35;
    s.ceiling = Math.random() < 0.7 ? '#ffffff' : pick(SP.SWATCH.ceiling.slice(0, 3));
    s.pattern = Math.random() < 0.6 ? 'none' : pick(SP.PATTERNS);
    s.floorType = pick(SP.FLOORS);
    render();
  }

  function init() {
    document.getElementById('pattern').innerHTML = SP.PATTERNS.map(([v, n]) => `<option value="${v}">${n}</option>`).join('');
    document.getElementById('floorType').innerHTML = SP.FLOORS.map(([v, n]) => `<option value="${v}">${n}</option>`).join('');
    document.getElementById('presets').innerHTML = SP.PRESETS.map((p, i) => `<button type="button" class="preset" data-p="${i}">
      <span class="strip">${['wall', 'accentWall', 'floor', 'sofa', 'rug', 'wood', 'accent'].filter(k => k !== 'accentWall' || p.s.accentOn || p.s.pattern === 'wainscot').map(k => `<i style="background:${p.s[k]}"></i>`).join('')}</span>
      <b>${p.n}</b><span class="pd">${p.d}</span></button>`).join('');
    document.getElementById('presets').addEventListener('click', e => { const b = e.target.closest('.preset'); if (b) { st.s = Object.assign({}, SP.PRESETS[+b.dataset.p].s); render(); } });
    document.getElementById('surfs').addEventListener('click', e => { const b = e.target.closest('.surf'); if (b) { st.act = b.dataset.k; render(); } });
    document.getElementById('roomBox').addEventListener('click', e => { const t = e.target.closest('[data-s]'); if (t && t.dataset.s) { st.act = t.dataset.s; if (t.dataset.s === 'accentWall' && !st.s.accentOn && st.s.pattern !== 'wainscot') st.act = 'wall'; render(); document.getElementById('editor').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } });
    document.getElementById('chips').addEventListener('click', e => { const b = e.target.closest('.chip'); if (b) set(st.act, b.dataset.c); });
    document.getElementById('pick').addEventListener('input', e => set(st.act, e.target.value));
    document.getElementById('accentOn').addEventListener('change', e => set('accentOn', e.target.checked));
    document.getElementById('pattern').addEventListener('change', e => set('pattern', e.target.value));
    document.getElementById('floorType').addEventListener('change', e => set('floorType', e.target.value));
    document.getElementById('randBtn').onclick = randomize;
    document.getElementById('cv2d').onclick = () => { st.v3d = false; SP.three && SP.three.hide(); render(); };
    document.getElementById('cv3d').onclick = () => { st.v3d = true; render(); };
    render();
  }

  SP.color = { init, st, analyze, roomSVG, lab, render };
})();
