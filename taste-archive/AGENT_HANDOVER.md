# 취향 아카이브 — AI 에이전트 연동 인수인계서 (피클 / 외부 에이전트용)

작성: 2026-12-26 · 대상: 피클(Pickle) 및 JUNHEE의 취향 아카이브에 데이터를 적재하는 모든 AI 에이전트

이 문서 하나만 읽고 바로 임포터(밀리의 서재, 왓차피디아, 무신사, 유튜브 뮤직, 링크 인박스 등)를 연결할 수 있습니다.

---

## 1. 핵심 원칙 (절대 규칙)

1. **에이전트는 `candidate`(후보)로만 넣습니다.**
   - 임포트되었다고 JUNHEE의 확정 취향이 아닙니다.
   - 서버(`taste-import`)가 강제로 `state = 'candidate'`로 저장하며, 최종 확정(`confirmed`)과 보관(`archived`)은 오직 JUNHEE가 웹 인박스에서 직접 결정합니다.
2. **에이전트 삭제 금지 & 확정 덮어쓰기 금지.**
   - 동일한 `(source, external_id)` 항목이 이미 `confirmed` 또는 `archived` 상태라면 서버가 자동으로 `skipped` 처리해 JUNHEE의 결정을 보존합니다.
   - 아직 `candidate` 상태인 동일 항목만 최신 메타데이터로 업데이트됩니다.
3. **비밀 키를 코드/저장소에 커밋하지 마세요.**
   - 에이전트 키(`ta_agent_...`)는 환경 변수(`TASTE_AGENT_KEY`)로만 주입하세요.

---

## 2. 엔드포인트 & 인증

- **임포트 엔드포인트 (단일 진입점)**
  ```
  POST https://ynelintrgvgrgdisbmfe.supabase.co/functions/v1/taste-import
  ```
- **인증 헤더** (둘 중 하나 사용)
  ```
  x-api-key: <TASTE_AGENT_KEY>
  ```
  또는
  ```
  Authorization: Bearer <TASTE_AGENT_KEY>
  ```
- **공개 읽기 (확정된 취향 조회용, 다른 AI가 JUNHEE 취향을 참고할 때)**
  ```
  GET https://ynelintrgvgrgdisbmfe.supabase.co/rest/v1/items?select=*&state=eq.confirmed&order=created_at.asc
  apikey: sb_publishable_9F1lsVAVx6K3kwV1uj5FVQ_lwChorA5
  ```
  - RLS로 보호되어 `state = 'confirmed'` 행만 반환됩니다.

---

## 3. 사용 모드 2가지

### 모드 A — 링크 던지기 (단건 URL 자동 파싱)
URL만 던지면 서버가 OpenGraph 메타태그(제목·이미지·설명)와 도메인 기반 카테고리·`source`·`external_id`를 자동 추출해 `candidate`로 저장합니다.

```bash
curl -X POST "https://ynelintrgvgrgdisbmfe.supabase.co/functions/v1/taste-import" \
  -H "Content-Type: application/json" \
  -H "x-api-key: $TASTE_AGENT_KEY" \
  -d '{
    "url": "https://www.musinsa.com/products/2815343",
    "why": "굵직한 케이블 짜임 크림 니트",
    "tags": ["니트", "크림"],
    "imported_by": "pickle"
  }'
```

### 모드 B — 구조화 단건 / 대량 배치 임포트 (밀리의 서재 · 왓차피디아용, 1회 최대 100건)
피클처럼 외부 서비스에서 목록을 긁어올 때는 `items` 배열로 한 번에 보냅니다.

```bash
curl -X POST "https://ynelintrgvgrgdisbmfe.supabase.co/functions/v1/taste-import" \
  -H "Content-Type: application/json" \
  -H "x-api-key: $TASTE_AGENT_KEY" \
  -d '{
    "source": "millie",
    "imported_by": "pickle",
    "items": [
      {
        "category": "book",
        "title": "싯다르타",
        "creator": "헤르만 헤세",
        "year": 2002,
        "status": "experienced",
        "why": "밀리의 서재 완독 도서",
        "tags": ["소설", "고전"],
        "image_url": "https://contents.kyobobook.co.kr/sih/fit-in/400x0/pdt/addt/9788937460586_01.jpg",
        "source_url": "https://www.millie.co.kr/v3/bookDetail/123456",
        "external_id": "123456",
        "metadata": {
          "publisher": "민음사",
          "reading_progress": 100,
          "highlights": ["강물은 어디에나 동시에 존재한다."]
        }
      }
    ]
  }'
```

**응답 예시**
```json
{
  "ok": true,
  "inserted": 1,
  "updated": 0,
  "skipped": 0,
  "errors": [],
  "items": [{ "id": 1, "state": "candidate", "title": "싯다르타", "..." : "..." }]
}
```

---

## 4. 필드 명세 (`public.items`)

| 필드 | 필수 | 허용값 / 설명 |
| --- | :---: | --- |
| `category` | **필수** | `book` · `film` · `music` · `fashion` · `furniture` 중 하나 |
| `title` | **필수** | 작품명 / 상품명 |
| `creator` | 권장 | 저자(도서) · 감독(영화) · 아티스트(음악) · 브랜드(패션) · 디자이너(가구) |
| `year` | 선택 | 정수 연도 (`1000`~`2100`) |
| `status` | 선택 | `owned`(소장) · `experienced`(경험함) · `wish`(위시) · `reference`(레퍼런스, 기본값) |
| `why` | 선택 | 왜 좋았는지 / 인상 깊었던 한 줄 |
| `tags` | 선택 | 문자열 배열 `["미니멀", "울"]` (카테고리 횡단 검색용) |
| `image_url` | 권장 | 대표 커버 / 상품 사진 URL (고해상도) |
| `source` | **강력 권장** | 출처 서비스 코드 (`millie`, `watcha`, `musinsa`, `youtube_music`, `link_inbox` 등) |
| `external_id` | **강력 권장** | 출처 서비스 내 고유 ID (`source + external_id`로 중복 방지) |
| `source_url` | 선택 | 원본 페이지 링크 |
| `imported_by` | 권장 | 임포트한 에이전트 이름 (`pickle`, `antigravity`, `link-inbox` 등) |
| `front_image_url` | 패션 3D | 배경 제거된 정면 투명 누끼 URL (`.webp`/`.png`) |
| `back_image_url` | 패션 3D | 배경 제거된 후면 투명 누끼 URL (앞면과 1:1 크기 정렬) |
| `form` | 패션/가구 | **패션 표준**: `outer` · `top` · `bottom` · `bag` · `cap` · `shoes` (비워두면 앱이 제목·카테고리로 자동 추론) / **가구**: `chair` · `table` · `lamp` |
| `metadata` | 선택 | 자유 JSONB (출판사, 페이지, 밑줄 문장, 러닝타임, 별점, 실측 치수, `.glb` URL 등) |

---

## 5. 카테고리별 추천 임포트 규격

- **도서 (`source: "millie"` 또는 `"yes24"`)**: `external_id`에 밀리/YES24 도서 ID, `status`는 완독이면 `experienced` / 담기면 `wish`, `metadata`에 `publisher`, `pages`, `highlights[]`. **실제 책등(연도별 책장 + 3D 선반)과 뒷표지**를 보여주기 위해 YES24 종이책 상품 ID(`yes24_goods_id`)를 찾아 `metadata.spine_url: https://image.yes24.com/goods/{id}/SIDE/XL`, `metadata.back_url: https://image.yes24.com/goods/{id}/BACK/XL`, 실측 판형 `width_mm` · `height_mm` · `thickness_mm`를 함께 넣어 주세요 (`taste-import`에 YES24 URL을 던지면 자동 추출되며, 이미 확정된 도서도 같은 `source + external_id`로 재전송하면 `state`를 건드리지 않고 `metadata`만 안전하게 보강됩니다).
- **영화 (`source: "watcha"` 등)**: `external_id`에 왓챠피디아 콘텐츠 코드(`mYdE9md` 등), `creator`에 감독명, `year`에 개봉 연도, `metadata`에 `synopsis`(작품 소개/줄거리), `runtime_min`(러닝타임 분), `genres`(장르 배열), `country`(국가), `cast`(주요 출연진 배열), `avg_rating`(평균 별점), `my_rating`/`my_comment`(내 별점·코멘트)를 함께 넣어 주세요. 이미 확정(`confirmed`)된 영화도 같은 `source + external_id`로 재전송하면 `state`와 개인 메모를 건드리지 않고 누락된 감독·연도·`metadata`(줄거리/정보)만 안전하게 보강됩니다.
- **패션 (`source: "musinsa"` 등)**:
  - `form`에 표준 실루엣 코드(`outer` 아우터/패딩/자켓/코트 · `top` 셔츠/니트/가디건/후디 · `bottom` 바지/데님/팬츠 · `bag` 가방 · `cap` 모자/볼캡 · `shoes` 신발)를 명시하면 가장 정확한 비율과 클립 위치로 걸립니다 (`null`로 넣어도 앱이 `title`/`metadata.item_type`/`metadata.musinsa_category`로 자동 추론).
  - 3D 입체 렌더링을 위해 배경 제거된 투명 `.webp`(권장 768px)를 `front_image_url` / `back_image_url`에 넣고, **정면·후면은 동일 캔버스 크기 + 1:1 실루엣 정렬 + 상하좌우 불필요한 투명 여백 최소화(타이트 크롭)**를 권장합니다. (원본 상품 사진은 `image_url`에 유지, `back_image_url`이 없으면 `null` 가능.)
- **가구**: 브랜드 공식 `.glb`/`.gltf` 모델 URL이 있으면 `metadata.model_url`에 기록, 사진은 45° 대각선(3/4 뷰) 단독 스튜디오 컷 권장.

---

## 6. 키 관리 & 신규 에이전트 키 발급 (JUNHEE용)

- 키는 `public.taste_api_keys` 테이블에 **SHA-256 해시만 저장**됩니다 (평문 미저장).
- 피클 등 새 에이전트 전용 키를 별도로 발급하거나 폐기하려면 Supabase SQL Editor에서 실행합니다:
  ```sql
  -- 새 에이전트 키 발급 (평문 키는 에이전트 환경변수에만 보관)
  insert into public.taste_api_keys (role, label, key_hash)
  values ('agent', 'pickle', encode(digest('여기에_새_평문_키', 'sha256'), 'hex'));

  -- 특정 키 비활성화
  update public.taste_api_keys set active = false where label = 'pickle';
  ```
