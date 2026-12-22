// 번외 3종 시험 (js/bonus.js · js/floors/bonus.js): part=car | throw | glass
//   시작(3·2·1 동안 못 움직임) → 실제 키(터치면 화면 버튼)로 점수 오름 → 끝 → 결과 자료 · 최고 기록 저장 → 다시 하기 → 멈춤 · 그만두기 → 처음으로
//   → 다섯 판 되풀이해도 지오메트리 · 텍스처가 안 늘어남. throw 는 돌린 시간 · 놓는 방향에 따라 거리가 달라지는지 수치로
//   PPG_BASE=http://localhost:4262 timeout 240 node tools/drive.mjs tools/sc-bonus.mjs <out> 1280x720 "part=car&only=play"   (only=play|leak, 폰: 844x390 "part=car&only=play&touch=1")
import { makeInput } from './inp.mjs';
export default async ({ ev, shot, log, step, sleep, send }) => {
  const q = await ev('(() => { const p = new URLSearchParams(location.search); return { part: p.get("part") || "car", only: p.get("only") || "play,leak", touch: p.get("touch") === "1" }; })()');
  const I = makeInput({ send, ev, sleep }), part = q.part, touch = q.touch, fails = [];
  const expect = (c, m) => { if (!c) { fails.push(m); log('FAIL', m); } else log('ok', m); };
  const J = async (s) => JSON.parse(await ev(`JSON.stringify(${s})`));
  const S = () => J('(() => { const s = __ppg.state(); return { b: __ppg.bonus(), money: s.money, tl: s.timeLeft, scene: s.scene, mode: s.mode, bill: s.bill, r: s.render, err: __ppg.errors.length }; })()');
  // 누르기: 키보드 또는 화면 버튼 (같은 이름으로)
  const BTN = { KeyZ: 'attack', KeyX: 'kick' };
  const down = async (c) => { if (!touch) return I.down(c); const r = await I.rect(`#tbtns [data-act="${BTN[c]}"]`); if (!r) throw new Error('버튼 없음 ' + BTN[c]); await I.touch('touchStart', [{ x: r.x, y: r.y, id: 1 }]); };
  const up = (c) => (touch ? I.touch('touchEnd', []) : I.up(c));
  const tap = async (c) => { await down(c); await step(2, 2); await up(c); };
  let maxCalls = 0;
  const calls = async () => { const r = (await J('__ppg.render()')).calls; if (r > maxCalls) maxCalls = r; };
  await ev('localStorage.removeItem("ppg.save"); __ppg.calm(false)');
  
  const T0 = Date.now(), only = q.only, mark = (m) => log('      ' + ((Date.now() - T0) / 1000).toFixed(0) + 's', m);
  const begin = async () => { await ev(`__ppg.start('bonus', { bonus: '${part}' })`); await step(4); };
  if (only.includes('play')) {
  await begin(); await step(40);
  let s = await S();
  expect(s.mode === 'bonus' && s.scene === 'bonus' && !s.b.on, '시작 카드 뒤 3·2·1');
  await shot(part + '-0-count');
  await step(130, 30); s = await S();
  expect(s.b.on, '3·2·1 뒤 시작'); await calls();
  expect(await ev('(() => { const e = document.getElementById("hpbar"); return !e || getComputedStyle(e).display === "none"; })()'), '체력 게이지 안 보임');

  // ---------------- 놀이
  if (part === 'throw') {
    const err = 'Math.atan2(Math.sin(__ppg.P.yaw - Math.PI), Math.cos(__ppg.P.yaw - Math.PI))';
    const spinThrow = async (frames, wantErr, name) => {
      for (let i = 0; i < 40 && (await ev('__ppg.bonus().phase')) !== 'ready'; i++) await step(15, 15);
      if (name) await shot(name + '-ready');
      await down('KeyZ'); await step(frames, 60); if (name) await shot(name + '-spin'); await calls();
      if (frames < 320) for (let i = 0; i < 12; i++) { // (도는 빠르기로 남은 틱을 셈해 한 번에 건너뛴다)
        const o = await J(`({ e: ${err}, w: 5 + 6.5 * Math.min(1, __ppg.bonus().k + 0.12) })`); let d = wantErr - o.e; while (d < -0.12) d += Math.PI * 2;
        if (Math.abs(d) < 0.12) break; const n = Math.max(1, Math.floor(d / o.w * 60)); await step(n, n);
      }
      await up('KeyZ'); await step(30, 30); if (name) await shot(name + '-fly'); await calls();
      for (let i = 0; i < 40 && (await ev('__ppg.bonus().phase')) === 'fly'; i++) await step(12, 12);
      await step(20, 20); if (name) await shot(name + '-land'); await calls();
      const b = await J('__ppg.bonus()'), e = b.log[b.log.length - 1]; log('던짐', JSON.stringify(e)); return e;
    };
    const a = await spinThrow(24, 0, null), b = await spinThrow(90, 0, null), c = await spinThrow(190, 0, 'throw-full');
    expect(a.d < b.d && b.d < c.d, `오래 돌릴수록 멀리: ${a.t}s ${a.d}m < ${b.t}s ${b.d}m < ${c.t}s ${c.d}m`);
    const d = await spinThrow(190, 0.8, null);
    expect(d.d < c.d * 0.92, `늦게 놓으면 짧다: ${d.d}m (어긋남 ${d.err})`);
    const f = await spinThrow(330, 0, null);
    expect(f.slip && f.d < c.d, `너무 오래 돌리면 손에서 미끄러짐: ${f.t}s ${f.d}m`);
    s = await S(); expect(s.b.dists.length === 5, '기회 5번');
  } else if (part === 'car') {
    for (let k = 0; k < 90 && (s = await S()).tl > 1; k++) {
      for (let i = 0; i < 2; i++) { await tap(k % 3 === 2 ? 'KeyZ' : 'KeyX'); await step(27, 27); }
      await calls();
      if ([3, 5, 7, 12, 30].includes(k)) await shot('car-' + k);
    }
    log('차', JSON.stringify(s.b), s.money);
    expect(s.b.n >= 3 && s.money > 2e7, `부순 차 ${s.b.n}대 · ${s.money}원`);
  } else {
    const face = (yaw) => ev(`__ppg.yaw(${yaw})`);
    // 창을 따라 걸으며 깬다: 가장 가까운 멀쩡한 칸으로 몸을 돌리고 앞으로 + 때리기 (터치: 순간 이동 없이 조이스틱 대신 위치만 옮겨 준다)
    for (let k = 0; k < 160 && (s = await S()).tl > 9; k++) {
      const t = await J(`(() => { const P = __ppg.P.pos; let b = null, bd = 1e9; for (const W of __ppg.G.S.F.windows) for (const c of W.bays) if (c.intact) { const d = Math.hypot(c.x - P.x, c.z - P.z); if (d < bd) { bd = d; b = { x: c.x, z: c.z, d, yaw: Math.atan2(c.x - P.x, c.z - P.z) }; } } return b; })()`);
      if (!t) { await step(10, 10); continue; }
      await face(t.yaw);
      if (t.d > 1.1) { if (touch) { await ev(`__ppg.tp(__ppg.P.pos.x + Math.sin(${t.yaw}) * ${Math.max(0, t.d - 0.9)}, __ppg.P.pos.z + Math.cos(${t.yaw}) * ${Math.max(0, t.d - 0.9)}); __ppg.yaw(${t.yaw})`); await step(8, 8); } else { await I.down('KeyW'); await step(Math.min(24, Math.ceil((t.d - 0.8) * 13)), 8); await I.up('KeyW'); } }
      await tap('KeyZ'); await step(16, 8);
      if ([6, 14, 24].includes(k)) { await shot('glass-' + k); await calls(); }
    }
    s = await S(); log('유리', JSON.stringify(s.b), s.money);
    expect(s.b.panes >= 12 && s.b.topChain >= 4, `깬 유리 ${s.b.panes}장 · 최고 연속 ${s.b.topChain}`);
    // 남은 칸을 마저 깨면 새 유리가 끼워진다 (물리 몸까지)
    const sets = s.b.sets;
    await ev('(() => { const S = __ppg.G.S; for (const W of S.F.windows) for (const b of W.bays) if (b.intact) __ppg.toys.breakBay(S, W, b, { chained: true, depth: 3 }); return 1; })()');
    await step(3); await shot('glass-all'); await step(42, 6); await shot('glass-refill'); await step(60, 20);
    const f = await J('(() => { const S = __ppg.G.S; let n = 0, ok = 0; for (const W of S.F.windows) for (const b of W.bays) { n++; if (b.intact && b.body && S.phys.world.bodies.includes(b.body)) ok++; } return { n, ok, sets: __ppg.bonus().sets }; })()');
    expect(f.sets === sets + 1 && f.ok === f.n, `다 깨면 새 유리 ${f.ok}/${f.n}칸`); await shot('glass-new');
  }

  // ---------------- 끝 → 결과
  for (let i = 0; i < 60 && (s = await S()).scene !== 'bill'; i++) await step(60, 60);
  await step(90, 30); await sleep(900); await step(2); await shot(part + '-bill');
  s = await S(); const bo = s.bill && s.bill.bonus;
  log('결과', JSON.stringify(bo), s.bill && s.bill.rank, '사진', JSON.stringify(await J('__ppg.photo()')));
  expect(s.scene === 'bill' && bo && bo.id === part && bo.score > 0 && bo.isBest && bo.lines.length >= 1, '결과 자료');
  const sv = await J('JSON.parse(localStorage.getItem("ppg.save"))');
  expect(sv.best['bonus_' + part] === bo.score && !sv.best.rush && !sv.best.free, `최고 기록 저장 bonus_${part} = ${sv.best['bonus_' + part]}`);
  expect(await ev('!document.getElementById("bill").hidden && document.getElementById("r-score").textContent.length > 1'), '결과 화면에 점수: ' + await ev('document.getElementById("r-score").textContent'));
  expect(maxCalls <= 450, `그리기 호출 최대 ${maxCalls} (450 이하)`);

  // ---------------- 다시 하기 → 멈춤 → 그만두기 → 처음으로
  await ev('document.getElementById("b-retry").click()'); await step(200, 50);
  s = await S(); expect(s.mode === 'bonus' && s.b && s.b.id === part && s.b.on && s.money === 0, '다시 하기');
  if (touch) expect(await ev(`[...document.querySelectorAll('#tbtns .tbtn')].filter((b) => b.offsetWidth).map((b) => b.dataset.act).sort().join()`) === (part === 'throw' ? 'attack' : 'attack,jump,kick'), '안 쓰는 터치 버튼 숨김');
  if (!touch) { await I.tap('KeyP'); expect(await ev('__ppg.G.paused'), '멈춤'); }
  await ev('__ppg.quit()'); await step(60, 30); s = await S();
  expect(s.scene === 'bill' && !s.bill.bonus.isBest && s.bill.bonus.best === bo.score, '그만두기 → 결과 (기록 그대로)');
  await ev('document.getElementById("b-title").click()'); await step(10); s = await S();
  if (touch) expect(await ev(`[...document.querySelectorAll('#tbtns .tbtn')].every((b) => b.style.display !== 'none')`), '나가면 터치 버튼 되돌아옴');
  expect(s.mode === 'title' && await ev('document.getElementById("bhud").hidden'), '처음으로');

  mark('놀이 끝');
  }
  // ---------------- 새는 것
  if (only.includes('leak')) {
  // 표정 그림(chars.js FACE_TEX)은 처음 나온 표정마다 한 장씩 생겨 남는 캐시라 (종류만큼에서 멈춘다) 그 수만큼은 빼고 본다
  await ev(`(() => { window.__faces = 0; const o = Map.prototype.set; Map.prototype.set = function (k, v) { if (v && v.isTexture && /^(normal|smile|endure|rage|relief|scared|smug|sleepy|shock|ko|dizzy)B?F?$/.test(k)) window.__faces++; return o.call(this, k, v); }; return 1; })()`);
  const mem = [];
  for (let k = 0; k < 6; k++) {
    await begin(); await step(150, 50);
    if (part === 'throw') { await step(100, 50); await ev('__ppg.G.S && 1'); await down('KeyZ'); await step(40, 20); await up('KeyZ'); await step(120, 40); }
    else for (let i = 0; i < 14; i++) { await tap('KeyX'); await step(26, 26); }
    await ev('__ppg.quit()'); await step(40, 40);
    await ev('document.getElementById("b-title").click()'); await step(6);
    const r = await J('__ppg.info()'); mem.push([r.geometries, r.textures]);
  }
  const faces = await ev('window.__faces');
  log('지오메트리 · 텍스처', JSON.stringify(mem));
  expect(mem[5][0] - mem[1][0] <= 3 && mem[5][1] - mem[1][1] <= faces, `되풀이해도 안 늘어남 (${mem[1]} → ${mem[5]}, 새 표정 그림 ${faces}장까지 허용)`);
  mark('새는 것 끝');
  }
  const errs = await J('__ppg.errors'); expect(!errs.length, '오류 0 ' + errs.join('|').slice(0, 300));
  log(fails.length ? `실패 ${fails.length}: ${fails.join(' / ')}` : 'ALL OK');
};
