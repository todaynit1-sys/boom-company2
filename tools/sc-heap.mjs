// JS 힙이 새는지: 새 판(층 짓기)을 여러 번 하고 GC 뒤 살아 있는 물리 세계 · 층 그룹 · 사람 수를 센다 (Runtime.queryObjects).
// 하나만 있어야 할 것(지금 판의 층들)이 판 수만큼 늘면 어딘가가 옛 층을 붙잡고 있다.
//   node tools/drive.mjs tools/sc-heap.mjs <outDir> 1280x720 [n=4]
export default async ({ ev, log, step, send }) => {
  const n = +((await ev('new URLSearchParams(location.search).get("n")')) || 4);
  const count = async (expr) => {
    const p = await send('Runtime.evaluate', { expression: expr, returnByValue: false });
    const q = await send('Runtime.queryObjects', { prototypeObjectId: p.result.result.objectId });
    const arr = q.result.objects.objectId;
    const c = await send('Runtime.callFunctionOn', { objectId: arr, functionDeclaration: 'function () { return this.length; }', returnByValue: true });
    return c.result.result.value;
  };
  const snap = async (tag) => {
    await send('HeapProfiler.collectGarbage');
    const worlds = await count('Object.getPrototypeOf(__ppg.G.S.phys.world)');
    const bodies = await count('Object.getPrototypeOf(__ppg.G.S.phys.playerBody)');
    const groups = await count('Object.getPrototypeOf(__ppg.G.S.F.group)');
    const meshes = await count('(() => { let m; __ppg.scene.traverse((o) => { if (!m && o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh) m = o; }); return Object.getPrototypeOf(m); })()');
    const heap = await ev('Math.round(performance.memory.usedJSHeapSize / 1048576)');
    log(tag, JSON.stringify({ worlds, bodies, groups, meshes, heap }));
  };
  await ev('__ppg.start("free", { floor: "office" })'); await step(3);
  await snap('start');
  for (let i = 0; i < n; i++) {
    for (const f of ['lobby', 'office']) { await ev(`__ppg.start("free", { floor: "${f}" })`); await step(3); }
    await snap('after ' + (i + 1) * 2 + ' restarts');
  }
};
