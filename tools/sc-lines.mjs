// 말풍선 대사 (js/lines.js): (a) 풀 크기 · 풀 안 중복 · 18자 넘는 줄 · 학교 풀의 회사 낱말,
// (b) 회사 7층 자유 난동에서 봇이 놀 때 실제로 뜬 말풍선 종류 수 · 한 사람의 연속 같은 말 · 연달아 같은 말,
// (c) 학교 · 체육관 내 맵(자동 채우기)에서 회사 전용 낱말이 안 나오는지 + 직업 연결, (d) __ppg.errors 비어 있음.
//   PPG_BASE=http://localhost:4262 timeout 240 node tools/drive.mjs tools/sc-lines.mjs <out> 1280x720
export default async ({ ev, shot, log, step, sleep }) => {
  const fails = [];
  const expect = (c, msg) => { if (!c) { fails.push(msg); log('FAIL', msg); } else log('ok', msg); };
  const OFFICE_ONLY = /부장님|인사팀|연봉|퇴근|회식|사장님|대리|야근|법인카드|사원증|승진/;
  const KIDS = /학생|얘들아|아이들|어린이/;

  // ---------------------------------------------------------------- (a) 풀
  const cat = await ev(`(() => { const c = __ppg.lines.catalog(); return JSON.parse(JSON.stringify(c)); })()`);
  const small = [], dups = [], long = [], bad = [], kids = [];
  for (const g of ['office', 'school']) {
    for (const [k, a] of Object.entries(cat[g])) {
      const d = a.filter((s, i) => a.indexOf(s) !== i);
      if (d.length) dups.push(`${g}.${k}: ${d.join('/')}`);
      if (a.length < 12 && !k.startsWith('custom:') && k !== 'fight:angry:snap') small.push(`${g}.${k}=${a.length}`);
      for (const s of a) {
        if ([...s.replace(/\{\w+\}/g, '○○○')].length > 18) long.push(s);
        if (g === 'school' && OFFICE_ONLY.test(s)) bad.push(`${k}: ${s}`);
        if (KIDS.test(s)) kids.push(s);
      }
    }
    log('pools', g, Object.entries(cat[g]).map(([k, a]) => k + '=' + a.length).join(' '));
  }
  for (const [w, o] of Object.entries(cat.who)) for (const [k, a] of Object.entries(o)) for (const s of a) {
    if ([...s].length > 18) long.push(s);
    if (KIDS.test(s)) kids.push(s);
    if (/선생님|주무관/.test(w) && OFFICE_ONLY.test(s)) bad.push(`${w}.${k}: ${s}`);
  }
  for (const [p, o] of Object.entries(cat.place)) for (const [k, a] of Object.entries(o)) for (const s of a) {
    if ([...s].length > 18) long.push(s);
    if ((p === 'school' || p === 'gym') && OFFICE_ONLY.test(s)) bad.push(`place ${p}: ${s}`);
  }
  log('18자 넘는 줄', long.length, JSON.stringify(long));
  expect(!small.length, '풀마다 12줄 이상 ' + small.join(', '));
  expect(!dups.length, '풀 안 중복 없음 ' + dups.join(' | '));
  expect(!bad.length, '학교 풀에 회사 낱말 없음 ' + bad.join(' | '));
  expect(!kids.length, '학생 · 어린이 낱말 없음 ' + kids.join(' | '));

  // 말풍선 받아 적기 (NPC.prototype.say 를 감싼다: 모든 대사가 이 길로 간다)
  const hook = `(() => { const n = __ppg.G.S && __ppg.G.S.npcs[0]; if (!n) return false; const P = Object.getPrototypeOf(n);
    if (!P.__lnWrap) { const o = P.say; P.say = function (t, s, w) { if (t) (window.__said || (window.__said = [])).push({ id: this.id, t, th: this._theme || '' }); return o.call(this, t, s, w); }; P.__lnWrap = true; }
    window.__said = []; return true; })()`;
  const said = () => ev('window.__said || []');
  const check = (L, tag) => {
    const kinds = new Set(L.map((x) => x.t));
    let selfRep = 0, adj = 0; const last = {};
    for (let i = 0; i < L.length; i++) {
      if (last[L[i].id] === L[i].t) selfRep++;
      last[L[i].id] = L[i].t;
      if (i && L[i - 1].t === L[i].t) adj++;
    }
    log(tag, '말풍선', L.length, '종류', kinds.size, '한 사람 연속 같은 말', selfRep, '연달아 같은 말', adj);
    log(tag, '보기', JSON.stringify([...kinds].slice(0, 40)));
    return { n: L.length, kinds: kinds.size, selfRep, adj, list: [...kinds] };
  };

  // ---------------------------------------------------------------- (b) 회사 7층 자유 난동
  await ev('__ppg.start("free", { floor: "office" })');
  await step(60);
  expect(await ev(hook), '말풍선 받아 적기 설치');
  await ev('__ppg.auto(true)');
  for (let i = 0; i < 40; i++) await step(30);
  await ev('__ppg.auto(false)');
  // 사람마다 몇 대씩 (맞음 → 기절 단계 대사 · 옆 사람 반응), 사이사이 시간을 둔다
  const nN = await ev('__ppg.G.S.npcs.length');
  for (let r = 0; r < 3; r++) for (let i = 0; i < nN; i++) { await ev(`(() => { const n = __ppg.G.S.npcs[${i}]; if (!n.gone && !n.isKo && n.state !== 'air') __ppg.hitNpc(${i}); return true; })()`); await step(25); }
  // 가만히 있기 (수군거림)
  for (let i = 0; i < 14; i++) await step(30);
  await shot('ln-office');
  const A = check(await said(), 'office');
  expect(A.kinds >= 15, '회사: 서로 다른 대사 15종 이상 (' + A.kinds + ')');
  expect(A.selfRep === 0, '회사: 한 사람이 같은 말을 연달아 안 함 (' + A.selfRep + ')');
  expect(A.adj === 0, '회사: 연달아 같은 말 없음 (' + A.adj + ')');
  log('counts', JSON.stringify(await ev('Object.assign({}, __ppg.lines.counts)')));
  expect((await ev('__ppg.errors')).length === 0, '회사: 오류 없음 ' + JSON.stringify(await ev('__ppg.errors')));
  await ev('__ppg.quit()'); await sleep(300); await step(5);

  // ---------------------------------------------------------------- (c) 학교 · 체육관 내 맵
  await ev('(async () => { await __ppg.custom.cm.loadCatalog(); return true; })()');
  for (const th of ['school', 'gym']) {
    await ev(`(async () => {
      const CM = __ppg.custom.cm;
      let m = CM.blankMap(${JSON.stringify(th)}, 'l', '우리 학교');
      for (let i = 0; i < 6; i++) { const r = CM.autoFill(m); if (r && r.items) m = r; }
      m = CM.validate(m);
      await __ppg.start('free', { map: m });
      return true;
    })()`);
    await step(60);
    const who = await ev('__ppg.G.S.npcs.map((n) => [n.spec.preset, n.spec.job || null, n.spec.label || null, n._theme, __ppg.lines.whoOf(n)])');
    log(th, '사람', JSON.stringify(who));
    expect(who.length > 0 && who.every((w) => w[3] === th), th + ': 사람마다 테마가 붙음');
    expect(who.every((w) => !w[4] || /선생님|주무관|이모님|코치/.test(w[4])), th + ': 직업이 학교 직업으로 연결');
    // 잡담 풀 (난동 전 말): 사람마다 몇 줄 뽑아 보기
    const idle = await ev('(() => { const o = []; for (const n of __ppg.G.S.npcs) for (let i = 0; i < 6; i++) o.push(__ppg.lines.idleLine(n)); return o; })()');
    await ev(hook);
    await ev('__ppg.auto(true)');
    for (let i = 0; i < 30; i++) await step(30);
    await ev('__ppg.auto(false)');
    const nS = await ev('__ppg.G.S.npcs.length');
    for (let r = 0; r < 3; r++) for (let i = 0; i < nS; i++) { await ev(`(() => { const n = __ppg.G.S.npcs[${i}]; if (!n.gone && !n.isKo && n.state !== 'air') __ppg.hitNpc(${i}); return true; })()`); await step(20); }
    for (let i = 0; i < 8; i++) await step(30);
    await shot('ln-' + th);
    const B = check(await said(), th);
    const all = B.list.concat(idle.filter(Boolean));
    const office = all.filter((s) => OFFICE_ONLY.test(s.replace(/학년 부장/g, '')));
    log(th, '잡담 보기', JSON.stringify([...new Set(idle)].slice(0, 20)));
    expect(!office.length, th + ': 회사 전용 낱말 없음 ' + JSON.stringify(office));
    expect(!all.some((s) => KIDS.test(s)), th + ': 학생 · 어린이 낱말 없음');
    expect(B.selfRep === 0, th + ': 한 사람 연속 같은 말 없음 (' + B.selfRep + ')');
    expect((await ev('__ppg.errors')).length === 0, th + ': 오류 없음 ' + JSON.stringify(await ev('__ppg.errors')));
    await ev('__ppg.quit()'); await sleep(300); await step(5);
  }
  log('counts', JSON.stringify(await ev('Object.assign({}, __ppg.lines.counts)')));
  expect((await ev('__ppg.errors')).length === 0, '(d) __ppg.errors 비어 있음');
  if (fails.length) throw new Error(fails.length + ' checks failed: ' + fails.join(' | '));
  log('ALL OK');
};
