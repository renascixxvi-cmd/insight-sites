# Sight

유튜브·매체 인사이트 미니앱 네 개를 모은 허브 **Sight**와, 단독 주소로 제공되는 영어 학습 앱 **Loom**을 정적 웹사이트로 옮긴 공개 저장소입니다.
서버 없이 `index.html` + 데이터만으로 동작하며, GitHub Pages 로 제공되고, 홈 화면에 설치하는 PWA 웹앱으로도 쓸 수 있습니다.

## 사이트

랜딩(Sight): https://renascixxvi-cmd.github.io/insight-sites/  
허브 카드에는 아래 네 사이트가 표시됩니다. 앞의 세 사이트는 Vercel 전용 주소로도 열립니다.

| 경로 | Vercel 주소 | 사이트 | 내용 |
| --- | --- | --- | --- |
| `/` | (허브) | Sight | 네 사이트로 가는 입구 |
| `/sound/` | https://sound-daniel-insight.vercel.app/ | 사운드 사운드 인사이트 | Sound Sound 다니엘의 영상·뉴스레터·도서 인사이트 카드와 단어장 |
| `/nyc/` | https://nyc-counsel-insight.vercel.app/ | 털게의 상담실 | 뉴욕털게(@newyorkcrab) 상담 카드·실천·핵심 단어 |
| `/gaenyum/` | https://gaenyum-insight.vercel.app/ | 개념쌓기 | 홍준성의 인문학·철학·정신분석 강의 카드·개념 사전·강의 타임라인 |
| `/outstanding/` | (GitHub Pages) | 아웃스탠딩 인사이트 | 아웃스탠딩 테크·비즈니스 기사를 쉽게 풀어 읽기와 30초 스캔으로 정리한 기사 인사이트 |

허브 카드에는 넣지 않은 **Loom**은 `/english/`(https://renascixxvi-cmd.github.io/insight-sites/english/ · https://english-clinic-insight.vercel.app/)에서 단독으로 계속 열고 홈 화면에 설치할 수 있습니다.

## 구조

```
index.html            랜딩 페이지
manifest.webmanifest  허브 PWA 매니페스트
sw.js                 허브 서비스 워커 (앱 셸 캐시)
sound/index.html      사운드 사운드 인사이트 (화면)
sound/data.json       인사이트·단어장·영상 날짜/제목·최신 영상 목록
sound/sw.js           사운드 사운드 서비스 워커
nyc/index.html        털게의 상담실 (화면)
nyc/data.json         채널·영상·카드·단어 데이터
gaenyum/index.html    개념쌓기 (화면)
gaenyum/data.json     영상·카드·개념 사전·강의 데이터
english/              Loom (허브 카드 없이 /english/ 단독 — index.html·style.css·app.js·data.js·aud_*.js·img/·audio/·sw.js)
outstanding/index.html 아웃스탠딩 인사이트 (단일 HTML, img/ 인포그래픽)
```

### 사이트별 아이콘

각 사이트(`/` · `/sound/` · `/nyc/` · `/gaenyum/` · `/english/` · `/outstanding/`) 폴더에는 전용 아이콘 파일이 함께 있습니다.

```
favicon.svg            벡터 파비콘 (둥근 배지)
favicon-32x32.png      탭용 32px PNG
apple-touch-icon.png   iOS 홈 화면용 180px PNG (꽉 찬 배경)
icon-192.png           PWA 매니페스트 192px (purpose any)
icon-512.png           PWA 매니페스트 512px (purpose any)
icon-maskable-192.png  PWA 매니페스트 192px (purpose maskable, 안전 영역 축소)
icon-maskable-512.png  PWA 매니페스트 512px (purpose maskable, 안전 영역 축소)
manifest.webmanifest   웹 앱 매니페스트 (이름·설명·테마색·아이콘)
sw.js                  서비스 워커
```

### PWA (홈 화면에 설치)

- 허브(**Sight**, `/`)의 **앱으로 설치하기** 배너로 홈 화면에 추가할 수 있습니다(Chrome·삼성 인터넷·Edge 는 설치 창, iOS 사파리는 공유 → 홈 화면에 추가 안내).
- 서비스 워커 캐시 전략: HTML·데이터(`data.json`·`data.js`·`stats.js`·`audio_neural.js`)는 **Network-First**(4초 타임아웃 후 캐시 폴백), 정적 JS·CSS·아이콘은 **Stale-While-Revalidate**, Loom 발음 오디오(`/english/audio/*.mp3`)는 재생한 것만 **Cache-First**(최근 300개 상한). 오디오 전체를 미리 받아 두지 않습니다.
- 새 내용은 온라인일 때 자동으로 최신본을 받고, 지하철처럼 오프라인이 되어도 마지막으로 본 내용이 열립니다.
- 각 사이트의 `index.html` 은 페이지가 열릴 때 같은 폴더의 `data.json` 을 불러와 그립니다.
- 저장·메모·시청 완료 표시는 브라우저의 `localStorage` 에만 저장됩니다. 서버로 전송되지 않습니다.

## 업데이트

원본 미니앱에 새 내용이 쌓이면 `data.json` 을 다시 만들어 이 저장소에 반영합니다.
사이트의 `index.html` 을 고칠 필요 없이 `data.json` 만 갱신됩니다.

GitHub Pages 설정: **Settings → Pages → Build and deployment → Source: Deploy from a branch → Branch: `main` / `/ (root)` → Save**
