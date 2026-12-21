/* 잉클English Clinic by Julie Song 발음 클리닉 데이터 (v1)
   - 채널 전수 조사: 일반 영상 30 + Shorts 6 + 라이브 2 + 재생목록 30개(고유 영상 126편)
   - 모음·자음 항목은 영상 제목·챕터(설명란)·자동 자막(ASR)·표준 미국 영어 음성학을 대조해 정리
   - 각 항목의 src[].v 는 출처 영상 ID, ts 는 영상 내 시작 시각(초) */
window.CLINIC = {
 "channel": {
  "name": "잉클English Clinic by Julie Song",
  "handle": "@englishclinic_byjuliesong",
  "url": "https://www.youtube.com/@englishclinic_byjuliesong",
  "about": "컬럼비아대 Speech-Language Pathology 석사 · ASHA 인증 언어치료사(CCC-SLP) Julie Song이 운영하는 영어 발성·발음 교정 채널. '트렌드가 아닌 과학적으로 검증된 방법'을 표방하며 모음 12개 훈련(영발트)과 자음 Masterclass(R 등)를 체계적으로 제공한다.",
  "survey": {
   "videoTab": 30,
   "shorts": 6,
   "streams": 2,
   "playlists": 30,
   "uniqueVideos": 126,
   "series": [
    {
     "name": "영어 모음 1–10 + ASMR 4편",
     "n": 14
    },
    {
     "name": "영발트(12 모음 구강 근육 훈련) 1–14",
     "n": 14
    },
    {
     "name": "영어 자음 1–26 (R Masterclass 9편 포함)",
     "n": 26
    },
    {
     "name": "각종 영어 단어 1–22",
     "n": 22
    },
    {
     "name": "영어 발음 교정 노하우·발성·억양·강세·리듬·연음",
     "n": 33
    },
    {
     "name": "구독자 발음 분석 1–8 · 실전 회화 · Shorts · 라이브 등",
     "n": 17
    }
   ],
   "note": "유튜브 '동영상' 탭에는 최근 30편만 노출되어 있어, 재생목록 30개(고급/중급/초급 잉클 공부 순서 85편씩 포함)를 모두 펼쳐 고유 영상 126편을 전수 확인했다. 2026-12-21 조회 기준."
  }
 },
 "principles": [
  {
   "t": "모음은 '입안 동굴'의 울림",
   "d": "자음은 입술·이빨·혀끝으로 막거나 터뜨리지만, 모음은 입안 공간에서 공명을 만드는 소리다. 그래서 턱(개폐)과 혀(앞뒤·높낮이)가 모음을 결정한다."
  },
  {
   "t": "턱 → 혀 순서로 교정",
   "d": "턱을 조금 여닫는 것만으로 모음이 정확해지는 경우가 많다. 모음 사각도(front·central·back × high·mid·low)는 결국 혀의 위치 지도이고, 혀가 높으면 턱이 닫히고(closed) 낮으면 열린다(open)."
  },
  {
   "t": "혀 위치는 '숨쉬기 테스트'로 확인",
   "d": "목표 모음을 만든 자세 그대로 입으로 살짝 숨을 들이마셔 보자. 찬 바람이 혀의 어디에서 느껴지는지로 혀가 맞는 위치에 있는지 스스로 피드백할 수 있다. (영어 모음-2)"
  },
  {
   "t": "목구멍은 열고, 울림은 아래로",
   "d": "영어 발성의 3요소: ① 360도 목구멍 열기 ② 가슴 발성 위치(Vocal Placement) ③ 구강 공명(Oral Resonance). 힘을 과하게 조여 'ㅡ/ㅜ'처럼 비음·경직 소리를 내면 부자연스럽고 성대에도 나쁘다."
  },
  {
   "t": "단어 → 구 → 문장 → 문단 → 일반화",
   "d": "모든 강의가 Word → Phrase → Sentence → Paragraph → Carryover & Generalization 순서다. 소리의 차이를 '듣는' 단계(Minimal Pair)를 먼저 거치는 것이 잉클의 특징."
  }
 ],
 "vowels": [
  {
   "id": "v-i",
   "sym": "/i/",
   "alias": "long ee",
   "ko": "길게 '이'",
   "grp": "전설·고모음 (front high)",
   "jaw": "거의 닫힘(closed)",
   "lips": "입꼬리를 옆으로 당겨 미소처럼",
   "tongue": "혀 앞쪽을 입천장 가까이 높게, 긴장 유지",
   "how": "혀 앞쪽(front)을 입천장에 가깝게 올리고 입꼬리를 옆으로 당긴다. 소리에 힘(긴장)이 있고 길다. 목구멍은 열어 둔 채 울림을 낸다.",
   "diff": "한국어 '이'는 혀가 앞에서 짧게 끝나지만, 영어 /i/는 혀를 더 높이·더 오래(긴장) 유지하고 입을 옆으로 더 당긴다. 그래서 eat가 it처럼 들리지 않는다.",
   "contrast": "seat ↔ sit · eat ↔ it · heat ↔ hit · feel ↔ fill · beach ↔ bitch",
   "tip": "손가락 하나로 혀 높이를 표시해 거울로 확인. '이'보다 턱을 살짝 덜 내리고 입꼬리는 옆으로. 단어 끝까지 긴장을 유지한다. (영어 모음-1)",
   "words": [
    "seat",
    "eat",
    "heat",
    "bean",
    "beach",
    "feet",
    "sheep",
    "leave"
   ],
   "phrases": [
    "Please take a seat.",
    "I eat beans every morning.",
    "It's a beach scene."
   ],
   "src": [
    {
     "v": "W6FC5wuI_U0",
     "ts": 185,
     "label": "영어 모음-1 /ɪ/, /i/, /이/ 구별"
    },
    {
     "v": "5mtELHTatI8",
     "ts": 0,
     "label": "영발트10 모음 8 bean"
    },
    {
     "v": "SqMm_j6CAfk",
     "ts": 214,
     "label": "영어 모음-10 종합 (IPA·공명)"
    }
   ],
   "img": {
    "src": "img/ph_v-i.webp",
    "k": "cap",
    "v": "SqMm_j6CAfk",
    "ts": 222,
    "by": "잉클 [영어 모음-10] 화면 캡처 · 3:42"
   }
  },
  {
   "id": "v-ih",
   "sym": "/ɪ/",
   "alias": "short i",
   "ko": "짧고 가벼운 '이'",
   "grp": "전설·근고모음 (front high-mid, lax)",
   "jaw": "/i/보다 아주 미세하게 더 열림",
   "lips": "옆으로 당기되 힘을 뺌",
   "tongue": "혀 앞쪽을 /i/보다 살짝 낮추고 이완",
   "how": "혀 앞쪽을 /i/보다 살짝 낮추고 힘을 완전히 뺀다. 턱은 /i/보다 미묘하게 더 내리고 소리는 짧게 끊는다.",
   "diff": "한국인은 /ɪ/를 '이'로만 발음해 /i/와 구별하지 못한다. 둘 다 '이'처럼 들리지만 /ɪ/는 턱이 아주 조금 더 열리고 혀에 힘이 없으며 짧다.",
   "contrast": "sit ↔ seat · hit ↔ heat · it ↔ eat · fill ↔ feel · this ↔ these",
   "tip": "'김치'의 '이'보다 조금 더 열린 느낌. 턱을 살짝 내리고 혀 중간을 떨어뜨리듯. 최소대립쌍부터 듣기(Minimal Pair)로 구별력을 먼저 기른다. (영어 모음-1, 영발트11)",
   "words": [
    "sit",
    "hit",
    "it",
    "fish",
    "live",
    "fill",
    "this",
    "with",
    "pumpkin"
   ],
   "phrases": [
    "Sit down and eat it.",
    "This seat is free.",
    "It is a big fish."
   ],
   "src": [
    {
     "v": "W6FC5wuI_U0",
     "ts": 344,
     "label": "영어 모음-1 [i] vs [이]"
    },
    {
     "v": "t8A2ddeQfKk",
     "ts": 0,
     "label": "영발트11 모음 9 pumpkin"
    },
    {
     "v": "SqMm_j6CAfk",
     "ts": 397,
     "label": "영어 모음-10 /ɪ/"
    }
   ],
   "img": {
    "src": "img/ph_v-ih.webp",
    "k": "cap",
    "v": "SqMm_j6CAfk",
    "ts": 410,
    "by": "잉클 [영어 모음-10] 화면 캡처 · 6:50"
   }
  },
  {
   "id": "v-e",
   "sym": "/ɛ/",
   "alias": "short e",
   "ko": "'에'에 가까운 소리",
   "grp": "전설·중모음 (front mid)",
   "jaw": "/æ/보다 덜 열림(중간)",
   "lips": "중립, 거의 편평",
   "tongue": "혀 앞쪽이 윗니 뒤 가까이 중간 높이에 올라와 있는 자세",
   "how": "혀 앞쪽을 윗니 뒤 가까이, 중간 높이에 둔다. 턱을 살짝 내리고 입술은 힘을 빼고 편평하게. 숨을 입으로 살짝 들이마시면 바람이 입 앞에서 중간쯤까지 느껴진다.",
   "diff": "한국어 '에'와 가깝지만 턱을 조금 더 열고, '애'까지 과하게 열지 않는다. '에'와 '애' 사이라기보다 '에'보다 살짝 열린 중간 소리.",
   "contrast": "bed ↔ bad · pen ↔ pan · men ↔ man · end ↔ and · said ↔ sad",
   "tip": "'에' 소리에서 벗어나지 못하면 턱을 살짝 내리고 혀 중간을 내려 '에'와 '애' 사이 중간지점을 만든다. 렉스(lax) 모음이니 목을 조이지 말 것. (영어 모음-2, 영발트9)",
   "words": [
    "bed",
    "end",
    "lemon",
    "again",
    "pen",
    "red",
    "ten",
    "friend"
   ],
   "phrases": [
    "It's the end of the lemon.",
    "Again, say it again.",
    "Ten red pens."
   ],
   "src": [
    {
     "v": "9NOU8KH_7Nc",
     "ts": 217,
     "label": "영어 모음-2 /ɛ/ vs /æ/ 원리"
    },
    {
     "v": "1BQniySfF4w",
     "ts": 0,
     "label": "영발트9 모음 7 lemon"
    },
    {
     "v": "0D3f19Obxjo",
     "ts": 0,
     "label": "영어 모음-7 ASMR.2"
    }
   ],
   "img": {
    "src": "img/ph_v-e.webp",
    "k": "cap",
    "v": "SqMm_j6CAfk",
    "ts": 505,
    "by": "잉클 [영어 모음-10] 화면 캡처 · 8:25"
   }
  },
  {
   "id": "v-ae",
   "sym": "/æ/",
   "alias": "short a",
   "ko": "'애'보다 열린 '아/애'",
   "grp": "전설·저모음 (front low)",
   "jaw": "조금 더 크게 열림(open)",
   "lips": "편평, 그대로",
   "tongue": "혀 앞쪽을 윗니에서 떨어뜨려 아래로; 혀 뒤쪽은 살짝 볼록(언덕 모양)",
   "how": "혀 앞쪽을 윗니에서 완전히 떨어뜨려 아래로 내리고, 혀 뒤쪽은 살짝 볼록하게. 턱을 조금 더 내려 입을 연다. 숨 들이마시면 바람이 앞쪽에서 뒤쪽까지 타고 올라가는 느낌.",
   "diff": "한국어 '애'보다 더 열린 소리. '아'처럼 혀 전체를 내리는 것이 아니라 앞쪽 혀만 먼저 내려간다(뒤는 low가 아님). '배드'가 아니라 '밷'에 가까운 '사과를 문 모음'.",
   "contrast": "bad ↔ bed · apple ↔ — · happy ↔ — · cat ↔ cut(사투리)",
   "tip": "'사과를 한 입 크게 문 모음'. 처음에는 혓바닥을 그냥 조금 떨어뜨린다고 생각해도 좋다. 턱도 같이 내려가고 입술은 크게 바뀌지 않는다. (영어 모음-2, 영발트8)",
   "words": [
    "bad",
    "apple",
    "happy",
    "cat",
    "bag",
    "map",
    "hand",
    "can"
   ],
   "phrases": [
    "The apple is bad.",
    "Happy hands, happy face.",
    "Catch the black cat."
   ],
   "src": [
    {
     "v": "9NOU8KH_7Nc",
     "ts": 427,
     "label": "영어 모음-2 /æ/ 혀 위치"
    },
    {
     "v": "DJoKcPWHfQ8",
     "ts": 0,
     "label": "영발트8 모음 6 apple"
    },
    {
     "v": "0D3f19Obxjo",
     "ts": 0,
     "label": "영어 모음-7 ASMR.2"
    }
   ],
   "img": {
    "src": "img/ph_v-ae.webp",
    "k": "cap",
    "v": "SqMm_j6CAfk",
    "ts": 569,
    "by": "잉클 [영어 모음-10] 화면 캡처 · 9:29"
   }
  },
  {
   "id": "v-aa",
   "sym": "/ɑ/",
   "alias": "ah",
   "ko": "크게 여는 '아~'",
   "grp": "후설·저모음 (back low)",
   "jaw": "크게 내려 열림",
   "lips": "입을 위아래로 크게",
   "tongue": "혀를 뒤로 당겨 낮게; 목구멍을 열어 울림",
   "how": "입을 크고 위아래로 열고 혀를 뒤로 당겨 낮춘다. 목구멍을 열어 바리톤처럼 'ah~~~' 울림을 만든다. '영어 발성의 문을 열어주는 소리'.",
   "diff": "한국어 '아'보다 목구멍 쪽이 더 열리고 어둡게 울린다. 철자 'o'가 있는 단어(avocado, tall, long)에서도 이 소리가 난다.",
   "contrast": "hot ↔ hut(/ʌ/) · cop ↔ cup · cot ↔ caught(지역차)",
   "tip": "바리톤처럼 'ah~~~' 목을 열고 소리를 뒤·아래에 둔다. /ʌ/와 섞지 않도록 혀 위치(뒤 vs 중앙)를 구분. (영발트3 모음 1)",
   "words": [
    "avocado",
    "tall",
    "long",
    "hot",
    "father",
    "car",
    "clock",
    "stop"
   ],
   "phrases": [
    "Avocado and hot coffee.",
    "It's a long, long walk."
   ],
   "src": [
    {
     "v": "UW7ah0k7Rl8",
     "ts": 0,
     "label": "영발트3 모음 1 avocado, tall, long"
    },
    {
     "v": "dRDELeSH2hs",
     "ts": 491,
     "label": "영어 모음-5 'o'가 /ɑ/로 날 때"
    },
    {
     "v": "SqMm_j6CAfk",
     "ts": 904,
     "label": "영어 모음-10 /ɑ/"
    }
   ],
   "img": {
    "src": "img/ph_v-aa.webp",
    "k": "cap",
    "v": "SqMm_j6CAfk",
    "ts": 908,
    "by": "잉클 [영어 모음-10] 화면 캡처 · 15:08"
   }
  },
  {
   "id": "v-aw",
   "sym": "/ɔ/",
   "alias": "aw",
   "ko": "입술 오므린 '어/오'",
   "grp": "후설·중저모음 (back mid-low)",
   "jaw": "중간~열림",
   "lips": "살짝 오므려 둥글게",
   "tongue": "혀 뒤쪽이 올라가 목구멍 통로가 좁아지며 울림",
   "how": "혀 뒤쪽을 중간 높이로 올리고 입술을 살짝 동그랗게 모은다. /oʊ/보다 입을 크게 벌리고 소리를 '어~오' 사이로 길게.",
   "diff": "한국어 '오'와 달리 입술을 크게 내밀지 않고, /oʊ/와 달리 소리가 미끄러지지(이중모음) 않는다.",
   "contrast": "saw ↔ so · law ↔ low · caught ↔ coat · tall ↔ toll",
   "tip": "'aw'는 입술을 동그랗게 모으는 느낌. 'wanted'가 '원티드'가 아닌 이유도 이 계열 소리와 입술 움직임 때문. (영어 모음-4)",
   "words": [
    "saw",
    "law",
    "tall",
    "long",
    "call",
    "four",
    "thought",
    "bought"
   ],
   "phrases": [
    "I saw a tall law clerk.",
    "Call me long before four."
   ],
   "src": [
    {
     "v": "sESvGi8N4B8",
     "ts": 372,
     "label": "영어 모음-4 /ɔ/ Tip"
    },
    {
     "v": "SqMm_j6CAfk",
     "ts": 810,
     "label": "영어 모음-10 /ɔ/"
    }
   ],
   "img": {
    "src": "img/ph_v-aw.webp",
    "k": "cap",
    "v": "SqMm_j6CAfk",
    "ts": 818,
    "by": "잉클 [영어 모음-10] 화면 캡처 · 13:38"
   }
  },
  {
   "id": "v-uh",
   "sym": "/ʌ/",
   "alias": "uh",
   "ko": "짧은 '어'",
   "grp": "중설·중저모음 (central mid-low)",
   "jaw": "살짝 열림",
   "lips": "편안히 중립",
   "tongue": "혀를 중앙에 두고 전체적으로 낮게; 짧고 relaxed",
   "how": "혀를 중앙에 두고 입을 살짝 연다. 입술은 편안하게. 짧고 이완된 소리이며 '입 안이 얼얼한 듯'한 느낌.",
   "diff": "한국어 '어'와 비슷하지만 더 짧고 입의 중심에서 난다. '마더'처럼 '아'로 발음하지 않는다.",
   "contrast": "cup ↔ cop · bud ↔ bod · hut ↔ hot · mother ↔ —",
   "tip": "'입 안이 얼얼한 듯'한 발성 팁. 철자 'o'가 /ʌ/로 나는 단어(onion, other, mother)에 주의. (영발트4 모음 2, 영어 모음-5)",
   "words": [
    "onion",
    "other",
    "mother",
    "cup",
    "love",
    "but",
    "bus",
    "lunch"
   ],
   "phrases": [
    "My mother and my other onion.",
    "Cup of hot coffee, but no lunch."
   ],
   "src": [
    {
     "v": "XLabaGsxJTc",
     "ts": 0,
     "label": "영발트4 모음 2 onion, other, mother"
    },
    {
     "v": "dRDELeSH2hs",
     "ts": 358,
     "label": "영어 모음-5 'o'가 /ʌ/로 날 때"
    },
    {
     "v": "SqMm_j6CAfk",
     "ts": 940,
     "label": "영어 모음-10 /ʌ/"
    }
   ],
   "img": {
    "src": "img/ph_v-uh.webp",
    "k": "cap",
    "v": "SqMm_j6CAfk",
    "ts": 948,
    "by": "잉클 [영어 모음-10] 화면 캡처 · 15:48"
   }
  },
  {
   "id": "v-schwa",
   "sym": "/ə/",
   "alias": "schwa",
   "ko": "존재감 제로 '어'",
   "grp": "중설·중모음 (central mid, 약모음)",
   "jaw": "거의 편안한 위치",
   "lips": "힘 뺌",
   "tongue": "중앙에 낮게, 완전히 이완",
   "how": "턱·혀·입술 모두 힘을 완전히 뺀 중립 위치. 강세 없는 음절에서 원래 모음이 사라지듯 짧고 약하게 '어'로 녹아든다.",
   "diff": "banana, vanilla, Korea를 '바나나·바닐라·코리아'처럼 또렷하게 읽으면 어색하다. 강세 없는 모음은 거의 들리지 않을 만큼 약하게.",
   "contrast": "banana (bə-næ-nə) · vanilla · Korea · about · sofa",
   "tip": "'존재감 제로'. 강세 받은 모음만 또렷하게, 나머지는 /ə/로 줄인다. 모든 영어 모음이 강세를 잃으면 schwa로 약화된다. (영발트12 모음 10)",
   "words": [
    "banana",
    "vanilla",
    "Korea",
    "about",
    "sofa",
    "panda",
    "camera",
    "today"
   ],
   "phrases": [
    "Banana, vanilla, Korea.",
    "A cup of coffee, about noon."
   ],
   "src": [
    {
     "v": "xw3Z_MRiM4g",
     "ts": 0,
     "label": "영발트12 모음 10 banana"
    },
    {
     "v": "SqMm_j6CAfk",
     "ts": 1000,
     "label": "영어 모음-10 /ə/"
    },
    {
     "v": "LQolauvRtNM",
     "ts": 0,
     "label": "각종 영어 단어-1 슈아(schwa)"
    }
   ],
   "img": {
    "src": "img/ph_v-schwa.webp",
    "k": "cap",
    "v": "SqMm_j6CAfk",
    "ts": 1008,
    "by": "잉클 [영어 모음-10] 화면 캡처 · 16:48"
   }
  },
  {
   "id": "v-oh",
   "sym": "/oʊ/",
   "alias": "long o",
   "ko": "미끄러지는 '오우'",
   "grp": "후설 이중모음 (back mid→high)",
   "jaw": "중간에서 점점 닫힘",
   "lips": "살짝 모은 데서 점점 더 동그랗게",
   "tongue": "혀 뒤쪽을 위로 올리며 /ʊ/ 쪽으로 미끄러짐",
   "how": "입을 반쯤 열고 입술을 살짝 모은 채 '오'를 시작해, 끝으로 갈수록 입술을 더 동그랗게 오므리며 혀 뒤를 올린다. '가장 영어스러운 모음', '여운이 가장 긴 모음'.",
   "diff": "한국식 '오'는 입술을 고정하지만 영어 /oʊ/는 입술과 혀가 움직인다. 두 박자로 '오우'라고 끊지 말고 한 모음처럼.",
   "contrast": "so ↔ saw · low ↔ law · coat ↔ caught · phone ↔ fall",
   "tip": "입술을 '오→우'로 모아 여운을 남긴다. mango, focus, only, phone을 전부 '오'로 고정하지 않는다. (영어 모음-4, 영발트7 모음 5)",
   "words": [
    "mango",
    "focus",
    "only",
    "phone",
    "so",
    "low",
    "go",
    "home",
    "coat"
   ],
   "phrases": [
    "Only focus on the phone.",
    "So low, so slow."
   ],
   "src": [
    {
     "v": "sESvGi8N4B8",
     "ts": 5,
     "label": "영어 모음-4 /oʊ/ Tip"
    },
    {
     "v": "KT8O2V1_YT0",
     "ts": 0,
     "label": "영발트7 모음 5 mango"
    },
    {
     "v": "6ptP1yYL3bE",
     "ts": 0,
     "label": "영어 모음-9 ASMR.4"
    }
   ],
   "img": {
    "src": "img/ph_v-oh.webp",
    "k": "cap",
    "v": "SqMm_j6CAfk",
    "ts": 770,
    "by": "잉클 [영어 모음-10] 화면 캡처 · 12:50"
   }
  },
  {
   "id": "v-uh-short",
   "sym": "/ʊ/",
   "alias": "short oo",
   "ko": "짧고 이완된 '우'",
   "grp": "후설·근고모음 (back high-mid, lax)",
   "jaw": "살짝 열림",
   "lips": "내밀지 말고 살짝만 동그랗게",
   "tongue": "혀 뒤쪽을 올리되 힘은 빼고 짧게",
   "how": "입술을 앞으로 내밀지 말고 살짝 동그랗게만 한 상태에서 혀 뒤쪽을 올린다. 소리는 짧고 힘없이. 'OO를 물고 있는 듯'한 발성 팁.",
   "diff": "한국어 '우'와 반대다! /ʊ/는 입술을 내밀지 않고 짧고 이완, /u/는 입술을 앞으로 내밀며 길고 긴장된다. '입술 내밀고 계신가요?'가 바로 이 실수.",
   "contrast": "full ↔ fool · would ↔ wooed · pull ↔ pool · book ↔ boot",
   "tip": "입술을 내밀면 '우'가 된다. 턱과 입술에 힘을 빼고 짧게 '쿠키'의 '쿠'를 발음. (영어 모음-3, 영발트5 모음 3)",
   "words": [
    "cookie",
    "would",
    "book",
    "full",
    "put",
    "look",
    "good",
    "pull"
   ],
   "phrases": [
    "Could you look at this good book?",
    "I would put it back."
   ],
   "src": [
    {
     "v": "aF9L-wg1K9I",
     "ts": 0,
     "label": "영어 모음-3 /ʊ/ & /u/ 3가지 팁"
    },
    {
     "v": "W2zPfBupht8",
     "ts": 0,
     "label": "영발트5 모음 3 cookie"
    },
    {
     "v": "vX-WqkssX3s",
     "ts": 0,
     "label": "영어 모음-8 ASMR.3"
    }
   ],
   "img": {
    "src": "img/ph_v-uh-short.webp",
    "k": "cap",
    "v": "SqMm_j6CAfk",
    "ts": 697,
    "by": "잉클 [영어 모음-10] 화면 캡처 · 11:37"
   }
  },
  {
   "id": "v-oo",
   "sym": "/u/",
   "alias": "long oo",
   "ko": "입술 내민 긴 '우'",
   "grp": "후설·고모음 (back high, tense)",
   "jaw": "닫힘에 가까움",
   "lips": "앞으로 동그랗게 내밀며 긴장",
   "tongue": "혀 뒤쪽을 높이 올리고 뒤로 당김",
   "how": "입술을 앞으로 동그랗게 내밀고 혀 뒤쪽을 높이 올린다. 소리가 길고 힘이 있다. '/u/는 1.5 모음' — 입술 모양이 긴장되며 반쯤 이중모음처럼 움직임.",
   "diff": "한국어 '우'보다 입술을 더 앞으로 내밀고 혀를 뒤로 더 당긴다. mushroom의 'mush'는 /ʌ/이므로 섞지 않는다.",
   "contrast": "fool ↔ full · pool ↔ pull · moon ↔ — · new ↔ —",
   "tip": "입술을 동그랗게 앞으로 내밀며 길게. '우'가 아니라 'u'의 입모양을 먼저 만들고 소리 낸다. (영어 모음-3, 영발트6 모음 4)",
   "words": [
    "moon",
    "mushroom",
    "new",
    "fool",
    "pool",
    "blue",
    "food",
    "too"
   ],
   "phrases": [
    "A new moon, a blue pool.",
    "Too much mushroom food."
   ],
   "src": [
    {
     "v": "aF9L-wg1K9I",
     "ts": 284,
     "label": "영어 모음-3 /u/ vs '우'"
    },
    {
     "v": "VQ-wLo7FhbM",
     "ts": 0,
     "label": "영발트6 모음 4 mushroom, new, moon"
    },
    {
     "v": "vX-WqkssX3s",
     "ts": 0,
     "label": "영어 모음-8 ASMR.3"
    }
   ],
   "img": {
    "src": "img/ph_v-oo.webp",
    "k": "cap",
    "v": "SqMm_j6CAfk",
    "ts": 630,
    "by": "잉클 [영어 모음-10] 화면 캡처 · 10:30"
   }
  },
  {
   "id": "v-er",
   "sym": "/ɝ·ɚ/",
   "alias": "er / ir / ur",
   "ko": "R 색깔의 '어'",
   "grp": "R-색 모음 (r-colored vowel)",
   "jaw": "중간",
   "lips": "살짝 동그랗게",
   "tongue": "혀 중앙을 살짝 올리고 혀를 뒤로 말거나 뭉친(bunched) R 자세",
   "how": "혀 중앙에 긴장을 주고 혀끝/혀 중앙을 뒤로 뭉쳐 R 자세를 만든다. 입술은 살짝 동그랗게. 모음과 R이 분리되지 않고 동시에 난다.",
   "diff": "한국식 '어+르'처럼 끊지 않는다. 'work'를 '워크'가 아니라 R 색이 섞인 한 소리로.",
   "contrast": "her · work · world · girl · bird · turn · first · learn",
   "tip": "R 발음 완전 체화의 핵심은 'er'. 모음 뒤 r은 모음과 동시조음. (R Masterclass Part 8, 자음-1)",
   "words": [
    "her",
    "work",
    "world",
    "girl",
    "bird",
    "turn",
    "first",
    "learn"
   ],
   "phrases": [
    "Her first word.",
    "The girl works in the world."
   ],
   "src": [
    {
     "v": "r6oYykBADsc",
     "ts": 0,
     "label": "영어 자음-22-R.8 er 발음 훈련"
    },
    {
     "v": "dWdsgNzeg0k",
     "ts": 0,
     "label": "영어 자음-15-R.1 R/L 기본 자세"
    },
    {
     "v": "a3JICp6uAeI",
     "ts": 0,
     "label": "각종 영어 단어-16 worm, warm, whir, war"
    }
   ],
   "img": {
    "src": "img/ph_v-er.webp",
    "k": "gen",
    "by": "직접 생성한 그림(참고용)"
   }
  },
  {
   "id": "v-ei",
   "sym": "/eɪ/",
   "alias": "long a",
   "ko": "'에이'로 미끄러지는 소리",
   "grp": "전설 이중모음 (front mid→high)",
   "jaw": "중간에서 닫힘",
   "lips": "편평하게 옆으로",
   "tongue": "혀 앞쪽을 /ɛ/에서 /ɪ/로 순발력 있게 올림",
   "how": "혀 앞쪽을 /ɛ/ 자리에서 시작해 /ɪ/ 쪽으로 재빨리 올린다. 입술은 옆으로 편평하게.",
   "diff": "한국어 '에이'를 두 박자로 끊지 말고 한 모음처럼 순발력 있게. potato, basic, take, Asia의 'a'가 이 소리.",
   "contrast": "take ↔ tech · late ↔ let · main ↔ men",
   "tip": "'혀를 순발력 있게' 올린다. 끊기지 않는 세련된 발음의 핵심. (영발트13 모음 11)",
   "words": [
    "potato",
    "basic",
    "take",
    "Asia",
    "day",
    "make",
    "name",
    "say"
   ],
   "phrases": [
    "Take a basic potato.",
    "Asia, day by day."
   ],
   "src": [
    {
     "v": "zz8X3h0slfE",
     "ts": 0,
     "label": "영발트13 모음 11 potato, basic, take, Asia"
    },
    {
     "v": "SqMm_j6CAfk",
     "ts": 0,
     "label": "영어 모음-10 종합"
    }
   ],
   "img": {
    "src": "img/ph_v-ei.webp",
    "k": "gen",
    "by": "직접 생성한 그림(참고용)"
   }
  },
  {
   "id": "v-ai",
   "sym": "/aɪ/",
   "alias": "long i",
   "ko": "'아이'로 미끄러지는 소리",
   "grp": "이중모음 (low→high)",
   "jaw": "크게 열었다가 닫힘",
   "lips": "편평",
   "tongue": "혀를 낮게(/ɑ/)에서 앞쪽 위(/ɪ/)로 미끄러짐",
   "how": "입을 크게 열고 혀를 낮게 둔 '아'에서 시작해 혀 앞쪽을 위로 올려 '이'로 미끄러진다. 첫소리를 충분히 열어야 영어 특유의 울림이 난다.",
   "diff": "한국어 '아이'를 또박또박 끊지 말고 한 모음처럼. 첫소리 '아'를 충분히 크게.",
   "contrast": "white ↔ wet · right ↔ rate · time ↔ team",
   "tip": "'영어 특유의 울림 포인트' — pineapple, white, right에서 첫 '아'를 크게 연다. (영발트14 모음 12)",
   "words": [
    "pineapple",
    "white",
    "right",
    "time",
    "my",
    "like",
    "five",
    "night"
   ],
   "phrases": [
    "White pineapple, right time.",
    "I like five nights."
   ],
   "src": [
    {
     "v": "hmJOg19wrRU",
     "ts": 0,
     "label": "영발트14 모음 12 pineapple, white, right"
    },
    {
     "v": "SqMm_j6CAfk",
     "ts": 0,
     "label": "영어 모음-10 종합"
    }
   ],
   "img": {
    "src": "img/ph_v-ai.webp",
    "k": "gen",
    "by": "직접 생성한 그림(참고용)"
   }
  },
  {
   "id": "v-oi",
   "sym": "/ɔɪ/",
   "alias": "oy / oi",
   "ko": "'오이'로 미끄러지는 소리",
   "grp": "이중모음 (mid-back→front high)",
   "jaw": "중간에서 닫힘",
   "lips": "둥글게 시작해 옆으로",
   "tongue": "혀 뒤쪽(/ɔ/)에서 앞쪽 위(/ɪ/)로",
   "how": "입술을 살짝 둥글게 모은 '오'에서 시작해 혀 앞쪽을 위로 올리며 '이'로 미끄러진다.",
   "diff": "한국어 '오이'처럼 두 글자로 끊지 않고 한 소리로.",
   "contrast": "boy · choice · voice · point · coin · join",
   "tip": "첫소리 /ɔ/의 둥근 입술을 살리면서 끝을 가볍게 /ɪ/로. (영어 모음-10 연속 모음 훈련)",
   "words": [
    "boy",
    "choice",
    "voice",
    "point",
    "coin",
    "join",
    "toy",
    "noise"
   ],
   "phrases": [
    "A boy with a choice.",
    "Point at the coin."
   ],
   "src": [
    {
     "v": "SqMm_j6CAfk",
     "ts": 1236,
     "label": "영어 모음-10 모든 모음 연속 발음"
    }
   ],
   "img": {
    "src": "img/ph_v-oi.webp",
    "k": "gen",
    "by": "직접 생성한 그림(참고용)"
   }
  },
  {
   "id": "v-au",
   "sym": "/aʊ/",
   "alias": "ow / ou",
   "ko": "'아우'로 미끄러지는 소리",
   "grp": "이중모음 (low→high)",
   "jaw": "크게 열었다가 닫힘",
   "lips": "둥글게 모이며 닫힘",
   "tongue": "혀를 낮게(/ɑ/)에서 뒤쪽 위(/ʊ/)로",
   "how": "입을 크게 연 '아'에서 시작해 입술을 동그랗게 모으며 혀 뒤쪽을 위로 올린다.",
   "diff": "한국어 '아우'를 끊지 않고 한 모음처럼. 첫 '아'를 충분히 열고 끝은 가볍게 '우'.",
   "contrast": "how ↔ hoe · now ↔ no · house ↔ horse",
   "tip": "'아'를 충분히 열고 입술을 모으며 마무리. (영어 모음-10 연속 모음 훈련)",
   "words": [
    "how",
    "now",
    "house",
    "about",
    "out",
    "down",
    "loud",
    "cow"
   ],
   "phrases": [
    "How about now?",
    "Out of the house."
   ],
   "src": [
    {
     "v": "SqMm_j6CAfk",
     "ts": 1236,
     "label": "영어 모음-10 모든 모음 연속 발음"
    }
   ],
   "img": {
    "src": "img/ph_v-au.webp",
    "k": "gen",
    "by": "직접 생성한 그림(참고용)"
   }
  }
 ],
 "rVowels": [
  {
   "sym": "ar",
   "label": "car, park, far",
   "note": "모음 뒤 r은 '아+르'가 아니라 혀를 뭉친 R 색으로 한 소리. 'ar'부터 순서대로 연습.",
   "v": "NAJaYA1Y18Q",
   "ts": 0,
   "name": "자음-17-R.3 ar",
   "img": {
    "src": "img/ph_rv-ar.webp",
    "k": "gen",
    "by": "직접 생성한 그림(참고용)"
   }
  },
  {
   "sym": "or",
   "label": "more, for, work, word",
   "note": "사전 기호 /ɔːr/처럼 '오르'로 읽지 않는다. 입술을 살짝 모으고 R 색을 섞는다.",
   "v": "qmPUoMSU34g",
   "ts": 0,
   "name": "자음-18-R.4 or",
   "img": {
    "src": "img/ph_rv-or.webp",
    "k": "gen",
    "by": "직접 생성한 그림(참고용)"
   }
  },
  {
   "sym": "ire",
   "label": "fire, higher, tired",
   "note": "순발력 있게 '아이어'가 아니라 한 덩어리로.",
   "v": "2HXx_PhpIEw",
   "ts": 0,
   "name": "자음-19-R.5 ire",
   "img": {
    "src": "img/ph_rv-ire.webp",
    "k": "gen",
    "by": "직접 생성한 그림(참고용)"
   }
  },
  {
   "sym": "ear",
   "label": "ear, year, near",
   "note": "ear와 year의 차이 — year는 앞에 /j/를 붙인다.",
   "v": "7vX4o4KVspk",
   "ts": 0,
   "name": "자음-19-R.6 ear",
   "img": {
    "src": "img/ph_rv-ear.webp",
    "k": "gen",
    "by": "직접 생성한 그림(참고용)"
   }
  },
  {
   "sym": "air",
   "label": "air, hair, care",
   "note": "'에어'가 아니라 air — 짧게 한 소리.",
   "v": "ha4u4TdNoPU",
   "ts": 0,
   "name": "자음-22-R.7 air",
   "img": {
    "src": "img/ph_rv-air.webp",
    "k": "gen",
    "by": "직접 생성한 그림(참고용)"
   }
  },
  {
   "sym": "er",
   "label": "her, teacher, water",
   "note": "R 체화의 핵심. 모음과 R을 동시에.",
   "v": "r6oYykBADsc",
   "ts": 0,
   "name": "자음-22-R.8 er",
   "img": {
    "src": "img/ph_rv-er.webp",
    "k": "gen",
    "by": "직접 생성한 그림(참고용)"
   }
  },
  {
   "sym": "RL",
   "label": "world, girl, pearl",
   "note": "R과 L 사이에 모음을 넣지 않는다. 'RL'은 동시조음 — '월드'가 아니라 world.",
   "v": "9foHiDXd0kY",
   "ts": 0,
   "name": "자음-24-R.9 RL",
   "img": {
    "src": "img/ph_rv-RL.webp",
    "k": "gen",
    "by": "직접 생성한 그림(참고용)"
   }
  }
 ],
 "consonants": [
  {
   "id": "c-r",
   "sym": "/r/",
   "alias": "R",
   "ko": "미국식 R",
   "grp": "유음 (liquid)",
   "how": "혀끝을 윗잇몸에 대지 않고 뒤로 살짝 당기거나, 혀 중앙을 위로 뭉쳐 올린다(bunched R). 입술은 살짝 동그랗게만. 성대가 울린다.",
   "diff": "한국어 'ㄹ'처럼 혀를 윗잇몸에 튕기지 않는다. 하지 말아야 할 2가지: ① 혀를 입천장에 닿게 해 'ㄹ'로 굴리기 ② 입술을 과하게 내밀기.",
   "contrast": "right ↔ light · road ↔ load · rice ↔ lice · red ↔ led",
   "tip": "3-step: 올바른 R 기본 자세(손동작 touch cue로 혀 위치 확인) → 단어 → 문장. 'Ready to get rid of your R problem?' (R.1)",
   "words": [
    "ready",
    "right",
    "red",
    "run",
    "rice",
    "road",
    "ride",
    "rain"
   ],
   "phrases": [
    "Ready to get rid of your R problem?",
    "A red road on the right."
   ],
   "src": [
    {
     "v": "dWdsgNzeg0k",
     "ts": 0,
     "label": "영어 자음-15-R.1 R/L 기본 자세"
    },
    {
     "v": "kgLYnWjgn1s",
     "ts": 0,
     "label": "영어 자음-1 r, l이 단어 끝·중간에 올 때"
    }
   ],
   "img": {
    "src": "img/ph_c-r.webp",
    "k": "gen",
    "by": "직접 생성한 그림(참고용)"
   }
  },
  {
   "id": "c-l",
   "sym": "/l/",
   "alias": "Light L",
   "ko": "밝은 L (모음 앞)",
   "grp": "유음 (liquid)",
   "how": "혀끝을 윗니 뒤 잇몸(alveolar ridge)에 가볍게 붙이고 혀 옆으로 공기를 흘린다. 입술은 중립.",
   "diff": "한국어 'ㄹ'과 비슷하지만 혀끝을 잇몸에 '붙이고 유지'한다. R과 달리 혀가 윗잇몸에 닿는다.",
   "contrast": "light ↔ right · load ↔ road · lice ↔ rice",
   "tip": "R은 혀를 뒤로 뭉치고, L은 혀끝을 윗잇몸에 붙인다. 손동작으로 혀 위치를 구분. (R.1)",
   "words": [
    "light",
    "lead",
    "love",
    "like",
    "look",
    "left",
    "line",
    "late"
   ],
   "phrases": [
    "Light the lamp.",
    "Look at the left line."
   ],
   "src": [
    {
     "v": "dWdsgNzeg0k",
     "ts": 0,
     "label": "영어 자음-15-R.1 R/L 기본 자세"
    }
   ],
   "img": {
    "src": "img/ph_c-l.webp",
    "k": "gen",
    "by": "직접 생성한 그림(참고용)"
   }
  },
  {
   "id": "c-darkl",
   "sym": "/ɫ/",
   "alias": "Dark L / Heavy L",
   "ko": "무거운 L (모음 뒤·단어 끝)",
   "grp": "유음 (liquid)",
   "how": "혀 뒤쪽을 위로 올려 목구멍 쪽에 울림을 만들고, 혀끝은 윗잇몸에 붙인다. 잉클은 'Dark L'이 아니라 'Heavy L'로 부른다.",
   "diff": "'L'을 '을'로 가볍게 넘기지 않는다. 단어 끝 L(all, full, call)에서 혀 뒤의 무게가 있어야 한다.",
   "contrast": "all · full · call · fall · tell · well · world",
   "tip": "warm-up 단어 'all'로 시작. 혀 뒤를 올려 'Heavy L'의 무게를 만든다. (자음-23)",
   "words": [
    "all",
    "full",
    "call",
    "fall",
    "tell",
    "well",
    "small",
    "ball"
   ],
   "phrases": [
    "Call all of them.",
    "It's full, after all."
   ],
   "src": [
    {
     "v": "3C92lVClSeU",
     "ts": 0,
     "label": "영어 자음-23 Dark L = Heavy L"
    },
    {
     "v": "kgLYnWjgn1s",
     "ts": 0,
     "label": "영어 자음-1 r, l이 단어 끝·중간에 올 때"
    }
   ],
   "img": {
    "src": "img/ph_c-darkl.webp",
    "k": "gen",
    "by": "직접 생성한 그림(참고용)"
   }
  },
  {
   "id": "c-rblend",
   "sym": "/r/+C",
   "alias": "R blends",
   "ko": "자음 + R 붙여 발음",
   "grp": "자음군 (consonant cluster)",
   "how": "R 자세를 먼저 만들고 앞 자음을 붙인다. gr, cr, scr, dr, tr, str, br, pr, spr, fr, thr.",
   "diff": "한국식 '그르/트르'처럼 자음 사이에 모음을 넣지 않는다. tr/dr은 '트/드'가 아니라 R이 동시에.",
   "contrast": "grow · cry · street · drive · tree · bring · pray · spring · friend · three",
   "tip": "R blends의 체계적 원리: R 자세 → 앞 자음 → 단어 → 구 → 문장. (R.2)",
   "words": [
    "grow",
    "cry",
    "street",
    "drive",
    "tree",
    "bring",
    "pray",
    "spring",
    "friend",
    "three"
   ],
   "phrases": [
    "Three friends drive down the street.",
    "Bring a green tree, please."
   ],
   "src": [
    {
     "v": "LYkuvB0slyY",
     "ts": 0,
     "label": "영어 자음-16-R.2 R blends"
    }
   ],
   "img": {
    "src": "img/ph_c-rblend.webp",
    "k": "gen",
    "by": "직접 생성한 그림(참고용)"
   }
  },
  {
   "id": "c-th",
   "sym": "/θ/",
   "alias": "무성음 th (번데기)",
   "ko": "'ㅅ/ㅌ' 아닌 바람 새는 th",
   "grp": "마찰음 (fricative)",
   "how": "혀끝을 윗니와 아랫니 사이에 가볍게 내밀고, 혀와 윗니 사이로 바람을 마찰해 보낸다. 성대는 울리지 않는다.",
   "diff": "'ㅅ'이나 'ㅌ'로 대체하지 않는다. 혀끝을 윗니 뒤에 대지 말고 살짝 내민다.",
   "contrast": "think ↔ sink · three ↔ tree · thick ↔ sick · thank ↔ tank",
   "tip": "'딱 1가지 tip': 번데기 모양처럼 혀끝을 살짝 내밀고 바람만 '스~'. 단어 처음→중간→끝 순으로. (TH.1)",
   "words": [
    "think",
    "thank",
    "three",
    "throw",
    "bath",
    "mouth",
    "birthday",
    "health"
   ],
   "phrases": [
    "Thank you for the birthday bath.",
    "Think three times."
   ],
   "src": [
    {
     "v": "H3oD5lbAvqI",
     "ts": 0,
     "label": "영어 자음-2-TH.1 /θ/"
    },
    {
     "v": "hVaQuTfRKL4",
     "ts": 0,
     "label": "각종 영어 단어-22 thanks, bath, health"
    }
   ],
   "img": {
    "src": "img/ph_c-th.webp",
    "k": "gen",
    "by": "직접 생성한 그림(참고용)"
   }
  },
  {
   "id": "c-dh",
   "sym": "/ð/",
   "alias": "유성음 th",
   "ko": "'ㄷ' 아닌 울리는 th",
   "grp": "마찰음 (fricative)",
   "how": "/θ/와 같은 혀 위치에서 성대를 울린다. 혀를 윗니 뒤에 대고 'ㄷ'을 내지 않는다.",
   "diff": "'ㄷ'처럼 막지 않는다. the, this, that, they, there, with처럼 자주 쓰는 단어부터.",
   "contrast": "this ↔ — · they ↔ day · then ↔ den · mother",
   "tip": "/θ/와의 차이는 성대 진동뿐. /ð/의 강도를 조절하고, 아주 자주 쓰는 단어(this, that, the, they, them, there, with)로 귀를 먼저 익힌다. (TH.2)",
   "words": [
    "this",
    "that",
    "the",
    "they",
    "them",
    "mother",
    "brother",
    "with"
   ],
   "phrases": [
    "This is their mother.",
    "They live there with them."
   ],
   "src": [
    {
     "v": "6qzhW3GiMFQ",
     "ts": 0,
     "label": "영어 자음-3-TH.2 /ð/"
    }
   ],
   "img": {
    "src": "img/ph_c-dh.webp",
    "k": "gen",
    "by": "직접 생성한 그림(참고용)"
   }
  },
  {
   "id": "c-t",
   "sym": "/t/",
   "alias": "T 변이음 6종",
   "ko": "미국식 T: glottal·silent·flap·ch·ts·경음화",
   "grp": "파열음 (stop)",
   "how": "기본 /t/는 혀끝을 윗잇몸에 붙여 막았다가 터뜨린다. 미국식은 위치에 따라 여러 소리로 변한다: ① glottal(button, mountain, gotten) ② silent(often, exactly) ③ flap(getting, butter, thirty) ④ t→ch(actually, try, nature, question) ⑤ ts(it's, let's, that's) ⑥ 된소리(st, stop).",
   "diff": "한국식 '트'를 고정으로 쓰지 않는다. 단어 끝·중간 t는 약하고, 모음 사이 t는 'ㄹ'처럼 튕긴다(단 'd'도 아님).",
   "contrast": "button · mountain · getting · butter · water · thirty · actually · try · it's · let's · stop",
   "tip": "Flap t는 'd'도 'ㄹ'도 아닌 혀끝 튕김. ts는 '츠/ㅊ'이 아니라 'ㅌ+ㅅ' 동시 발음. silent t(Exactly, Often, Investment)는 묵음. (T.1–T.6)",
   "words": [
    "button",
    "mountain",
    "gotten",
    "getting",
    "butter",
    "thirty",
    "water",
    "actually",
    "try",
    "it's",
    "let's",
    "often",
    "exactly"
   ],
   "phrases": [
    "Button, mountain, gotten.",
    "Getting better butter.",
    "Actually, I'll try it."
   ],
   "src": [
    {
     "v": "VRGTZhBtCEU",
     "ts": 0,
     "label": "영어 자음-4-T.1 button /t/"
    },
    {
     "v": "c1WjEGXTWOg",
     "ts": 0,
     "label": "영어 자음-5-T.2 Silent t"
    },
    {
     "v": "gn1teiNd19Q",
     "ts": 0,
     "label": "영어 자음-6-T.3 Flap t 100단어"
    },
    {
     "v": "MQH-k1aEkGs",
     "ts": 0,
     "label": "영어 자음-7-T.4 t→ch"
    },
    {
     "v": "Y-sYctRpmK8",
     "ts": 0,
     "label": "영어 자음-9-T.5 ts"
    },
    {
     "v": "eU5AxodEhbA",
     "ts": 0,
     "label": "영어 자음-10-T.6 된소리 t"
    }
   ],
   "img": {
    "src": "img/ph_c-t.webp",
    "k": "gen",
    "by": "직접 생성한 그림(참고용)"
   }
  },
  {
   "id": "c-pk",
   "sym": "/p/·/k/",
   "alias": "경음화 (된소리)",
   "ko": "사전에도 없는 된소리 p·k",
   "grp": "파열음 (stop)",
   "how": "강세 앞의 /p/, /k/가 된소리(경음화)로 터진다. chicken, company, thank you.",
   "diff": "한국식 '치킨·컴퍼니'처럼 경음화되는 경우가 한국인에게 익숙하지만, 원리는 '강세'에 있다.",
   "contrast": "chicken · company · thank you · copy · coffee",
   "tip": "된소리/경음화가 나는 경우와 강세의 관계를 이해하고 /p/·/k/를 집중 쉐도잉. (자음-11)",
   "words": [
    "chicken",
    "company",
    "thank you",
    "copy",
    "paper",
    "coffee",
    "kitten",
    "pick"
   ],
   "phrases": [
    "Chicken company, thank you.",
    "Copy the paper."
   ],
   "src": [
    {
     "v": "rVY1-ObAIPI",
     "ts": 0,
     "label": "영어 자음-11 p·k 된소리 경음화"
    }
   ],
   "img": {
    "src": "img/ph_c-pk.webp",
    "k": "gen",
    "by": "직접 생성한 그림(참고용)"
   }
  },
  {
   "id": "c-z",
   "sym": "/z/",
   "alias": "Z",
   "ko": "'ㅈ' 아닌 울리는 z",
   "grp": "마찰음 (fricative)",
   "how": "/s/와 같은 혀 위치(윗잇몸 가까이)에서 성대를 울린다. 혀를 윗잇몸에 붙여 'ㅈ'으로 막지 않는다.",
   "diff": "한국식 'ㅈ'과 다르다. s 철자가 /z/로 나는 경우(needs, friends, is, these)를 놓치지 않는다. 단어 끝 /z/에 '으'를 붙이지 않는다.",
   "contrast": "zoo · needs ↔ wants · dreams · dollars · friends · close(동사/형용사)",
   "tip": "꿀팁 2가지: ① 'ㅈ'에서 /z/로 가기 연습, ② Anchor words 사용. 'needs'와 'wants'를 대조. (자음-12)",
   "words": [
    "zoo",
    "needs",
    "dreams",
    "dollars",
    "friends",
    "close",
    "zero",
    "easy"
   ],
   "phrases": [
    "She needs zero dollars.",
    "My friends dream big."
   ],
   "src": [
    {
     "v": "w0Ir81Pb2mg",
     "ts": 0,
     "label": "영어 자음-12 /z/ · s가 /z/로 날 때"
    }
   ],
   "img": {
    "src": "img/ph_c-z.webp",
    "k": "gen",
    "by": "직접 생성한 그림(참고용)"
   }
  },
  {
   "id": "c-fp",
   "sym": "/f/ vs /p/",
   "alias": "F vs P",
   "ko": "윗니-아랫입술 f, 두 입술 p",
   "grp": "마찰음 vs 파열음",
   "how": "/f/는 윗니를 아랫입술에 가볍게 붙여 바람을 마찰한다. /p/는 두 입술을 닫았다가 터뜨린다.",
   "diff": "한국인은 f를 p로 발음하기 쉽다. 순발력 있게 입 모양을 바꿔야 한다.",
   "contrast": "fan ↔ pan · fine ↔ pine · coffee ↔ copy · four ↔ pour",
   "tip": "Anchor words로 /f/와 /p/의 감각을 찾고 Minimal Pairs 10쌍 → 단어 → 구 → 문장. (자음-13)",
   "words": [
    "fan",
    "fine",
    "coffee",
    "four",
    "fish",
    "phone",
    "pan",
    "pine",
    "copy",
    "pour"
   ],
   "phrases": [
    "Fine coffee, four fans.",
    "Don't copy the phone."
   ],
   "src": [
    {
     "v": "3QB7oMzSbdk",
     "ts": 0,
     "label": "영어 자음-13 /f/ vs /p/"
    }
   ],
   "img": {
    "src": "img/ph_c-fp.webp",
    "k": "gen",
    "by": "직접 생성한 그림(참고용)"
   }
  },
  {
   "id": "c-vb",
   "sym": "/v/ vs /b/",
   "alias": "V vs B",
   "ko": "입술 깨물지 않는 v",
   "grp": "마찰음 vs 파열음",
   "how": "/v/는 윗니를 아랫입술에 가볍게 대고 성대를 울리며 마찰한다. /b/는 두 입술을 닫았다가 터뜨린다.",
   "diff": "입술을 깨물지 않는다! 한국식 '브'와 'ㅂ'을 구별하고, /v/는 윗니-아랫입술 접촉.",
   "contrast": "van ↔ ban · very ↔ berry · vote ↔ boat · love",
   "tip": "'Your vibe attracts your tribe'. /f/ 발음과 구별하면서 /v/·/b/ Minimal Pairs 10쌍. (자음-14)",
   "words": [
    "van",
    "very",
    "vote",
    "love",
    "voice",
    "safe",
    "ban",
    "berry",
    "boat",
    "boy"
   ],
   "phrases": [
    "Very good vibes.",
    "Vote for the van."
   ],
   "src": [
    {
     "v": "P6_alpxh6HA",
     "ts": 0,
     "label": "영어 자음-14 /v/ vs /b/"
    }
   ],
   "img": {
    "src": "img/ph_c-vb.webp",
    "k": "gen",
    "by": "직접 생성한 그림(참고용)"
   }
  },
  {
   "id": "c-sh",
   "sym": "/ʃ/",
   "alias": "sh",
   "ko": "입술 모은 '쉬'",
   "grp": "마찰음 (fricative)",
   "how": "혀 앞·중앙을 입천장에 가까이(살짝 뒤로 당겨) 올리고 입술을 살짝 앞으로 모아 바람을 마찰한다. 성대는 울리지 않는다.",
   "diff": "한국식 '시/슈'가 아니라 입술을 둥글게 모은 '쉬~'. 'sure'는 '슈어'가 아니라 /ʃʊr/.",
   "contrast": "she ↔ see · ship ↔ sip · shoe ↔ sue · short ↔ sort",
   "tip": "3 스텝으로 해결: 혀 위치 → 입술 모으기 → 바람. 꿀팁 2개 포함. (자음-25)",
   "words": [
    "she",
    "sure",
    "short",
    "shoe",
    "ship",
    "fish",
    "station",
    "share"
   ],
   "phrases": [
    "Sure, she's short.",
    "Share the fresh fish."
   ],
   "src": [
    {
     "v": "c4hCmV9Rke8",
     "ts": 0,
     "label": "영어 자음-25 sh /ʃ/ 3스텝"
    }
   ],
   "img": {
    "src": "img/ph_c-sh.webp",
    "k": "gen",
    "by": "직접 생성한 그림(참고용)"
   }
  },
  {
   "id": "c-zh",
   "sym": "/ʒ/",
   "alias": "zh",
   "ko": "울리는 '쥬/지'",
   "grp": "마찰음 (fricative)",
   "how": "/ʃ/와 같은 위치(혀를 입천장 가까이, 입술 살짝 모음)에서 성대를 울린다. 'ㅈ'처럼 막지 않는다.",
   "diff": "한국인에게 어려운 소리. Asia, collage, massage 같은 외래어에서 이미 익숙한 소리.",
   "contrast": "casual · version · visual · Asia · massage · measure",
   "tip": "방법 #1과 #2 — 혀 위치를 잡고 울림을 얹는다. 단어 끝·중간·구·문장 순서. (자음-26)",
   "words": [
    "casual",
    "version",
    "visual",
    "Asia",
    "massage",
    "measure",
    "usual",
    "television"
   ],
   "phrases": [
    "A casual version.",
    "Visual Asia massage."
   ],
   "src": [
    {
     "v": "mtvVCA8sL_8",
     "ts": 0,
     "label": "영어 자음-26 /ʒ/ (zh)"
    }
   ],
   "img": {
    "src": "img/ph_c-zh.webp",
    "k": "gen",
    "by": "직접 생성한 그림(참고용)"
   }
  },
  {
   "id": "c-stops",
   "sym": "/b d g/ vs /p t k/",
   "alias": "voicing",
   "ko": "단어 끝·중간 파열음의 유무성",
   "grp": "파열음 (stop)",
   "how": "성대 울림 감각과 입 안의 백프레셔(빨대 불기)로 유성음 /b d g/와 무성음 /p t k/를 구별한다.",
   "diff": "bat/bad, cup/cub, dock/dog처럼 단어 끝 파열음을 약하게, 앞 모음을 길게 해 구별.",
   "contrast": "bat ↔ bad · cup ↔ cub · dock ↔ dog · subject · object",
   "tip": "빨대를 이용한 영어 울림 습득. Minimal Pairs 10세트로 /b,p,t,d,k,g/로 끝나는 단어 훈련. (단어-17)",
   "words": [
    "bat",
    "bad",
    "cup",
    "cub",
    "dock",
    "dog",
    "back",
    "bag",
    "subject",
    "object"
   ],
   "phrases": [
    "A bad bat, a cub in a cup.",
    "Dock the dog."
   ],
   "src": [
    {
     "v": "GEs_xdkAVHU",
     "ts": 0,
     "label": "각종 영어 단어-17 빨대 울림·유무성 파열음"
    }
   ],
   "img": {
    "src": "img/ph_c-stops.webp",
    "k": "gen",
    "by": "직접 생성한 그림(참고용)"
   }
  },
  {
   "id": "c-basic",
   "sym": "나머지 자음",
   "alias": "/b/ /d/ /g/ /s/ /h/ /tʃ/ /dʒ/ /m/ /n/ /ŋ/ /w/ /j/",
   "ko": "기본 조음 정리 (채널 전용 영상 없음)",
   "grp": "기본 자음",
   "how": "/b, d, g/ 두 입술·혀끝·혀 뒤를 막았다 터뜨림 · /s/ 윗잇몸 가까이 바람 · /h/ 목구멍 바람 · /tʃ/ t+ʃ (chair) · /dʒ/ d+ʒ (job) · /m/ 두 입술 닫고 비음 · /n/ 혀끝 윗잇몸 · /ŋ/ 혀 뒤 입천장 (sing) · /w/ 입술 오므려 반모음 · /j/ '이'에서 시작하는 반모음 (yes).",
   "diff": "한국어에 없는 /θ ð v z ʃ ʒ r l/이 잉클 채널의 핵심 영상 대상이다. 나머지는 한국어 자음과 대응이 쉬워 별도 강의가 없다.",
   "contrast": "chair · job · sing · yes · water · sit",
   "tip": "채널에서 다루는 어려운 자음(위 항목들)을 먼저 잡고, 나머지는 단어 속에서 소리 내어 확인.",
   "words": [
    "boy",
    "dog",
    "go",
    "sun",
    "hat",
    "chair",
    "job",
    "moon",
    "no",
    "sing",
    "water",
    "yes"
   ],
   "phrases": [
    "The boy and the dog.",
    "Yes, a chair and a job."
   ],
   "src": [
    {
     "v": "LMZNbUfMZy0",
     "ts": 0,
     "label": "영어 발음 교정 노하우 #6 공부 순서"
    }
   ],
   "img": {
    "src": "img/ph_c-basic.webp",
    "k": "gen",
    "by": "직접 생성한 그림(참고용)"
   }
  }
 ],
 "extras": [
  {
   "t": "영어 발성 3요소",
   "d": "① 360도 목구멍 열기 ② 가슴 발성 위치(Vocal Placement) ③ 구강 공명(Oral Resonance). + 호흡법. 발성이 바뀌어야 발음이 좋아진다.",
   "v": "zA0i4TsvVlo",
   "ts": 0
  },
  {
   "t": "영어 모음 사각도",
   "d": "front·central·back × high·mid·low. 혀의 위치 지도이며, 혀가 높으면 턱이 닫히고(closed) 낮으면 열린다(open).",
   "v": "9NOU8KH_7Nc",
   "ts": 88
  },
  {
   "t": "미국식 R/L 기본 자세",
   "d": "R: 혀를 뒤로 뭉쳐 올리고 입술은 살짝. L: 혀끝을 윗잇몸에 붙이고 옆으로 바람.",
   "v": "dWdsgNzeg0k",
   "ts": 0
  },
  {
   "t": "연음 4법칙",
   "d": "① 모음+자음 ② 모음+모음 ③ 자음+같은/비슷한 자음 ④ 파열음을 머금고 연결.",
   "v": "WcWg0F-GN6k",
   "ts": 0
  },
  {
   "t": "구별하기 어려운 발음 5세트",
   "d": "Had vs Head · Scissors vs Caesar vs Seizure · Work vs Walk vs Woke · Won't it vs Want it · Cars vs Cards.",
   "v": "V99dHv6TkcQ",
   "ts": 0
  },
  {
   "t": "can vs can't",
   "d": "can은 약하게 /kən/, can't는 강하게 /kænt/로 — 문장 속에서 구별하는 3가지 발음법.",
   "v": "W5cEDgiXJr4",
   "ts": 0
  },
  {
   "t": "Okay의 4가지 발음",
   "d": "okay / 'k' / mmkay / nkay. 억양에 따라 '그래!' · '알았지?' · '자~' 뉘앙스.",
   "v": "QR5arZgwNso",
   "ts": 0
  },
  {
   "t": "구강구조 인지가 먼저",
   "d": "가장 효과적인 발음 교정은 구강 구조를 제대로 인지하는 것. 원리를 알면 차이가 느껴지고 소리가 변한다.",
   "v": "x2YKhdw86mQ",
   "ts": 0
  },
  {
   "t": "스타벅스 발음",
   "d": "flat white · shakerato · chestnut praline latte · tall vanilla latte · chocolate · strawberry · croissant.",
   "v": "tfgixGQh6LQ",
   "ts": 0
  },
  {
   "t": "worm · warm · whir · war",
   "d": "world, word, ward, worm, warm, whir, whirl, war의 조음점을 연결해 구강 쉐이핑.",
   "v": "a3JICp6uAeI",
   "ts": 0
  },
  {
   "t": "perfectly · exactly · directly",
   "d": "ctly로 끝나는 단어를 한국식 '끌리' 없이 발음하는 2가지.",
   "v": "NCLO7ZSQ4KE",
   "ts": 0
  },
  {
   "t": "단어 15개 구독자 질의응답",
   "d": "pizza, skills, film, feel, feeling, rollercoaster, riddle, hurdle, turtle, auto, thanks, bath, health, quit, cute.",
   "v": "hVaQuTfRKL4",
   "ts": 0
  }
 ],
 "roadmap": [
  {
   "t": "처음이라면",
   "d": "영어 발성-1(자가진단) → 발성 3요소(영발트2) → 영어 모음-1~5 → 모음-10 종합. 모음 사각도와 턱·혀 원리를 먼저 잡는다.",
   "items": [
    "_zh3yivdRx4",
    "zA0i4TsvVlo",
    "W6FC5wuI_U0",
    "9NOU8KH_7Nc",
    "aF9L-wg1K9I",
    "sESvGi8N4B8",
    "dRDELeSH2hs",
    "SqMm_j6CAfk"
   ]
  },
  {
   "t": "모음 12개를 순서대로",
   "d": "영발트 1~14 (12 모음 구강 근육 운동). 각 모음: 단어 → 문장 → 필수 표현 → 이디엄 → 문단.",
   "items": [
    "bomzUEDcKdQ",
    "zA0i4TsvVlo",
    "UW7ah0k7Rl8",
    "XLabaGsxJTc",
    "W2zPfBupht8",
    "VQ-wLo7FhbM",
    "KT8O2V1_YT0",
    "DJoKcPWHfQ8",
    "1BQniySfF4w",
    "5mtELHTatI8",
    "t8A2ddeQfKk",
    "xw3Z_MRiM4g",
    "zz8X3h0slfE",
    "hmJOg19wrRU"
   ]
  },
  {
   "t": "자음은 R부터",
   "d": "R.1 기본 자세 → R.2 blends → R.3~R.9 (ar/or/ire/ear/air/er/RL) → Dark L → TH → T 변이음 → p/k → z → f/p → v/b → sh → zh.",
   "items": [
    "dWdsgNzeg0k",
    "LYkuvB0slyY",
    "NAJaYA1Y18Q",
    "qmPUoMSU34g",
    "2HXx_PhpIEw",
    "7vX4o4KVspk",
    "ha4u4TdNoPU",
    "r6oYykBADsc",
    "9foHiDXd0kY",
    "3C92lVClSeU",
    "H3oD5lbAvqI",
    "6qzhW3GiMFQ",
    "VRGTZhBtCEU",
    "c1WjEGXTWOg",
    "gn1teiNd19Q",
    "MQH-k1aEkGs",
    "Y-sYctRpmK8",
    "eU5AxodEhbA",
    "rVY1-ObAIPI",
    "w0Ir81Pb2mg",
    "3QB7oMzSbdk",
    "P6_alpxh6HA",
    "c4hCmV9Rke8",
    "mtvVCA8sL_8"
   ]
  },
  {
   "t": "채널 공식 공부 순서",
   "d": "초급/중급/고급 '잉클 공부 순서'(각 85편) 재생목록과 노하우 #6 영상에서 레벨별 순서를 안내한다.",
   "items": [
    "LMZNbUfMZy0",
    "x8r8gBp0K8A",
    "JQy_A9nyDnU"
   ]
  }
 ]
};
