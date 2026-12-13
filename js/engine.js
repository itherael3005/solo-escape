/* 엔진: 화면 없이 도는 규칙. 장면(scene)을 내놓고 고른 번호를 받는다. node 봇과 브라우저가 같이 쓴다. */
(function () {
  const S = (globalThis.SOLO = globalThis.SOLO || {});
  const D = S.DATA;
  const T = D.TUNE;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const TN = D.TONE_NAME;

  function hasJong(s) { const c = s.charCodeAt(s.length - 1) - 0xac00; return c >= 0 && c % 28 !== 0; }
  function fmt(s, P) {
    if (!P || typeof s !== 'string') return s;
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
    snapshot() { return { gender: this.gender, pers: this.pers, chance: this.chance, stats: Object.assign({}, this.stats), used: this.used.slice(), bestStage: this.bestStage }; }
    takeRec() { const r = this.rec; this.rec = { fails: {}, events: {}, evLog: {}, endings: {}, presses: r.presses, newTips: [] }; return r; }
    start() { this.advance(undefined); return this.scene; }
    advance(i) { const r = this.gen.next(i); if (r.done) { this.done = true; this.scene = null; } else this.scene = r.value; }
    pick(i) { this.rec.presses++; this.advance(i); return this.scene; }
    get Pk() { return fromFacts([...(this.known || [])]); }
    fm(s) { return fmt(s, this.person); }
    age() { return 25 + Math.floor((this.chance - 1) / 2); }
    season() { return this.chance % 2 ? '봄' : '가을'; }
    headTitle() { return `${this.age()}살 ${this.season()} · 기회 ${this.chance}/${T.maxChances}`; }

    /* 장면 내놓기 */
    *ask(sc, items) {
      const choices = items.map((it) => ({ t: it.t, sub: it.sub || '', emo: it.emo || '', tag: it.tag || '' }));
      const full = items.map((it) => valOf(it.score(this.P || {})));
      const known = items.map((it) => valOf(it.score(this.Pk)));
      sc.choices = choices;
      sc.bot = { full, known };
      sc.pre = this.pre; this.pre = [];
      sc.head = sc.head || this.headTitle();
      sc.stats = Object.assign({}, this.stats);
      sc.partner = this.person ? { name: this.person.name, job: this.person.job, emo: this.person.emo[this.gender === 'm' ? 0 : 1] } : null;
      sc.thread = this.thread ? this.thread.slice() : null;
      sc.aff = Math.round(this.sA * 10) / 10;
      sc.mood = this.curGate ? this.moodNow() : null;
      const pick = yield sc;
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
    gateP(key) {
      const extra = { meet: 0.02 * (this.stats.style - 3), chat: 0.02 * (this.stats.talk - 3), confess: this.confessDelay ? -0.2 : 0 }[key] || 0;
      let p = T.gateBase[key] + T.gateK * this.sA + T.gateLuck + 0.012 * (this.stats.mind - 3) + extra - this.flags.red * T.redPenalty - (this.flags.caught ? 0.25 : 0);
      if (key === 'confess') p += T.confessTotalK * this.A + D.PERS[this.pers].conf;
      return clamp(p, 0.03, 0.95);
    }
    moodNow() {
      const p = this.gateP(this.curGate);
      const lv = p < 0.12 ? 0 : p < 0.3 ? 1 : p < 0.5 ? 2 : p < 0.75 ? 3 : 4;
      return { lv, label: ['싸늘', '쌀쌀', '미지근', '훈훈', '후끈'][lv], emo: ['🧊', '🌬️', '🙂', '☕', '🔥'][lv], stage: this.curGate };
    }
    apply(res, extraNoise) {
      const r = typeof res === 'number' ? { d: res, w: [] } : res;
      const d = r.d + (this.rnd() - 0.5) * 2 * T.noise * (extraNoise === undefined ? 1 : extraNoise);
      this.sA += d; this.A += d;
      this.logPick(d);
      (r.w || []).forEach((w) => this.note(w.d, w.key, w.text));
      return d;
    }
    react(d, type) {
      const k = d >= 1 ? 'good' : d >= -0.3 ? 'mid' : 'bad';
      if (type === 'chat') {
        let t = this.pickR(D.CHATREACT[k]);
        if (this.person.facts.includes('emoji:y')) t += ' ' + this.pickR(D.EMO_Y);
        return { who: 'them', t, k };
      }
      return { who: 'react', t: this.fm(this.pickR(D.REACT[k])), k };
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
    pmsg(extra) {
      const P = this.person;
      let t = extra;
      if (P.len === 'long') t += ' 이렇게 연락 주고받게 돼서 반갑고, 요즘은 퇴근 후에 동네 산책하는 게 낙이에요.';
      if (P.facts.includes('emoji:y')) t += ' ' + this.pickR(D.EMO_Y);
      return this.fm(t);
    }

    /* 관문 */
    *gate(key, passText) {
      const sA0 = this.sA, red0 = this.flags.red, log0 = this.stageLog, carry0 = this.sAStart || 0;
      const p = this.gateP(key);
      this.curGate = null;
      const stageIdx = { meet: 1, chat: 2, date1: 3, ask: 4, date2: 5, confess: 6 }[key];
      const ok = this.rnd() < p;
      this.gateLog.push({ key, p, ok });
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
      const rest = p - T.gateK * sA0;
      const unclamped = Math.abs(p - 0.03) > 1e-9 && Math.abs(p - 0.95) > 1e-9;
      const need = unclamped ? (0.7 - rest) / T.gateK : sA0 + 1;
      this.failInfo = { key, p, sA: sA0, need, carry: carry0, red: red0, log: log0 };
      this.failNotes = notes;
      this.failStage = key;
      return false;
    }
    reasonFrom() {
      let worst = null;
      (this.failNotes || []).forEach((n) => { if (!worst || n.d < worst.d) worst = n; });
      if (this.flags.caughtNote) worst = this.flags.caughtNote;
      if (worst && worst.d <= -0.3) return worst;
      const fi = this.failInfo;
      if (fi && fi.p < 0.7) {
        const gap = (fi.log || []).reduce((m, x) => (x.gap > (m ? m.gap : 0.4) ? x : m), null);
        const pc = Math.round(fi.p * 100);
        const more = gap ? ` 가장 아쉬운 선택은 「${gap.label.slice(0, 22)}」였다. 「${gap.best.slice(0, 22)}」 쪽이 더 잘 맞았다.` : '';
        return { key: 'short', text: `호감이 모자랐다. 이 관문을 넘을 확률은 ${pc}%뿐이었다.${more}` };
      }
      return { key: 'luck', text: `선택은 나쁘지 않았다. 통과 확률 ${fi ? Math.round(fi.p * 100) : '?'}%였는데 운이 따라주지 않았다.` };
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
      const sorted = fi.log.slice().sort((a, b) => a.d - b.d);
      const sh = (x) => `「${x.label.replace(/^[^가-힣A-Za-z0-9"']+/, '').slice(0, 20)}」`;
      sorted.filter((x) => x.d < 0.3).slice(0, 2).forEach((x) => lines.push(`▼ ${sh(x)} ${f1(x.d)}`));
      sorted.slice().reverse().filter((x) => x.d >= 0.8).slice(0, 2).forEach((x) => lines.push(`▲ ${sh(x)} +${f1(x.d)}`));
      if (fi.red > 0) lines.push('▼ 크게 망한 사건이 있어 이 관문 확률이 더 깎였다.');
      return lines;
    }
    *failScene(stageKey, reasonOverride) {
      const r = reasonOverride || this.reasonFrom();
      const F = r.key.startsWith('event:') ? this.eventFail(r.key) : D.FAIL[r.key];
      this.rec.fails[r.key] = (this.rec.fails[r.key] || 0) + 1;
      const tip = F.tip;
      if (!this.tips.has(r.key)) { this.tips.add(r.key); this.rec.newTips.push(r.key); }
      const closers = D.CLOSER[stageKey] || D.CLOSER.chat;
      const rej = D.REJ[this.person ? this.person.id : 'maru'];
      const lines = [];
      lines.push(this.fm(this.pickR(closers)));
      if (this.person && ['confess', 'date2', 'ask'].includes(stageKey) && this.rnd() < 0.6) lines.push(this.pickR(rej));
      const left = T.maxChances - this.chance;
      const detail = !reasonOverride && this.failInfo && this.failInfo.key === stageKey ? this.failDetail() : null;
      this.failInfo = null;
      yield* this.info({ kind: 'fail', title: '이번 기회는 여기까지', emo: F.emo, type: F.name, key: r.key, lines, reason: r.text, detail, tip, newTip: this.rec.newTips.includes(r.key), left }, left > 0 ? `다음 기회로 (남은 기회 ${left}번)` : '3년을 마무리한다');
    }
    eventFail(key) {
      const ev = D.EVENTS.find((e) => 'event:' + e.id === key);
      return { name: `${ev.title}형`, emo: ev.emo, tip: D.EV_TIP };
    }

    /* 큰 흐름 */
    *main() {
      while (this.chance <= T.maxChances) {
        if (this.chance > 1 && !this.skipCare) yield* this.selfCare();
        this.skipCare = false;
        const r = yield* this.chanceFlow();
        if (r.success) {
          this.result = { success: true, partner: this.person.id, chance: this.chance };
          this.rec.endings['win:' + this.person.id] = 1;
          const P = this.person;
          yield* this.info({ kind: 'end', win: true, title: '모솔 탈출!', emo: '🎉', lines: [this.fm(P.win), D.SUCCESS_EPI[this.pers], `${this.age()}살 ${this.season()}, ${this.chance}번째 기회에서 성공했다.`], partner: { name: P.name, emo: P.emo[this.gender === 'm' ? 0 : 1], job: P.job }, endKey: 'win:' + P.id }, '엔딩 도감 보기');
          return;
        }
        this.chance++;
      }
      const tier = this.bestStage >= 5 ? 2 : this.bestStage >= 3 ? 1 : 0;
      const line = this.pickR(D.FAILEND[tier].lines);
      const key = 'lose:' + D.FAILEND[tier].tier;
      this.result = { success: false, tier };
      this.rec.endings[key] = 1;
      yield* this.info({ kind: 'end', head: '28살 봄 · 3년이 지났다', win: false, title: '28살, 모솔 유지', emo: '🕯️', lines: [line], endKey: key }, '엔딩 도감 보기');
    }

    *selfCare() {
      const labels = { style: '옷가게와 미용실을 순례했다', talk: '거울 보고 말 연습, 유머 영상 공부', fit: '아침마다 달리기와 헬스', money: '부업과 저축에 매달렸다', mind: '명상과 산책으로 멘탈 관리' };
      for (let round = 0; round < 2; round++) {
        const keys = Object.keys(D.STATS);
        const items = keys.map((k) => ({ t: `${D.STATS[k][0]} ${D.STATS[k][1]} (현재 ${this.stats[k]}) — ${labels[k]}`, sub: D.STAT_DESC[k], score: () => ({ style: 1.0, talk: 1.0, mind: 0.7, money: 0.6, fit: 0.5 }[k] - 0.15 * this.stats[k]) }));
        this.person = null; this.thread = null;
        const i = yield* this.ask({ kind: 'care', title: round === 0 ? '다음 기회까지 6개월, 뭘 하며 보낼까?' : '남은 시간에 하나 더', text: '자기 관리는 짧게. 능력치 1이 오른다(최대 8).', head: `${this.age()}살 ${this.season()}로 가는 길` }, items);
        this.stats[keys[i]] = Math.min(8, this.stats[keys[i]] + 1);
      }
    }

    *chanceFlow() {
      this.failStage = null; this.A = 0; this.sA = 0; this.notes = []; this.stageLog = []; this.sAStart = 0; this.curGate = null; this.failInfo = null; this.flags = { red: 0, caught: false }; this.claims = {}; this.known = new Set(); this.thread = null; this.person = null; this.P = null; this.gateLog = [];
      this.weather = this.pickR(D.WEATHER);
      this.usedEv = [];
      // 1 만날 길
      const routeItems = D.ROUTES.map((r) => {
        const p = this.approachP(r);
        const mod = D.PERS[this.pers].route[r.id] || 0;
        const tag = mod >= 0.06 ? '잘 맞음' : mod <= -0.1 ? '어려움' : '';
        return { t: `${r.emo} ${r.t}`, sub: r.d, tag, r, score: () => p * 5 + (T[r.clues] / 4) * 0.8 };
      });
      const ri = yield* this.ask({ kind: 'route', title: '기회가 왔다. 어떻게 만날까?', text: `${this.weather.t}. 이번 기회에 쓸 방법을 고른다. 한 번 고르면 되돌릴 수 없다.` }, routeItems);
      this.route = D.ROUTES[ri];
      const pOK = this.approachP(this.route);
      this.bestStage = Math.max(this.bestStage, 0);
      if (this.rnd() >= pOK) {
        this.person = null;
        this.pre.push({ who: 'out', t: this.route.lose, win: false });
        yield* this.failScene('approach', { key: 'approach', text: `"${this.route.t}" 방법이 나한테 맞지 않았다. (${D.PERS[this.pers].name}에게는 어려운 길이었다)` });
        return { success: false };
      }
      // 상대 정함
      let pool = D.PEOPLE.filter((p) => p.routes.includes(this.route.id) && !this.used.includes(p.id));
      if (!pool.length) pool = D.PEOPLE.filter((p) => !this.used.includes(p.id));
      if (!pool.length) pool = D.PEOPLE;
      this.person = this.pickR(pool);
      this.used.push(this.person.id);
      this.P = fromFacts(this.person.facts);
      this.pre.push({ who: 'out', t: this.route.win, win: true });
      // 옷 취향 단서: 코디 관문 전에 상대별로 한두 개
      const th = D.TASTE_HINT[this.P.taste];
      if (th && th[this.route.id] && this.rnd() < (T.tasteHint[this.route.id] || 0)) {
        this.known.add('taste:' + this.P.taste);
        this.pre.push({ who: 'clue', t: th[this.route.id], hint: true });
      }
      const nClue = T[this.route.clues];
      this.reveal(nClue, '').forEach((c) => this.pre.push({ who: 'clue', t: `${this.route.pre} ${c.t.trim()}` }));
      // 2 코디
      const form = this.route.ctx.form;
      let outs = this.shuffle(D.OUTFITS).slice(0, 6);
      if (!outs.some((o) => Math.abs(o.form - form) < 1)) outs[0] = D.OUTFITS.find((o) => Math.abs(o.form - form) < 1);
      this.curGate = 'meet';
      const oi = yield* this.ask({ kind: 'outfit', title: `코디: ${this.route.ctx.name}`, text: `날씨는 ${this.weather.t}. 어떻게 입고 갈까? 장소와 날씨는 알 수 있다. 상대 단서가 보였다면 곱씹어 보자.` }, outs.map((o) => ({ t: o.t, o, score: (P) => this.scoreOutfit(o, P) })));
      const o = outs[oi];
      const d = this.apply(this.scoreOutfit(o, this.P));
      this.pre.push({ who: 'react', t: this.fm(d >= 1 ? o.good : d <= -0.3 ? o.bad : '{n은} 옷을 한 번 훑어보더니 "안녕하세요"라고 했다. 무난했다.'), k: d >= 1 ? 'good' : d <= -0.3 ? 'bad' : 'mid' });
      if (!(yield* this.gate('meet', `첫인상 통과. {n은} 웃으며 "자, 앉을까요?" 하고 말했다.`))) { yield* this.failScene('meet'); return { success: false }; }
      // 3 톡
      this.thread = [];
      this.curGate = 'chat';
      const greet = { friend: '안녕하세요, 소개받은 {n이에요}.', app: '안녕하세요! 앱에서 매칭된 {n이에요}.', hunt: '안녕하세요. 아까 번호 알려 드린 {n이에요}.', club: '안녕하세요, 모임에서 인사했던 {n이에요}.', wedding: '안녕하세요, 결혼식에서 뵌 {n이에요}.' }[this.route.id];
      this.person.facts.filter((f) => f.startsWith('len:') || f.startsWith('emoji:')).forEach((f) => this.known.add(f));
      this.thread.push({ who: 'them', t: this.pmsg(greet) });
      // X1
      const c1 = D.CHAT1;
      let i1 = yield* this.ask({ kind: 'chat', title: '첫 톡, 뭐라고 답할까?', text: '상대 톡 스타일과 내 답장의 박자가 맞아야 한다.' }, c1.map((o) => ({ t: o.t, sub: o.sub || '', o, score: (P) => this.scoreChat(o, P) })));
      let o1 = c1[i1];
      this.thread.push({ who: 'me', t: o1.t, sub: o1.sub });
      let d1 = this.apply(this.scoreChat(o1, this.P));
      this.known.add('speed:' + this.person.facts.find((f) => f.startsWith('speed:')).slice(6));
      this.thread.push({ who: 'sys', t: this.person.facts.includes('speed:fast') ? '— 상대는 1분 만에 답장했다 —' : '— 상대는 5시간 뒤에 답장했다 —' });
      this.thread.push(this.react(d1, 'chat'));
      const rv = this.reveal(1, '');
      // X2: 가치관 문답(톡)
      const t2 = this.pickR(['weekend', 'work', 'money', 'contact']);
      this.t1 = t2;
      const V2 = D.VAL[t2];
      this.thread.push({ who: 'them', t: this.fm('그런데요, ' + V2.q) });
      const i2 = yield* this.ask({ kind: 'chat', title: '가치관 질문이 날아왔다', text: '정답이 하나로 정해져 있지 않다. 한 번 한 말은 기억해야 한다.' },
        V2.opts.map((t, k) => ({ t, score: (P) => this.scoreVal(t2, k, P, false) })).concat([{ t: '"음… 글쎄요 ㅎㅎ" 얼버무린다', score: (P) => this.scoreVal(t2, 4, P, false) }]));
      this.thread.push({ who: 'me', t: i2 < 4 ? V2.opts[i2] : '음… 글쎄요 ㅎㅎ' });
      if (i2 < 4) this.claims[t2] = i2;
      const d2 = this.apply(this.scoreVal(t2, i2, this.P, false));
      this.thread.push(this.react(d2, 'chat'));
      if (rv.length) this.thread.push({ who: 'them', t: rv[0].raw });
      // 읽씹
      const pg = this.person.facts.includes('speed:slow') ? 0.55 : 0.35;
      if (this.rnd() < pg) {
        this.thread.push({ who: 'sys', t: '— 읽음 표시가 떴는데 답이 없다. 하루가 지났다 —' });
        const gi = yield* this.ask({ kind: 'chat', title: '읽씹이다', text: this.fm('{n의} 답이 오지 않는다. 어떻게 할까?') }, D.GHOST.map((g) => ({ t: g.t, g, score: (P) => this.scoreGhost(g, P) })));
        const g = D.GHOST[gi];
        if (g.kind === 'quit') { this.notes.push({ d: -3, key: 'quit', text: '답이 늦다고 일찍 포기한 게 결정적이었다.' }); this.flags.quitted = true; this.thread = null; yield* this.failScene('chat', { key: 'quit', text: '답이 늦다고 마음을 접었다. 상대는 그냥 느린 사람이었을지도 모른다.' }); return { success: false }; }
        const dg = this.apply(this.scoreGhost(g, this.P));
        this.thread.push({ who: 'me', t: g.t });
        if (dg < -1) this.flags.red++;
        this.thread.push(this.react(dg, 'chat'));
      }
      // X3
      const c3 = D.CHAT3;
      this.thread.push({ who: 'them', t: this.fm(this.person.facts.includes('emoji:y') ? '이번 주에 한번 볼까요? ' + this.pickR(D.EMO_Y) : '이번 주에 한번 볼까요?') });
      const i3 = yield* this.ask({ kind: 'chat', title: '약속을 잡자', text: '만날 날짜를 어떻게 잡을까?' }, c3.map((o) => ({ t: o.t, score: (P) => this.scoreAppt(o, P) })));
      this.thread.push({ who: 'me', t: c3[i3].t });
      const d3 = this.apply(this.scoreAppt(c3[i3], this.P));
      this.thread.push(this.react(d3, 'chat'));
      this.pre.push(...this.reveal(1, this.fm('{n}의 프로필/말투에서 읽은 것:')));
      const thr = this.thread; // 보존
      if (!(yield* this.gate('chat', '톡 통과. 약속이 잡혔다!'))) { this.thread = null; yield* this.failScene('chat'); return { success: false }; }
      this.thread = null;
      // 4 첫 데이트
      yield* this.dateFlow(1);
      if (this.failedAt) { const f = this.failedAt; this.failedAt = null; yield* this.failScene(f.stage, f.reason); return { success: false }; }
      if (!(yield* this.gate('date1', '첫 데이트 통과. 헤어질 때 {n은} 자꾸 뒤를 돌아봤다.'))) { yield* this.failScene('date1'); return { success: false }; }
      // 5 애프터 잡기
      this.curGate = 'ask';
      const ai = yield* this.ask({ kind: 'ask', title: '애프터를 잡자', text: this.fm('집에 왔다. {n에게} 어떻게 연락할까?') }, D.ASK.map((a) => ({ t: a.t, score: (P) => this.scoreAsk(a, P) })));
      const da = this.apply(this.scoreAsk(D.ASK[ai], this.P));
      this.pre.push({ who: 'react', t: this.fm(da >= 1 ? '{n}에게서 곧바로 답이 왔다. "좋아요!"' : da <= -0.3 ? '{n}의 답이 한참 뒤에 왔다. "네… 시간 봐서요."' : '{n}의 답이 왔다. "네 그래요~"') });
      if (!(yield* this.gate('ask', '애프터 약속이 잡혔다!'))) { yield* this.failScene('ask'); return { success: false }; }
      // 6 두 번째 만남
      yield* this.dateFlow(2);
      if (this.failedAt) { const f = this.failedAt; this.failedAt = null; yield* this.failScene(f.stage, f.reason); return { success: false }; }
      if (!(yield* this.gate('date2', '두 번째 만남 통과. 둘 사이의 거리가 한 뼘 가까워졌다.'))) { yield* this.failScene('date2'); return { success: false }; }
      // 7 고백
      this.curGate = 'confess';
      const cf = D.CONF.map((c) => Object.assign({}, c, { t: this.fm(c.t) }));
      const ci = yield* this.ask({ kind: 'confess', title: '고백의 순간', text: this.fm('분위기가 좋다. {n에게} 마음을 전하자. 어떻게 말할까?') }, cf.map((c) => ({ t: c.t, score: (P) => this.scoreConf(c, P) })));
      this.apply(this.scoreConf(cf[ci], this.P));
      this.confessDelay = !!cf[ci].delay;
      const ok = yield* this.gate('confess', '고백 성공! {n은} 얼굴이 붉어지며 고개를 끄덕였다.');
      if (ok) return { success: true };
      if (this.A >= 6 && this.rnd() < 0.45) {
        const P = this.person; this.rec.endings['friend:' + P.id] = 1;
        yield* this.info({ kind: 'fail', title: '친구로 남음', emo: '🤝', type: '친구로 남음형', key: 'friend', lines: [this.fm(P.friend)], reason: '고백은 거절당했지만 마음은 통했다. 서로 좋은 사람이라는 건 확인했다.', tip: '좋은 사람이어도 설렘이 같지 않을 수 있다. 괜찮다.', left: T.maxChances - this.chance, endKey: 'friend:' + P.id }, T.maxChances > this.chance ? `다음 기회로 (남은 기회 ${T.maxChances - this.chance}번)` : '3년을 마무리한다');
        return { success: false };
      }
      yield* this.failScene('confess');
      return { success: false };
    }
    scoreGhost(g, P) {
      const w = []; let d = 0;
      const slow = P.speed === 'slow', fast = P.speed === 'fast';
      const tbl = { spam: slow ? -2 : fast ? -1.2 : -1.5, wait: slow ? 1.6 : fast ? -0.8 : 0.3, light: slow ? 0.8 : fast ? 1.4 : 0.6, call: slow ? -2.5 : fast ? -0.3 : -1, quit: -3 };
      d = tbl[g.kind];
      if (d <= -1) w.push({ d, key: 'ghost', text: this.fm('{n}의 읽씹 앞에서 "' + (g.kind === 'spam' ? '연타 톡' : g.kind === 'call' ? '전화' : '기다리기') + '"를 택한 게 결정적이었다. 상대의 속도를 읽지 못했다.') });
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
      // 장소
      this.curGate = n === 1 ? 'date1' : 'date2';
      const vs = this.shuffle(D.VENUES).slice(0, 6);
      const vi = yield* this.ask({ kind: 'venue', title: `${dn}: 어디로 갈까?`, text: `날씨 ${this.weather.t}. 돈 능력치가 부족하면 계산할 때 곤란해질 수 있다. (내 돈 ${this.stats.money})` }, vs.map((v) => ({ t: `${v.emo} ${v.t}`, sub: `필요 돈 ${'💰'.repeat(Math.max(1, v.cost))}${v.cost === 0 ? '(무료)' : ''}`, v, score: (P) => { const r = this.scoreVenue(v, P); if (v.cost >= this.stats.money) r.d -= 0.6; return r; } })));
      const v = vs[vi];
      const dv = this.apply(this.scoreVenue(v, this.P));
      this.broke = v.cost >= this.stats.money && v.cost > 0;
      this.pre.push({ who: 'out', t: v.line });
      this.pre.push(this.react(dv));
      if (n === 1) {
        yield* this.topicBeat();
        yield* this.valueBeat(false);
        if (this.rnd() < 0.65) yield* this.eventBeat();
        yield* this.topicBeat();
      } else {
        yield* this.valueBeat(true);
        yield* this.topicBeat();
        yield* this.eventBeat();
      }
      // 계산
      const pi = yield* this.ask({ kind: 'pay', title: '계산의 순간', text: this.fm(`계산서가 도착했다. {n은} 지갑을 보는 듯 마는 듯하다.${this.broke ? ' (내 카드 사정이 불안하다…)' : ''}`) }, D.PAY.map((p) => ({ t: p.t, score: (P) => this.scorePay(p, P) })));
      const pay = D.PAY[pi];
      const dp = this.apply(this.scorePay(pay, this.P));
      this.pre.push(this.react(dp));
      if (pay.kind === 'pay' && this.broke) yield* this.runEvent(D.EVENTS.find((e) => e.id === 'card'));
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
      const ti = yield* this.ask({ kind: 'topic', title: '무슨 얘기를 할까?', text: this.fm('대화가 이어져야 한다. {n}의 관심사를 떠올려 보자.') }, ts.map((tp) => ({ t: tp.t, sub: tp.s, score: (P) => this.scoreTopic(tp, P) })));
      const d = this.apply(this.scoreTopic(ts[ti], this.P));
      this.pre.push(this.react(d));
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
    *eventBeat() {
      const pool = D.EVENTS.filter((e) => e.id !== 'card' && !this.usedEv.includes(e.id) && (!e.need || e.need === this.weather.id));
      let ev = this.pickR(pool);
      if (this.forceEv) { ev = D.EVENTS.find((e) => e.id === this.forceEv) || ev; this.forceEv = null; }
      this.usedEv.push(ev.id);
      yield* this.runEvent(ev);
    }
    *runEvent(ev) {
      let step = 's1';
      if (!this.rec.events[ev.id]) this.rec.events[ev.id] = 1;
      let first = true;
      while (step) {
        const st = ev.steps[step];
        const items = st.ch.map((c) => ({ t: c.t, tag: '', c, score: (P) => { const p = this.evP(c, P); return { d: p * c.wa + (1 - p) * c.la }; } }));
        const i = yield* this.ask({ kind: 'event', title: `돌발상황! ${ev.title}`, emo: ev.emo, text: this.fm(st.text), first }, items);
        first = false;
        const c = st.ch[i];
        const p = this.evP(c, this.P);
        const win = this.rnd() < p;
        const txt = this.fm(win ? c.w : c.l);
        this.pre.push({ who: 'out', t: txt, win, ev: ev.title, k: win ? 'good' : 'bad' });
        const d = win ? c.wa : c.la;
        this.sA += d; this.A += d;
        this.logPick(d, `${ev.title}: ${c.t.replace(/"/g, '')}`);
        if (d <= -2) this.flags.red++;
        if (!win && c.la < 0) this.note(c.la, 'event:' + ev.id, `「${ev.title}」 사건에서 "${c.t.replace(/"/g, '').slice(0, 24)}"를 고른 게 결정타였다. (${txt.slice(0, 40)}…)`);
        (this.rec.evLog[ev.id] = this.rec.evLog[ev.id] || []).push({ step, label: c.t, win, text: txt });
        step = win ? c.wn : c.ln;
      }
    }
  }
  S.Engine = Engine;
  S.fmt = fmt;
  if (typeof module !== 'undefined') module.exports = S;
})();
