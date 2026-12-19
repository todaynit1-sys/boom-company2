// 내 맵 만들기: 테마마다 자동으로 꽉 채운 맵을 3D로 열어 본다 (오류 · 그리기 호출 · 스크린샷 · 사람을 창 쪽으로 던지기)
//   PPG_BASE=http://localhost:4262 timeout 240 node tools/drive.mjs tools/sc-custom-themes.mjs <out> 1280x720
export default async ({ ev, shot, log, sleep, step }) => {
  const fails = [];
  const expect = (c, msg) => { if (!c) { fails.push(msg); log('FAIL', msg); } else log('ok', msg); };
  await ev('(async () => { await __ppg.custom.cm.loadCatalog(); return true; })()');
  const themes = await ev('__ppg.custom.cm.catalog().THEMES.map((t) => t.id)');
  log('themes', JSON.stringify(themes));
  for (const id of themes) {
    const info = await ev(`(async () => {
      const CM = __ppg.custom.cm;
      let m = CM.blankMap(${JSON.stringify(id)}, 'l', '시험 ' + ${JSON.stringify(id)});
      // 자동 채우기를 예산이 찰 때까지 되풀이
      for (let i = 0; i < 6; i++) { const r = CM.autoFill(m); if (r && r.items) m = r; }
      m = CM.validate(m);
      window.__m = m;
      await __ppg.start('free', { map: m });
      return { items: m.items.length, people: m.people.length, weight: CM.weight(m), budget: CM.budget(), w: m.w, d: m.d };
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
