// 새는 기하 · 텍스처 찾기: GPU 에 올라간 BufferGeometry / Texture 를 추적해서 (dispose 리스너가 붙는 순간 = 올라감),
// 층마다 새 판으로 여러 번 다시 지은 뒤 장면에 없는데 살아 있는 것들을 종류별로 센다. GC 를 돌린 뒤 힙도 적는다.
//   node tools/drive.mjs tools/sc-leak.mjs <outDir> 1280x720 [floors=office,lobby] [n=3]
export default async ({ ev, log, step, send }) => {
  const floors = ((await ev('new URLSearchParams(location.search).get("floors")')) || 'office,exec,hall,lobby,pub,parking,roof,street').split(',');
  const n = +((await ev('new URLSearchParams(location.search).get("n")')) || 3);
  await ev(`(() => {
    let p = Object.getPrototypeOf(__ppg.P.char.group.children.find((c) => c.isMesh || c.children.length) ? __ppg.scene : __ppg.scene);
    const mesh = []; __ppg.scene.traverse((o) => { if (o.isMesh && mesh.length < 1) mesh.push(o); });
    let GP = Object.getPrototypeOf(mesh[0].geometry); while (GP && GP.constructor.name !== 'BufferGeometry') GP = Object.getPrototypeOf(GP);
    const L = window.__live = { geo: new Map(), born: 0 };
    const add0 = GP.addEventListener;
    GP.addEventListener = function (t, f) { if (t === 'dispose' && !L.geo.has(this)) { L.geo.set(this, { born: L.born, stack: (new Error().stack || '').split('\\n').slice(3, 9).join(' | ') }); } return add0.call(this, t, f); };
    const dis0 = GP.dispose;
    GP.dispose = function () { L.geo.delete(this); return dis0.call(this); };
    return !!GP;
  })()`);
  const gc = async () => { try { await send('HeapProfiler.collectGarbage'); } catch (e) { /* 무시 */ } };
  const snap = async () => {
    await gc();
    return ev(`(() => { const r = __ppg.render();
      __ppg.scene.traverse((o) => { if (!o.geometry) return; const inf = __live.geo.get(o.geometry); if (!inf || inf.owner) return; const p = []; let q = o; while (q && p.length < 5) { p.push((q.name || q.type).slice(0, 24)); q = q.parent; } inf.owner = p.join('<'); }); return { geo: r.geometries, tex: r.textures, heap: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null, tracked: __live.geo.size }; })()`);
  };
  for (const f of floors) {
    const rows = [];
    for (let i = 0; i < n; i++) {
      await ev(`__live.born = ${i}; __ppg.start("free", { floor: "${f}" })`);
      await step(4);
      rows.push(await snap());
    }
    // 장면에 없는데 첫 판 이후에 올라가서 살아 있는 기하: 출처 스택으로 묶는다
    const orphans = await ev(`(() => {
      const inScene = new Set(); __ppg.scene.traverse((o) => { if (o.geometry) inScene.add(o.geometry); });
      const by = new Map();
      for (const [g, info] of __live.geo) { if (inScene.has(g) || info.born < 1) continue; const pa = g.attributes.position; const k = g.type + ' v' + (pa ? pa.count : 0) + ' ' + (g.parameters ? JSON.stringify(g.parameters).slice(0, 90) : '') + ' ' + (g.name || '') + ' attrs:' + Object.keys(g.attributes).join(',') + ' ud:' + Object.keys(g.userData).join(',') + ' owner:' + (info.owner || ''); by.set(k, (by.get(k) || 0) + 1); }
      return [...by.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
    })()`);
    log(f, JSON.stringify(rows), 'orphans', JSON.stringify(orphans));
  }
};
