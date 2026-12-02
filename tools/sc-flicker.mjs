// 깜박임 · 끊김 재기: 매 rAF 프레임 뒤 캔버스 9점 readPixels (= 이번에 화면에 나갈 그림) 로 "검은 프레임"을 찾고,
// 프레임 비용(ms)을 적는다. 화질 단계를 실제 자동 화질과 같은 자리(그리기 뒤 · 같은 프레임)에서 바꿔 가며 재고,
// 레벨(층) 옮기기 · 난동(봇) · 광고판 부수기도 잰다.
//   PPG_BASE=http://localhost:4262 node tools/drive.mjs tools/sc-flicker.mjs <out> 1280x720
export default async ({ ev, log, sleep }) => {
  await sleep(1200);
  await ev(`(() => {
    const g = __ppg.gfx, gl = g.renderer.getContext();
    const R = window.__fl = { frames: [], qlog: [], pending: null, tag: 'boot', n: 0 };
    const raf0 = window.requestAnimationFrame.bind(window), px = new Uint8Array(4);
    const sq = g.setQuality;
    g.setQuality = function (l) { const a = performance.now(), from = g.level; const r = sq.call(this, l); R.qlog.push({ n: R.n, from, to: g.level, ms: +(performance.now() - a).toFixed(1), tag: R.tag }); return r; };
    let lastA = 0;
    window.requestAnimationFrame = (cb) => cb.name !== 'frame' ? raf0(cb) : raf0((t) => {
      const a = performance.now();
      cb(t);
      if (R.pending != null) { const l = R.pending; R.pending = null; g.setQuality(l); } // (자동 화질 adapt 와 같은 자리)
      if (gl.getParameter(gl.FRAMEBUFFER_BINDING) !== null) gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
      let lum = 0, mx = 0;
      for (let i = 1; i <= 3; i++) for (let j = 1; j <= 3; j++) {
        gl.readPixels(Math.floor(w * i / 4), Math.floor(h * j / 4), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        const L = 0.2126 * px[0] + 0.7152 * px[1] + 0.0722 * px[2]; lum += L / 9; mx = Math.max(mx, L);
      }
      const b = performance.now(); // (readPixels 로 GPU 까지 기다린 뒤)
      R.frames.push({ n: R.n++, ms: +(b - a).toFixed(1), gap: lastA ? +(a - lastA).toFixed(1) : 0, lum: +lum.toFixed(0), mx: +mx.toFixed(0), lv: g.level, tag: R.tag, busy: !!__ppg.G.busy, prog: g.renderer.info.programs.length });
      lastA = a;
    });
    return true;
  })()`);
  const tag = (t) => ev(`window.__fl.tag = ${JSON.stringify(t)}`);
  const report = async (label) => {
    const r = await ev(`(() => { const F = __fl.frames.filter(f => f.tag === ${JSON.stringify(label)}); const ms = F.map(f => f.ms).sort((a, b) => a - b);
      const med = ms[ms.length >> 1] || 0; const black = F.filter(f => f.mx < 6 && !f.busy);
      const spikes = F.filter(f => f.ms > Math.max(med * 2.5, med + 80)).map(f => f.n + ':' + f.ms + (f.mx < 6 ? 'B' : ''));
      const comp = []; for (let i = 1; i < F.length; i++) if (F[i].prog > F[i - 1].prog && !F[i].busy) comp.push(F[i].n + ':+' + (F[i].prog - F[i - 1].prog) + '/' + F[i].ms);
      return { label: ${JSON.stringify(label)}, frames: F.length, compiles: comp.slice(0, 12), med, p95: ms[Math.floor(ms.length * 0.95)] || 0, max: ms[ms.length - 1] || 0, black: black.length, blackAt: black.slice(0, 12).map(f => f.n + '@lv' + f.lv), spikes: spikes.slice(0, 20) }; })()`);
    log(JSON.stringify(r));
    return r;
  };

  // ---- A. 1분 난동(봇) 중 화질 단계를 실제 자리에서 바꾼다: 0→5 내려가기, 5→0 올라가기
  await ev('__ppg.start("rush"); __ppg.realtime(); __ppg.auto(true)');
  await sleep(6000);
  await tag('rush-steady'); await sleep(5000); const base = await report('rush-steady');
  const warm = await ev('(() => { const a = performance.now(); const n = __ppg.gfx.warm && !/nowarm/.test(location.search) ? __ppg.gfx.warm(0, 5) : 0; __ppg.gfx.renderer.getContext().finish(); return { n, ms: +(performance.now() - a).toFixed(0) }; })()');
  log('warm all levels (would be under the fade card):', JSON.stringify(warm));
  await sleep(1500);
  await tag('q-switch');
  for (const l of [1, 2, 3, 4, 5, 4, 3, 2, 1, 0, 2, 0]) { await ev(`__fl.pending = ${l}`); await sleep(1600); }
  const qs = await report('q-switch');
  // 단계 바꾼 프레임 + 다음 3프레임의 비용
  const around = await ev(`__fl.qlog.filter(q => q.tag === 'q-switch').map(q => { const F = __fl.frames.filter(f => f.n >= q.n && f.n <= q.n + 3); const P = __fl.frames.find(f => f.n === q.n - 1); return q.from + '>' + q.to + ' set ' + q.ms + 'ms | ' + F.map(f => f.ms + (f.mx < 6 ? 'B' : '')).join(',') + ' | new programs ' + (F.length && P ? F[F.length - 1].prog - P.prog : '?'); })`);
  log('per switch:', JSON.stringify(around, null, 1));

  // ---- B. 레벨(층) 옮기기 (실제 페이드 포함)
  await ev('__ppg.G.fast = false');
  for (const n of [2, 4, 6, 8]) {
    await tag('level' + n);
    await ev(`(__ppg.start("story", { level: ${n} }), __ppg.G.fast = false, true)`);
    await sleep(7000);
    await report('level' + n);
  }

  // ---- C. 광고판 부수기 (7층 = 임원층)
  await ev('__ppg.start("free", { floor: "exec" }); __ppg.realtime()');
  await sleep(3000);
  await tag('adboard');
  await ev(`(async () => { const b = __ppg.G.S.phys.records.find(r => r.type === 'adBoard' && !r.removed); if (!b) return false; __ppg.near(b.id, 1.0);
    for (let i = 0; i < 30 && !b.destroyed; i++) { __ppg.hit(b.id, 1, 0.4); await new Promise(r => setTimeout(r, 120)); } return b.destroyed; })()`);
  await sleep(2500);
  await report('adboard');
  const q = await ev('__fl.qlog.length');
  log('quality changes logged:', q, 'baseline med', base.med, 'q-switch black', qs.black);
};
