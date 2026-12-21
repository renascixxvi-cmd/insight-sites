# 인사이트 아카이브

유튜브 인사이트 미니앱 세 개를 정적 웹사이트로 옮긴 공개 저장소입니다.
서버 없이 `index.html` + `data.json` 만으로 동작하며, GitHub Pages 로 제공됩니다.

## 사이트

랜딩: https://renascixxvi-cmd.github.io/insight-sites/  
각 사이트는 Vercel 전용 주소로도 열립니다.

| 경로 | Vercel 주소 | 사이트 | 내용 |
| --- | --- | --- | --- |
| `/` | (허브) | 랜딩 | 네 사이트로 가는 입구 |
| `/sound/` | https://sound-daniel-insight.vercel.app/ | 사운드 사운드 인사이트 | Sound Sound 다니엘의 영상·뉴스레터·도서 인사이트 카드와 단어장 |
| `/nyc/` | https://nyc-counsel-insight.vercel.app/ | 털게의 상담실 | 뉴욕털게(@newyorkcrab) 상담 카드·실천·핵심 단어 |
| `/gaenyum/` | https://gaenyum-insight.vercel.app/ | 개념쌓기 | 홍준성의 인문학·철학·정신분석 강의 카드·개념 사전·강의 타임라인 |
| `/english/` | https://english-clinic-insight.vercel.app/ | 영어 발음·단어 학습 | 단어·표현·문장 학습 카드, 발음 클리닉, Anki·PlayPhrase 링크 |

## 구조

```
index.html            랜딩 페이지
sound/index.html      사운드 사운드 인사이트 (화면)
sound/data.json       인사이트·단어장·영상 날짜/제목·최신 영상 목록
nyc/index.html        털게의 상담실 (화면)
nyc/data.json         채널·영상·카드·단어 데이터
gaenyum/index.html    개념쌓기 (화면)
gaenyum/data.json     영상·카드·개념 사전·강의 데이터
english/              영어 발음·단어 학습 (index.html·style.css·app.js·data.js·aud_*.js·img/)
```

### 사이트별 아이콘

각 사이트(`/` · `/sound/` · `/nyc/` · `/gaenyum/` · `/english/`) 폴더에는 전용 아이콘 파일이 함께 있습니다.

```
favicon.svg            벡터 파비콘 (둥근 배지)
favicon-32x32.png      탭용 32px PNG
apple-touch-icon.png   iOS 홈 화면용 180px PNG (꽉 찬 배경)
icon-192.png           PWA 매니페스트 192px
icon-512.png           PWA 매니페스트 512px
manifest.webmanifest   웹 앱 매니페스트 (이름·테마색·아이콘)
```

- 각 사이트의 `index.html` 은 페이지가 열릴 때 같은 폴더의 `data.json` 을 불러와 그립니다.
- 저장·메모·시청 완료 표시는 브라우저의 `localStorage` 에만 저장됩니다. 서버로 전송되지 않습니다.

## 업데이트

원본 미니앱에 새 내용이 쌓이면 `data.json` 을 다시 만들어 이 저장소에 반영합니다.
사이트의 `index.html` 을 고칠 필요 없이 `data.json` 만 갱신됩니다.

GitHub Pages 설정: **Settings → Pages → Build and deployment → Source: Deploy from a branch → Branch: `main` / `/ (root)` → Save**
