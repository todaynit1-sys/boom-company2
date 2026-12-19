// 내 맵 만들기: 자동 광고판 · 큰 창 시험
//   part=maps  (themes=office,school … 로 나눠서) 테마 × 크기(작게 · 보통 · 크게) × (빈 방 · 자동 채운 방):
//              (a) 협찬 ailab 판이 언제나 1개 · 판 수 = adCount · 창 벽 / 벽 물건(높이 포함) / 벽 앞 키 큰 물건 / 바닥 물건과 안 겹침
//              (e) 3D: 창 줄 수 · 칸 수 · 칸 너비 1.2~1.6 m · 창턱 높이 · 회식집 창 · 하늘 · '창밖으로' 도전과제
//              (f) 3D: 광고판 기록이 자리 그대로, __ppg.errors 비었음, 그리기 호출 450 이하 (자동 채운 큰 방)
//   part=play  (b) 지어낸 광고판을 때려 부숴서 돈이 오름 · (c) 협찬 판이 8~10초 뒤 다시 걸림 · (d) 예전 형식 맵(저장 칸 · 링크)이 그대로 열림 ·
//              꾸미기 평면도에 광고판 자리 표시 + 안내 줄 (스크린샷)
//   PPG_BASE=http://localhost:4262 timeout 240 node tools/drive.mjs tools/sc-custom-ads.mjs <out> 1280x720 part=maps&themes=office,school
//   PPG_BASE=http://localhost:4262 timeout 240 node tools/drive.mjs tools/sc-custom-ads.mjs <out> 1280x720 part=maps&themes=gym,pub
//   PPG_BASE=http://localhost:4262 timeout 240 node tools/drive.mjs tools/sc-custom-ads.mjs <out> 1280x720 part=play
export default async ({ ev, shot, log, sleep, step }) => {
  const fails = [];
  const expect = (c, msg) => { if (!c) { fails.push(msg); log('FAIL', msg); } else log('ok', msg); };
  await ev('(async () => { await __ppg.custom.cm.loadCatalog(); return true; })()');
  const qs = async (k) => ev(`new URLSearchParams(location.search).get(${JSON.stringify(k)})`);
  const part = (await qs('part')) || 'maps';
  const only = await qs('themes');
  const shots = (await qs('shots')) !== '0';
  await ev(`document.fonts ? Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 3000))]).then(() => true) : true`);
  // 시험 도우미 (페이지 안): 씨앗 있는 난수, 맵 만들기, 판 자리 검사
  await ev(`(() => {
    const CM = __ppg.custom.cm;
    window.__rng = (a) => () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    window.__mk = (th, sz, fill, seed) => {
      let m = CM.blankMap(th, sz, '광고 ' + th + sz + (fill ? 'f' : ''));
      if (fill) { const r = __rng(seed); for (let i = 0; i < 6; i++) CM.autoFill(m, r, {}); }
      return CM.validate(m);
    };
    // 판 자리 검사: 문제 목록
    window.__chk = (m) => {
      const cat = CM.catalog(), L = CM.adSlots(m), wins = CM.winSides(m), bad = [];
      const R = ['north', 'west', 'south', 'east'];
      const sp = L.filter((a) => a.ad === 'ailab');
      if (sp.length !== 1) bad.push('ailab ' + sp.length);
      if (L.length !== CM.adCount(m)) bad.push('count ' + L.length + '/' + CM.adCount(m));
      if (new Set(L.map((a) => a.ad)).size !== L.length) bad.push('same ad twice');
      for (const a of L) {
        if (!(a.ad === 'ailab' || CM.FAKE_ADS.includes(a.ad))) bad.push('unknown ad ' + a.ad);
        if (a.stand) {
          for (const q of m.items) { const d = cat.IB[q.t]; if (d.wall) continue; const f = CM.footprint(d, q), g = a.foot;
            if (Math.abs(f.cx - g.cx) < f.hx + g.hx - 0.02 && Math.abs(f.cz - g.cz) < f.hz + g.hz - 0.02) bad.push(a.ad + ' stand on ' + q.t); }
          if (Math.hypot(a.x - m.spawn.x, a.z - m.spawn.z) < 2.0) bad.push(a.ad + ' stand near spawn');
          continue;
        }
        if (wins.includes(a.side)) bad.push(a.ad + ' on window wall ' + a.side);
        const ns = a.side === 'north' || a.side === 'south', L2 = ns ? m.w : m.d;
        const asp = a.ad === 'ailab' ? 1672 / 941 : 1.5, half = (a.w + 0.09) / 2, top = 1.05 + a.w / asp + 0.11;
        if (Math.abs(a.a) + half > L2 / 2 + 1e-6) bad.push(a.ad + ' off the wall');
        for (const q of m.items) {
          const d = cat.IB[q.t], f = CM.footprint(d, q);
          const c = ns ? f.cx : f.cz, h2 = ns ? f.hx : f.hz;
          if (!(Math.abs(c - a.a) < h2 + half - 0.01)) continue;
          if (d.wall) {
            if (R[q.r] !== a.side) continue;
            const y = d.opts && d.opts.y != null ? d.opts.y : 1.4;
            if (y < top && y + (d.h || 0.8) > 1.05) bad.push(a.ad + ' overlaps wall ' + q.t);
          } else if ((d.h || 1) > 1.15) {
            const at = { north: -m.d / 2, south: m.d / 2, west: -m.w / 2, east: m.w / 2 }[a.side];
            const gap = ns ? Math.abs(at - f.cz) - f.hz : Math.abs(at - f.cx) - f.hx;
            if (gap < 0.5) bad.push(a.ad + ' hidden by ' + q.t);
          }
        }
        for (const b of L) if (b !== a && !b.stand && b.side === a.side && Math.abs(b.a - a.a) < half + (b.w + 0.09) / 2) bad.push('boards overlap');
      }
      return { slots: L.map((a) => ({ ad: a.ad, stand: !!a.stand, side: a.side || null, x: +a.x.toFixed(2), z: +a.z.toFixed(2) })), wins, bad };
    };
    return true;
  })()`);

  if (part === 'maps') {
    let themes = await ev('__ppg.custom.cm.catalog().THEMES.map((t) => t.id)');
    if (only) themes = themes.filter((t) => only.split(',').includes(t));
    log('themes', themes.join(','));
    // ---- (a) 자리 계산만: 테마 × 크기 × (빈 방 · 자동 채움 씨앗 6개)
    const stat = await ev(`(() => {
      const CM = __ppg.custom.cm, out = [];
      for (const th of ${JSON.stringify(themes)}) for (const sz of ['s', 'm', 'l']) for (let k = 0; k <= 6; k++) {
        const m = __mk(th, sz, k > 0, 1000 + k * 7 + sz.charCodeAt(0));
        const c = __chk(m);
        out.push({ th, sz, fill: k, items: m.items.length, stands: c.slots.filter((a) => a.stand).length, n: c.slots.length, wins: c.wins.join('+'), bad: c.bad, weight: CM.weight(m) });
      }
      return out;
    })()`);
    for (const r of stat) if (r.bad.length || r.fill <= 1) log('slots', JSON.stringify(r));
    const badRows = stat.filter((r) => r.bad.length);
    expect(badRows.length === 0, `ad slots clean in ${stat.length} maps` + (badRows.length ? ': ' + JSON.stringify(badRows.slice(0, 4)) : ''));
    const standFallback = stat.filter((r) => r.fill > 0 && r.stands > (r.sz === 'l' ? 1 : 0));
    log('autoFill maps falling back to a stand board:', standFallback.length, JSON.stringify(standFallback.map((r) => r.th + r.sz + r.fill)));
    expect(standFallback.length === 0, 'autoFill maps always find wall room for the wall boards');

    // ---- (e)(f) 3D: 빈 방 · 자동 채운 방, 크기 셋
    for (const th of themes) for (const sz of ['s', 'm', 'l']) for (const fill of [false, true]) {
      const id = `${th}-${sz}${fill ? '-fill' : ''}`;
      const info = await ev(`(async () => {
        const CM = __ppg.custom.cm, m = __mk(${JSON.stringify(th)}, ${JSON.stringify(sz)}, ${fill}, 77);
        const slots = CM.adSlots(m), wins = CM.winSides(m);
        await __ppg.start('free', { map: m });
        const S = __ppg.G.S, F = S.F;
        const recs = S.phys.records.filter((r) => r.type === 'adBoard' && !r.removed).map((r) => ({ id: r.id, ad: r.sp.opts.ad, x: r.body.position.x, z: r.body.position.z, y: r.body.position.y, hp: r.hpMax, stand: !!r.prop.stand }));
        const miss = slots.filter((a) => !recs.some((r) => r.ad === a.ad && Math.hypot(r.x - a.x, r.z - a.z) < 0.45)).map((a) => a.ad);
        const win = F.windows.map((W) => ({ axis: W.axis, at: +W.at.toFixed(2), bays: W.bays.length, bw: +((W.to - W.from) / W.bays.length).toFixed(2), y0: W.y0, y1: +W.y1.toFixed(2) }));
        return { w: m.w, d: m.d, items: m.items.length, wins, slots: slots.length, recs: recs.length, ads: recs.map((r) => r.ad + (r.stand ? '(stand)' : '')), hp: recs.map((r) => r.hp), miss, win, outZones: F.outZones.length, sky: !!F.skyMesh, skyT: F.sky, ch: (F.spec.challenges || []).map((c) => c.kind) };
      })()`);
      await step(12);
      const calls = [];
      for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) { await ev(`__ppg.look(${yaw}, 0.32)`); await step(1); calls.push((await ev('__ppg.render()')).calls); }
      const errs = await ev('__ppg.errors.length');
      log(id, JSON.stringify(Object.assign({}, info, { calls })));
      expect(info.recs === info.slots && info.miss.length === 0 && info.ads.filter((a) => a.startsWith('ailab')).length === 1, `${id}: ${info.recs} ad boards where planned (${info.ads.join(', ')})`);
      expect(info.hp.every((h) => h >= 10 && h <= 20), `${id}: ad hp 10~20`);
      expect(info.win.length === info.wins.length && info.win.length >= 1 && info.outZones >= info.win.length && info.sky, `${id}: ${info.win.length} window rows (${info.wins.join('+')}) + out zones + sky`);
      expect(info.win.every((W) => W.bw >= 1.2 && W.bw <= 1.6 && W.y0 <= 0.5 && W.y1 - W.y0 >= 2.0), `${id}: big panes ${JSON.stringify(info.win.map((W) => W.bays + '×' + W.bw + 'm ' + W.y0 + '~' + W.y1))}`);
      if (th === 'pub') expect(info.skyT === 'night', `${id}: pub storefront looks out on a night street (${info.skyT})`);
      if (fill) expect(info.ch.includes('out'), `${id}: '창밖으로' challenge (${info.ch.join(',')})`);
      if (fill && sz === 'l') expect(Math.max(...calls) <= 450, `${id}: draw calls ${Math.max(...calls)} <= 450`);
      expect(errs === 0, `${id}: no errors`);
      if (shots && (sz === 'm' || sz === 'l')) {
        // 협찬 판을 바라보며 한 장 (주인공은 판 앞 3.2 m)
        await ev(`(() => { const r = __ppg.G.S.phys.records.find((q) => q.type === 'adBoard' && q.sp.opts.ad === 'ailab'); const qq = r.body.quaternion, nx = 2 * (qq.x * qq.z + qq.w * qq.y), nz = 1 - 2 * (qq.x * qq.x + qq.y * qq.y);
          __ppg.near(r.id, 3.2, [nx, nz]); __ppg.look(Math.atan2(-nx, -nz), 0.12); return true; })()`);
        await step(3);
        await shot(`ad-${id}`);
        // 창 쪽으로 한 장
        await ev(`(() => { const W = __ppg.G.S.F.windows[0]; const a = W.axis === 'z' ? [0, W.at - W.side * 4] : [W.at - W.side * 4, 0]; __ppg.tp(a[0], a[1]); __ppg.look(W.axis === 'z' ? (W.side < 0 ? Math.PI : 0) : (W.side < 0 ? -Math.PI / 2 : Math.PI / 2), 0.15); return true; })()`);
        await step(3);
        await shot(`win-${id}`);
      }
      await ev('__ppg.quit()'); await sleep(150); await step(3);
    }
  }

  if (part === 'play') {
    // ---- (b) 지어낸 광고판 부수기 → 돈 · (c) 협찬 판 다시 걸림
    await ev(`(async () => { const m = __mk('office', 'm', true, 5); window.__m = m; await __ppg.start('free', { map: m }); return true; })()`);
    await step(20);
    const L = await ev(`__ppg.G.S.phys.records.filter((r) => r.type === 'adBoard' && !r.removed).map((r) => { const q = r.body.quaternion; return { id: r.id, ad: r.sp.opts.ad, hp: r.hp, hpMax: r.hpMax, nx: 2 * (q.x * q.z + q.w * q.y), nz: 1 - 2 * (q.x * q.x + q.y * q.y) }; })`);
    log('boards', JSON.stringify(L));
    const fake = L.find((b) => b.ad !== 'ailab'), sp = L.find((b) => b.ad === 'ailab');
    expect(!!fake && !!sp, 'office m: sponsor + made-up board');
    const face = async (b, dist, pitch = 0.08) => { await ev(`__ppg.near(${b.id}, ${dist}, [${b.nx}, ${b.nz}])`); await ev(`__ppg.look(Math.atan2(${-b.nx}, ${-b.nz}), ${pitch})`); await step(3); };
    await face(fake, 1.0);
    await shot('play-0-fake');
    const m0 = (await ev('__ppg.state()')).money;
    let n = 0, r = null;
    for (; n < 40; n++) { r = await ev(`__ppg.hit(${fake.id}, 1, 0.3)`); await step(2); if (r.destroyed) break; }
    await step(30);
    const m1 = (await ev('__ppg.state()')).money;
    const items = await ev('[...__ppg.G.items.values()].map(i => i.name + ":" + i.count)');
    log('fake break', JSON.stringify({ hits: n + 1, hpMax: fake.hpMax, money: m1 - m0, items }));
    expect(r && r.destroyed && n + 1 === fake.hpMax, `made-up board broke after ${n + 1} hits (hp ${fake.hpMax})`);
    expect(m1 - m0 >= 60000 && items.some((s) => s.startsWith('광고판:')), `money +${m1 - m0}, bill has 광고판`);
    await shot('play-1-fake-broken');
    // 협찬 판
    await face(sp, 1.4);
    const qr = await ev(`(() => { const e = document.getElementById('adqr'); return !!e && !e.hidden; })()`);
    expect(qr, 'QR card shows in front of the sponsor board in a custom room');
    await shot('play-2-sponsor');
    await ev(`(() => { const r = __ppg.G.S.phys.records[${sp.id}]; for (let i = 0; i < 40 && !r.destroyed; i++) __ppg.hit(${sp.id}, 1, 0.3); return r.destroyed; })()`);
    const t0 = await ev('__ppg.G.rtime');
    await step(4);
    let rs = await ev(`__ppg.G.S.phys.records[${sp.id}].destroyed`), w = 0;
    expect(rs, 'sponsor board broken');
    while (rs && w < 900) { await step(30, 30); w += 30; rs = await ev(`__ppg.G.S.phys.records[${sp.id}].destroyed`); }
    const dt = (await ev('__ppg.G.rtime')) - t0;
    await step(40, 20);
    const back = await ev(`(() => { const r = __ppg.G.S.phys.records[${sp.id}], p = r.prop.parts; return { destroyed: r.destroyed, hp: r.hp, hpMax: r.hpMax, respawns: r.respawns || 0, panel: p.pivot.visible }; })()`);
    log('sponsor respawn', JSON.stringify({ after: +dt.toFixed(2), back }));
    expect(!back.destroyed && dt >= 7.9 && dt <= 10.6 && back.respawns === 1 && back.panel && back.hp === back.hpMax, `sponsor board re-posted after ${dt.toFixed(1)} s`);
    const fakeNow = await ev(`__ppg.G.S.phys.records[${fake.id}].destroyed`);
    expect(fakeNow, 'made-up board stays broken');
    await face(sp, 2.6); await shot('play-3-sponsor-back');
    // 창: 던진 물건이 유리를 깨고 나간다 (동쪽 창 줄도)
    const outRes = await ev(`(() => {
      const S = __ppg.G.S, res = [];
      for (const W of S.F.windows) {
        const bay = W.bays[Math.floor(W.bays.length / 2)];
        const r = S.phys.records.find((q) => !q.removed && !q.fixed && !q.out && !q.held && ['box', 'trashcan', 'chair', 'plant', 'cone', 'laptop', 'monitor'].includes(q.type) && !res.some((x) => x.id === q.id));
        if (!r) continue;
        const b = r.body, inside = -W.side * 1.2;
        if (W.axis === 'z') b.position.set(bay.x, (W.y0 + W.y1) / 2, W.at + inside); else b.position.set(W.at + inside, (W.y0 + W.y1) / 2, bay.z);
        b.velocity.set(W.axis === 'x' ? W.side * 14 : 0, 2, W.axis === 'z' ? W.side * 14 : 0); b.wakeUp(); r.energized = S.phys.time + 3;
        res.push({ id: r.id, W: S.F.windows.indexOf(W) });
      }
      window.__outs = res; return res;
    })()`);
    await step(40);
    const outAfter = await ev(`window.__outs.map((o) => ({ out: !!__ppg.G.S.phys.records[o.id].out, broken: __ppg.G.S.F.windows[o.W].bays.filter((b) => !b.intact).length }))`);
    log('window throws', JSON.stringify(outRes), JSON.stringify(outAfter));
    expect(outAfter.length === 2 && outAfter.every((o) => o.out && o.broken >= 1), 'office m: things thrown at both window walls break the glass and go out');
    await ev(`(() => { const W = __ppg.G.S.F.windows[0]; __ppg.tp(0, W.at - W.side * 3.5); __ppg.look(Math.PI, 0.1); return true; })()`);
    await step(3); await shot('play-4-broken-window');
    expect((await ev('__ppg.errors.length')) === 0, 'no errors after breaking');
    await ev('__ppg.quit()'); await sleep(200); await step(3);

    // ---- (d) 예전 형식 맵: 광고 정보 없는 v1 (저장 칸 · 링크). 동쪽 벽(지금은 창)에 붙였던 벽 물건도 있다
    const old = { v: 1, name: '예전 맵', theme: 'office', w: 16, d: 12,
      items: [{ t: 'desk', x: -3, z: -2, r: 0 }, { t: 'chair', x: -3, z: -1.25, r: 2 }, { t: 'printer', x: 3, z: 2, r: 0 }, { t: 'exitSign', x: 8, z: 0, r: 3 }, { t: 'hydrantBox', x: -8, z: 1, r: 1 }, { t: 'cctv', x: 0, z: 6, r: 2 }],
      people: [{ p: 'boss', x: 2, z: -1, r: 0, role: 'boss', name: '' }], spawn: { x: 0, z: 4.5, r: 3.14 } };
    const od = await ev(`(async () => {
      const CM = __ppg.custom.cm, raw = ${JSON.stringify(old)};
      localStorage.setItem('ppg.maps', JSON.stringify([raw, null, null]));
      const slot = CM.loadSlots()[0];
      const code = await CM.encodeMap(raw), viaLink = await CM.decodeMap(code);
      const keys = Object.keys(slot).sort().join(',');
      await __ppg.start('free', { map: viaLink });
      const ads = __ppg.G.S.phys.records.filter((r) => r.type === 'adBoard').map((r) => r.sp.opts.ad);
      return { keys, items: slot.items.length, linkItems: viaLink.items.length, same: JSON.stringify(slot) === JSON.stringify(viaLink), wall: slot.items.filter((q) => CM.catalog().IB[q.t].wall).map((q) => q.t + '@' + q.x + ',' + q.z + ',' + q.r), ads, floor: __ppg.state().floor };
    })()`);
    await step(10);
    log('old map', JSON.stringify(od));
    expect(od.keys === 'd,items,name,people,spawn,theme,v,w' && od.same && od.items >= 5 && od.floor === 'custom' && od.ads.includes('ailab'), 'old-format map (slot + link) opens with ad boards, no new fields saved');
    expect((await ev('__ppg.errors.length')) === 0, 'old map: no errors');
    await ev('__ppg.quit()'); await sleep(200); await step(3);
    await ev('localStorage.removeItem("ppg.maps"); true');

    // ---- 꾸미기 평면도: 광고판 자리 + 안내 줄
    for (const [th, sz] of [['school', 'm'], ['pub', 'l']]) {
      await ev(`(async () => { await __ppg.custom.open({ link: __mk(${JSON.stringify(th)}, ${JSON.stringify(sz)}, true, 9) }); return true; })()`);
      await sleep(300);
      await ev(`(() => { const b = document.querySelector('.ce-lk-edit'); if (b) b.click(); return !!b; })()`);
      await sleep(500);
      const note = await ev(`(() => { const e = document.querySelector('.ce-adnote'); return e ? { t: e.textContent, vis: !!(e.offsetWidth && e.offsetHeight) } : null; })()`);
      log('editor note', th, JSON.stringify(note));
      expect(note && note.vis && /광고판 \d개는 자동으로 걸려요/.test(note.t), `${th}: editor shows "${note && note.t}"`);
      await shot(`editor-${th}-${sz}`);
      await ev('(() => { const E = __ppg.custom.ed(); if (E) E.close(); return true; })()');
      await sleep(200);
    }
    expect((await ev('__ppg.errors.length')) === 0, 'editor: no errors');
  }
  log(fails.length ? `FAILED ${fails.length}: ${fails.join(' | ')}` : 'ALL OK');
  if (fails.length) throw new Error(fails.length + ' checks failed');
};
