// 유리창 · 창밖으로 시험 (js/toys.js 창 · main.js npcOutCheck/npcOut · npc.js 'out'):
//   (a) 주먹 → 금, 한 번 더 → 와장창 / 발차기 한 방 → 와장창, 돈이 오름 (금은 돈 없음)
//   (b) 깨진 칸으로 던진 물건은 밖으로 (counts.out +1), 멀쩡한 칸에 세게 던져도 깨고 나감
//   (c) 사람을 잡아 창 쪽으로 던지면 창밖으로 → 반짝 · 기절(ko) · 돈 · personOut, 몇 초 뒤 안으로 돌아옴. 보스는 발차기로는 안 나가고
//       잡아 던지면 나감 (사무실 층)
//   (d) 깨진 칸에 물리 몸이 안 남음 (느린 물건도 그냥 빠져나감)
//   (e) 한 줄이 연달아 깨져도 그리기 호출이 깨기 전보다 +6 이내
//   (f) 새 판이면 창이 새로 서고 조각 없음 · 다른 층에 다녀오면 조각 없음
//   (g) __ppg.errors 비어 있음
// 방: part=office (사무실 7층) | part=custom (내 맵 만들기 · 사무실 테마 자동 채우기) | 없으면 둘 다
//   PPG_BASE=http://localhost:4262 timeout 240 node tools/drive.mjs tools/sc-window.mjs <out> 1280x720 part=office
export default async ({ ev, shot, log, step, sleep, send }) => {
  const part = (await ev('new URLSearchParams(location.search).get("part")')) || 'office,custom';
  const fails = [];
  const expect = (c, msg) => { if (!c) { fails.push(msg); log('FAIL', msg); } else log('ok', msg); };
  const key = async (code, frames = 2) => {
    const k = code.replace('Key', '').toLowerCase();
    await send('Input.dispatchKeyEvent', { type: 'keyDown', code, key: k, windowsVirtualKeyCode: k.toUpperCase().charCodeAt(0) });
    await step(frames, frames);
    await send('Input.dispatchKeyEvent', { type: 'keyUp', code, key: k, windowsVirtualKeyCode: k.toUpperCase().charCodeAt(0) });
  };
  const st = () => ev('(() => { const s = __ppg.state(); return { money: s.money, counts: s.counts, toys: s.toys, render: s.render, errors: s.errors }; })()');
  // 창 칸 앞에 서서 바깥을 본다 (dist = 창면까지 거리)
  const faceBay = (w, i, dist) => ev(`(() => {
    const W = __ppg.G.S.F.windows[${w}], b = W.bays[${i}], nx = W.axis === 'z' ? 0 : W.side, nz = W.axis === 'z' ? W.side : 0;
    const x = (W.axis === 'z' ? b.x : W.at) - nx * ${dist}, z = (W.axis === 'z' ? W.at : b.z) - nz * ${dist};
    // 가까운 물건 · 사람은 비킨다 (주먹이 창 대신 그쪽에 맞지 않게)
    for (const r of __ppg.G.S.phys.records) { if (r.removed || r.fixed) continue; const p = r.body.position; if (Math.hypot(p.x - x, p.z - z) < 2.2) { p.x -= nx * 6; p.z -= nz * 6; r.body.wakeUp(); } }
    for (const n of __ppg.G.S.npcs) { if (Math.hypot(n.pos.x - x, n.pos.z - z) < 2.4 && !n.gone) { n.pos.x -= nx * 4; n.pos.z -= nz * 4; n.place(); } }
    __ppg.tp(x, z); __ppg.yaw(Math.atan2(nx, nz));
    __ppg.look(Math.atan2(nx, nz) + 0.5, 0.12);
    return { x: +x.toFixed(2), z: +z.toFixed(2), bay: ${i}, intact: b.intact, crack: b.crack };
  })()`);
  const bayInfo = (w, i) => ev(`(() => { const S = __ppg.G.S, W = S.F.windows[${w}], b = W.bays[${i}], y = (W.y0 + W.y1) / 2;
    const ghost = S.phys.world.bodies.filter((q) => q.mass === 0 && Math.abs(q.position.x - b.x) < 1e-3 && Math.abs(q.position.z - b.z) < 1e-3 && Math.abs(q.position.y - y) < 1e-3).length;
    return { intact: b.intact, crack: b.crack, body: !!b.body, ghost }; })()`);
  const pickBay = (w, from, want = 'fresh') => ev(`(() => { const W = __ppg.G.S.F.windows[${w}]; const L = W.bays;
    const ok = (b) => ${JSON.stringify(want)} === 'fresh' ? (b.intact && !b.crack && (!L[b.i - 1] || L[b.i - 1].intact) && (!L[b.i + 1] || L[b.i + 1].intact)) : !b.intact;
    for (let k = 0; k < L.length; k++) { const b = L[(${from} + k) % L.length]; if (ok(b)) return b.i; } return -1; })()`);

  for (const room of part.split(',')) {
    log('================', room);
    if (room === 'office') await ev('__ppg.start("free", { floor: "office" })');
    else {
      await ev(`(async () => {
        const CM = __ppg.custom.cm; await CM.loadCatalog();
        let m = CM.blankMap('office', 'm', '창 시험');
        for (let i = 0; i < 4; i++) { const r = CM.autoFill(m); if (r && r.items) m = r; }
        m = CM.validate(m);
        await __ppg.start('free', { map: m });
        return true;
      })()`);
    }
    await step(40);
    const win = await ev('__ppg.G.S.F.windows.map((W) => ({ axis: W.axis, at: W.at, side: W.side, bays: W.bays.length, L: +W.L.toFixed(2), y0: W.y0, y1: W.y1, crackMesh: !!W.crack }))');
    log('windows', JSON.stringify(win));
    expect(win.length >= 1 && win.every((w) => w.crackMesh), room + ': 창 줄 + 금 인스턴스');
    if (!win.length) continue;
    const W0 = 0, nb = win[0].bays;
    await ev('__ppg.calm(false)');

    // ---------------- (a) 주먹 → 금 → 와장창
    let bi = await pickBay(W0, Math.floor(nb / 2) - 1);
    await faceBay(W0, bi, 0.75);
    await step(4);
    let s0 = await st();
    await key('KeyZ'); await step(14);
    let b1 = await bayInfo(W0, bi), s1 = await st();
    log('punch 1', JSON.stringify(b1), 'money', s0.money, '→', s1.money);
    expect(b1.intact && b1.crack === 1, room + ': 주먹 한 대 = 금');
    await shot(room + '-a1-crack');
    await step(24); // (주먹 쉬는 틈)
    await key('KeyZ'); await step(2);
    await shot(room + '-a2-shatter-f2');
    await step(3); await shot(room + '-a2-shatter-f5');
    await step(6); await shot(room + '-a2-shatter-f11');
    await step(10);
    let b2 = await bayInfo(W0, bi), s2 = await st();
    log('punch 2', JSON.stringify(b2), 'money', s1.money, '→', s2.money);
    expect(!b2.intact && !b2.body && b2.ghost === 0, room + ': 금 간 칸에 한 대 더 = 와장창, 물리 몸 없음');
    expect(s2.money > s1.money, room + ': 유리 깨면 돈이 오름');
    const items = await ev('[...__ppg.G.items.values()].filter((i) => i.name === "유리창").map((i) => i.count)[0] || 0');
    expect(items >= 1, room + ': 청구서에 유리창 (' + items + ')');
    // 발차기 한 방
    const bk = await pickBay(W0, bi + 3);
    await faceBay(W0, bk, 0.75); await step(4);
    const s3 = await st();
    await key('KeyX'); await step(20);
    const b3 = await bayInfo(W0, bk), s4 = await st();
    log('kick', JSON.stringify(b3), 'money', s3.money, '→', s4.money);
    expect(!b3.intact && b3.ghost === 0, room + ': 발차기 한 방 = 와장창');
    expect(s4.money > s3.money, room + ': 발차기로 깨도 돈');
    await shot(room + '-a3-kick-after');

    // ---------------- (b) 깨진 칸으로 던지기 / 멀쩡한 칸에 세게 던지기
    for (const [tag, which] of [['broken', bi], ['intact', await pickBay(W0, bk + 3)]]) {
      await faceBay(W0, which, 2.0); await step(3);
      const before = await st();
      const id = await ev('__ppg.give("box")');
      await step(2);
      await key('KeyZ'); await step(4);
      await shot(room + '-b-throw-' + tag);
      await step(90);
      const r = await ev(`(() => { const r = __ppg.G.S.phys.records[${id}]; return { out: !!r.out, removed: r.removed }; })()`);
      const bb = await bayInfo(W0, which), after = await st();
      log('throw', tag, JSON.stringify(r), JSON.stringify(bb), 'out', before.counts.out || 0, '→', after.counts.out || 0, 'money', before.money, '→', after.money);
      expect(r.out && (after.counts.out || 0) === (before.counts.out || 0) + 1, room + ': ' + tag + ' 칸으로 던진 상자가 밖으로 (out +1)');
      expect(!bb.intact, room + ': ' + tag + ' 칸은 깨져 있음');
    }

    // ---------------- (d) 깨진 칸: 느린 물건도 그냥 빠져나감 (보이지 않는 유리 없음)
    {
      const slow = await ev(`(() => { const S = __ppg.G.S, W = S.F.windows[${W0}], b = W.bays[${bi}];
        const nx = W.axis === 'z' ? 0 : W.side, nz = W.axis === 'z' ? W.side : 0, y = (W.y0 + W.y1) / 2;
        const x = (W.axis === 'z' ? b.x : W.at) - nx * 0.5, z = (W.axis === 'z' ? W.at : b.z) - nz * 0.5;
        const id = __ppg.spawn('box', x, z, 0); const r = S.phys.records[id];
        r.body.position.set(x, y + 0.25, z); r.body.velocity.set(nx * 2.4, 0.6, nz * 2.4); r.body.wakeUp();
        window.__slow = id; return id; })()`);
      await step(45);
      const r = await ev(`(() => { const r = __ppg.G.S.phys.records[window.__slow]; return { out: !!r.out, removed: r.removed }; })()`);
      log('slow box through broken bay', JSON.stringify(r), JSON.stringify(await bayInfo(W0, bi)));
      expect(r.out, room + ': 깨진 칸으로 천천히 밀린 상자도 밖으로 (충돌 안 남음)');
    }

    // ---------------- (c) 사람: 잡아서 창 쪽으로 던지기
    {
      const bo = await pickBay(W0, bk + 6, 'broken');
      const tgt = bo >= 0 ? bo : bi;
      await faceBay(W0, tgt, 2.6); await step(2);
      const q = await ev(`(() => { const S = __ppg.G.S, W = S.F.windows[${W0}], b = W.bays[${tgt}];
        const nx = W.axis === 'z' ? 0 : W.side, nz = W.axis === 'z' ? W.side : 0;
        const x = (W.axis === 'z' ? b.x : W.at) - nx * 1.9, z = (W.axis === 'z' ? W.at : b.z) - nz * 1.9;
        const i = __ppg.spawnNpc(x, z, { rotY: Math.atan2(-nx, -nz) });
        return i; })()`);
      await step(2);
      const before = await st();
      const g = await ev(`__ppg.grab.grab(${q})`);
      await step(12);
      log('grab', g, JSON.stringify(await ev('__ppg.grab.state()')));
      await key('KeyZ', 1); await step(6);
      const seen = [];
      for (let k = 0; k < 8; k++) {
        await step(6);
        const n = await ev(`__ppg.npc(${q})`);
        seen.push(n.state);
        if (k === 1 || k === 3) await shot(room + '-c-person-out-' + k);
      }
      log('person states', seen.join(','));
      expect(seen.includes('out') || seen.includes('outGone'), room + ': 던진 사람이 창밖으로 (state out)');
      for (let k = 0; k < 12; k++) { await step(10); if ((await ev(`__ppg.npc(${q}).state`)) !== 'out') break; }
      await step(3); await shot(room + '-c-person-twinkle');
      const mid = await ev(`__ppg.npc(${q})`), s5 = await st();
      log('after twinkle', JSON.stringify({ state: mid.state, ko: mid.ko, koCount: mid.koCount, visible: mid.visible }), 'counts', JSON.stringify({ ko: s5.counts.ko, personOut: s5.counts.personOut, knock: s5.counts.knock, outPerson: s5.counts.outPerson }), 'money', before.money, '→', s5.money);
      expect(mid.koCount >= 1 && (s5.counts.ko || 0) > (before.counts.ko || 0), room + ': 창밖 = 기절 계산 (ko +1)');
      expect((s5.counts.personOut || 0) === (before.counts.personOut || 0) + 1, room + ': personOut +1');
      expect((s5.counts.knock || 0) > (before.counts.knock || 0), room + ': "사람 날려 보내기"(knock) 카운트 오름');
      expect(s5.money > before.money, room + ': 돈 오름');
      const bill = await ev('[...__ppg.G.items.values()].filter((i) => i.name === "창밖으로 날려 보낸 사람").map((i) => i.count)[0] || 0');
      expect(bill >= 1, room + ': 청구서에 "창밖으로 날려 보낸 사람"');
      // 몇 초 뒤 돌아옴
      let back = null;
      for (let k = 0; k < 14; k++) { await step(30); back = await ev(`__ppg.npc(${q})`); if (back.visible && back.state !== 'outGone' && back.state !== 'out') break; }
      const inside = await ev(`(() => { const n = __ppg.G.S.npcs[${q}], b = __ppg.G.S.F.bounds; return n.pos.x > b.minX - 0.01 && n.pos.x < b.maxX + 0.01 && n.pos.z > b.minZ - 0.01 && n.pos.z < b.maxZ + 0.01; })()`);
      log('back', JSON.stringify({ state: back.state, visible: back.visible, x: back.x, z: back.z, bubble: back.bubble, stars: back.stars }), 'inside', inside);
      expect(back.visible && back.state !== 'out' && back.state !== 'outGone' && inside, room + ': 몇 초 뒤 안으로 돌아옴');
      await shot(room + '-c-person-back');
    }

    // ---------------- 보스: 발차기로는 안 나가고, 잡아 던지면 나감 (사무실 층만: 부장님)
    if (room === 'office') {
      const bq = await ev(`(() => { const L = __ppg.G.S.npcs; const i = L.findIndex((n) => (n.fighter && n.fighter.rank === 'boss') || n.vip); return i; })()`);
      if (bq >= 0) {
        const bo = await pickBay(W0, 2, 'broken');
        await faceBay(W0, bo, 2.2);
        await ev(`(() => { const S = __ppg.G.S, W = S.F.windows[${W0}], b = W.bays[${bo}], n = S.npcs[${bq}];
          const nx = W.axis === 'z' ? 0 : W.side, nz = W.axis === 'z' ? W.side : 0;
          n.standUp(true); n.state = 'idle'; n.t = 1; n.path = null; n.mental = n.mentalMax;
          n.pos.set((W.axis === 'z' ? b.x : W.at) - nx * 1.3, 0, (W.axis === 'z' ? W.at : b.z) - nz * 1.3); n.y = 0; n.place(); return true; })()`);
        await ev(`__ppg.hitNpc(${bq}, 'kick')`);
        const ss = [];
        for (let k = 0; k < 6; k++) { await step(8); ss.push((await ev(`__ppg.npc(${bq})`)).state); }
        log('boss kicked', ss.join(','));
        expect(!ss.includes('out'), room + ': 보스는 발차기로 창밖에 안 나감');
        // 잡을 수 있게 (멘탈 절반 이하) → 잡아서 던지기
        await step(40);
        await faceBay(W0, bo, 2.6);
        await ev(`(() => { const S = __ppg.G.S, W = S.F.windows[${W0}], b = W.bays[${bo}], n = S.npcs[${bq}];
          const nx = W.axis === 'z' ? 0 : W.side, nz = W.axis === 'z' ? W.side : 0;
          n.standUp(true); n.state = 'idle'; n.t = 1; n.path = null; n.mental = Math.max(1, Math.floor(n.mentalMax * 0.4)); n.koLen = 0; n.koAfter = false; n.limp = false;
          n.pos.set((W.axis === 'z' ? b.x : W.at) - nx * 1.9, 0, (W.axis === 'z' ? W.at : b.z) - nz * 1.9); n.y = 0; n.place(); return true; })()`);
        const g = await ev(`__ppg.grab.grab(${bq})`);
        await step(10);
        await key('KeyZ', 1);
        const s2b = [];
        for (let k = 0; k < 8; k++) { await step(6); s2b.push((await ev(`__ppg.npc(${bq})`)).state); }
        for (let k = 0; k < 12; k++) { await step(10); if ((await ev(`__ppg.npc(${bq}).state`)) === 'outGone') break; }
        const bs = await ev('__ppg.state()');
        log('boss after', JSON.stringify(await ev(`__ppg.npc(${bq})`)).slice(0, 300), 'fighters', JSON.stringify(bs.fighters), 'beat', bs.counts['beat:boss'] || 0);
        log('boss grabbed', g, 'states', s2b.join(','));
        expect(!g || s2b.includes('out') || s2b.includes('outGone'), room + ': 잡은 보스는 창밖으로 던질 수 있음');
      } else log('boss: none on this floor');
    }

    // ---------------- (e) 한 줄 연달아: 그리기 호출
    {
      const free = await pickBay(W0, 0);
      await faceBay(W0, Math.max(0, free), 3.2);
      await ev('__ppg.look(__ppg.P.yaw, 0.15)');
      await ev('__ppg.fx.clearShards()'); await step(20);
      const base = await ev('__ppg.render()');
      const n = await ev(`(() => { const W = __ppg.G.S.F.windows[${W0}], b = W.bays[${Math.max(0, free)}]; return __ppg.toys.breakRow({ x: b.x, y: 1, z: b.z }, 9); })()`);
      await step(3); await shot(room + '-e-row-f3');
      await step(9); await shot(room + '-e-row-f12');
      let worst = 0;
      for (let k = 0; k < 6; k++) { await step(5); const r = await ev('__ppg.render()'); worst = Math.max(worst, r.calls); }
      const fxs = await ev('__ppg.fxStats()');
      log('row', n, 'bays · calls', base.calls, '→ worst', worst, 'shards', fxs.shards);
      expect(n >= 3, room + ': 한 줄 여러 칸 (' + n + ')');
      expect(worst - base.calls <= 6, room + ': 그리기 호출 +6 이내 (' + (worst - base.calls) + ')');
    }

    // ---------------- (f) 다른 층 다녀오기 (같은 판) → 조각 없음, 새 판 → 창 새로
    if (room === 'office') {
      await ev('__ppg.enter("lobby")'); await step(3);
      const fl = await ev('__ppg.fxStats()');
      log('lobby shards', fl.shards);
      expect(fl.shards === 0, room + ': 다른 층에 유리 조각이 따라오지 않음');
      await ev('__ppg.enter("office")'); await step(3);
    }
    const errs = await ev('__ppg.errors');
    expect(errs.length === 0, room + ': 오류 없음 ' + JSON.stringify(errs).slice(0, 400));
    await ev('__ppg.quit()'); await sleep(200); await step(5);
    // 새 판
    if (room === 'office') await ev('__ppg.start("free", { floor: "office" })');
    else await ev(`(async () => { let m = __ppg.custom.cm.blankMap('office', 'm', '창 시험 2'); m = __ppg.custom.cm.validate(m); await __ppg.start('free', { map: m }); return true; })()`);
    await step(10);
    const fresh = await ev('(() => { const s = __ppg.state(); return { broken: s.toys.windows, cracks: s.toys.cracks, shards: __ppg.fxStats().shards }; })()');
    log('fresh run', JSON.stringify(fresh));
    expect(fresh.broken.every((x) => x === 0) && fresh.cracks.every((x) => x === 0) && fresh.shards === 0, room + ': 새 판 = 창 새로, 조각 없음');
    await ev('__ppg.quit()'); await sleep(200); await step(5);
  }
  const errs = await ev('__ppg.errors');
  expect(errs.length === 0, '(g) __ppg.errors 비어 있음 ' + JSON.stringify(errs).slice(0, 400));
  if (fails.length) throw new Error(fails.length + ' checks failed: ' + fails.join(' | '));
  log('ALL OK');
};
