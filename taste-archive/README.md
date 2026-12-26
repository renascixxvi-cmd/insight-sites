# 취향 아카이브 (Taste Archive)

도서·영화·음악·패션·가구를 모아두고 다시 꺼내보는 개인 취향 아카이브.
어두운 방 전경에서 오브젝트를 누르면 카테고리 선반으로 줌인되고,
선반에서는 책등·포스터·LP를 밀어서 넘기다 가운데 항목을 눌러 꺼내 봅니다.

## 구조

- **GitHub = 코드 + 배포.** 이 저장소에 푸시하면 GitHub Pages로 자동 배포됩니다.
- **Supabase = 원본 DB (다음 단계).** 항목 데이터, 로그인, 이미지 저장,
  다른 AI 에이전트가 넣고 꺼내는 입구는 Supabase가 담당합니다.
  지금은 `data.js`의 예시 30개(도서 10 · 영화 10 · 음악 10)로 동작합니다.

빌드 단계가 없는 정적 사이트입니다. 외부 의존성은 커버 이미지 URL뿐입니다.

## 파일

| 파일 | 역할 |
| --- | --- |
| `index.html` | 방(SVG) · 선반 · 상세 화면 구조 |
| `styles.css` | 가로 전체화면, 모션, 오버레이 |
| `app.js` | 방 줌인, 선반 관성 스와이프, 상세 전환, Supabase 연결 지점 |
| `data.js` | 예시 데이터 (Supabase 연결 전까지 사용) |
| `.github/workflows/pages.yml` | `main` 푸시 시 GitHub Pages 배포 |

## 배포

1. 이 폴더를 새 GitHub 저장소 루트에 푸시합니다.
2. 저장소 **Settings → Pages → Build and deployment → Source**를
   **GitHub Actions**로 설정합니다.
3. `main`에 푸시할 때마다 자동으로 배포됩니다.

## Supabase 연결 (다음 단계)

1. Supabase 프로젝트에 `items` 테이블을 만듭니다.
   (`category, title, creator, year, status, why, tags, source, image_url, state, external_id, created_at`)
2. Row Level Security를 켜고, 공개 읽기는 `state = 'confirmed'`만 허용합니다.
3. `app.js` 상단 `CONFIG`에 프로젝트 URL과 **anon key**를 넣습니다.
   - anon key는 RLS로 보호되는 공개 키입니다.
   - **service-role key 같은 비밀 키는 절대 이 저장소에 넣지 마세요.**
4. `CONFIG`가 비어 있으면 `data.js` 예시 데이터로 폴백합니다.

에이전트 임포트는 Supabase 쪽 입구(전용 API/Edge Function)로 받고,
출처·에이전트·외부 ID를 기록해 `source + external_id`로 중복을 막으며,
들어온 항목은 후보(`candidate`)로 쌓였다가 확정(`confirmed`)된 것만 진열됩니다.
