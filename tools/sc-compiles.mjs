// (시작 직후 2~3초 = 실제 게임의 페이드 카드 밑은 빼고 잰다)
// 놀고 있는 동안 새로 만들어지는 셰이더(= 그 프레임 멈춤)를 찾아 어느 물건 · 재질인지 적는다.
//   PPG_BASE=http://localhost:4262 node tools/drive.mjs tools/sc-compiles.mjs <out> 1280x720
export default async ({ ev, log, sleep }) => {
  await sleep(1200);
  await ev(`(() => {
    const g = __ppg.gfx, r = g.renderer;
    const R = window.__cp = { seen: new Set(r.info.programs.map(p => p.id)), out: [], tag: 'boot', arm() { for (const p of r.info.programs) R.seen.add(p.id); R.out.length = 0; } };
    const raf0 = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (cb) => cb.name !== 'frame' ? raf0(cb) : raf0((t) => {
      cb(t);
      const fresh = r.info.programs.filter(p => !R.seen.has(p.id));
      if (!fresh.length) return;
      for (const p of fresh) R.seen.add(p.id);
      
      const who = [];
      __ppg.scene.traverse((o) => { const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : []; for (const m of ms) { const cp = r.properties.get(m).currentProgram; if (cp && fresh.includes(cp)) { let path = [], q = o; while (q && path.length < 4) { path.push(q.name || q.type); q = q.parent; } who.push(m.type + (m.name ? '(' + m.name + ')' : '') + ' ' + (m.transparent ? 'T ' : '') + (o.isInstancedMesh ? 'inst ' : '') + (o.isSprite ? 'sprite ' : '') + path.join('<')); } } });
      let diff = null; __ppg.scene.traverse((o) => { if (diff || !o.material || Array.isArray(o.material)) return; const pr = r.properties.get(o.material); if (!pr.programs || pr.programs.size < 2 || !fresh.includes(pr.currentProgram)) return; const ks = [...pr.programs.keys()].map(k => k.split(',')); const x = ks[ks.length - 2], y = ks[ks.length - 1]; diff = []; for (let i = 0; i < y.length; i++) if (x[i] !== y[i]) diff.push(i + ':' + x[i] + '>' + y[i]); });
      let pl = 0; __ppg.scene.traverseVisible(o => { if (o.isPointLight) pl++; }); R.out.push({ pl, diff, busy: __ppg.G.busy, tag: R.tag, rt: +__ppg.G.rtime.toFixed(1), n: fresh.length, names: fresh.map(p => p.name), who: [...new Set(who)].slice(0, 8) });
    });
  })()`);
  const dump = async (t) => { const o = await ev('JSON.stringify(__cp.out.splice(0))'); log(t, o); };
  await ev('__cp.tag = "rush"; __ppg.start("rush"); __ppg.realtime(); __ppg.auto(true)');
  await sleep(2500); await ev('__cp.arm()');
  await sleep(25000); await dump('rush');
  await ev('__cp.tag = "exec"; __ppg.start("free", { floor: "exec" }); __ppg.realtime()');
  await sleep(3000); await ev('__cp.arm()');
  await ev(`(async () => { const b = __ppg.G.S.phys.records.find(r => r.type === 'adBoard' && !r.removed); __ppg.near(b.id, 1.0);
    for (let i = 0; i < 30 && !b.destroyed; i++) { __ppg.hit(b.id, 1, 0.4); await new Promise(r => setTimeout(r, 150)); } return b.destroyed; })()`);
  await sleep(3000); await dump('adboard');
  await ev('__cp.tag = "lv3"; __ppg.level(3); __ppg.realtime(); __ppg.auto(true)');
  await sleep(2500); await ev('__cp.arm()');
  await sleep(25000); await dump('level3');
};
