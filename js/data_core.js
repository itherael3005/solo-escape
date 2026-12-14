/* 데이터: 성격, 상대, 길, 코디, 장소, 주제, 단서 글 */
(function () {
  const S = (globalThis.SOLO = globalThis.SOLO || {});
  const D = (S.DATA = S.DATA || {});

  /* 난이도 숫자는 전부 여기 한 곳. 바꾸면 성공률이 달라진다(보고서 표 참고). */
  D.TUNE = {
    gateBase: { date1: 1.7, date2: -2.3, confess: -3.27 }, // 관문 기본 통과 확률. date1 = 애프터로 가는 판정(1213night: 진짜 박살낸 판만 떨어지게 높게), 애프터 연락은 따로 굴리지 않는다
    afterMax: 0.97,     // 애프터로 가는 판정의 최대 통과 확률
    ideal: {            // 이상형 외모 점수별: gate=애프터·고백 판정 이동, own=본인 외모 1점당 그 판정 보정, meet=만남 자체가 꼬일 확률, ownMeet=본인 외모 1점당 그 확률 감소
      1: { gate: 0.3, own: 0, meet: 0, ownMeet: 0 },
      2: { gate: 0.15, own: 0, meet: 0, ownMeet: 0 },
      3: { gate: 0, own: 0, meet: 0, ownMeet: 0 },
      4: { gate: -0.15, own: 0.03, meet: 0.25, ownMeet: 0.05 },
      5: { gate: -0.3, own: 0.05, meet: 0.5, ownMeet: 0.07 },
    },
    early: { k: 0.015, from: 7, max: 0.03 }, // 첫 데이트 끝에 바로 고백: 통과 확률 = k x (그날 호감 - from), 최대 max
    trapScale: 1.0,     // 모솔 함정 보기 결과가 호감에 주는 배율
    poopMax: 2,         // 한 판에 급똥 계열 사건 최대 횟수
    monoP: 0.6,         // 장면마다 주인공 속마음이 뜰 확률
    gateK: 0.3,        // 좋은 선택 1점이 통과 확률을 올리는 폭(1213night 0.22→0.3: 애프터를 쉽게 한 만큼 뒤 판정에서 실력 차가 나게)
    confessTotalK: 0.05, // 고백: 이번 기회 전체 호감이 주는 보너스(1213night 0.02→0.05)
    approachScale: 1.0, // 만날 길 성공 확률 배율
    redPenalty: 0.1,    // 크게 망한 사건 1회당 다음 관문 감점
    noise: 0.4,         // 선택 점수에 섞는 운 크기
    gateLuck: 0.0,      // 관문 확률에 더하는 고정값(전체 쉬움/어려움 한 방에 조절)
    eventShift: 0.0,    // 돌발상황 성공 확률 전체 이동
    maxChances: 6,
    cluesFriend: 3, cluesApp: 2, cluesClub: 1, cluesWedding: 1, cluesHunt: 0,
    tasteHint: { friend: 0.8, app: 1, hunt: 0.5, club: 0.8, wedding: 0.7 }, // 만날 길별로 옷 취향 단서가 나올 확률
    wrongPenalty: 1.0,  // 틀린 선택 점수 배율
    approachMiss: -0.8, // 만날 길이 꼬였을 때(억지로 잡힌 만남) 깎이는 호감
    preCarry: 0.5,      // 첫 만남·톡에서 쌓인 호감 중 첫 데이트로 이어지는 몫
    evMeet: 1.0, evChat: 0.6, evDate1b: 0.35, evDate2b: 0.35, evConfess: 0.75, // 단계별 돌발상황이 터질 확률(첫 데이트 1번째·애프터 1번째는 항상)
    evScale: 0.7,       // 돌발상황 결과가 호감에 주는 영향 배율
    chaosEnd: 22,       // 한 판에 이만큼 사건을 겪으면 '사건 사고 수집가' 엔딩
    legendEnd: 2,       // 급똥 계열을 이만큼 겪으면 '화장실의 전설' 엔딩(1213night: 상한 poopMax가 2라 3→2)
  };

  D.TONES = ['shy', 'bold', 'serious', 'playful', 'cool', 'warm'];
  D.TONE_NAME = { shy: '샤이', bold: '자신감', serious: '진지', playful: '장난', cool: '무심', warm: '다정' };
  D.OPP = { shy: 'bold', bold: 'shy', serious: 'playful', playful: 'serious', cool: 'warm', warm: 'cool' };

  D.PERS = {
    shy: { emo: '🙈', name: '샤이한 사람', desc: '낯을 가리지만 속이 깊다. 톡에서 진심이 잘 통한다. 헌팅은 거의 불가능.', mod: { talk: -1, mind: 1 }, route: { hunt: -0.28, friend: 0.08, app: 0.04 }, chat: 0.7, ev: -0.08, conf: 0.08, val: 0.1 },
    bold: { emo: '😎', name: '자신감 뿜뿜', desc: '일단 들이대고 본다. 헌팅·고백이 강하다. 톡은 과하기 쉽고 멘탈이 약하다.', mod: { talk: 1, mind: -1 }, route: { hunt: 0.25, club: 0.03, friend: -0.02 }, chat: -0.3, ev: 0.04, conf: 0.07, val: 0 },
    serious: { emo: '🧐', name: '진지한 사람', desc: '소개·결혼식 같은 점잖은 자리에 강하다. 가치관 대화가 믿음직. 돌발에 뻣뻣하다.', mod: { money: 1, talk: -1 }, route: { friend: 0.06, wedding: 0.05, hunt: -0.1 }, chat: -0.1, ev: -0.1, conf: 0.06, val: 0.2 },
    playful: { emo: '🤪', name: '장난꾸러기', desc: '웃기면 해결된다고 믿는다. 돌발상황에 강하다. 진지한 대화에서 약하다.', mod: { talk: 1, money: -1 }, route: { club: 0.08, hunt: 0.08, friend: -0.03 }, chat: 0.3, ev: 0.1, conf: -0.03, val: 0 },
    cool: { emo: '😶', name: '무심한 사람', desc: '쿨한 척이 몸에 뱄다. 앱·톡은 편하지만 고백은 힘들고 정이 안 붙는다.', mod: { style: 1, talk: -1 }, route: { app: 0.1, hunt: -0.03, wedding: -0.04 }, chat: 0.2, ev: 0.08, conf: 0.07, val: 0.4 },
    warm: { emo: '🥰', name: '다정한 사람', desc: '말 한마디가 따뜻하다. 모임·결혼식에 강하다. 헌팅은 못 한다.', mod: { mind: 1, style: -1 }, route: { wedding: 0.06, club: 0.05, hunt: -0.08 }, chat: 0.1, ev: 0, conf: -0.15, val: 0.2 },
  };

  D.STATS = { style: ['💈', '외모'], talk: ['💬', '말솜씨'], fit: ['💪', '체력'], money: ['💰', '돈'], mind: ['🧘', '멘탈'] };
  D.STAT_DESC = { style: '본인 외모: 코디 점수·높은 이상형 공략', talk: '대화 점수', fit: '활동 데이트·모임', money: '비싼 데이트 계산', mind: '돌발상황·관문 버티기' };

  /* 가치관 7가지: 질문, 답(나/상대 같은 글) */
  D.VAL = {
    marriage: { q: '그런데 결혼에 대해서는 어떻게 생각해요?', label: '결혼', opts: [
      '좋은 사람 만나면 결혼은 빨리 하고 싶어요.', '결혼은 때가 되면 자연스럽게 하는 거라고 생각해요.', '결혼은 아직 잘 모르겠어요. 천천히 생각해 보려고요.', '결혼은 꼭 안 해도 된다고 생각해요.'] },
    work: { q: '일은 어떤 쪽이에요? 일이 먼저예요, 삶이 먼저예요?', label: '일', opts: [
      '일이 우선이에요. 성과 내는 게 재밌어요.', '일도 삶도 균형이 중요하다고 생각해요.', '삶이 우선이에요. 칼퇴가 최고예요.', '적게 일하고 적게 쓰는 게 목표예요.'] },
    money: { q: '돈은 어떻게 쓰는 편이에요?', label: '돈', opts: [
      '저는 모으는 쪽이에요. 가계부 쓰는 게 취미예요.', '적당히 모으고 적당히 써요.', '쓸 땐 쓰는 편이에요. 경험이 남는 거죠.', '지금 쓰는 게 남는 거라고 생각해요.'] },
    weekend: { q: '주말에는 보통 뭐 해요?', label: '주말', opts: [
      '주말엔 집이 최고예요. 침대와 한 몸이에요.', '가끔 나가요. 평소엔 집에서 쉬는 편이고요.', '주말엔 자주 나가요. 약속 잡는 게 좋아요.', '주말에 집에 있으면 몸이 아파요. 밖에서 살아요.'] },
    contact: { q: '연락은 어느 정도가 편해요?', label: '연락', opts: [
      '하루 종일 틈틈이 연락하는 게 좋아요.', '틈날 때 자주 연락하는 편이에요.', '하루에 한두 번이면 충분해요.', '용건 있을 때만 연락하는 게 편해요.'] },
    family: { q: '가족과는 어떻게 지내요?', label: '가족', opts: [
      '가족이랑 아주 가까워요. 매주 모여요.', '명절엔 꼭 모이고 평소에도 연락해요.', '각자 독립해서 사는 게 좋은 가족이라고 생각해요.', '가족과는 거의 따로 지내요. 서로 편해요.'] },
    ex: { q: '연애는 많이 해 봤어요? 전 연애 얘기 좀 해 줘요.', label: '연애 경험', opts: [
      '사실 모태솔로예요. 솔직히 서툴 거예요. ㅎㅎ', '길게 만난 적은 없어요. 이제 진짜 만나고 싶어요.', '몇 번 있었죠 뭐. 그냥 평범하게요.', '연애요? 나름 고수죠. 많이 해 봤어요.'] },
  };
  D.VAL_ORDER = ['marriage', 'work', 'money', 'weekend', 'contact', 'family', 'ex'];

  /* 상대 8명: facts는 'like:톤' 'dis:톤' len emoji speed topic place disPlace taste trait val */
  const mk = (o) => {
    const f = [];
    o.like.forEach((t) => f.push('like:' + t));
    f.push('dis:' + o.dis);
    f.push('len:' + o.len, 'emoji:' + o.emoji, 'speed:' + o.speed);
    o.topics.forEach((t) => f.push('topic:' + t));
    o.places.forEach((t) => f.push('place:' + t));
    f.push('disPlace:' + o.disPlace, 'taste:' + o.taste, 'trait:' + o.trait);
    D.VAL_ORDER.forEach((k, i) => f.push('val:' + k + ':' + o.val[i]));
    o.facts = f;
    return o;
  };
  D.PEOPLE = [
    mk({ id: 'maru', name: '마루', job: '식당 주방장', emo: ['👩‍🍳', '👨‍🍳'], routes: ['friend', 'app', 'wedding', 'hunt'], like: ['warm', 'playful'], dis: 'cool', len: 'long', emoji: 'y', speed: 'fast', topics: ['food', 'family'], places: ['meal', 'walk'], disPlace: 'expo', taste: 'casual', trait: 'easy', val: [0, 1, 1, 2, 0, 0, 0],
      win: '마루가 주방에서 가져온 듯한 따끈한 국물을 건넸다. "사귀는 기념으로 오늘은 제가 쏩니다. 재료 원가로." 첫 데이트 코스는 새벽 시장이 됐다.', friend: '마루는 "너는 내 단골손님이야" 하고 선언했다. 연인은 아니지만 국밥은 평생 공짜가 됐다.' }),
    mk({ id: 'bori', name: '보리', job: '도서관 사서', emo: ['👩‍🏫', '👨‍🏫'], routes: ['friend', 'app', 'club', 'wedding'], like: ['shy', 'serious'], dis: 'bold', len: 'long', emoji: 'n', speed: 'slow', topics: ['hobby', 'dream'], places: ['expo', 'cafe'], disPlace: 'amuse', taste: 'clean', trait: 'neat', val: [1, 2, 0, 0, 2, 2, 1],
      win: '보리는 조용히 책갈피를 건넸다. 뒷면에 작은 글씨로 "우리 사귀어요."가 적혀 있었다. 두 사람은 도서관 열람실에서 눈으로만 데이트하는 커플이 됐다.', friend: '보리는 책 한 권을 추천해 주었다. 제목은 「좋은 친구가 되는 법」. 우리는 독서 친구가 됐다.' }),
    mk({ id: 'narae', name: '나래', job: '여행 가이드', emo: ['👩‍✈️', '👨‍✈️'], routes: ['app', 'hunt', 'club', 'wedding'], like: ['bold', 'playful'], dis: 'shy', len: 'short', emoji: 'y', speed: 'fast', topics: ['funny', 'dream'], places: ['amuse', 'active'], disPlace: 'walk', taste: 'sporty', trait: 'easy', val: [2, 0, 2, 3, 3, 2, 2],
      win: '나래는 대답 대신 놀이기구 줄에서 외쳤다. "사귀자! 단, 이거 타고 나서!" 비명과 함께 사귀기로 했다. 정확히는 내리고 나서 기억한다.', friend: '나래는 "우리 여행 친구 하자" 하며 항공권 가격 비교표를 보냈다. 연인은 아니지만 여행은 같이 가기로 했다.' }),
    mk({ id: 'danu', name: '단우', job: '프로그램 개발자', emo: ['👩‍💻', '👨‍💻'], routes: ['app', 'club', 'wedding', 'friend'], like: ['cool', 'serious'], dis: 'warm', len: 'short', emoji: 'n', speed: 'slow', topics: ['hobby', 'work'], places: ['movie', 'cafe'], disPlace: 'meal', taste: 'cozy', trait: 'neat', val: [2, 1, 0, 0, 3, 3, 1],
      win: '단우가 모니터 대신 나를 보며 말했다. "…오류 없음. 사귀자." 이게 단우식 최고 수준의 고백이라는 걸 나중에 알았다.', friend: '단우는 "당신은 내 몇 안 되는 안정 버전 친구야"라고 했다. 칭찬이다. 아마도.' }),
    mk({ id: 'handeun', name: '해든', job: '병원 간호사', emo: ['👩‍⚕️', '👨‍⚕️'], routes: ['friend', 'club', 'wedding', 'app'], like: ['warm', 'serious'], dis: 'playful', len: 'long', emoji: 'n', speed: 'slow', topics: ['family', 'food'], places: ['walk', 'cafe'], disPlace: 'amuse', taste: 'clean', trait: 'easy', val: [1, 1, 0, 1, 1, 1, 0],
      win: '해든은 야간 근무 끝에 나를 보자마자 웃었다. "고백 받는 건 제일 좋은 처방이네요." 둘의 첫 약속은 퇴근길 아침 산책이었다.', friend: '해든은 비타민을 한 통 안겨 주었다. "친구로서 건강 챙겨요." 사랑은 아니지만 영양은 충분해졌다.' }),
    mk({ id: 'raon', name: '라온', job: '프리랜서 디자이너', emo: ['👩‍🎨', '👨‍🎨'], routes: ['app', 'hunt', 'club', 'friend'], like: ['playful', 'cool'], dis: 'serious', len: 'short', emoji: 'y', speed: 'slow', topics: ['dream', 'funny', 'hobby'], places: ['expo', 'movie'], disPlace: 'meal', taste: 'casual', trait: 'easy', val: [3, 3, 3, 2, 2, 3, 3],
      win: '라온이 냅킨에 고백 문구를 그림으로 그려 주었다. 그림은 엉망이었지만 "사귀자"는 읽혔다. 냅킨은 액자에 들어갔다.', friend: '라온은 내 얼굴을 그려 주며 "친구는 모델이 필요해"라고 했다. 모델료는 커피 한 잔이다.' }),
    mk({ id: 'sodam', name: '소담', job: '구청 직원', emo: ['👩‍💼', '👨‍💼'], routes: ['friend', 'wedding', 'club', 'app'], like: ['serious', 'warm'], dis: 'playful', len: 'long', emoji: 'n', speed: 'fast', topics: ['work', 'family'], places: ['meal', 'walk'], disPlace: 'active', taste: 'clean', trait: 'neat', val: [0, 2, 0, 0, 1, 0, 2],
      win: '소담은 결재 서류처럼 정중하게 말했다. "교제 신청, 승인합니다." 도장은 없었지만 손을 잡아 주었다.', friend: '소담은 "좋은 분이세요. 친구로 신청 가능할까요?"라고 했다. 승인했다.' }),
    mk({ id: 'yesol', name: '예솔', job: '헬스 트레이너', emo: ['🏋️‍♀️', '🏋️‍♂️'], routes: ['hunt', 'club', 'app', 'friend'], like: ['bold', 'cool'], dis: 'warm', len: 'short', emoji: 'y', speed: 'fast', topics: ['hobby', 'food'], places: ['active', 'walk'], disPlace: 'movie', taste: 'sporty', trait: 'easy', val: [1, 0, 1, 2, 2, 2, 1],
      win: '예솔은 웃으며 내 어깨를 툭 쳤다. "좋아요. 대신 내일부터 새벽 운동 같이 가는 거예요?" 사귀기로 한 순간 내일 새벽 6시도 확정됐다.', friend: '예솔은 "너 의지 약하지 않네. 운동 친구 하자"라고 했다. 건강한 친구를 얻었다.' }),
  ];

  D.ROUTES = [
    { id: 'friend', emo: '🤝', t: '지인에게 소개 부탁하기', d: '친구가 소개해 준다. 귀띔을 많이 얻는다.', base: 0.8, clues: 'cluesFriend', head: '친구가 말했다. "걔 진짜 괜찮은 사람이야. 내가 말해 놨어."',
      win: '친구가 약속을 잡아 줬다. 엄청 생색을 낸다. "밥 한 번 사라."', lose: '친구가 "나도 요즘 바빠서…" 하며 읽씹했다. 우정이 시험대에 올랐다.', ctx: { name: '카페 소개팅', form: 1.5 }, pre: '친구의 귀띔' },
    { id: 'app', emo: '📱', t: '소개팅 앱에서 찾기', d: '프로필 사진을 고르다 세 시간이 간다. 프로필에서 단서를 얻는다.', base: 0.7, clues: 'cluesApp', head: '프로필 사진 고르기에 세 시간을 썼다. 결국 첫 번째 사진을 올렸다.',
      win: '매칭 알림이 울렸다! 심장이 알림음을 따라 뛰었다.', lose: '좋아요 0개. 프로필 사진 속 내 눈은 반쯤 감겨 있었다.', ctx: { name: '저녁 식사 자리', form: 2 }, pre: '상대 프로필' },
    { id: 'hunt', emo: '🚶', t: '헌팅(길거리에서 말 걸기)', d: '용기가 필요하다. 단서는 거의 없다.', base: 0.36, clues: 'cluesHunt', head: '길 건너편에 눈이 마주친 사람이 있다. 다리가 후들거린다.',
      win: '"저기요…" 한마디에 상대가 멈췄다! 이어폰까지 빼 줬다. 커피 한 잔은 괜찮다고 했다.', lose: '"저기요…" 했는데 상대는 이어폰을 끼고 사라졌다. 나는 길 묻는 사람이 됐다.', ctx: { name: '길거리 즉석 커피', form: 1 }, pre: '' },
    { id: 'club', emo: '🥾', t: '동호회·모임 나가기', d: '같이 활동하며 친해진다. 체력이 필요할 때도 있다.', base: 0.66, clues: 'cluesClub', head: '일요일 아침, 모임 장소에 나갔다. 사람들이 이미 다 모여 있다.',
      win: '뒤풀이에서 옆자리가 비어 있었다. 자연스럽게 말을 텄다.', lose: '다들 단체 사진만 찍고 흩어졌다. 총무가 회비만 받아 갔다.', ctx: { name: '가벼운 산행 모임', form: 0 }, pre: '옆에서 들린 말' },
    { id: 'wedding', emo: '💒', t: '친구 결혼식 하객으로 가기', d: '하객 테이블에서 우연히 만난다. 정장이 필요하다.', base: 0.62, clues: 'cluesWedding', head: '친구 결혼식. 신부 쪽 하객석에서 눈이 마주친 사람이 있다.',
      win: '식이 끝나고 하객 테이블에서 옆자리 사람과 말을 텄다.', lose: '축의금만 내고 뷔페만 먹었다. 갈비찜은 훌륭했다.', ctx: { name: '친구 결혼식', form: 3 }, pre: '하객석에서 들은 말' },
  ];

  /* 코디 */
  D.OUTFITS = [
    { id: 'shirt', t: '셔츠에 슬랙스', form: 2, warm: 1, cool: 1, tag: 'clean', good: '단정한 인상이다. 무난하고 믿음이 간다.', bad: '"음… 회사 가세요?" 소리를 들을 뻔했다.' },
    { id: 'suit', t: '위아래 풀 정장', form: 3, warm: 2, cool: 0, tag: 'formal', good: '정장 핏이 좋다. 마치 중요한 계약 자리 같다.', bad: '아무도 정장 입고 오라고 안 했다. 혼자 사회자가 됐다.' },
    { id: 'hood', t: '후드티에 청바지', form: 1, warm: 2, cool: 1, tag: 'casual', good: '편안한 인상이다. 부담 없이 웃을 수 있다.', bad: '무난하다 못해 동네 마트 차림이다.' },
    { id: 'track', t: '트레이닝복 세트', form: 0, warm: 1, cool: 1, tag: 'sporty', good: '활동적인 사람이라는 인상이다.', bad: '"방금 헬스장 나오셨어요?" 땀도 안 났는데.' },
    { id: 'hike', t: '등산복 풀세트', form: 0.2, warm: 2, cool: 1, tag: 'sporty', good: '준비된 사람이다. 진정한 산악인 포스.', bad: '산이 아닌 곳에서 등산복은 화려했다. 형광색이 눈을 찔렀다.' },
    { id: 'padding', t: '롱패딩 + 목도리', form: 1, warm: 3, cool: 0, tag: 'cozy', good: '따뜻해 보인다. 곰 인형 같은 안정감.', bad: '패딩 속에서 땀이 났다. 곰이 사우나에 들어간 꼴이다.' },
    { id: 'linen', t: '린넨 반팔에 면바지', form: 1.5, warm: 0, cool: 3, tag: 'clean', good: '시원하고 깔끔한 여름 느낌이다.', bad: '반팔 때문에 닭살이 돋았다. 몸이 말을 한다.' },
    { id: 'weird', t: '형광 멜빵에 깃털 모자(개성 폭발)', form: 0.5, warm: 1, cool: 1, tag: 'casual', quirky: true, good: '개성이 넘친다. 보자마자 웃음이 터졌다.', bad: '사람들이 우리 쪽을 쳐다봤다. 상대는 모른 척 지나가려 했다.' },
    { id: 'pajama', t: '아무거나 입은 잠옷 바지', form: -1, warm: 1, cool: 1, tag: 'cozy', base: -1, good: '편안함이 지나쳐 귀엽다는 반응도 있다.', bad: '바지의 곰 무늬가 먼저 인사했다.' },
  ];

  D.VENUES = [
    { id: 'cafe', emo: '☕', t: '분위기 좋은 카페', cost: 1, out: false, line: '창가 자리에 앉았다. 음악이 잔잔하다.' },
    { id: 'meal', emo: '🍲', t: '맛집에서 식사', cost: 2, out: false, line: '줄이 길었지만 앉았다. 김이 모락모락.' },
    { id: 'movie', emo: '🎬', t: '영화관', cost: 2, out: false, line: '팝콘을 반반 샀다. 영화는 대화 없이 끝난다.' },
    { id: 'walk', emo: '🌳', t: '공원 산책', cost: 0, out: true, line: '벤치 근처에서 오리 가족이 지나간다.' },
    { id: 'expo', emo: '🖼️', t: '전시·박물관 구경', cost: 1, out: false, line: '작품보다 서로의 표정을 더 많이 본 것 같다.' },
    { id: 'amuse', emo: '🎡', t: '놀이공원', cost: 3, out: true, line: '줄이 길다. 비명 소리가 멀리서 들린다.' },
    { id: 'active', emo: '🧗', t: '클라이밍·볼링 같은 활동', cost: 2, out: false, active: true, line: '신발을 빌려 신었다. 이미 웃기다.' },
  ];

  D.TOPICS = [
    { id: 'hobby', t: '취미 이야기', tone: 'warm', s: '요즘 빠진 취미가 뭐예요? 하고 물어본다.' },
    { id: 'work', t: '일 이야기', tone: 'serious', s: '요즘 하는 일은 어때요? 하고 물어본다.' },
    { id: 'food', t: '음식 이야기', tone: 'warm', s: '제일 좋아하는 음식이 뭐예요? 하고 묻는다.' },
    { id: 'family', t: '가족·고향 이야기', tone: 'warm', s: '고향은 어디예요? 가족은요? 하고 묻는다.' },
    { id: 'funny', t: '웃긴 실수담', tone: 'playful', s: '내 흑역사를 하나 꺼낸다.' },
    { id: 'dream', t: '꿈과 계획 이야기', tone: 'serious', s: '앞으로 하고 싶은 게 뭐예요? 하고 묻는다.' },
    { id: 'praise', t: '칭찬하기', tone: 'bold', s: '"오늘 정말 멋져 보여요"라고 말한다.' },
  ];

  /* 단서 글: 상대가 직접 하는 말 */
  const C = (D.CLUE = {});
  C['like:warm'] = '다정한 사람이 좋아요. 말 한마디가 따뜻한 사람이요.';
  C['like:bold'] = '머뭇거리는 것보다 확 다가와 주는 사람이 멋있더라고요.';
  C['like:shy'] = '조용하고 낯 가리는 사람이 은근히 매력 있다고 생각해요.';
  C['like:serious'] = '진중하고 말에 무게가 있는 사람이 좋아요.';
  C['like:playful'] = '같이 있으면 웃게 해 주는 사람이 최고예요.';
  C['like:cool'] = '서로 적당히 쿨한 사이가 편해요.';
  C['dis:warm'] = '너무 다정다감한 말투는 솔직히 오글거려요.';
  C['dis:bold'] = '너무 들이대는 사람은 부담스러워요.';
  C['dis:shy'] = '계속 눈치만 보는 사람은 답답하더라고요.';
  C['dis:serious'] = '농담 하나 없이 딱딱하면 숨 막혀요.';
  C['dis:playful'] = '장난이 너무 가벼운 사람은 좀 별로예요.';
  C['dis:cool'] = '무심한 척하는 사람은 정이 떨어져요.';
  C['len:long'] = '저는 톡을 길게 쓰는 걸 좋아해요. 짧은 답장은 성의 없어 보이더라고요.';
  C['len:short'] = '저는 톡은 짧고 굵은 게 좋아요. 길면 읽다 지쳐요.';
  C['emoji:y'] = '이모티콘 없으면 허전해요. 표정이 안 보이잖아요 ㅎㅎ';
  C['emoji:n'] = '이모티콘 많이 쓰는 건 좀 유치해 보이더라고요.';
  C['speed:fast'] = '저는 답장 바로 하는 편이에요. 늦으면 신경 쓰이더라고요.';
  C['speed:slow'] = '저는 답장이 느린 편이에요. 하루 지나서 답할 때도 있어요.';
  C['topic:hobby'] = '취미 얘기하면 밤새 말할 수 있어요.';
  C['topic:work'] = '일 얘기 하는 거 좋아해요. 요즘 완전 몰입 중이에요.';
  C['topic:food'] = '맛있는 거 얘기가 제일 좋아요. 먹는 얘기만 해도 행복해요.';
  C['topic:family'] = '가족 얘기, 고향 얘기 듣는 거 좋아해요.';
  C['topic:funny'] = '웃긴 실수담 듣는 걸 제일 좋아해요. 그런 얘기 해 주세요.';
  C['topic:dream'] = '미래 계획 얘기 나누는 거 좋아해요. 꿈 있는 사람이 멋있어요.';
  C['topic:praise'] = '칭찬 받으면 기분 좋아요. 솔직하게 해 주면 더 좋고요.';
  C['place:cafe'] = '조용한 카페에서 얘기하는 게 제일 좋아요.';
  C['place:meal'] = '같이 맛집 가는 거 좋아해요. 먹으면서 친해지잖아요.';
  C['place:movie'] = '영화관 가는 거 좋아해요. 보고 나서 수다 떨기도 좋고요.';
  C['place:walk'] = '날씨 좋은 날 걷는 거 좋아해요. 공원이 최고예요.';
  C['place:expo'] = '전시회나 박물관 구경하는 걸 좋아해요.';
  C['place:amuse'] = '놀이공원 가면 소리 지르며 스트레스 풀어요!';
  C['place:active'] = '몸 쓰는 활동 좋아해요. 볼링이나 클라이밍 같은 거요.';
  C['disPlace:cafe'] = '카페는 좀 지루해요. 앉아서 얘기만 하는 건 답답해요.';
  C['disPlace:meal'] = '식당에서 마주 앉아 먹는 건 어색해서 별로예요.';
  C['disPlace:movie'] = '영화관 데이트는 별로예요. 대화가 없잖아요.';
  C['disPlace:walk'] = '걷는 건 질색이에요. 다리 아파요.';
  C['disPlace:expo'] = '전시회는 졸려요. 박물관만 가면 하품이 나와요.';
  C['disPlace:amuse'] = '놀이공원은 사람 많아서 싫어요. 줄만 서다 끝나잖아요.';
  C['disPlace:active'] = '땀 흘리는 건 질색이에요. 데이트에선 더요.';
  C['taste:casual'] = '편한 캐주얼 입은 사람이 좋아요. 후드티 같은 거요.';
  C['taste:clean'] = '깔끔하게 입은 사람이 좋더라고요. 셔츠 같은 거요.';
  C['taste:sporty'] = '스포티하게 입은 사람이 보기 좋아요. 건강해 보이잖아요.';
  C['taste:formal'] = '정장이나 갖춰 입은 모습에 약해요.';
  C['taste:cozy'] = '포근해 보이는 옷이 좋아요. 편해 보이는 사람이요.';
  C['trait:easy'] = '저는 털털한 편이에요. 웬만한 건 웃고 넘겨요.';
  C['trait:neat'] = '저는 좀 깔끔한 편이에요. 민망하거나 더러운 건 질색이에요.';
  D.VAL_ORDER.forEach((k) => D.VAL[k].opts.forEach((t, i) => (C['val:' + k + ':' + i] = t)));

  /* 옷 취향 단서: 대놓고 말하지 않고 만날 길마다 다른 장면으로 흘린다. taste -> 길 -> 글 */
  D.TASTE_HINT = {
    casual: {
      friend: '친구가 흘리듯 말했다. "걔는 단추 달린 옷이 목을 조른대. 모자 달린 게 마음이 놓인다나."',
      app: '프로필 사진 속 옷에 모자 끈이 한쪽만 길게 늘어져 있다. 한 줄 소개: 힘 빼고 삽니다.',
      hunt: '스쳐 지나갈 때 상대의 모자 끈이 바람에 흔들렸다. 청바지는 오래 입은 티가 난다.',
      club: '옆에서 누가 웃으며 말했다. "그 모자 달린 옷, 오늘도 입고 오셨네요."',
      wedding: '하객 중 유일하게 정장 대신 단정한 평상복으로 온 사람이 있다. 본인만 편해 보인다.',
    },
    clean: {
      friend: '친구가 흘리듯 말했다. "걔는 옷에 주름 하나 있으면 하루 종일 그것만 쳐다봐."',
      app: '프로필 사진 속 옷깃이 칼같이 서 있다. 한 줄 소개: 주름은 죄입니다.',
      hunt: '스쳐 지나갈 때 상대의 소매 끝 단추가 정확히 채워진 게 보였다. 구겨진 곳이 한 군데도 없다.',
      club: '모임에서 혼자 손수건으로 의자부터 닦는 사람이 있다. 옷에 먼지 한 톨 없다.',
      wedding: '상대는 소스가 튈까 봐 무릎에 냅킨을 세 장 깔았다. 소매 끝이 눈부시게 하얗다.',
    },
    sporty: {
      friend: '친구가 흘리듯 말했다. "걔는 약속 장소까지 늘 뛰다시피 와. 땀 마르는 옷만 입고."',
      app: '프로필 사진 배경이 어느 운동장 트랙이다. 한 줄 소개: 땀 흘린 뒤의 샤워가 인생의 맛.',
      hunt: '상대의 신발이 눈에 들어왔다. 끈이 꽉 묶인 러닝화였고 발걸음이 가벼웠다.',
      club: '다들 몸 풀 때 혼자 이미 땀이 나 있는 사람이 있다. 몸에 붙는 옷이 자연스럽다.',
      wedding: '상대는 하객 중 유일하게 계단을 두 칸씩 올랐다. 정장 어깨가 꽉 낀다.',
    },
    cozy: {
      friend: '친구가 흘리듯 말했다. "걔는 나올 때 이불 한 장 두르고 나오는 느낌이야. 따뜻하면 일단 합격."',
      app: '프로필 사진은 담요를 둘러 얼굴만 나왔다. 한 줄 소개: 겨울잠 자는 중, 깨우지 마세요.',
      hunt: '상대는 목도리에 코까지 묻고 걷고 있었다. 눈만 보이는데 포근하다.',
      club: '모임 중 혼자 무릎담요를 들고 온 사람이 있다. 다들 "그거 어디서 사요" 하고 묻는다.',
      wedding: '상대는 식 내내 뷔페 대신 따뜻한 국물만 마시며 숄을 여미고 있었다.',
    },
  };

  /* 만날 길이 꼬였을 때도 사람은 만난다: 억지로 잡힌 만남 */
  const RESCUE = {
    friend: '그런데 친구가 미안했는지 다른 사람을 급히 불러냈다. "오늘 당장 된대. 기대는 하지 마." {n이} 숨을 헐떡이며 도착했다.',
    app: '사흘 뒤 새벽, 자다가 잘못 누른 좋아요에 {n이} 매칭을 눌렀다. 서로 실수 같지만 일단 만나기로 했다.',
    hunt: '도망치듯 들어간 카페가 만석이라 방금 그 사람과 합석하게 됐다. {n은} "아까 길 묻던 분 맞죠?"라고 물었다.',
    club: '집에 가려는데 총무가 "{n} 씨도 혼자 남았네. 둘이 커피라도 마셔" 하며 등을 떠밀었다. 거절할 틈이 없었다.',
    wedding: '뷔페 줄에서 마지막 갈비찜 한 조각을 {n과} 동시에 집었다. 둘 다 놓지 않았다. 어쩌다 같은 테이블에 앉게 됐다.',
  };
  D.ROUTES.forEach((r) => (r.rescue = RESCUE[r.id]));

  D.WEATHER = [{ id: 'sun', t: '맑음 ☀️' }, { id: 'rain', t: '비 ☔' }, { id: 'cold', t: '쌀쌀함 🥶' }, { id: 'hot', t: '때아닌 더위 🥵' }];

  /* 반응 */
  D.REACT = {
    good: ['{n은} 눈을 반짝이며 고개를 끄덕였다.', '{n이} 크게 웃었다. 분위기가 따뜻해졌다.', '{n은} 몸을 앞으로 기울였다. 관심의 신호다.', '{n은} "오, 그거 좋아요!"라고 했다.'],
    mid: ['{n은} "아~ 그렇구나요" 하며 무난하게 받았다.', '{n은} 컵을 한 모금 마셨다. 반응은 미지근.', '{n은} 고개를 끄덕였다. 끄덕임의 의미는 알 수 없었다.'],
    bad: ['{n의} 미소가 0.5초 굳었다.', '{n은} 갑자기 휴대폰을 확인했다.', '{n은} "아… 네…"라고 했다. 점 세 개가 묵직했다.', '{n은} 대답 대신 먼 데를 봤다.'],
  };
  D.CHATREACT = {
    good: ['ㅋㅋㅋ 좋아요!', '오 저도요 ㅎㅎ', '헐 완전 공감이에요', '좋네요! 기대돼요'],
    mid: ['네~', '아 그렇구나요', '음 알겠어요', '그렇군요'],
    bad: ['아 네…', '…ㅎㅎ', '그렇군요… (읽음)', '음… 네'],
  };
  D.EMO_Y = ['😊', '😆', '🥰', '✨'];
})();
