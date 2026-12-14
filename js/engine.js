/* 엔진: 화면 없이 도는 규칙. 장면(scene)을 내놓고 고른 번호를 받는다. node 봇과 브라우저가 같이 쓴다. */
(function () {
  const S = (globalThis.SOLO = globalThis.SOLO || {});
  const D = S.DATA;
  const T = D.TUNE;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const TN = D.TONE_NAME;

  function hasJong(s) { const c = s.charCodeAt(s.length - 1) - 0xac00; return c >= 0 && c % 28 !== 0; }
  /* {r:키} = 만날 길마다 다른 말(D.RT, 없으면 _), {v1} = 첫 데이트 장소 짧은 이름 */
  function fmt(s, P, X) {
    if (typeof s !== 'string') return s;
    X = X || {};
    s = s.replace(/\{r:(\w+)\}/g, (m, k) => { const t = D.RT && D.RT[k]; return t ? (t[X.r] !== undefined ? t[X.r] : t._) : m; });
    s = s.replace(/\{v1\}/g, () => (D.VSHORT && D.VSHORT[X.v1]) || '카페');
    if (!P) return s;
    const n = P.name, j = hasJong(n);
    return s.replace(/\{n(은|이에요|이|을|과|의|도|에게)?\}/g, (m, suf) => {
      if (!suf) return n;
      if (suf === '은') return n + (j ? '은' : '는');
      if (suf === '이') return n + (j ? '이' : '가');
      if (suf === '이에요') return n + (j ? '이에요' : '예요');
      if (suf === '을') return n + (j ? '을' : '를');
      if (suf === '과') return n + (j ? '과' : '와');
      return n + suf;
    });
  }
  function fromFacts(facts) {
    const P = { likeTone: [], disTone: [], topics: [], places: [], disPlaces: [], val: {} };
    facts.forEach((f) => {
      const [k, a, b] = f.split(':');
      if (k === 'like') P.likeTone.push(a);
      else if (k === 'dis') P.disTone.push(a);
      else if (k === 'len') P.len = a;
      else if (k === 'emoji') P.emoji = a === 'y';
      else if (k === 'speed') P.speed = a;
      else if (k === 'topic') P.topics.push(a);
      else if (k === 'place') P.places.push(a);
      else if (k === 'disPlace') P.disPlaces.push(a);
      else if (k === 'taste') P.taste = a;
      else if (k === 'trait') P.trait = a;
      else if (k === 'val') P.val[a] = +b;
    });
    return P;
  }
  const valOf = (r) => (typeof r === 'number' ? r : r.d);

  const STAGE_NM = { date1: '애프터로 가는', date2: '두 번째 만남', confess: '고백', lookmeet: '만남', ask: '애프터 연락' };
  class Engine {
    constructor(o) {
      this.rng = o.rng || Math.random;
      this.gender = o.gender || 'f';
      this.pers = o.pers || 'shy';
      this.stats = { style: 3, talk: 3, fit: 3, money: 3, mind: 3 };
      const m = D.PERS[this.pers].mod;
      Object.keys(m).forEach((k) => (this.stats[k] += m[k]));
      this.chance = o.chance || 1;
      if (o.stats) this.stats = Object.assign({}, o.stats);
      this.used = (o.used || []).slice();
      this.bestStage = o.bestStage || 0;
      this.skipCare = !!o.skipCare;
      this.forceEv = o.forceEv || null;
      this.tips = new Set(o.tips || []);
      this.usedEv = (o.usedEv || []).slice(); // 한 판 동안 이미 겪은 사건(같은 사건 되풀이 막기)
      this.tally = Object.assign({ friend: 0 }, o.tally || {});
      this.ideal = o.ideal || 3; // 이상형 외모 점수 1~5
      this.usedTalk = (o.usedTalk || []).slice(); // 이번 판에 나온 톡 말 묶음·장소 순간(되풀이 막기)
      this.ghostN = o.ghostN || 0;
      this.chLog = (o.chLog || []).slice(); // 기회마다 어디서 왜 끝났나(끝 화면 요약)
      this.rec = { fails: {}, events: {}, evLog: {}, endings: {}, presses: 0, newTips: [] };
      this.pre = [];
      this.result = null;
      this.done = false;
      this.scene = null;
      this.gen = this.main();
    }
    rnd() { return this.rng(); }
    pickR(a) { return a[Math.floor(this.rnd() * a.length)]; }
    shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
    snapshot() { return { gender: this.gender, pers: this.pers, chance: this.chance, stats: Object.assign({}, this.stats), used: this.used.slice(), bestStage: this.bestStage, usedEv: this.usedEv.slice(), tally: Object.assign({}, this.tally), ideal: this.ideal, usedTalk: this.usedTalk.slice(), ghostN: this.ghostN, chLog: this.chLog.slice() }; }
    /* 능력·성격으로 열리고 잠기는 보기: 표시용 tag와 lock을 붙인다. pers가 안 맞으면 null(아예 안 보임) */
    gateOpt(it, req, pers) {
      if (pers) { const ps = [].concat(pers); if (!ps.includes(this.pers)) return null; const P0 = D.PERS[this.pers]; it.tag = `${P0.emo} ${P0.name} 전용`; it.tagc = 'pers'; }
      if (req) {
        const nm = D.STATS[req.st][1], v = this.stats[req.st];
        if (v >= req.min) { it.tag = `🔓 ${nm} ${req.min}↑로 열림`; it.tagc = 'open'; }
        else { it.tag = `🔒 ${nm} ${req.min} 필요 (지금 ${v})`; it.tagc = 'lock'; it.lock = true; }
      }
      return it;
    }
    takeRec() { const r = this.rec; this.rec = { fails: {}, events: {}, evLog: {}, endings: {}, presses: r.presses, newTips: [] }; return r; }
    start() { this.advance(undefined); return this.scene; }
    advance(i) { const r = this.gen.next(i); if (r.done) { this.done = true; this.scene = null; } else this.scene = r.value; }
    pick(i) { this.rec.presses++; this.advance(i); return this.scene; }
    get Pk() { return fromFacts([...(this.known || [])]); }
    fm(s) { return fmt(s, this.person, { r: this.route ? this.route.id : null, v1: this.venue1 }); }
    age() { return 25 + Math.floor((this.chance - 1) / 2); }
    season() { return this.chance % 2 ? '봄' : '가을'; }
    headTitle() { return `${this.age()}살 ${this.season()} · 기회 ${this.chance}/${T.maxChances}`; }

    /* 장면 내놓기 */
    *ask(sc, items) {
      const choices = items.map((it) => ({ t: it.t, sub: it.sub || '', emo: it.emo || '', tag: it.tag || '', tagc: it.tagc || '', lock: !!it.lock, aux: it.aux }));
      if (!sc.mono && D.MONO[sc.kind] && this.rnd() < T.monoP) sc.mono = this.pickR(D.MONO[sc.kind]);
      const full = items.map((it) => (it.lock ? -99 : valOf(it.score(this.P || {}))));
      const known = items.map((it) => (it.lock ? -99 : valOf(it.score(this.Pk))));
      sc.choices = choices;
      sc.bot = { full, known };
      sc.pre = this.pre; this.pre = [];
      sc.head = sc.head || this.headTitle();
      sc.stats = Object.assign({}, this.stats);
      sc.look = this.look();
      sc.partner = this.person ? { name: this.person.name, job: this.person.job, emo: this.person.emo[this.gender === 'm' ? 0 : 1] } : null;
      sc.thread = this.thread ? this.thread.slice() : null;
      sc.aff = Math.round(this.sA * 10) / 10;
      sc.mood = this.curGate ? this.moodNow() : null;
      const pick = yield sc;
      if (!choices[pick] || choices[pick].lock) throw new Error('잠긴 보기를 골랐다: ' + sc.kind);
      const mx = Math.max(...full), rg = mx - full[pick];
      this.lastPick = { label: choices[pick].t, gap: rg, best: choices[full.indexOf(mx)].t, kind: sc.kind };
      const RG = { outfit: ['outfit', '코디가 장소·날씨·상대 취향에 가장 맞는 선택이 아니었다. 더 어울리는 옷이 있었다.'], chat: ['textstyle', '톡의 박자(길이·이모티콘·답장 속도·분위기)가 {n}에게 덜 맞았다.'], value: ['values', '가치관 질문에서 {n}의 생각과 더 가까운 답이 있었다.'], venue: ['venue', '장소가 {n}의 취향·날씨·예산에 가장 맞는 곳이 아니었다.'], topic: ['topic', '{n}이(가) 더 좋아할 만한 화제가 있었다.'], ask: ['ask', '{n}의 연락 스타일에 더 맞는 방식이 있었다.'], confess: ['confess', '{n}에게 더 와닿는 고백 방식이 있었다.'], pay: ['pay', '계산 순간에 더 나은 선택이 있었다.'] }[sc.kind];
      if (RG && rg >= 0.5 && this.notes) this.notes.push({ d: -Math.min(rg, 3) * 0.7, key: RG[0], text: this.fm(RG[1]) });
      return pick;
    }
    *info(sc, label) {
      sc.choices = [{ t: label || '다음 ▶' }];
      sc.bot = { full: [0], known: [0] };
      sc.pre = this.pre; this.pre = [];
      sc.head = sc.head || this.headTitle();
      sc.stats = Object.assign({}, this.stats);
      sc.look = this.look();
      sc.partner = this.person ? { name: this.person.name, job: this.person.job, emo: this.person.emo[this.gender === 'm' ? 0 : 1] } : null;
      sc.thread = null;
      yield sc;
    }
    note(d, key, text) { this.notes.push({ d, key, text }); }
    /* 이번 관문 앞에서 고른 선택과 호감 변화를 적어 둔다(실패 화면에서 보여 줌) */
    logPick(d, label) {
      const lp = this.lastPick || {};
      this.stageLog.push({ label: label || lp.label || '', d, gap: label ? 0 : lp.gap || 0, best: label ? '' : lp.best || '' });
    }
    /* 관문 통과 확률(굴리지 않고 계산만). 분위기 막대와 실제 관문이 같은 식을 쓴다. */
    gateP(key, raw) {
      const extra = { meet: 0.02 * (this.stats.style - 3), chat: 0.02 * (this.stats.talk - 3), confess: this.confessDelay ? -0.2 : 0 }[key] || 0;
      const I = T.ideal[this.ideal], late = key === 'date2' || key === 'confess';
      let p = (late ? I.gate + I.own * (this.stats.style - 3) : 0) + T.gateBase[key] + T.gateK * (this.preDate ? this.preEff() : this.sA) + T.gateLuck + 0.012 * (this.stats.mind - 3) + extra - this.flags.red * T.redPenalty - (this.flags.caught ? 0.25 : 0);
      if (key === 'confess') p += T.confessTotalK * this.A + D.PERS[this.pers].conf;
      return raw ? p : clamp(p, 0.03, key === 'date1' ? T.afterMax : 0.95);
    }
    /* 이상형 4·5점: 만남 자체가 꼬일 확률(본인 외모가 높으면 줄어든다) */
    lookMissP() { const I = T.ideal[this.ideal]; return clamp(I.meet - I.ownMeet * (this.stats.style - 3), 0, 0.9); }
    /* 한 판 안에서 안 나온 것 하나 고르기(톡 말 묶음·장소 순간). 다 썼으면 null */
    pickFresh(list) { const left = list.filter((x) => !this.usedTalk.includes(x.id)); if (!left.length) return null; const x = this.pickR(left); this.usedTalk.push(x.id); return x; }
    /* 모솔 함정 보기: 돌발상황 보기와 같은 형식(C). 성공 확률로 굴려 반응 글과 호감이 갈린다 */
    trapP(c, P) { if (c.o.early) return clamp(T.early.k * (this.sA - T.early.from), 0, T.early.max); return this.evP(c, P); }
    trapItem(c) { return this.gateOpt({ t: this.fm(c.t), c, score: (P) => { const p = this.trapP(c, P); return { d: (p * c.wa + (1 - p) * c.la) * T.trapScale }; } }, c.o.req, c.o.pers); }
    resolveTrap(c, where) {
      const win = this.rnd() < this.trapP(c, this.P);
      const d = (win ? c.wa : c.la) * T.trapScale;
      const txt = this.fm(win ? c.w : c.l);
      this.sA += d; this.A += d;
      this.logPick(d);
      this.pre.push({ who: 'out', t: txt, win, k: win ? 'good' : 'bad', d });
      const lab = this.fm(c.t).replace(/\x22/g, '');
      if (!win && c.la <= -1) this.note(c.la * T.trapScale, 'rush', `${where}에서 「${lab.slice(0, 30)}」를 고른 순간 호감 ${(c.la * T.trapScale).toFixed(1)}. ${txt.slice(0, 46)}…`);
      return win;
    }
    *trapScene(sc, chs, where) { const items = chs.map((c) => this.trapItem(c)).filter(Boolean); const i = yield* this.ask(sc, items); const c = items[i].c; return { c, win: this.resolveTrap(c, where) }; }
    /* 그림용 정보: 차림·장소·성별(화면의 픽셀 그림이 쓴다) */
    look() { return { gender: this.gender, pers: this.pers, outfit: this.outfit ? this.outfit.id : null, place: this.venue ? "v:" + this.venue : this.route ? "r:" + this.route.id : "home", partner: this.person ? this.person.id : null }; }
    preEff() { return T.preCarry * clamp(this.sA, -4, 6); }
    moodNow() {
      const p = this.gateP(this.curGate);
      // 첫 데이트 전에는 관문이 없으니, 쌓인 호감 자체로 분위기를 보여 준다(이 호감의 일부가 첫 데이트로 이어진다)
      const lv = this.preDate ? (this.sA < -1 ? 0 : this.sA < 0.8 ? 1 : this.sA < 2.5 ? 2 : this.sA < 4.5 ? 3 : 4) : p < 0.12 ? 0 : p < 0.3 ? 1 : p < 0.5 ? 2 : p < 0.75 ? 3 : 4;
      return { lv, label: ['싸늘', '쌀쌀', '미지근', '훈훈', '후끈'][lv], emo: ['🧊', '🌬️', '🙂', '☕', '🔥'][lv], stage: this.preDate ? 'pre' : this.curGate };
    }
    apply(res, extraNoise) {
      const r = typeof res === 'number' ? { d: res, w: [] } : res;
      const d = r.d + (this.rnd() - 0.5) * 2 * T.noise * (extraNoise === undefined ? 1 : extraNoise);
      this.sA += d; this.A += d; this.lastD = d;
      this.logPick(d);
      (r.w || []).forEach((w) => this.note(w.d, w.key, w.text));
      return d;
    }
    react(d, type, tk) {
      const k = d >= 1 ? 'good' : d >= -0.3 ? 'mid' : 'bad';
      if (type === 'chat') {
        let t = tk && tk.re && tk.re[k] && this.rnd() < 0.6 ? this.fm(tk.re[k]) : this.pickR(D.CHATREACT[k]);
        if (this.person.facts.includes('emoji:y')) t += ' ' + this.pickR(D.EMO_Y);
        return { who: 'them', t, k, d };
      }
      const own = D.PREACT && this.person && D.PREACT[this.person.id] && D.PREACT[this.person.id][k];
      if (own && own.length && this.rnd() < 0.45) return { who: 'react', t: this.fm(this.pickR(own)), k, d };
      return { who: 'react', t: this.fm(this.pickR(D.REACT[k])), k, d };
    }

    /* 점수 함수들: P는 전체 정보(full) 또는 아는 것만(known) */
    toneS(tone, P, w) {
      if (!tone) return 0;
      let d = 0;
      if (P.likeTone && P.likeTone.includes(tone)) d += 0.9;
      if (P.disTone && P.disTone.includes(tone)) { d -= 1.0; w.push({ d: -1.0, key: 'textstyle', text: this.fm(`{n은} '${TN[tone]}' 같은 분위기를 싫어하는 사람인데 그 톤으로 간 게 결정적이었다.`) }); }
      const pr = this.pers;
      if (tone === pr) d += 0.4;
      else if (D.OPP[pr] === tone) d -= 0.9;
      return d;
    }
    scoreChat(o, P) {
      const w = []; let d = o.base || 0;
      if (o.fit) o = Object.assign({}, o, { len: P.len || 'short', emoji: P.emoji === undefined ? false : P.emoji });
      if (P.len) { if (o.len === P.len) d += 0.9; else { d -= 0.6; w.push({ d: -0.6, key: 'textstyle', text: this.fm(`{n은} ${P.len === 'long' ? '긴' : '짧은'} 톡을 좋아하는데 ${o.len === 'long' ? '너무 길게' : '너무 짧게'} 보낸 게 결정적이었다.`) }); } }
      if (P.emoji !== undefined) { if (o.emoji === P.emoji) d += 0.6; else { d -= 0.8; w.push({ d: -0.8, key: 'textstyle', text: this.fm(P.emoji ? '{n은} 이모티콘을 좋아하는데 하나도 안 쓴 게 결정적이었다.' : '{n은} 이모티콘을 싫어하는데 잔뜩 붙인 게 결정적이었다.') }); } }
      if (P.speed) {
        const tb = { fast: { fast: 0.6, mid: -0.1, late: -1.8 }, slow: { fast: -0.1, mid: 0.4, late: -0.5 } }[P.speed][o.delay];
        d += tb;
        if (tb <= -1) w.push({ d: tb, key: 'slow', text: this.fm('그날 답장을 하루 뒤에 보낸 게 결정적이었다. {n은} 답장이 빠른 사람이다.') });
      }
      if (o.q) d += 0.4;
      d += this.toneS(o.tone, P, w);
      d += 0.1 * (this.stats.talk - 3) + D.PERS[this.pers].chat;
      return { d, w };
    }
    scoreVal(topic, idx, P, claimCheck) {
      const w = []; let d;
      const V = D.VAL[topic];
      if (idx === 4) { d = -0.8; w.push({ d: -0.8, key: 'values', text: `${V.label} 질문을 얼버무린 게 결정적이었다. 상대는 솔직한 대답을 기다렸다.` }); }
      else {
        const pv = P.val ? P.val[topic] : undefined;
        if (pv === undefined) d = idx === 1 || idx === 2 ? 0.3 : 0.1;
        else {
          const df = Math.abs(pv - idx);
          d = [2.2, 0.6, -1.2, -2.6][df] * T.wrongPenalty;
          if (df >= 2) w.push({ d, key: 'values', text: this.fm(`{n은} ${V.label} 문제에서 반대쪽 생각이었는데 "${V.opts[idx].slice(0, 22)}…"라고 답한 게 결정적이었다.`) });
        }
        if (topic === 'ex') { if (idx === 3) d -= 1.0; if (idx === 2) d -= 0.5; }
        d += D.PERS[this.pers].val * (d > 1 ? 1 : 0);
        if (claimCheck && this.claims[topic] !== undefined && this.claims[topic] !== idx) { d -= 3; w.push({ d: -3, key: 'caught', text: `톡에서 한 말과 다른 답을 해서 들킨 게 결정적이었다. (${V.label})` }); }
      }
      return { d, w };
    }
    scoreVenue(v, P) {
      const w = []; let d = 0.1;
      if (P.places && P.places.includes(v.id)) d = 1.6;
      else if (P.disPlaces && P.disPlaces.includes(v.id)) { d = -2; w.push({ d: -2, key: 'venue', text: this.fm(`{n은} ${v.t}은(는) 싫어하는데 거기로 간 게 결정적이었다.`) }); }
      const wt = this.weather.id;
      if (v.out && wt === 'rain') { d -= 1.6; w.push({ d: -1.6, key: 'venue', text: '비 오는 날 야외 데이트를 고른 게 결정적이었다.' }); }
      if (v.out && wt === 'cold') d -= 0.6;
      if (v.out && wt === 'hot') d -= 0.5;
      if (!v.out && wt === 'rain') d += 0.4;
      if (v.active) { if (this.stats.fit >= 4) d += 0.4; else { d -= 0.8; w.push({ d: -0.8, key: 'venue', text: '체력이 부족한 상태에서 활동 데이트를 고른 게 결정적이었다. 헥헥대다 끝났다.' }); } }
      return { d, w };
    }
    scoreTopic(tp, P) {
      const w = []; let d;
      if (P.topics && P.topics.includes(tp.id)) d = 1.4;
      else { d = -0.2; if (P.topics && P.topics.length) w.push({ d: -0.2, key: 'topic', text: this.fm('{n}의 관심사가 아닌 화제를 꺼낸 게 아쉬웠다.') }); }
      d += this.toneS(tp.tone, P, w) * 0.7 + 0.1 * (this.stats.talk - 3);
      return { d, w };
    }
    scoreOutfit(o, P) {
      const w = []; const ctx = this.route.ctx;
      let d = 1.5 - Math.min(2.4, Math.abs(o.form - ctx.form)) * 1.0 + (o.base || 0);
      if (Math.abs(o.form - ctx.form) >= 1.6) w.push({ d: -1.6, key: 'outfit', text: `${ctx.name}에 "${o.t}" 차림은 맞지 않았다. 그게 결정적이었다.` });
      if (P.taste && o.tag === P.taste) d += 0.9;
      const wt = this.weather.id;
      if (wt === 'cold' && o.warm < 2) { d -= 1.4; w.push({ d: -1.4, key: 'outfit', text: `추운 날씨에 "${o.t}"로 온 게 결정적이었다.` }); }
      if (wt === 'hot' && o.cool < 2) { d -= 1.4; w.push({ d: -1.4, key: 'outfit', text: `더운 날씨에 "${o.t}"로 온 게 결정적이었다.` }); }
      if (o.quirky) d += P.likeTone && P.likeTone.includes('playful') ? 1.2 : -0.8;
      d += 0.18 * (this.stats.style - 3);
      return { d, w };
    }
    evP(c, P) {
      let p = c.p + T.eventShift + D.PERS[this.pers].ev + 0.02 * (this.stats.mind - 3);
      const o = c.o || {};
      if (o.st) p += 0.04 * (this.stats[o.st] - 3);
      if (o.me && o.me[this.pers]) p += o.me[this.pers];
      if (o.req) p += 0.03 * (this.stats[o.req.st] - o.req.min);
      if (o.pm) Object.keys(o.pm).forEach((k) => {
        if (k === 'easy' || k === 'neat') { if (P.trait === k) p += o.pm[k]; }
        else if (k.startsWith('L:')) { if (P.likeTone && P.likeTone.includes(k.slice(2))) p += o.pm[k]; }
        else if (k.startsWith('D:')) { if (P.disTone && P.disTone.includes(k.slice(2))) p += o.pm[k]; }
      });
      return clamp(p, 0.05, 0.95);
    }
    approachP(r) {
      let p = r.base * T.approachScale + (D.PERS[this.pers].route[r.id] || 0);
      if (r.id === 'app' || r.id === 'hunt') p += 0.03 * (this.stats.style - 3);
      if (r.id === 'hunt') p += 0.02 * (this.stats.talk - 3);
      if (r.id === 'club') p += 0.02 * (this.stats.fit - 3);
      return clamp(p, 0.05, 0.92);
    }

    /* 단서 */
    reveal(n, prefix) {
      const out = [];
      for (let i = 0; i < n; i++) {
        const left = this.person.facts.filter((f) => !this.known.has(f));
        if (!left.length) break;
        const f = this.pickR(left);
        this.known.add(f);
        out.push({ who: 'clue', t: `${prefix} “${D.CLUE[f]}”`, raw: D.CLUE[f] });
      }
      return out;
    }
    pmsg(extra, tail) {
      const P = this.person;
      let t = extra;
      if (P.len === 'long' && tail) t += tail;
      if (P.facts.includes('emoji:y')) t += ' ' + this.pickR(D.EMO_Y);
      return this.fm(t);
    }

    /* 관문 */
    *gate(key, passText) {
      const sA0 = this.sA, red0 = this.flags.red, log0 = this.stageLog, carry0 = this.sAStart || 0;
      const p = this.gateP(key);
      this.curGate = null;
      const stageIdx = { date1: 4, date2: 5, confess: 6 }[key];
      const ok = this.rnd() < p;
      this.gateLog.push({ key, p, ok, sA: sA0 });
      this.flags.red = 0;
      const carry = 0.3 * clamp(this.sA, -3, 6);
      const notes = this.notes;
      this.sA = carry; this.sAStart = carry; this.notes = []; this.stageLog = [];
      if (ok) {
        this.bestStage = Math.max(this.bestStage, stageIdx);
        this.pre.push({ who: 'pass', t: this.fm(passText) });
        return true;
      }
      this.failKey = key;
      const need = (0.7 - (this.gateP(key, true) - T.gateK * sA0)) / T.gateK; // 70% 확률로 넘는 데 필요했던 호감(잘리기 전 식으로)
      this.failInfo = { key, p, sA: sA0, need, carry: carry0, red: red0, log: log0 };
      this.failNotes = notes;
      this.failStage = key;
      return false;
    }
    reasonFrom() {
      let worst = null;
      (this.failNotes || []).forEach((n) => { if (!worst || n.d < worst.d) worst = n; });
      if (this.flags.caughtNote) worst = this.flags.caughtNote;
      const fi = this.failInfo;
      if (worst && (worst.d <= -1.5 || (worst.d <= -0.3 && !(fi && fi.p < 0.5)))) return worst;
      if (fi && fi.p < 0.7) {
        const gap = (fi.log || []).reduce((m, x) => (x.gap > (m ? m.gap : 0.4) ? x : m), null);
        const pc = Math.round(fi.p * 100);
        const more = gap ? ` 가장 아쉬운 선택은 「${gap.label.slice(0, 22)}」였다. 「${gap.best.slice(0, 22)}」 쪽이 더 잘 맞았다.` : worst ? ` 제일 크게 깎인 순간: ${worst.text}` : '';
        return { key: 'short', text: `나는 "분위기 좋았다"고 믿었지만, ${STAGE_NM[fi.key]} 판정을 넘기엔 호감이 모자랐다. 통과 확률 ${pc}%.${more}` };
      }
      const nm = fi ? STAGE_NM[fi.key] : '';
      return { key: 'luck', text: `나는 "오늘 완벽했다"고 생각했다. 실제로도 나쁘지 않았다. 그래도 ${nm} 판정은 ${fi ? Math.round(fi.p * 100) : '?'}% 확률이었고, 남은 ${fi ? 100 - Math.round(fi.p * 100) : '?'}%에 걸렸다. 그 확률을 올리는 법은 아래에 적었다.` };
    }
    /* 실패 화면에 보여 줄 구체적인 내역 */
    failDetail() {
      const fi = this.failInfo;
      if (!fi) return null;
      const lines = [];
      const short = fi.need - fi.sA;
      const f1 = (x) => (Math.round(x * 10) / 10).toFixed(1);
      lines.push(short > 0.05 ? `호감 ${f1(fi.sA)}점. 70% 확률로 넘으려면 ${f1(fi.need)}점이 필요했다. (${f1(short)}점 모자람, 통과 확률 ${Math.round(fi.p * 100)}%)` : `호감 ${f1(fi.sA)}점. 통과 확률 ${Math.round(fi.p * 100)}%였는데 운이 따라주지 않았다.`);
      if (fi.carry > 0.05) lines.push(`▲ 앞 단계에서 이어 온 호감 +${f1(fi.carry)}`);
      else if (fi.carry < -0.05) lines.push(`▼ 앞 단계(첫 만남·톡)에서 이어 온 분위기 ${f1(fi.carry)}`);
      const sorted = fi.log.slice().sort((a, b) => a.d - b.d);
      const sh = (x) => `「${x.label.replace(/^[^가-힣A-Za-z0-9"']+/, '').slice(0, 30)}」`;
      sorted.filter((x) => x.d < 0.3).slice(0, 2).forEach((x) => lines.push(`▼ ${sh(x)} ${f1(x.d)}`));
      sorted.slice().reverse().filter((x) => x.d >= 0.8).slice(0, 2).forEach((x) => lines.push(`▲ ${sh(x)} +${f1(x.d)}`));
      if (fi.red > 0) lines.push('▼ 크게 망한 사건이 있어 이 관문 확률이 더 깎였다.');
      if (fi.key === 'confess') lines.push(`이번 기회 전체에 쌓인 호감 ${f1(this.A)}점 → 고백 확률 ${this.A >= 0 ? '+' : ''}${Math.round(T.confessTotalK * this.A * 100)}%p. 고백은 이 누적 호감이 가장 크게 좌우한다.`);
      const I = T.ideal[this.ideal];
      if ((fi.key === 'date2' || fi.key === 'confess') && I.gate + I.own * (this.stats.style - 3) < -0.005) lines.push(`▼ 이상형 ${this.ideal}점 눈높이 때문에 이 판정이 ${Math.round(-(I.gate + I.own * (this.stats.style - 3)) * 100)}%p 깎였다. (본인 외모 ${this.stats.style})`);
      lines.push('지나온 판정: ' + this.gateLog.map((g) => `${STAGE_NM[g.key]} ${Math.round(g.p * 100)}% ${g.ok ? '통과' : '탈락'}`).join(' → '));
      if (D.RAISE[fi.key]) lines.push('올리는 법: ' + D.RAISE[fi.key]);
      return lines;
    }
    *failScene(stageKey, reasonOverride) {
      const r = reasonOverride || this.reasonFrom();
      const F = r.key.startsWith('event:') ? this.eventFail(r.key) : D.FAIL[r.key];
      this.rec.fails[r.key] = (this.rec.fails[r.key] || 0) + 1;
      const tip = F.tip;
      if (!this.tips.has(r.key)) { this.tips.add(r.key); this.rec.newTips.push(r.key); }
      const closers = D.CLOSER[stageKey] || D.CLOSER.approach;
      const rej = D.REJ[this.person ? this.person.id : 'maru'];
      const lines = [];
      lines.push(this.fm(this.pickR(closers)));
      if (this.person && ['confess', 'date2', 'ask'].includes(stageKey) && this.rnd() < 0.6) lines.push(this.pickR(rej));
      const left = T.maxChances - this.chance;
      let detail = !reasonOverride && this.failInfo && this.failInfo.key === stageKey ? this.failDetail() : null;
      if (!detail && D.RAISE[stageKey]) detail = ['올리는 법: ' + D.RAISE[stageKey]];
      if (D.INNER[stageKey]) lines.push(this.fm(this.pickR(D.INNER[stageKey])));
      this.failInfo = null;
      this.chLog.push(`${this.chance}번째(${this.age()}살 ${this.season()}) ${this.person ? this.person.name : '만남 불발'} · ${STAGE_NM[stageKey] || stageKey}에서 끝 · ${F.name}`);
      yield* this.info({ kind: 'fail', title: '이번 기회는 여기까지', emo: F.emo, type: F.name, key: r.key, lines, reason: r.text, detail, tip, newTip: this.rec.newTips.includes(r.key), left }, left > 0 ? `다음 기회로 (남은 기회 ${left}번)` : '3년을 마무리한다');
    }
    eventFail(key) {
      const ev = D.EVENTS.find((e) => 'event:' + e.id === key);
      return { name: `${ev.title}형`, emo: ev.emo, tip: D.EV_TIP };
    }

    /* 큰 흐름 */
    *main() {
      if (this.chance === 1 && !this.usedEv.length) { const P0 = D.PERS[this.pers], I0 = D.IDEAL[this.ideal]; this.pre.push({ who: 'mono', t: `이번 판의 나: ${P0.emo} ${P0.name}. ${P0.desc}` }, { who: 'mono', t: `고른 이상형: ${I0.emo} 외모 ${this.ideal}점 「${I0.name}」. ${I0.desc}` }); }
      while (this.chance <= T.maxChances) {
        if (this.chance > 1 && !this.skipCare) yield* this.selfCare();
        this.skipCare = false;
        const r = yield* this.chanceFlow();
        if (r.success) {
          this.result = { success: true, partner: this.person.id, chance: this.chance, early: !!r.early, ideal: this.ideal };
          this.rec.endings['win:' + this.person.id] = 1;
          const P = this.person, IE = D.IDEAL_END[this.ideal];
          const lines = [r.early ? this.fm('첫 데이트 날 고백해서 성공한, 연애 글에도 없는 경우다. {n}도 나중에 "그날 왜 받아 줬는지 모르겠다"고 했다.') : this.fm(P.win), D.SUCCESS_EPI[this.pers]];
          if (this.poopCount() > 0) lines.push(D.WIN_POOP);
          lines.push(...IE.lines.map((l) => this.fm(l)));
          lines.push(`${this.age()}살 ${this.season()}, ${this.chance}번째 기회에서 성공했다. (이상형 외모 ${this.ideal}점)`);
          if (this.chLog.length) lines.push('지나온 기회: ' + this.chLog.join(' / '));
          yield* this.info({ kind: 'end', win: true, title: IE.title || '모솔 탈출!', emo: this.ideal === 1 ? '💔' : '🎉', lines, partner: { name: P.name, emo: P.emo[this.gender === 'm' ? 0 : 1], job: P.job }, endKey: 'win:' + P.id }, '엔딩 도감 보기');
          return;
        }
        this.chance++;
      }
      // 특별 실패 엔딩(판에서 벌어진 일로 정해진다) → 없으면 얼마나 멀리 갔는지로
      // 1213night: 급똥이 한 판 최대 2번이라 '화장실의 전설'이 거의 모든 판에 나오지 않게, 두 번째 만남을 넘겨 본 판은 '아슬아슬'이 먼저다
      const sp = this.bestStage >= 5 ? null : this.poopCount() >= T.legendEnd ? 'legend' : this.tally.friend >= 2 ? 'friends' : this.usedEv.length >= T.chaosEnd ? 'chaos' : null;
      let key, title, emo, line;
      if (sp) { const X = D.FAILEND_SP[sp]; key = 'lose:' + sp; title = X.title; emo = X.emo; line = this.pickR(X.lines); }
      else {
        const tier = this.bestStage >= 5 ? 2 : this.bestStage >= 4 ? 1 : 0;
        key = 'lose:' + D.FAILEND[tier].tier; title = '28살, 모솔 유지'; emo = '🕯️'; line = this.pickR(D.FAILEND[tier].lines);
      }
      this.person = null; this.route = null; this.venue = null; this.outfit = null; this.curGate = null;
      this.result = { success: false, end: key };
      this.rec.endings[key] = 1;
      yield* this.info({ kind: 'end', head: '28살 봄 · 3년이 지났다', win: false, title, emo, lines: [line, `이번 판에 겪은 돌발상황 ${this.usedEv.length}개. 이상형 외모 ${this.ideal}점.`, '여섯 번의 기회:', ...this.chLog], endKey: key }, '엔딩 도감 보기');
    }
    poopCount() { return this.usedEv.filter((id) => { const e = D.EVENTS.find((x) => x.id === id); return e && e.fam === 'poop'; }).length; }

    /* 자기 관리: 활동마다 오르는 능력이 다르고, 확률로 웃긴 부작용이 붙는다 */
    careScore(a) {
      const W = { style: 1.0, talk: 1.0, mind: 0.7, money: 0.6, fit: 0.5 };
      let s = 0;
      a.outs.forEach((o) => Object.keys(o.eff).forEach((k) => (s += o.p * o.eff[k] * (W[k] - 0.15 * this.stats[k]))));
      return s;
    }
    *selfCare() {
      const head = `${this.age()}살 ${this.season()}로 가는 길`;
      const done = [];
      for (let round = 0; round < 2; round++) {
        const pool = D.CARE.filter((a) => !done.includes(a.id) && (!a.pers || a.pers === this.pers));
        const mine = pool.filter((a) => a.pers);
        const reqs = this.shuffle(pool.filter((a) => a.req)).slice(0, 1);
        const rest = this.shuffle(pool.filter((a) => !a.pers && !a.req)).slice(0, 5 - mine.length - reqs.length);
        const list = [...mine, ...reqs, ...rest];
        const items = list.map((a) => this.gateOpt({ t: `${a.emo} ${a.t}`, sub: a.sub, a, aux: a.outs.reduce((x, o) => x + o.p * (o.eff.style || 0), 0), score: () => this.careScore(a) }, a.req, a.pers));
        this.person = null; this.thread = null; this.curGate = null; this.route = null; this.venue = null; this.outfit = null;
        const i = yield* this.ask({ kind: 'care', title: round === 0 ? '다음 기회까지 6개월, 뭘 하며 보낼까?' : '남은 시간에 하나 더', text: '고른 활동에 따라 능력이 오르내린다. 가끔 부작용이 있다(능력 1~8).', head }, items);
        const a = items[i].a;
        done.push(a.id);
        let x = this.rnd(), out = a.outs[a.outs.length - 1];
        for (const o of a.outs) { x -= o.p; if (x < 0) { out = o; break; } }
        const ch = Object.keys(out.eff).map((k) => { const v0 = this.stats[k]; this.stats[k] = clamp(v0 + out.eff[k], 1, 8); const dv = this.stats[k] - v0; return dv ? `${D.STATS[k][1]} ${dv > 0 ? '+' : ''}${dv}` : ''; }).filter(Boolean);
        this.pre.push({ who: 'out', t: `${out.t}${ch.length ? ` (${ch.join(', ')})` : ''}`, win: !Object.values(out.eff).some((v) => v < 0) });
      }
    }

    *chanceFlow() {
      this.failStage = null; this.A = 0; this.sA = 0; this.notes = []; this.stageLog = []; this.sAStart = 0; this.curGate = null; this.failInfo = null; this.flags = { red: 0, caught: false }; this.claims = {}; this.known = new Set(); this.thread = null; this.person = null; this.P = null; this.gateLog = [];
      this.weather = this.pickR(D.WEATHER);
      this.oc = null; this.ocDone = false; this.venue = null; this.venue1 = null; this.confessDelay = false; this.outfit = null; this.route = null;
      // 1 만날 길: 어느 길이든 사람은 만난다. 길이 꼬이면 억지로 잡힌 만남이 되고 호감이 깎인 채 시작한다.
      const routeItems = D.ROUTES.map((r) => {
        const p = this.approachP(r);
        const mod = D.PERS[this.pers].route[r.id] || 0;
        const tag = mod >= 0.06 ? '내 성격에 잘 맞음' : mod <= -0.1 ? '내 성격엔 어려움' : '';
        return { t: `${r.emo} ${r.t}`, sub: r.d, tag, tagc: tag === '내 성격엔 어려움' ? 'hard' : '', r, score: () => p * 2 + (T[r.clues] / 4) * 0.8 };
      });
      const ri = yield* this.ask({ kind: 'route', title: '기회가 왔다. 어떻게 만날까?', text: `오늘 날씨는 ${this.weather.t}. 이번 기회에 쓸 방법을 고른다. 꼬리표는 처음에 고른 내 성격 기준이다. 성격에 안 맞는 길이면 첫 만남부터 꼬인다.` }, routeItems);
      this.route = D.ROUTES[ri];
      // 이상형 4·5점: 만남 자체가 꼬일 수 있다(3점 이하는 매 기회 첫 데이트까지 반드시 간다)
      if (this.lookMissP() > 0 && this.rnd() < this.lookMissP()) {
        this.pre.push({ who: 'out', t: this.ideal >= 5 ? D.LOOKMISS[this.route.id] : D.LOOKMISS4, win: false, k: 'bad' });
        yield* this.failScene('lookmeet', { key: 'lookmeet', text: `이상형 ${this.ideal}점은 만남부터 ${Math.round(this.lookMissP() * 100)}% 확률로 꼬인다(본인 외모 ${this.stats.style}). 이번엔 그 확률에 걸렸다.` });
        return { success: false };
      }
      const missed = this.rnd() >= this.approachP(this.route);
      this.bestStage = Math.max(this.bestStage, 1);
      let pool = D.PEOPLE.filter((p) => p.routes.includes(this.route.id) && !this.used.includes(p.id));
      if (!pool.length) pool = D.PEOPLE.filter((p) => !this.used.includes(p.id));
      if (!pool.length) pool = D.PEOPLE;
      this.person = this.pickR(pool);
      this.used.push(this.person.id);
      this.P = fromFacts(this.person.facts);
      this.pre.push({ who: 'mono', t: this.fm(D.IDEAL[this.ideal].look) });
      this.curGate = 'date1'; this.preDate = true; // 첫 데이트 전: 관문 없음, 쌓인 호감의 일부(preCarry)만 첫 데이트로 이어진다
      if (missed) {
        this.pre.push({ who: 'out', t: this.route.lose, win: false });
        this.pre.push({ who: 'out', t: this.fm(this.route.rescue), win: true });
        this.sA += T.approachMiss; this.A += T.approachMiss;
        this.stageLog.push({ label: '만날 길이 꼬임', d: T.approachMiss, gap: 0, best: '' });
        this.note(T.approachMiss, 'approach', `"${this.route.t}" 길이 나한테 맞지 않아 첫 만남부터 꼬였다. (${D.PERS[this.pers].name}에게는 어려운 길이었다)`);
      } else this.pre.push({ who: 'out', t: this.route.win, win: true });
      const th = D.TASTE_HINT[this.P.taste];
      if (th && th[this.route.id] && this.rnd() < (T.tasteHint[this.route.id] || 0)) {
        this.known.add('taste:' + this.P.taste);
        this.pre.push({ who: 'clue', t: th[this.route.id], hint: true });
      }
      const nClue = missed ? Math.max(0, T[this.route.clues] - 1) : T[this.route.clues];
      this.reveal(nClue, '').forEach((c) => this.pre.push({ who: 'clue', t: `${this.route.pre} ${c.t.trim()}` }));
      // 2 코디: 망쳐도 탈락은 없다. 그 차림 그대로 나가서 사건이 터진다.
      const form = this.route.ctx.form;
      let outs = this.shuffle(D.OUTFITS).slice(0, 6);
      if (!outs.some((o) => Math.abs(o.form - form) < 1)) outs[0] = D.OUTFITS.find((o) => Math.abs(o.form - form) < 1);
      const oi = yield* this.ask({ kind: 'outfit', title: `코디: ${this.route.ctx.name}`, text: this.fm(`{r:outfitQ} 날씨는 ${this.weather.t}. 장소와 날씨는 알 수 있다. 상대 단서가 보였다면 곱씹어 보자. 잘못 입으면 그 차림으로 하루를 버텨야 한다.`) }, outs.map((o) => ({ t: o.t, o, score: (P) => this.scoreOutfit(o, P) })));
      const o = outs[oi]; this.outfit = o;
      const d = this.apply(this.scoreOutfit(o, this.P));
      this.pre.push({ who: 'react', t: this.fm(d >= 1 ? o.good : d <= -0.3 ? o.bad : '{n은} 내 옷을 한 번 훑어봤다. 별말은 없었다. 무난했다.'), k: d >= 1 ? 'good' : d <= -0.3 ? 'bad' : 'mid' });
      if (d <= -0.3) { this.oc = this.outfitCase(o); if (this.oc) this.pre.push({ who: 'out', t: '갈아입을 시간은 없다. 오늘 하루를 이 차림으로 버텨야 한다. 불길하다.', win: false }); }
      // 첫 만남 자리의 돌발상황
      if (this.rnd() < T.evMeet) yield* this.eventBeat('meet');
      // 3 톡
      this.thread = [];
      const greet = { friend: '안녕하세요, 소개받은 {n이에요}. 아까 즐거웠어요.', app: '안녕하세요! 앱에서 매칭된 {n이에요}. 아까 잘 들어가셨어요?', hunt: '안녕하세요. 아까 번호 알려 드린 {n이에요}.', club: '안녕하세요, 모임에서 인사했던 {n이에요}.', wedding: '안녕하세요, 결혼식에서 뵌 {n이에요}.' }[this.route.id];
      this.person.facts.filter((f) => f.startsWith('len:') || f.startsWith('emoji:')).forEach((f) => this.known.add(f));
      const tk = this.pickFresh(D.TALK1) || this.pickR(D.TALK1);
      this.thread.push({ who: 'them', t: this.pmsg(greet) });
      this.thread.push({ who: 'them', t: this.pmsg(tk.them, tk.tail) });
      const c1i = this.shuffle(tk.opts).concat(D.TALK1_EXTRA).map((o) => this.gateOpt({ t: o.t, sub: o.sub || '', o, score: (P) => this.scoreChat(o, P) }, o.req, o.pers)).filter(Boolean);
      const i1 = yield* this.ask({ kind: 'chat', title: '첫 톡, 뭐라고 답할까?', text: '상대 톡 스타일(길이·이모티콘·답장 속도)과 내 답장의 박자가 맞아야 한다.' }, c1i);
      const o1 = c1i[i1].o;
      this.thread.push({ who: 'me', t: o1.t, sub: o1.sub });
      const d1 = this.apply(this.scoreChat(o1, this.P));
      this.known.add('speed:' + this.person.facts.find((f) => f.startsWith('speed:')).slice(6));
      this.thread.push({ who: 'sys', t: this.person.facts.includes('speed:fast') ? '— 상대는 1분 만에 답장했다 —' : '— 상대는 5시간 뒤에 답장했다 —' });
      this.thread.push(this.react(d1, 'chat', tk));
      const rv = this.reveal(1, '');
      const t2 = this.pickR(['weekend', 'work', 'money', 'contact']);
      this.t1 = t2;
      const V2 = D.VAL[t2];
      this.thread.push({ who: 'them', t: this.fm(this.pickR(D.VAL_LEAD) + V2.q) });
      const i2 = yield* this.ask({ kind: 'chat', title: '가치관 질문이 날아왔다', text: '정답이 하나로 정해져 있지 않다. 한 번 한 말은 기억해야 한다.' },
        V2.opts.map((t, k) => ({ t, score: (P) => this.scoreVal(t2, k, P, false) })).concat([{ t: '"음… 글쎄요 ㅎㅎ" 얼버무린다', score: (P) => this.scoreVal(t2, 4, P, false) }]));
      this.thread.push({ who: 'me', t: i2 < 4 ? V2.opts[i2] : '음… 글쎄요 ㅎㅎ' });
      if (i2 < 4) this.claims[t2] = i2;
      const d2 = this.apply(this.scoreVal(t2, i2, this.P, false));
      this.thread.push(this.react(d2, 'chat'));
      if (rv.length) this.thread.push({ who: 'them', t: rv[0].raw });
      // 읽씹: 포기해도 끝나지 않는다. 늦게 붙잡는 대가로 호감이 깎인다.
      const pg = this.person.facts.includes('speed:slow') ? 0.55 : 0.35;
      if (this.rnd() < pg) {
        this.thread.push({ who: 'sys', t: '— 읽음 표시가 떴는데 답이 없다. 하루가 지났다 —' });
        const gv = this.ghostN++ % 3;
        const GH = Object.keys(D.GHOST_T).map((kind) => ({ kind, t: D.GHOST_T[kind][gv] }));
        const gi = yield* this.ask({ kind: 'chat', title: '읽씹이다', text: this.fm('{n의} 답이 오지 않는다. 어떻게 할까?') }, GH.map((g) => ({ t: g.t, g, score: (P) => this.scoreGhost(g, P) })));
        const g = GH[gi];
        const dg = this.apply(this.scoreGhost(g, this.P));
        this.thread.push({ who: 'me', t: g.kind === 'quit' ? '(답장을 쓰다 지웠다. 마음을 접기로 했다)' : g.t });
        if (g.kind === 'quit') {
          this.thread.push({ who: 'sys', t: '— 사흘 뒤, 잊을 만할 때 답장이 왔다 —' });
          this.thread.push({ who: 'them', t: this.fm('앗 죄송해요, 폰을 세탁기에 돌렸어요 ㅠㅠ 아직 연락해도 돼요?') });
          this.thread.push({ who: 'me', t: '(접었던 마음을 허겁지겁 다시 폈다)' });
        }
        if (dg < -1) this.flags.red++;
        this.thread.push(this.react(dg, 'chat'));
      }
      // 톡 돌발상황
      if (this.rnd() < T.evChat) { const keep = this.thread; this.thread = null; yield* this.eventBeat('chat'); this.thread = keep; }
      const tk3 = this.pickFresh(D.TALK3) || this.pickR(D.TALK3);
      const c3 = this.shuffle(tk3.opts);
      this.thread.push({ who: 'them', t: this.fm(this.person.facts.includes('emoji:y') ? tk3.them + ' ' + this.pickR(D.EMO_Y) : tk3.them) });
      const i3 = yield* this.ask({ kind: 'chat', title: '약속을 잡자', text: '첫 데이트 날짜를 어떻게 잡을까?' }, c3.map((o) => ({ t: o.t, score: (P) => this.scoreAppt(o, P) })));
      this.thread.push({ who: 'me', t: c3[i3].t });
      const d3 = this.apply(this.scoreAppt(c3[i3], this.P));
      this.thread.push(this.react(d3, 'chat'));
      this.pre.push(...this.reveal(1, this.fm('{n}의 {r:readFrom}에서 읽은 것:')));
      this.thread = null;
      // 4 첫 데이트: 여기까지는 누구나 온다. 앞에서 쌓인 호감·분위기를 안고 간다.
      this.bestStage = Math.max(this.bestStage, 2);
      const mv = this.moodNow();
      const carry = this.preEff(); this.preDate = false;
      this.sA = carry; this.sAStart = carry; this.stageLog = [];
      this.pre.push({ who: 'pass', t: this.fm(`첫 데이트 날이 왔다. 첫 만남과 톡에서 쌓인 분위기: ${mv.emo} ${mv.label}`) });
      if ((yield* this.dateFlow(1)) === 'early') return { success: true, early: true };
      // 5 애프터 잡기: 연락 방식도 첫 데이트 호감에 더해지고, 그다음 한 번만 판정한다(진짜 박살낸 판만 떨어진다)
      const askIt = D.ASK.map((a) => ({ t: this.fm(a.t), a, score: (P) => this.scoreAsk(a, P) })).concat([this.trapItem(this.pickR(D.ASK_TRAP))]);
      const ai = yield* this.ask({ kind: 'ask', title: '애프터를 잡자', text: this.fm('집에 왔다. {n에게} 어떻게 연락할까?') }, askIt);
      if (askIt[ai].c) this.resolveTrap(askIt[ai].c, '애프터 연락');
      else {
        const da = this.apply(this.scoreAsk(askIt[ai].a, this.P));
        this.pre.push({ who: 'react', t: this.fm(da >= 1 ? '{n}에게서 곧바로 답이 왔다. "좋아요!"' : da <= -0.3 ? '{n}의 답이 한참 뒤에 왔다. "네… 시간 봐서요."' : '{n}의 답이 왔다. "네 그래요~"'), k: da >= 1 ? 'good' : da <= -0.3 ? 'bad' : 'mid', d: da });
      }
      if (!(yield* this.gate('date1', '애프터 약속이 잡혔다! {n은} 헤어질 때 자꾸 뒤를 돌아봤었다.'))) { yield* this.failScene('date1'); return { success: false }; }
      // 6 두 번째 만남
      yield* this.dateFlow(2);
      if (!(yield* this.gate('date2', '두 번째 만남 통과. 둘 사이의 거리가 한 뼘 가까워졌다.'))) { yield* this.failScene('date2'); return { success: false }; }
      // 7 고백
      this.curGate = 'confess';
      if (this.rnd() < T.evConfess) yield* this.eventBeat('confess');
      const cf = D.CONF.map((c) => this.gateOpt(Object.assign({}, c, { t: this.fm(c.t), c }), c.req, c.pers)).filter(Boolean);
      const ci = yield* this.ask({ kind: 'confess', title: '고백의 순간', text: this.fm('분위기가 좋다. {n에게} 마음을 전하자. 어떻게 말할까?') }, cf.map((c) => Object.assign(c, { score: (P) => this.scoreConf(c.c, P) })));
      this.apply(this.scoreConf(cf[ci].c, this.P));
      this.confessDelay = !!cf[ci].c.delay;
      const ok = yield* this.gate('confess', '고백 성공! {n은} 얼굴이 붉어지며 고개를 끄덕였다.');
      if (ok) return { success: true };
      if (this.A >= 6 && this.rnd() < 0.45) {
        const P = this.person; this.rec.endings['friend:' + P.id] = 1; this.tally.friend++;
        this.chLog.push(`${this.chance}번째(${this.age()}살 ${this.season()}) ${P.name} · 고백에서 끝 · 친구로 남음형`);
        yield* this.info({ kind: 'fail', title: '친구로 남음', emo: '🤝', type: '친구로 남음형', key: 'friend', lines: [this.fm(P.friend)], reason: '고백은 거절당했지만 마음은 통했다. 서로 좋은 사람이라는 건 확인했다.', tip: '좋은 사람이어도 설렘이 같지 않을 수 있다. 괜찮다.', left: T.maxChances - this.chance, endKey: 'friend:' + P.id }, T.maxChances > this.chance ? `다음 기회로 (남은 기회 ${T.maxChances - this.chance}번)` : '3년을 마무리한다');
        return { success: false };
      }
      yield* this.failScene('confess');
      return { success: false };
    }
    /* 망친 코디가 어떤 꼴인지: 너무 차려입음/너무 대충/추운 날 얇게/더운 날 두껍게/튀는 옷 */
    outfitCase(o) {
      const wt = this.weather.id, df = o.form - this.route.ctx.form;
      if (wt === 'cold' && o.warm < 2) return 'cold';
      if (wt === 'hot' && o.cool < 2) return 'hot';
      if (o.quirky && !(this.P.likeTone || []).includes('playful')) return 'quirky';
      if (df >= 1) return 'over';
      if (df <= -1) return 'under';
      return null;
    }
    scoreGhost(g, P) {
      const w = []; let d = 0;
      const slow = P.speed === 'slow', fast = P.speed === 'fast';
      const tbl = { spam: slow ? -2 : fast ? -1.2 : -1.5, wait: slow ? 1.6 : fast ? -0.8 : 0.3, light: slow ? 0.8 : fast ? 1.4 : 0.6, call: slow ? -2.5 : fast ? -0.3 : -1, quit: -2 };
      d = tbl[g.kind];
      if (g.kind === 'quit') w.push({ d, key: 'quit', text: '답이 늦다고 마음을 접었다가 허겁지겁 다시 붙잡은 게 결정적이었다. 상대는 그냥 느린 사람이었다.' });
      else if (d <= -1) w.push({ d, key: 'ghost', text: this.fm('{n}의 읽씹 앞에서 "' + (g.kind === 'spam' ? '연타 톡' : g.kind === 'call' ? '전화' : '기다리기') + '"를 택한 게 결정적이었다. 상대의 속도를 읽지 못했다.') });
      return { d, w };
    }
    scoreAppt(o, P) {
      const w = []; let d = o.base;
      d += this.toneS(o.tone, P, w);
      if (P.speed === 'fast') d += 0.5 * o.dec; else if (P.speed === 'slow') d += o.dec < 0 ? 0.1 : 0.3;
      d += D.PERS[this.pers].chat * 0.5;
      return { d, w };
    }
    scoreAsk(a, P) {
      const w = []; let d = a.base;
      const pv = P.val ? P.val.contact : undefined;
      if (pv !== undefined) { const df = Math.abs(pv - a.freq); d += [1.6, 0.5, -0.6, -1.5][df]; }
      if (a.call && P.speed === 'slow') d -= 0.8;
      d += this.toneS(a.tone, P, w);
      if (d <= -0.8) w.push({ d, key: 'ask', text: this.fm('애프터 연락 방식이 {n}의 연락 스타일과 맞지 않았다. 그게 결정적이었다.') });
      return { d, w };
    }
    scoreConf(c, P) {
      const w = []; let d = c.base;
      d += this.toneS(c.tone, P, w);
      if (d <= -0.8) w.push({ d, key: 'confess', text: this.fm('고백의 방식과 타이밍이 {n에게} 와닿지 않았다. 그게 결정적이었다.') });
      return { d, w };
    }

    *dateFlow(n) {
      const dn = n === 1 ? '첫 데이트' : '두 번째 만남(애프터)';
      this.curGate = n === 1 ? 'date1' : 'date2';
      const vs = this.shuffle(D.VENUES).slice(0, 6);
      const vi = yield* this.ask({ kind: 'venue', title: `${dn}: 어디로 갈까?`, text: `날씨 ${this.weather.t}. 돈 능력치가 부족하면 계산할 때 곤란해질 수 있다. (내 돈 ${this.stats.money})` }, vs.map((v) => ({ t: `${v.emo} ${v.t}`, sub: `필요 돈 ${'💰'.repeat(Math.max(1, v.cost))}${v.cost === 0 ? '(무료)' : ''}`, v, score: (P) => { const r = this.scoreVenue(v, P); if (v.cost >= this.stats.money) r.d -= 0.6; return r; } })));
      const v = vs[vi];
      this.venue = v.id;
      if (n === 1) this.venue1 = v.id;
      const dv = this.apply(this.scoreVenue(v, this.P));
      this.broke = v.cost >= this.stats.money && v.cost > 0;
      this.pre.push({ who: 'out', t: v.line });
      this.pre.push(this.react(dv));
      // 장소마다 터지는 모솔의 순간(손 덥석 같은 성급한 보기가 섞여 있다)
      const mom = this.pickFresh(D.MOMENTS.filter((m) => m.venue === v.id));
      if (mom) yield* this.trapScene({ kind: 'moment', title: `${v.emo} ${v.t}, 그 순간`, text: this.fm(mom.text) }, mom.ch, v.t);
      if (n === 1) {
        yield* this.topicBeat();
        yield* this.valueBeat(false);
        yield* this.eventBeat('date');
        yield* this.topicBeat();
        if (this.rnd() < T.evDate1b) yield* this.eventBeat('date');
      } else {
        yield* this.valueBeat(true);
        yield* this.topicBeat();
        yield* this.eventBeat('after');
        if (this.rnd() < T.evDate2b) yield* this.eventBeat('date');
      }
      const pays = D.PAY.map((p) => this.gateOpt({ t: p.t, p, score: (P) => this.scorePay(p, P) }, p.req, p.pers)).filter(Boolean).concat([this.trapItem(this.pickR(D.PAY_TRAP))].filter(Boolean));
      const pi = yield* this.ask({ kind: 'pay', title: '계산의 순간', text: this.fm(`${(D.PAYLINE && D.PAYLINE[this.venue]) || '계산서가 도착했다.'} {n은} 지갑을 보는 듯 마는 듯하다.${this.broke ? ' (내 카드 사정이 불안하다…)' : ''}`) }, pays);
      if (pays[pi].c) this.resolveTrap(pays[pi].c, '계산대');
      else {
        const pay = pays[pi].p;
        const dp = this.apply(this.scorePay(pay, this.P));
        this.pre.push(this.react(dp));
        if (pay.kind === 'pay' && this.broke && !this.usedEv.includes('card')) { this.usedEv.push('card'); yield* this.runEvent(D.EVENTS.find((e) => e.id === 'card')); }
      }
      // 첫 데이트가 끝날 때: "오늘 고백해 볼까" 같은 김칫국 보기
      if (n === 1) {
        const mv = this.moodNow();
        const r = yield* this.trapScene({ kind: 'parting', title: '첫 데이트가 끝나 간다', text: this.fm(`헤어질 시간이다. 분위기 ${mv.emo} ${mv.label}. 내 기준으로는 오늘 완벽했다. 어떻게 헤어질까?`) }, D.PARTING, '첫 데이트 끝');
        if (r.c.o.early && r.win) return 'early';
      }
    }
    scorePay(p, P) {
      const w = []; let d = p.base;
      if (p.kind === 'pay' && this.broke) d -= 1.2;
      if (p.kind === 'dutch') { const pv = P.val ? P.val.money : undefined; if (pv !== undefined) d += [1.2, 0.5, -0.2, -0.8][pv]; }
      d += this.toneS(p.tone, P, w) * 0.5;
      if (d <= -1) w.push({ d, key: 'pay', text: this.fm('계산 순간에 "' + p.t.slice(0, 18) + '…"를 택한 게 결정적이었다.') });
      return { d, w };
    }
    *topicBeat() {
      const ts = this.shuffle(D.TOPICS).slice(0, 5);
      const items = ts.map((tp) => ({ t: tp.t, sub: tp.s, tp, score: (P) => this.scoreTopic(tp, P) }));
      const left = D.TOPIC_TRAP.filter((c) => !this.usedTalk.includes(c.t));
      const trap = left.length ? this.trapItem(this.pickR(left)) : null;
      if (trap) items.splice(Math.floor(this.rnd() * (items.length + 1)), 0, trap);
      const ti = yield* this.ask({ kind: 'topic', title: '무슨 얘기를 할까?', text: this.fm('대화가 이어져야 한다. {n}의 관심사를 떠올려 보자.') }, items);
      if (items[ti].c) { this.usedTalk.push(items[ti].c.t); this.resolveTrap(items[ti].c, '대화'); }
      else { const d = this.apply(this.scoreTopic(items[ti].tp, this.P)); this.pre.push(this.react(d)); }
      this.pre.push(...this.reveal(1, this.fm('{n}:')));
    }
    *valueBeat(callback) {
      let topic;
      if (callback && this.t1 && this.claims[this.t1] !== undefined) topic = this.t1;
      else {
        const left = D.VAL_ORDER.filter((k) => this.claims[k] === undefined);
        topic = this.pickR(left);
      }
      const V = D.VAL[topic];
      const lead = topic === this.t1 && callback ? `{n은} 말했다. "아 맞다, 톡에서도 얘기했었죠. 다시 물어볼게요. ${V.q}"` : `{n은} 말했다. "${V.q}"`;
      const opts = V.opts.map((t, k) => ({ t, score: (P) => this.scoreVal(topic, k, P, callback) })).concat([{ t: '"그게… 음… 글쎄요 ㅎㅎ" 얼버무린다', score: (P) => this.scoreVal(topic, 4, P, callback) }]);
      const i = yield* this.ask({ kind: 'value', title: `${V.label} 이야기`, text: this.fm(lead), topicLabel: V.label }, opts);
      const r = this.scoreVal(topic, i, this.P, callback);
      if (i < 4 && this.claims[topic] === undefined) this.claims[topic] = i;
      if (callback && i < 4 && this.claims[topic] !== i) { this.flags.caught = true; this.flags.caughtNote = r.w.find((x) => x.key === 'caught'); }
      const d = this.apply(r);
      this.pre.push(this.react(d));
      if (!this.known.has('val:' + topic + ':' + this.P.val[topic])) { this.known.add('val:' + topic + ':' + this.P.val[topic]); this.pre.push({ who: 'clue', t: this.fm(`{n}: “저는요, ${D.CLUE['val:' + topic + ':' + this.P.val[topic]]}”`) }); }
    }

    /* 돌발상황 고르기: 단계(stage)·날씨·만날 길·장소·내 성격·상대·능력·망친 코디로 거른 뒤 무게(w)로 뽑는다. 한 판에 같은 사건은 한 번만. */
    evFits(e) {
      if (e.need && e.need !== this.weather.id) return false;
      if (e.route && !(this.route && e.route.includes(this.route.id))) return false;
      if (e.venue && !e.venue.includes(this.venue)) return false;
      if (e.pers && ![].concat(e.pers).includes(this.pers)) return false;
      if (e.who && !(this.person && e.who.includes(this.person.id))) return false;
      if (e.stat) { const v = this.stats[e.stat.st]; if (e.stat.min !== undefined && v < e.stat.min) return false; if (e.stat.max !== undefined && v > e.stat.max) return false; }
      return true;
    }
    pickW(a) { const tot = a.reduce((s, e) => s + (e.w || 1), 0); let x = this.rnd() * tot; for (const e of a) { x -= e.w || 1; if (x < 0) return e; } return a[a.length - 1]; }
    *eventBeat(stage) {
      const noPoop = this.poopCount() >= T.poopMax; // 급똥 계열은 한 판에 poopMax번까지
      const fresh = (st) => D.EVENTS.filter((e) => e.stage === st && !this.usedEv.includes(e.id) && this.evFits(e) && !(noPoop && e.fam === 'poop'));
      let pool = fresh(stage);
      const ocPool = pool.filter((e) => e.oc && e.oc === this.oc);
      pool = pool.filter((e) => !e.oc);
      if (stage === 'date' && this.oc && !this.ocDone && ocPool.length) { pool = ocPool; this.ocDone = true; }
      if (!pool.length && stage !== 'date') pool = fresh('date').filter((e) => !e.oc);
      let ev = pool.length ? this.pickW(pool) : null;
      if (this.forceEv) { const f = D.EVENTS.find((e) => e.id === this.forceEv); if (f && (f.stage === stage || !f.stage) && !(noPoop && f.fam === 'poop')) { ev = f; this.forceEv = null; } } // 시험용: ?force=사건id 는 그 사건의 단계가 올 때 한 번 터진다
      if (!ev) return;
      this.usedEv.push(ev.id);
      yield* this.runEvent(ev);
    }
    *runEvent(ev) {
      let step = 's1', n = 0;
      if (!this.rec.events[ev.id]) this.rec.events[ev.id] = 1;
      const rec = (stp, label, win, txt) => (this.rec.evLog[ev.id] = this.rec.evLog[ev.id] || []).push({ step: stp, label, win, text: txt });
      const hit = (d0, label) => { const d = d0 * T.evScale; this.sA += d; this.A += d; this.logPick(d, label); if (d <= -2) this.flags.red++; };
      while (step && n < 10) {
        const st = ev.steps[step];
        if (!st || !st.ch) break;
        n++;
        const sc = { kind: 'event', title: `돌발상황! ${ev.title}${n > 1 ? ` · ${n}단계` : ''}`, emo: ev.emo, text: this.fm(st.text), first: n === 1, evId: ev.id, evStage: ev.stage, fam: ev.fam, chain: n };
        const low = st.low;
        if (low && this.stats[low.st] <= low.max) {
          // 능력이 모자라 보기 없이 강제로 벌어지는 실패
          const nm = D.STATS[low.st][1], v = this.stats[low.st], ga = nm + (hasJong(nm) ? '이' : '가');
          yield* this.ask(sc, [{ t: '😵 어떻게든 해 보려 했지만…', tag: `${D.STATS[low.st][0]} ${nm} ${v}: 피할 수 없다`, tagc: 'lock', score: () => ({ d: low.la }) }]);
          const txt = this.fm(low.t);
          this.pre.push({ who: 'out', t: `${txt} (${ga} 모자랐다)`, win: false, ev: ev.title, k: 'bad' });
          hit(low.la, `${ev.title}: ${nm} 부족`);
          if (low.la < 0) this.note(low.la, 'event:' + ev.id, `「${ev.title}」에서 ${ga} 모자라 손쓸 틈도 없이 당한 게 결정타였다.`);
          rec(step, `${nm} 부족`, false, txt);
          step = low.n || null;
          continue;
        }
        const items = [];
        st.ch.forEach((c) => { const it = this.gateOpt({ t: this.fm(c.t), c, score: (P) => { const p = this.evP(c, P); return { d: p * c.wa + (1 - p) * c.la }; } }, c.o.req, c.o.pers); if (it) items.push(it); });
        const i = yield* this.ask(sc, items);
        const c = items[i].c;
        const win = this.rnd() < this.evP(c, this.P);
        const txt = this.fm(win ? c.w : c.l);
        this.pre.push({ who: 'out', t: txt, win, ev: ev.title, k: win ? 'good' : 'bad' });
        const d = win ? c.wa : c.la;
        const lab = this.fm(c.t).replace(/"/g, '');
        hit(d, `${ev.title}: ${lab}`);
        if (!win && c.la < 0) this.note(c.la, 'event:' + ev.id, `「${ev.title}」 사건에서 "${lab.slice(0, 24)}"를 고른 게 결정타였다. (${txt.slice(0, 40)}…)`);
        rec(step, c.t, win, txt);
        step = win ? c.wn : c.ln;
      }
    }
  }
  S.Engine = Engine;
  S.fmt = fmt;
  if (typeof module !== 'undefined') module.exports = S;
})();
