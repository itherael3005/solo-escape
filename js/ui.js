/* 화면. 엔진이 내놓는 장면을 그리고 고른 번호를 돌려준다. */
(function () {
  const S = globalThis.SOLO, D = S.DATA;
  const $app = document.getElementById('app');
  const Q = new URLSearchParams(location.search);
  // 이어 하기 저장: 시작 설정 + 씨앗(seed) + 지금까지 누른 번호. 다시 열면 같은 씨앗으로 다시 돌려 같은 자리로 온다.
  // 판정은 씨앗으로 정해지므로 새로고침해도 결과가 바뀌지 않는다. 형식이 바뀌면 SAVE_VER를 올려 옛 저장은 조용히 버린다.
  const KMETA = 'solo_meta_v1', KRUN = 'solo_run_v2', SAVE_VER = 2;
  try { localStorage.removeItem('solo_run_v1'); } catch (e) {}
  let eng = null, run = null, setup = { gender: null, ideal: null, pers: null }, meta = loadMeta();

  function loadMeta() {
    try { const m = JSON.parse(localStorage.getItem(KMETA)); if (m) return m; } catch (e) {}
    return { plays: 0, wins: 0, fails: {}, endings: {}, ev: {}, tips: [] };
  }
  function saveMeta() { try { localStorage.setItem(KMETA, JSON.stringify(meta)); } catch (e) {} }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c])); }
  function rng(seed) {
    { let a = seed; return function () { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  }
  function loadRun() { try { const r = JSON.parse(localStorage.getItem(KRUN)); return r && r.v === SAVE_VER && Array.isArray(r.picks) ? r : null; } catch (e) { return null; } }
  function saveRun() { if (!run) return; try { localStorage.setItem(KRUN, JSON.stringify(run)); } catch (e) {} }

  /* ---------- 화면: 제목 ---------- */
  function title() {
    eng = null; S.PIX.stop();
    const saved = loadRun();
    const nTips = meta.tips.length;
    // 1217: 위쪽 절반 이상은 움직이는 픽셀 그림(길 위의 짝들 사이에 혼자 선 나), 제목은 그림 위에, 단추는 엄지가 닿는 아래쪽에
    $app.className = 'tmode';
    $app.innerHTML = `
      <div class="tstage"><div class="pixhost" id="tpix"></div>
        <div class="tlogo"><span class="tl1">💘🙈</span><b>모솔 탈출</b><small>(가제)</small></div>
        <div class="trecord">이제까지 ${meta.plays}판 · 탈출 ${meta.wins}번 · 깨달음 ${nTips}개</div>
      </div>
      <div class="tline">25살 모태솔로, 28살 봄까지 연애를 시작하라.<br>기회는 6개월에 한 번, 모두 6번.</div>
      <div class="choices tchoices">
        <button class="btn center" id="b-new">새로 시작하기</button>
        ${saved ? `<button class="btn alt center" id="b-cont">이어 하기 (${saved.chance || 1}번째 기회 · ${saved.picks.length}번 누름)</button>` : ''}
        <button class="btn ghost center" id="b-dex">📖 도감 (차인 유형 · 엔딩 · 민망)</button>
        ${meta.seenOpening ? '<button class="btn ghost center" id="b-op">🎬 오프닝 다시 보기</button>' : ''}
      </div>`;
    S.PIX.title(document.getElementById('tpix'));
    document.getElementById('b-new').onclick = create;
    const bo = document.getElementById('b-op');
    if (bo) bo.onclick = () => { $app.className = ''; S.PIX.opening($app, { gender: setup.gender || 'f', pers: setup.pers || 'shy' }, title); };
    document.getElementById('b-dex').onclick = () => dex('fail');
    const bc = document.getElementById('b-cont');
    if (bc) bc.onclick = () => { newEngine(saved, true); };
  }

  /* ---------- 성격·성별 정하기 ---------- */
  function create() {
    S.PIX.stop(); $app.className = '';
    const keys = Object.keys(D.PERS);
    $app.innerHTML = `
      <div class="card"><h2>나는 누구인가</h2>
        <p class="sub">성별을 고른다. 상대는 그에 맞춰 나온다.</p>
        <div class="grid2"><div class="pc ${setup.gender === 'f' ? 'sel' : ''}" data-g="f"><span class="e">👩</span><b>여자</b></div><div class="pc ${setup.gender === 'm' ? 'sel' : ''}" data-g="m"><span class="e">👨</span><b>남자</b></div></div>
      </div>
      <div class="card"><h2>만나고 싶은 이상형 (외모)</h2>
        <p class="sub">점수가 높을수록 깨기 어렵다. 4·5점은 만남부터 꼬일 수 있다. 내 성격은 시작하면 정해진다(모솔은 자기 성격을 모른다).</p>
        <div class="ideal">${[1, 2, 3, 4, 5].map((k) => `<div class="pc ${setup.ideal === k ? 'sel' : ''}" data-l="${k}"><span class="e">${D.IDEAL[k].emo}</span><b>${k}점 · ${esc(D.IDEAL[k].name)}</b>${esc(D.IDEAL[k].desc)}</div>`).join('')}</div>
      </div>
      <button class="btn center" id="go" ${setup.gender && setup.ideal ? '' : 'disabled style="opacity:.4"'}>25살, 시작!</button>
      <button class="btn ghost center" id="back" style="margin-top:8px">뒤로</button>`;
    $app.querySelectorAll('[data-g]').forEach((e) => (e.onclick = () => { setup.gender = e.dataset.g; create(); }));
    $app.querySelectorAll('[data-l]').forEach((e) => (e.onclick = () => { setup.ideal = +e.dataset.l; create(); }));
    document.getElementById('back').onclick = title;
    document.getElementById('go').onclick = () => {
      if (!(setup.gender && setup.ideal)) return;
      setup.pers = keys[Math.floor(Math.random() * keys.length)];
      const start = () => newEngine({ gender: setup.gender, pers: setup.pers, ideal: setup.ideal }, false);
      // 첫 판만 오프닝을 보여 준다(두 번째 판부터는 건너뛰고, 제목 화면에서 다시 볼 수 있다)
      if (meta.seenOpening && !Q.get('opening')) { start(); return; }
      meta.seenOpening = true; saveMeta();
      S.PIX.opening($app, setup, start);
    };
  }

  function newEngine(o, resume) {
    if (!resume) { run = { v: SAVE_VER, gender: o.gender, pers: o.pers, ideal: o.ideal, seed: Q.get('seed') ? +Q.get('seed') : Math.floor(Math.random() * 2147483647), force: Q.get('force') || null, picks: [], chance: 1 }; meta.plays++; saveMeta(); }
    else run = o;
    eng = new S.Engine({ gender: run.gender, pers: run.pers, ideal: run.ideal, rng: rng(run.seed), tips: meta.tips, forceEv: run.force });
    window.__solo = { get eng() { return eng; }, get run() { return run; } };
    eng.start();
    if (resume) { run.picks.forEach((i) => eng.pick(i)); eng.takeRec(); } // 같은 씨앗으로 다시 돌려 그 자리까지 온다(그 사이 도감 기록은 이미 저장돼 있어 버린다)
    saveRun();
    render();
  }

  function mergeRec() {
    const r = eng.takeRec();
    Object.keys(r.fails).forEach((k) => (meta.fails[k] = (meta.fails[k] || 0) + r.fails[k]));
    Object.keys(r.endings).forEach((k) => (meta.endings[k] = (meta.endings[k] || 0) + 1));
    Object.keys(r.evLog).forEach((id) => {
      const e = (meta.ev[id] = meta.ev[id] || { win: 0, lose: 0, texts: [] });
      r.evLog[id].forEach((x) => { x.win ? e.win++ : e.lose++; if (e.texts.indexOf(x.text) < 0 && e.texts.length < 8) e.texts.push(x.text); });
    });
    Object.keys(r.fails).forEach((k) => { if (meta.tips.indexOf(k) < 0) meta.tips.push(k); });
    saveMeta();
  }

  /* ---------- 장면 그리기 ---------- */
  function statsHtml(st) { return '<div class="stats">' + Object.keys(D.STATS).map((k) => `<span class="chip">${D.STATS[k][0]}${D.STATS[k][1]} ${st[k]}</span>`).join('') + '</div>'; }
  const dHtml = (d) => (typeof d === 'number' && Math.abs(d) >= 0.05 ? `<span class="dlt ${d > 0 ? 'up' : 'dn'}">호감 ${d > 0 ? '▲+' : '▼'}${(Math.round(d * 10) / 10).toFixed(1)}</span>` : '');
  function preHtml(pre) { return pre && pre.length ? '<div class="pre">' + pre.map((p) => `<div class="${p.who} ${p.k || ''} ${p.who === 'out' ? (p.win ? 'win' : p.win === false ? 'lose' : '') : ''}">${p.who === 'clue' ? '🔎 ' : p.who === 'mono' ? '💭 ' : ''}${esc(p.t)}${dHtml(p.d)}</div>`).join('') + '</div>' : ''; }
  function threadHtml(t) { return t && t.length ? '<div class="chat" id="chat">' + t.map((b) => `<div class="bub ${b.who}">${esc(b.t)}${b.sub ? `<br><small>(${esc(b.sub)})</small>` : ''}${dHtml(b.d)}</div>`).join('') + '</div>' : ''; }
  function partnerHtml(p) { return p ? `<div class="partner"><span class="e">${p.emo}</span><div><b>${esc(p.name)}</b> · ${esc(p.job)}</div></div>` : ''; }


  const MOODSTAGE = { pre: '첫 만남·톡 호감', date1: '애프터로 가는 판정', date2: '두 번째 만남', confess: '고백' };
  function render() {
    const sc = eng.scene;
    if (!sc) { title(); return; }
    if (sc.kind === 'fail' || sc.kind === 'end') mergeRec();
    if (sc.kind === 'end') { try { localStorage.removeItem(KRUN); } catch (e) {} run = null; if (sc.win) meta.wins++; saveMeta(); }
    if (sc.kind !== 'fail' && sc.kind !== 'end') { renderPlay(sc); return; }
    $app.className = '';
    let h =`<div class="bar"><span>${esc(sc.head)}</span><span class="aff"></span></div>${statsHtml(sc.stats)}<div class="pixwrap" id="pix"></div>`;
    h += partnerHtml(sc.partner);
    h += preHtml(sc.pre);
    if (sc.kind === 'fail' || sc.kind === 'end') {
      h += `<div class="card ${sc.win ? 'win' : 'fail'}"><p class="big">${sc.emo}</p><h2 style="text-align:center">${esc(sc.title)}</h2>`;
      if (sc.kind === 'fail') h += `<p class="sub" style="text-align:center">${esc(sc.type)}${sc.newTip ? ' · 새 도감!' : ''}</p>`;
      if (sc.partner && sc.win) h += `<p class="txt" style="text-align:center">${sc.partner.emo} ${esc(sc.partner.name)} · ${esc(sc.partner.job)}</p>`;
      h += sc.lines.map((l) => `<p class="txt">${esc(l)}</p>`).join('');
      if (sc.reason) h += `<div class="reason">📌 이유: ${esc(sc.reason)}</div>`;
      if (sc.detail && sc.detail.length) h += '<div class="detail">' + sc.detail.map((l) => `<div>${esc(l)}</div>`).join('') + '</div>';
      if (sc.tip) h += `<div class="tip">💡 깨달음: ${esc(sc.tip)}</div>`;
      h += '</div>';
    } else {
      h += `<div class="card ${sc.kind === 'event' ? 'event' : ''}">${sc.emo ? `<p class="big">${sc.emo}</p>` : ''}<h2>${esc(sc.title)}</h2>${threadHtml(sc.thread)}<p class="txt">${esc(sc.text || '')}</p>${sc.mono ? `<p class="monol">💭 ${esc(sc.mono)}</p>` : ''}`;
      if (sc.kind === 'route' && meta.tips.length) {
        const tl = meta.tips.slice(-3).map((k) => (D.FAIL[k] ? D.FAIL[k].tip : D.EV_TIP));
        h += `<div class="tipbox">💡 지난 깨달음<br>· ${tl.map(esc).join('<br>· ')}</div>`;
      }
      if (sc.mood) h += `<div class="mood lv${sc.mood.lv}"><span>${sc.mood.emo} 지금 분위기: <b>${sc.mood.label}</b> <small>(${sc.mood.stage === 'pre' ? MOODSTAGE.pre : (MOODSTAGE[sc.mood.stage] || '') + ' 앞'})</small></span><span class="mbar">${[0, 1, 2, 3, 4].map((i) => `<i class="${i <= sc.mood.lv ? 'on' : ''}"></i>`).join('')}</span></div>`;
      h += '</div>';
    }
    h += '<div class="choices">' + sc.choices.map((c, i) => `<button class="btn ${sc.kind === 'fail' || sc.kind === 'end' ? 'center' : ''} ${c.lock ? 'lock' : ''}" data-i="${i}" ${c.lock ? 'disabled' : ''}>${c.emo ? esc(c.emo) + ' ' : ''}${esc(c.t)}${c.tag ? `<span class="tag ${c.tagc || (c.tag === '어려움' ? 'hard' : '')}">${esc(c.tag)}</span>` : ''}${c.sub ? `<span class="s">${esc(c.sub)}</span>` : ''}</button>`).join('') + '</div>';
    if (sc.kind === 'end') h += '<div class="choices" style="margin-top:8px"><button class="btn ghost center" id="b-home">처음 화면으로</button></div>';
    $app.innerHTML = h;
    // 픽셀 그림: 장면 종류·사건·분위기·방금 반응으로 움직임이 정해진다
    const lastR = (sc.pre || []).slice().reverse().find((p) => p.k === 'good' || p.k === 'bad');
    S.PIX.scene(document.getElementById('pix'), { look: sc.look, kind: sc.kind, evId: sc.evId, fam: sc.fam, chain: sc.chain || 1, mood: sc.mood ? sc.mood.lv : null, react: lastR ? lastR.k : null, win: sc.win });
    const ch = document.getElementById('chat'); if (ch) ch.scrollTop = ch.scrollHeight;
    window.scrollTo(0, 0);
    $app.querySelectorAll('[data-i]:not([disabled])').forEach((b) => (b.onclick = () => { if (sc.kind === 'end') { dex(sc.win ? 'end' : 'end', true); return; } const i = +b.dataset.i; eng.pick(i); if (run) { run.picks.push(i); run.chance = eng.chance; saveRun(); } render(); }));
        const hm = document.getElementById('b-home'); if (hm) hm.onclick = title;
  }

  /* ---------- 1217: 고르는 장면(만남·코디·톡·사건 등)은 그림 무대 + 말풍선 + 아래 단추 ----------
     글은 하나도 빼지 않고 자리만 옮긴다: 상대 반응 마지막 줄 → 상대 머리 위 말풍선, 속마음 마지막 줄 → 내 머리 위 생각 풍선,
     나머지 줄(단서·결과·통과)은 무대 하늘 자리의 쪽지로, 장면 글은 무대 아래 글 상자에, 선택지는 화면 아래쪽에. */
  function choiceBtn(sc, c, i) { return `<button class="btn ${c.lock ? 'lock' : ''}" data-i="${i}" ${c.lock ? 'disabled' : ''}>${c.emo ? esc(c.emo) + ' ' : ''}${esc(c.t)}${c.tag ? `<span class="tag ${c.tagc || (c.tag === '어려움' ? 'hard' : '')}">${esc(c.tag)}</span>` : ''}${c.sub ? `<span class="s">${esc(c.sub)}</span>` : ''}</button>`; }
  function renderPlay(sc) {
    $app.className = 'play';
    const pre = sc.pre || [];
    let iSay = -1, iThink = -1;
    pre.forEach((p, i) => { if (p.who === 'react' || p.who === 'them') iSay = i; if (p.who === 'mono') iThink = i; });
    const say = iSay >= 0 ? pre[iSay] : null, think = iThink >= 0 ? pre[iThink] : null;
    const rest = pre.filter((p, i) => i !== iSay && i !== iThink);
    const mood = sc.mood ? `<div class="hmood lv${sc.mood.lv}" title="${esc(sc.mood.label)}">${sc.mood.emo} <b>${esc(sc.mood.label)}</b> <span class="mbar">${[0, 1, 2, 3, 4].map((i) => `<i class="${i <= sc.mood.lv ? 'on' : ''}"></i>`).join('')}</span><small>${sc.mood.stage === 'pre' ? MOODSTAGE.pre : (MOODSTAGE[sc.mood.stage] || '') + ' 앞'}</small></div>` : '';
    let h = `<div class="stage ${sc.kind === 'event' ? 'ev' : ''}"><div class="pixhost" id="pix"></div>
      <div class="hud"><span class="hhead">${esc(sc.head)}</span><span class="aff"></span>${statsHtml(sc.stats)}${mood}</div>
      ${rest.length ? `<div class="notes" id="notes">${preHtml(rest)}</div>` : ''}
      ${sc.partner ? `<div class="ntag">${sc.partner.emo} <b>${esc(sc.partner.name)}</b> · ${esc(sc.partner.job)}</div>` : ''}
      ${say ? `<div class="bubble say ${say.k || ''}" id="b-say">${esc(say.t)}${dHtml(say.d)}</div>` : ''}
      ${think ? `<div class="bubble think" id="b-think">💭 ${esc(think.t)}${dHtml(think.d)}</div>` : ''}
    </div>`;
    h += `<div class="talk" id="talk"><div class="tbox ${sc.kind === 'event' ? 'event' : ''}"><div class="ttl">${sc.emo ? `<span class="temo">${sc.emo}</span>` : ''}${esc(sc.title)}</div>${threadHtml(sc.thread)}${sc.text ? `<p class="txt">${esc(sc.text)}</p>` : ''}${sc.mono ? `<p class="monol">💭 ${esc(sc.mono)}</p>` : ''}`;
    if (sc.kind === 'route' && meta.tips.length) {
      const tl = meta.tips.slice(-3).map((k) => (D.FAIL[k] ? D.FAIL[k].tip : D.EV_TIP));
      h += `<div class="tipbox">💡 지난 깨달음<br>· ${tl.map(esc).join('<br>· ')}</div>`;
    }
    h += '</div></div>';
    h += '<div class="choices pchoices" id="pch">' + sc.choices.map((c, i) => choiceBtn(sc, c, i)).join('') + '</div>';
    $app.innerHTML = h;
    const lastR = pre.slice().reverse().find((p) => p.k === 'good' || p.k === 'bad');
    const g = S.PIX.stage(document.getElementById('pix'), { look: sc.look, kind: sc.kind, evId: sc.evId, fam: sc.fam, chain: sc.chain || 1, mood: sc.mood ? sc.mood.lv : null, react: lastR ? lastR.k : null, win: sc.win });
    // 말풍선 자리: 머리 위에 꼬리가 오도록. 두 풍선이 겹치면 생각 풍선을 위로 올린다.
    const st = $app.querySelector('.stage'), sh = st.clientHeight, sw = st.clientWidth;
    const hasYou = !!(sc.look && sc.look.partner);
    const bs = document.getElementById('b-say'), bt = document.getElementById('b-think');
    const headY = sh * g.headTop;
    if (bs) { bs.style.bottom = (sh - headY + 6) + 'px'; if (hasYou) { bs.style.right = '3%'; bs.style.setProperty('--tail', Math.round(sw * (1 - g.youX) - sw * 0.03 - 10) + 'px'); bs.classList.add('r'); } else { bs.style.left = '50%'; bs.style.transform = 'translateX(-50%)'; bs.classList.add('c'); } }
    if (bt) {
      bt.style.left = '3%'; bt.style.setProperty('--tail', Math.round(sw * (hasYou ? g.meX : g.soloX) - sw * 0.03 - 8) + 'px');
      bt.style.bottom = (sh - headY + 6) + 'px';
      if (bs) { const a = bs.getBoundingClientRect(), b = bt.getBoundingClientRect(); if (a.left < b.right && b.left < a.right) bt.style.bottom = (sh - headY + 6 + a.height + 8) + 'px'; }
    }
    // 쪽지(단서·결과)는 HUD 아래부터 풍선 위까지. 넘치면 쪽지 안에서 굴린다.
    const nt = document.getElementById('notes');
    if (nt) { const hud = $app.querySelector('.hud'); nt.style.top = (hud.offsetHeight + 2) + 'px'; let lim = headY - 10; [bs, bt].forEach((b) => { if (b && b.offsetTop > 0) lim = Math.min(lim, b.offsetTop - 6); }); nt.style.maxHeight = Math.max(70, lim - hud.offsetHeight - 2) + 'px'; }
    const ch = document.getElementById('chat'); if (ch) ch.scrollTop = ch.scrollHeight;
    window.scrollTo(0, 0);
    $app.querySelectorAll('[data-i]:not([disabled])').forEach((b) => (b.onclick = () => { const i = +b.dataset.i; eng.pick(i); if (run) { run.picks.push(i); run.chance = eng.chance; saveRun(); } render(); }));
  }

  /* ---------- 도감 ---------- */
  function dex(tab, fromEnd) {
    S.PIX.stop(); $app.className = '';
    let h = `<div class="tabs"><button class="btn ${tab === 'fail' ? '' : 'alt'}" data-t="fail">차인 유형</button><button class="btn ${tab === 'end' ? '' : 'alt'}" data-t="end">엔딩</button><button class="btn ${tab === 'ev' ? '' : 'alt'}" data-t="ev">민망 도감</button></div>`;
    if (tab === 'fail') {
      const keys = Object.keys(D.FAIL).concat(['friend']);
      h += `<p class="sub">모은 차인 유형 ${keys.filter((k) => meta.fails[k] || (k === 'friend' && Object.keys(meta.endings).some((e) => e.startsWith('friend:')))).length}/${keys.length + D.EVENTS.length - 1}</p><div class="dex">`;
      keys.filter((k) => k !== 'friend').forEach((k) => { const f = D.FAIL[k], n = meta.fails[k]; h += n ? `<div class="it"><span class="e">${f.emo}</span> <b>${f.name}</b> ×${n}<br>${esc(f.tip)}</div>` : `<div class="it lock"><span class="e">❔</span> ???</div>`; });
      D.EVENTS.filter((e) => e.id !== 'card').concat(D.EVENTS.filter((e) => e.id === 'card')).forEach((e) => { const n = meta.fails['event:' + e.id]; h += n ? `<div class="it"><span class="e">${e.emo}</span> <b>${e.title}형</b> ×${n}<br>${esc(D.EV_TIP)}</div>` : `<div class="it lock"><span class="e">❔</span> ???</div>`; });
      h += '</div>';
    } else if (tab === 'end') {
      h += '<div class="dex">';
      D.PEOPLE.forEach((p) => { const w = meta.endings['win:' + p.id], f = meta.endings['friend:' + p.id]; h += w ? `<div class="it"><span class="e">💞</span> <b>${p.name}와 시작</b><br>${esc(p.win.slice(0, 50))}…</div>` : `<div class="it lock"><span class="e">❔</span> ??? 성공 엔딩</div>`; h += f ? `<div class="it"><span class="e">🤝</span> <b>${p.name}와 친구로</b><br>${esc(p.friend.slice(0, 44))}…</div>` : `<div class="it lock"><span class="e">❔</span> ??? 친구 엔딩</div>`; });
      [['early', '28살, 첫걸음 부족'], ['mid', '28살, 이야기꾼'], ['close', '28살, 아슬아슬']].concat(Object.keys(D.FAILEND_SP).map((k) => [k, D.FAILEND_SP[k].title])).forEach(([k, n]) => { h += meta.endings['lose:' + k] ? `<div class="it"><span class="e">🕯️</span> <b>${n}</b></div>` : `<div class="it lock"><span class="e">❔</span> ??? 실패 엔딩</div>`; });
      h += '</div>';
    } else {
      h += `<p class="sub">겪은 돌발상황 ${Object.keys(meta.ev).length}/${D.EVENTS.length}</p><div class="dex">`;
      D.EVENTS.forEach((e) => { const x = meta.ev[e.id]; h += x ? `<div class="it"><span class="e">${e.emo}</span> <b>${e.title}</b> (${x.win}승 ${x.lose}패)<br>${esc(x.texts[x.texts.length - 1] || '')}</div>` : `<div class="it lock"><span class="e">❔</span> ???</div>`; });
      h += '</div>';
    }
    h += `<button class="btn ghost center" id="back" style="margin-top:10px">${fromEnd ? '처음 화면으로' : '뒤로'}</button>`;
    $app.innerHTML = h;
    $app.querySelectorAll('[data-t]').forEach((b) => (b.onclick = () => dex(b.dataset.t, fromEnd)));
    document.getElementById('back').onclick = title;
  }

  window.__soloUI = { title, create, dex, meta: () => meta };
  title();
})();
