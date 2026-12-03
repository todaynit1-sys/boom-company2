// 부서지는 구조물 보도용 스크린샷: 대강당 스피커 타워가 쓰러지는 중 · 서버 랙 2단계 (연기) · 수조 깨진 뒤.
//   node tools/drive.mjs tools/sc-brk-shot.mjs <outDir> 1280x720
export default async ({ ev, shot, log, step }) => {
  const one = async (floor, type, side, until, stepsAfter, name, pitch = 0.2, dist = 3.4) => {
    await ev(`__ppg.start("free", { floor: "${floor}" })`);
    await step(20);
    const id = await ev(`__ppg.G.S.phys.records.find((r) => r.type === '${type}').id`);
    await ev(`__ppg.near(${id}, ${dist}, ${JSON.stringify(side)})`);
    await ev(`__ppg.look(__ppg.P.yaw, ${pitch})`);
    for (let i = 0; i < 30; i++) {
      const r = await ev(`__ppg.hit(${id}, 1)`); await step(3);
      const st = await ev(`__ppg.G.S.phys.records[${id}].stage`);
      if (st >= until || r.destroyed) break;
    }
    await step(stepsAfter);
    await ev(`__ppg.look(__ppg.P.yaw, ${pitch})`);
    await shot(name);
    log(name, JSON.stringify(await ev(`__ppg.rec ? (() => { const r = __ppg.G.S.phys.records[${id}]; return { stage: r.stage, hp: r.hp, destroyed: r.destroyed }; })() : null`)));
  };
  await one('hall', 'speakerTower', [0.55, 0.85], 4, 7, 'shot-hall-tower-falling', 0.12, 4.2);
  await one('office', 'serverRack', [0.6, -0.8], 2, 25, 'shot-office-rack-smoke', 0.15, 2.8);
  await one('pub', 'liveTank', [0.35, -0.95], 4, 30, 'shot-pub-tank-broken', 0.3, 2.8);
  await one('lobby', 'cladPillar', [0.2, 1], 3, 10, 'shot-lobby-pillar-3', 0.15, 2.6);
  await one('street', 'phoneBooth', [0.5, -0.9], 4, 20, 'shot-street-booth-broken', 0.2, 3.0);
  await one('roof', 'satDish', [0.3, 1], 3, 10, 'shot-roof-dish-3', 0.15, 3.0);
  await one('parking', 'payStation', [0.9, -0.3], 4, 20, 'shot-parking-pay-broken', 0.2, 2.6);
};
