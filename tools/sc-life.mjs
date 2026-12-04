// 오래 놀기 · 까만 화면 점검: (1) 층을 여러 바퀴 돌고 다시 시작해도 renderer.info.memory (geometries · textures) 가
// 계속 늘지 않는지, (2) 컨텍스트 잃기 → 되찾기 (WEBGL_lose_context), (3) 창 크기 · 휴대폰 돌리기, (4) 탭 숨기기 → 다시 보기
// 뒤에 화면이 까맣지 않은지 (캔버스 9점 밝기), (5) 층 들어가자마자 첫 그림.
//   node tools/drive.mjs tools/sc-life.mjs <outDir> 1280x720 [cycles=3]
export default async ({ ev, log, step, shot, sleep, send }) => {
  const cycles = +((await ev('new URLSearchParams(location.search).get("cycles")')) || 3);
  const bad = [];
  await sleep(1500);
  await ev(`window.__lum = () => {
    const gl = __ppg.gfx.renderer.getContext(); const px = new Uint8Array(4);
    if (gl.isContextLost()) return -1;
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight; let s = 0;
    for (let i = 1; i <= 3; i++) for (let j = 1; j <= 3; j++) { gl.readPixels(Math.floor(w * i / 4), Math.floor(h * j / 4), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); s += (0.2126 * px[0] + 0.7152 * px[1] + 0.0722 * px[2]) / 9; }
    return +s.toFixed(1);
  }; true`);
  const lum = async () => { await ev('__ppg.render()'); return ev('__lum()'); };
  const mem = async () => { try { await send('HeapProfiler.collectGarbage'); } catch (e) { /* 무시 */ } const r = await ev('__ppg.render()'); return { geo: r.geometries, tex: r.textures, prog: await ev('__ppg.gfx.renderer.info.programs.length'), heap: await ev('performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null'), objs: await ev('(() => { let n = 0; __ppg.scene.traverse(() => n++); return n; })()') }; };
  const title = await lum();
  log('title lum', title);
  if (title < 8) bad.push('title black ' + title);

  // ---- (1) 층 돌기 · 다시 시작 (매번 새 판: start)
  const floors = ['office', 'exec', 'hall', 'lobby', 'pub', 'parking', 'roof', 'street'];
  const seq = [];
  for (let c = 0; c < cycles; c++) {
    for (const f of floors) {
      await ev(`__ppg.start("free", { floor: "${f}" })`);
      await step(3);
      const L = await lum();
      if (L < 8) bad.push(`first frame black ${f} c${c} ${L}`);
    }
    // 같은 판에서 층 오가기 (지어 둔 층 다시 들어가기)
    for (const f of ['office', 'lobby', 'street', 'roof', 'office']) { await ev(`__ppg.enter("${f}")`); await step(2); }
    // 난동 한 판 (부수기 → 재시작에서 부서진 조각 · 던진 것들이 남는지)
    await ev('__ppg.start("rush")'); await step(20); await ev('__ppg.auto(true)'); await step(300, 30); await ev('__ppg.auto(false)');
    await ev('__ppg.quit()'); await step(5);
    const m = await mem();
    seq.push(m);
    log('cycle', c, JSON.stringify(m));
  }
  if (seq.length >= 3) {
    const dg = seq[seq.length - 1].geo - seq[1].geo, dt = seq[seq.length - 1].tex - seq[1].tex;
    log('growth after cycle 1 → last: geo', dg, 'tex', dt);
    if (dg > 40 || dt > 10) bad.push(`leak? geo +${dg} tex +${dt}`);
  }

  // ---- (2) 컨텍스트 잃기 → 되찾기
  await ev('__ppg.start("free", { floor: "lobby" })'); await step(10);
  const before = await lum();
  const lost = await ev(`(async () => {
    const ext = __ppg.gfx.renderer.getContext().getExtension('WEBGL_lose_context'); if (!ext) return 'noext';
    ext.loseContext(); await new Promise((r) => setTimeout(r, 300));
    __ppg.step(2);
    ext.restoreContext(); await new Promise((r) => setTimeout(r, 600));
    return 'ok';
  })()`);
  await step(5);
  const afterCL = await lum();
  log('context loss', lost, 'lum', before, '→', afterCL, 'lost count', await ev('__ppg.gfx.lost || 0'));
  await shot('life-ctx-restored');
  if (lost === 'ok' && afterCL < Math.max(8, before * 0.5)) bad.push(`black after context restore ${before} → ${afterCL}`);

  // ---- (3) 창 크기 · 돌리기
  const sizes = [[720, 1280], [390, 844], [844, 390], [1280, 720]];
  for (const [w, h] of sizes) {
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 600 });
    await sleep(300);
    await step(2);
    const L = await lum();
    const sz = await ev('(() => { const c = __ppg.gfx.renderer.domElement; return [c.width, c.height, +__ppg.camera.aspect.toFixed(3)]; })()');
    log('resize', w + 'x' + h, 'lum', L, 'canvas', JSON.stringify(sz));
    if (L < 8) bad.push(`black after resize ${w}x${h}`);
  }
  await step(2);

  // ---- (4) 탭 숨기기 → 다시 보기 (게임은 멈춤 창, 다시 이어 하기)
  await ev(`(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); return true; })()`);
  await sleep(400);
  await ev(`(() => { delete document.hidden; delete document.visibilityState; document.dispatchEvent(new Event('visibilitychange')); __ppg.G.paused && __ppg.pause(false); return true; })()`);
  await step(3);
  const Lv = await lum();
  log('visibility hide/show lum', Lv, 'paused', await ev('__ppg.G.paused'));
  if (Lv < 8) bad.push('black after visibility');

  log('RESULT', bad.length ? 'FAIL ' + JSON.stringify(bad) : 'PASS');
  if (bad.length) throw new Error(bad.join('; '));
};
