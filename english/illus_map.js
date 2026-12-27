/* Loom Style B 미니멀 일러스트 매핑 (2026-12-28)
   - 키: 표제어 소문자(trim) · 값: index.html 기준 상대 경로(피클 미니앱 오프라인 번들·GitHub Pages 공통)
   - 새 일러스트가 생기면 images/illus/ 에 {word}.webp 로 넣고 여기 한 줄만 추가하면 카드에 자동 표시된다.
     (예: style_b_bulk/ 이미지 → work/english-app/build/images/illus/ 복사 후 "word": "images/illus/<word>.webp" 처럼 한 줄 추가)
   - app.js 의 illusOf(it) 가 (it.t || it.text || it.word).trim().toLowerCase() 로 찾는다. */
window.EN_ILLUS = {
  "anchor": "images/illus/anchor.webp",
  "bottleneck": "images/illus/bottleneck.webp",
  "erode": "images/illus/erode.webp",
  "expose": "images/illus/expose.webp",
  "impediment": "images/illus/impediment.webp",
  "leverage": "images/illus/leverage.webp",
  "momentum": "images/illus/momentum.webp",
  "nuance": "images/illus/nuance.webp",
  "skeletal": "images/illus/skeletal.webp",
  "threshold": "images/illus/threshold.webp",
};
