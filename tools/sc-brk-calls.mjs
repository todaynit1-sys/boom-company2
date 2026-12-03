// 층마다 손대지 않은 첫 화면의 그리기 호출 수 (renderer.info) — 구조물 추가 전후 비교용.
//   node tools/drive.mjs tools/sc-brk-calls.mjs <outDir> 1280x720 [floors=roof,office]
export default async ({ ev, log, step, shot }) => {
  const q = (await ev('new URLSearchParams(location.search).get("floors")')) || 'roof,exec,office,hall,lobby,pub,parking,street';
  const out = {};
  for (const floor of q.split(',')) {
    await ev(`__ppg.start("free", { floor: ${JSON.stringify(floor)} })`);
    const s = await step(20);
    const views = [];
    for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) { await ev(`__ppg.look(${yaw}, 0.32)`); await step(1); views.push((await ev('__ppg.render()')).calls); }
    const r = await ev('__ppg.render()');
    out[floor] = { calls: views, max: Math.max(...views), tri: r.triangles, geo: r.geometries, tex: r.textures, q: s.quality, recs: s.bodies && s.bodies.records, err: s.errors };
    log(floor, JSON.stringify(out[floor]));
    if (/shots=1/.test(await ev('location.search'))) await shot('calls-' + floor);
  }
  log('ALL', JSON.stringify(out));
};
