/* 픽셀 그림: 외부 그림 없이 코드로 그린다. 128x48 캔버스를 화면 폭에 맞춰 키운다(pixelated).
   한 번에 하나의 장면만 움직인다. 화면 밖·탭 숨김이면 멈추고, '움직임 줄이기' 기기에서는 정지 그림. */
(function () {
  const S = (globalThis.SOLO = globalThis.SOLO || {});
  const W = 128, H = 48, BASE = 44, FPS = 12;
  const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  let cur = null; // { cv, ctx, draw, visible, t0 }
  let raf = 0, last = 0;

  /* ---------- 팔레트 ---------- */
  const SKIN = '#f6c9a0', INK = '#2a1e22', PINK = '#ff7aa2', WHITE = '#ffffff';
  const HAIR = { shy: '#3b3b5c', bold: '#a8342a', serious: '#2b2b2b', playful: '#d9801a', cool: '#151515', warm: '#7d4426' };
  const PTOP = { shy: '#7c8fd6', bold: '#e04646', serious: '#5b6470', playful: '#ffb020', cool: '#333a44', warm: '#f08aa8' };
  const OUT = {
    shirt: { top: '#f4f4f4', bot: '#34406b' }, suit: { top: '#22252e', bot: '#22252e', acc: 'tie' }, hood: { top: '#8f96a3', bot: '#3d5a9a' },
    track: { top: '#c8324a', bot: '#c8324a', stripe: '#ffffff' }, hike: { top: '#9be01e', bot: '#2c5f3a' }, padding: { top: '#6b4b2e', bot: '#333333', puff: true },
    linen: { top: '#efe6cf', bot: '#b59a6b' }, weird: { top: '#e6ff3a', bot: '#ff3ab0', acc: 'feather' }, pajama: { top: '#ffc0d8', bot: '#ffc0d8', dots: '#ff6f9f' },
  };
  /* 상대 8명: 직업이 보이는 소품 */
  const PEO = {
    maru: { hair: '#5a3a22', top: '#fbfbfb', bot: '#444444', acc: 'chef' }, bori: { hair: '#1e1e1e', top: '#5f8f5a', bot: '#6b4b2e', acc: 'glasses' },
    narae: { hair: '#4a2b1a', top: '#ff8a3a', bot: '#3a4a6b', acc: 'cap' }, danu: { hair: '#202020', top: '#7d7d86', bot: '#30343e', acc: 'glasses' },
    handeun: { hair: '#3d2a1e', top: '#9cc9e8', bot: '#9cc9e8' }, raon: { hair: '#2aa39a', top: '#8a5cc8', bot: '#2b2b2b', acc: 'beret', stripe: '#d9c4ff' },
    sodam: { hair: '#151515', top: '#2c3e66', bot: '#2c3e66', acc: 'tie' }, yesol: { hair: '#6a3d1e', top: '#222222', bot: '#8a8a8a', acc: 'band' },
  };

  function R(c, x, y, w, h, col) { c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), w, h); }
  const blink = (t) => t % 3200 < 140;

  /* ---------- 사람 그리기 ---------- */
  function person(c, x, t, o) {
    const pose = o.pose || 'idle';
    let dy = 0, dx = 0;
    if (pose === 'idle') dy = Math.floor(t / 700) % 2 ? 0 : -1; // 숨쉬기
    if (pose === 'jump') dy = -Math.round(Math.abs(Math.sin(t / 160)) * 4);
    if (pose === 'cross' || pose === 'shake') dx = Math.floor(t / 70) % 2 ? 1 : -1; // 다리 꼬며 떨기
    if (pose === 'slump') dy = 1;
    if (pose === 'fall') { c.save(); c.translate(Math.round(x + 3), BASE - 3); c.rotate(-Math.PI / 2); c.translate(-Math.round(x + 3), -(BASE - 3)); }
    x += dx; const b = BASE + dy;
    const top = o.top, bot = o.bot;
    // 다리
    if (pose === 'run') { const f = Math.floor(t / 110) % 2; R(c, x + (f ? 0 : 2), b - 6, 2, 5, bot); R(c, x + (f ? 4 : 3), b - 6, 2, 5, bot); R(c, x + (f ? 0 : 2), b - 1, 3, 1, INK); R(c, x + (f ? 4 : 3), b - 1, 3, 1, INK); }
    else if (pose === 'cross') { R(c, x + 2, b - 6, 2, 5, bot); R(c, x + 3, b - 5, 2, 4, bot); R(c, x + 1, b - 1, 3, 1, INK); R(c, x + 3, b - 1, 3, 1, INK); }
    else { R(c, x + 1, b - 6, 2, 5, bot); R(c, x + 4, b - 6, 2, 5, bot); R(c, x + 1, b - 1, 2, 1, INK); R(c, x + 4, b - 1, 2, 1, INK); }
    // 몸
    const wide = o.puff ? 1 : 0;
    R(c, x - 1 - wide, b - 13, 9 + wide * 2, 7, top);
    if (o.stripe) R(c, x - 1, b - 10, 9, 1, o.stripe);
    if (o.dots) { R(c, x, b - 12, 1, 1, o.dots); R(c, x + 4, b - 9, 1, 1, o.dots); R(c, x + 6, b - 12, 1, 1, o.dots); }
    if (o.acc === 'tie') R(c, x + 3, b - 13, 1, 5, '#c8324a');
    if (o.robe) { R(c, x - 2, b - 13, 11, 12, o.robe); R(c, x + 3, b - 12, 1, 1, '#ffe14a'); }
    // 팔
    const armUp = pose === 'jump' || pose === 'cheer';
    if (armUp) { R(c, x - 3, b - 17, 2, 5, top); R(c, x + 8, b - 17, 2, 5, top); R(c, x - 3, b - 18, 2, 1, SKIN); R(c, x + 8, b - 18, 2, 1, SKIN); }
    else if (pose === 'cross') { R(c, x, b - 10, 7, 2, top); R(c, x + 2, b - 10, 3, 2, SKIN); } // 배를 감싼 손
    else { R(c, x - 2 - wide, b - 12, 1, 5, top); R(c, x + 8 + wide, b - 12, 1, 5, top); R(c, x - 2 - wide, b - 7, 1, 1, SKIN); R(c, x + 8 + wide, b - 7, 1, 1, SKIN); }
    if (o.staff) { R(c, x + 10, b - 22, 1, 20, '#8a5a2b'); R(c, x + 9, b - 24, 3, 3, Math.floor(t / 200) % 2 ? '#ffe14a' : '#ff9df0'); }
    // 머리
    const hy = b - 20;
    R(c, x, hy, 7, 7, o.strain ? '#f3a08a' : SKIN);
    R(c, x - 1, hy - 1, 9, 2, o.hair);
    if (o.long) { R(c, x - 1, hy + 1, 1, 7, o.hair); R(c, x + 7, hy + 1, 1, 7, o.hair); } else { R(c, x - 1, hy + 1, 1, 2, o.hair); R(c, x + 7, hy + 1, 1, 2, o.hair); }
    // 얼굴
    const face = o.face || 'neutral';
    if (blink(t + (o.seed || 0)) || face === 'strain') { R(c, x + 1, hy + 3, 2, 1, INK); R(c, x + 4, hy + 3, 2, 1, INK); }
    else if (face === 'happy') { R(c, x + 1, hy + 2, 1, 1, INK); R(c, x + 2, hy + 3, 1, 1, INK); R(c, x + 4, hy + 3, 1, 1, INK); R(c, x + 5, hy + 2, 1, 1, INK); }
    else { R(c, x + 1, hy + 3, 1, 2, INK); R(c, x + 5, hy + 3, 1, 2, INK); }
    if (face === 'happy') { R(c, x + 2, hy + 5, 3, 1, '#c0405a'); R(c, x, hy + 4, 1, 1, PINK); R(c, x + 6, hy + 4, 1, 1, PINK); }
    else if (face === 'sad') { R(c, x + 2, hy + 6, 3, 1, INK); R(c, x + 2, hy + 5, 1, 1, INK); R(c, x + 4, hy + 5, 1, 1, INK); }
    else if (face === 'shock') R(c, x + 3, hy + 5, 2, 2, INK);
    else if (face === 'strain') { R(c, x + 2, hy + 5, 1, 1, INK); R(c, x + 3, hy + 6, 1, 1, INK); R(c, x + 4, hy + 5, 1, 1, INK); }
    else R(c, x + 2, hy + 5, 3, 1, INK);
    if (o.cold) { R(c, x, hy, 7, 1, '#bfe6ff'); R(c, x - 1, hy + 2, 1, 1, '#bfe6ff'); }
    // 소품
    const a = o.acc;
    if (a === 'chef') { R(c, x, hy - 5, 7, 4, WHITE); R(c, x - 1, hy - 6, 9, 2, WHITE); }
    if (a === 'glasses') { R(c, x, hy + 2, 3, 1, INK); R(c, x + 4, hy + 2, 3, 1, INK); R(c, x + 3, hy + 2, 1, 1, INK); }
    if (a === 'cap') { R(c, x - 1, hy - 2, 9, 2, '#ffd23a'); R(c, x + 6, hy, 4, 1, '#ffd23a'); }
    if (a === 'beret') { R(c, x - 2, hy - 3, 10, 2, '#c8324a'); R(c, x + 3, hy - 4, 1, 1, '#c8324a'); }
    if (a === 'band') R(c, x - 1, hy + 1, 9, 1, '#e03a3a');
    if (a === 'feather') { R(c, x + 1, hy - 3, 6, 2, '#2a9df4'); R(c, x + 6, hy - 7, 1, 5, '#ff3ab0'); R(c, x + 7, hy - 8, 1, 2, '#ff3ab0'); }
    if (o.hat === 'wizard') { R(c, x - 2, hy - 1, 11, 1, '#5b2a86'); R(c, x, hy - 3, 7, 2, '#5b2a86'); R(c, x + 1, hy - 5, 5, 2, '#5b2a86'); R(c, x + 2, hy - 7, 3, 2, '#5b2a86'); R(c, x + 3, hy - 9, 2, 2, '#5b2a86'); R(c, x + 2, hy - 4, 1, 1, '#ffe14a'); }
    if (pose === 'fall') c.restore();
  }

  /* ---------- 효과 ---------- */
  function heart(c, x, y, col) { R(c, x, y, 2, 1, col); R(c, x + 3, y, 2, 1, col); R(c, x - 1, y + 1, 7, 2, col); R(c, x, y + 3, 5, 1, col); R(c, x + 1, y + 4, 3, 1, col); R(c, x + 2, y + 5, 1, 1, col); }
  function hearts(c, x, t) { for (let i = 0; i < 3; i++) { const k = ((t / 30 + i * 18) % 54); heart(c, x + i * 5 - 4, 24 - k * 0.45, PINK); } }
  function sweat(c, x, t) { const k = Math.floor(t / 150) % 6; R(c, x + 9, BASE - 20 + k, 1, 2, '#6ec6ff'); R(c, x - 3, BASE - 18 + ((k + 3) % 6), 1, 2, '#6ec6ff'); }
  function freeze(c, x, t) { R(c, x - 2, BASE - 23, 12, 1, '#bfe6ff'); if (Math.floor(t / 400) % 2) { R(c, x + 9, BASE - 26, 1, 1, INK); R(c, x + 11, BASE - 26, 1, 1, INK); R(c, x + 13, BASE - 26, 1, 1, INK); } }
  function qmark(c, x, y) { R(c, x, y, 3, 1, INK); R(c, x + 3, y + 1, 1, 2, INK); R(c, x + 1, y + 3, 2, 1, INK); R(c, x + 1, y + 5, 1, 1, INK); }
  function bolt(c, x, y, t) { if (Math.floor(t / 120) % 2) { R(c, x, y, 2, 1, '#ffd23a'); R(c, x + 1, y + 1, 2, 1, '#ffd23a'); R(c, x, y + 2, 2, 1, '#ffd23a'); R(c, x + 1, y + 3, 2, 1, '#ffd23a'); } }
  function puff(c, x, y, t) { const r = 1 + (Math.floor(t / 120) % 4); R(c, x - r, y - r, r * 2, r * 2, 'rgba(150,200,90,0.75)'); R(c, x - r - 3, y - 1, r, r, 'rgba(150,200,90,0.5)'); }
  function rain(c, t) { for (let i = 0; i < 26; i++) { const x = (i * 37 + Math.floor(t / 20)) % W, y = (i * 23 + Math.floor(t / 12)) % H; R(c, x, y, 1, 2, 'rgba(110,170,230,0.8)'); } }
  function dog(c, x, t) { const j = Math.floor(t / 150) % 2 ? -2 : 0; R(c, x, BASE - 5 + j, 7, 3, '#c98b4b'); R(c, x + 6, BASE - 8 + j, 3, 3, '#c98b4b'); R(c, x + 8, BASE - 7 + j, 1, 1, INK); R(c, x, BASE - 2 + j, 1, 2, '#c98b4b'); R(c, x + 5, BASE - 2 + j, 1, 2, '#c98b4b'); R(c, x - 1, BASE - 6 + j + (Math.floor(t / 90) % 2), 1, 2, '#c98b4b'); }
  function bird(c, t) { const x = (Math.floor(t / 25) % (W + 20)) - 10, f = Math.floor(t / 120) % 2; R(c, x, 6, 4, 2, '#6b6b7b'); R(c, x - 2 + f, 5 - f, 2, 1, '#6b6b7b'); R(c, x + 4 - f, 5 - f, 2, 1, '#6b6b7b'); if (x > 30 && x < 60) R(c, x + 1, 9 + (x - 30), 1, 1, WHITE); }
  function spray(c, x, t) { const k = Math.floor(t / 90) % 5; for (let i = 0; i < 6; i++) R(c, x + 9 + k * 2 + i, BASE - 16 + ((i * 3) % 5) - 2, 1, 1, '#bfe6ff'); }
  function ring(c, x, t) { if (Math.floor(t / 100) % 2) { R(c, x + 9, BASE - 12, 3, 5, '#333'); R(c, x + 10, BASE - 11, 1, 3, '#9cf'); R(c, x + 12, BASE - 14, 1, 1, '#ff4'); R(c, x + 13, BASE - 15, 1, 1, '#ff4'); } }
  function flash(c, t) { if (Math.floor(t / 300) % 4 === 0) R(c, 0, 0, W, H, 'rgba(255,255,255,0.35)'); }
  function stars(c, t) { for (let i = 0; i < 22; i++) { const on = (Math.floor(t / 300) + i) % 4; if (on) R(c, (i * 29) % W, (i * 13) % 30, 1, 1, '#fff7c2'); } }
  function cloud(c, x, t) { const k = Math.floor(t / 100) % 3; R(c, x - 4, BASE - 33, 16, 4, '#7d8796'); R(c, x - 2, BASE - 35, 10, 2, '#7d8796'); for (let i = 0; i < 4; i++) R(c, x - 3 + i * 4, BASE - 28 + ((k + i) % 3) * 2, 1, 2, '#6ec6ff'); }

  /* ---------- 배경 ---------- */
  function bg(c, place, t) {
    const floor = (col) => R(c, 0, BASE, W, H - BASE, col);
    const sky = (col) => R(c, 0, 0, W, BASE, col);
    switch (place) {
      case 'home': sky('#f6e3d3'); floor('#c9a27a'); R(c, 4, 30, 26, 14, '#e8eef9'); R(c, 4, 28, 8, 4, WHITE); R(c, 96, 8, 18, 14, '#9fd0ff'); R(c, 104, 8, 1, 14, '#f6e3d3'); R(c, 96, 15, 18, 1, '#f6e3d3'); R(c, 50, 6, 10, 8, '#ffe6a8'); break;
      case 'mirror': sky('#f3e6f0'); floor('#c9a27a'); R(c, 92, 8, 16, 34, '#cfe9f5'); R(c, 91, 7, 18, 1, '#8a6a4a'); R(c, 95, 12, 3, 10, WHITE); break;
      case 'r:friend': case 'v:cafe': sky('#e9d7c0'); floor('#8b5e3c'); R(c, 52, 33, 24, 3, '#6b4226'); R(c, 63, 36, 2, 8, '#6b4226'); R(c, 56, 30, 3, 3, WHITE); R(c, 69, 30, 3, 3, WHITE); R(c, 112, 28, 6, 16, '#3c8f4e'); R(c, 8, 6, 20, 12, '#ffe3b0'); break;
      case 'r:app': case 'v:meal': sky('#f3d9b1'); floor('#9a6a3e'); R(c, 50, 33, 28, 3, '#5b3a22'); R(c, 62, 36, 3, 8, '#5b3a22'); R(c, 58, 29, 10, 4, '#e8e8e8'); if (Math.floor(t / 250) % 2) { R(c, 60, 24, 1, 3, '#ffffff'); R(c, 64, 22, 1, 3, '#ffffff'); } else { R(c, 61, 23, 1, 3, '#ffffff'); R(c, 65, 24, 1, 3, '#ffffff'); } break;
      case 'r:hunt': case 'v:walk': sky('#bfe3ff'); floor('#9ccf6b'); R(c, 0, BASE - 2, W, 2, '#d8c79a'); R(c, 104, 18, 4, 26, '#7a4f2a'); R(c, 96, 8, 20, 14, '#4f9e4a'); R(c, 10 + (Math.floor(t / 300) % 40), 6, 14, 4, WHITE); break;
      case 'r:club': sky('#cfeaff'); R(c, 0, 26, 40, 18, '#6fa868'); R(c, 10, 18, 20, 8, '#6fa868'); R(c, 80, 22, 48, 22, '#5d9456'); R(c, 92, 14, 24, 8, '#5d9456'); floor('#8c7a5a'); break;
      case 'r:wedding': sky('#fff0f5'); floor('#e8d8e0'); R(c, 50, 4, 28, 3, '#ff9db6'); R(c, 50, 4, 3, 40, '#ff9db6'); R(c, 75, 4, 3, 40, '#ff9db6'); for (let i = 0; i < 6; i++) R(c, 52 + i * 4, 3 + (i % 2), 2, 2, WHITE); R(c, 6, 34, 20, 10, WHITE); R(c, 100, 34, 20, 10, WHITE); break;
      case 'v:movie': sky('#20202c'); floor('#3a2030'); R(c, 20, 4, 88, 20, Math.floor(t / 200) % 3 ? '#cfd8ff' : '#e8ecff'); for (let i = 0; i < 8; i++) R(c, 6 + i * 15, 38, 12, 6, '#7a2030'); break;
      case 'v:expo': sky('#fafafa'); floor('#d8d0c8'); R(c, 10, 10, 18, 14, '#ffcf6a'); R(c, 12, 12, 14, 10, '#6aa8ff'); R(c, 100, 8, 16, 18, '#ffcf6a'); R(c, 102, 10, 12, 14, '#ff8aa8'); R(c, 56, 38, 16, 6, '#9b9b9b'); break;
      case 'v:amuse': { sky('#c9e8ff'); floor('#b0d08a'); const cx = 104, cy = 20, a = t / 1600; for (let i = 0; i < 8; i++) { const an = a + i * Math.PI / 4; R(c, cx + Math.cos(an) * 14, cy + Math.sin(an) * 14, 3, 3, ['#ff6b6b', '#ffd23a', '#6bd1ff', '#9b6bff'][i % 4]); } R(c, cx, cy, 2, 24, '#8a8a8a'); break; }
      case 'v:active': sky('#d8d8de'); floor('#7a7a86'); [[8, 8, '#ff6b6b'], [16, 20, '#6bd1ff'], [10, 30, '#ffd23a'], [112, 10, '#9b6bff'], [118, 24, '#6bff9b'], [108, 34, '#ff6b6b']].forEach(([x, y, k]) => R(c, x, y, 3, 2, k)); break;
      case 'toilet': sky('#dfe9ee'); floor('#b9c6cc'); for (let i = 0; i < W; i += 8) R(c, i, 0, 1, BASE, '#c8d6dc'); R(c, 92, 8, 26, 36, '#8fb3c6'); R(c, 114, 26, 2, 2, '#ffd23a'); break;
      case 'night': sky('#1d2240'); floor('#2b2f45'); R(c, 100, 6, 2, 38, '#555b70'); R(c, 96, 4, 10, 3, '#ffe9a0'); stars(c, t); break;
      case 'sunset': for (let i = 0; i < 6; i++) R(c, 0, i * 8, W, 8, ['#ff9a8b', '#ffb08b', '#ffc78b', '#ffd99b', '#ffe7b0', '#fff2cc'][i]); floor('#e8a07a'); break;
      case 'tower': sky('#2a1748'); floor('#3b2a55'); stars(c, t); R(c, 100, 10, 14, 34, '#5b4a7a'); R(c, 98, 6, 18, 4, '#7a5fa0'); R(c, 105, 18, 4, 5, Math.floor(t / 300) % 2 ? '#ffe14a' : '#ffb84a'); break;
      case 'phone': sky('#e9e4f7'); floor('#c9b8e0'); R(c, 4, 30, 26, 14, '#d6e4ff'); break;
      default: sky('#f6e3d3'); floor('#c9a27a');
    }
  }

  /* ---------- 사건별 움직임: 사건 id/계열 → 동작 ---------- */
  const EVANIM = { poop: 'urgent', gas: 'gas', rain: 'rain', dog: 'dog', sneeze: 'sneeze', f_sneeze: 'sneeze', fall: 'fall', m_chair: 'fall', d_pigeon: 'bird', f_bird: 'bird', mom: 'ring', c_mom: 'ring', phone: 'ring', photo: 'flash', d_scream: 'flash', f_sprinkler: 'rain', d_climb: 'cheer', p_yesol: 'cheer', m_bouquet: 'cheer', f_propose: 'hearts', f_megaphone: 'cheer', d_cold: 'cold', d_hot: 'sweatbig', d_snore: 'sleep', hiccup: 'shake', zipper: 'sweatbig', taxi: 'shake', card: 'freeze', reserve: 'qmark', name: 'qmark', m_wrong: 'qmark', a_mixup: 'qmark', silence: 'freeze' };
  function evAnim(evId, fam) { if (fam === 'poop') return 'urgent'; if (fam === 'gas') return 'gas'; return EVANIM[evId] || 'sweat'; }

  function lookPlayer(look) {
    const o = OUT[look.outfit] || { top: PTOP[look.pers], bot: '#3a3f55' };
    return Object.assign({ hair: HAIR[look.pers], long: look.gender === 'f', seed: 0 }, o);
  }
  function lookPartner(id, playerGender) { const p = PEO[id]; return p ? Object.assign({ long: playerGender === 'm', seed: 1700 }, p) : null; }

  /* spec → 그리기 함수 */
  function sceneDraw(spec) {
    const look = spec.look || { pers: 'shy', gender: 'f', place: 'home' };
    const me = lookPlayer(look);
    const anim0 = spec.kind === 'event' ? evAnim(spec.evId, spec.fam) : null;
    const you = look.partner && !(anim0 === 'urgent' && spec.chain >= 2) ? lookPartner(look.partner, look.gender) : null; // 화장실 장면엔 상대가 없다
    let place = look.place || 'home';
    if (spec.kind === 'outfit') place = 'mirror';
    if (spec.kind === 'chat') place = 'phone';
    if (spec.kind === 'care' || spec.kind === 'route') place = 'home';
    const anim = spec.kind === 'event' ? evAnim(spec.evId, spec.fam) : null;
    if (anim === 'urgent' && spec.chain >= 2) place = 'toilet';
    if (spec.kind === 'fail') place = 'night';
    if (spec.kind === 'end') place = spec.win ? 'sunset' : 'tower';
    return function (c, t) {
      bg(c, place, t);
      if (anim === 'rain' || place === 'night') rain(c, t);
      let mx = you ? 36 : 60; const yx = 84;
      const mo = Object.assign({}, me, { pose: 'idle', face: 'neutral' });
      const yo = you ? Object.assign({}, you, { pose: 'idle', face: spec.mood == null ? 'neutral' : spec.mood >= 3 ? 'happy' : spec.mood === 0 ? 'sad' : 'neutral' }) : null;
      if (spec.react === 'good' && yo) yo.face = 'happy';
      if (spec.react === 'bad' && yo) yo.face = 'shock';
      if (spec.kind === 'end' && !spec.win) Object.assign(mo, { robe: '#5b2a86', hat: 'wizard', staff: true, face: 'neutral' });
      if (spec.kind === 'end' && spec.win) { mo.pose = 'jump'; mo.face = 'happy'; if (yo) { yo.pose = 'jump'; yo.face = 'happy'; } }
      if (spec.kind === 'fail') { mo.pose = 'slump'; mo.face = 'sad'; }
      if (spec.kind === 'route' || spec.kind === 'care') { mo.face = Math.floor(t / 1500) % 2 ? 'neutral' : 'happy'; }
      if (anim === 'urgent') { if (spec.chain >= 2) { mo.pose = 'run'; mx = 8 + ((t / 18) % 90); } else { mo.pose = 'cross'; mo.face = 'strain'; mo.strain = true; } if (yo) yo.face = 'neutral'; }
      if (anim === 'gas') { mo.pose = 'shake'; mo.face = 'strain'; if (yo) yo.face = 'shock'; }
      if (anim === 'fall') { mo.pose = 'fall'; mo.face = 'shock'; }
      if (anim === 'cheer') { mo.pose = 'jump'; mo.face = 'happy'; }
      if (anim === 'shake') { mo.pose = 'shake'; }
      if (anim === 'cold') { mo.pose = 'shake'; mo.cold = true; }
      if (anim === 'sleep') { mo.face = 'strain'; }
      if (anim === 'freeze' && yo) yo.face = 'sad';
      person(c, mx, t, mo);
      if (yo) person(c, yx, t, yo);
      // 효과
      if (spec.kind === 'end' && spec.win) hearts(c, 62, t);
      if (spec.kind === 'end' && !spec.win) { R(c, 20, 36, 6, 6, '#222'); R(c, 21, 34, 1, 2, '#222'); R(c, 24, 34, 1, 2, '#222'); R(c, 22, 38, 1, 1, '#ffe14a'); } // 마법사의 고양이
      if (spec.kind === 'fail') cloud(c, mx, t);
      if (spec.react === 'good' && yo && spec.kind !== 'end' && !anim) hearts(c, yx + 2, t);
      if (spec.react === 'bad' && !anim) { sweat(c, mx, t); if (yo) freeze(c, yx, t); }
      if (spec.mood === 4 && yo && !spec.react) heart(c, yx + 9, 18 + (Math.floor(t / 300) % 2), PINK);
      if (anim === 'urgent' && spec.chain < 2) { bolt(c, mx + 9, BASE - 10, t); sweat(c, mx, t); if (yo) qmark(c, yx + 2, 14); }
      if (anim === 'urgent' && spec.chain >= 2) { if (yo) qmark(c, yx + 2, 14); }
      if (anim === 'gas') puff(c, mx - 3, BASE - 6, t);
      if (anim === 'dog') dog(c, mx + 12, t);
      if (anim === 'bird') bird(c, t);
      if (anim === 'sneeze') spray(c, mx, t);
      if (anim === 'ring') ring(c, mx, t);
      if (anim === 'flash') flash(c, t);
      if (anim === 'hearts') hearts(c, 100, t);
      if (anim === 'qmark') { qmark(c, mx + 2, 14); if (yo) qmark(c, yx + 2, 12); }
      if (anim === 'sweat' || anim === 'sweatbig' || anim === 'sleep') sweat(c, mx, t);
      if (anim === 'sleep' && Math.floor(t / 400) % 2) { R(c, mx + 9, 14, 3, 1, INK); R(c, mx + 10, 15, 1, 1, INK); R(c, mx + 9, 16, 3, 1, INK); }
      if (spec.kind === 'chat') { R(c, mx + 9, BASE - 12, 3, 5, '#333'); R(c, mx + 10, BASE - 11, 1, 3, Math.floor(t / 500) % 2 ? '#9cf' : '#cef'); }
    };
  }

  /* ---------- 루프 ---------- */
  function frame(now) {
    raf = 0;
    if (!cur) return;
    if (now - last >= 1000 / FPS && cur.visible && !document.hidden) { last = now; cur.draw(cur.ctx, now - cur.t0); }
    if (!reduce) raf = requestAnimationFrame(frame);
  }
  let io = null;
  function mountCanvas(el, draw) {
    stop();
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H; cv.className = 'pix';
    el.innerHTML = ''; el.appendChild(cv);
    const ctx = cv.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    cur = { cv, ctx, draw, visible: true, t0: performance.now() };
    draw(ctx, reduce ? 0 : 1);
    if (typeof IntersectionObserver === 'function') { io = new IntersectionObserver((es) => es.forEach((e) => { if (cur && e.target === cur.cv) cur.visible = e.isIntersecting; })); io.observe(cv); }
    if (!reduce) raf = requestAnimationFrame(frame);
    return cv;
  }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; if (io) io.disconnect(); io = null; cur = null; }

  /* ---------- 오프닝 ---------- */
  const OPEN = [
    { place: 'home', line: '난 25살 모솔이다.', draw: (c, t, me) => { bg(c, 'home', t); person(c, 26 + (Math.floor(t / 2000) % 2), t, Object.assign({}, me, { pose: 'fall', face: 'neutral' })); R(c, 32, 31, 3, 5, '#333'); R(c, 33, 32, 1, 3, Math.floor(t / 400) % 2 ? '#9cf' : '#cef'); } },
    { place: 'street', line: '길에는 다 짝이 있다. 나만 빼고.', draw: (c, t, me) => { bg(c, 'r:hunt', t); const px = 6 + ((t / 30) % 50); person(c, px, t, Object.assign({}, me, { pose: 'run', face: 'neutral' })); const cx = 110 - ((t / 22) % 60); person(c, cx, t, { hair: '#3d2a1e', top: '#ff8a3a', bot: '#3a4a6b', long: true, pose: 'idle', face: 'happy' }); person(c, cx + 10, t, { hair: '#202020', top: '#6bd1ff', bot: '#30343e', pose: 'idle', face: 'happy' }); heart(c, cx + 6, 12 + (Math.floor(t / 300) % 2), PINK); } },
    { place: 'home', line: '30살까지 모솔 탈출을 못 하면 마법사가 된다고 하던데…', draw: (c, t, me) => { bg(c, 'home', t); person(c, 58, t, Object.assign({}, me, { pose: 'slump', face: 'sad' })); const k = Math.floor(t / 250) % 6; R(c, 70 + k, 20 - k, 3 + (k >> 1), 2, '#d8e4f0'); } },
    { place: 'tower', line: '(상상) 30살의 나. 손끝에서 불꽃이 나간다. 데이트 상대는 고양이뿐이다.', draw: (c, t, me) => { bg(c, 'tower', t); person(c, 50, t, Object.assign({}, me, { robe: '#5b2a86', hat: 'wizard', staff: true, face: 'neutral', pose: 'idle' })); for (let i = 0; i < 5; i++) { const a = t / 300 + i; R(c, 64 + Math.cos(a) * 8, 16 + Math.sin(a) * 6, 1, 1, '#ffe14a'); } R(c, 30, 38, 6, 6, '#222'); R(c, 31, 36, 1, 2, '#222'); R(c, 34, 36, 1, 2, '#222'); R(c, 32, 40, 1, 1, '#ffe14a'); } },
    { place: 'home', line: '안 돼. 지금 시작한다. 기회는 6개월에 한 번, 28살 봄까지 6번.', draw: (c, t, me) => { bg(c, 'home', t); person(c, 58, t, Object.assign({}, me, { pose: 'jump', face: 'happy' })); R(c, 96, 26, 18, 14, WHITE); R(c, 96, 26, 18, 3, '#ff6b9b'); for (let i = 0; i < 6; i++) R(c, 98 + (i % 3) * 5, 31 + Math.floor(i / 3) * 4, 3, 2, i < 1 ? '#ff6b9b' : '#ccc'); } },
  ];
  function opening(el, setup, onDone) {
    const me = lookPlayer({ pers: setup.pers || 'shy', gender: setup.gender || 'f' });
    let i = 0, typed = 0, timer = 0;
    el.innerHTML = `<div class="opening"><div class="pixwrap" id="op-pix"></div><div class="opline" id="op-line"></div><div class="opnav"><span class="sub" id="op-cnt"></span><button class="btn ghost" id="op-skip">건너뛰기 ▶▶</button></div><p class="sub" style="text-align:center">화면을 누르면 다음 장면</p></div>`;
    const line = el.querySelector('#op-line');
    function show() {
      const cut = OPEN[i];
      mountCanvas(el.querySelector('#op-pix'), (c, t) => cut.draw(c, t, me));
      el.querySelector('#op-cnt').textContent = `${i + 1} / ${OPEN.length}`;
      typed = 0; clearInterval(timer);
      if (reduce) { line.textContent = cut.line; typed = cut.line.length; return; }
      timer = setInterval(() => { typed++; line.textContent = cut.line.slice(0, typed); if (typed >= cut.line.length) clearInterval(timer); }, 55);
    }
    function next() {
      const cut = OPEN[i];
      if (typed < cut.line.length) { clearInterval(timer); typed = cut.line.length; line.textContent = cut.line; return; }
      if (++i >= OPEN.length) return finish();
      show();
    }
    function finish() { clearInterval(timer); stop(); onDone(); }
    el.querySelector('.opening').onclick = (e) => { if (e.target.id === 'op-skip') return finish(); next(); };
    show();
  }

  /* ---------- 1217: 세로로 큰 무대 ----------
     128x48 장면을 그대로 그린 뒤 가운데 84칸만 잘라 크게 보인다. 위쪽은 맨 윗줄(하늘·벽)을, 아래쪽은 맨 아랫줄(바닥)을 늘려 채운다.
     말풍선 자리를 잡도록 사람 머리 위치(무대 높이 대비 비율)와 두 사람의 가로 위치를 돌려준다. */
  const SX0 = 22, SW = 84, FLOOR_X = 6;
  function mountStage(el, draw48) {
    const box = el.getBoundingClientRect();
    const SH = Math.max(56, Math.round(SW * (box.height || 300) / (box.width || 300)));
    const yoff = SH - H - FLOOR_X;
    const off = document.createElement('canvas'); off.width = W; off.height = H;
    const octx = off.getContext('2d'); octx.imageSmoothingEnabled = false;
    const cv = mountCanvas(el, function (c, t) {
      draw48(octx, t);
      c.imageSmoothingEnabled = false;
      c.drawImage(off, SX0, 0, SW, 1, 0, 0, SW, yoff);
      c.drawImage(off, SX0, 0, SW, H, 0, yoff, SW, H);
      c.drawImage(off, SX0, H - 1, SW, 1, 0, yoff + H, SW, FLOOR_X);
    });
    cv.width = SW; cv.height = SH; cv.className = 'pix stagecv';
    const ctx = cv.getContext('2d'); ctx.imageSmoothingEnabled = false; if (cur) { cur.ctx = ctx; cur.draw(ctx, reduce ? 0 : 1); }
    const headTop = (yoff + BASE - 22) / SH; // 머리 꼭대기 바로 위
    return { headTop, meX: (36 + 3.5 - SX0) / SW, youX: (84 + 3.5 - SX0) / SW, soloX: (60 + 3.5 - SX0) / SW };
  }
  /* 첫 화면 그림: 길 위 짝들 사이에 혼자 선 나. 하트가 둥둥 떠다닌다. */
  function titleDraw(c, t) {
    bg(c, 'r:hunt', t);
    const cx = 120 - ((t / 26) % 150);
    person(c, cx, t, { hair: '#3d2a1e', top: '#ff8a3a', bot: '#3a4a6b', long: true, pose: 'idle', face: 'happy', seed: 300 });
    person(c, cx + 10, t, { hair: '#202020', top: '#6bd1ff', bot: '#30343e', pose: 'idle', face: 'happy', seed: 900 });
    heart(c, cx + 6, 12 + (Math.floor(t / 300) % 2), PINK);
    const k = (t / 34) % 170;
    person(c, -14 + k, t, { hair: '#151515', top: '#8a5cc8', bot: '#2b2b2b', pose: 'idle', face: 'happy', seed: 500 });
    person(c, -4 + k, t, { hair: '#6a3d1e', top: '#ffd23a', bot: '#8a8a8a', long: true, pose: 'idle', face: 'happy', seed: 1300 });
    heart(c, k - 8, 14 + (Math.floor(t / 300) % 2), PINK);
    const sad = Math.floor(t / 2600) % 2;
    person(c, 60, t, { hair: HAIR.shy, top: PTOP.shy, bot: '#3a3f55', pose: sad ? 'slump' : 'idle', face: sad ? 'sad' : 'neutral' });
    if (!sad) qmark(c, 62, 14);
    else { const d = Math.floor(t / 250) % 6; R(c, 70 + d, 20 - d, 3 + (d >> 1), 2, '#d8e4f0'); }
  }

  S.PIX = { scene: (el, spec) => mountCanvas(el, sceneDraw(spec)), stage: (el, spec) => mountStage(el, sceneDraw(spec)), title: (el) => mountStage(el, titleDraw), opening, stop, OPEN_N: OPEN.length, EVANIM, reduce };
})();
