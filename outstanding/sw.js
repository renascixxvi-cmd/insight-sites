/* 인사이트 PWA 서비스 워커 — work/publish-insights/build.py 가 sw.template.js 로부터 자동 생성합니다.
   (dist/<site>/sw.js 를 직접 고치지 말고 이 템플릿을 고친 뒤 build.py 를 다시 돌리세요.)

   캐시 전략
   - 앱 셸(HTML·아이콘·매니페스트): install 때 최소 프리캐시(가볍게)
   - HTML(navigation)과 데이터(data.json·data.js·stats.js·audio_neural.js·audio_index.js):
       Network-First (4초 타임아웃 → 캐시 폴백) → 온라인이면 새벽 갱신본을 바로 받고, 오프라인에서도 마지막 내용
   - 정적 JS/CSS/아이콘/이미지: Stale-While-Revalidate
   - Loom 오디오(/english/audio/*.mp3): 요청 시에만 Cache-First + 최근 300개 LRU 상한 (전체 프리캐시 금지)
   - 외부 도메인 요청은 가로채지 않음(패스스루)
   - 새 버전: install 에서 skipWaiting → activate 에서 clients.claim → 페이지에서 "새 버전" 토스트
*/
'use strict';

const SITE = "outstanding";
const VERSION = "v1-42b74d69";
const ROOT_ONLY = false;   // 허브 SW는 하위 앱 경로(/sound/ 등)를 건드리지 않는다
const AUDIO_ENABLED = false;
const PRECACHE = ["./", "./index.html", "./manifest.webmanifest", "./favicon.svg", "./favicon-32x32.png", "./apple-touch-icon.png", "./icon-192.png", "./icon-512.png"];

const SHELL_CACHE = 'insight-pwa-' + SITE + '-' + VERSION;
const AUDIO_CACHE = 'insight-audio-english-v1';
const AUDIO_MAX = 300;
const NETWORK_TIMEOUT_MS = 4000;
const DATA_RE = /(?:^|\/)(?:data\.json|data\.js|stats\.js|audio_neural\.js|audio_index\.js)$/i;
const AUDIO_RE = /\/audio\/.+\.mp3$/i;
const OFFLINE_HTML = '<!doctype html><html lang="ko"><head><meta charset="utf-8">' +
  '<meta name="viewport" content="width=device-width,initial-scale=1"><title>오프라인</title>' +
  '<style>html,body{margin:0;height:100%}body{display:flex;align-items:center;justify-content:center;' +
  'background:#F2F4F6;color:#191F28;font-family:Pretendard,-apple-system,"Apple SD Gothic Neo",sans-serif;' +
  'text-align:center;padding:24px;box-sizing:border-box}div{max-width:320px;line-height:1.6;font-size:15px}' +
  'b{display:block;font-size:18px;margin-bottom:6px}</style></head><body><div><b>오프라인 상태예요</b>' +
  '한 번이라도 열어 본 화면은 오프라인에서도 볼 수 있어요. 연결이 돌아오면 새로고침해 주세요.</div></body></html>';

function indexUrl() {
  return new URL('index.html', self.registration.scope).href;
}

function stripHash(u) {
  try {
    var x = new URL(u);
    x.hash = '';
    return x.href;
  } catch (e) {
    return u;
  }
}

/* 리다이렉트된 응답은 navigation respondWith 에서 오류가 나므로 항상 복사본으로 정규화해 캐시·응답한다. */
async function normalize(res) {
  if (!res) return res;
  try {
    var body = await res.clone().blob();
    return new Response(body, { status: res.status, statusText: res.statusText, headers: res.headers });
  } catch (e) {
    return res;
  }
}

function offlineFallback(navigate) {
  if (navigate) {
    return new Response(OFFLINE_HTML, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  }
  return new Response('', { status: 503, statusText: 'offline' });
}

function fetchWithTimeout(request, ms) {
  return new Promise(function (resolve, reject) {
    var done = false;
    var ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    var timer = setTimeout(function () {
      if (done) return;
      done = true;
      if (ctrl) { try { ctrl.abort(); } catch (e) {} }
      reject(new Error('network-timeout'));
    }, ms);
    fetch(request, ctrl ? { signal: ctrl.signal } : undefined).then(function (res) {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve(res);
    }, function (err) {
      if (done) return;
      done = true;
      clearTimeout(timer);
      reject(err);
    });
  });
}

self.addEventListener('install', function (event) {
  event.waitUntil((async function () {
    try {
      var cache = await caches.open(SHELL_CACHE);
      await Promise.all(PRECACHE.map(async function (u) {
        try {
          var url = new URL(u, self.registration.scope).href;
          var res = await fetch(new Request(url, { cache: 'reload', credentials: 'same-origin' }));
          if (res && res.ok) await cache.put(url, await normalize(res));
        } catch (e) {}
      }));
    } catch (e) {}
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', function (event) {
  event.waitUntil((async function () {
    try {
      var keys = await caches.keys();
      var ownPrefix = 'insight-pwa-' + SITE + '-'; // 같은 origin 의 다른 사이트 캐시는 건드리지 않는다
      await Promise.all(keys.map(function (k) {
        // 이 사이트의 이전 버전 셸 캐시만 정리한다 (오디오 캐시는 유지)
        if (k.indexOf(ownPrefix) === 0 && k !== SHELL_CACHE) return caches.delete(k);
        return null;
      }));
    } catch (e) {}
    await self.clients.claim();
  })());
});

self.addEventListener('message', function (event) {
  var data = event.data || {};
  if (data.type === 'SKIP_WAITING') self.skipWaiting();
  if (data.type === 'CLEAR_AUDIO' && AUDIO_ENABLED) caches.delete(AUDIO_CACHE);
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;
  var url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return; // 외부 도메인(유튜브·API 등)은 가로채지 않음

  var scopePath = new URL(self.registration.scope).pathname;
  if (scopePath.charAt(scopePath.length - 1) !== '/') scopePath += '/';
  if (url.pathname.indexOf(scopePath) !== 0) return;
  var rel = url.pathname.slice(scopePath.length);
  if (ROOT_ONLY && rel.indexOf('/') !== -1) return; // 허브 SW: /sound/·/nyc/ 같은 하위 앱 요청은 패스스루

  if (AUDIO_ENABLED && AUDIO_RE.test(url.pathname)) {
    event.respondWith(handleAudio(req));
    return;
  }
  if (req.mode === 'navigate') {
    if (rel === '' || rel === 'index.html') event.respondWith(networkFirst(req, true));
    return;
  }
  if (rel === 'sw.js') return;
  if (DATA_RE.test(url.pathname)) {
    event.respondWith(networkFirst(req, false));
    return;
  }
  event.respondWith(staleWhileRevalidate(req));
});

async function networkFirst(req, navigate) {
  var cache = await caches.open(SHELL_CACHE);
  var key = navigate ? indexUrl() : stripHash(req.url);
  var fetchReq;
  try {
    fetchReq = navigate
      ? new Request(req.url, { credentials: 'same-origin', cache: 'no-store' })
      : new Request(req, { cache: 'no-store' });
  } catch (e) {
    fetchReq = req;
  }
  var res = null;
  try {
    res = await fetchWithTimeout(fetchReq.clone(), NETWORK_TIMEOUT_MS);
  } catch (e) {
    var cached = await cache.match(key);
    if (cached) return cached;
    try {
      res = await fetch(fetchReq); // 캐시도 없으면 타임아웃 없이 한 번 더 시도(첫 방문 느린 회선)
    } catch (e2) {
      return offlineFallback(navigate);
    }
  }
  if (res && res.ok) {
    var keeper = await normalize(res);
    try { await cache.put(key, keeper.clone()); } catch (e) {}
    return keeper;
  }
  var cached2 = await cache.match(key);
  if (cached2) return cached2;
  if (navigate) return offlineFallback(true);
  return res || offlineFallback(false);
}

async function staleWhileRevalidate(req) {
  var cache = await caches.open(SHELL_CACHE);
  var key = stripHash(req.url);
  var cached = await cache.match(key);
  var network = fetch(req).then(async function (res) {
    if (res && res.ok) {
      try { await cache.put(key, await normalize(res)); } catch (e) {}
    }
    return res;
  }).catch(function () { return null; });
  if (cached) return cached;
  var res = await network;
  if (res) return res;
  return new Response('', { status: 504, statusText: 'offline' });
}

/* Loom 오디오: 재생 요청 때만 캐시. Range 요청에도 전체(200)를 받아 캐시한 뒤 206 조각으로 응답한다. */
async function handleAudio(req) {
  var cache = await caches.open(AUDIO_CACHE);
  var key = stripHash(req.url);
  var rangeHeader = req.headers.get('range');
  var cached = await cache.match(key);
  if (cached) {
    try { await cache.delete(key); await cache.put(key, cached.clone()); } catch (e) {} // LRU: 최근 사용을 뒤로
    if (rangeHeader) return serveRange(cached, rangeHeader);
    return cached;
  }
  var full = null;
  try {
    full = await fetch(new Request(key, { credentials: 'same-origin' })); // Range 헤더 없는 전체 요청
  } catch (e) {
    try { return await fetch(req); } catch (e2) { return new Response('', { status: 504, statusText: 'offline' }); }
  }
  if (full && full.status === 200) {
    try {
      await cache.put(key, full.clone());
      await trimAudioCache(cache, AUDIO_MAX);
    } catch (e) {}
    var stored = await cache.match(key);
    if (stored) {
      if (rangeHeader) return serveRange(stored, rangeHeader);
      return stored;
    }
    if (rangeHeader) return serveRange(full, rangeHeader);
    return full;
  }
  if (rangeHeader) {
    try { return await fetch(req); } catch (e) { return new Response('', { status: 504, statusText: 'offline' }); }
  }
  return full;
}

async function trimAudioCache(cache, max) {
  try {
    var keys = await cache.keys();
    while (keys.length > max) {
      var oldest = keys.shift();
      await cache.delete(oldest);
    }
  } catch (e) {}
}

async function serveRange(cachedResponse, rangeHeader) {
  var m = /^bytes=(\d*)-(\d*)$/.exec(String(rangeHeader || '').trim());
  if (!m) return cachedResponse;
  var buf = await cachedResponse.arrayBuffer();
  var total = buf.byteLength;
  var start, end;
  if (m[1] === '' && m[2] !== '') {
    start = Math.max(0, total - parseInt(m[2], 10));
    end = total - 1;
  } else {
    start = parseInt(m[1], 10);
    end = (m[2] === '') ? total - 1 : Math.min(parseInt(m[2], 10), total - 1);
  }
  if (isNaN(start) || isNaN(end) || start > end || start >= total) {
    return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + total } });
  }
  var headers = new Headers(cachedResponse.headers);
  headers.set('Content-Range', 'bytes ' + start + '-' + end + '/' + total);
  headers.set('Content-Length', String(end - start + 1));
  headers.set('Accept-Ranges', 'bytes');
  return new Response(buf.slice(start, end + 1), { status: 206, statusText: 'Partial Content', headers: headers });
}
