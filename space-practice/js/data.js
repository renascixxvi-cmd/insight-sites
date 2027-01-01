/* 공간 미감 연습실 — 데이터
   가구 크기·공간 유형·팔레트·퀴즈 문제를 모아 둔 파일입니다.
   단위: cm. 가구의 "앞"은 회전 0도일 때 아래쪽(+y)입니다. */
window.SP = window.SP || {};

SP.DEF = {
  bedQ:    { n: '퀸 침대', w: 160, d: 210, kind: 'bed', access: 'sides' },
  bedS:    { n: '슈퍼싱글 침대', w: 110, d: 200, kind: 'bed', access: 'sides' },
  night:   { n: '협탁', w: 45, d: 40, kind: 'side' },
  ward:    { n: '옷장', w: 120, d: 60, kind: 'storage', tall: 1, front: 60, access: 'front' },
  dresser: { n: '서랍장', w: 80, d: 45, kind: 'storage', front: 50, access: 'front' },
  shelf:   { n: '책장', w: 80, d: 30, kind: 'storage', tall: 1, front: 50, access: 'front' },
  desk:    { n: '책상', w: 120, d: 60, kind: 'desk', front: 70, access: 'front' },
  sofa3:   { n: '3인 소파', w: 210, d: 90, kind: 'sofa', access: 'front', seats: 3 },
  sofa2:   { n: '2인 소파', w: 160, d: 85, kind: 'sofa', access: 'front', seats: 2 },
  arm:     { n: '1인 체어', w: 80, d: 80, kind: 'chair', access: 'front', seats: 1 },
  ctable:  { n: '커피테이블', w: 110, d: 55, kind: 'ctable' },
  tv:      { n: 'TV장', w: 180, d: 40, kind: 'tv' },
  rug:     { n: '러그', w: 200, d: 140, kind: 'rug', floor: 1 },
  plant:   { n: '화분', w: 40, d: 40, kind: 'plant' },
  lamp:    { n: '스탠드', w: 35, d: 35, kind: 'lamp' },
  fridge:  { n: '냉장고', w: 70, d: 70, kind: 'kitchen', tall: 1, front: 70, access: 'front' },
  t2:      { n: '2인 테이블', w: 70, d: 70, kind: 'table', chairs: 'both', seats: 2, access: 'all' },
  t4:      { n: '4인 테이블', w: 120, d: 80, kind: 'table', chairs: 'both', seats: 4, access: 'all' },
  t6:      { n: '6인 테이블', w: 180, d: 90, kind: 'table', chairs: 'both', seats: 6, access: 'all' },
  tr:      { n: '원형 4인 테이블', w: 90, d: 90, kind: 'table', chairs: 'round', seats: 4, access: 'all' },
  bar:     { n: '바 테이블', w: 160, d: 45, kind: 'table', chairs: 'front', seats: 4, access: 'all' },
  counter: { n: '주문 카운터', w: 240, d: 70, kind: 'counter', front: 120, back: 80, access: 'front' },
  show:    { n: '쇼케이스', w: 120, d: 60, kind: 'counter', front: 90, access: 'front' },
  sink:    { n: '싱크대', w: 200, d: 60, kind: 'kitchen', front: 90, access: 'front' },
  kitchen: { n: '주방', w: 500, d: 220, kind: 'kitchen', front: 100, access: 'front' },
  art:     { n: '작품 가벽', w: 220, d: 20, kind: 'art', tall: 1, front: 100, access: 'front' },
  pedestal:{ n: '전시대', w: 50, d: 50, kind: 'pedestal' },
  bench:   { n: '벤치', w: 160, d: 45, kind: 'bench', seats: 3 }
};
// 3D 높이(cm). 치수를 바꾸면 이 값을 기준으로 늘이고 줄여요
SP.defH = k => ({ ward: 200, shelf: 180, fridge: 180, art: 230, pedestal: 100, bench: 45, desk: 73, ctable: 40, side: 55, dresser: 90, bedQ: 90, bedS: 90, sofa3: 84, sofa2: 84, arm: 84, tv: 122, bar: 105, counter: 105, show: 100, sink: 92, kitchen: 240, plant: 110, lamp: 164, rug: 2, t2: 90, t4: 90, t6: 90, tr: 90, night: 55 })[k] || 75;

/* 공간 유형. doors/wins: wall t(위) b(아래) l(왼쪽) r(오른쪽), at = 벽을 따라 잰 가운데 위치 */
SP.SCEN = [
  {
    id: 'one', n: '원룸', W: 330, H: 600, type: 'home',
    brief: '3.3×6m 원룸 (약 6평). 현관 옆에 싱크대가 붙어 있어요.',
    goal: '잠자는 곳·일하는 곳·먹는 곳을 나누고, 현관에서 안쪽까지 막힘없이 걸어 들어가게',
    doors: [{ wall: 'b', at: 70, w: 90 }],
    wins: [{ wall: 't', at: 165, w: 200 }],
    fixed: [{ k: 'sink', x: 300, y: 480, rot: 90, ax: 'r' }],
    lib: ['bedS', 'bedQ', 'night', 'ward', 'dresser', 'desk', 'shelf', 'fridge', 't2', 'sofa2', 'arm', 'ctable', 'tv', 'rug', 'plant', 'lamp'],
    req: [['bed', '침대'], ['desk', '책상'], ['storage', '옷장이나 서랍장']],
    rules: ['bed', 'doorBed'],
    principles: [
      '현관 → 주방 → 생활 → 잠자리 순으로, 안쪽으로 갈수록 사적인 공간을 둬요.',
      '주 통로는 75~90cm, 아무리 좁아도 60cm는 남겨요.',
      '침대 옆에 오르내릴 60cm, 옷장 앞 60cm, 책상 앞 의자 자리 70cm.',
      '옷장·책장처럼 키 큰 가구는 창을 가리지 않게 벽 쪽으로.'
    ],
    example: [
      { k: 'bedS', x: 100, y: 55, rot: 270 },
      { k: 'night', x: 22.5, y: 130, rot: 0 },
      { k: 'ward', x: 30, y: 260, rot: 270 },
      { k: 'desk', x: 300, y: 180, rot: 90 },
      { k: 'fridge', x: 295, y: 335, rot: 90 },
      { k: 't2', x: 95, y: 425, rot: 90 },
      { k: 'plant', x: 300, y: 100, rot: 0 }
    ],
    why: [
      '침대를 창가 안쪽 끝에 두어 현관에서 가장 멀어요.',
      '싱크대·냉장고·식탁을 현관 가까이 모아 먹는 구역을 만들었어요.',
      '침대 아래쪽 긴 면이 비어 있어 오르내리기 편해요.',
      '책상은 침대와 반대쪽 벽에 두어 쉬는 곳과 일하는 곳이 나뉘어요.'
    ]
  },
  {
    id: 'living', n: '거실', W: 480, H: 420, type: 'home',
    brief: '4.8×4.2m 거실. 위쪽이 발코니 창, 왼쪽 벽에 출입문.',
    goal: '소파와 TV를 마주 보게 두고, 앉는 자리까지 편하게 들어가게',
    doors: [{ wall: 'l', at: 340, w: 90 }],
    wins: [{ wall: 't', at: 240, w: 300 }],
    fixed: [],
    lib: ['sofa3', 'sofa2', 'arm', 'ctable', 'tv', 'rug', 'shelf', 'night', 'plant', 'lamp'],
    req: [['sofa', '소파'], ['tv', 'TV장'], ['ctable', '커피테이블']],
    rules: ['living'],
    principles: [
      '시청 거리는 55~65인치 기준 약 2~3.8m. 소파 앞면과 TV 앞면 사이로 재요.',
      '커피테이블은 소파에서 30~50cm. 손이 닿고 다리도 편한 거리예요.',
      '소파는 TV를 정면으로 보게. 창을 등지면 화면에 빛이 덜 비쳐요.',
      '러그는 소파 앞다리가 올라갈 만큼 크게 깔면 가구가 한 덩어리로 보여요.'
    ],
    example: [
      { k: 'rug', x: 330, y: 200, rot: 90 },
      { k: 'tv', x: 20, y: 200, rot: 270 },
      { k: 'sofa3', x: 435, y: 200, rot: 90 },
      { k: 'ctable', x: 320, y: 200, rot: 90 },
      { k: 'plant', x: 455, y: 30, rot: 0 },
      { k: 'lamp', x: 455, y: 345, rot: 0 },
      { k: 'arm', x: 200, y: 60, rot: 0 }
    ],
    why: [
      '소파와 TV가 서로 정면으로 마주 보고, 거리는 약 3.5m예요.',
      '커피테이블이 소파에서 약 40cm 떨어져 있어요.',
      '러그 위에 테이블과 소파 앞부분이 함께 올라가 거실이 한 구역으로 묶여요.',
      '문에서 소파 앞까지 가구에 막히지 않고 들어가요.'
    ]
  },
  {
    id: 'bed', n: '침실', W: 360, H: 400, type: 'home',
    brief: '3.6×4m 침실. 왼쪽 벽에 창, 아래쪽 오른편에 문.',
    goal: '침대 머리를 벽에 붙이고, 양옆과 옷장 앞에 여유를 두기',
    doors: [{ wall: 'b', at: 300, w: 90 }],
    wins: [{ wall: 'l', at: 200, w: 150 }],
    fixed: [],
    lib: ['bedQ', 'bedS', 'night', 'ward', 'dresser', 'desk', 'shelf', 'arm', 'rug', 'plant', 'lamp'],
    req: [['bed', '침대'], ['storage', '옷장이나 서랍장']],
    rules: ['bed'],
    principles: [
      '침대 머리는 벽에 붙여요. 등 뒤가 막혀야 마음이 편하고 협탁도 둘 수 있어요.',
      '침대 옆 통로 60cm. 퀸 침대는 두 사람이 쓰니 양쪽 45cm 이상.',
      '옷장 앞은 문을 열고 서 있을 60~70cm.',
      '문을 열었을 때 침대가 바로 정면에 보이지 않으면 더 아늑해요.'
    ],
    example: [
      { k: 'rug', x: 180, y: 190, rot: 0 },
      { k: 'bedQ', x: 180, y: 105, rot: 0 },
      { k: 'night', x: 77.5, y: 20, rot: 0 },
      { k: 'night', x: 282.5, y: 20, rot: 0 },
      { k: 'ward', x: 60, y: 370, rot: 180 },
      { k: 'dresser', x: 337.5, y: 260, rot: 90 },
      { k: 'lamp', x: 30, y: 30, rot: 0 }
    ],
    why: [
      '침대 머리가 위쪽 벽에 붙어 있고 양쪽에 협탁이 있어요.',
      '침대 양옆이 각각 1m씩 비어 두 사람 모두 편하게 오르내려요.',
      '옷장은 창이 없는 아래쪽 벽에 두어 빛을 막지 않아요.',
      '문 바로 앞에 침대가 보이지 않고, 서랍장이 문 옆 벽을 채워요.'
    ]
  },
  {
    id: 'cafe', n: '카페', W: 800, H: 600, type: 'shop', seatsMin: 16,
    brief: '8×6m 카페 (약 14.5평). 아래쪽이 거리 쪽 창, 가운데에 입구.',
    goal: '입구 → 주문 → 자리로 흐름이 끊기지 않게, 16석 이상',
    doors: [{ wall: 'b', at: 400, w: 100 }],
    wins: [{ wall: 'b', at: 170, w: 220 }, { wall: 'b', at: 630, w: 220 }, { wall: 'l', at: 300, w: 200 }],
    fixed: [],
    lib: ['counter', 'show', 't2', 't4', 'tr', 'bar', 'sofa2', 'arm', 'ctable', 'shelf', 'plant'],
    req: [['counter', '주문 카운터']],
    rules: ['shop', 'counter'],
    principles: [
      '입구에서 카운터가 바로 보이고, 줄 설 자리 120cm를 비워요.',
      '카운터 뒤 바리스타 작업 공간 80~100cm.',
      '손님·서빙 통로는 90cm 이상, 의자 뒤로 지나가려면 의자 끝에서 60cm 이상.',
      '창가에는 바 테이블을 두면 좌석도 늘고 거리에서도 활기 있어 보여요.'
    ],
    example: [
      { k: 'counter', x: 560, y: 140, rot: 0 },
      { k: 'show', x: 380, y: 145, rot: 0 },
      { k: 't4', x: 150, y: 120, rot: 90 },
      { k: 't4', x: 150, y: 340, rot: 90 },
      { k: 't2', x: 620, y: 360, rot: 90 },
      { k: 'bar', x: 170, y: 577.5, rot: 180 },
      { k: 'bar', x: 630, y: 577.5, rot: 180 },
      { k: 'plant', x: 300, y: 560, rot: 0 },
      { k: 'plant', x: 500, y: 560, rot: 0 }
    ],
    why: [
      '입구에서 가운데 통로로 곧장 카운터까지 가요.',
      '카운터 앞 120cm, 뒤 90cm가 비어 있어요.',
      '창가 바 테이블 8석 + 4인 2개 + 2인 1개로 18석이에요.',
      '테이블 사이 통로가 대부분 90cm 이상이에요.'
    ]
  },
  {
    id: 'rest', n: '식당', W: 800, H: 900, type: 'shop', seatsMin: 24,
    brief: '8×9m 식당 (약 22평). 위쪽 오른편이 주방, 아래 왼편이 입구.',
    goal: '주방 앞 서빙 통로를 지키고, 24석 이상을 2·4·6인으로 섞기',
    doors: [{ wall: 'b', at: 150, w: 100 }],
    wins: [{ wall: 'l', at: 500, w: 300 }, { wall: 'b', at: 550, w: 300 }],
    fixed: [{ k: 'kitchen', x: 550, y: 110, rot: 0, ax: 'r' }],
    lib: ['t2', 't4', 't6', 'tr', 'bar', 'counter', 'shelf', 'plant'],
    req: [['table', '테이블']],
    rules: ['shop'],
    principles: [
      '주방 앞에는 서빙 통로 100cm 이상을 비워요.',
      '테이블 사이(의자 끝끼리) 90cm, 입구에서 주방까지 주 통로는 90~120cm.',
      '2인·4인·6인을 섞으면 손님 수가 달라도 자리를 덜 낭비해요.',
      '입구에서 홀 전체가 보이면 손님이 빈자리를 쉽게 찾아요.'
    ],
    example: [
      { k: 't6', x: 145, y: 130, rot: 90 },
      { k: 't2', x: 150, y: 400, rot: 90 },
      { k: 't2', x: 150, y: 560, rot: 90 },
      { k: 't4', x: 380, y: 410, rot: 0 },
      { k: 't4', x: 620, y: 410, rot: 0 },
      { k: 't4', x: 380, y: 700, rot: 0 },
      { k: 't4', x: 620, y: 700, rot: 0 },
      { k: 'plant', x: 30, y: 870, rot: 0 }
    ],
    why: [
      '주방 앞 100cm가 그대로 서빙 통로로 남아 있어요.',
      '4인 테이블을 격자로 놓아 사이 통로가 110~120cm예요.',
      '6인 1개, 4인 4개, 2인 2개로 26석이에요.',
      '입구 쪽이 열려 있어 들어오자마자 홀이 한눈에 보여요.'
    ]
  }
];

SP.SCEN.push(
  {
    id: 'gallery', n: '전시장', W: 1000, H: 700, type: 'shop',
    brief: '10×7m 전시장. 아래쪽 가운데가 입구.',
    goal: '가벽으로 관람 순서를 만들고, 작품 앞에 물러서서 볼 거리를 두기',
    doors: [{ wall: 'b', at: 500, w: 160 }], wins: [{ wall: 'l', at: 350, w: 200 }], fixed: [],
    lib: ['art', 'pedestal', 'bench', 'counter', 'shelf', 'plant'],
    req: [['art', '작품 가벽']], rules: [],
    principles: ['작품 앞은 물러서서 볼 100cm 이상을 비워요.', '관람 통로는 90cm 이상이면 서로 비켜 갈 수 있어요.', '입구에서 첫 장면이 되는 작품 하나를 정해요.', '벤치는 큰 작품 맞은편에 둬요.'],
    example: [{ k: 'art', x: 240, y: 230, rot: 0 }, { k: 'art', x: 760, y: 230, rot: 0 }, { k: 'art', x: 500, y: 80, rot: 0 }, { k: 'pedestal', x: 170, y: 540, rot: 0 }, { k: 'pedestal', x: 830, y: 540, rot: 0 }, { k: 'bench', x: 500, y: 450, rot: 0 }],
    why: ['입구에서 정면 안쪽 작품이 먼저 보여요.', '좌우 가벽이 가운데 길을 만들어 줘요.', '작품 앞에 물러설 자리가 넉넉해요.']
  },
  {
    id: 'books', n: '서점', W: 600, H: 500, type: 'shop',
    brief: '6×5m 작은 서점. 아래쪽 오른편이 입구.',
    goal: '벽을 책장으로 두르고 가운데에 머무는 자리를 만들기',
    doors: [{ wall: 'b', at: 450, w: 100 }], wins: [{ wall: 'b', at: 180, w: 220 }], fixed: [],
    lib: ['shelf', 'counter', 't2', 't4', 'tr', 'arm', 'sofa2', 'bench', 'pedestal', 'plant', 'lamp'],
    req: [['storage', '책장']], rules: [],
    principles: ['책장 앞은 서서 고를 수 있게 비워요.', '통로는 90cm면 두 사람이 비켜 가요.', '키 큰 책장은 창을 피해 벽에 붙여요.', '앉아 읽는 자리는 주 통로에서 조금 비켜 둬요.'],
    example: [{ k: 'shelf', x: 60, y: 15, rot: 0 }, { k: 'shelf', x: 145, y: 15, rot: 0 }, { k: 'shelf', x: 230, y: 15, rot: 0 }, { k: 'shelf', x: 315, y: 15, rot: 0 }, { k: 'shelf', x: 15, y: 150, rot: 270 }, { k: 'shelf', x: 15, y: 240, rot: 270 }, { k: 't2', x: 270, y: 250, rot: 0 }, { k: 'arm', x: 540, y: 60, rot: 0 }, { k: 'plant', x: 570, y: 180, rot: 0 }],
    why: ['두 벽이 책장으로 이어져 서점다운 배경이 돼요.', '가운데 테이블 둘레로 돌아다닐 수 있어요.', '창과 입구 쪽은 비워 밝게 열어 뒀어요.']
  },
  {
    id: 'empty', n: '빈 공간', W: 600, H: 500, type: 'home',
    brief: '6×5m 빈 공간. 크기와 모양을 바꿔 가 본 공간을 옮겨 보세요.',
    goal: '좋아하는 공간을 치수대로 옮기고 걸어 보기',
    doors: [{ wall: 'b', at: 300, w: 90 }], wins: [{ wall: 't', at: 300, w: 200 }], fixed: [],
    lib: Object.keys(SP.DEF).filter(k => k !== 'kitchen'),
    req: [], rules: [],
    principles: ['먼저 벽 손잡이로 실제 크기를 맞춰요.', '큰 가구부터 놓고 통로를 확인해요.', 'A안과 B안을 만들어 비교해요.'],
    example: [], why: ['빈 공간에는 정해진 예시가 없어요.']
  }
);

/* 색 연습: 면별 추천 색 */
SP.SWATCH = {
  wall:    [['화이트', '#f4f2ee'], ['웜화이트', '#efe8dc'], ['그레이지', '#d9d3c9'], ['세이지', '#b9c2b0'], ['더스티블루', '#b7c4cc'], ['버터', '#f1e3b5'], ['테라코타', '#c97b5a'], ['차콜', '#4a4a4c']],
  accentWall: [['올리브', '#6f7552'], ['딥그린', '#2f4a46'], ['네이비', '#2f3a52'], ['테라코타', '#c56a45'], ['로즈', '#c99a92'], ['차콜', '#3b3b3d'], ['샌드', '#cbbfae'], ['버건디', '#6e2f36']],
  ceiling: [['화이트', '#ffffff'], ['웜화이트', '#f6f1e7'], ['라이트그레이', '#e6e6e3'], ['벽과 같은 색', 'same']],
  floor:   [['애쉬', '#d9c3a0'], ['화이트오크', '#d8c7a8'], ['오크', '#c49a6c'], ['월넛', '#7b5238'], ['그레이 타일', '#b5b3ae'], ['콘크리트', '#9e9d99'], ['테라조', '#ddd6cc'], ['블랙', '#2e2d2b']],
  sofa:    [['아이보리', '#ece4d6'], ['라이트그레이', '#c8c8c6'], ['차콜', '#3d3d40'], ['카멜', '#b5844f'], ['올리브', '#6f7552'], ['네이비', '#2f3a52'], ['테라코타', '#b5603f'], ['머스터드', '#c9a03a']],
  rug:     [['크림', '#e8e0cf'], ['오트밀', '#d3c7b2'], ['그레이', '#a9a7a2'], ['러스트', '#a55a3c'], ['블루그레이', '#8996a0'], ['블랙', '#2b2b2b']],
  wood:    [['메이플', '#d4b48a'], ['오크', '#b88a5a'], ['티크', '#946235'], ['월넛', '#634330'], ['에보니', '#2d2420'], ['화이트워시', '#e2d8c8']],
  accent:  [['머스터드', '#d4a237'], ['테라코타', '#c4602f'], ['코발트', '#2f5d9c'], ['에메랄드', '#2f7a5e'], ['버건디', '#7a2e3a'], ['블러시', '#e3a6a0'], ['브라스', '#b49a5a'], ['블랙', '#1e1e1e']]
};

SP.SURF = [
  ['wall', '벽'], ['accentWall', '포인트 벽·하부 패널'], ['ceiling', '천장'], ['floor', '바닥'],
  ['sofa', '소파'], ['rug', '러그'], ['wood', '나무 가구'], ['accent', '포인트 소품']
];

SP.PATTERNS = [['none', '무지'], ['stripe', '스트라이프'], ['check', '체크'], ['dot', '도트'], ['diamond', '다이아'], ['linen', '리넨 질감'], ['wainscot', '웨인스코팅(하부 패널)']];
SP.FLOORS = [['plank', '원목 마루'], ['tile', '타일'], ['concrete', '콘크리트'], ['carpet', '카펫']];

SP.PRESETS = [
  { n: '스칸디나비안', d: '밝은 벽과 애쉬 바닥, 회색 소파에 푸른 포인트 하나.',
    s: { wall: '#f2f0eb', accentWall: '#b7c4cc', accentOn: false, ceiling: '#ffffff', floor: '#d9c3a0', floorType: 'plank', pattern: 'none', sofa: '#b8bcbf', rug: '#e6e1d6', wood: '#c9a77c', accent: '#4f6d7a' } },
  { n: '미드센추리 모던', d: '짙은 초록 포인트 벽, 월넛과 머스터드, 주황 소품.',
    s: { wall: '#ece6da', accentWall: '#2f4a46', accentOn: true, ceiling: '#fbf8f2', floor: '#8a5a3b', floorType: 'plank', pattern: 'none', sofa: '#c98a3c', rug: '#d8cdb8', wood: '#6b4129', accent: '#c4502f' } },
  { n: '재팬디', d: '베이지 톤온톤에 리넨 질감, 올리브로 차분하게.',
    s: { wall: '#e9e2d4', accentWall: '#cbbfae', accentOn: false, ceiling: '#f6f2ea', floor: '#c7a982', floorType: 'plank', pattern: 'linen', sofa: '#d2c4a8', rug: '#bfb29b', wood: '#a07d57', accent: '#57604a' } },
  { n: '모던 모노톤', d: '흰색·회색·검정에 브라스 포인트.',
    s: { wall: '#e7e7e5', accentWall: '#3b3b3d', accentOn: true, ceiling: '#fafafa', floor: '#9d9d9a', floorType: 'concrete', pattern: 'none', sofa: '#2c2c2e', rug: '#cfcfcc', wood: '#7a6a5a', accent: '#b49a6a' } },
  { n: '프렌치 빈티지', d: '하부 패널 벽, 세이지 소파에 로즈 포인트.',
    s: { wall: '#e8dfd3', accentWall: '#cbbfae', accentOn: false, ceiling: '#f7f3ec', floor: '#9c7350', floorType: 'plank', pattern: 'wainscot', sofa: '#7d8f7a', rug: '#c9a99a', wood: '#5e4433', accent: '#b3696a' } },
  { n: '지중해 테라코타', d: '테라코타 포인트 벽과 타일 바닥, 코발트 소품.',
    s: { wall: '#f3ece0', accentWall: '#c56a45', accentOn: true, ceiling: '#fffaf2', floor: '#d8b48f', floorType: 'tile', pattern: 'none', sofa: '#ddcdb2', rug: '#b9845f', wood: '#8b6545', accent: '#2f5d7c' } }
];

/* 퀴즈: base 프리셋에 바꾼 값(a, b)을 덮어써서 두 방을 만들어요. good = 더 조화로운 쪽 */
SP.QUIZ = [
  { base: 0, a: {}, b: { ceiling: '#5a5a5a' }, good: 'a',
    q: '어느 방이 더 넓고 높아 보일까요?',
    why: '천장이 벽보다 어두우면 위에서 눌러 내려오는 느낌이 들어 층고가 낮아 보여요. 천장은 벽과 같거나 더 밝게 두는 게 기본이에요.' },
  { base: 0, a: { wall: '#c4502f', accentWall: '#c4502f' }, b: { accent: '#c4502f' }, good: 'b',
    q: '같은 주황을 썼어요. 어느 쪽이 더 편안할까요?',
    why: '채도가 높은 색은 넓은 면적에 쓰면 눈이 피로해요. 쿠션·액자처럼 10% 안팎의 작은 면적에 쓰면 포인트가 돼요.' },
  { base: 2, a: { wall: '#c9b9a0', floor: '#c4ad8c' }, b: {}, good: 'b',
    q: '어느 방이 공간의 경계가 더 또렷할까요?',
    why: '벽과 바닥의 명도가 비슷하면 경계가 흐려져 공간이 뭉개져 보여요. 바닥을 벽보다 확실히 어둡거나 밝게 두면 형태가 살아나요.' },
  { base: 0, a: { wall: '#b9c2b0', sofa: '#b5603f', rug: '#2f3a52', accent: '#d4a237', floor: '#7b5238', wood: '#d4b48a' }, b: {}, good: 'b',
    q: '어느 방이 더 정돈돼 보일까요?',
    why: '서로 다른 색이 비슷한 크기로 많이 섞이면 주인공이 없어 산만해요. 넓은 바탕색 하나, 보조색 하나, 작은 포인트 하나로 정리하면 차분해져요.' },
  { base: 2, a: { wood: '#8a4b2c' }, b: { wood: '#c7a982' }, good: 'b',
    q: '바닥은 같아요. 나무 가구 색은 어느 쪽이 더 자연스러울까요?',
    why: '나무색이 애매하게 다르면(노란 오크 + 붉은 체리) 실수처럼 보여요. 바닥과 같은 톤으로 맞추거나, 아주 밝은 바닥 + 아주 짙은 가구처럼 확실히 다르게 해요.' },
  { base: 1, a: { wall: '#9fb5c9', accentWall: '#9fb5c9', accentOn: false }, b: {}, good: 'b',
    q: '월넛 바닥과 머스터드 소파에 어울리는 벽은 어느 쪽일까요?',
    why: '차가운 파랑 벽이 따뜻한 갈색·노랑과 큰 면적으로 부딪히면 온도감이 갈라져요. 한쪽 온도를 바탕으로 깔고, 반대 온도는 작은 포인트로만 써요.' },
  { base: 3, a: { sofa: '#e7e7e5' }, b: {}, good: 'b',
    q: '모노톤 방에서 소파가 더 잘 드러나는 쪽은?',
    why: '소파가 벽과 같은 색이면 배경에 묻혀요. 무채색만 쓸 때는 명도 차이(밝음–중간–어두움)로 가구의 형태를 보여 줘요.' },
  { base: 5, a: {}, b: { accent: '#b9845f' }, good: 'a',
    q: '테라코타 벽에 맞춘 소품 색, 어느 쪽이 더 생기 있을까요?',
    why: '소품을 러그와 같은 주황 계열로 맞추면 포인트가 사라져요. 테라코타의 반대편인 코발트(보색)를 조금 넣으면 서로를 더 선명하게 살려 줘요.' }
];
