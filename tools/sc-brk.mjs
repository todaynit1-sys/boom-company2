// 단계별로 부서지는 구조물 (art/props3.js) 시험: 층마다 brk 구조물을 찾아 한 대씩 때려 단계 → 붕괴를 확인하고,
// 던진 물건이 부딪혀도 체력이 깎이는지, 청구서에 이름이 올라가는지, 오류가 없는지 본다. 단계 중간 · 무너진 뒤 스크린샷.
//   node tools/drive.mjs tools/sc-brk.mjs <outDir> 1280x720 [floors=office,lobby]
export default async ({ ev, shot, log, step }) => {
  const q = (await ev('new URLSearchParams(location.search).get("floors")')) || 'roof,exec,office,hall,lobby,pub,parking,street';
  const bad = [];
  for (const floor of q.split(',')) {
    await ev(`__ppg.start("free", { floor: ${JSON.stringify(floor)} })`);
    await step(20);
    const list = await ev(`__ppg.G.S.phys.records.filter((r) => r.prop.brk && !r.removed).map((r) => ({ id: r.id, type: r.type, name: r.name, hp: r.hp, price: r.price, fixed: r.fixed }))`);
    log(floor, 'brk', JSON.stringify(list));
    if (!list.length) bad.push(floor + ': no breakables');
    const seen = new Set();
    for (const it of list) {
      const first = !seen.has(it.type); seen.add(it.type);
      await ev(`__ppg.near(${it.id}, 2.3)`);
      await ev(`__ppg.look(__ppg.P.yaw, 0.22)`);
      const stages = [];
      let hits = 0;
      while (hits < 30) {
        const r = await ev(`__ppg.hit(${it.id}, 1)`);
        hits++;
        await step(4);
        const st = await ev(`__ppg.G.S.phys.records[${it.id}].stage`);
        if (!stages.length || stages[stages.length - 1] !== st) stages.push(st);
        if (first && st === 2 && !stages.shot) { stages.shot = 1; await shot(`brk-${floor}-${it.type}-2`); }
        if (r.destroyed) break;
      }
      await step(40); // 무너지는 움직임 · 연기 · 물줄기
      if (first) await shot(`brk-${floor}-${it.type}-broken`);
      const ok = stages.join(',') === '1,2,3,4' || stages.join(',') === '0,1,2,3,4';
      log(' ', it.type, 'hits', hits, 'stages', stages.join(','), ok ? 'ok' : 'BAD');
      if (!ok) bad.push(`${floor}/${it.type} stages ${stages.join(',')}`);
    }
    // 던진 물건: 첫 구조물 앞에서 상자를 세게 던져 맞힌다 (부서진 뒤라 새 판으로 다시)
    const s = await step(1);
    const items = s.bill ? null : await ev('[...__ppg.G.items.keys()]');
    const names = new Set(list.map((x) => x.name));
    for (const n of names) if (!(items || []).some((k) => k.includes(n))) bad.push(`${floor}: bill missing ${n}`);
    if (s.errors) bad.push(floor + ' errors ' + JSON.stringify(await ev('__ppg.errors')));
    log(floor, 'render', JSON.stringify(s.render), 'fx', JSON.stringify(await ev('__ppg.fxStats()')));
  }
  // 던진 물건이 구조물을 깎는지 (7층 유리벽): 새 판에서
  await ev('__ppg.start("free", { floor: "office" })');
  await step(10);
  const pane = await ev(`__ppg.G.S.phys.records.find((r) => r.type === 'glassPane').id`);
  const before = await ev(`__ppg.G.S.phys.records[${pane}].hp`);
  const hpAfter = await ev(`(async () => {
    const S = __ppg.G.S, r = S.phys.records[${pane}], p = r.body.position;
    const id = __ppg.spawn('box', p.x + 1.6, p.z, 0); const b = S.phys.records[id];
    b.body.position.set(p.x + 1.4, 1.3, p.z); b.body.wakeUp(); b.body.velocity.set(-11, 0.5, 0); b.energized = S.phys.time + 3;
    __ppg.G.rampage = true;
    return id;
  })()`);
  await step(30);
  const after = await ev(`__ppg.G.S.phys.records[${pane}].hp`);
  log('thrown box → pane hp', before, '→', after, '(box', hpAfter, ')');
  if (!(after < before)) bad.push('thrown box did not damage the pane');
  log('RESULT', bad.length ? 'FAIL ' + JSON.stringify(bad) : 'PASS');
  if (bad.length) throw new Error(bad.join('; '));
};
