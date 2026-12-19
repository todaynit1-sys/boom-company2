// 내 맵 만들기: 테마마다 자동으로 꽉 채운 맵을 3D로 열어 본다 (오류 · 그리기 호출 · 스크린샷 · 사람을 창 쪽으로 던지기)
//   PPG_BASE=http://localhost:4262 timeout 240 node tools/drive.mjs tools/sc-custom-themes.mjs <out> 1280x720 [themes=school&bot=0]
//   학교는 방 종류 셋(교실 class · 급식실 lunch · 과학실 lab)을 따로 연다 → th-school-class-a.png …
export default async ({ ev, shot, log, sleep, step }) => {
  const fails = [];
  const expect = (c, msg) => { if (!c) { fails.push(msg); log('FAIL', msg); } else log('ok', msg); };
  await ev('(async () => { await __ppg.custom.cm.loadCatalog(); return true; })()');
  const qs = async (k) => ev(`new URLSearchParams(location.search).get(${JSON.stringify(k)})`);
  const only = await qs('themes'), bot = (await qs('bot')) !== '0';
  let themes = await ev('__ppg.custom.cm.catalog().THEMES.map((t) => t.id)');
  if (only) themes = themes.filter((t) => only.split(',').includes(t));
  const runs = [];
  for (const t of themes) if (t === 'school') for (const k of ['class', 'lunch', 'lab']) runs.push([t, k]); else runs.push([t, '']);
  log('themes', JSON.stringify(themes));
  for (const [th, kind] of runs) {
    const id = th + (kind ? '-' + kind : '');
    const info = await ev(`(async () => {
      const CM = __ppg.custom.cm;
      let m = CM.blankMap(${JSON.stringify(th)}, 'l', '시험 ' + ${JSON.stringify(id)});
      // 자동 채우기를 예산이 찰 때까지 되풀이
      for (let i = 0; i < 6; i++) { const r = CM.autoFill(m, Math.random, { kind: ${JSON.stringify(kind)} }); if (r && r.items) m = r; }
      m = CM.validate(m);
      window.__m = m;
      await __ppg.start('free', { map: m });
      const by = {}; for (const q of m.items) by[q.t] = (by[q.t] || 0) + 1;
      return { by, items: m.items.length, people: m.people.length, weight: CM.weight(m), budget: CM.budget(), w: m.w, d: m.d };
    })()`);
    await step(30);
    const calls = [];
    for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) { await ev(`__ppg.look(${yaw}, 0.32)`); await step(1); calls.push((await ev('__ppg.render()')).calls); }
    const s = await ev('__ppg.state()');
    log(id, JSON.stringify({ ...info, calls, max: Math.max(...calls), floor: s.floor, npcs: s.npcs && s.npcs.total, records: s.bodies && s.bodies.records }));
    expect(s.floor === 'custom', id + ': 내 맵으로 들어감');
    expect(info.items >= 20, id + ': 자동 채우기 물건 ' + info.items);
    await ev('__ppg.look(Math.PI, 0.3)'); await step(2);
    await shot('th-' + id + '-a');
    await ev('__ppg.look(0, 0.3)'); await step(2);
    await shot('th-' + id + '-b');
    await ev('__ppg.look(Math.PI, 0.1)'); await step(2);
    await shot('th-' + id + '-o');
    if (!bot) { await ev('__ppg.quit()'); await sleep(300); await step(5); continue; }
    // 봇이 5초쯤 난동
    await ev('__ppg.auto(true)');
    const m0 = (await ev('__ppg.state()')).money;
    for (let i = 0; i < 10; i++) await step(30);
    await ev('__ppg.auto(false)');
    const s2 = await ev('__ppg.state()');
    log(id, 'money', m0, '→', s2.money, 'errors', JSON.stringify(await ev('__ppg.errors')));
    expect(s2.money > m0, id + ': 봇이 부수고 돈이 오름');
    expect((await ev('__ppg.errors')).length === 0, id + ': 오류 없음');
    await shot('th-' + id + '-c');
    await ev('__ppg.quit()'); await sleep(300); await step(5);
  }
  if (fails.length) throw new Error(fails.length + ' checks failed: ' + fails.join(' | '));
  log('ALL OK');
};
