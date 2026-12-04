// 구조물을 부술 때 새 셰이더가 만들어지는지 (= 그 순간 멈칫): 층마다 지은 직후 프로그램 목록을 적어 두고,
// 단계별 구조물 · 광고판을 전부 부순 뒤 새로 생긴 프로그램과 그걸 쓰는 물건을 적는다.
//   node tools/drive.mjs tools/sc-brk-compiles.mjs <outDir> 1280x720 [floors=office]
export default async ({ ev, log, step }) => {
  const floors = ((await ev('new URLSearchParams(location.search).get("floors")')) || 'roof,exec,office,hall,lobby,pub,parking,street').split(',');
  let total = 0;
  for (const f of floors) {
    await ev(`__ppg.start("free", { floor: "${f}" })`);
    await step(10);
    await ev(`window.__seen = new Set(__ppg.gfx.renderer.info.programs.map((p) => p.id)); true`);
    const ids = await ev(`__ppg.G.S.phys.records.filter((r) => (r.prop.brk || r.type === 'adBoard') && !r.removed).map((r) => r.id)`);
    for (const id of ids) {
      await ev(`__ppg.near(${id}, 2.2); __ppg.look(__ppg.P.yaw, 0.2); true`);
      for (let i = 0; i < 25; i++) { const r = await ev(`__ppg.hit(${id}, 1)`); await step(2); if (r.destroyed) break; }
      await step(30);
    }
    const fresh = await ev(`(() => {
      const r = __ppg.gfx.renderer, fresh = r.info.programs.filter((p) => !__seen.has(p.id));
      const who = new Set();
      __ppg.scene.traverse((o) => { const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : []; for (const m of ms) { const cp = r.properties.get(m).currentProgram; if (cp && fresh.includes(cp)) { let p = [], q = o; while (q && p.length < 4) { p.push(q.name || q.type); q = q.parent; } who.add(m.type + (m.transparent ? ' T' : '') + (o.isInstancedMesh ? ' inst' : '') + ' ' + p.join('<')); } } });
      return { n: fresh.length, names: fresh.map((p) => p.name), who: [...who].slice(0, 6) };
    })()`);
    total += fresh.n;
    log(f, JSON.stringify(fresh));
  }
  log('TOTAL new programs while smashing', total);
};
