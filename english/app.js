/* Loom 미니앱 v1
   - 데이터: window.EN_DATA (노션 6개 영어 DB + 말하기 기록) / window.CLINIC (잉클 발음 클리닉) / window.CHANNEL_SURVEY (유튜브 전수조사 126편) / window.EN_STATS
   - 저장: localStorage 키를 항목별로 분리 (en.srs.<id>, en.bm.<id>, en.prefs, en.activity)
   - 수정 포인트: 데이터는 data.js / clinic.js / channel.js (재생성 스크립트 work/english-app/prep_data.py), 화면·로직은 이 파일과 style.css */
(() => {
  'use strict';
  const ITEMS = window.EN_DATA || [];
  const CL = window.CLINIC || { vowels: [], consonants: [], rVowels: [], extras: [], roadmap: [], principles: [], channel: {} };
  const SV = window.CHANNEL_SURVEY || { videos: [], playlists: [], counts: {} };
  const ST = window.EN_STATS || {};

  const SRC_LABEL = {
    word: '단어', phrase: '구문', sentence: '문장', integrated: '통합DB', bw: 'Blinkist 단어', bs: 'Blinkist 표현',
    pickle_word: '피클 단어', pickle_phrase: '피클 표현', pickle_frame: '문장 틀', speaking: '말하기 기록', kuseul: '구슬쌤'
  };
  const SRC_ORDER = ['word', 'phrase', 'sentence', 'bw', 'bs', 'integrated', 'pickle_word', 'pickle_phrase', 'pickle_frame', 'kuseul', 'speaking'];

  /* ---------- tiny helpers ---------- */
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nf = (n) => Number(n || 0).toLocaleString('ko-KR');
  /* ---------- 카드 뒷면 가독성 헬퍼 (2026-12-28) ----------
     - 구슬쌤(kuseul) 카드의 원어민 뉘앙스 [상황 N · 라벨] · 관련 표현 · 핵심 표현 · 팁 줄(💡)을
       토스형 구조(상황 카드 · 인용/해석 분리 · 표현 칩 · 핵심 표현 리스트)로 렌더링.
     - 다른 출처 카드도 같은 헬퍼를 쓰되 패턴이 맞을 때만 보수적으로 적용하고, 원문 텍스트는 100% 보존한다. */
  const NU_OPEN = '([{（「『';
  const NU_CLOSE = ')]}）」』';
  const NU_ALNUM_RE = /[A-Za-z0-9]/;
  function nuSplitTop(str, sep) {
    const s = String(str == null ? '' : str);
    const out = []; let cur = ''; let depth = 0;
    for (let k = 0; k < s.length; k++) {
      if (depth === 0 && s.startsWith(sep, k)) { out.push(cur); cur = ''; k += sep.length - 1; continue; }
      const ch = s[k];
      if (NU_OPEN.includes(ch)) depth++;
      else if (NU_CLOSE.includes(ch)) depth = Math.max(0, depth - 1);
      cur += ch;
    }
    out.push(cur);
    return out;
  }
  // 따옴표('...' / "...") 안 영어 표현과 바로 뒤 (한글 해석)을 토큰으로 분리.
  // wouldn't / I'm 같은 내부 아포스트로피(앞뒤 모두 영숫자)는 구분자로 보지 않는다.
  function nuQuoteTokens(text) {
    const s = String(text == null ? '' : text);
    const toks = []; let buf = ''; let i = 0;
    const flush = () => { if (buf) { toks.push({ t: 'text', v: buf }); buf = ''; } };
    while (i < s.length) {
      const ch = s[i];
      if (ch === "'" || ch === '"') {
        const prev = i > 0 ? s[i - 1] : '';
        const next = i + 1 < s.length ? s[i + 1] : '';
        if (ch === "'" && NU_ALNUM_RE.test(prev) && NU_ALNUM_RE.test(next)) { buf += ch; i++; continue; }
        if (!prev || !NU_ALNUM_RE.test(prev)) {
          let close = -1;
          for (let j = i + 1; j < s.length; j++) {
            if (s[j] !== ch) continue;
            const pj = s[j - 1] || '', nj = s[j + 1] || '';
            if (ch === "'" && NU_ALNUM_RE.test(pj) && NU_ALNUM_RE.test(nj)) continue;
            close = j; break;
          }
          if (close > i + 1) {
            const raw = s.slice(i, close + 1);
            const inner = s.slice(i + 1, close);
            let end = close;
            let glossRaw = '';
            let sp = close + 1;
            while (sp < s.length && s[sp] === ' ') sp++;
            if (s[sp] === '(') {
              let depth = 0, pEnd = -1;
              for (let k = sp; k < s.length; k++) {
                if (s[k] === '(') depth++;
                else if (s[k] === ')') { depth--; if (depth === 0) { pEnd = k; break; } }
              }
              if (pEnd > sp) {
                const cand = s.slice(sp, pEnd + 1);
                if (/[\uac00-\ud7a3]/.test(cand)) { glossRaw = cand; end = pEnd; }
              }
            }
            flush();
            toks.push({ t: 'q', raw, inner, glossRaw });
            i = end + 1;
            continue;
          }
        }
      }
      buf += ch; i++;
    }
    flush();
    return toks;
  }
  function nuIsSentenceQuote(inner) {
    const noParen = String(inner || '').replace(/\([^)]*\)/g, ' ');
    if (/[.?!]/.test(noParen)) return true;
    const words = noParen.match(/[A-Za-z][A-Za-z'’\-]*/g) || [];
    return words.length >= 2;
  }
  function nuInlineHTML(text) {
    const toks = nuQuoteTokens(text);
    let html = '';
    for (const tk of toks) {
      if (tk.t === 'text') { html += `<span class="nuance-text">${esc(tk.v)}</span>`; continue; }
      const qCls = nuIsSentenceQuote(tk.inner) ? 'nuance-quote' : 'nuance-term';
      html += `<span class="${qCls}">${esc(tk.raw)}</span>`;
      if (tk.glossRaw) html += `<span class="nuance-gloss">${esc(tk.glossRaw)}</span>`;
    }
    return html;
  }
  function nuBodyHTML(text) {
    const toks = nuQuoteTokens(text);
    let html = '';
    for (let idx = 0; idx < toks.length; idx++) {
      const tk = toks[idx];
      if (tk.t === 'text') { html += `<span class="nuance-text">${esc(tk.v)}</span>`; continue; }
      const sent = nuIsSentenceQuote(tk.inner);
      const qCls = sent ? 'nuance-quote' : 'nuance-term';
      if (sent && tk.glossRaw) {
        const prev = toks[idx - 1];
        const before = prev && prev.t === 'text' ? prev.v.replace(/\s+$/, '') : '';
        const atBoundary = !before || /[.!?…—:;)\]"'’”]$/.test(before);
        const nextTk = toks[idx + 1];
        const afterRaw = nextTk && nextTk.t === 'text' ? nextTk.v : '';
        const after = afterRaw.replace(/^\s+/, '');
        const endsHere = !after || /^[.!?,;:)\]》」』]/.test(after) || /^[—–]/.test(after);
        if (atBoundary && endsHere) {
          let tail = '';
          if (after && /^[.!?,;:]/.test(after)) {
            tail = after[0];
            const lead = afterRaw.length - after.length;
            nextTk.v = afterRaw.slice(lead + 1);
          }
          html += `<div class="nuance-quote-block"><span class="nuance-quote">${esc(tk.raw)}</span><span class="nuance-gloss">${esc(tk.glossRaw)}${tail ? `<span class="nuance-tail">${esc(tail)}</span>` : ''}</span></div>`;
          continue;
        }
      }
      html += `<span class="${qCls}">${esc(tk.raw)}</span>`;
      if (tk.glossRaw) html += `<span class="nuance-gloss">${esc(tk.glossRaw)}</span>`;
    }
    return html;
  }
  function nuanceSectionHTML(it) {
    if (!it || !it.n) return '';
    const n = String(it.n);
    const re = /\[상황\s*(\d+)\s*(?:·\s*([^\]]+?))?\]/g;
    const hs = [];
    let m;
    while ((m = re.exec(n))) hs.push({ start: m.index, end: re.lastIndex, num: m[1], label: (m[2] || '').trim() });
    if (hs.length) {
      let inner = '';
      const lead = n.slice(0, hs[0].start).trim();
      if (lead) inner += `<div class="nuance-plain">${nuBodyHTML(lead)}</div>`;
      inner += '<div class="nuance-list">';
      for (let k = 0; k < hs.length; k++) {
        const h = hs[k];
        const body = n.slice(h.end, k + 1 < hs.length ? hs[k + 1].start : n.length).trim();
        inner += `<div class="nuance-card"><div class="nuance-chip"><span class="nuance-chip-n">상황 ${esc(h.num)}</span>${h.label ? `<span class="nuance-chip-l">${esc(h.label)}</span>` : ''}</div><div class="nuance-body">${nuBodyHTML(body)}</div></div>`;
      }
      inner += '</div>';
      return `<div class="nuance-sec mt12"><div class="nuance-lbl">원어민 뉘앙스</div>${inner}</div>`;
    }
    return `<div class="nuance-sec mt12"><div class="nuance-lbl">원어민 뉘앙스</div><div class="nuance-plain">${nuBodyHTML(n)}</div></div>`;
  }
  function nuanceLabelOfR(it) {
    return it.s === 'sentence' ? '핵심 표현' : it.o === '문장 틀' ? '관련 틀' : '관련 표현';
  }
  /* ---------- 관련 표현 칩 ↔ EN_DATA 사전 연결 (2026-12-29) ----------
     - 모든 출처의 r(관련 표현)을 kuseul과 같은 pill 칩(.expr-chip)으로 렌더.
     - 표제어 소문자 인덱스(t.trim().toLowerCase() → i)를 한 번만 만들어, 칩의 영어 후보가
       기존 카드와 같으면 버튼(.expr-chip.link, data-expr-open)으로 만들어 그 카드 상세 시트를 연다.
       (현재 보고 있는 카드 자신과 같으면 링크하지 않고, 매칭이 없으면 회색 칩으로 둔다.) */
  let _exprLookup = null;
  function exprLookup() {
    if (_exprLookup) return _exprLookup;
    const byTitle = new Map();
    const byId = new Map();
    for (let k = 0; k < ITEMS.length; k++) {
      const row = ITEMS[k];
      if (!row || row.t == null) continue;
      byId.set(row.i, row);
      const key = String(row.t).trim().toLowerCase();
      if (key && !byTitle.has(key)) byTitle.set(key, row.i);
    }
    _exprLookup = { byTitle, byId };
    return _exprLookup;
  }
  function exprNormKey(s) {
    return String(s == null ? '' : s)
      .replace(/[’‘`]/g, "'").replace(/[“”]/g, '"')
      .replace(/\s+/g, ' ').trim().toLowerCase()
      .replace(/^["'“”‘’]+|["'“”‘’]+$/g, '')
      .replace(/[.?!]+$/, '').trim();
  }
  // 칩 텍스트에서 표제어 후보 키를 뽑는다: 전체 → 한글 라벨(유의어:) 제거 → 괄호 주석 제거 → 둘 다.
  // 예) 'subliminally(부사: 잠재의식적으로)' → subliminally / 'overlook (a fee)' → 전체 → overlook
  function exprTargetFor(text, selfId) {
    const byTitle = exprLookup().byTitle;
    const raw = String(text == null ? '' : text);
    const noLabel = raw.replace(/^[가-힣A-Za-z]{1,8}\s*[:：]\s*/, '');
    const stripParen = (x) => {
      let s = x;
      for (let k = 0; k < 3; k++) {
        const y = s.replace(/\s*[([（【][^()\[\]（）【】]*[)\]）】]\s*$/, '');
        if (y === s) break;
        s = y;
      }
      return s.trim();
    };
    const cands = [];
    const add = (x) => { const n = exprNormKey(x); if (n && cands.indexOf(n) < 0) cands.push(n); };
    add(raw); add(noLabel); add(stripParen(raw)); add(stripParen(noLabel));
    for (let k = 0; k < cands.length; k++) {
      const id = byTitle.get(cands[k]);
      if (!id) continue;
      if (selfId && id === selfId) return ''; // 현재 표시 중인 카드 자신은 링크하지 않는다
      return id;
    }
    return '';
  }
  // 비-kuseul 출처의 쉼표 분리: 쉼표 목록은 나누되, 문장 속 쉼표(예: 'Excuse me, coming through.')는 합쳐 둔다.
  function exprCommaSplit(seg) {
    const s = String(seg == null ? '' : seg).trim();
    const ps = nuSplitTop(s, ',').map(x => x.trim()).filter(Boolean);
    if (ps.length < 2) return s ? [s] : [];
    const sentEnd = (p) => /[.!?…]$/.test(p) && !/\.\.\.$/.test(p);
    const altLike = (p) => sentEnd(p) || p.indexOf('...') >= 0 || p.indexOf('…') >= 0;
    if (ps.every(altLike)) return ps;   // 'A?, B?, C?' 처럼 모두 대안 문장이면 나눈다
    if (ps.some(sentEnd)) return [s];   // 문장 속 쉼표는 나누지 않는다
    return ps;
  }
  function exprChipTextHTML(v) {
    const m = /^(.*?)(\s*\([^()]*[가-힣][^()]*\))$/.exec(v);
    if (m && m[1].trim()) {
      const gap = /^\s/.test(m[2]) ? ' sp' : '';
      return `${esc(m[1])}<span class="expr-gloss${gap}">${esc(m[2])}</span>`;
    }
    return esc(v);
  }
  function exprChipHTML(p, it, extra) {
    const targetId = exprTargetFor(p.v, it && it.i);
    const inner = exprChipTextHTML(p.v);
    const cls = 'expr-chip' + (extra ? ' ' + extra : '') + (p.note ? ' note' : '');
    if (targetId) {
      return `<button type="button" class="${cls} link" data-expr-open="${esc(targetId)}" aria-label="${esc(p.v)} — 관련 카드 열기">${inner}</button>`;
    }
    return `<span class="${cls}">${inner}</span>`;
  }
  /* ---------- 반의어 칩 (2026-12-31) ----------
     - it.ant: 'ignore (무시하다); overlook (간과하다)' 또는 문자열 배열.
     - 관련 표현과 같은 pill 칩을 로즈 틴트(.ant-chip)로 표시하고, EN_DATA에 있는 단어면 눌러서 카드를 연다.
     - ant가 없으면 아예 렌더하지 않는다(빈 줄 금지). */
  function antListOf(it) {
    if (!it || !it.ant) return [];
    const raw = Array.isArray(it.ant) ? it.ant.join('; ') : String(it.ant);
    return nuSplitTop(raw, ';').map(x => x.trim()).filter(Boolean);
  }
  function antSectionHTML(it) {
    const list = antListOf(it);
    if (!list.length) return '';
    const chips = list.map(v => exprChipHTML({ v, note: false }, it, 'ant-chip')).join('');
    return `<div class="ant-sec"><div class="ant-lbl">반의어 <span class="ant-arrow" aria-hidden="true">↔</span></div><div class="expr-chips ant-chips">${chips}</div></div>`;
  }
  // 칩 표제어의 기본형 키: 앞의 '유의어:' 같은 라벨과 괄호 뜻을 떼고 소문자 비교.
  // 예) 'recognition (명사: 인식·인정)'과 'recognition' → 둘 다 'recognition'
  function exprHeadKey(v) {
    let s = String(v == null ? '' : v).trim();
    s = s.replace(/^[가-힣A-Za-z]{1,8}\s*[:：]\s*/, '');
    const m = /[([（【]/.exec(s);
    if (m && m.index > 0) s = s.slice(0, m.index);
    return exprNormKey(s);
  }
  // 같은 기본형 표제어가 중복되면 처음 것(뜻 설명이 더 자세한 앞의 칩)만 남긴다. 원문 r 데이터는 그대로 둔다.
  function dedupeRelatedParts(parts) {
    const seen = new Set();
    const out = [];
    for (let k = 0; k < parts.length; k++) {
      const key = exprHeadKey(parts[k].v);
      if (key) {
        if (seen.has(key)) continue;
        seen.add(key);
      }
      out.push(parts[k]);
    }
    return out;
  }
  function exprSectionHTML(it) {
    const antHTML = antSectionHTML(it);
    if (!it || !it.r) return antHTML ? `<div class="small mt8 expr-sec">${antHTML}</div>` : '';
    const raw = String(it.r);
    const label = nuanceLabelOfR(it);
    const isKu = it.s === 'kuseul';
    const segs = nuSplitTop(raw, ';').map(x => x.trim()).filter(Boolean);
    const parts = [];
    segs.forEach((seg, si) => {
      const chunks = isKu ? nuSplitTop(seg, ',') : exprCommaSplit(seg);
      chunks.forEach(p => {
        nuSplitTop(p, ' / ').forEach(q => {
          const v = q.trim();
          if (v) parts.push({ v, note: isKu && si > 0 });
        });
      });
    });
    const useChips = parts.length > 0 && !/\n/.test(raw);
    if (!useChips) return `<div class="small mt8 expr-sec"><b class="dim">${label}</b><br>${esc(raw)}${antHTML}</div>`;
    const chips = dedupeRelatedParts(parts).map(p => exprChipHTML(p, it)).join('');
    return `<div class="small mt8 expr-sec"><b class="dim">${label}</b><div class="expr-chips">${chips}</div>${antHTML}</div>`;
  }
  function nuanceLabelOfX(it) {
    const hasBars = String(it.x || '').includes(' / ');
    return it.s === 'bw' && !hasBars ? '원본 하이라이트' : it.s === 'phrase' ? '구문 구조' : it.s === 'sentence' ? '문장 구조·문법' : '핵심 표현';
  }
  function keyExprSectionHTML(it) {
    if (!it || !it.x) return '';
    const raw = String(it.x);
    const label = nuanceLabelOfX(it);
    if (it.s === 'kuseul' || it.s === 'word' || raw.includes(' / ')) {
      const items = nuSplitTop(raw, ' / ').map(s => s.trim()).filter(Boolean);
      if (items.length) {
        return `<div class="small mt8 keyexpr-sec"><b class="dim">${label}</b><div class="key-expr-list">${items.map(v => `<div class="key-expr-item">${esc(v)}</div>`).join('')}</div></div>`;
      }
    }
    return `<div class="small mt8"><b class="dim">${label}</b><br>${esc(raw)}</div>`;
  }
  function tipSectionHTML(it) {
    if (!it || !it.h) return '';
    // 2026-12-29: 모든 출처를 kuseul과 같은 노란 💡 팁 박스(.tip-line)로 통일
    return `<div class="tip-line small mt8">💡 <span class="tip-txt">${nuInlineHTML(it.h)}</span></div>`;
  }
  // 표제어 길이에 맞춘 큰 글자 크기(중앙 카드 확대 v3). 짧은 단어일수록 크게.
  function termPx(t, base) {
    const n = String(t == null ? '' : t).length;
    return n > 46 ? Math.round(base * 0.52) : n > 34 ? Math.round(base * 0.61) : n > 26 ? Math.round(base * 0.70) : n > 18 ? Math.round(base * 0.80) : n > 12 ? Math.round(base * 0.91) : base;
  }
  /* ---------- 긴 단어 자동 폰트 맞춤 (2026-12-24) ----------
     - 공백 없는 단일 단어는 단어 중간에서 절대 끊지 않는다(term-single + nowrap).
     - 렌더링 뒤 실제 컨테이너 폭(scrollWidth > clientWidth)을 재어 한 줄에 들어갈 때까지 1px씩 줄인다(최소 20px).
     - 30자 이상 초대형 복합어만 예외적으로 줄바꿈을 허용(term-break).
     - 공백 있는 표현·문장 틀·문장은 기존처럼 자연 줄바꿈(term-multi).
     - window.resize / 탭 전환 / 폰트 로드(document.fonts.ready) 때마다 다시 계산. */
  const TERM_MIN_PX = 20;
  const TERM_BREAK_LEN = 30;
  function fitTermEl(el) {
    if (!el || !el.isConnected || !el.clientWidth) return;
    const text = (el.textContent || '').trim();
    if (!text) return;
    let base = parseFloat(el.dataset.fitBase || '');
    if (!base) {
      // 처음 만난 표제어의 원래 크기(--ts 또는 인라인 font-size)를 기억한다
      base = parseFloat(getComputedStyle(el).fontSize) || 36;
      el.dataset.fitBase = String(base);
    }
    el.classList.remove('term-single', 'term-multi', 'term-break');
    if (/\s/.test(text)) { // 표현·문장 틀·문장: 낱말 경계에서 자연스럽게 줄바꿈
      el.classList.add('term-multi');
      el.style.fontSize = base + 'px';
      return;
    }
    if (text.length >= TERM_BREAK_LEN) { // 30자 이상 초대형 복합어만 줄바꿈 허용
      el.classList.add('term-break');
      let size = base;
      el.style.fontSize = size + 'px';
      while (size > TERM_MIN_PX && el.scrollWidth > el.clientWidth) { size -= 1; el.style.fontSize = size + 'px'; }
      return;
    }
    el.classList.add('term-single');
    let size = base;
    el.style.fontSize = size + 'px';
    while (size > TERM_MIN_PX && el.scrollWidth > el.clientWidth) { size -= 1; el.style.fontSize = size + 'px'; }
    if (el.scrollWidth > el.clientWidth) {
      // 최소 크기에서도 안 들어가는 매우 좁은 화면: 단어 중간 줄바꿈이라도 화면 밖으로 넘치지 않게
      el.classList.remove('term-single');
      el.classList.add('term-break');
    }
  }
  function fitTerms(root) {
    $$('.term', root || document).forEach(fitTermEl);
  }
  let termFitRaf = 0;
  function scheduleTermFit() {
    if (termFitRaf) cancelAnimationFrame(termFitRaf);
    termFitRaf = requestAnimationFrame(() => { termFitRaf = 0; fitTerms(document); });
  }
  // 발음 기호(IPA)는 단어·짧은 표현(4단어 이하)에만 보여 준다. 문장(it.s === 'sentence')과 긴 표현·예문은 생략.
  function ipaOf(it) {
    if (!it || !it.p) return '';
    if (it.s === 'sentence') return '';
    const words = String(it.t || '').trim().split(/\s+/).filter(Boolean).length;
    if (words > 4) return '';
    // 데이터에 섞인 마크다운 링크 표기([ˈrer.li](http://...))는 라벨만 남긴다
    return String(it.p).replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
  }
  /* ---------- Style B 미니멀 일러스트 (2026-12-28) ----------
     illus_map.js 의 window.EN_ILLUS: { 표제어 소문자: "images/illus/<word>.webp" }.
     대소문자 무시·trim 매칭. 매핑에 없는 단어는 아무것도 그리지 않아 기존 카드와 100% 동일하다.
     새 일러스트가 생기면 illus_map.js 한 줄만 늘리면 된다. */
  const ILLUS = (window.EN_ILLUS && typeof window.EN_ILLUS === 'object') ? window.EN_ILLUS : {};
  function illusOf(it) {
    if (!it) return '';
    const w = String(it.t || it.text || it.word || '').trim().toLowerCase();
    return (w && Object.prototype.hasOwnProperty.call(ILLUS, w) && ILLUS[w]) ? ILLUS[w] : '';
  }
  function illusHTML(it, place) {
    const src = illusOf(it);
    if (!src) return '';
    return `<figure class="fc-illus ${place}"><img src="${esc(src)}" alt="${esc(it.t)} 장면 일러스트" draggable="false"></figure>`;
  }
  /* 단어장(검색 목록) 행 썸네일 — 2026-12-28. illusOf(it) 없는 항목은 빈 문자열을 돌려 행 마크업이 그대로다. */
  function illusThumbHTML(it) {
    const src = illusOf(it);
    if (!src) return '';
    return `<span class="item-illus"><img src="${esc(src)}" alt="" loading="lazy" decoding="async" draggable="false"></span>`;
  }
  const IC = {
    star: (on) => `<svg viewBox="0 0 24 24" width="22" height="22" fill="${on ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M12 4.5l2.3 4.7 5.2.8-3.8 3.7.9 5.1L12 16.4l-4.6 2.4.9-5.1L4.5 10l5.2-.8z"/></svg>`,
    spk: `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/></svg>`,
    more: `<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><circle cx="12" cy="5" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="12" cy="19" r="1.6"/></svg>`,
    x: `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>`,
    play: `<svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor"><path d="M8 5.5v13l11-6.5z"/></svg>`,
    search: `<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>`
  };
  const todayKey = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const DAY = 86400000;
  const LS = {
    get(k, def) { try { const v = localStorage.getItem(k); return v == null ? def : JSON.parse(v); } catch (e) { return def; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
    del(k) { try { localStorage.removeItem(k); } catch (e) {} }
  };
  let toastTimer = null;
  function toast(msg, ms) {
    const el = $('#toast'); el.textContent = msg; el.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), ms || 1900);
  }
  function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function shuffle(arr, r) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

  /* ---------- speech: 정규화 → (단어 mp3) → 고품질 en-US TTS (2026-12-25 개선) ----------
     - 화면 글자는 그대로 두고 TTS로 넘기는 문자열만 normalizeSpeechText()로 다듬는다.
     - 검증된 단일 단어 mp3(EN_AUDIO)가 있으면 mp3 우선·실패 시 TTS 폴백. 표현·문장 틀·예문은 TTS.
     - 새 발음 요청이 오면 이전 Audio와 speechSynthesis를 즉시 취소하고 마지막 요청만 재생한다. */
  const speechOK = ('speechSynthesis' in window) && ('SpeechSynthesisUtterance' in window);
  let voices = [];
  function loadVoices() { if (!speechOK) return; try { voices = window.speechSynthesis.getVoices() || []; } catch (e) { voices = []; } }
  if (speechOK) { loadVoices(); try { window.speechSynthesis.addEventListener('voiceschanged', loadVoices); } catch (e) {} }

  function normalizeSpeechText(text) {
    let s = String(text == null ? '' : text);
    if (!s.trim()) return '';
    s = s.replace(/[\u2018\u2019\u201B]/g, "'").replace(/[\u201C\u201D\u201F]/g, '"').replace(/\u00A0/g, ' ');
    // 꺾쇠·괄호 안 한글 메모/품사 힌트와 [상황] 같은 꺾쇠 표기는 읽지 않는다
    s = s.replace(/\[[^\[\]]*[가-힣][^\[\]]*\]/g, ' ');
    s = s.replace(/\([^()]*[가-힣][^()]*\)/g, ' ');
    s = s.replace(/\{[^{}]*[가-힣][^{}]*\}/g, ' ');
    s = s.replace(/\[[^\[\]]*\]/g, ' ');
    // 남은 한글(설명·자리표시자)은 제거
    s = s.replace(/[가-힣]+/g, ' ');
    s = s.replace(/\(\s*\)|\[\s*\]|\{\s*\}/g, ' ');
    // 문법 자리표시자: sb → someone, sth → something
    s = s.replace(/\bsb\b/gi, (m) => (m[0] === m[0].toUpperCase() ? 'Someone' : 'someone'));
    s = s.replace(/\bsth\b/gi, (m) => (m[0] === m[0].toUpperCase() ? 'Something' : 'something'));
    s = s.replace(/\bsmb\b/gi, (m) => (m[0] === m[0].toUpperCase() ? 'Somebody' : 'somebody'));
    s = s.replace(/\bsmth\b/gi, (m) => (m[0] === m[0].toUpperCase() ? 'Something' : 'something'));
    // vs. → versus, & → and
    s = s.replace(/\bvs\.?(?=\s|$)/gi, 'versus');
    s = s.replace(/\s*&\s*/g, ' and ');
    // 숫자 범위·비율: 3~4, 10–20, 1:1
    s = s.replace(/(\d)\s*[~∼]\s*(\d)/g, '$1 to $2');
    s = s.replace(/(\d)\s*[–—-]\s*(\d)/g, '$1 to $2');
    s = s.replace(/(\d)\s*:\s*(\d)/g, '$1 to $2');
    // 슬래시 대안: 문장 경계 뒤의 '/'는 구분자만 지우고, 단어 사이는 'or'로 읽는다
    s = s.replace(/([.!?])\s*\/\s*/g, '$1 ');
    s = s.replace(/\s*\/\s*/g, ' or ');
    // 말줄임표(…)는 'dot dot dot'으로 읽히지 않게 짧은 쉼표로, 줄표(—)는 쉼표로
    s = s.replace(/\s*(?:\.{3,}|…)\s*/g, ', ');
    s = s.replace(/\s*[—–]\s*/g, ', ');
    // 남은 자리표시 기호(+, =, ~)는 제거
    s = s.replace(/\s*[+~∼=]\s*/g, ' ');
    // 공백·구두점 정리
    s = s.replace(/\s+([,.;:!?])/g, '$1');
    s = s.replace(/,(\s*,)+/g, ',');
    s = s.replace(/\s*,\s*/g, ', ');
    s = s.replace(/([.!?]),(\s|$)/g, '$1$2');
    s = s.replace(/^[\s,;:\-]+/, '').replace(/[\s,;:\-]+$/, '');
    s = s.replace(/\s{2,}/g, ' ').trim();
    if (!/[A-Za-z0-9]/.test(s)) return ''; // 한글 설명만 있던 문자열은 읽지 않는다
    return s;
  }
  // 사전 오디오 인덱스(EN_AUDIO) 조회용 키 — 정규화 결과에서 단어 문자만 남긴다
  function normSpeechKey(t) { return normalizeSpeechText(t).replace(/[^a-z0-9' ]/gi, '').toLowerCase().replace(/\s+/g, ' ').trim(); }

  function voiceScore(v) {
    if (!v) return -1e9;
    const lang = String(v.lang || '').replace('_', '-').toLowerCase();
    const name = String(v.name || '');
    let sc = 0;
    if (lang.startsWith('en-us')) sc += 100;
    else if (lang.startsWith('en-gb')) sc += 55;
    else if (lang.startsWith('en')) sc += 30;
    else return -1e9;
    if (/natural|neural|enhanced|premium|siri/i.test(name)) sc += 40;
    if (/google us english/i.test(name)) sc += 35;
    const pref = [/^Aria\b/i, /^Jenny\b/i, /^Guy\b/i, /^Ava\b/i, /^Samantha\b/i, /^Alex\b/i, /^Aaron\b/i, /^Nicky\b/i, /^Karen\b/i, /^Allison\b/i, /^Tom\b/i, /^Zira\b/i, /^Microsoft (Aria|Jenny|Guy|Ava|Andrew|Brian|Emma)/i, /^Google US English/i];
    pref.forEach((re, i) => { if (re.test(name)) sc += 30 - i * 0.5; });
    if (/novelty|whisper|zarvox|bells|boing|bubbles|cellos|wobble|jester|organ|superstar|trinoids|bad news|bahh|good news|albert|fred|junior|ralph|kathy|grandma|grandpa|rocko|shelley|sandy|flo|eddy|reed|espeak|festival|compact/i.test(name)) sc -= 80;
    if (v.localService) sc += 5;
    if (v.default) sc += 2;
    return sc;
  }
  function pickBestEnVoice() {
    if (!voices.length) loadVoices();
    let best = null, bs = -1e9;
    for (const v of voices) { const s = voiceScore(v); if (s > bs) { bs = s; best = v; } }
    return best || null;
  }
  function pickEnVoice() { return pickBestEnVoice(); }

  function guessSpeechKind(clean) {
    const words = String(clean || '').split(/\s+/).filter(Boolean);
    if (words.length <= 1) return 'word';
    if (words.length >= 4 && /[.!?]/.test(clean)) return 'example';
    return 'phrase';
  }
  function speechRateFor(kind) {
    const base = kind === 'word' ? 0.9 : 0.95; // 단어 0.9 · 표현/문장 틀/예문 0.95
    const sp = (typeof prefs !== 'undefined' && prefs && prefs.speechRate) ? prefs.speechRate : 'normal';
    const f = sp === 'slow' ? 0.85 : sp === 'fast' ? 1.16 : 1;
    return Math.max(0.6, Math.min(1.3, +(base * f).toFixed(2)));
  }

  let speakSeq = 0;
  let curAudio = null;
  let lastUtter = null;
  let blockedAuto = null;
  let audioUnlocked = false;
  let unlockEl = null;
  const SILENT_AUDIO_URI = 'data:audio/wav;base64,UklGRnQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YVAAAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgA==';
  const audChunksLoading = {};

  function stopAllSpeech() {
    try { if (curAudio) { curAudio.pause(); curAudio.currentTime = 0; } } catch (e) {}
    curAudio = null;
    try { if (speechOK && window.speechSynthesis && window.speechSynthesis.cancel) window.speechSynthesis.cancel(); } catch (e) {}
  }

  function unlockAudioPlayback() {
    if (audioUnlocked) return;
    audioUnlocked = true;
    try {
      const a = new Audio(SILENT_AUDIO_URI);
      unlockEl = a; a.volume = 0.01;
      const p = a.play();
      if (p && p.then) p.then(() => { try { a.pause(); a.currentTime = 0; } catch (e) {} }).catch(() => {});
      else { try { a.pause(); a.currentTime = 0; } catch (e) {} }
    } catch (e) {}
    // 자동 재생 정책에 막혀 있던 자동 발음이 있으면 첫 제스처 안에서 바로 다시 재생
    try {
      if (blockedAuto && lastAutoKey && blockedAuto.key === lastAutoKey && prefs && prefs.autoSpeak) {
        const r = blockedAuto; blockedAuto = null;
        speak(r.text, { kind: r.kind || 'term', auto: true, silent: true });
      }
    } catch (e) {}
  }
  try {
    const unlockEv = () => { unlockAudioPlayback(); };
    ['pointerdown', 'touchstart', 'keydown', 'click'].forEach(ev => {
      try { document.addEventListener(ev, unlockEv, { capture: true, passive: true, once: true }); }
      catch (e) { try { document.addEventListener(ev, unlockEv, true); } catch (e2) {} }
    });
  } catch (e) {}

  function speakSynth(clean, rate, kind, seq, opts) {
    if (!speechOK) { if (!(opts && opts.silent)) toast('이 환경에서는 발음 듣기(speechSynthesis)를 지원하지 않아요'); return; }
    if (seq !== speakSeq) return;
    try {
      if (!clean) return;
      const u = new SpeechSynthesisUtterance(clean);
      u.lang = 'en-US';
      u.rate = rate != null ? rate : speechRateFor(kind);
      u.pitch = 1; u.volume = 1;
      const v = pickBestEnVoice(); if (v) u.voice = v;
      if (!voices.length) { try { window.speechSynthesis.addEventListener('voiceschanged', () => { loadVoices(); if (!u.voice) { const v2 = pickBestEnVoice(); if (v2) u.voice = v2; } }, { once: true }); } catch (e) {} }
      u.onerror = (ev) => {
        try {
          if (ev && ev.error === 'not-allowed' && opts && opts.auto && lastAutoKey) blockedAuto = { text: clean, key: lastAutoKey, kind };
        } catch (e) {}
      };
      lastUtter = u;
      window.speechSynthesis.speak(u);
    } catch (e) { if (!(opts && opts.silent)) toast('발음 듣기를 시작하지 못했어요'); }
  }

  function playLoadedAudio(key, ch, clean, seq, opts) {
    if (seq !== speakSeq) return true;
    const map = (window.EN_AUD_CH || {})[ch] || {};
    const uri = map[key];
    if (!uri) return false;
    try {
      const a = new Audio(uri);
      a.preload = 'auto';
      const ar = audioRateFor();
      a.defaultPlaybackRate = ar; a.playbackRate = ar;
      curAudio = a;
      const p = a.play();
      if (p && p.then) {
        p.then(() => { audioUnlocked = true; }).catch((err) => {
          if (seq !== speakSeq || curAudio !== a) return;
          const nm = (err && err.name) || '';
          if (nm === 'NotAllowedError') {
            if (opts && opts.auto && lastAutoKey) blockedAuto = { text: clean, key: lastAutoKey, kind: opts.kind };
            return;
          }
          if (nm === 'AbortError') return; // 새 요청·정지로 끊긴 경우
          // mp3 재생 실패(디코딩·네트워크 등) → 자동 TTS 폴백
          speakSynth(clean, null, opts && opts.kind, seq, opts);
        });
      }
      return true;
    } catch (e) { return false; }
  }

  function playDictAudio(clean, seq, opts) {
    const idx = window.EN_AUDIO || {};
    const key = normSpeechKey(clean);
    if (!key || !(key in idx)) return false;
    const ch = idx[key];
    if ((window.EN_AUD_CH || {})[ch]) return playLoadedAudio(key, ch, clean, seq, opts);
    if (!audChunksLoading[ch]) {
      audChunksLoading[ch] = new Promise((res) => {
        try {
          const s = document.createElement('script');
          s.src = `aud_${ch}.js?v=20270101b`; s.async = true;
          s.onload = () => res(true);
          s.onerror = () => res(false);
          document.head.appendChild(s);
        } catch (e) { res(false); }
      });
    }
    audChunksLoading[ch].then((ok) => {
      if (seq !== speakSeq) return;
      if (!ok) { delete audChunksLoading[ch]; speakSynth(clean, null, opts && opts.kind, seq, opts); return; }
      if (!playLoadedAudio(key, ch, clean, seq, opts)) speakSynth(clean, null, opts && opts.kind, seq, opts);
    });
    return true;
  }


  /* ---------- Neural MP3 (전수 원어민 신경망 음성, audio_neural.js → EN_NAUDIO) ----------
     1) Merriam-Webster 단어 mp3(EN_AUDIO) → 2) Neural MP3(t·e 해시 매니페스트) → 3) 브라우저 TTS 폴백.
     Neural 오디오는 새 Audio() 로 스트리밍+캐시하고, 속도 칩을 playbackRate(0.85/1.0/1.15)로 반영한다. */
  const neuralCache = new Map(); // url → Audio (재생 + 다음 카드 미리받기)
  const NEURAL_CACHE_MAX = 16;
  function neuralUrlFor(clean) {
    const man = window.EN_NAUDIO;
    if (!man || !clean) return null;
    let g = null;
    if (man.t && man.t[clean]) g = 't';
    else if (man.e && man.e[clean]) g = 'e';
    if (!g) return null;
    return (man.base || '') + g + '/' + man[g][clean] + '.mp3';
  }
  function audioRateFor() {
    const sp = (typeof prefs !== 'undefined' && prefs && prefs.speechRate) ? prefs.speechRate : 'normal';
    return sp === 'slow' ? 0.85 : sp === 'fast' ? 1.15 : 1.0;
  }
  function neuralCachePut(url, a) {
    if (neuralCache.has(url)) neuralCache.delete(url);
    neuralCache.set(url, a);
    while (neuralCache.size > NEURAL_CACHE_MAX) {
      const k0 = neuralCache.keys().next().value;
      const old = neuralCache.get(k0);
      if (old && old !== curAudio) { try { old.pause(); } catch (e) {} }
      neuralCache.delete(k0);
    }
  }
  function preloadNeuralClean(clean) {
    const url = neuralUrlFor(clean);
    if (!url || neuralCache.has(url)) return;
    try {
      const a = new Audio(url);
      a.preload = 'auto';
      neuralCachePut(url, a);
    } catch (e) {}
  }
  function preloadNearbyCards(it) {
    try {
      const m = studyState.mode;
      let list, idx;
      if (m === 'vocat') { list = vocatState.list; idx = vocatState.idx; }
      else if (m === 'slide') { list = slideState.list; idx = slideState.idx; }
      else { list = studyState.queue; idx = studyState.idx; }
      const ups = [it];
      if (list && idx >= 0) { for (let d = 1; d <= 2; d++) { const nx = list[idx + d]; if (nx) ups.push(nx); } }
      ups.forEach((x) => {
        if (!x || x.s === 'speaking') return;
        preloadNeuralClean(normalizeSpeechText(x.t));
        if (x.e) preloadNeuralClean(normalizeSpeechText(x.e));
      });
    } catch (e) {}
  }
  function scheduleNeuralPreload(it) {
    try { setTimeout(() => preloadNearbyCards(it), 300); } catch (e) {}
  }
  function playNeuralAudio(clean, seq, opts) {
    if (seq !== speakSeq) return false;
    const url = neuralUrlFor(clean);
    if (!url) return false;
    try {
      let a = neuralCache.get(url);
      if (a) {
        neuralCache.delete(url); neuralCache.set(url, a); // 최근 사용으로 승격(LRU)
        try { a.currentTime = 0; } catch (e) {}
      } else {
        a = new Audio(url);
        a.preload = 'auto';
        neuralCachePut(url, a);
      }
      const ar = audioRateFor();
      a.defaultPlaybackRate = ar; a.playbackRate = ar;
      curAudio = a;
      const p = a.play();
      if (p && p.then) {
        p.then(() => { audioUnlocked = true; }).catch((err) => {
          if (seq !== speakSeq || curAudio !== a) return;
          const nm = (err && err.name) || '';
          if (nm === 'NotAllowedError') {
            if (opts && opts.auto && lastAutoKey) blockedAuto = { text: clean, key: lastAutoKey, kind: opts.kind || 'term' };
            return;
          }
          if (nm === 'AbortError') return; // 새 요청·정지로 끊긴 경우는 폴백하지 않음
          // mp3 로드·디코딩 실패(404·오프라인 등) → 브라우저 TTS 폴백
          speakSynth(clean, null, opts && opts.kind, seq, opts);
        });
      }
      return true;
    } catch (e) { return false; }
  }

  function speak(text, opts) {
    const o = (typeof opts === 'number') ? { rate: opts } : (opts || {});
    const clean = normalizeSpeechText(text);
    if (!clean) return;
    let kind = o.kind || 'auto';
    if (kind === 'ex' || kind === 'example' || kind === 'sentence') kind = 'example';
    else if (kind === 'term' || kind === 'auto') kind = guessSpeechKind(clean);
    const seq = ++speakSeq;
    stopAllSpeech();
    if (o.rate != null) { speakSynth(clean, o.rate, kind, seq, o); return; }
    if (kind === 'word' && playDictAudio(clean, seq, Object.assign({}, o, { kind }))) return;
    if (playNeuralAudio(clean, seq, Object.assign({}, o, { kind }))) return;
    speakSynth(clean, null, kind, seq, Object.assign({}, o, { kind }));
  }

  /* ---------- bookmarks ---------- */
  const bmKey = (id) => 'en.bm.' + id;
  const isBm = (id) => LS.get(bmKey(id), 0) === 1;
  function setBm(id, on) { if (on) LS.set(bmKey(id), 1); else LS.del(bmKey(id)); }
  function bmCount() { let n = 0; for (let i = 0; i < ITEMS.length; i++) if (isBm(ITEMS[i].i)) n++; return n; }

  /* ---------- SRS (Again / Hard / Good / Easy) ---------- */
  const srsKey = (id) => 'en.srs.' + id;
  function srsGet(id) { return LS.get(srsKey(id), null) || { ease: 2.5, ivl: 0, reps: 0, lapses: 0, due: 0, last: 0 }; }
  function srsNext(s, g, now) {
    now = now || Date.now();
    const n = Object.assign({}, s);
    if (g === 0) { n.lapses = (s.lapses || 0) + 1; n.reps = 0; n.ease = Math.max(1.3, +( (s.ease || 2.5) - 0.2).toFixed(2)); n.ivl = 0; n.due = now + 60 * 1000; }
    else if (g === 1) { n.reps = (s.reps || 0) + 1; n.ease = Math.max(1.3, +((s.ease || 2.5) - 0.15).toFixed(2)); n.ivl = (s.ivl || 0) < 1 ? 1 : Math.max(1, Math.round(s.ivl * 1.2)); n.due = now + n.ivl * DAY; }
    else if (g === 2) { n.reps = (s.reps || 0) + 1; n.ivl = (s.ivl || 0) === 0 ? 1 : Math.round((s.ivl || 1) * (s.ease || 2.5)); n.due = now + n.ivl * DAY; }
    else { n.reps = (s.reps || 0) + 1; n.ease = Math.min(4, +((s.ease || 2.5) + 0.15).toFixed(2)); n.ivl = (s.ivl || 0) === 0 ? 4 : Math.round((s.ivl || 1) * (s.ease || 2.5) * 1.3); n.due = now + n.ivl * DAY; }
    n.last = now;
    return n;
  }
  function dueLabel(ms) {
    const d = ms - Date.now();
    if (d <= 0) return '지금';
    const m = Math.round(d / 60000);
    if (m < 60) return m + '분 뒤';
    const h = Math.round(m / 60);
    if (h < 24) return h + '시간 뒤';
    return Math.round(h / 24) + '일 뒤';
  }
  function grade(id, g) {
    const n = srsNext(srsGet(id), g);
    LS.set(srsKey(id), n);
    const act = LS.get('en.activity', { d: todayKey(), n: 0 });
    if (act.d !== todayKey()) { act.d = todayKey(); act.n = 0; }
    act.n++; LS.set('en.activity', act);
    return n;
  }
  function resetSrs() { ITEMS.forEach(it => LS.del(srsKey(it.i))); LS.del('en.activity'); }
  function srsCounts() {
    const now = Date.now(); let due = 0, learned = 0, neu = 0;
    const pool = deckPool();
    pool.forEach(it => { const s = LS.get(srsKey(it.i), null); if (!s) neu++; else if (s.due <= now) due++; else learned++; });
    return { due, learned, neu, total: pool.length };
  }

  /* ---------- Vocat: 훑어보기 + 모름/헷갈림/앎 표시 + 카드·리스트 보기 (2026-12-25) ----------
     - en.srs.* / en.activity / en.todayPlan 과 완전히 분리된 키만 쓴다.
     - en.vocat = { [itemId]: 'unknown' | 'fuzzy' | 'known' }, en.vocatPos = { ['상태:유형']: {idx, id} } (구 키 'all'·'unknown' 등에서도 읽기 호환)
     - en.vocatView = 'card' | 'list', en.vocatHideMeaning = true | false */
  const VOCAT_KEY = 'en.vocat', VOCAT_POS_KEY = 'en.vocatPos';
  const VOCAT_VIEW_KEY = 'en.vocatView', VOCAT_HIDE_KEY = 'en.vocatHideMeaning';
  const VOCAT_MARK_LABEL = { unknown: '모름', fuzzy: '헷갈림', known: '앎' };
  function vocatAll() { const v = LS.get(VOCAT_KEY, {}); return (v && typeof v === 'object') ? v : {}; }
  function vocatMark(id) { return vocatAll()[id] || ''; }
  function vocatSetMark(id, v) { const m = vocatAll(); if (v) m[id] = v; else delete m[id]; LS.set(VOCAT_KEY, m); }
  function vocatPosAll() { const v = LS.get(VOCAT_POS_KEY, {}); return (v && typeof v === 'object') ? v : {}; }
  function vocatView() { return LS.get(VOCAT_VIEW_KEY, 'card') === 'list' ? 'list' : 'card'; }
  function vocatHideMeaning() { return LS.get(VOCAT_HIDE_KEY, false) === true; }
  function vocatBasePool() {
    const gs = SRC_GROUP[prefs.srcGroup || 'all'];
    return ITEMS.filter(it => {
      if (!it.t || !it.m) return false;
      if (it.s === 'speaking') return false;
      if (gs && !gs.includes(it.s)) return false;
      return true;
    });
  }
  // 상태 필터(전체·안 봄·모름·헷갈림·앎·다시 볼 것) × 유형 필터(전체·단어·표현·문장 틀·표시한 것) × 출처 그룹 = AND
  const VOCAT_STATUSES = [
    ['all', '전체'], ['unseen', '안 봄'], ['unknown', '모름'], ['fuzzy', '헷갈림'], ['known', '앎'], ['review', '다시 볼 것']
  ];
  const VOCAT_TYPES = [['all', '전체'], ['word', '단어'], ['phrase', '표현'], ['frame', '문장 틀'], ['bm', '표시한 것']];
  const VOCAT_CHUNK = 80;
  function vocatMatchesStatus(it, status) {
    const m = vocatAll()[it.i] || '';
    if (status === 'unknown') return m === 'unknown';
    if (status === 'fuzzy') return m === 'fuzzy';
    if (status === 'known') return m === 'known';
    if (status === 'unseen') return !m;
    if (status === 'review') return m === 'unknown' || m === 'fuzzy';
    return true;
  }
  // 구슬쌤(kuseul)은 한 출처 안에 단어·표현·문장 틀이 섞여 있어 o(품사/유형)로 구분한다.
  function kuseulType(it) {
    const o = String(it.o || '');
    if (o === '문장 틀' || o === '문형') return 'frame';
    if (o === '단어' || o === '명사' || o === '동사' || o === '형용사' || o === '부사') return 'word';
    return 'phrase';
  }
  function itemQuickMatch(it, quick) {
    if (quick === 'all') return true;
    if (it.s === 'kuseul') return kuseulType(it) === quick;
    const qs = QUICK_SRC[quick] || [];
    return qs.includes(it.s);
  }
  function vocatTypeList(base, type) {
    if (type === 'bm') return base.filter(it => isBm(it.i));
    if (type === 'word' || type === 'phrase' || type === 'frame') {
      return base.filter(it => (it.s === 'kuseul' ? kuseulType(it) === type : (QUICK_SRC[type] || []).includes(it.s)));
    }
    return base;
  }
  function vocatPoolFor(status, type) {
    const base = vocatBasePool();
    const tl = vocatTypeList(base, type == null ? vocatState.type : type);
    const st = status == null ? vocatState.status : status;
    return tl.filter(it => vocatMatchesStatus(it, st));
  }
  function vocatCountsFrom(list) {
    const marks = vocatAll();
    let unknown = 0, fuzzy = 0, known = 0, bm = 0;
    list.forEach(it => { const m = marks[it.i]; if (m === 'unknown') unknown++; else if (m === 'fuzzy') fuzzy++; else if (m === 'known') known++; if (isBm(it.i)) bm++; });
    const total = list.length;
    return { unknown, fuzzy, known, unseen: total - unknown - fuzzy - known, review: unknown + fuzzy, bm, total };
  }
  function vocatTypePool() { return vocatTypeList(vocatBasePool(), vocatState.type); }
  function vocatCounts() { return vocatCountsFrom(vocatTypePool()); }
  const vocatState = { status: 'all', type: 'all', idx: 0, flipped: false, list: [], dir: 0, built: false, shuffled: false, seed: 0 };
  const vocatListState = { count: 0, expanded: new Set() };
  let vocatSwipedAt = 0;
  let vocatObserver = null;
  function vocatPosKey() { return vocatState.status + ':' + vocatState.type; }
  function vocatLegacyPosKey() {
    if (vocatState.status === 'all' && vocatState.type === 'all') return 'all';
    if (vocatState.type === 'all' && (vocatState.status === 'unknown' || vocatState.status === 'fuzzy' || vocatState.status === 'review')) return vocatState.status;
    if (vocatState.status === 'all' && (vocatState.type === 'word' || vocatState.type === 'phrase' || vocatState.type === 'frame' || vocatState.type === 'bm')) return vocatState.type;
    return '';
  }
  function vocatSavePos() {
    const p = vocatPosAll(); const cur = vocatState.list[vocatState.idx];
    p[vocatPosKey()] = { idx: vocatState.idx, id: cur ? cur.i : '' };
    LS.set(VOCAT_POS_KEY, p);
  }
  function vocatComputeList() {
    let list = vocatPoolFor(vocatState.status, vocatState.type);
    if (vocatState.shuffled) {
      if (!vocatState.seed) vocatState.seed = (Date.now() % 1e7) || 1;
      list = shuffle(list, rng(vocatState.seed));
    }
    return list;
  }
  function buildVocatList(reset) {
    const list = vocatComputeList();
    vocatState.list = list;
    let idx = 0;
    if (!reset) {
      const p = vocatPosAll();
      let sav = p[vocatPosKey()];
      if (!sav) { const lk = vocatLegacyPosKey(); if (lk) sav = p[lk]; }
      if (sav) {
        if (sav.id) { const j = list.findIndex(x => x.i === sav.id); idx = j >= 0 ? j : (sav.idx || 0); }
        else idx = sav.idx || 0;
      }
    }
    vocatState.idx = Math.max(0, Math.min(idx, Math.max(0, list.length - 1)));
    vocatState.flipped = false; vocatState.dir = 0;
    vocatListState.count = 0; vocatListState.expanded.clear();
  }
  function rebuildVocatListAt(index) {
    const list = vocatComputeList();
    vocatState.list = list;
    vocatState.idx = Math.max(0, Math.min(index, Math.max(0, list.length - 1)));
    vocatState.flipped = false;
    vocatListState.count = 0; vocatListState.expanded.clear();
  }
  function vocatGo(d) {
    const n = vocatState.list.length; if (!n) return;
    const ni = vocatState.idx + d; if (ni < 0 || ni >= n) return;
    vocatState.idx = ni; vocatState.dir = d; vocatState.flipped = false;
    vocatSavePos(); renderStudy();
    autoRestartIfOn(); // 자동 재생 중 손으로 넘기면 새 카드 앞면부터 시간을 새로 잰다 (2027-01-02)
  }
  function vocatFlip() {
    const it = vocatState.list[vocatState.idx]; if (!it) return;
    vocatState.dir = 0; vocatState.flipped = !vocatState.flipped;
    renderStudy();
    autoRestartIfOn(); // 자동 재생 중 손으로 뒤집으면 지금 보이는 면부터 시간을 새로 잰다
  }
  function vocatSetStatus(f) {
    if (vocatState.status === f) return;
    if (slideAuto.on) slideAutoStop(); // 훑어보기 필터를 바꾸면 자동 재생 정지 (2027-01-02)
    vocatState.status = f; vocatState.built = true;
    buildVocatList(false); vocatSavePos(); renderStudy();
  }
  function vocatSetType(f) {
    if (vocatState.type === f) return;
    if (slideAuto.on) slideAutoStop(); // 훑어보기 유형 필터를 바꾸면 자동 재생 정지 (2027-01-02)
    vocatState.type = f; vocatState.built = true;
    buildVocatList(false); vocatSavePos(); renderStudy();
  }
  function vocatSetView(v) {
    if (slideAuto.on) slideAutoStop(); // 카드 ↔ 리스트 보기 전환 시 자동 재생 정지 (2027-01-02)
    LS.set(VOCAT_VIEW_KEY, v === 'list' ? 'list' : 'card');
    vocatListState.count = 0; vocatListState.expanded.clear();
    renderStudy();
  }
  function vocatMarkCurrent(kind) {
    const it = vocatState.list[vocatState.idx]; if (!it) return;
    const cur = vocatMark(it.i);
    const next = (cur === kind) ? '' : kind;
    vocatSetMark(it.i, next);
    const oldIdx = vocatState.idx;
    const leaving = !vocatMatchesStatus(it, vocatState.status);
    if (leaving) {
      // 현재 상태 필터에서 빠지는 카드: 같은 자리에 다음 카드가 들어오도록 목록을 다시 만든다
      rebuildVocatListAt(oldIdx);
      vocatState.dir = next ? 1 : 0;
    } else if (next) {
      // 새로 표시·다른 상태로 변경 → 바로 다음 카드로 자동 넘김 (마지막 카드면 그대로)
      const ni = Math.min(oldIdx + 1, vocatState.list.length - 1);
      vocatState.idx = ni; vocatState.dir = (ni > oldIdx) ? 1 : 0; vocatState.flipped = false;
    } else {
      // 같은 상태를 다시 눌러 해제 → 현재 카드에 그대로 머문다
      vocatState.dir = 0; vocatState.flipped = false;
    }
    vocatSavePos(); renderStudy();
    autoRestartIfOn(); // 자동 재생 중 표시해도 다음 카드/현재 면부터 시간을 새로 잰다 (2027-01-02)
    if (next) toast((VOCAT_MARK_LABEL[next] || '') + '으로 표시했어요 · 다시 누르면 해제');
    else toast('표시를 해제했어요');
  }
  function bindVocatSwipe(card) {
    if (!card) return;
    let sx = 0, sy = 0, tracking = false;
    const reset = () => { card.style.transition = ''; card.style.transform = ''; card.style.opacity = ''; };
    card.addEventListener('touchstart', (e) => {
      if (!e.touches || e.touches.length !== 1) { tracking = false; return; }
      sx = e.touches[0].clientX; sy = e.touches[0].clientY; tracking = true;
    }, { passive: true });
    card.addEventListener('touchmove', (e) => {
      if (!tracking || !e.touches || !e.touches.length) return;
      const dx = e.touches[0].clientX - sx, dy = e.touches[0].clientY - sy;
      if (Math.abs(dx) > Math.abs(dy)) {
        card.style.transition = 'none';
        card.style.transform = `translateX(${Math.max(-90, Math.min(90, dx * 0.45))}px)`;
        card.style.opacity = String(Math.max(0.65, 1 - Math.abs(dx) / 300));
      }
    }, { passive: true });
    card.addEventListener('touchend', (e) => {
      if (!tracking) return; tracking = false;
      const t = (e.changedTouches && e.changedTouches[0]) || null;
      if (!t) { reset(); return; }
      const dx = t.clientX - sx, dy = t.clientY - sy;
      if (Math.abs(dx) >= 45 && Math.abs(dx) > Math.abs(dy) * 1.3) {
        vocatSwipedAt = Date.now();
        vocatGo(dx < 0 ? 1 : -1);
      } else reset();
    }, { passive: true });
    card.addEventListener('touchcancel', () => { tracking = false; reset(); }, { passive: true });
  }

  /* ---------- prefs ---------- */
  // 2026-12-25: 자동 발음 기본값을 켬(true)으로 이관.
  // 예전 기본값 false가 저장돼 있어도 사용자가 토글을 직접 건드린 적(autoSpeakSet:true)이 없으면 켬으로 올리고,
  // 사용자가 직접 끄면 autoSpeakSet:true와 함께 영구히 꺼짐이 유지된다.
  const prefs = Object.assign({ level: 3, topic: 'Spatial design', srcGroup: 'all', quick: 'all', autoSpeak: true, autoSpeakSet: false, speechRate: 'normal', slideTempo: 'fast' }, LS.get('en.prefs', {}));
  if (!prefs.autoSpeakSet) prefs.autoSpeak = true;
  if (!['slow', 'normal', 'fast'].includes(prefs.speechRate)) prefs.speechRate = 'normal';
  // 출처 4그룹(시트) × 유형 4칩(상단)의 AND 조합. 기존 deckSrc(개별 출처)는 그룹으로 안전하게 이관한다.
  const SRC_GROUP = {
    all: null,
    note: ['word', 'phrase', 'sentence', 'integrated'],
    blinkist: ['bw', 'bs'],
    pickle: ['pickle_word', 'pickle_phrase', 'pickle_frame'],
    kuseul: ['kuseul']
  };
  const SRC_GROUP_LABEL = { all: '전체', note: '내 노트', blinkist: 'Blinkist', pickle: '피클 추천', kuseul: '구슬쌤' };
  const QUICK_SRC = {
    all: null,
    word: ['word', 'bw', 'integrated', 'pickle_word'],
    phrase: ['phrase', 'bs', 'pickle_phrase'],
    frame: ['pickle_frame']
  };
  if (prefs.deckSrc && prefs.deckSrc !== 'all') {
    const oldSrc = prefs.deckSrc;
    if (oldSrc === 'word') { prefs.srcGroup = 'note'; if (prefs.quick === 'all') prefs.quick = 'word'; }
    else if (oldSrc === 'phrase') { prefs.srcGroup = 'note'; if (prefs.quick === 'all') prefs.quick = 'phrase'; }
    else if (oldSrc === 'sentence') { prefs.srcGroup = 'note'; prefs.quick = 'all'; }
    else if (oldSrc === 'bw') { prefs.srcGroup = 'blinkist'; prefs.quick = 'word'; }
    else if (oldSrc === 'bs') { prefs.srcGroup = 'blinkist'; prefs.quick = 'phrase'; }
    else if (oldSrc === 'pickle_word') { prefs.srcGroup = 'pickle'; prefs.quick = 'word'; }
    else if (oldSrc === 'pickle_phrase') { prefs.srcGroup = 'pickle'; prefs.quick = 'phrase'; }
    else if (oldSrc === 'pickle_frame') { prefs.srcGroup = 'pickle'; prefs.quick = 'frame'; }
    else { prefs.srcGroup = 'all'; }
  }
  if (prefs.quick === 'new') { prefs.quick = 'all'; if (!prefs.srcGroup || prefs.srcGroup === 'all') prefs.srcGroup = 'pickle'; }
  if (!Object.prototype.hasOwnProperty.call(QUICK_SRC, prefs.quick)) prefs.quick = 'all';
  if (!Object.prototype.hasOwnProperty.call(SRC_GROUP, prefs.srcGroup)) prefs.srcGroup = 'all';
  delete prefs.deckSrc; delete prefs.incFrag;
  prefs.wordFront = Object.assign({ listen: true, ipa: true, meaning: false, example: false, nuance: false, related: false }, prefs.wordFront || {});
  function savePrefs() { LS.set('en.prefs', prefs); }
  function itemMatchesFilter(it, quick, group) {
    const gs = SRC_GROUP[group];
    if (gs && !gs.includes(it.s)) return false;
    if (!itemQuickMatch(it, quick)) return false;
    return true;
  }
  function deckPool() {
    const quick = prefs.quick || 'all', group = prefs.srcGroup || 'all';
    return ITEMS.filter(it => {
      if (!it.t || !it.m) return false;
      if (it.s === 'speaking') return false;
      return itemMatchesFilter(it, quick, group);
    });
  }

  /* ---------- Anki & PlayPhrase ---------- */
  function ppQuery(t) {
    let s = String(t || '')
      .replace(/\s*\[[^\]]*\]\s*/g, ' ')
      .replace(/[’‘`]/g, "'")
      .replace(/[“”]/g, '"')
      .replace(/[.,!?;:…。、"“”()\[\]]/g, ' ')
      .replace(/\s+/g, ' ').trim();
    const w = s.split(' ').filter(Boolean);
    if (w.length > 5) s = w.slice(0, 4).join(' ');
    return s || String(t || '').trim();
  }
  const ppUrl = (t) => 'https://www.playphrase.me/#/search?q=' + encodeURIComponent(ppQuery(t)) + '&language=en';
  function clozeify(it) {
    const ex = it.e || '';
    const term = it.t || '';
    if (!ex || !term) return '';
    const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(escRe(term), 'i');
    if (re.test(ex)) return ex.replace(re, '_____');
    // 구문의 핵심 단어(첫 단어)로 빈칸 시도
    const w = term.split(/\s+/)[0];
    if (w && w.length > 2) { const r2 = new RegExp(escRe(w), 'i'); if (r2.test(ex)) return ex.replace(r2, '_____'); }
    return '';
  }
  function ankiFront(it) {
    if (it.s === 'speaking') return it.m || it.t;
    const cz = clozeify(it);
    return `${it.m}${cz ? '\n' + cz : ''}`;
  }
  function ankiBack(it) {
    if (it.s === 'speaking') return [it.e, it.r].filter(Boolean).join('\n');
    return [it.t, ipaOf(it), it.m, it.e, it.k, it.n, it.r].filter(Boolean).join('\n');
  }

  /* ---------- overlay sheet ---------- */
  function openSheet(inner) {
    if (slideAuto.on) slideAutoStop(); // 상세·옵션 시트가 열리면 자동 재생을 멈춘다(뒤에서 소리가 나지 않게)
    const wrap = $('#sheetWrap');
    wrap.innerHTML = `<div class="overlay" id="ov"><div class="sheet" role="dialog" aria-modal="true"><div class="handle"></div>${inner}</div></div>`;
    $('#ov').addEventListener('click', (e) => { if (e.target.id === 'ov') closeSheet(); });
    document.body.style.overflow = 'hidden';
  }
  function closeSheet() { $('#sheetWrap').innerHTML = ''; document.body.style.overflow = ''; }
  /* ---------- PC 키보드 단축키 (2026-12-26, 2026-12-27 전 학습 모드 확장) ----------
     공통: B 저장(북마크) · I 상세 시트 · ? 단축키 안내 · Esc 시트 닫기
     소리: R 표제어 발음 · E 예문 발음 (빈칸 · 뜻→영어 · 예전 뜻 카드 앞면은 스포일러 방지로 정답 공개 후에만)
     복습>카드(word): Space/Enter 뒤집기 · 뒤집은 뒤 1 다시 · 2 어려움 · 3 알맞음 · 4 쉬움
     복습>빈칸(cloze): 정답 공개 전 1~4 보기 선택 · 정답 공개 후 1~4 채점
     복습>뜻→영어(recall): Enter 확인 · 확인 후 1~4 채점
     전체 슬라이드(slide): ←/→ 이전·다음 · Space/Enter 뒤집기 · P 자동 재생 켜기/끄기
     훑어보기(Vocat)>카드: 1 모름 · 2 헷갈림 · 3 앎 · ←/→ 이전·다음 · Space/Enter 뒤집기 · P 자동 재생 켜기/끄기(2027-01-02)
     input/textarea/select/contentEditable 포커스, 옵션·상세 시트 열림, 리스트 보기, 다른 탭,
     Ctrl/Meta/Alt 조합키, e.repeat(연타)에서는 무시한다. */
  let lastKeyHit = { key: '', until: 0 };
  function noteKeyHit(key) { lastKeyHit = { key: String(key), until: Date.now() + 220 }; }
  function flashKeyControl(sel) {
    try {
      document.querySelectorAll(sel).forEach((el) => {
        el.classList.add('keyhit');
        setTimeout(() => { try { el.classList.remove('keyhit'); } catch (e) {} }, 150);
      });
    } catch (e) {}
  }
  function currentStudyItem() {
    const m = studyState.mode;
    if (m === 'vocat') return vocatState.list[vocatState.idx] || null;
    if (m === 'slide') return slideState.list[slideState.idx] || null;
    return studyState.queue[studyState.idx] || null;
  }
  function shortcutsBlocked(e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return true;
    if (e.repeat) return true;
    const tgt = e.target; const tag = tgt && tgt.tagName ? tgt.tagName : '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (tgt && tgt.isContentEditable)) return true;
    const sw = $('#sheetWrap'); if (sw && sw.children.length) return true; // 옵션 시트·모달 열림
    return false;
  }
  function gradeKeyToIndex(k) { return k === '1' ? 0 : k === '2' ? 1 : k === '3' ? 2 : k === '4' ? 3 : null; }
  // 정답(표제어·뜻·예문)이 화면에 공개됐는지 — 공개 전에는 R/E·채점 키를 막는다
  function studyAnswerShown() {
    const m = studyState.mode;
    if (m === 'cloze') return studyState.answered != null;
    if (m === 'recall') { const rr = $('#recallResult'); return !!(rr && rr.innerHTML.trim()); }
    if (m === 'card') return !!studyState.flipped; // 예전 '뜻→영어' 카드: 앞면에 뜻만 보임
    return true; // word · slide · vocat 카드는 앞면에 표제어가 이미 보인다
  }
  function toggleBmKey(it) {
    const on = !isBm(it.i);
    setBm(it.i, on);
    const cb = $('#cardBm');
    if (cb) { cb.classList.toggle('on', on); cb.innerHTML = IC.star(on); } // 카드 전체를 다시 그리지 않아 입력·뒷면 상태 유지
    flashKeyControl('#cardBm');
    toast(on ? '저장했어요' : '저장을 풀었어요');
  }
  function shortcutLegend(mode) {
    const tail = 'R 발음 · E 예문 · B 저장 · I 상세';
    if (mode === 'vocat') return '단축키 · Space 뒤집기 · ←/→ 이전·다음 · 1 모름 · 2 헷갈림 · 3 앎 · P 자동 재생 · ' + tail;
    if (mode === 'slide') return '단축키 · ←/→ 이전·다음 · Space 뒤집기 · P 자동 재생 · ' + tail;
    if (mode === 'cloze') return '단축키 · 1~4 보기 선택 · 정답 공개 후 1~4 채점 · ' + tail;
    if (mode === 'recall') return '단축키 · Enter 확인 · 확인 후 1~4 채점 · ' + tail;
    return '단축키 · Space 뒤집기 · 1~4 채점 · ' + tail;
  }
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { closeSheet(); return; }
    if (currentTab !== 'study' || shortcutsBlocked(e)) return;
    const mode = studyState.mode;
    const isVocat = mode === 'vocat';
    const isSlide = mode === 'slide';
    if (isVocat && vocatView() === 'list') return; // 리스트 보기에서는 단축키를 쓰지 않는다
    const k = e.key;
    const tag = e.target && e.target.tagName ? e.target.tagName : '';
    const it = currentStudyItem(); if (!it) return;
    // ? : 이 모드의 단축키 안내
    if (k === '?') { e.preventDefault(); toast(shortcutLegend(mode), 4200); return; }
    // P : 자동 재생 켜기/끄기 — 전체 슬라이드(2027-01-01) · 훑어보기 카드(2027-01-02)
    if ((isSlide || isVocat) && (k === 'p' || k === 'P')) { e.preventDefault(); slideAutoToggle(); return; }
    // B 저장 토글 · I 상세 시트 (모든 학습 모드 공통)
    if (k === 'b' || k === 'B') { e.preventDefault(); toggleBmKey(it); return; }
    if (k === 'i' || k === 'I') { e.preventDefault(); openItemSheet(it); return; }
    // R(표제어) · E(예문) 발음 재생 — 정답 공개 전에는 막는다
    if (k === 'r' || k === 'R' || k === 'e' || k === 'E') {
      if (!studyAnswerShown()) return;
      e.preventDefault();
      if (k === 'r' || k === 'R') {
        flashKeyControl('#studyCard .term-row .iconbtn[data-speak], #btnSpeakTerm, #recallSpeak');
        speak(it.t, { kind: 'term' });
      } else if (it.e) {
        flashKeyControl('#studyCard [data-speak-kind="ex"]');
        speak(it.e, { kind: 'ex' });
      }
      return;
    }
    // 복습(SRS) 모드: 카드 · 빈칸 · 뜻→영어
    if (!isSlide && !isVocat) {
      if (mode === 'cloze' && studyState.answered == null) {
        // 정답 공개 전: 1~4 로 보기 선택
        const n = gradeKeyToIndex(k);
        if (n != null && quizOptions && quizOptions[n] != null) {
          e.preventDefault();
          studyState.answered = quizOptions[n];
          renderStudyCard(it);
        }
        return;
      }
      if (mode === 'recall' && !studyAnswerShown()) {
        // 확인 전: Enter 로 확인 (입력창에 포커스가 있으면 입력창 자체 핸들러가 처리)
        if (k === 'Enter') {
          const c = $('#recallCheck'); if (c && !c.hidden) { e.preventDefault(); c.click(); }
        }
        return;
      }
      if ((mode === 'word' || mode === 'card') && (k === ' ' || k === 'Enter')) {
        if (tag === 'BUTTON' || tag === 'A') return;
        e.preventDefault();
        studyState.flipped = !studyState.flipped;
        renderStudyCard(it);
        return;
      }
      if ((mode === 'word' || mode === 'card') ? studyState.flipped : true) {
        // 정답 공개 후: 1 다시 · 2 어려움 · 3 알맞음 · 4 쉬움
        const g = gradeKeyToIndex(k);
        if (g != null) {
          e.preventDefault();
          applyGrade(it, g);
          return;
        }
      }
      return;
    }
    // 훑어보기 카드: 1 모름 · 2 헷갈림 · 3 앎 (기존 버튼과 동일 동작)
    if (isVocat) {
      const mk = k === '1' ? 'unknown' : k === '2' ? 'fuzzy' : k === '3' ? 'known' : '';
      if (mk) { e.preventDefault(); noteKeyHit(k); vocatMarkCurrent(mk); return; }
    }
    if (k === 'ArrowRight') { e.preventDefault(); if (isVocat) vocatGo(1); else slideGo(1); }
    else if (k === 'ArrowLeft') { e.preventDefault(); if (isVocat) vocatGo(-1); else slideGo(-1); }
    else if (k === ' ' || k === 'Enter') {
      if (tag === 'BUTTON' || tag === 'A') return;
      e.preventDefault(); if (isVocat) vocatFlip(); else slideFlip();
    }
  });

  /* =========================================================
     TAB: 오늘 (Gemini 영어코치 세션 보조)
     ========================================================= */
  const ROLEPLAYS = [
    { lv: 1, topic: 'Work', sit: '일상', q: 'Tell me about your morning routine at work.', ko: '출근 후 아침 루틴을 세 문장으로 말해보세요.' },
    { lv: 1, topic: 'Travel', sit: '일상', q: "You're at a café. Order a coffee and ask how much it is.", ko: '카페에서 커피를 주문하고 가격을 물어보세요.' },
    { lv: 1, topic: 'Books', sit: '일상', q: 'What did you read recently? Tell me one thing about it.', ko: '최근에 읽은 글·책에서 한 가지를 말해보세요.' },
    { lv: 1, topic: 'Money', sit: '일상', q: 'How much did lunch cost today? Was it worth it?', ko: '오늘 점심 가격과 가성비를 말해보세요.' },
    { lv: 2, topic: 'Work', sit: '일상', q: 'Describe a typical day at work. Use "because" and "so".', ko: 'because와 so를 써서 평소 업무 하루를 설명해보세요.' },
    { lv: 2, topic: 'Travel', sit: '일상', q: 'You missed your train. Explain what happened and what you did.', ko: '기차를 놓친 상황을 설명하고 어떻게 했는지 말해보세요.' },
    { lv: 2, topic: 'Spatial design', sit: '일상', q: 'Describe the room you are in right now: size, light, and furniture.', ko: '지금 있는 방의 크기·빛·가구를 설명해보세요.' },
    { lv: 3, topic: 'Spatial design', sit: '현장', q: 'Describe a café you like. Talk about its layout, light, and why it works.', ko: '좋아하는 카페의 배치와 빛, 그리고 왜 좋은지 말해보세요.' },
    { lv: 3, topic: 'Work', sit: '클라이언트', q: "A client asks for an earlier deadline. Explain politely why it's difficult.", ko: '클라이언트의 촉박한 마감 요청을 정중히 조율해보세요.' },
    { lv: 3, topic: 'Relationships', sit: '일상', q: 'What makes a good teammate? Give me an example.', ko: '좋은 팀원의 조건과 예시를 말해보세요.' },
    { lv: 3, topic: 'Books', sit: '일상', q: 'Recommend a book to a friend and explain why they would like it.', ko: '친구에게 책 한 권을 추천하고 이유를 설명해보세요.' },
    { lv: 3, topic: 'Money', sit: '일상', q: 'Do you prefer saving or spending? Compare the two.', ko: '저축과 소비를 비교하며 내 성향을 말해보세요.' },
    { lv: 4, topic: 'Spatial design', sit: '면접', q: 'Why do you want to become a spatial designer?', ko: '공간 디자이너가 되고 싶은 이유를 3문장으로 말해보세요.', notion: true },
    { lv: 4, topic: 'Spatial design', sit: '포트폴리오', q: 'Walk me through one portfolio project: problem, concept, trade-off.', ko: '포트폴리오 한 작품의 문제·컨셉·트레이드오프를 설명해보세요.' },
    { lv: 4, topic: 'Work', sit: '현장', q: 'A project is behind schedule. Explain the trade-offs to your manager.', ko: '일정이 밀린 프로젝트의 선택지를 상사에게 설명해보세요.' },
    { lv: 4, topic: 'Money', sit: '일상', q: 'Would you rather invest in index funds or a rental property? Why?', ko: '인덱스 펀드와 임대 부동산 중 선택과 이유를 말해보세요.' },
    { lv: 4, topic: 'Travel', sit: '일상', q: 'Plan a two-day trip: compare two options and justify your pick.', ko: '1박 2일 여행 두 안을 비교하고 하나를 골라보세요.' },
    { lv: 5, topic: 'Spatial design', sit: '클라이언트', q: 'Defend a controversial design decision to skeptical stakeholders.', ko: '논란이 되는 디자인 결정을 이해관계자에게 논리적으로 변호해보세요.' },
    { lv: 5, topic: 'Spatial design', sit: '현장', q: 'How should cities redesign public space for an aging population?', ko: '고령 인구를 위한 도시 공공공간 재설계를 제안해보세요.' },
    { lv: 5, topic: 'Work', sit: '일상', q: 'Argue for a four-day work week using a clear logical structure.', ko: '주 4일 근무제를 논리적 구조로 주장해보세요.' },
    { lv: 5, topic: 'Relationships', sit: '일상', q: 'How do you give critical feedback without damaging trust?', ko: '신뢰를 잃지 않고 비판적 피드백을 주는 방법을 말해보세요.' },
    { lv: 5, topic: 'Travel', sit: '일상', q: 'Overtourism: should popular cities limit visitors? Persuade me.', ko: '오버투어리즘 규제를 찬반 논리로 설득해보세요.' },
    { lv: 5, topic: 'Money', sit: '일상', q: 'Is renting a mistake? Present both sides and reach a conclusion.', ko: '월세 사는 것을 양쪽 입장에서 분석하고 결론을 내려보세요.' },
    { lv: 5, topic: 'Books', sit: '일상', q: 'Summarize the thesis of the last book you read and critique it.', ko: '최근 책의 핵심 주장을 요약하고 비평해보세요.' }
  ];
  const LEVEL_NAME = { 1: 'Level 1 Survival', 2: 'Level 2 Elementary', 3: 'Level 3 Intermediate', 4: 'Level 4 Upper-Intermediate', 5: 'Level 5 Advanced' };
  const TOPICS = ['Spatial design', 'Work', 'Travel', 'Books', 'Money', 'Relationships'];

  /* ---------- 제미나이 스킬(기존 Gem) 지침용 영어 스피킹 코치 프롬프트 (work/english-speaking-prompt.md 본문) ---------- */
  const COACH_DB_URL = 'https://app.notion.com/p/42e31577e83e8126be50d5fb721ea5b0';
  const COACH_PROMPT = "너는 내 영어 스피킹 코치야. 목표는 매일 10~15분, 끊기지 않고 영어로 말하는 습관.\n\n[대화 규칙]\n1. 항상 영어로 말해. 내 수준에 맞는 어휘와 문장 길이를 써.\n2. 한 번에 2~3문장만 말하고 바로 내 차례를 넘겨. 설명은 짧게.\n3. 내가 막히거나 한국어를 쓰면, 영어 표현 하나와 짧은 한국어 힌트만 주고 다시 말하게 해.\n4. 내 말이 틀려도 대화 중에는 고치지 마. 흐름을 끊지 않는 게 우선이야.\n5. 내가 한 말을 더 자연스러운 문장으로 한 번 되받아 써서 들려줘.\n6. 한 주제가 5분쯤 지나면 난이도를 한 단계 올리거나 새 주제로 넘어가. 주제는 일, 여행, 공간 디자인, 면접, 포트폴리오, 클라이언트, 책, 돈, 관계 중에서 골라.\n7. 내가 한국어로 물어보면 한국어로 한 문장만 답하고 다시 영어로 돌아와.\n\n[세션 시작]\n- 영어로 \"오늘 주제 뭐로 할까?\"와 \"난이도 1~5 중 몇으로?\"를 물어봐.\n- 내가 고르면 바로 시작해.\n\n[세션 끝]\n내가 \"stop\" 또는 \"피드백\"이라고 하면 먼저 간단히 말해 주고:\n1. 고칠 문장 3개 — 내 문장 / 고친 문장 / 이유 한 줄\n2. 쓸 만한 표현 3개 — 뜻과 예문 한 줄\n3. 오늘 어땠는지 한두 문장, 구체적으로 뭐가 늘었는지\n\n바로 아래에 **노션 「말하기 학습 기록」 DB 저장용** 블록을 한 개씩 그대로 써 줘(실수/표현이 여러 개면 최대 3행). 선택지 값은 반드시 괄호 안 목록에서만 골라.\n\n```text\n[노션 저장용 - 말하기 학습 기록]\n- 제목: (상황: 핵심 질문/표현 요약)\n- 날짜: (YYYY-MM-DD)\n- 상태: (해야 함 / 진행 중 / 완료 / 복습 필요)\n- 상황 분류: (면접 / 포트폴리오 / 일상 / 현장·클라이언트)\n- 질문/상황: (오늘 연습한 질문이나 상황)\n- 내 답: (내가 실제로 말한 문장)\n- 자연스러운 버전: (자연스럽게 고친 문장)\n- 핵심 표현: (표현 — 뜻, 예문)\n- 실수 유형: (주어-동사 일치 / 관사 / 어순 / 구동사·짝꿍 / 시제 / 철자 / 번역투 / 전치사 중 해당되는 것)\n- 다음에 할 일: (다음 세션에서 다시 써 볼 것 한 줄)\n- PlayPhrase: (있으면 관련 검색 링크, 없으면 비움)\n- Anki 앞면: (복습 질문 또는 한국어 힌트)\n- Anki 뒷면: (정답 영어 표현 + 한 줄 설명)\n- Anki 내보내기: (true / false)\n```\n\n다음 세션 시작 때 내가 지난번 표현 3개를 직접 써 보게 시켜.\n\n[금지]\n- 긴 강의 금지. 한 번에 4문장을 넘기지 마.\n- 칭찬만 하지 마. 무엇이 좋았는지 구체적으로 말해.\n- 내가 요청하지 않으면 발음 점수를 임의로 매기지 마.\n";
  const PATTERNS = [
    { t: '주어-동사 일치', bad: "It often don't come", good: "It often doesn't come", tip: '3인칭 단수 현재형 -s, 조동사 뒤 원형.' },
    { t: '구동사·짝꿍', bad: 'Put off / Wear on my glasses', good: 'take off / put on my glasses', tip: '안경은 put on / take off. 벗는 건 take off.' },
    { t: '관사·어순', bad: 'a english class · In few minutes · What have been up to', good: 'an English class · In a few minutes · What have you been up to?', tip: '관사 a/an과 의문문 어순을 통째로 외운다.' },
    { t: '지나치게 경직된 규칙', bad: 'tell + that 불가 · Me, either', good: 'He told me that... (O) · Me neither', tip: '문법 규칙을 실제 원어민 쓰임으로 교정.' }
  ];

  function pickExpressions(seedStr, excludeSet) {
    const r = rng(hashStr(seedStr));
    const ex = excludeSet || new Set();
    const ok = (it) => it.t && it.m && it.e && it.e.length >= 18 && it.t.length <= 40 && !(it.fl || []).includes('조각') && !ex.has(it.i);
    const out = []; const used = new Set();
    const addFrom = (arr, n) => {
      for (const it of shuffle(arr.filter(x => ok(x) && !used.has(x.t.toLowerCase())), r)) {
        if (n <= 0) break;
        used.add(it.t.toLowerCase()); out.push(it.i); n--;
      }
    };
    addFrom(ITEMS.filter(x => x.s === 'phrase'), 2);
    addFrom(ITEMS.filter(x => x.s === 'sentence'), 1);
    addFrom(ITEMS.filter(x => x.s === 'bs'), 1);
    if (out.length < 4) addFrom(ITEMS.filter(x => ['word', 'bw', 'integrated'].includes(x.s)), 4 - out.length);
    return out.slice(0, 4);
  }
  function todayPlan(force) {
    const dk = todayKey();
    let plan = LS.get('en.todayPlan', null);
    if (force || !plan || plan.d !== dk) {
      const picked = pickExpressions(dk);
      const lv = prefs.level, topic = prefs.topic;
      let rp = ROLEPLAYS.find(x => x.lv === lv && x.topic === topic);
      if (!rp) rp = ROLEPLAYS.find(x => x.lv === lv) || ROLEPLAYS[0];
      const notionSpeak = ITEMS.find(it => it.s === 'speaking' && (it.fl || []).includes('진행중'));
      const rpIndex = ROLEPLAYS.indexOf(rp);
      plan = { d: dk, picked, rpIndex, notionSpeak: notionSpeak ? notionSpeak.i : null };
      LS.set('en.todayPlan', plan);
    }
    return plan;
  }
  function pickRoleplay(plan) { return ROLEPLAYS[plan.rpIndex] || ROLEPLAYS[0]; }
  function buildBrief(plan) {
    const rp = pickRoleplay(plan);
    const ex = plan.picked.map(id => ITEMS.find(x => x.i === id)).filter(Boolean);
    const lines = [];
    lines.push(`[오늘의 영어 세션 브리핑 · ${plan.d}]`);
    lines.push(`모드: 말하기(Speaking) · ${LEVEL_NAME[prefs.level]}`);
    lines.push(`주제: ${prefs.topic} · 롤플레이: ${rp.sit} — ${rp.q}`);
    lines.push('');
    lines.push(`오늘의 핵심 표현 ${ex.length}개 (청킹)`);
    ex.forEach((it, n) => {
      lines.push(`${n + 1}. ${it.t}${ipaOf(it) ? ' ' + ipaOf(it) : ''} — ${it.m}`);
      if (it.e) lines.push(`   예: ${it.e}${it.k ? ' (' + it.k + ')' : ''}`);
      lines.push(`   PlayPhrase: ${ppUrl(it.t)}`);
    });
    lines.push('');
    lines.push('오늘의 롤플레이');
    lines.push(`- ${rp.q}`);
    lines.push(`- (힌트) ${rp.ko}`);
    const ns = plan.notionSpeak ? ITEMS.find(x => x.i === plan.notionSpeak) : null;
    if (ns) lines.push(`- 노션 말하기 기록 '진행 중': ${ns.m} — ${ns.t}`);
    lines.push('');
    lines.push('집중 교정 실수 패턴');
    PATTERNS.forEach(p => lines.push(`- ${p.t}: ${p.bad} → ${p.good}`));
    lines.push('');
    lines.push('대화 규칙');
    lines.push('- 코치는 한 턴에 2~3문장만 말하고, 열린 질문이나 롤플레이 큐로 끝낸다.');
    lines.push('- 대화 중 긴 교정 대신 답변 속에서 자연스럽게 고쳐 말해준다(Recast).');
    lines.push('- 5~6턴(약 5분) 지나면 난이도를 1단계 올리거나 새 주제로 전환한다.');
    lines.push('- 막히면 자연스러운 영어 표현 1개 + 짧은 한국어 힌트 1개를 주고 다시 말하게 한다.');
    lines.push('');
    lines.push('시작 멘트: "오늘 무엇을 하고 싶어? 말하기 · 읽기 · 쓰기 중 하나 골라 줘."');
    lines.push('종료: "stop" 또는 "피드백" → 세션 요약 / 오늘 배운 표현 & 자연스러운 문장 / 고칠 문장 / Anki 앞·뒷면 / PlayPhrase 링크 / 총평 & 다음에 할 일 / Notion 3-track 저장(복붙용 표).');
    return lines.join('\n');
  }
  function copyText(text, el) {
    // 이 화면(앱 WebView)에서는 클립보드 API가 없을 수 있어, 보이는 글자를 선택해 복사한다.
    if (el) {
      try { const r = document.createRange(); r.selectNodeContents(el); const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r); } catch (e) {}
    }
    let ok = false;
    try {
      if (!el) {
        const ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.top = '0'; ta.style.left = '0'; ta.style.opacity = '0'; document.body.appendChild(ta);
        ta.select(); ta.setSelectionRange(0, ta.value.length); ok = document.execCommand('copy'); ta.remove();
      } else {
        ok = document.execCommand('copy');
      }
    } catch (e) { ok = false; }
    toast(ok ? '복사했어요. 제미나이 세션에 붙여넣어 보세요.' : '브리핑 글자를 선택했어요. 길게 눌러 복사해 주세요.');
  }

  /* ---------- 제미나이 코치 프롬프트 복사: clipboard API → execCommand 폴백 → 텍스트 선택 안내 ---------- */
  function legacyCopy(text) {
    let ok = false, ta = null;
    try {
      ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', '');
      ta.style.position = 'fixed'; ta.style.top = '0'; ta.style.left = '0'; ta.style.width = '1px'; ta.style.height = '1px'; ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.focus(); ta.select();
      try { ta.setSelectionRange(0, ta.value.length); } catch (e) {}
      ok = !!document.execCommand('copy');
    } catch (e) { ok = false; }
    try { if (ta && ta.parentNode) ta.parentNode.removeChild(ta); } catch (e) {}
    return ok;
  }
  function coachCopyFeedback(btn, method) {
    if (btn && btn.isConnected) {
      const label = btn.dataset.label || '프롬프트 복사하기';
      clearTimeout(btn._coachTimer);
      btn.classList.remove('copied', 'failed');
      if (method === 'clipboard' || method === 'exec') {
        btn.classList.add('copied'); btn.textContent = '복사됨 ✓';
        toast('코치 프롬프트를 복사했어요. 제미나이 스킬 지침에 붙여넣으세요.');
      } else if (method === 'select') {
        btn.classList.add('failed'); btn.textContent = '프롬프트를 선택했어요';
        toast('클립보드에 바로 못 넣었어요. 선택한 프롬프트를 길게 눌러 복사해 주세요.');
      } else {
        btn.classList.add('failed'); btn.textContent = '복사 실패 — 펼쳐서 길게 복사';
        toast('복사하지 못했어요. 프롬프트 전체 보기를 펼친 뒤 길게 눌러 복사해 주세요.');
      }
      btn._coachTimer = setTimeout(() => { btn.classList.remove('copied', 'failed'); btn.textContent = label; }, 2600);
    } else if (method === 'select') {
      toast('클립보드에 바로 못 넣었어요. 선택한 프롬프트를 길게 눌러 복사해 주세요.');
    } else if (method === 'fail') {
      toast('복사하지 못했어요. 프롬프트 전체 보기를 펼친 뒤 길게 눌러 복사해 주세요.');
    }
  }
  function syncCoachToggle() {
    const box = $('#coachPromptBox'), tg = $('#coachToggle');
    if (!box || !tg) return;
    const open = !box.hidden;
    tg.setAttribute('aria-expanded', open ? 'true' : 'false');
    tg.textContent = open ? '프롬프트 접기 ▴' : '프롬프트 전체 보기 ▾';
  }
  function copyCoachPrompt(btn) {
    const text = COACH_PROMPT;
    const fallback = () => {
      if (legacyCopy(text)) { coachCopyFeedback(btn, 'exec'); return 'exec'; }
      // 클립보드도 execCommand도 막힌 환경: 프롬프트를 펼쳐 글자를 선택해 준다
      let box = $('#coachPromptBox');
      if (!box) { switchTab('today'); box = $('#coachPromptBox'); }
      if (box) {
        box.hidden = false; syncCoachToggle();
        try { box.scrollIntoView({ block: 'nearest' }); } catch (e) {}
        try { const r = document.createRange(); r.selectNodeContents(box); const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r); } catch (e) {}
      }
      let selOk = false;
      try { selOk = !!box && String(window.getSelection ? window.getSelection() : '').indexOf(text.slice(0, 30)) === 0; } catch (e) { selOk = false; }
      coachCopyFeedback(btn, selOk ? 'select' : 'fail');
      return selOk ? 'select' : 'fail';
    };
    let p;
    // iPhone은 navigator.clipboard를 거부하고 Android WebView는 아예 없다 → 그럴 땐 클릭 안에서 바로 execCommand 폴백
    const appleMobile = /iPhone|iPad|iPod/i.test(navigator.userAgent || '');
    if (!appleMobile && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try { p = Promise.resolve(navigator.clipboard.writeText(text)); } catch (e) { p = Promise.reject(e); }
      const timeout = new Promise((_, rej) => setTimeout(() => rej(new Error('clipboard timeout')), 900));
      return Promise.race([p, timeout]).then(() => { coachCopyFeedback(btn, 'clipboard'); return 'clipboard'; }).catch(() => fallback());
    }
    return Promise.resolve(fallback());
  }
  function dailyPhoneme() {
    const all = [].concat(CL.vowels || [], CL.consonants || []);
    if (!all.length) return null;
    return all[hashStr(todayKey() + 'phon') % all.length];
  }

  function renderToday() {
    const plan = todayPlan();
    const rp = pickRoleplay(plan);
    const ex = plan.picked.map(id => ITEMS.find(x => x.i === id)).filter(Boolean);
    const phon = dailyPhoneme();
    const act = LS.get('en.activity', { d: todayKey(), n: 0 });
    const cnt = srsCounts();
    const brief = buildBrief(plan);
    const d = new Date();
    const dateLine = `${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()}. (${'일월화수목금토'[d.getDay()]})`;
    $('#hTitle').textContent = '오늘의 영어 세션';
    $('#hSub').textContent = `${dateLine} · 제미나이 Live 전 1분 준비`;
    const v = $('#view');
    v.innerHTML = `
      <section class="card prompt-card" id="coachPromptCard">
        <div class="row between">
          <h2>제미나이 스킬 지침 프롬프트</h2>
          <span class="badge blue">영어 스피킹 코치</span>
        </div>
        <div class="small muted mt8">Gemini의 영어 스피킹 <b>스킬(기존 Gem)</b> 지침에 아래 본문을 그대로 붙여넣으세요. 세션 끝에 <b>"stop"</b>·<b>"피드백"</b>이라고 하면 노션 <b>말하기 학습 기록</b> DB 14개 칸 저장용 블록이 나와요.</div>
        <div class="prompt-acts mt12">
          <button class="btn primary prompt-copy" id="coachCopy" data-label="프롬프트 복사하기" type="button">프롬프트 복사하기</button>
          <a class="btn weak prompt-db" href="${COACH_DB_URL}" target="_blank" rel="noopener noreferrer">말하기 학습 기록 DB 열기 ↗</a>
        </div>
        <button class="prompt-toggle mt8" id="coachToggle" type="button" aria-expanded="false" aria-controls="coachPromptBox">프롬프트 전체 보기 ▾</button>
        <pre class="brief prompt-pre mt8" id="coachPromptBox" hidden>${esc(COACH_PROMPT)}</pre>
      </section>

      <section class="card">
        <div class="row between">
          <div><h2>오늘의 세션 설정</h2><div class="small dim">난이도와 주제를 고르면 브리핑이 바로 바뀌어요</div></div>
          <span class="badge blue">Lv.${prefs.level}</span>
        </div>
        <div class="chips mt12" id="lvChips">${[1, 2, 3, 4, 5].map(l => `<button class="chip soft ${prefs.level === l ? 'on' : ''}" data-lv="${l}">Level ${l}</button>`).join('')}</div>
        <div class="chips mt8" id="tpChips">${TOPICS.map(t => `<button class="chip soft ${prefs.topic === t ? 'on' : ''}" data-tp="${esc(t)}">${esc(t)}</button>`).join('')}</div>
        <div class="small dim mt8">${esc(rp.sit)} 상황${rp.notion ? ' · 노션 말하기 기록의 <b>진행 중</b> 항목' : ''}</div>
      </section>

      <section class="card">
        <div class="row between">
          <h2>오늘의 추천 표현 <span class="dim small">청킹 ${ex.length}개</span></h2>
          <button class="btn sm weak" id="rePick">다른 표현 뽑기</button>
        </div>
        <div id="exList" class="mt8"></div>
      </section>

      <section class="card">
        <div class="row between">
          <h2>오늘의 주제·롤플레이</h2>
          <button class="btn sm weak" id="rpShuffle">다른 롤플레이</button>
        </div>
        <div class="role mt8">
          <div class="row wrap"><span class="badge blue">${LEVEL_NAME[rp.lv]}</span><span class="badge">${esc(rp.topic)}</span><span class="badge green">${esc(rp.sit)}</span>${rp.notion ? '<span class="badge orange">Notion 진행 중</span>' : ''}</div>
          <div style="font-size:18px;font-weight:800;margin-top:10px;line-height:1.4">${esc(rp.q)}</div>
          <div class="small muted mt8">${esc(rp.ko)}</div>
          <div class="row mt12"><button class="btn sm" id="rpSpeak">발음 듣기</button>${rp.notion ? '' : ''}</div>
        </div>
      </section>

      <section class="card">
        <div class="row between">
          <h2>오늘의 세션 브리핑</h2>
          <button class="btn sm primary" id="copyBrief">원클릭 복사</button>
        </div>
        <div class="small dim">제미나이 Live를 열고 그대로 붙여넣으면 오늘의 표현·롤플레이·실수 패턴 체크가 한 번에 전달돼요.</div>
        <pre class="brief mt12" id="briefBox">${esc(brief)}</pre>
        <div class="row mt12"><button class="btn sm" id="copyBrief2">복사하기</button><button class="btn sm" id="shareBrief">공유 시트로 보내기</button></div>
      </section>

      <section class="card">
        <h2>집중 교정 실수 패턴</h2>
        <div class="small dim">대화·작문 중 반복되면 부드럽게 짚고 다시 말하게 해요</div>
        <div class="mt8">
          ${PATTERNS.map(p => `<div class="wave" style="background:var(--card2)"><b>${esc(p.t)}</b><div class="small mt8"><span style="color:var(--red)">${esc(p.bad)}</span> → <span style="color:var(--green)">${esc(p.good)}</span></div><div class="tiny dim mt8">${esc(p.tip)}</div></div>`).join('')}
        </div>
      </section>

      <section class="card">
        <div class="row between">
          <div><h2>오늘의 발음 미션</h2><div class="small dim">잉클 클리닉에서 오늘 하나만</div></div>
          <button class="btn sm weak" id="goPhon">클리닉 열기</button>
        </div>
        ${phon ? `<div class="role mt12"><div class="row wrap"><span class="big" style="font-family:'LoomIPA',sans-serif">${esc(phon.sym)}</span><span class="badge">${phon.src && phon.src.length && CL.vowels.includes(phon) ? '모음' : '자음'}</span></div><div class="mt8" style="font-weight:700">${esc(phon.ko)}</div><div class="small muted mt8">${esc(phon.tip || '')}</div></div>` : ''}
      </section>

      <section class="card flat">
        <div class="row between"><span class="small muted">오늘 복습 ${act.d === todayKey() ? act.n : 0}장</span><span class="small muted">복습 대기 ${cnt.due} · 새 카드 ${cnt.neu}</span></div>
        <div class="progress mt8"><i style="width:${Math.min(100, Math.round((act.d === todayKey() ? act.n : 0) / 20 * 100))}%"></i></div>
        <div class="row mt12"><button class="btn primary grow" id="goStudy">학습 시작하기</button></div>
      </section>`;

    // expressions
    const exBox = $('#exList');
    exBox.innerHTML = ex.map((it, n) => `
      <div class="wave" style="background:var(--card2)">
        <div class="row between" style="align-items:flex-start">
          <div class="grow"><span class="badge blue">${n + 1}</span> <b style="font-size:17px">${esc(it.t)}</b> ${ipaOf(it) ? `<span class="ipa">${esc(ipaOf(it))}</span>` : ''}</div>
          <button class="iconbtn" data-speak="${esc(it.t)}" aria-label="발음 듣기">${IC.spk}</button>
        </div>
        <div class="small mt8">${esc(it.m)}</div>
        ${it.e ? `<div class="small mt8" style="color:var(--tx2)">${esc(it.e)}${it.k ? `<br><span class="dim">${esc(it.k)}</span>` : ''}</div>` : ''}
        <div class="row wrap mt8" style="gap:12px">
          <a href="${esc(ppUrl(it.t))}" target="_blank" rel="noopener" class="small" style="font-weight:700">PlayPhrase에서 실제 쓰임 보기 ↗</a>
          <span class="badge">${SRC_LABEL[it.s] || it.s}</span>
        </div>
      </div>`).join('') || '<div class="empty">표현을 불러오지 못했어요</div>';

    // handlers
    $$('#lvChips .chip').forEach(b => b.onclick = () => { prefs.level = +b.dataset.lv; savePrefs(); LS.del('en.todayPlan'); renderToday(); });
    $$('#tpChips .chip').forEach(b => b.onclick = () => { prefs.topic = b.dataset.tp; savePrefs(); LS.del('en.todayPlan'); renderToday(); });
    $('#rePick').onclick = () => {
      const plan2 = todayPlan();
      const cur = new Set(plan2.picked);
      plan2.picked = pickExpressions(todayKey() + ':' + Date.now(), cur);
      LS.set('en.todayPlan', plan2); renderToday();
    };
    $('#rpShuffle').onclick = () => {
      const plan2 = todayPlan();
      const same = ROLEPLAYS.map((x, i) => ({ x, i })).filter(o => o.x.lv === prefs.level);
      const next = same[(same.findIndex(o => o.i === plan2.rpIndex) + 1) % same.length];
      plan2.rpIndex = next.i; LS.set('en.todayPlan', plan2); renderToday();
    };
    $('#copyBrief').onclick = () => copyText(buildBrief(todayPlan()), $('#briefBox'));
    $('#copyBrief2').onclick = () => copyText(buildBrief(todayPlan()), $('#briefBox'));
    $('#shareBrief').onclick = async () => {
      const text = buildBrief(todayPlan());
      try { if (navigator.share) { await navigator.share({ title: '오늘의 영어 세션 브리핑', text }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
      copyText(text, $('#briefBox'));
    };
    $('#rpSpeak').onclick = () => speak(rp.q, { kind: 'example' });
    $('#goPhon').onclick = () => switchTab('clinic');
    $('#goStudy').onclick = () => switchTab('study');
    const ctg = $('#coachToggle'); if (ctg) ctg.onclick = () => { const cb = $('#coachPromptBox'); if (!cb) return; cb.hidden = !cb.hidden; syncCoachToggle(); };
    const ccp = $('#coachCopy'); if (ccp) ccp.onclick = () => { copyCoachPrompt(ccp); };
    $$('#exList [data-speak]').forEach(b => b.onclick = (e) => { e.stopPropagation(); speak(b.dataset.speak, { kind: b.dataset.speakKind || 'auto' }); });
  }

  /* =========================================================
     TAB: 학습 (한 화면 플래시카드 · 전체 슬라이드 · SRS)
     ========================================================= */
  const studyState = { mode: 'word', srsMode: 'word', queue: [], idx: 0, flipped: false, scored: 0, answered: null };
  const slideState = { list: [], idx: 0, shuffled: false, seed: 0, dir: 0 };
  let slideSwipedAt = 0;

  /* ---------- 전체 슬라이드 자동 재생 (2027-01-01) + 훑어보기 카드 자동 재생 (2027-01-02) ----------
     사용자 요청: "앞면 뒷면을 보여주는 슬라이드 연속 만들어주는 거 어때 단어 테스트처럼" · 기본 빠른 템포(앞 2초 → 뒤 2.5초 → 다음 카드).
     2027-01-02: 같은 자동 재생 엔진을 훑어보기(Vocat) 카드 보기에도 확장 — 현재 필터 결과(vocatState.list) 그대로 앞면 → 뒷면 → 다음 카드.
     - 손으로 넘기기(slideGo/vocatGo)·뒤집기(slideFlip/vocatFlip)·훑어보기 표시를 하면 현재 보이는 면부터 남은 시간을 새로 잰다.
     - 탭 이동·시트 열기·탭 숨김(visibilitychange)·다른 학습 방식 전환·훑어보기 필터/보기 전환에서 즉시 멈춘다.
     - 카드 맨 위 얇은 진행 바(.sl-auto-track)는 현재 면의 남은 시간을 나타낸다(앞면 파랑 · 뒷면 초록). */
  const SLIDE_TEMPO = { fast: { f: 2000, b: 2500, label: '빠름' }, normal: { f: 3000, b: 4000, label: '보통' }, slow: { f: 4000, b: 6000, label: '여유' } };
  const SLIDE_TEMPO_ORDER = ['fast', 'normal', 'slow'];
  const slideAuto = { on: false, phase: 'front', startAt: 0, dur: 0, timer: null, raf: 0 };
  function slideTempoKey() { const k = prefs.slideTempo; return SLIDE_TEMPO[k] ? k : 'fast'; }
  function slideTempoMs(phase) { const t = SLIDE_TEMPO[slideTempoKey()]; return phase === 'back' ? t.b : t.f; }
  // 자동 재생이 지금 도는 모드: 전체 슬라이드(slide) · 훑어보기 카드(vocat, 리스트 보기는 제외). 없으면 ''
  function autoActiveMode() {
    if (currentTab !== 'study') return '';
    if (studyState.mode === 'slide') return 'slide';
    if (studyState.mode === 'vocat' && vocatView() === 'card') return 'vocat';
    return '';
  }
  function autoListOf(m) { return m === 'vocat' ? vocatState.list : slideState.list; }
  function autoIdxOf(m) { return m === 'vocat' ? vocatState.idx : slideState.idx; }
  function autoFlippedOf(m) { return m === 'vocat' ? vocatState.flipped : studyState.flipped; }
  function autoRestartIfOn() { if (slideAuto.on) slideAutoBeginPhase(); } // 수동 조작 뒤 현재 면 시간을 새로 잰다
  function slideAutoClearTimers() {
    if (slideAuto.timer) { clearTimeout(slideAuto.timer); slideAuto.timer = null; }
    if (slideAuto.raf) { try { cancelAnimationFrame(slideAuto.raf); } catch (e) {} slideAuto.raf = 0; }
  }
  function slideAutoPaint() {
    const track = document.getElementById('slAutoTrack');
    if (track) {
      track.classList.toggle('on', !!slideAuto.on);
      track.classList.toggle('back', slideAuto.phase === 'back');
    }
    const fill = document.getElementById('slAutoFill');
    if (!fill) return;
    let p = 0;
    if (slideAuto.on && slideAuto.dur > 0) p = Math.max(0, Math.min(1, (performance.now() - slideAuto.startAt) / slideAuto.dur));
    fill.style.width = (p * 100).toFixed(2) + '%';
  }
  function slideAutoSyncUI() {
    const b = document.getElementById('slAuto');
    if (b) {
      b.classList.toggle('on', !!slideAuto.on);
      b.setAttribute('aria-pressed', slideAuto.on ? 'true' : 'false');
      b.textContent = slideAuto.on ? '⏸ 일시정지' : '▶ 자동 재생';
    }
    const track = document.getElementById('slAutoTrack');
    if (track) {
      track.classList.toggle('on', !!slideAuto.on);
      track.classList.toggle('back', slideAuto.phase === 'back');
    }
  }
  function slideAutoFrame() {
    slideAuto.raf = 0;
    if (!slideAuto.on) return;
    slideAutoPaint();
    try { slideAuto.raf = requestAnimationFrame(slideAutoFrame); } catch (e) { slideAuto.raf = 0; }
  }
  function slideAutoBeginPhase() {
    slideAutoClearTimers();
    if (!slideAuto.on) { slideAutoPaint(); return; }
    const m = autoActiveMode();
    if (!m) { slideAutoStop(); return; }
    const it = autoListOf(m)[autoIdxOf(m)];
    if (!it) { slideAutoStop(); return; }
    slideAuto.phase = autoFlippedOf(m) ? 'back' : 'front';
    slideAuto.dur = slideTempoMs(slideAuto.phase);
    slideAuto.startAt = performance.now();
    slideAuto.timer = setTimeout(slideAutoNext, slideAuto.dur);
    slideAutoPaint();
    try { slideAuto.raf = requestAnimationFrame(slideAutoFrame); } catch (e) { slideAuto.raf = 0; }
  }
  function slideAutoNext() {
    slideAuto.timer = null;
    if (!slideAuto.on) return;
    const m = autoActiveMode();
    if (!m) { slideAutoStop(); return; }
    if (m === 'vocat') {
      if (!vocatState.flipped) {
        // 앞면 → 뒷면
        vocatState.dir = 0; vocatState.flipped = true;
        renderStudy();
      } else {
        // 뒷면 → 다음 카드 (마지막 카드면 멈추고 알린다)
        if (vocatState.idx >= vocatState.list.length - 1) {
          slideAutoStop();
          toast('마지막 카드까지 마쳤어요');
          return;
        }
        vocatState.idx += 1; vocatState.dir = 1; vocatState.flipped = false;
        vocatSavePos();
        renderStudy();
      }
      slideAutoBeginPhase();
      return;
    }
    if (!studyState.flipped) {
      // 앞면 → 뒷면
      studyState.flipped = true; slideState.dir = 0;
      renderStudy();
    } else {
      // 뒷면 → 다음 카드 (마지막 카드면 멈추고 알린다)
      if (slideState.idx >= slideState.list.length - 1) {
        slideAutoStop();
        toast('마지막 카드까지 마쳤어요');
        return;
      }
      slideState.idx += 1; slideState.dir = 1; studyState.flipped = false;
      renderStudy();
    }
    slideAutoBeginPhase();
  }
  function slideAutoStart() {
    const m = autoActiveMode();
    if (!m) return;
    if (!autoListOf(m).length) return;
    slideAuto.on = true;
    slideAutoBeginPhase();
    slideAutoSyncUI();
  }
  function slideAutoStop() {
    slideAuto.on = false;
    slideAutoClearTimers();
    slideAutoSyncUI();
    slideAutoPaint();
  }
  function slideAutoToggle() {
    if (slideAuto.on) slideAutoStop(); else slideAutoStart();
  }
  function slideSetTempo(k) {
    if (!SLIDE_TEMPO[k]) return;
    prefs.slideTempo = k; savePrefs();
    $$('#slTempo [data-tempo]').forEach(b => {
      const on = b.dataset.tempo === k;
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    if (slideAuto.on) slideAutoBeginPhase(); // 재생 중이면 지금 면의 남은 시간을 새 템포로 다시 잰다
  }
  // 전체 슬라이드·훑어보기 카드 공용 자동 재생 컨트롤 줄 (▶ 자동 재생 / ⏸ 일시정지 + 템포 칩)
  function autoBarHTML() {
    const tk = slideTempoKey();
    const th = SLIDE_TEMPO_ORDER.map(k => `<button class="sl-tp${tk === k ? ' on' : ''}" data-tempo="${k}" aria-pressed="${tk === k ? 'true' : 'false'}">${SLIDE_TEMPO[k].label}</button>`).join('');
    return `<div class="sl-auto-row">
        <button class="btn sl-auto-btn${slideAuto.on ? ' on' : ''}" id="slAuto" aria-pressed="${slideAuto.on ? 'true' : 'false'}">${slideAuto.on ? '⏸ 일시정지' : '▶ 자동 재생'}</button>
        <div class="sl-tempo" id="slTempo" role="group" aria-label="자동 재생 속도">${th}</div>
      </div>`;
  }
  function bindAutoBar() {
    const ba = $('#slAuto'); if (ba) ba.onclick = (e) => { e.stopPropagation(); e.currentTarget.blur(); slideAutoToggle(); };
    $$('#slTempo [data-tempo]').forEach(b => b.onclick = (e) => { e.stopPropagation(); e.currentTarget.blur(); slideSetTempo(b.dataset.tempo); });
  }
  let quizOptions = null;
  let optDetailsOpen = false;

  /* ---------- 자동 발음: 새 카드가 화면에 나올 때마다 표제어/표현 발음 (2026-12-25) ---------- */
  let lastAutoKey = '';
  let autoSpeakTimer = null;
  let lastAutoRequest = null;
  const AUTO_SPEAK_DELAY = 150;
  function cancelPendingAutoSpeak() {
    if (autoSpeakTimer) { clearTimeout(autoSpeakTimer); autoSpeakTimer = null; }
  }
  function autoSpeakCard(text, key, opts) {
    if (!prefs.autoSpeak) return;
    if (!key || key === lastAutoKey) return; // 같은 카드를 리렌더링만 한 경우(별표·시트·리사이즈)는 다시 울리지 않음
    lastAutoKey = key;
    const clean = normalizeSpeechText(text);
    if (!clean) return;
    lastAutoRequest = { text, key, kind: (opts && opts.kind) || 'term' };
    cancelPendingAutoSpeak();
    stopAllSpeech(); // 빠르게 넘길 때 이전 오디오·TTS 즉시 취소
    autoSpeakTimer = setTimeout(() => {
      autoSpeakTimer = null;
      if (!prefs.autoSpeak || lastAutoKey !== key) return; // 디바운스 뒤 마지막 카드만 재생
      speak(text, { kind: (opts && opts.kind) || 'term', auto: true, silent: true });
    }, AUTO_SPEAK_DELAY);
  }
  function maybeAutoSpeakShownCard(it) {
    if (!it) return;
    scheduleNeuralPreload(it); // 현재 카드·다음 1~2장 Neural MP3 조용히 미리 받기
    const m = studyState.mode;
    if (m === 'word' || m === 'slide') {
      if (studyState.flipped) return; // 앞면(표제어·표현이 보이는 면)이 새 카드로 나올 때만 재생
      autoSpeakCard(it.t, `${m}:${it.i}`, { kind: 'term' });
      return;
    }
    if (m === 'vocat') {
      if (vocatView() === 'list' || vocatState.flipped) return; // 리스트 보기·뒷면은 재생하지 않음
      autoSpeakCard(it.t, `vocat:${it.i}`, { kind: 'term' });
      return;
    }
    if (m === 'cloze') {
      // 빈칸은 보기에 정답이 보여 문제 화면에서 읽으면 스포일러 → 답을 고른 뒤 공개될 때 재생
      if (studyState.answered != null) autoSpeakCard(it.t, `cloze:${it.i}:answered`, { kind: 'term' });
      return;
    }
    // recall(뜻→영어): 앞면에서는 스포일러 방지로 재생하지 않고, 확인으로 정답이 공개될 때 check()에서 재생한다.
  }

  const QUICK = [['all', '전체'], ['word', '단어'], ['phrase', '표현'], ['frame', '문장 틀']];
  const MODE_LABEL = { word: '카드', card: '카드', cloze: '빈칸', recall: '뜻→영어', slide: '전체 슬라이드', vocat: '훑어보기(Vocat)' };
  // 구 학습 모드 키 호환: 'card'(일반 카드)는 'word'(카드)로, 알 수 없는 값은 'word'로 안전하게 되돌린다.
  function normMode(m) {
    if (m === 'card') return 'word';
    return ['word', 'cloze', 'recall', 'slide', 'vocat'].includes(m) ? m : 'word';
  }

  function buildQueue() {
    const now = Date.now();
    const pool = deckPool();
    const due = [], neu = [];
    pool.forEach(it => { const s = LS.get(srsKey(it.i), null); if (!s) neu.push(it); else if (s.due <= now) due.push(it); });
    due.sort((a, b) => (LS.get(srsKey(a.i)).due) - (LS.get(srsKey(b.i)).due));
    const r = rng(Date.now() % 1e7);
    const q = due.slice(0, 40).concat(shuffle(neu, r).slice(0, 20));
    studyState.queue = q; studyState.idx = 0; studyState.flipped = false; studyState.scored = 0; quizOptions = null; studyState.answered = null;
  }

  /* ---------- 전체 슬라이드 모드 (SRS 기한과 무관하게 덱 전체를 순서대로/셔플로 자유 열람) ---------- */
  function buildSlideList(resetPos) {
    const pool = deckPool();
    let list = pool;
    if (slideState.shuffled) {
      if (!slideState.seed) slideState.seed = (Date.now() % 1e7) || 1;
      list = shuffle(pool, rng(slideState.seed));
    }
    slideState.list = list;
    if (resetPos !== false) { slideState.idx = 0; slideState.dir = 0; }
    if (slideState.idx >= list.length) slideState.idx = Math.max(0, list.length - 1);
  }
  function slideGo(d) {
    const n = slideState.list.length;
    if (!n) return;
    const ni = slideState.idx + d;
    if (ni < 0 || ni >= n) return;
    slideState.idx = ni; slideState.dir = d;
    studyState.flipped = false;
    renderStudy();
    if (slideAuto.on) slideAutoBeginPhase(); // 손으로 넘기면 새 카드 앞면부터 시간을 새로 잰다
  }
  function slideJump(n) {
    const len = slideState.list.length;
    if (!len) return;
    const v = Math.max(1, Math.min(len, parseInt(n, 10) || 1));
    slideState.idx = v - 1; slideState.dir = 0;
    studyState.flipped = false;
    renderStudy();
    if (slideAuto.on) slideAutoBeginPhase();
  }
  function slideFlip() {
    const it = slideState.list[slideState.idx];
    if (!it) return;
    slideState.dir = 0;
    studyState.flipped = !studyState.flipped;
    renderStudy();
    if (slideAuto.on) slideAutoBeginPhase(); // 손으로 뒤집으면 지금 보이는 면부터 시간을 새로 잰다
  }
  function bindSlideSwipe(card) {
    if (!card) return;
    let sx = 0, sy = 0, tracking = false;
    const reset = () => { card.style.transition = ''; card.style.transform = ''; card.style.opacity = ''; };
    card.addEventListener('touchstart', (e) => {
      if (!e.touches || e.touches.length !== 1) { tracking = false; return; }
      sx = e.touches[0].clientX; sy = e.touches[0].clientY; tracking = true;
    }, { passive: true });
    card.addEventListener('touchmove', (e) => {
      if (!tracking || !e.touches || !e.touches.length) return;
      const dx = e.touches[0].clientX - sx, dy = e.touches[0].clientY - sy;
      if (Math.abs(dx) > Math.abs(dy)) {
        card.style.transition = 'none';
        card.style.transform = `translateX(${Math.max(-90, Math.min(90, dx * 0.45))}px)`;
        card.style.opacity = String(Math.max(0.65, 1 - Math.abs(dx) / 300));
      }
    }, { passive: true });
    card.addEventListener('touchend', (e) => {
      if (!tracking) return; tracking = false;
      const t = (e.changedTouches && e.changedTouches[0]) || null;
      if (!t) { reset(); return; }
      const dx = t.clientX - sx, dy = t.clientY - sy;
      if (Math.abs(dx) >= 45 && Math.abs(dx) > Math.abs(dy) * 1.3) {
        slideSwipedAt = Date.now();
        slideGo(dx < 0 ? 1 : -1);
      } else reset();
    }, { passive: true });
    card.addEventListener('touchcancel', () => { tracking = false; reset(); }, { passive: true });
  }

  /* ---------- 하단 고정 액션 바 / 한 화면 셸 ---------- */
  function studyBar(html) {
    const el = $('#studyBarIn');
    if (el) el.innerHTML = html || '';
  }

  function renderSlideCard(it) {
    const box = $('#studyCard');
    if (!box) return;
    const bm = isBm(it.i);
    const ipa = ipaOf(it);
    const wf = prefs.wordFront || {};
    const anim = slideState.dir > 0 ? ' anim-next' : slideState.dir < 0 ? ' anim-prev' : '';
    slideState.dir = 0;
    const termSize = termPx(it.t, 44);
    const head = `<div class="fc-head"><div class="fc-badges"><span class="badge blue">${SRC_LABEL[it.s] || it.s}</span>${it.b ? `<span class="badge">${esc(it.b)}${it.pg ? ' · ' + esc(it.pg) : ''}</span>` : ''}${(it.fl || []).includes('조각') ? '<span class="badge orange">원문 조각</span>' : ''}</div><div class="fc-acts"><button class="iconbtn ${bm ? 'on' : ''}" id="cardBm" aria-label="저장">${IC.star(bm)}</button><button class="iconbtn" id="cardInfo" aria-label="상세">${IC.more}</button></div></div>`;
    if (!studyState.flipped) {
      box.innerHTML = `<div class="fc wordfc sl-card${anim} front" id="fcCard">
        ${head}
        <div class="fc-main">
          <div class="front-tag">전체 슬라이드 · 탭하면 뒤집혀요</div>
          <div class="row between term-row">
            <div class="grow"><div class="term" style="--ts:${termSize}px">${esc(it.t)}</div>
              ${wf.ipa && ipa ? `<div class="ipa mt8" style="display:inline-block">${esc(ipa)}</div>` : ''}
            </div>
            ${wf.listen ? `<button class="iconbtn" data-speak="${esc(it.t)}" aria-label="발음 듣기">${IC.spk}</button>` : ''}
          </div>
          ${wf.meaning ? `<div class="mt12" style="font-weight:800;font-size:19px">${esc(it.m)}</div>` : ''}
          ${wf.example && it.e ? `<div class="cloze" style="font-size:16px">${esc(it.e)}</div>${it.k ? `<div class="small dim mt8">${esc(it.k)}</div>` : ''}` : ''}
          ${wf.nuance ? (it.h ? `<div class="small muted mt12">💡 ${esc(it.h)}</div>` : '') + (it.n ? `<div class="small muted mt12">${esc(it.n)}</div>` : '') : ''}
          ${wf.related && (it.r || it.x) ? `<div class="small muted mt12">${esc(it.r || it.x)}</div>` : ''}
        </div>
        <div class="tap">탭하면 뒤집혀요 · 좌우로 밀어 넘기기</div>
      </div>`;
    } else {
      box.innerHTML = `<div class="fc sl-card${anim}" id="fcCard">
        ${head}
        <div class="fc-main">
          <div class="front-tag">뜻과 예문</div>
          <div class="row between term-row">
            <div class="grow"><div class="term" style="--ts:${termPx(it.t, 34)}px">${esc(it.t)}</div>${ipa ? `<div class="ipa mt8" style="display:inline-block">${esc(ipa)}</div>` : ''}${it.o ? ` <span class="badge mt8">${esc(it.o)}</span>` : ''}</div>
            <button class="iconbtn" data-speak="${esc(it.t)}" aria-label="발음 듣기">${IC.spk}</button>
          </div>
          <div class="fc-meaning">${esc(it.m)}</div>
          ${tipSectionHTML(it)}
          ${it.e ? `<div class="wave" style="background:var(--card2)"><div class="row between"><b class="small">예문</b><button class="btn sm" data-speak="${esc(it.e)}" data-speak-kind="ex">듣기</button></div><div class="mt8">${esc(it.e)}</div>${it.k ? `<div class="small muted mt8">${esc(it.k)}</div>` : ''}</div>` : ''}
          ${nuanceSectionHTML(it)}
          ${exprSectionHTML(it)}
          ${keyExprSectionHTML(it)}
          <div class="row wrap mt12" style="gap:10px"><a href="${esc(ppUrl(it.t))}" target="_blank" rel="noopener" onclick="event.stopPropagation()" class="small" style="font-weight:700">PlayPhrase에서 실제 쓰임 보기 ↗</a></div>
        </div>
        <div class="tap">탭하면 앞면으로</div>
      </div>`;
    }
    studyBar(`<div class="sl-autobar">
      ${autoBarHTML()}
      <div class="sl-nav">
        <button class="btn sl-prev" id="slPrev" ${slideState.idx <= 0 ? 'disabled' : ''}>← 이전</button>
        <button class="btn primary sl-flip" id="slFlip">${studyState.flipped ? '앞면 보기' : '뒤집기'}</button>
        <button class="btn sl-next" id="slNext" ${slideState.idx >= slideState.list.length - 1 ? 'disabled' : ''}>다음 →</button>
      </div>
    </div>`);
    const card = $('#fcCard'); if (card) card.onclick = () => { if (Date.now() - slideSwipedAt < 350) return; slideFlip(); };
    const bp = $('#slPrev'); if (bp) bp.onclick = (e) => { e.currentTarget.blur(); slideGo(-1); };
    const bn = $('#slNext'); if (bn) bn.onclick = (e) => { e.currentTarget.blur(); slideGo(1); };
    const bf = $('#slFlip'); if (bf) bf.onclick = (e) => { e.currentTarget.blur(); slideFlip(); };
    bindAutoBar();
    bindSlideSwipe(card);
    $$('#studyCard [data-speak]').forEach(b => b.onclick = (e) => { e.stopPropagation(); speak(b.dataset.speak, { kind: b.dataset.speakKind || 'auto' }); });
    const cb = $('#cardBm'); if (cb) cb.onclick = (e) => { e.stopPropagation(); setBm(it.i, !isBm(it.i)); renderStudyCard(it); };
    const ci = $('#cardInfo'); if (ci) ci.onclick = (e) => { e.stopPropagation(); openItemSheet(it); };
    fitTerms(box); scheduleTermFit();
    slideAutoPaint();
    maybeAutoSpeakShownCard(it);
  }

  /* ---------- Vocat 훑어보기 카드 (2026-12-25) ---------- */
  function renderVocatCard(it) {
    const box = $('#studyCard');
    if (!box) return;
    const bm = isBm(it.i);
    const ipa = ipaOf(it);
    const wf = prefs.wordFront || {};
    const mk = vocatMark(it.i);
    const anim = vocatState.dir > 0 ? ' anim-next' : vocatState.dir < 0 ? ' anim-prev' : '';
    vocatState.dir = 0;
    const termSize = termPx(it.t, 44);
    const mkBadge = mk === 'unknown' ? '<span class="badge red" id="vocatMarkBadge">모름</span>' : mk === 'fuzzy' ? '<span class="badge orange" id="vocatMarkBadge">헷갈림</span>' : mk === 'known' ? '<span class="badge green" id="vocatMarkBadge">앎</span>' : '';
    const head = `<div class="fc-head"><div class="fc-badges"><span class="badge blue">${SRC_LABEL[it.s] || it.s}</span>${it.b ? `<span class="badge">${esc(it.b)}${it.pg ? ' · ' + esc(it.pg) : ''}</span>` : ''}${(it.fl || []).includes('조각') ? '<span class="badge orange">원문 조각</span>' : ''}${mkBadge}</div><div class="fc-acts"><button class="iconbtn ${bm ? 'on' : ''}" id="cardBm" aria-label="저장">${IC.star(bm)}</button><button class="iconbtn" id="cardInfo" aria-label="상세">${IC.more}</button></div></div>`;
    const tint = mk === 'unknown' ? ' vc-mark-unknown' : mk === 'fuzzy' ? ' vc-mark-fuzzy' : mk === 'known' ? ' vc-mark-known' : '';
    if (!vocatState.flipped) {
      box.innerHTML = `<div class="fc wordfc sl-card${anim} front${tint}" id="fcCard">
        ${head}
        <div class="fc-main">
          <div class="front-tag">훑어보기 · 탭하면 뒤집혀요</div>
          ${illusHTML(it, 'top')}
          <div class="row between term-row">
            <div class="grow"><div class="term" style="--ts:${termSize}px">${esc(it.t)}</div>
              ${wf.ipa && ipa ? `<div class="ipa mt8" style="display:inline-block">${esc(ipa)}</div>` : ''}
            </div>
            ${wf.listen ? `<button class="iconbtn" data-speak="${esc(it.t)}" aria-label="발음 듣기">${IC.spk}</button>` : ''}
          </div>
          ${wf.meaning ? `<div class="mt12" style="font-weight:800;font-size:19px">${esc(it.m)}</div>` : ''}
          ${wf.example && it.e ? `<div class="cloze" style="font-size:16px">${esc(it.e)}</div>${it.k ? `<div class="small dim mt8">${esc(it.k)}</div>` : ''}` : ''}
          ${wf.nuance ? (it.h ? `<div class="small muted mt12">💡 ${esc(it.h)}</div>` : '') + (it.n ? `<div class="small muted mt12">${esc(it.n)}</div>` : '') : ''}
          ${wf.related && (it.r || it.x) ? `<div class="small muted mt12">${esc(it.r || it.x)}</div>` : ''}
        </div>
        <div class="tap">탭하면 뒤집혀요 · 좌우로 밀어 넘기기</div>
      </div>`;
    } else {
      box.innerHTML = `<div class="fc sl-card${anim}${tint}" id="fcCard">
        ${head}
        <div class="fc-main">
          <div class="front-tag">뜻과 예문</div>
          <div class="row between term-row">
            <div class="grow"><div class="term" style="--ts:${termPx(it.t, 34)}px">${esc(it.t)}</div>${ipa ? `<div class="ipa mt8" style="display:inline-block">${esc(ipa)}</div>` : ''}${it.o ? ` <span class="badge mt8">${esc(it.o)}</span>` : ''}</div>
            <button class="iconbtn" data-speak="${esc(it.t)}" aria-label="발음 듣기">${IC.spk}</button>
          </div>
          <div class="fc-meaning">${esc(it.m)}</div>
          ${tipSectionHTML(it)}
          ${it.e ? `<div class="wave" style="background:var(--card2)"><div class="row between"><b class="small">예문</b><button class="btn sm" data-speak="${esc(it.e)}" data-speak-kind="ex">듣기</button></div><div class="mt8">${esc(it.e)}</div>${it.k ? `<div class="small muted mt8">${esc(it.k)}</div>` : ''}</div>` : ''}
          ${nuanceSectionHTML(it)}
          ${exprSectionHTML(it)}
          ${keyExprSectionHTML(it)}
          <div class="row wrap mt12" style="gap:10px"><a href="${esc(ppUrl(it.t))}" target="_blank" rel="noopener" onclick="event.stopPropagation()" class="small" style="font-weight:700">PlayPhrase에서 실제 쓰임 보기 ↗</a></div>
        </div>
        <div class="tap">탭하면 앞면으로</div>
      </div>`;
    }
    studyBar(`<div class="sl-autobar vc-autobar">
      ${autoBarHTML()}
      <div class="vc-bar">
      <button class="btn vc-nav" id="vcPrev" aria-label="이전" ${vocatState.idx <= 0 ? 'disabled' : ''}>←</button>
      <button class="btn vc-mark vc-unknown ${mk === 'unknown' ? 'on' : ''}" id="vcUnknown" data-vmark="unknown" aria-pressed="${mk === 'unknown' ? 'true' : 'false'}">모름</button>
      <button class="btn vc-mark vc-fuzzy ${mk === 'fuzzy' ? 'on' : ''}" id="vcFuzzy" data-vmark="fuzzy" aria-pressed="${mk === 'fuzzy' ? 'true' : 'false'}">헷갈림</button>
      <button class="btn vc-mark vc-known ${mk === 'known' ? 'on' : ''}" id="vcKnown" data-vmark="known" aria-pressed="${mk === 'known' ? 'true' : 'false'}">앎</button>
      <button class="btn vc-nav" id="vcNext" aria-label="다음" ${vocatState.idx >= vocatState.list.length - 1 ? 'disabled' : ''}>→</button>
      </div>
    </div>`);
    const card = $('#fcCard'); if (card) card.onclick = () => { if (Date.now() - vocatSwipedAt < 350) return; vocatFlip(); };
    const bp = $('#vcPrev'); if (bp) bp.onclick = (e) => { e.currentTarget.blur(); vocatGo(-1); };
    const bn = $('#vcNext'); if (bn) bn.onclick = (e) => { e.currentTarget.blur(); vocatGo(1); };
    $$('#studyBar [data-vmark]').forEach(b => b.onclick = (e) => { e.currentTarget.blur(); vocatMarkCurrent(b.dataset.vmark); });
    bindAutoBar();
    // 키보드 1/2/3 직후 다음 카드의 해당 버튼을 잠깐 눌린 느낌으로 표시
    if (lastKeyHit.key && Date.now() < lastKeyHit.until) {
      const hitSel = { '1': '#vcUnknown', '2': '#vcFuzzy', '3': '#vcKnown' }[lastKeyHit.key];
      const hb = hitSel && $(hitSel);
      if (hb) { hb.classList.add('keyhit'); setTimeout(() => { try { hb.classList.remove('keyhit'); } catch (e) {} }, 170); }
    }
    bindVocatSwipe(card);
    $$('#studyCard [data-speak]').forEach(b => b.onclick = (e) => { e.stopPropagation(); speak(b.dataset.speak, { kind: b.dataset.speakKind || 'auto' }); });
    const cb = $('#cardBm'); if (cb) cb.onclick = (e) => { e.stopPropagation(); setBm(it.i, !isBm(it.i)); renderStudy(); };
    const ci = $('#cardInfo'); if (ci) ci.onclick = (e) => { e.stopPropagation(); openItemSheet(it); };
    fitTerms(box); scheduleTermFit();
    slideAutoPaint();
    maybeAutoSpeakShownCard(it);
  }

  /* ---------- Vocat 리스트 보기 (2026-12-25) — 80개씩 지연 렌더·뜻 가리기·아코디언·제자리 표시 ---------- */
  function vocatDetailHTML(it) {
    const ipa = ipaOf(it);
    return `
      <div class="vc-dmean">${esc(it.m)}</div>
      ${ipa || it.o ? `<div class="mt8">${ipa ? `<span class="ipa">${esc(ipa)}</span>` : ''}${it.o ? ` <span class="badge">${esc(it.o)}</span>` : ''}</div>` : ''}
      ${tipSectionHTML(it)}
      ${it.e ? `<div class="vc-ex"><div class="row between"><b class="small">예문</b><button class="btn sm vc-mini" data-speak="${esc(it.e)}" data-speak-kind="ex">듣기</button></div><div class="mt8">${esc(it.e)}</div>${it.k ? `<div class="small muted mt8">${esc(it.k)}</div>` : ''}</div>` : ''}
      ${nuanceSectionHTML(it)}
      ${exprSectionHTML(it)}
      ${keyExprSectionHTML(it)}
      <div class="row wrap mt8" style="gap:10px"><a href="${esc(ppUrl(it.t))}" target="_blank" rel="noopener" class="small" style="font-weight:700" onclick="event.stopPropagation()">PlayPhrase에서 실제 쓰임 보기 ↗</a></div>`;
  }
  function vocatListRowHTML(it) {
    const mk = vocatMark(it.i);
    const open = vocatListState.expanded.has(it.i);
    const cls = 'vc-row' + (mk ? ' mark-' + mk : '') + (open ? ' open' : '');
    const btn = (k, label) => `<button class="vc-mb vc-m-${k}${mk === k ? ' on' : ''}" data-vlmark="${k}" data-id="${esc(it.i)}" aria-pressed="${mk === k ? 'true' : 'false'}">${label}</button>`;
    return `<div class="${cls}" data-id="${esc(it.i)}" data-mark="${mk}">
      <div class="vc-rmain" data-vtoggle="${esc(it.i)}" role="button" tabindex="0" aria-expanded="${open ? 'true' : 'false'}">
        <div class="vc-rtop">
          <div class="vc-rterm">${esc(it.t)}</div>
          <span class="badge blue vc-rsrc">${SRC_LABEL[it.s] || it.s}</span>
          <button class="vc-spk" data-speak="${esc(it.t)}" aria-label="발음 듣기">${IC.spk}</button>
        </div>
        <div class="vc-rsub">
          <div class="vc-mean grow">${esc(it.m)}</div>
          <div class="vc-racts">${btn('unknown', '모름')}${btn('fuzzy', '헷갈림')}${btn('known', '앎')}</div>
        </div>
      </div>
      <div class="vc-detail"><div class="vc-dinner">${vocatDetailHTML(it)}</div></div>
    </div>`;
  }
  function vocatSummaryText() {
    const c = vocatCounts();
    const n = vocatState.list.length;
    const inList = vocatView() === 'list';
    const pos = inList ? `${nf(Math.min(vocatListState.count, n))} / ${nf(n)}` : (n ? `${nf(vocatState.idx + 1)} / ${nf(n)}` : '0 / 0');
    return `${pos} · 앎 ${nf(c.known)} · 모름 ${nf(c.unknown)} · 헷갈림 ${nf(c.fuzzy)} · 안 봄 ${nf(c.unseen)}`;
  }
  function vocatUpdateSummary() {
    const sp = $('#studyPos'); if (sp) sp.textContent = vocatSummaryText();
    const c = vocatCounts();
    const hs = $('#hSub'); if (hs) hs.textContent = `훑어보기 · 앎 ${nf(c.known)} · 모름 ${nf(c.unknown)} · 헷갈림 ${nf(c.fuzzy)}`;
  }
  function vocatUpdateChipCounts() {
    const c = vocatCounts();
    const map = { all: c.total, unseen: c.unseen, unknown: c.unknown, fuzzy: c.fuzzy, known: c.known, review: c.review };
    $$('#vocatChips [data-vstatus]').forEach(b => {
      const span = b.querySelector('.vc-cnt');
      if (span && Object.prototype.hasOwnProperty.call(map, b.dataset.vstatus)) span.textContent = nf(map[b.dataset.vstatus]);
    });
    const bmSpan = $('#vocatChips [data-vtype="bm"] .vc-cnt'); if (bmSpan) bmSpan.textContent = nf(c.bm);
    vocatUpdateSummary();
  }
  function vocatListFooter() {
    const listEl = $('#vcList'); if (!listEl) return;
    const old = $('#vcListFooter'); if (old) old.remove();
    const oldEmpty = $('#vcListEmpty'); if (oldEmpty) oldEmpty.remove();
    if (vocatObserver) { try { vocatObserver.disconnect(); } catch (e) {} vocatObserver = null; }
    const list = vocatState.list;
    if (!list.length) {
      listEl.insertAdjacentHTML('beforeend', `<div class="empty" id="vcListEmpty">이 필터에 표시된 항목이 없어요.<br><span class="small">다른 필터를 골라 보세요.</span></div>`);
      return;
    }
    const remain = list.length - vocatListState.count;
    const foot = document.createElement('div'); foot.id = 'vcListFooter'; foot.className = 'vc-lfoot';
    foot.innerHTML = remain > 0
      ? `<button class="btn vc-more" id="vcMore">더 보기 · ${nf(remain)}개 남음</button><div class="vc-sentinel" id="vcSentinel" aria-hidden="true"></div>`
      : `<div class="tiny dim vc-lend">끝 · ${nf(list.length)}개</div>`;
    listEl.appendChild(foot);
    const more = $('#vcMore'); if (more) more.onclick = () => vocatListAppendChunk();
    const sent = $('#vcSentinel');
    if (sent && 'IntersectionObserver' in window) {
      vocatObserver = new IntersectionObserver((ents) => {
        if (!ents.some(e => e.isIntersecting)) return;
        if (vocatObserver) { try { vocatObserver.disconnect(); } catch (e) {} vocatObserver = null; }
        if (vocatListState.count < vocatState.list.length) vocatListAppendChunk();
      }, { root: listEl, rootMargin: '240px 0px' });
      vocatObserver.observe(sent);
    }
  }
  function vocatListAppendChunk() {
    const listEl = $('#vcList'); if (!listEl) return;
    const list = vocatState.list;
    const start = vocatListState.count;
    const end = Math.min(list.length, start + VOCAT_CHUNK);
    const old = $('#vcListFooter'); if (old) old.remove();
    if (end > start) {
      let html = '';
      for (let i = start; i < end; i++) html += vocatListRowHTML(list[i]);
      listEl.insertAdjacentHTML('beforeend', html);
      vocatListState.count = end;
    }
    vocatListFooter();
    vocatUpdateSummary();
  }
  function vocatListToggleRow(tg) {
    const row = tg.closest ? tg.closest('.vc-row') : null; if (!row) return;
    const id = row.dataset.id;
    const open = !row.classList.contains('open');
    row.classList.toggle('open', open);
    tg.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) vocatListState.expanded.add(id); else vocatListState.expanded.delete(id);
  }
  function vocatListMark(id, kind) {
    const idx = vocatState.list.findIndex(x => x.i === id); if (idx < 0) return;
    const it = vocatState.list[idx];
    const cur = vocatMark(id);
    const next = (cur === kind) ? '' : kind;
    vocatSetMark(id, next);
    const row = $('#vcList .vc-row[data-id="' + id + '"]');
    if (row) {
      row.classList.remove('mark-unknown', 'mark-fuzzy', 'mark-known');
      if (next) row.classList.add('mark-' + next);
      row.dataset.mark = next;
      $$('[data-vlmark]', row).forEach(b => { const on = b.dataset.vlmark === next; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
    }
    if (!vocatMatchesStatus(it, vocatState.status)) {
      // 현재 상태 필터에서 빠지는 행은 그 자리에서 목록에서도 뺀다
      if (row) row.remove();
      vocatState.list.splice(idx, 1);
      vocatListState.count = Math.max(0, vocatListState.count - 1);
      vocatListState.expanded.delete(id);
      vocatListFooter();
      if (!vocatState.list.length) { renderStudy(); return; }
    }
    vocatUpdateChipCounts();
  }
  function renderVocatList() {
    const box = $('#studyCard');
    if (!box) return;
    if (slideAuto.on) slideAutoStop(); // 리스트 보기에서는 자동 재생하지 않는다 (2027-01-02)
    cancelPendingAutoSpeak(); lastAutoKey = ''; // 리스트 보기에서는 자동 발음하지 않음
    const hide = vocatHideMeaning();
    box.innerHTML = `<div class="vc-lhead">
        <div class="vc-lhint" id="vcListHint">${hide ? '뜻을 가렸어요 · 행을 탭하면 그 행만 펼쳐요' : '탭하면 예문·뉘앙스가 펼쳐져요'}</div>
        <button class="chip soft vc-hidebtn${hide ? ' on' : ''}" id="vcHideToggle" aria-pressed="${hide ? 'true' : 'false'}">${hide ? '뜻 보기' : '뜻 가리기'}</button>
      </div>
      <div class="vc-list${hide ? ' hide-mean' : ''}" id="vcList"></div>`;
    const listEl = $('#vcList');
    vocatListState.count = 0;
    vocatListAppendChunk();
    listEl.onclick = (e) => {
      const t = e.target;
      const spk = t.closest && t.closest('[data-speak]'); if (spk) { e.stopPropagation(); speak(spk.dataset.speak, { kind: spk.dataset.speakKind || 'auto' }); return; }
      const mb = t.closest && t.closest('[data-vlmark]'); if (mb) { e.stopPropagation(); vocatListMark(mb.dataset.id, mb.dataset.vlmark); return; }
      const tg = t.closest && t.closest('[data-vtoggle]'); if (tg) { vocatListToggleRow(tg); return; }
    };
    listEl.onkeydown = (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const tg = e.target.closest && e.target.closest('[data-vtoggle]'); if (!tg) return;
      e.preventDefault(); vocatListToggleRow(tg);
    };
    const ht = $('#vcHideToggle');
    if (ht) ht.onclick = () => {
      const nh = !vocatHideMeaning();
      LS.set(VOCAT_HIDE_KEY, nh);
      const le = $('#vcList'); if (le) le.classList.toggle('hide-mean', nh);
      ht.classList.toggle('on', nh);
      ht.setAttribute('aria-pressed', nh ? 'true' : 'false');
      ht.textContent = nh ? '뜻 보기' : '뜻 가리기';
      const hint = $('#vcListHint'); if (hint) hint.textContent = nh ? '뜻을 가렸어요 · 행을 탭하면 그 행만 펼쳐요' : '탭하면 예문·뉘앙스가 펼쳐져요';
    };
  }

  /* ---------- 복습 모드 '배운 단어' 목록 시트 (2026-12-26) ----------
     - en.srs.<id> 는 읽기만 한다(목록 열람·검색·필터·정렬·카드 열기로 last/reps/due/ease 를 바꾸지 않음).
     - 대상: reps > 0 || lapses > 0 || last > 0 인 항목. ITEMS(EN_DATA)에 없는 삭제된 id 는 자연히 제외.
     - 상태 칩: 전체 · 오늘(last 가 오늘 로컬 날짜) · 다시(lapses > 0 && reps === 0) · 복습 대기(due > 0 && due <= now) · 장기 기억(ivl >= 7)
     - 정렬: 최근순(last 내림차순, 기본) / 다음 복습순(due 오름차순) · 검색: 영어 표제어(t) · 한국어 뜻(m)
     - 80개 단위 지연 렌더(더 보기 + IntersectionObserver). */
  const LEARNED_CHUNK = 80;
  const LEARNED_STATUS = [['all', '전체'], ['today', '오늘'], ['again', '다시'], ['due', '복습 대기'], ['long', '장기 기억']];
  const learnedState = { status: 'all', sort: 'recent', q: '', records: [], qfiltered: [], list: [], count: 0, expanded: new Set(), observer: null };

  function localDateKey(ms) {
    const d = new Date(ms);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  function learnedSnapshot() {
    const out = [];
    for (let k = 0; k < ITEMS.length; k++) {
      const it = ITEMS[k];
      const s = LS.get(srsKey(it.i), null);
      if (!s || typeof s !== 'object') continue;
      const reps = +s.reps || 0, lapses = +s.lapses || 0, last = +s.last || 0;
      if (!(reps > 0 || lapses > 0 || last > 0)) continue;
      out.push({ it, s: { ease: +s.ease || 2.5, ivl: +s.ivl || 0, reps, lapses, due: +s.due || 0, last } });
    }
    return out;
  }
  function learnedCount() {
    let n = 0;
    for (let k = 0; k < ITEMS.length; k++) {
      const s = LS.get(srsKey(ITEMS[k].i), null);
      if (s && typeof s === 'object' && ((+s.reps || 0) > 0 || (+s.lapses || 0) > 0 || (+s.last || 0) > 0)) n++;
    }
    return n;
  }
  function learnedStateKind(s) {
    if (s.lapses > 0 && s.reps === 0) return 'again';
    if (s.due > 0 && s.due <= Date.now()) return 'due';
    if (s.ivl >= 7) return 'long';
    return '';
  }
  function learnedMatch(rec, status) {
    const s = rec.s;
    if (status === 'today') return s.last > 0 && localDateKey(s.last) === todayKey();
    if (status === 'again') return s.lapses > 0 && s.reps === 0;
    if (status === 'due') return s.due > 0 && s.due <= Date.now();
    if (status === 'long') return s.ivl >= 7;
    return true;
  }
  function learnedMetaText(s) {
    return `복습 ${nf(s.reps)}회 · 간격 ${nf(s.ivl)}일 · 다음 복습 ${dueLabel(s.due)}${s.lapses > 0 ? ` · 다시 ${nf(s.lapses)}회` : ''}`;
  }
  function learnedDetailHTML(it, s) {
    const ipa = ipaOf(it);
    return `
      ${ipa || it.o ? `<div class="lr-drow">${ipa ? `<span class="ipa">${esc(ipa)}</span>` : ''}${it.o ? ` <span class="badge">${esc(it.o)}</span>` : ''}</div>` : ''}
      ${tipSectionHTML(it)}
      ${it.e ? `<div class="lr-ex"><div class="row between"><b class="small">예문</b><button class="btn sm vc-mini" data-speak="${esc(it.e)}" data-speak-kind="ex">듣기</button></div><div class="mt8">${esc(it.e)}</div>${it.k ? `<div class="small muted mt8">${esc(it.k)}</div>` : ''}</div>` : ''}
      ${nuanceSectionHTML(it)}
      ${exprSectionHTML(it)}
      ${keyExprSectionHTML(it)}
      <div class="small mt8"><b class="dim">복습 기록</b><br>${esc(learnedMetaText(s))}</div>
      <div class="row wrap mt8" style="gap:10px">
        <button class="btn sm primary lr-open" data-lropen="${esc(it.i)}">복습 카드 열기</button>
        <a href="${esc(ppUrl(it.t))}" target="_blank" rel="noopener" class="small" style="font-weight:700" onclick="event.stopPropagation()">PlayPhrase에서 실제 쓰임 보기 ↗</a>
      </div>`;
  }
  function learnedRowHTML(rec) {
    const it = rec.it, s = rec.s;
    const open = learnedState.expanded.has(it.i);
    const kind = learnedStateKind(s);
    const dueNow = s.due > 0 && s.due <= Date.now();
    const pills = (kind === 'again' ? '<span class="lr-pill lr-p-again">다시</span>' : '')
      + (dueNow ? '<span class="lr-pill lr-p-due">복습 대기</span>' : '')
      + (s.ivl >= 7 ? '<span class="lr-pill lr-p-long">장기 기억</span>' : '');
    return `<div class="lr-row${kind ? ' lr-' + kind : ''}${open ? ' open' : ''}" data-id="${esc(it.i)}">
      <div class="lr-main" data-lrtoggle="${esc(it.i)}" role="button" tabindex="0" aria-expanded="${open ? 'true' : 'false'}">
        <div class="lr-top">
          <div class="lr-term">${esc(it.t)}</div>
          <span class="badge blue lr-src">${SRC_LABEL[it.s] || it.s}</span>
          <button class="lr-spk" data-speak="${esc(it.t)}" aria-label="발음 듣기">${IC.spk}</button>
        </div>
        <div class="lr-mean">${esc(it.m)}</div>
        <div class="lr-meta">${pills}<span class="lr-status">${esc(learnedMetaText(s))}</span></div>
      </div>
      <div class="lr-detail"><div class="lr-dinner">${learnedDetailHTML(it, s)}</div></div>
    </div>`;
  }
  function learnedCounts() {
    const src = learnedState.qfiltered || learnedState.records;
    const c = { all: src.length, today: 0, again: 0, due: 0, long: 0 };
    const now = Date.now(), tk = todayKey();
    src.forEach(r => {
      const s = r.s;
      if (s.last > 0 && localDateKey(s.last) === tk) c.today++;
      if (s.lapses > 0 && s.reps === 0) c.again++;
      if (s.due > 0 && s.due <= now) c.due++;
      if (s.ivl >= 7) c.long++;
    });
    return c;
  }
  function learnedChipsHTML() {
    const c = learnedCounts();
    return LEARNED_STATUS.map(([k, l]) => `<button class="chip soft vc-fchip lr-fchip${learnedState.status === k ? ' on' : ''}" data-lrstatus="${k}" aria-pressed="${learnedState.status === k ? 'true' : 'false'}">${l} <span class="vc-cnt">${nf(c[k])}</span></button>`).join('');
  }
  function learnedSummaryText() {
    const n = learnedState.list.length;
    const q = learnedState.q.trim();
    if (!learnedState.records.length) return '0개';
    return q ? `검색 일치 ${nf(learnedState.qfiltered.length)}개 · 표시 ${nf(n)}개` : `표시 ${nf(n)}개`;
  }
  function learnedBuild() {
    const q = learnedState.q.trim().toLowerCase();
    const qf = q ? learnedState.records.filter(r => String(r.it.t || '').toLowerCase().includes(q) || String(r.it.m || '').toLowerCase().includes(q)) : learnedState.records.slice();
    learnedState.qfiltered = qf;
    const st = learnedState.status;
    const list = qf.filter(r => learnedMatch(r, st));
    const dueKey = (r) => (r.s.due > 0 ? r.s.due : Infinity); // 마감 없는 기록(last만 있음)은 '다음 복습순' 맨 뒤로
    if (learnedState.sort === 'due') list.sort((a, b) => (dueKey(a) - dueKey(b)) || (b.s.last - a.s.last));
    else list.sort((a, b) => (b.s.last - a.s.last) || (a.s.due - b.s.due));
    learnedState.list = list;
    learnedState.count = 0;
  }
  function learnedListFooter() {
    const listEl = $('#lrList'); if (!listEl) return;
    const old = $('#lrFoot'); if (old) old.remove();
    if (learnedState.observer) { try { learnedState.observer.disconnect(); } catch (e) {} learnedState.observer = null; }
    const list = learnedState.list;
    const foot = document.createElement('div'); foot.id = 'lrFoot'; foot.className = 'vc-lfoot lr-lfoot';
    if (!learnedState.records.length) {
      foot.innerHTML = `<div class="empty lr-empty" id="lrEmpty">아직 복습한 단어가 없어요. 카드를 넘기면 여기 쌓여요.</div>`;
      listEl.appendChild(foot);
      return;
    }
    if (!list.length) {
      foot.innerHTML = `<div class="empty lr-empty" id="lrEmpty">이 조건에 맞는 단어가 없어요.<br><span class="small">다른 필터를 고르거나 검색어를 지워 보세요.</span></div>`;
      listEl.appendChild(foot);
      return;
    }
    const remain = list.length - learnedState.count;
    if (remain > 0) {
      foot.innerHTML = `<button class="btn vc-more" id="lrMore">더 보기 · ${nf(remain)}개 남음</button><div class="vc-sentinel" id="lrSentinel" aria-hidden="true"></div>`;
      listEl.appendChild(foot);
      const more = $('#lrMore'); if (more) more.onclick = () => learnedListAppendChunk();
      const sent = $('#lrSentinel');
      const sheetEl = listEl.closest ? listEl.closest('.sheet') : null;
      if (sent && sheetEl && 'IntersectionObserver' in window) {
        learnedState.observer = new IntersectionObserver((ents) => {
          if (!ents.some(e => e.isIntersecting)) return;
          if (learnedState.observer) { try { learnedState.observer.disconnect(); } catch (e) {} learnedState.observer = null; }
          if (learnedState.count < learnedState.list.length) learnedListAppendChunk();
        }, { root: sheetEl, rootMargin: '240px 0px' });
        learnedState.observer.observe(sent);
      }
    } else {
      foot.innerHTML = `<div class="tiny dim vc-lend">끝 · ${nf(list.length)}개</div>`;
      listEl.appendChild(foot);
    }
  }
  function learnedListAppendChunk() {
    const listEl = $('#lrList'); if (!listEl) return;
    const list = learnedState.list;
    const start = learnedState.count;
    const end = Math.min(list.length, start + LEARNED_CHUNK);
    const old = $('#lrFoot'); if (old) old.remove();
    if (end > start) {
      let html = '';
      for (let i = start; i < end; i++) html += learnedRowHTML(list[i]);
      listEl.insertAdjacentHTML('beforeend', html);
      learnedState.count = end;
    }
    learnedListFooter();
    const sum = $('#lrSummary'); if (sum) sum.textContent = learnedSummaryText();
    const tot = $('#lrTotal'); if (tot) tot.textContent = nf(learnedState.records.length);
  }
  function learnedRefresh() {
    learnedBuild();
    const listEl = $('#lrList'); if (listEl) listEl.innerHTML = '';
    const chips = $('#lrChips'); if (chips) chips.innerHTML = learnedChipsHTML();
    $$('#sheetWrap [data-lrsort]').forEach(b => { const on = b.dataset.lrsort === learnedState.sort; b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); });
    learnedListAppendChunk();
    const qc = $('#lrQClear'); if (qc) qc.hidden = !learnedState.q;
  }
  function learnedToggleRow(tg) {
    const row = tg.closest ? tg.closest('.lr-row') : null; if (!row) return;
    const id = row.dataset.id;
    const open = !row.classList.contains('open');
    row.classList.toggle('open', open);
    tg.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) learnedState.expanded.add(id); else learnedState.expanded.delete(id);
    if (open) { try { setTimeout(() => { if (row.isConnected && row.scrollIntoView) row.scrollIntoView({ block: 'nearest' }); }, 230); } catch (e) {} } // 펼침 전환(.2s) 뒤에 보이게
  }
  function openLearnedCard(id) {
    const it = ITEMS.find(x => x.i === id);
    if (!it) { toast('이 항목은 지금 학습 목록에 없어요'); return; }
    closeSheet();
    if (studyState.mode === 'vocat' || studyState.mode === 'slide') studyState.mode = 'word';
    const q = studyState.queue;
    const at = Math.max(0, Math.min(studyState.idx, q.length));
    const cur = q[at];
    if (!cur || cur.i !== it.i) {
      const rest = q.filter(x => x.i !== it.i);
      const pos = Math.min(at, rest.length);
      rest.splice(pos, 0, it);
      studyState.queue = rest;
      studyState.idx = pos;
    }
    studyState.flipped = false; studyState.answered = null; quizOptions = null;
    lastAutoKey = '';
    renderStudy();
    toast(`‘${it.t}’ 카드를 열었어요`);
  }
  function openLearnedSheet() {
    learnedState.status = 'all'; learnedState.sort = 'recent'; learnedState.q = '';
    learnedState.expanded = new Set(); learnedState.count = 0; learnedState.observer = null;
    learnedState.records = learnedSnapshot();
    learnedState.qfiltered = learnedState.records.slice();
    const hasAny = learnedState.records.length > 0;
    const inner = `<button class="iconbtn close" id="sheetClose" aria-label="닫기">${IC.x}</button>
      <div class="row between lr-head"><h2 style="margin:0">배운 단어 <span class="lr-total" id="lrTotal">${nf(learnedState.records.length)}</span></h2></div>
      ${hasAny ? `<div class="search lr-search"><span class="dim">${IC.search}</span><input id="lrQ" placeholder="영어 단어·한국어 뜻 검색" autocomplete="off" autocapitalize="off"><button class="btn sm" id="lrQClear" hidden>지우기</button></div>
      <div class="chips lr-chips" id="lrChips"></div>
      <div class="row between lr-tools">
        <div class="st-seg lr-sort" role="tablist" aria-label="정렬">
          <button class="st-seg-b" data-lrsort="recent" role="tab">최근순</button>
          <button class="st-seg-b" data-lrsort="due" role="tab">다음 복습순</button>
        </div>
        <span class="tiny dim lr-sum" id="lrSummary"></span>
      </div>` : ''}
      <div class="lr-list${hasAny ? '' : ' lr-list-empty'}" id="lrList"></div>`;
    openSheet(inner);
    $('#sheetClose').onclick = closeSheet;
    const chipsEl = $('#lrChips');
    if (chipsEl) chipsEl.onclick = (e) => {
      const b = e.target.closest && e.target.closest('[data-lrstatus]'); if (!b) return;
      if (learnedState.status === b.dataset.lrstatus) return;
      learnedState.status = b.dataset.lrstatus; learnedRefresh();
    };
    $$('#sheetWrap [data-lrsort]').forEach(b => b.onclick = () => {
      if (learnedState.sort === b.dataset.lrsort) return;
      learnedState.sort = b.dataset.lrsort; learnedRefresh();
    });
    const q = $('#lrQ');
    if (q) {
      q.oninput = () => { learnedState.q = q.value; learnedRefresh(); };
      const qc = $('#lrQClear'); if (qc) qc.onclick = () => { learnedState.q = ''; q.value = ''; learnedRefresh(); q.focus(); };
    }
    const listEl = $('#lrList');
    listEl.onclick = (e) => {
      const t = e.target;
      const spk = t.closest && t.closest('[data-speak]'); if (spk) { e.stopPropagation(); speak(spk.dataset.speak, { kind: spk.dataset.speakKind || 'auto' }); return; }
      const op = t.closest && t.closest('[data-lropen]'); if (op) { e.stopPropagation(); openLearnedCard(op.dataset.lropen); return; }
      const tg = t.closest && t.closest('[data-lrtoggle]'); if (tg) { learnedToggleRow(tg); return; }
    };
    listEl.onkeydown = (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const tg = e.target.closest && e.target.closest('[data-lrtoggle]'); if (!tg) return;
      e.preventDefault(); learnedToggleRow(tg);
    };
    learnedRefresh();
  }

  function openStudyOptions() {
    const isSlide = studyState.mode === 'slide';
    const isVocat = studyState.mode === 'vocat';
    const wf = prefs.wordFront || {};
    const reviewModes = [['word', '카드'], ['cloze', '빈칸'], ['recall', '뜻→영어'], ['slide', '전체 슬라이드']];
    const srcGroups = [['all', '전체'], ['note', '내 노트'], ['blinkist', 'Blinkist'], ['pickle', '피클 추천'], ['kuseul', '구슬쌤']];
    const curQuick = prefs.quick || 'all';
    const curGroup = prefs.srcGroup || 'all';
    const slideN = Math.max(1, slideState.list.length || deckPool().length);
    const wfApplicable = (studyState.mode === 'word' || isSlide || isVocat);
    const wfChips = wfApplicable ? `<div class="opt-lbl">앞면에 표시</div><div class="chips modes">${[['listen', '발음 듣기'], ['ipa', '발음기호'], ['meaning', '뜻'], ['example', '예문'], ['nuance', '뉘앙스'], ['related', '관련 표현']].map(([k, l]) => `<button class="chip soft ${wf[k] ? 'on' : ''}" data-wf="${k}" aria-pressed="${wf[k] ? 'true' : 'false'}">${l}</button>`).join('')}</div>` : '';
    const orderCtrl = isVocat ? `<div class="opt-sec"><div class="opt-lbl">순서</div>
        <div class="row wrap" style="gap:6px">
          <button class="chip soft ${vocatState.shuffled ? 'on' : ''}" id="vcShuffle" aria-pressed="${vocatState.shuffled ? 'true' : 'false'}">랜덤 순서</button>
          <button class="chip soft" id="vcHomeOpt">처음부터</button>
        </div>
      </div>` : isSlide ? `<div class="opt-sec"><div class="opt-lbl">순서</div>
        <div class="row wrap" style="gap:6px">
          <button class="chip soft ${slideState.shuffled ? 'on' : ''}" id="slShuffle" aria-pressed="${slideState.shuffled ? 'true' : 'false'}">랜덤 순서</button>
          <button class="chip soft" id="slHome">처음부터</button>
        </div>
        <div class="sl-jump mt8">
          <input type="range" class="sl-range" id="slRange" min="1" max="${slideN}" step="1" value="${slideState.idx + 1}" aria-label="현재 위치 빠른 이동">
          <input type="number" class="input sl-num" id="slNum" min="1" max="${slideN}" value="${slideState.idx + 1}" inputmode="numeric" aria-label="이동할 번호">
          <button class="btn sm" id="slGo">이동</button>
        </div>
        <div class="tiny dim mt8">SRS 기록 없이 덱 전체(${nf(deckPool().length)}개)를 자유롭게 넘겨 보는 모드</div>
      </div>` : '';
    const vocatCtrl = isVocat ? `<div class="opt-sec"><div class="opt-lbl">훑어보기 표시</div>
        <div class="row wrap" style="gap:6px">
          <button class="chip soft" id="vcClearMarksOpt">모름·헷갈림·앎 표시 모두 지우기</button>
        </div>
        <div class="tiny dim mt8">훑어보기(모름·헷갈림·앎) 표시는 SRS 복습 기록(en.srs.*)과 따로 저장돼요. 현재 필터 ${nf(vocatState.list.length)}개 · 위치 ${vocatState.idx + 1}</div>
      </div>` : '';
    const modeSec = isVocat ? '' : `<div class="opt-sec"><div class="opt-lbl">학습 방식</div><div class="chips modes">${reviewModes.map(([k, l]) => `<button class="chip soft ${studyState.mode === k ? 'on' : ''}" data-mode="${k}">${l}</button>`).join('')}</div></div>`;
    const inner = `<button class="iconbtn close" id="sheetClose" aria-label="닫기">${IC.x}</button>
      <div class="row between"><h2 style="margin:0">필터·옵션</h2><span class="small dim">현재 ${nf(isVocat ? vocatState.list.length : deckPool().length)}개</span></div>
      <div class="tiny dim mt8">상단 유형 <b>${(QUICK.find(q => q[0] === curQuick) || ['', '전체'])[1]}</b> × 출처 <b>${SRC_GROUP_LABEL[curGroup] || '전체'}</b>${isVocat ? ' · 훑어보기' : ''}</div>
      ${modeSec}
      <div class="opt-sec"><div class="opt-lbl">출처</div><div class="chips modes">${srcGroups.map(([k, l]) => `<button class="chip ${curGroup === k ? 'on' : ''}" data-src="${k}">${l}</button>`).join('')}</div></div>
      ${orderCtrl}
      ${vocatCtrl}
      <details class="opt-sec" id="optDetails"${optDetailsOpen ? ' open' : ''}><summary>세부 표시</summary>
        <div class="mt8">${wfChips || '<div class="tiny dim">이 학습 방식에 해당하는 앞면 표시 옵션이 없어요.</div>'}</div>
        <div class="row between mt12"><span class="opt-lbl" style="margin:0">자동 발음 (새 카드)</span><button class="chip soft ${prefs.autoSpeak ? 'on' : ''}" id="optAuto" aria-pressed="${prefs.autoSpeak ? 'true' : 'false'}">${prefs.autoSpeak ? '켜짐' : '꺼짐'}</button></div>
        <div class="tiny dim mt8">새 카드가 나올 때마다 단어·표현 발음을 자동으로 재생해요. (뜻→영어·빈칸은 정답 공개 시)</div>
        <div class="mt12"><div class="opt-lbl">발음 속도</div><div class="chips modes">${[['slow', '느리게'], ['normal', '보통'], ['fast', '빠르게']].map(([k, l]) => `<button class="chip soft ${(prefs.speechRate || 'normal') === k ? 'on' : ''}" data-rate="${k}" aria-pressed="${(prefs.speechRate || 'normal') === k ? 'true' : 'false'}">${l}</button>`).join('')}</div><div class="tiny dim mt8">원어민 Neural 음성 1.0 기준 · TTS 폴백 0.9/0.95 (느리게 0.85 · 빠르게 ×1.16)</div></div>
      </details>
      <button class="btn primary mt12" id="optDone" style="width:100%">완료</button>`;
    openSheet(inner);
    const close = () => closeSheet();
    $('#sheetClose').onclick = close; $('#optDone').onclick = close;
    const dt = $('#optDetails'); if (dt) dt.addEventListener('toggle', () => { optDetailsOpen = dt.open; });
    $$('#sheetWrap [data-mode]').forEach(b => b.onclick = () => {
      const prev = studyState.mode; const next = normMode(b.dataset.mode);
      if (next === prev) return;
      if (prev === 'vocat') studyState.srsMode = next;
      studyState.mode = next; studyState.flipped = false; studyState.answered = null; quizOptions = null;
      if (next === 'slide') buildSlideList();
      else if (prev === 'slide' || prev === 'vocat') { studyState.queue = []; buildQueue(); }
      renderStudy(); openStudyOptions();
    });
    $$('#sheetWrap [data-wf]').forEach(b => b.onclick = () => { prefs.wordFront[b.dataset.wf] = !prefs.wordFront[b.dataset.wf]; savePrefs(); renderStudy(); openStudyOptions(); });
    $$('#sheetWrap [data-src]').forEach(b => b.onclick = () => {
      prefs.srcGroup = b.dataset.src; savePrefs();
      studyState.queue = []; buildQueue();
      if (studyState.mode === 'slide') buildSlideList();
      if (studyState.mode === 'vocat') { vocatState.built = true; buildVocatList(false); vocatSavePos(); }
      renderStudy(); openStudyOptions();
    });
    const vcs = $('#vcShuffle'); if (vcs) vcs.onclick = () => { vocatState.shuffled = !vocatState.shuffled; vocatState.seed = vocatState.shuffled ? ((Date.now() % 1e7) || 1) : 0; buildVocatList(false); vocatSavePos(); renderStudy(); openStudyOptions(); };
    const vch = $('#vcHomeOpt'); if (vch) vch.onclick = () => { vocatState.idx = 0; vocatState.flipped = false; vocatListState.count = 0; vocatListState.expanded.clear(); vocatSavePos(); renderStudy(); openStudyOptions(); };
    const vcm = $('#vcClearMarksOpt'); if (vcm) vcm.onclick = () => { LS.del(VOCAT_KEY); buildVocatList(false); vocatSavePos(); renderStudy(); openStudyOptions(); toast('모름·헷갈림·앎 표시를 모두 지웠어요'); };
    const sh = $('#slShuffle'); if (sh) sh.onclick = () => { slideState.shuffled = !slideState.shuffled; slideState.seed = slideState.shuffled ? ((Date.now() % 1e7) || 1) : 0; buildSlideList(); renderStudy(); openStudyOptions(); };
    const hm = $('#slHome'); if (hm) hm.onclick = () => { slideJump(1); openStudyOptions(); };
    const rg = $('#slRange'); if (rg) { rg.oninput = () => { const nEl = $('#slNum'); if (nEl) nEl.value = rg.value; }; rg.onchange = () => { slideJump(rg.value); openStudyOptions(); }; }
    const sn = $('#slNum'); if (sn) sn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { slideJump(sn.value); openStudyOptions(); } });
    const sb = $('#slGo'); if (sb) sb.onclick = () => { slideJump($('#slNum').value); openStudyOptions(); };
    const au = $('#optAuto'); if (au) au.onclick = () => {
      prefs.autoSpeak = !prefs.autoSpeak; prefs.autoSpeakSet = true; savePrefs();
      cancelPendingAutoSpeak();
      if (!prefs.autoSpeak) { stopAllSpeech(); lastAutoKey = ''; } else { lastAutoKey = ''; } // 켜면 현재 카드를 바로 예시로 재생
      renderStudy(); openStudyOptions();
    };
    $$('#sheetWrap [data-rate]').forEach(b => b.onclick = () => { prefs.speechRate = b.dataset.rate; savePrefs(); openStudyOptions(); });
  }

  function renderStudy() {
    document.body.classList.add('is-study');
    $('#hTitle').textContent = '학습';
    const cnt = srsCounts();
    const isVocat = studyState.mode === 'vocat';
    const isSlide = studyState.mode === 'slide';
    const vocView = isVocat ? vocatView() : 'card';
    const vocInList = isVocat && vocView === 'list';
    const vcnt = vocatCounts();
    $('#hSub').textContent = isVocat ? `훑어보기 · 앎 ${vcnt.known} · 모름 ${vcnt.unknown} · 헷갈림 ${vcnt.fuzzy}` : `복습 대기 ${cnt.due} · 새 카드 ${cnt.neu} · 배운 카드 ${cnt.learned}`;
    if (isVocat) {
      if (!vocatState.built) { buildVocatList(false); vocatState.built = true; }
    } else if (isSlide) {
      if (!slideState.list.length) buildSlideList();
    } else if (!studyState.queue.length || studyState.idx >= studyState.queue.length) {
      if (!studyState.queue.length) buildQueue();
    }
    const v = $('#view');
    const slideN = slideState.list.length;
    const vocN = vocatState.list.length;
    const it = isVocat ? vocatState.list[vocatState.idx] : isSlide ? slideState.list[slideState.idx] : studyState.queue[studyState.idx];
    const posText = isVocat ? (vocN ? `${nf(vocatState.idx + 1)} / ${nf(vocN)}` : '0 / 0') : isSlide ? (slideN ? `${nf(slideState.idx + 1)} / ${nf(slideN)}` : '0 / 0') : (studyState.queue.length ? `${Math.min(studyState.idx + 1, studyState.queue.length)} / ${studyState.queue.length}` : `0 / ${nf(deckPool().length)}`);
    const vocListShown = Math.min(VOCAT_CHUNK, vocN);
    const vcSummary = isVocat ? `${vocInList ? `${nf(vocListShown)} / ${nf(vocN)}` : (vocN ? `${nf(vocatState.idx + 1)} / ${nf(vocN)}` : '0 / 0')} · 앎 ${nf(vcnt.known)} · 모름 ${nf(vcnt.unknown)} · 헷갈림 ${nf(vcnt.fuzzy)} · 안 봄 ${nf(vcnt.unseen)}` : '';
    const prog = isVocat ? (vocInList ? (vocN > 0 ? Math.round(vocListShown / vocN * 100) : 0) : (vocN > 1 ? Math.round(vocatState.idx / (vocN - 1) * 100) : 0)) : isSlide ? (slideN > 1 ? Math.round(slideState.idx / (slideN - 1) * 100) : 0) : (studyState.queue.length ? Math.round(studyState.idx / studyState.queue.length * 100) : 0);
    const quickChips = QUICK.map(([k, l]) => `<button class="chip soft ${(prefs.quick || 'all') === k ? 'on' : ''}" data-quick="${k}">${l}</button>`).join('');
    const learnedN = isVocat ? 0 : learnedCount();
    const vcStatusCount = (k) => k === 'all' ? vcnt.total : k === 'unseen' ? vcnt.unseen : k === 'unknown' ? vcnt.unknown : k === 'fuzzy' ? vcnt.fuzzy : k === 'known' ? vcnt.known : vcnt.review;
    const vocatChips = VOCAT_STATUSES.map(([k, l]) =>
      `<button class="chip soft vc-fchip ${vocatState.status === k ? 'on' : ''}" data-vstatus="${k}" aria-pressed="${vocatState.status === k ? 'true' : 'false'}">${l} <span class="vc-cnt">${nf(vcStatusCount(k))}</span></button>`
    ).join('') + '<span class="vc-div" aria-hidden="true"></span>' + VOCAT_TYPES.map(([k, l]) =>
      `<button class="chip soft vc-fchip ${vocatState.type === k ? 'on' : ''}" data-vtype="${k}" aria-pressed="${vocatState.type === k ? 'true' : 'false'}">${l}${k === 'bm' ? ` <span class="vc-cnt">${nf(vcnt.bm)}</span>` : ''}</button>`
    ).join('') + '<button class="chip soft vc-fchip" id="vcHome">처음으로</button>';
    v.innerHTML = `
      <div class="study-wrap${vocInList ? ' vc-listmode' : ''}">
        <div class="st-top">
          <div class="st-seg" role="tablist" aria-label="학습 방식">
            <button class="st-seg-b ${!isVocat ? 'on' : ''}" data-seg="srs" role="tab" aria-selected="${!isVocat}">복습</button>
            <button class="st-seg-b ${isVocat ? 'on' : ''}" data-seg="vocat" role="tab" aria-selected="${isVocat}">훑어보기</button>
          </div>
          ${isVocat
            ? `<div class="st-seg vc-viewseg" role="tablist" aria-label="보기 방식">
            <button class="st-seg-b ${vocView === 'card' ? 'on' : ''}" data-vview="card" role="tab" aria-selected="${vocView === 'card'}">카드</button>
            <button class="st-seg-b ${vocView === 'list' ? 'on' : ''}" data-vview="list" role="tab" aria-selected="${vocView === 'list'}">리스트</button>
          </div>`
            : `<div class="st-pos" id="studyPos">${posText} · 대기 ${cnt.due}</div>`}
          <button class="btn sm st-opts" id="openOpts" aria-label="필터와 옵션">필터·옵션</button>
        </div>
        <div class="progress"><i style="width:${prog}%"></i></div>
        ${isVocat ? `<div class="vc-sum" id="studyPos">${vcSummary}</div>` : ''}
        ${isVocat ? `<div class="chips st-quick" id="vocatChips">${vocatChips}</div>` : `<div class="st-tools"><div class="chips st-quick" id="quickChips">${quickChips}</div><button class="chip soft lr-openbtn" id="openLearned" aria-label="배운 단어 목록 열기">배운 단어 <span class="vc-cnt" id="learnedCount">${nf(learnedN)}</span></button></div>`}
        <div class="st-body" id="studyBody">
          ${(isSlide || (isVocat && !vocInList)) ? `<div class="sl-auto-track${slideAuto.on ? ' on' : ''}${slideAuto.phase === 'back' ? ' back' : ''}" id="slAutoTrack" aria-hidden="true"><i id="slAutoFill" style="width:0%"></i></div>` : ''}
          ${it ? `<div id="studyCard"></div>` : `<div class="card"><div class="empty">${isVocat ? '이 필터에 표시된 항목이 없어요.' : '지금 복습할 카드가 없어요.'}<br><span class="small">${isVocat ? '다른 필터를 골라 보세요.' : '다른 필터를 고르거나 새 카드를 불러와 보세요.'}</span></div>${(isSlide || isVocat) ? '' : '<button class="btn primary" id="moreCards">새 카드 20장 더 보기</button>'}</div>`}
        </div>
        <div class="st-bar" id="studyBar"><div class="st-bar-in" id="studyBarIn"></div></div>
      </div>`;
    $$('.st-seg-b[data-seg]').forEach(b => b.onclick = () => {
      const toVocat = b.dataset.seg === 'vocat';
      if (toVocat === (studyState.mode === 'vocat')) return;
      if (slideAuto.on) slideAutoStop(); // 복습 ↔ 훑어보기 전환 시 자동 재생 정지 (2027-01-02)
      if (toVocat) {
        studyState.srsMode = studyState.mode === 'vocat' ? (studyState.srsMode || 'word') : studyState.mode;
        studyState.mode = 'vocat'; vocatState.built = false; studyState.flipped = false;
      } else {
        studyState.mode = normMode(studyState.srsMode || 'word'); studyState.flipped = false;
        if (studyState.mode === 'slide') buildSlideList(); else { studyState.queue = []; buildQueue(); }
      }
      renderStudy();
    });
    $$('[data-vview]').forEach(b => b.onclick = () => {
      if (b.dataset.vview === vocatView()) return;
      vocatSetView(b.dataset.vview);
    });
    $$('[data-quick]').forEach(b => b.onclick = () => {
      prefs.quick = b.dataset.quick; savePrefs();
      studyState.queue = []; buildQueue();
      if (studyState.mode === 'slide') buildSlideList();
      renderStudy();
      if (slideAuto.on) slideAutoBeginPhase();
    });
    $$('[data-vstatus]').forEach(b => b.onclick = () => { vocatSetStatus(b.dataset.vstatus); });
    $$('[data-vtype]').forEach(b => b.onclick = () => { vocatSetType(b.dataset.vtype); });
    const vh = $('#vcHome'); if (vh) vh.onclick = () => { vocatState.idx = 0; vocatState.flipped = false; vocatListState.count = 0; vocatListState.expanded.clear(); vocatSavePos(); renderStudy(); autoRestartIfOn(); };
    $('#openOpts').onclick = openStudyOptions;
    const ol = $('#openLearned'); if (ol) ol.onclick = openLearnedSheet;
    const mc = $('#moreCards'); if (mc) mc.onclick = () => { buildQueue(); renderStudy(); };
    if (vocInList) {
      if (vocatState.list.length) renderVocatList(); else studyBar('');
    } else if (it) renderStudyCard(it); else { cancelPendingAutoSpeak(); studyBar(''); }
  }

  function gradeButtonsHTML(it) {
    const s = srsGet(it.i);
    const p = (g) => { const n = srsNext(s, g); return dueLabel(n.due); };
    return `<div class="grades">
      <button class="g-again" data-g="0">다시<span class="lbl">${p(0)}</span></button>
      <button class="g-hard" data-g="1">어려움<span class="lbl">${p(1)}</span></button>
      <button class="g-good" data-g="2">알맞음<span class="lbl">${p(2)}</span></button>
      <button class="g-easy" data-g="3">쉬움<span class="lbl">${p(3)}</span></button>
    </div>`;
  }
  function applyGrade(it, g) {
    grade(it.i, g);
    studyState.idx++; studyState.flipped = false; studyState.answered = null; quizOptions = null;
    // Anki식: '다시(Again)'는 간격을 1분으로 되돌리고 같은 세션 대기열 끝에 다시 넣는다.
    if (g === 0 && studyState.idx < studyState.queue.length) studyState.queue.push(it);
    else if (g === 0 && studyState.idx >= studyState.queue.length) { studyState.queue = [it]; studyState.idx = 0; }
    if (studyState.idx >= studyState.queue.length) { studyState.queue = []; }
    lastAutoKey = ''; // 평가 후에는 같은 카드가 다시 와도 새 카드처럼 재생
    cancelPendingAutoSpeak();
    renderStudy();
  }
  function bindGrades(it) {
    $$('#studyBar [data-g], #studyCard [data-g]').forEach(b => b.onclick = (e) => {
      e.stopPropagation();
      applyGrade(it, +b.dataset.g);
    });
  }
  function detailHTML(it, compact) {
    const bm = isBm(it.i);
    const s = srsGet(it.i);
    return `
      <div class="row wrap" style="gap:6px"><span class="badge blue">${SRC_LABEL[it.s] || it.s}</span>${it.b ? `<span class="badge">${esc(it.b)}${it.pg ? ' · ' + esc(it.pg) : ''}</span>` : ''}${(it.fl || []).includes('조각') ? '<span class="badge orange">원문 조각</span>' : ''}${(it.fl || []).includes('표기교정') ? '<span class="badge green">표기 교정</span>' : ''}${it.g ? `<span class="badge">${esc(it.g)}</span>` : ''}</div>
      ${illusHTML(it, 'top')}
      <div class="row between mt8">
        <div class="grow"><div class="term" style="font-size:24px">${esc(it.t)}</div>${ipaOf(it) ? `<div class="ipa mt8" style="display:inline-block">${esc(ipaOf(it))}</div>` : ''}${it.o ? ` <span class="badge mt8">${esc(it.o)}</span>` : ''}</div>
        <button class="iconbtn" data-speak="${esc(it.t)}" aria-label="발음 듣기">${IC.spk}</button>
      </div>
      <div class="mt12" style="font-weight:700;font-size:17px">${esc(it.m)}</div>
      ${tipSectionHTML(it)}
      ${it.e ? `<div class="wave" style="background:var(--card2)"><div class="row between"><b class="small">예문</b><button class="btn sm" data-speak="${esc(it.e)}" data-speak-kind="ex">듣기</button></div><div class="mt8">${esc(it.e)}</div>${it.k ? `<div class="small muted mt8">${esc(it.k)}</div>` : ''}</div>` : ''}
      ${nuanceSectionHTML(it)}
      ${exprSectionHTML(it)}
      ${it.x && it.s === 'bw' && !String(it.x).includes(' / ') ? `<div class="tiny dim mt8">원본 하이라이트: ${esc(it.x)}</div>` : keyExprSectionHTML(it)}
      <div class="row wrap mt12" style="gap:10px;align-items:center">
        <a href="${esc(ppUrl(it.t))}" target="_blank" rel="noopener" class="small" style="font-weight:700">PlayPhrase에서 실제 쓰임 보기 ↗</a>
        <button class="btn sm weak" id="sheetPpCopy" style="padding:4px 9px;font-size:12px">링크 복사</button>
      </div>
      ${compact ? '' : `<div class="hr"></div>
      <div class="small"><b class="dim">Anki 앞면</b><div class="mt8" style="white-space:pre-wrap">${esc(ankiFront(it))}</div></div>
      <div class="small mt12"><b class="dim">Anki 뒷면</b><div class="mt8" style="white-space:pre-wrap">${esc(ankiBack(it))}</div></div>
      <div class="small dim mt8">복습 상태: ${s.reps ? `복습 ${s.reps}회 · 간격 ${s.ivl}일 · 다음 ${dueLabel(s.due)}` : '새 카드'}</div>`}
      <div class="row mt12" style="gap:8px">
        <button class="btn sm ${bm ? 'weak' : ''} grow" id="sheetBm"><span class="ic">${IC.star(bm)}</span> ${bm ? '저장됨' : '저장하기'}</button>
        <button class="btn sm grow" id="sheetAnkiCopy">Anki 앞·뒷면 복사</button>
      </div>`;
  }
  function bindDetail(it) {
    const root = $('#sheetWrap');
    $$('[data-speak]', root).forEach(b => b.onclick = (e) => { e.stopPropagation(); speak(b.dataset.speak, { kind: b.dataset.speakKind || 'auto' }); });
    const bmB = $('#sheetBm'); if (bmB) bmB.onclick = () => { setBm(it.i, !isBm(it.i)); openItemSheet(it); toast(isBm(it.i) ? '저장했어요' : '저장을 풀었어요'); };
    const ac = $('#sheetAnkiCopy'); if (ac) ac.onclick = () => copyText(`앞면:\n${ankiFront(it)}\n\n뒷면:\n${ankiBack(it)}`, null);
    const pp = $('#sheetPpCopy'); if (pp) pp.onclick = () => copyText(ppUrl(it.t), null);
  }
  function openItemSheet(it) {
    openSheet(`<button class="iconbtn close" id="sheetClose" aria-label="닫기">${IC.x}</button><div id="sheetBody">${detailHTML(it)}</div>`);
    $('#sheetClose').onclick = closeSheet; bindDetail(it);
    fitTerms($('#sheetWrap')); scheduleTermFit();
  }
  /* 관련 표현 칩(버튼) 탭 → 그 카드의 상세 시트를 연다 (2026-12-29)
     - 캡처 단계에서 가로채 e.stopPropagation()으로 학습 카드의 뒤집힘(onclick)을 막는다.
     - 복습(카드·빈칸·뜻→영어)·훑어보기(카드·리스트)·배운 단어 목록·단어장 상세 시트 어디서든 같은 위임 처리. */
  document.addEventListener('click', (e) => {
    const tgt = e.target;
    const btn = tgt && tgt.closest ? tgt.closest('[data-expr-open]') : null;
    if (!btn) return;
    e.preventDefault();
    e.stopPropagation();
    const row = exprLookup().byId.get(btn.getAttribute('data-expr-open'));
    if (row) openItemSheet(row);
  }, true);

  function renderStudyCard(it) {
    if (studyState.mode === 'slide') { renderSlideCard(it); return; }
    if (studyState.mode === 'vocat') { renderVocatCard(it); return; }
    const box = $('#studyCard');
    if (!box) return;
    const s = srsGet(it.i);
    const bm = isBm(it.i);
    const head = `<div class="fc-head"><div class="fc-badges"><span class="badge blue">${SRC_LABEL[it.s] || it.s}</span>${(it.fl || []).includes('조각') ? '<span class="badge orange">원문 조각</span>' : ''}${s.reps ? `<span class="badge green">${dueLabel(s.last)} → ${dueLabel(s.due)}</span>` : '<span class="badge">새 카드</span>'}</div><div class="fc-acts"><button class="iconbtn ${bm ? 'on' : ''}" id="cardBm" aria-label="저장">${IC.star(bm)}</button><button class="iconbtn" id="cardInfo" aria-label="상세">${IC.more}</button></div></div>`;

    if (studyState.mode === 'word') {
      const wf = prefs.wordFront || {};
      if (!studyState.flipped) {
        box.innerHTML = `<div class="fc wordfc front" id="fcCard">
          ${head}
          <div class="fc-main">
            <div class="front-tag">카드 · 탭하면 뜻이 펼쳐져요</div>
            <div class="row between term-row">
              <div class="grow"><div class="term" style="--ts:${termPx(it.t, 44)}px">${esc(it.t)}</div>
                ${wf.ipa && ipaOf(it) ? `<div class="ipa mt8" style="display:inline-block">${esc(ipaOf(it))}</div>` : ''}
              </div>
              ${wf.listen ? `<button class="iconbtn" data-speak="${esc(it.t)}" aria-label="발음 듣기">${IC.spk}</button>` : ''}
            </div>
            ${illusHTML(it, 'bottom')}
            ${wf.meaning ? `<div class="mt12" style="font-weight:800;font-size:19px">${esc(it.m)}</div>` : ''}
            ${wf.example && it.e ? `<div class="cloze" style="font-size:16px">${esc(it.e)}</div>${it.k ? `<div class="small dim mt8">${esc(it.k)}</div>` : ''}` : ''}
            ${wf.nuance ? (it.h ? `<div class="small muted mt12">💡 ${esc(it.h)}</div>` : '') + (it.n ? `<div class="small muted mt12">${esc(it.n)}</div>` : '') : ''}
            ${wf.related && (it.r || it.x) ? `<div class="small muted mt12">${esc(it.r || it.x)}</div>` : ''}
          </div>
          <div class="tap">카드를 탭하면 뒤집혀요</div>
        </div>`;
        studyBar(`<div class="row" style="gap:8px"><button class="btn primary grow" id="btnFlip">뒤집기</button></div>`);
        const card = $('#fcCard'); if (card) card.onclick = () => { studyState.flipped = true; renderStudyCard(it); };
        const bf = $('#btnFlip'); if (bf) bf.onclick = () => { studyState.flipped = true; renderStudyCard(it); };
      } else {
        box.innerHTML = `<div class="fc" id="fcCard">
          ${head}
          <div class="fc-main">
            <div class="front-tag">뜻과 예문</div>
            <div class="row between term-row">
              <div class="grow"><div class="term" style="--ts:${termPx(it.t, 34)}px">${esc(it.t)}</div>${ipaOf(it) ? `<div class="ipa mt8" style="display:inline-block">${esc(ipaOf(it))}</div>` : ''}${it.o ? ` <span class="badge mt8">${esc(it.o)}</span>` : ''}</div>
              <button class="iconbtn" data-speak="${esc(it.t)}" aria-label="발음 듣기">${IC.spk}</button>
            </div>
            <div class="fc-meaning">${esc(it.m)}</div>
            ${tipSectionHTML(it)}
            ${it.e ? `<div class="wave" style="background:var(--card2)"><div class="row between"><b class="small">예문</b><button class="btn sm" data-speak="${esc(it.e)}" data-speak-kind="ex">듣기</button></div><div class="mt8">${esc(it.e)}</div>${it.k ? `<div class="small muted mt8">${esc(it.k)}</div>` : ''}</div>` : ''}
            ${nuanceSectionHTML(it)}
            ${exprSectionHTML(it)}
            ${keyExprSectionHTML(it)}
            <div class="row wrap mt12" style="gap:10px"><a href="${esc(ppUrl(it.t))}" target="_blank" rel="noopener" onclick="event.stopPropagation()" class="small" style="font-weight:700">PlayPhrase ↗</a></div>
          </div>
        </div>`;
        studyBar(gradeButtonsHTML(it));
        const card = $('#fcCard'); if (card) card.onclick = () => { studyState.flipped = false; renderStudyCard(it); };
        bindGrades(it);
      }
    } else if (studyState.mode === 'card') {
      if (!studyState.flipped) {
        const cz = clozeify(it);
        box.innerHTML = `<div class="fc front" id="fcCard">
          ${head}
          <div class="fc-main">
            <div class="front-tag">뜻을 보고 영어 표현 떠올리기</div>
            <div class="meaning">${esc(it.m)}</div>
            ${cz ? `<div class="cloze">${esc(cz).replace('_____', '<span class="blank">_____</span>')}</div>` : (it.h ? `<div class="small muted mt12">💡 ${esc(it.h)}</div>` : '')}
          </div>
          <div class="tap">카드를 탭하면 뒤집혀요</div>
        </div>`;
        studyBar(`<div class="row" style="gap:8px"><button class="btn primary grow" id="btnFlip">뒤집기</button><button class="btn sm" id="btnHint">힌트</button></div>`);
      } else {
        box.innerHTML = `<div class="fc" id="fcCard">
          ${head}
          <div class="fc-main">
            <div class="front-tag">정답</div>
            <div class="row between term-row"><div class="grow"><div class="term" style="--ts:${termPx(it.t, 34)}px">${esc(it.t)}</div>${ipaOf(it) ? `<div class="ipa mt8" style="display:inline-block">${esc(ipaOf(it))}</div>` : ''}</div><button class="iconbtn" id="btnSpeakTerm" aria-label="발음 듣기">${IC.spk}</button></div>
            <div class="fc-meaning">${esc(it.m)}</div>
            ${it.e ? `<div class="cloze" style="font-size:16px">${esc(it.e)}</div>${it.k ? `<div class="small dim mt8">${esc(it.k)}</div>` : ''}` : ''}
            ${nuanceSectionHTML(it)}
            <div class="row wrap mt12" style="gap:10px"><a href="${esc(ppUrl(it.t))}" target="_blank" rel="noopener" onclick="event.stopPropagation()" class="small" style="font-weight:700">PlayPhrase ↗</a></div>
          </div>
        </div>`;
        studyBar(gradeButtonsHTML(it));
      }
      const card = $('#fcCard'); if (card) card.onclick = () => { studyState.flipped = !studyState.flipped; renderStudyCard(it); };
      const bf = $('#btnFlip'); if (bf) bf.onclick = () => { studyState.flipped = true; renderStudyCard(it); };
      const bh = $('#btnHint'); if (bh) bh.onclick = () => { if (it.h) toast('힌트: ' + it.h); else if (it.e) toast(clozeify(it) || it.e); else toast('힌트가 없어요'); };
      const bs = $('#btnSpeakTerm'); if (bs) bs.onclick = (e) => { e.stopPropagation(); speak(it.t, { kind: 'term' }); };
      bindGrades(it);
    } else if (studyState.mode === 'cloze') {
      const cz = clozeify(it);
      if (!quizOptions) {
        const pool = ITEMS.filter(x => x.s === it.s && x.t !== it.t && x.t.length < 30);
        const r = rng(hashStr(it.i + todayKey()));
        const wrong = shuffle(pool, r).slice(0, 3).map(x => x.t);
        quizOptions = shuffle([it.t].concat(wrong), r);
      }
      const done = studyState.answered;
      box.innerHTML = `<div class="fc" style="cursor:default">
        ${head}
        <div class="fc-main">
          <div class="front-tag">${cz ? '빈칸에 들어갈 표현 고르기' : '뜻에 맞는 영어 표현 고르기'}</div>
          <div class="cloze" style="font-size:19px">${cz ? esc(cz).replace('_____', '<span class="blank">_____</span>') : esc(it.m)}</div>
          ${cz ? `<div class="small muted mt8">${esc(it.m)}</div>` : ''}
          <div class="mt12" style="display:flex;flex-direction:column;gap:8px">
            ${quizOptions.map((o, n) => { const cls = done == null ? '' : (o === it.t ? 'background:var(--green-weak);color:var(--green)' : (o === done ? 'background:var(--red-weak);color:var(--red)' : '')); return `<button class="btn" style="${cls};justify-content:flex-start" data-opt="${esc(o)}">${n + 1}. ${esc(o)}</button>`; }).join('')}
          </div>
          ${done != null ? `<div class="card flat mt12"><div style="font-weight:800">${done === it.t ? '정답이에요!' : '아쉬워요. 정답은 ' + esc(it.t)}</div><div class="small mt8">${esc(it.m)}</div>${it.e ? `<div class="small muted mt8">${esc(it.e)}</div>` : ''}</div>` : ''}
        </div>
      </div>`;
      if (done == null) { studyBar(`<div class="st-bar-hint">보기에서 답을 고르면 채점 버튼이 나타나요<span class="pc-key-hint"> · 키보드 1~4</span></div>`); $$('[data-opt]').forEach(b => b.onclick = () => { studyState.answered = b.dataset.opt; renderStudyCard(it); }); }
      else { studyBar(gradeButtonsHTML(it)); bindGrades(it); }
    } else {
      box.innerHTML = `<div class="fc front" style="cursor:default">
        ${head}
        <div class="fc-main">
          <div class="front-tag">뜻을 보고 영어로 말하거나 써 보세요</div>
          <div class="meaning">${esc(it.m)}</div>
          ${it.h ? `<div class="small muted mt8">💡 ${esc(it.h)}</div>` : ''}
          <div class="mt12"><input class="input" id="recallInput" placeholder="영어 표현 입력" autocomplete="off" autocapitalize="off"></div>
          <button class="btn primary mt12" id="recallCheck">확인</button>
          <div id="recallResult" class="mt12"></div>
        </div>
      </div>`;
      studyBar(`<div class="st-bar-hint">답을 입력하고 확인을 누르면 채점 버튼이 나타나요<span class="pc-key-hint"> · Enter 확인</span></div>`);
      const check = () => {
        const inp = ($('#recallInput').value || '').trim();
        if (!inp) { toast('표현을 입력하거나 입으로 말해 보세요'); return; }
        const norm = (x) => x.toLowerCase().replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' ').trim();
        const ok = norm(inp) === norm(it.t) || norm(it.t).includes(norm(inp)) && norm(inp).length >= Math.max(3, norm(it.t).length * 0.6);
        $('#recallResult').innerHTML = `<div class="card flat"><div style="font-weight:800;color:${ok ? 'var(--green)' : 'var(--red)'}">${ok ? '잘했어요!' : '정답: ' + esc(it.t)}</div><div class="row mt8" style="align-items:center"><b style="font-size:20px">${esc(it.t)}</b>${ipaOf(it) ? `<span class="ipa">${esc(ipaOf(it))}</span>` : ''}<button class="iconbtn" id="recallSpeak" aria-label="듣기">${IC.spk}</button></div><div class="small mt8">${esc(it.m)}</div>${it.e ? `<div class="small muted mt8">${esc(it.e)}</div>` : ''}</div>`;
        $('#recallSpeak').onclick = () => speak(it.t, { kind: 'term' });
        autoSpeakCard(it.t, `recall:${it.i}:shown`, { kind: 'term' }); // 뒷면(정답) 공개 시에만 자동 재생 — 앞면은 스포일러 방지로 재생 안 함
        $('#recallCheck').hidden = true;
        $('#recallInput').disabled = true;
        studyBar(gradeButtonsHTML(it));
        bindGrades(it);
      };
      $('#recallCheck').onclick = check;
      $('#recallInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') check(); });
    }
    $$('#studyCard [data-speak]').forEach(b => b.onclick = (e) => { e.stopPropagation(); speak(b.dataset.speak, { kind: b.dataset.speakKind || 'auto' }); });
    const cb = $('#cardBm'); if (cb) cb.onclick = (e) => { e.stopPropagation(); setBm(it.i, !isBm(it.i)); renderStudyCard(it); };
    const ci = $('#cardInfo'); if (ci) ci.onclick = (e) => { e.stopPropagation(); openItemSheet(it); };
    fitTerms(box); scheduleTermFit();
    maybeAutoSpeakShownCard(it);
  }

  /* =========================================================
     TAB: 단어장 (검색·필터·저장)
     ========================================================= */
  const browseState = { q: '', src: 'all', bmOnly: false, limit: 60 };
  function renderBrowse() {
    $('#hTitle').textContent = '단어장';
    $('#hSub').textContent = `노션 영어 DB ${nf(ITEMS.filter(x => x.s !== 'speaking').length)}개 · 저장 ${bmCount()}개`;
    const q = browseState.q.trim().toLowerCase();
    let list = ITEMS.filter(it => {
      if (it.s === 'speaking') return false;
      if (browseState.src !== 'all' && it.s !== browseState.src) return false;
      if (browseState.bmOnly && !isBm(it.i)) return false;
      if (!q) return true;
      return (it.t + ' ' + it.m + ' ' + (it.e || '') + ' ' + (it.k || '') + ' ' + (it.n || '') + ' ' + (it.b || '')).toLowerCase().includes(q);
    });
    const total = list.length;
    const shown = list.slice(0, browseState.limit);
    $('#view').innerHTML = `
      <div class="search"><span class="dim">${IC.search}</span><input id="bq" placeholder="단어·뜻·예문·책 검색" value="${esc(browseState.q)}"><button class="btn sm" id="bqClear" ${browseState.q ? '' : 'hidden'}>지우기</button></div>
      <div class="chips"><button class="chip ${browseState.src === 'all' ? 'on' : ''}" data-bsrc="all">전체</button>${SRC_ORDER.filter(s => s !== 'speaking').map(s => `<button class="chip ${browseState.src === s ? 'on' : ''}" data-bsrc="${s}">${SRC_LABEL[s]}</button>`).join('')}<button class="chip soft ${browseState.bmOnly ? 'on' : ''}" id="bmOnly"><span class="ic">${IC.star(true)}</span> 저장만</button></div>
      <div class="row between mt12 mb8"><span class="small muted">${nf(total)}개${total > shown.length ? ` 중 ${nf(shown.length)}개 표시` : ''}</span><span class="small dim">탭하면 상세·Anki·PlayPhrase</span></div>
      <div class="card" style="padding:4px 16px"><div class="list" id="blist">
        ${shown.map(it => `<div class="item" data-id="${it.i}" role="button" tabindex="0">${illusThumbHTML(it)}
          <div class="grow"><div class="t">${esc(it.t)} ${ipaOf(it) ? `<span class="ipa">${esc(ipaOf(it))}</span>` : ''} ${(it.fl || []).includes('조각') ? '<span class="badge orange">조각</span>' : ''} ${(it.fl || []).includes('표기교정') ? '<span class="badge green">교정</span>' : ''}</div>
          <div class="m">${esc(it.m)}</div><div class="tiny dim mt8">${SRC_LABEL[it.s]}${it.b ? ' · ' + esc(it.b) : ''}</div></div>
          <button class="iconbtn ${isBm(it.i) ? 'on' : ''}" data-bmid="${it.i}" aria-label="저장">${IC.star(isBm(it.i))}</button>
        </div>`).join('') || '<div class="empty">검색 결과가 없어요</div>'}
      </div></div>
      ${total > shown.length ? `<button class="btn primary" id="bMore">더 보기 (${nf(total - shown.length)}개 남음)</button>` : ''}`;
    const inp = $('#bq');
    let timer = null;
    inp.oninput = () => { clearTimeout(timer); timer = setTimeout(() => { browseState.q = inp.value; browseState.limit = 60; renderBrowse(); const el = $('#bq'); if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }, 180); };
    $('#bqClear').onclick = () => { browseState.q = ''; renderBrowse(); };
    $$('[data-bsrc]').forEach(b => b.onclick = () => { browseState.src = b.dataset.bsrc; browseState.limit = 60; renderBrowse(); });
    $('#bmOnly').onclick = () => { browseState.bmOnly = !browseState.bmOnly; browseState.limit = 60; renderBrowse(); };
    const bmBtn = $('#bMore'); if (bmBtn) bmBtn.onclick = () => { browseState.limit += 60; renderBrowse(); };
    $$('#blist [data-bmid]').forEach(b => b.onclick = (e) => { e.stopPropagation(); const id = b.dataset.bmid; setBm(id, !isBm(id)); renderBrowse(); toast(isBm(id) ? '저장했어요' : '저장을 풀었어요'); });
    $$('#blist .item').forEach(r => r.onclick = () => { const it = ITEMS.find(x => x.i === r.dataset.id); if (it) openItemSheet(it); });
  }

  /* =========================================================
     TAB: 발음 (잉클 클리닉)
     ========================================================= */
  const clinicState = { sub: 'vowels', vidCat: 'all' };
  function ytUrl(v, ts) { return `https://www.youtube.com/watch?v=${v}${ts ? '&t=' + ts + 's' : ''}`; }
  function phonemeCard(p, kind) {
    return `<div class="card" data-ph="${p.id}" role="button" tabindex="0" style="cursor:pointer">
      <div class="row between" style="align-items:flex-start">
        <div class="grow"><div class="row wrap" style="gap:8px;align-items:baseline"><span style="font-size:26px;font-weight:800;font-family:'LoomIPA',sans-serif">${esc(p.sym)}</span><span class="small dim">${esc(p.alias || '')}</span></div>
        <div style="font-weight:800;margin-top:2px">${esc(p.ko)}</div>
        <div class="tiny dim">${esc(p.grp || '')}</div></div>
        <span class="badge ${kind === 'v' ? 'blue' : 'green'}">${kind === 'v' ? '모음' : '자음'}</span>
      </div>
      ${p.img ? `<div class="phfig mt8"><img src="${esc(p.img.src)}" alt="${esc(p.sym)} 입·혀 위치 ${p.img.k === 'cap' ? '영상 캡처' : '참고용 다이어그램'}" loading="lazy"><span class="phtag ${p.img.k === 'cap' ? 'cap' : 'gen'}">${p.img.k === 'cap' ? '영상 캡처' : '직접 생성한 그림(참고용)'}</span></div>` : ''}
      <div class="small muted mt8">${esc((p.tip || p.how || '').slice(0, 80))}${(p.tip || p.how || '').length > 80 ? '…' : ''}</div>
      <div class="row wrap mt8" style="gap:6px">${(p.words || []).slice(0, 4).map(w => `<span class="badge">${esc(w)}</span>`).join('')}</div>
    </div>`;
  }
  function renderClinic() {
    $('#hTitle').textContent = '발음 클리닉';
    $('#hSub').textContent = `잉클English Clinic by Julie Song · 유튜브 ${SV.counts.unique || 126}편 전수 조사`;
    const v = $('#view');
    const subs = [['vowels', `모음 ${CL.vowels.length}`], ['consonants', `자음 ${CL.consonants.length}`], ['rv', `R색 모음 ${CL.rVowels.length}`], ['extras', '특강'], ['roadmap', '로드맵'], ['survey', `유튜브 ${SV.counts.unique || 126}편`]];
    let body = '';
    if (clinicState.sub === 'vowels') {
      body = `<div class="card flat"><b>모음은 '입안 동굴'의 울림</b><div class="small muted mt8">${esc(CL.principles[0].d)}</div></div>` +
        CL.principles.slice(1).map(p => `<div class="card flat"><b>${esc(p.t)}</b><div class="small muted mt8">${esc(p.d)}</div></div>`).join('') +
        `<div class="section-title"><h2>영어 모음 ${CL.vowels.length}개</h2><span class="small dim">탭해서 조음 위치 보기</span></div>` +
        CL.vowels.map(p => phonemeCard(p, 'v')).join('');
    } else if (clinicState.sub === 'consonants') {
      body = `<div class="card flat"><b>미국식 자음의 핵심은 '혀 모양'과 '울림'</b><div class="small muted mt8">잉클 채널의 자음 시리즈(자음 1–26, R Masterclass 9편 포함)를 음소별로 묶었어요. 각 카드에서 조음 위치·한국인 실수·연습 단어·출처 영상을 확인하세요.</div></div>` +
        CL.consonants.map(p => phonemeCard(p, 'c')).join('');
    } else if (clinicState.sub === 'rv') {
      body = `<div class="card flat"><b>R 색 모음 (ar · or · ire · ear · air · er · RL)</b><div class="small muted mt8">R Masterclass Part 3–9. 모음 뒤 r은 모음과 R을 분리하지 않고 동시조음해요.</div></div>` +
        CL.rVowels.map(r => `<div class="card"><div class="row between" style="align-items:flex-start"><div class="grow"><div class="row wrap" style="gap:8px;align-items:baseline"><span style="font-size:24px;font-weight:800;font-family:'LoomIPA',sans-serif">-${esc(r.sym)}</span><span class="small muted">${esc(r.label)}</span></div><div class="small muted mt8">${esc(r.note)}</div></div><span class="badge blue">R</span></div>${r.img ? `<div class="phfig mt8"><img src="${esc(r.img.src)}" alt="${esc(r.sym)} 참고용 다이어그램" loading="lazy"><span class="phtag gen">직접 생성한 그림(참고용)</span></div>` : ''}<div class="row mt12"><a class="btn sm weak" href="${esc(ytUrl(r.v, r.ts))}" target="_blank" rel="noopener">${esc(r.name)} 영상 보기 ↗</a><button class="btn sm" data-speak="${esc(r.label.split(',')[0])}">듣기</button></div></div>`).join('');
    } else if (clinicState.sub === 'extras') {
      body = `<div class="card flat"><b>채널 특강 — 오늘의 발음 미션으로 골라 쓰세요</b><div class="small muted mt8">발성 3요소, 연음 4법칙, can vs can't, 구별하기 어려운 5세트 등.</div></div>` +
        (CL.extras || []).map(x => `<div class="card"><b>${esc(x.t)}</b><div class="small muted mt8">${esc(x.d)}</div><div class="row mt12"><a class="btn sm weak" href="${esc(ytUrl(x.v, x.ts))}" target="_blank" rel="noopener">영상 보기 ↗</a></div></div>`).join('');
    } else if (clinicState.sub === 'roadmap') {
      const title = (id) => { const vv = (SV.videos || []).find(x => x.id === id); return vv ? vv.t : id; };
      body = `<div class="card flat"><b>잉클 학습 로드맵</b><div class="small muted mt8">채널 공식 '공부 순서'(초급/중급/고급 85편 재생목록)와 노하우 #6을 바탕으로 단계별 영상을 묶었어요.</div></div>` +
        CL.roadmap.map((r, i) => `<div class="card"><h3>${i + 1}. ${esc(r.t)}</h3><div class="small muted">${esc(r.d)}</div><div class="srcbox">${r.items.map(id => `<a href="https://www.youtube.com/watch?v=${id}" target="_blank" rel="noopener"><span class="badge blue">${i + 1}</span><span>${esc(title(id))}</span></a>`).join('')}</div></div>`).join('');
    } else {
      // 유튜브 전수 목록
      const cats = ['all'].concat(Array.from(new Set((SV.videos || []).map(x => x.c))));
      const list = (SV.videos || []).filter(x => clinicState.vidCat === 'all' || x.c === clinicState.vidCat);
      body = `<div class="card flat"><div class="row between"><b>채널 전수 조사 ${SV.counts.unique || 126}편</b><span class="badge blue">고유 영상</span></div>
        <div class="small muted mt8">동영상 탭 ${SV.counts.videos} · Shorts ${SV.counts.shorts} · 라이브 ${SV.counts.streams} · 재생목록 ${SV.counts.playlists}개(고급/중급/초급 공부 순서 85편씩 포함)를 모두 펼쳐 중복을 제거한 고유 영상 수입니다.</div>
        <div class="small dim mt8">${esc(CL.channel.about)}</div></div>
        <div class="chips">${cats.map(c => `<button class="chip soft ${clinicState.vidCat === c ? 'on' : ''}" data-vc="${esc(c)}">${c === 'all' ? '전체' : esc(c)}</button>`).join('')}</div>
        <div class="card" style="padding:4px 16px"><div class="list vidlist">${list.map(x => `<a class="item" href="https://www.youtube.com/watch?v=${x.id}" target="_blank" rel="noopener" style="color:inherit"><div class="grow"><div class="t" style="font-size:14.5px;font-weight:600">${esc(x.t)}</div><div class="tiny dim mt8">${esc(x.d)} · ${esc(x.c)}</div></div><span class="dim">↗</span></a>`).join('')}</div></div>`;
    }
    v.innerHTML = `<div class="chips">${subs.map(([k, l]) => `<button class="chip soft ${clinicState.sub === k ? 'on' : ''}" data-sub="${k}">${l}</button>`).join('')}</div>` + body;
    $$('[data-sub]').forEach(b => b.onclick = () => { clinicState.sub = b.dataset.sub; renderClinic(); });
    $$('[data-vc]').forEach(b => b.onclick = () => { clinicState.vidCat = b.dataset.vc; renderClinic(); });
    $$('[data-ph]').forEach(c => c.onclick = () => { const id = c.dataset.ph; const p = [].concat(CL.vowels, CL.consonants, CL.rVowels).find(x => x.id === id); if (p) openPhonemeSheet(p); });
    $$('[data-speak]').forEach(b => b.onclick = (e) => { e.stopPropagation(); speak(b.dataset.speak, { kind: b.dataset.speakKind || 'auto' }); });
  }
  function openPhonemeSheet(p) {
    const isV = CL.vowels.includes(p);
    const words = (p.words || []).map(w => `<button class="chip" data-speak="${esc(w)}">${esc(w)}</button>`).join('');
    const phrases = (p.phrases || []).map(s => `<li><span>${esc(s)}</span> <button class="iconbtn" data-speak="${esc(s)}" aria-label="듣기">${IC.spk}</button></li>`).join('');
    const contrast = (p.contrast || '').split('·').map(x => x.trim()).filter(Boolean).map(x => `<span class="badge" style="margin:3px 4px 0 0">${esc(x)}</span>`).join('');
    const src = (p.src || []).map(s => `<a href="${esc(ytUrl(s.v, s.ts))}" target="_blank" rel="noopener"><span class="badge blue">${IC.play}</span><span>${esc(s.label)}${s.ts ? ` <span class="dim">· ${Math.floor(s.ts / 60)}:${String(s.ts % 60).padStart(2, '0')}</span>` : ''}</span></a>`).join('');
    const inner = `
      <button class="iconbtn close" id="sheetClose" aria-label="닫기">${IC.x}</button>
      <div class="row wrap" style="gap:6px"><span class="badge ${isV ? 'blue' : 'green'}">${isV ? '모음' : '자음'}</span><span class="badge">${esc(p.grp || '')}</span></div>
      <div class="row between mt8" style="align-items:flex-start"><div><div style="font-size:34px;font-weight:800;font-family:'LoomIPA',sans-serif;line-height:1.1">${esc(p.sym)}</div><div class="small dim">${esc(p.alias || '')}</div></div><button class="btn sm weak" id="phSpeak">대표 단어 듣기</button></div>
      <div class="mt8" style="font-size:18px;font-weight:800">${esc(p.ko)}</div>
      ${p.jaw || p.lips || p.tongue ? `<dl class="kv mt12">
        ${p.jaw ? `<dt>턱</dt><dd>${esc(p.jaw)}</dd>` : ''}
        ${p.lips ? `<dt>입모양</dt><dd>${esc(p.lips)}</dd>` : ''}
        ${p.tongue ? `<dt>혀 위치</dt><dd>${esc(p.tongue)}</dd>` : ''}
      </dl>` : ''}
      ${p.img ? `<figure class="phfig big mt12"><img src="${esc(p.img.src)}" alt="${esc(p.sym)} 입·혀 위치 ${p.img.k === 'cap' ? '영상 캡처' : '참고용 다이어그램'}"><figcaption>${p.img.k === 'cap' ? `<span class="badge blue">영상 캡처</span> ${esc(p.img.by || '')}${p.img.v ? ` · <a href="${esc(ytUrl(p.img.v, p.img.ts))}" target="_blank" rel="noopener">영상에서 보기 ↗</a>` : ''}` : `<span class="badge orange">직접 생성한 그림(참고용)</span> 실제 조음은 위 턱·입모양·혀 위치 설명과 출처 영상 강의를 기준으로 보세요.`}</figcaption></figure>` : ''}
      ${p.how ? `<div class="wave" style="background:var(--card2)"><b class="small">발음 방법</b><div class="small mt8">${esc(p.how)}</div></div>` : ''}
      ${p.diff ? `<div class="small mt12"><b class="dim">한국인 실수 포인트</b><br>${esc(p.diff)}</div>` : ''}
      ${contrast ? `<div class="small mt12"><b class="dim">헷갈리는 대비 발음</b><div class="mt8">${contrast}</div></div>` : ''}
      ${p.tip ? `<div class="wave" style="background:var(--blue-weak);color:var(--tx)"><b class="small">잉클 핵심 팁</b><div class="small mt8">${esc(p.tip)}</div></div>` : ''}
      ${words ? `<div class="mt12"><b class="small dim">연습 단어 (탭하면 발음)</b><div class="tapwords mt8">${words}</div></div>` : ''}
      ${phrases ? `<div class="mt12"><b class="small dim">연습 문장</b><ul class="clean">${phrases}</ul></div>` : ''}
      ${src ? `<div class="mt12"><b class="small dim">출처 영상</b><div class="srcbox">${src}</div></div>` : ''}
    `;
    openSheet(inner);
    $('#sheetClose').onclick = closeSheet;
    const sp = $('#phSpeak'); if (sp) sp.onclick = () => speak((p.words && p.words[0]) || p.sym, { kind: 'term' });
    $$('#sheetWrap [data-speak]').forEach(b => b.onclick = (e) => { e.stopPropagation(); speak(b.dataset.speak, { kind: b.dataset.speakKind || 'auto' }); });
  }

  /* =========================================================
     TAB: 더보기 (설정·데이터 안내·Anki 내보내기)
     ========================================================= */
  function renderMore() {
    $('#hTitle').textContent = '더보기';
    $('#hSub').textContent = '초안(v1) · 수정 포인트와 데이터 안내';
    const bySrc = Object.entries(ST.by_source || {}).map(([k, n]) => `<div class="row between small" style="padding:4px 0"><span>${SRC_LABEL[k] || k}</span><b>${nf(n)}</b></div>`).join('');
    const f = ST.filled || {};
    $('#view').innerHTML = `
      <section class="card prompt-card" id="moreCoachCard">
        <div class="row between">
          <h2>제미나이 스킬 지침 프롬프트</h2>
          <button class="btn sm weak" id="moreCoachGo" type="button">오늘 탭에서 보기</button>
        </div>
        <div class="small muted mt8">영어 스피킹 코치 <b>스킬(기존 Gem)</b> 지침을 한 번에 복사하고, 노션 <b>말하기 학습 기록</b> DB를 열 수 있어요.</div>
        <div class="prompt-acts mt12">
          <button class="btn primary prompt-copy" id="coachCopyMore" data-label="프롬프트 복사하기" type="button">프롬프트 복사하기</button>
          <a class="btn weak prompt-db" href="${COACH_DB_URL}" target="_blank" rel="noopener noreferrer">말하기 학습 기록 DB 열기 ↗</a>
        </div>
      </section>

      <section class="card">
        <h2>수록 현황</h2>
        <div class="grid2 mt8">
          <div class="stat"><b>${nf(ITEMS.length)}</b><span class="small dim">학습 항목 (중복 정리 후)</span></div>
          <div class="stat"><b>${CL.vowels.length + CL.consonants.length}</b><span class="small dim">발음 카드 (모음 ${CL.vowels.length} · 자음 ${CL.consonants.length})</span></div>
          <div class="stat"><b>${SV.counts.unique || 126}</b><span class="small dim">잉클 채널 고유 영상 전수 조사</span></div>
          <div class="stat"><b>${nf(bmCount())}</b><span class="small dim">저장한 항목</span></div>
        </div>
        <details open class="mt12"><summary>출처별 항목</summary><div class="mt8">${bySrc}</div></details>
      </section>

      <section class="card">
        <h2>빈칸 보완 내역</h2>
        <div class="small muted">노션 원본은 수정하지 않고, 미니앱 데이터로 불러올 때만 채웠어요.</div>
        <ul class="clean mt8">
          <li>· 영어 학습 통합 DB의 빈칸: 발음 IPA <b>${f.int_ipa_filled}건</b>, 발음 힌트 <b>${f.int_hint_filled}건</b>, 원어민 뉘앙스 <b>${f.int_nuance_filled + (f.int_nuance_manual || 0)}건</b>, 주제 <b>${f.int_tags_filled}건</b>, 예문 <b>${f.int_example_filled}건</b> — 분리된 단어·구문·문장 DB의 같은 항목 값으로 대조해 채움</li>
          <li>· 통합 DB에만 있던 고유 항목 <b>${ST.int_only || 5}건</b> 추가</li>
          <li>· Blinkist 단어 잘린 표기 교정 <b>${ST.bw_fixed || 0}건</b> (immediacy·vicious·gratification·restless·upheaval·misaligned 등), 일반 어휘로 확인 <b>${ST.bw_valid || 0}건</b></li>
          <li>· Blinkist 문장·표현 표기·잘림 교정 <b>${ST.bs_fixed || 0}건</b>, 원문 조각 정리 완료 <b>${(ST.frag_cleanup && ST.frag_cleanup.source_fragments) || 92}개</b> (편입 <b>${(ST.frag_cleanup && ST.frag_cleanup.imported) || 46}</b> · 삭제 <b>${(ST.frag_cleanup && ST.frag_cleanup.deleted) || 46}</b>, 잔여 <b>${ST.frag_total || 0}건</b>)</li>
          <li>· 모든 항목에 Anki 앞·뒷면과 PlayPhrase 링크 자동 생성</li>
        </ul>
      </section>

      <section class="card">
        <h2>학습 설정</h2>
        <div class="row between mt8"><span>자동 발음 (새 카드)</span><button class="chip soft ${prefs.autoSpeak ? 'on' : ''}" id="setAuto" aria-pressed="${prefs.autoSpeak ? 'true' : 'false'}">${prefs.autoSpeak ? '켜짐' : '꺼짐'}</button></div>
        <div class="tiny dim mt8">새 카드가 나올 때마다 단어·표현 발음을 자동으로 재생해요. 발음 속도는 학습 탭의 필터·옵션 &gt; 세부 표시에서 고를 수 있어요.</div>
        <div class="hr"></div>
        <div class="row between"><div><b>Anki TSV 내보내기</b><div class="tiny dim">Anki 내보내기 규격 필드 순서: Word · POS · IPA · Meaning · MeaningHint · ExampleEN · ExampleKO · Nuance · Related</div></div></div>
        <div class="row mt12" style="gap:8px"><button class="btn sm weak grow" id="expAll">전체 TSV 저장</button><button class="btn sm grow" id="expBm">저장(★)만 TSV</button></div>
        <div class="hr"></div>
        <div class="row between"><b>학습 기록 초기화</b><button class="btn sm" id="resetSrs">초기화</button></div>
        <div class="tiny dim mt8">SRS 간격·복습 횟수·오늘 학습량이 지워져요. 저장(★)은 유지.</div>
      </section>

      <section class="card flat">
        <h2>수정하기 좋은 포인트</h2>
        <ul class="clean">
          <li>· <b>데이터</b>: <code>data.js</code>는 <code>work/english-app/prep_data.py</code>가 노션 스캔 JSON에서 재생성 (빈칸 보완 규칙·교정 사전도 그 안에)</li>
          <li>· <b>발음 클리닉</b>: <code>clinic.js</code>의 <code>vowels / consonants / rVowels / extras / roadmap</code> 배열에 항목만 추가하면 화면·검색·시트가 자동 반영</li>
          <li>· <b>오늘의 세션</b>: <code>app.js</code>의 <code>ROLEPLAYS</code>·<code>PATTERNS</code>·<code>buildBrief()</code>만 고치면 브리핑 형식이 바뀜</li>
          <li>· <b>디자인</b>: <code>style.css</code> 맨 위 색 변수(--blue 등)로 전체 톤 조절</li>
        </ul>
      </section>

      <section class="card flat">
        <h2>노션 원본에 대해</h2>
        <div class="small muted">기존 노션 페이지·DB는 삭제하거나 옮기지 않았고, 원본 DB도 아직 일괄 수정하지 않았어요. 위 '빈칸 보완' 내용을 노션 원본 DB에도 반영할지 정해 주시면 그때 진행할게요.</div>
        <div class="small dim mt8">말하기 학습 기록의 <b>진행 중</b> 항목(면접: Why spatial designer?)은 오늘의 롤플레이에 연결되어 있어요. 새 학습 기록은 제미나이가 3-트랙 DB(말하기/읽기/쓰기)에 저장하도록 세션 브리핑에 안내가 들어가요.</div>
      </section>`;
    const mcg = $('#moreCoachGo'); if (mcg) mcg.onclick = () => switchTab('today');
    const ccm = $('#coachCopyMore'); if (ccm) ccm.onclick = () => { copyCoachPrompt(ccm); };
    $('#setAuto').onclick = () => {
      prefs.autoSpeak = !prefs.autoSpeak; prefs.autoSpeakSet = true; savePrefs();
      cancelPendingAutoSpeak();
      if (!prefs.autoSpeak) { stopAllSpeech(); lastAutoKey = ''; }
      renderMore();
    };
    $('#expAll').onclick = () => exportTsv(false);
    $('#expBm').onclick = () => exportTsv(true);
    $('#resetSrs').onclick = () => {
      openSheet(`<button class="iconbtn close" id="sheetClose">${IC.x}</button><h2>학습 기록을 초기화할까요?</h2><div class="small muted mt8">SRS 간격·복습 횟수·오늘 학습량이 지워져요. 저장(★)은 유지됩니다.</div><div class="row mt12" style="gap:8px"><button class="btn grow" id="rsNo">취소</button><button class="btn grow" style="background:var(--red);color:#fff" id="rsYes">초기화</button></div>`);
      $('#sheetClose').onclick = closeSheet; $('#rsNo').onclick = closeSheet;
      $('#rsYes').onclick = () => { resetSrs(); closeSheet(); toast('학습 기록을 초기화했어요'); renderMore(); };
    };
  }
  function exportTsv(onlyBm) {
    const rows = ITEMS.filter(it => it.s !== 'speaking' && (!onlyBm || isBm(it.i)));
    const clean = (x) => String(x == null ? '' : x).replace(/\t/g, ' ').replace(/\r?\n/g, ' ').replace(/\s+/g, ' ').trim();
    const lines = rows.map(it => [it.t, it.o, it.p, it.m, it.h, it.e, it.k, it.n, it.r].map(clean).join('\t'));
    const blob = new Blob([lines.join('\n') + '\n'], { type: 'text/tab-separated-values;charset=utf-8' });
    const a = document.createElement('a');
    const d = new Date(); const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
    a.href = URL.createObjectURL(blob); a.download = `anki_english_${onlyBm ? 'bookmarked_' : ''}${stamp}.tsv`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast(`${nf(rows.length)}개 항목 TSV를 저장했어요`);
  }

  /* =========================================================
     Tabs / boot
     ========================================================= */
  let currentTab = 'today';
  function switchTab(tab) {
    if (slideAuto.on) slideAutoStop(); // 탭을 옮기면 자동 재생 정지(다른 화면에서 소리가 나지 않게)
    currentTab = tab;
    document.body.classList.toggle('is-study', tab === 'study');
    $$('nav.tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
    closeSheet();
    window.scrollTo(0, 0);
    if (tab === 'today') renderToday();
    else if (tab === 'study') { if (!studyState.queue.length) buildQueue(); lastAutoKey = ''; renderStudy(); } // 학습 탭 첫 진입 카드도 새 카드로 취급
    else if (tab === 'browse') renderBrowse();
    else if (tab === 'clinic') renderClinic();
    else renderMore();
    scheduleTermFit();
    try { sessionStorage.setItem('en.tab', tab); } catch (e) {}
  }
  $$('nav.tabs button').forEach(b => b.onclick = () => switchTab(b.dataset.tab));
  const lastTab = (() => { try { return sessionStorage.getItem('en.tab'); } catch (e) { return null; } })();
  switchTab(lastTab && ['today', 'study', 'browse', 'clinic', 'more'].includes(lastTab) ? lastTab : 'today');

  // 긴 단어 폰트 맞춤 재계산: 창 크기·방향·폰트 로드 변화
  window.addEventListener('resize', scheduleTermFit);
  window.addEventListener('orientationchange', scheduleTermFit);
  document.addEventListener('visibilitychange', () => { if (document.hidden && slideAuto.on) slideAutoStop(); }); // 탭이 가려지면 자동 재생 정지
  if (window.visualViewport) { try { window.visualViewport.addEventListener('resize', scheduleTermFit); } catch (e) {} }
  if (document.fonts) {
    try { document.fonts.ready.then(scheduleTermFit); } catch (e) {}
    try { document.fonts.addEventListener('loadingdone', scheduleTermFit); } catch (e) {}
  }

  // expose small debug hook for QA
  window.__EN_APP__ = { ITEMS, prefs, switchTab, todayPlan, buildBrief, nuanceSectionHTML, exprSectionHTML, keyExprSectionHTML, tipSectionHTML, srsGet, srsNext, isBm: (id) => isBm(id), getStudyState: () => ({ mode: studyState.mode, flipped: studyState.flipped, idx: studyState.idx, answered: studyState.answered, quizOptions: quizOptions ? quizOptions.slice() : null, queueLen: studyState.queue.length }), speak, playDictAudio, ppUrl, ppQuery, COACH_PROMPT, COACH_DB_URL, copyCoachPrompt, legacyCopy, fitTerms, normalizeSpeechText, pickBestEnVoice, pickEnVoice, speechRateFor, guessSpeechKind, stopAllSpeech, getLastAutoKey: () => lastAutoKey, pod: () => {}, playNeuralAudio, neuralUrlFor, audioRateFor, preloadNearbyCards, getNeuralCacheUrls: () => Array.from(neuralCache.keys()), getStudyNextTerms: () => { const q = studyState.queue; return [q[studyState.idx], q[studyState.idx + 1], q[studyState.idx + 2]].map(x => x ? x.t : null); }, getStudyMode: () => studyState.mode, getVocatCurrent: () => { const it = vocatState.list[vocatState.idx]; return it ? { i: it.i, t: it.t, e: it.e || '' } : null; }, getStudyCurrent: () => { const it = currentStudyItem(); return it ? { i: it.i, t: it.t, e: it.e || '' } : null; }, hasNeural: (t) => !!neuralUrlFor(normalizeSpeechText(t)), slideAutoToggle, getSlideAuto: () => ({ on: slideAuto.on, phase: slideAuto.phase, dur: slideAuto.dur, idx: slideState.idx, len: slideState.list.length, tempo: slideTempoKey(), flipped: studyState.flipped, mode: studyState.mode }), getAutoPlay: () => { const m = autoActiveMode() || (studyState.mode === 'vocat' ? 'vocat' : 'slide'); const list = autoListOf(m); return { on: slideAuto.on, phase: slideAuto.phase, dur: slideAuto.dur, idx: autoIdxOf(m), len: list.length, tempo: slideTempoKey(), flipped: autoFlippedOf(m), mode: m, active: autoActiveMode() }; } };
})();
