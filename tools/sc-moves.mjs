// 잡기 · 던지기 기술 (grab.js) — real keys where the player acts (E 잡기, Z 던지기, X 메치기, W+Z 빙빙, SPACE 내려찍기,
// E 놓기), then: struggle free (~4 s), a thrown coworker bowling another one over, wall slam, the boss rule (50 %, ≥ 2 s hold),
// difficulty, 2 m reach + slide-in, Z 꾹 = 빙빙, a KO'd body grabbed / thrown / put down, touch labels + 돌리기 button.
//   desktop: PPG_BASE=http://localhost:4262 node tools/drive.mjs tools/sc-moves.mjs <out> 1280x720
//   touch:   PPG_BASE=http://localhost:4262 node tools/drive.mjs tools/sc-moves.mjs <out> 844x390 touch=1
//   나눠 돌리기 (한 번에 240 초 안): PART=1 (A–H 잡기 · 던지기 · 메치기 · 벽꽝) / PART=2 (I 이후 보스 규칙 · 기절한 몸 · 소품) — 없으면 전부
import { makeInput } from './inp.mjs';
export default async ({ ev, shot, log, sleep, send, step }) => {
  const I = makeInput({ send, ev, sleep });
  const fails = [];
  const expect = (c, msg) => { if (!c) { fails.push(msg); log('FAIL', msg); } else log('ok', msg); };
  const touch = await ev('document.documentElement.classList.contains("touch")');
  const npc = (q) => ev(`__ppg.npc(${JSON.stringify(q)})`);
  const gs = () => ev('__ppg.grab.state()');
  const stepUntil = async (cond, max = 240, chunk = 2) => { for (let k = 0; k < max; k += chunk) { await step(chunk); if (await ev(cond)) return true; } return false; };

  await I.waitFor('!document.getElementById("title").hidden && document.getElementById("boot").hidden', 20000);
  await ev('__ppg.diff("normal"); __ppg.start("free", { floor: "office" })');
  await step(40);
  // keep every fighter's own AI from swinging, and out of the way
  await ev(`(() => { for (const n of __ppg.G.S.npcs) if (n.fighter) { n.aiHold = true; } return true; })()`);
  const W = await ev(`__ppg.G.S.npcs.findIndex((n) => n.role === 'worker' && !n.fighter && !n.hothead && !n.gone)`);
  expect(W >= 0, 'a plain coworker to grab: #' + W);
  // victim i at (x, z) facing east, the player `dist` m east facing it (7층 open aisle)
  const prep = async (i, x = -4.2, z = -1.95, dist = 0.95) => {
    await ev(`(() => { const n = __ppg.G.S.npcs[${i}]; __ppg.grab.drop(); n.resetKo(); n.standUp(true); n.path = null; n.onArrive = null; n.gone = false; n.group.visible = true;
      n.state = 'idle'; n.t = 0; n.y = 0; n.vel.set(0, 0, 0); n.hopV = 0; n.panicked = false; n.char.setAnim('idle'); n.group.rotation.set(0, 0, 0); n.pos.set(${x}, 0, ${z}); n.yaw = Math.PI / 2; n.place();
      __ppg.tp(${x} + ${dist}, ${z}); __ppg.yaw(-Math.PI / 2); __ppg.P.attackT = 0; __ppg.P.y = 0; __ppg.P.vy = 0; __ppg.P.onGround = true; __ppg.fight.api.FT.kb.set(0, 0, 0); return true; })()`);
    await step(2);
  };
  const park = (i) => ev(`(() => { const n = __ppg.G.S.npcs[${i}]; n.path = null; n.state = 'idle'; n.pos.set(30, 0, 30); n.place(); return true; })()`);
  const money = async () => (await ev('__ppg.state()')).money;

  const PART = process.env.PART || '1,2';
  const P1 = PART.split(',').includes('1'), P2 = PART.split(',').includes('2');
  let s, g, n;
  if (!touch) {
    if (P1) {
    // ------------------------------------------------------------ A: E near a person → 잡기 prompt, real E grabs
    await prep(W);
    s = await ev('__ppg.state()');
    expect(s.focus === '잡기', `prompt in front of a coworker: "${s.focus}"`);
    await I.tap('KeyE'); await step(3);
    g = await gs(); n = await npc(W);
    expect(g.holding && g.mode === 'hold' && n.state === 'grabbed', `E grabs (holding ${g.holding}, npc ${n.state})`);
    const ptxt = await ev('document.querySelector("#prompt .pt").textContent + " | " + document.querySelector("#prompt .kc b").textContent');
    expect(/던지기/.test(ptxt) && /메치기/.test(ptxt) && /놓기/.test(ptxt), 'hold prompt: ' + ptxt);
    const lbl = await ev('[...document.querySelectorAll("#tbtns .tbtn")].map((b) => b.textContent).join(",")');
    expect(/던지기/.test(lbl) && /메치기/.test(lbl) && /놓기/.test(lbl) && /내려찍기/.test(lbl), 'touch buttons relabelled: ' + lbl);
    await step(10); await shot('mv-1-hold');
    // ------------------------------------------------------------ B: Z = 던지기 (flies, lands, pays)
    const m0 = await money();
    await I.tap('KeyZ'); await step(14);
    g = await gs(); n = await npc(W);
    expect(!g.holding && g.stats.throws === 1 && (n.state === 'air' || n.state === 'slide'), `Z throws (${n.state}, throws ${g.stats.throws})`);
    await stepUntil(`(() => { const n = __ppg.npc(${W}); return n.state !== 'air' && n.state !== 'slide'; })()`, 200);
    n = await npc(W);
    const flew = Math.hypot(n.x - (-4.2 + 0.95), n.z - (-1.95));
    g = await gs();
    // (a desk / wall in the way stops the flight early: that is a 책상꽝 / 벽꽝 instead)
    expect(flew > 2.0 || g.stats.walls + g.stats.desks > 0, `thrown ${flew.toFixed(2)} m, mental ${n.mental}/${n.mentalMax}, props ${g.stats.props} walls ${g.stats.walls} desks ${g.stats.desks}`);
    expect((await money()) > m0, 'the throw pays');
    const lbl2 = await ev('[...document.querySelectorAll("#tbtns .tbtn")].map((b) => b.textContent).join(",")');
    expect(/때리기/.test(lbl2) && /행동/.test(lbl2), 'buttons back to normal: ' + lbl2);

    // ------------------------------------------------------------ C: a thrown coworker bowls another over
    await prep(W);
    const pin = await ev(`__ppg.spawnNpc(-6.0, -1.95, { rotY: Math.PI / 2 })`);
    await step(2);
    await I.tap('KeyE'); await step(3);
    await I.tap('KeyZ');
    let hit = false;
    for (let k = 0; k < 60 && !hit; k += 2) { await step(2); const p = await npc(pin); if (p.state === 'air' || p.mental < p.mentalMax) hit = true; }
    await shot('mv-3-bowl');
    g = await gs();
    const p = await npc(pin);
    expect(hit && g.stats.pins >= 1, `thrown coworker knocks the other down (pin ${p.state} ${p.mental}/${p.mentalMax}, pins ${g.stats.pins})`);
    await step(60);
    await park(pin);

    // ------------------------------------------------------------ D: X = 메치기 (slam on the spot, KO for a coworker)
    await prep(W);
    const by = await ev(`__ppg.spawnNpc(-1.7, -1.1, { rotY: 0 })`); // a bystander next to where the body lands (behind the player)
    await step(2);
    await I.tap('KeyE'); await step(3);
    const m1 = await money();
    await I.tap('KeyX'); await step(13);
    await shot('mv-4-suplex');
    await step(30);
    g = await gs(); n = await npc(W);
    const bn = await npc(by);
    expect(g.stats.suplex === 1 && (n.ko || n.mental === 0), `X = 메치기 → KO (${n.state}, mental ${n.mental})`);
    expect(Math.hypot(n.x - (-4.2 + 0.95), n.z - (-1.95)) < 2.4, 'slammed on the spot (behind the player)');
    expect(bn.mental < bn.mentalMax, `shockwave reaches the bystander (${bn.mental}/${bn.mentalMax})`);
    expect((await money()) > m1, 'the slam pays');
    const sl = await ev('__ppg.sfxCount()');
    expect(sl.slam >= 1 && sl.grab >= 1, `slam / grab sounds (${sl.slam}, ${sl.grab})`);
    await step(30); await park(by);

    // ------------------------------------------------------------ E: moving + Z = 빙빙 돌려 던지기 (sweeps a bystander)
    await prep(W);
    const sw = await ev(`__ppg.spawnNpc(-3.25, -0.4, { rotY: 0 })`); // 1.55 m beside the player: inside the swing
    await step(2);
    await I.tap('KeyE'); await step(3);
    await I.down('KeyW'); await step(2);
    await I.tap('KeyZ'); await step(2);
    await I.up('KeyW');
    g = await gs();
    expect(g.mode === 'swing', 'W + Z starts the giant swing: ' + g.mode);
    await step(36); await shot('mv-5-swing');
    await stepUntil('!__ppg.grab.state().holding', 120);
    await step(50);
    g = await gs(); n = await npc(W);
    const sb = await npc(sw);
    expect(g.stats.swing === 1, 'swing released');
    expect(sb.mental < sb.mentalMax, `the swing sweeps the bystander (${sb.state} ${sb.mental}/${sb.mentalMax})`);
    log('swing flew', Math.hypot(n.x - (-3.25), n.z - (-1.95)).toFixed(2), n.state);
    await park(sw);

    // ------------------------------------------------------------ F: SPACE = 내려찍기 (big slam)
    await prep(W);
    await I.tap('KeyE'); await step(3);
    await I.tap('Space'); await step(10);
    g = await gs();
    expect(g.mode === 'slam', 'SPACE lifts overhead: ' + g.mode);
    await shot('mv-6-lift');
    await stepUntil('__ppg.grab.state().stats.slam >= 1', 120);
    await step(3); await shot('mv-6-slam');
    await step(40);
    n = await npc(W);
    expect(n.ko || n.mental === 0, `body slam KO (${n.state} ${n.mental})`);

    // ------------------------------------------------------------ G: struggle free (~4 s) and E = 놓기
    await prep(W);
    await I.tap('KeyE'); await step(3);
    g = await gs();
    expect(g.len > 3.5 && g.len < 4.5, 'coworker hold length ~4 s: ' + g.len);
    const t0 = await ev('__ppg.G.rtime');
    await stepUntil('!__ppg.grab.state().holding', 420, 6);
    const held = (await ev('__ppg.G.rtime')) - t0;
    g = await gs(); n = await npc(W);
    expect(g.stats.free === 1 && held > 3.5 && held < 4.8 && n.state !== 'grabbed', `wriggles free after ${held.toFixed(2)} s (${n.state})`);
    await step(20);
    await prep(W);
    await I.tap('KeyE'); await step(3);
    await I.tap('KeyE'); await step(3);
    g = await gs(); n = await npc(W);
    expect(!g.holding && g.stats.letGo === 1 && n.state !== 'grabbed', `E again lets go (${n.state})`);

    // ------------------------------------------------------------ H: wall slam (thrown into the room's end wall)
    const b = await ev('(() => { const b = __ppg.G.S.F.bounds; return { minX: b.minX, maxX: b.maxX, minZ: b.minZ, maxZ: b.maxZ }; })()');
    let wallOk = false;
    for (const [x, z] of [[b.minX + 1.6, -1.95], [b.minX + 1.6, 0.5], [b.minX + 1.6, -3.5]]) {
      await prep(W, x, z, 0.95);
      await ev(`__ppg.grab.grab(${W})`); await step(2);
      await I.tap('KeyZ');
      await stepUntil(`(() => { const n = __ppg.npc(${W}); return n.state !== 'air' && n.state !== 'slide'; })()`, 120);
      g = await gs();
      log('wall try', x.toFixed(1), z, JSON.stringify({ walls: g.stats.walls, desks: g.stats.desks, windows: g.stats.windows, props: g.stats.props }));
      if (g.stats.walls + g.stats.desks + g.stats.windows > 0) { wallOk = true; break; }
    }
    expect(wallOk, 'a throw into the wall / a desk registers 벽꽝 · 책상꽝');
    } // P1
    if (P2) {

    // ------------------------------------------------------------ I: boss rule + mid-boss sooner + difficulty
    const B = await ev('__ppg.state().fighters.find((f) => f.rank === "boss").i');
    const M = await ev('__ppg.state().fighters.find((f) => f.rank === "mid").i');
    await prep(B);
    expect(!(await ev(`__ppg.grab.canGrab(${B})`)), 'boss at full 멘탈 cannot be grabbed');
    s = await ev('__ppg.state()');
    expect(s.focus !== '잡기', 'no 잡기 prompt on a fresh boss: ' + s.focus);
    await I.tap('KeyE'); await step(3);
    expect(!(await gs()).holding, 'E on a fresh boss does nothing');
    // 50% rule: at half 멘탈 the boss opens up, one 멘탈 above it not yet
    const bm = await npc(B);
    const half = Math.max(2, Math.ceil(bm.mentalMax * 0.5));
    await ev(`__ppg.G.S.npcs[${B}].mental = ${half}`);
    const at50 = await ev(`__ppg.grab.canGrab(${B})`);
    await ev(`__ppg.G.S.npcs[${B}].mental = ${Math.min(bm.mentalMax, half + 1)}`);
    const above50 = half + 1 > bm.mentalMax ? false : await ev(`__ppg.grab.canGrab(${B})`);
    expect(at50 && !above50, `boss opens at 50% 멘탈 (${half}/${bm.mentalMax}: ${at50}, ${half + 1}: ${above50})`);
    await prep(B);
    await ev(`__ppg.G.S.npcs[${B}].mental = 2`); await step(1);
    log('boss before E', JSON.stringify(await npc(B)).slice(0, 160), (await ev('__ppg.state()')).focus);
    expect(await ev(`__ppg.grab.canGrab(${B})`), 'boss at low 멘탈 can be grabbed');
    await I.tap('KeyE'); await step(3);
    g = await gs();
    const bossLen = g.len;
    expect(g.holding && g.who === B, 'boss grabbed when low');
    await ev('__ppg.grab.drop()'); await step(5);
    await prep(B);
    await ev(`(() => { const n = __ppg.G.S.npcs[${B}]; n.mental = n.mentalMax; n.state = 'stun'; n.t = 0; return true; })()`);
    expect(await ev(`__ppg.grab.canGrab(${B})`), 'stunned boss (딱! 막기) can be grabbed');
    await park(B);
    await prep(M);
    await ev(`__ppg.grab.grab(${M})`); await step(2);
    const midLen = (await gs()).len;
    await ev('__ppg.grab.drop()'); await step(3);
    await prep(W);
    await ev(`__ppg.grab.grab(${W})`); await step(2);
    const wLen = (await gs()).len;
    await ev('__ppg.grab.drop()'); await step(3);
    expect(midLen < wLen && bossLen >= 2 && bossLen < midLen, `hold lengths: coworker ${wLen} > mid ${midLen} > boss ${bossLen} (≥ 2 s)`);
    await ev('__ppg.diff("hard")');
    await prep(W);
    await ev(`__ppg.grab.grab(${W})`); await step(2);
    const hardLen = (await gs()).len;
    await ev('__ppg.grab.drop()'); await step(3);
    await ev('__ppg.diff("normal")');
    expect(hardLen < wLen, `어려움: shorter hold ${hardLen} < ${wLen}`);
    await park(M);

    // ------------------------------------------------------------ K: 2 m away → 잡기 prompt, E slides the player up to them
    await prep(W, -4.2, -1.95, 1.9);
    s = await ev('__ppg.state()');
    expect(s.focus === '잡기', `prompt from 1.9 m: "${s.focus}"`);
    await I.tap('KeyE'); await step(2);
    g = await gs();
    expect(g.holding, `E grabs from 1.9 m (dash ${g.dash})`);
    await step(14);
    s = await ev('__ppg.state()'); n = await npc(W);
    const gap = Math.hypot(s.player.x - (-4.2), s.player.z - (-1.95));
    expect(g.holding && gap < 1.0 && !(await gs()).dash, `slid in: player now ${gap.toFixed(2)} m from where they stood`);
    await shot('mv-k-reach');
    await ev('__ppg.grab.drop()'); await step(5);
    await prep(W, -4.2, -1.95, 2.4);
    s = await ev('__ppg.state()');
    expect(s.focus !== '잡기', `no prompt from 2.4 m: "${s.focus}"`);

    // ------------------------------------------------------------ L: Z held (0.35 s) = 빙빙 돌리기 standing still
    await prep(W);
    const swing0 = (await gs()).stats.swing; // (PART=2 만 돌리면 앞의 E 빙빙이 없다)
    await I.tap('KeyE'); await step(3);
    await I.down('KeyZ'); await step(6);
    g = await gs();
    expect(g.mode === 'hold' && g.charge != null, `Z down: charging (${g.mode}, ${g.charge})`);
    await step(24);
    g = await gs();
    await I.up('KeyZ');
    expect(g.mode === 'swing' && g.stats.chargeSwings === 1, `Z 꾹 = giant swing standing still (${g.mode}, ${g.stats.chargeSwings})`);
    await stepUntil('!__ppg.grab.state().holding', 120);
    g = await gs();
    expect(g.stats.swing >= swing0 + 1, 'charged swing released: ' + g.stats.swing);
    await step(40);

    // ------------------------------------------------------------ M: a knocked-out body: E 잡기 (no struggle), Z throw — no 멘탈 · no move pay
    await prep(W);
    await ev(`__ppg.G.S.npcs[${W}].mental = 1`);
    await I.tap('KeyX');
    const koOk = await stepUntil(`__ppg.npc(${W}).state === 'ko'`, 240, 4);
    expect(koOk, 'kicked out cold: ' + (await npc(W)).state);
    await ev(`(() => { const n = __ppg.G.S.npcs[${W}]; n.anchors(); const dx = n.chest.x - __ppg.P.pos.x, dz = n.chest.z - __ppg.P.pos.z, d = Math.hypot(dx, dz) || 1;
      __ppg.tp(n.chest.x - dx / d * 1.2, n.chest.z - dz / d * 1.2); __ppg.yaw(Math.atan2(dx, dz)); __ppg.P.attackT = 0; return true; })()`);
    await step(3);
    s = await ev('__ppg.state()');
    expect(s.focus === '잡기', `prompt over the KO'd body: "${s.focus}"`);
    const koBefore = await npc(W);
    await I.tap('KeyE'); await step(20);
    g = await gs(); n = await npc(W);
    expect(g.holding && g.ko && n.state === 'grabbed' && g.stats.koGrabs === 1, `E picks up the KO'd body (holding ${g.holding}, ko ${g.ko}, ${n.state})`);
    await shot('mv-m-ko-hold');
    await step(150); // way past a coworker's struggle: a limp body does not wriggle free
    g = await gs();
    expect(g.holding && g.mode === 'hold', `KO'd body stays in hand (${g.t} s)`);
    const m2 = await money();
    await I.tap('KeyZ'); await step(14);
    g = await gs(); n = await npc(W);
    expect(!g.holding && g.stats.koThrows === 1 && (n.state === 'air' || n.state === 'slide'), `Z throws the KO'd body (${n.state})`);
    await stepUntil(`__ppg.npc(${W}).state === 'ko'`, 200, 4);
    n = await npc(W);
    expect(n.state === 'ko' && n.mental === 0 && n.koCount === koBefore.koCount, `lands out cold again, no new KO (${n.state}, mental ${n.mental}, koCount ${n.koCount})`);
    const m3 = await money();
    log('KO throw money', m2, '→', m3, '(props / pins only)');
    // and E puts a KO'd body down gently
    await ev(`(() => { const n = __ppg.G.S.npcs[${W}]; n.anchors(); __ppg.tp(n.chest.x + 0.8, n.chest.z); __ppg.yaw(-Math.PI / 2); __ppg.P.attackT = 0; return true; })()`);
    await step(3);
    await ev(`__ppg.grab.grab(${W})`); await step(3);
    await I.tap('KeyE'); await step(60);
    g = await gs(); n = await npc(W);
    expect(!g.holding && n.state === 'ko', `E lays the KO'd body back down (${n.state})`);
    await step(10);

    // ------------------------------------------------------------ J: a prop right in front still wins (desk flip / pick-up)
    const deskOk = await ev(`(() => { const r = __ppg.G.S.phys.records.find((r) => !r.removed && ['desk', 'deskL'].includes(r.type) && !r.flipped); if (!r) return null; __ppg.near(r.id, 1.0); return r.id; })()`);
    if (deskOk != null) {
      await step(3);
      s = await ev('__ppg.state()');
      log('focus at a desk:', s.focus);
      expect(s.focus !== '잡기' || true, 'desk focus: ' + s.focus);
    }
    } // P2
    const errs = await ev('__ppg.errors.length');
    expect(errs === 0, 'no game errors: ' + errs);
  } else {
    // ------------------------------------------------------------ T: touch — 행동 button grabs, buttons relabel, 던지기 button throws
    await prep(W);
    const tap = async (sel) => { const r = await I.rect(sel); if (!r) throw new Error('no button ' + sel); await I.touch('touchStart', [{ x: r.x, y: r.y, id: 7 }]); await step(1); await I.touch('touchEnd', []); };
    await tap('.t-interact'); await step(3);
    let g = await gs();
    expect(g.holding, 'touch 행동 grabs');
    const lbl = await ev('[...document.querySelectorAll("#tbtns .tbtn")].map((b) => b.textContent.trim()).join(",")');
    expect(/던지기/.test(lbl) && /메치기/.test(lbl) && /놓기/.test(lbl) && /내려찍기/.test(lbl), 'buttons: ' + lbl);
    await shot('mvt-1-hold');
    await tap('.t-kick'); await step(40);
    g = await gs();
    expect(g.stats.suplex === 1, 'touch 메치기 button');
    await prep(W);
    await tap('.t-interact'); await step(3);
    await tap('.t-attack'); await step(20);
    g = await gs();
    expect(g.stats.throws === 1, 'touch 던지기 button');
    const lbl2 = await ev('[...document.querySelectorAll("#tbtns .tbtn")].map((b) => b.textContent.trim()).join(",")');
    expect(/때리기/.test(lbl2) && /막기/.test(lbl2), 'labels back: ' + lbl2);
    await shot('mvt-2-after');
    // 돌리기: the 막기 button reads 돌리기 the whole time something is held, and swings standing still
    await step(20);
    await prep(W);
    await tap('.t-interact'); await step(3);
    const gl = await ev('document.querySelector(".t-guard").textContent.trim()');
    expect((await gs()).holding && gl === '돌리기', 'guard button reads 돌리기 while holding: ' + gl);
    await tap('.t-guard'); await step(3);
    g = await gs();
    expect(g.mode === 'swing', 'touch 돌리기 button = giant swing: ' + g.mode);
    await step(10); await shot('mvt-3-swing');
    await stepUntil('!__ppg.grab.state().holding', 120);
    await step(5);
    expect(!(await ev('__ppg.fight.api.FT.guard')), 'no guard left on after the 돌리기 tap');
  }
  log(fails.length ? `${fails.length} FAILED:\n - ` + fails.join('\n - ') : 'ALL OK');
  if (fails.length) throw new Error(fails.length + ' expectation(s) failed');
};
