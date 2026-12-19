// 내 맵 만들기 물건 목록(js/custom/catalog.js) 시험: 테마마다 그 테마의 모든 물건을 격자로 늘어놓은 방을 페이지 안에서
// 만들어(level.registerFloor) 자유 난동으로 들어가, 오류 · 실제 크기(w·d 안) · 한 대씩 때려 부서짐/돈 · 그리기 호출 · 새 셰이더를 본다.
//   node tools/drive.mjs tools/sc-catalog.mjs <outDir> 1280x720 [themes=office,school&n=150&hits=0&measure=1]
//   measure=1 : 크기만 재서 출력 (방은 안 만든다)
export default async ({ ev, shot, log, step }) => {
  const qs = async (k) => ev(`new URLSearchParams(location.search).get(${JSON.stringify(k)})`);
  await ev(`(async () => { for (let i = 0; i < 200 && !window.__ppg; i++) await new Promise((r) => setTimeout(r, 50)); })()`);
  await ev(`(async () => {
    window.__cat = await import('/js/custom/catalog.js');
    window.__lv = await import('/js/level.js');
    return 1;
  })()`);
  const bad = [];
  // ---- 1. 크기: makeAny 로 만들어 바운딩 크기를 w·d 와 비교
  const sizes = await ev(`__cat.ITEMS.map((it) => { try { const o = Object.assign({}, it.opts || {}); const art = {}; for (const k in o) if (!['y','tag','as','scale','noCast','hp','name','price','solid','flip'].includes(k)) art[k] = o[k];
    const p = __lv.makeAny(it.id, art); return { id: it.id, w: it.w, d: it.d, sx: p.size.x, sy: p.size.y, sz: p.size.z, mass: p.mass, price: p.price, mount: p.mount || null, brk: p.brk || null, wall: !!it.wall }; } catch (e) { return { id: it.id, err: String(e) }; } })`);
  for (const s of sizes) {
    if (s.err) { bad.push(s.id + ' ' + s.err); continue; }
    const ok = s.sx <= s.w + 0.001 && s.sz <= s.d + 0.001;
    const fit = { w: Math.ceil(s.sx * 4 - 1e-6) / 4, d: Math.ceil(s.sz * 4 - 1e-6) / 4 };
    if (!ok || fit.w < s.w - 0.3 || fit.d < s.d - 0.3) log('size', s.id, `cat ${s.w}x${s.d} real ${s.sx}x${s.sz} h ${s.sy} → ${fit.w}x${fit.d}`, ok ? 'loose' : 'BAD');
    if (!ok) bad.push(`${s.id} size ${s.sx}x${s.sz} > ${s.w}x${s.d}`);
    if (!s.price) bad.push(s.id + ' price 0');
    if (!!s.wall !== (s.mount === 'wall')) bad.push(s.id + ' wall flag ' + s.wall + ' vs mount ' + s.mount);
  }
  if (await qs('icons')) {
    // 팔레트 아이콘 한 장: 64 px 칸에 물건 이름과 함께
    await ev(`(() => {
      const cv = document.createElement('canvas'); cv.width = 1280; cv.height = 720; cv.style.cssText = 'position:fixed;left:0;top:0;z-index:99999;background:#f4f1ea';
      const c = cv.getContext('2d'); c.font = '11px sans-serif'; c.textAlign = 'center';
      __cat.ITEMS.forEach((it, i) => { const x = (i % 14) * 90 + 12, y = Math.floor(i / 14) * 104 + 12; c.fillStyle = '#fff'; c.fillRect(x, y, 72, 72); c.save(); c.translate(x + 4, y + 4); __cat.drawIcon(c, it.id, 64); c.restore(); c.fillStyle = '#333'; c.fillText(it.name, x + 36, y + 88); });
      document.body.appendChild(cv); return 1; })()`);
    await shot('icons');
    await ev(`document.querySelector('canvas[style*="99999"]').remove(), 1`);
  }
  if (await qs('measure')) { log('FITS', JSON.stringify(Object.fromEntries(sizes.filter((s) => !s.err).map((s) => [s.id, [Math.ceil(s.sx * 4 - 1e-6) / 4, Math.ceil(s.sz * 4 - 1e-6) / 4, +s.sy.toFixed(2), s.price, s.mass]])))); log('RESULT', bad.length ? 'FAIL ' + JSON.stringify(bad) : 'PASS'); return; }

  const themes = ((await qs('themes')) || (await ev('__cat.THEMES.map((t) => t.id).join(",")'))).split(',');
  const N = +((await qs('n')) || 0);
  const doHits = (await qs('hits')) !== '0';
  const out = {};
  for (const th of themes) {
    // ---- 2. 방: 테마 물건을 격자로 (N 이 있으면 목록을 되풀이해 N 개까지), 벽 물건은 북쪽 벽에
    const plan = await ev(`(() => {
      const T = __cat.THEME_BY_ID[${JSON.stringify(th)}];
      const W = 24, D = 18, list = T.items.map((id) => __cat.ITEM_BY_ID[id]);
      const floorItems = list.filter((it) => !it.wall), wallItems = list.filter((it) => it.wall);
      const want = ${N} || floorItems.length;
      const place = [], used = {}; let x = -W / 2 + 0.4, z = -D / 2 + 1.4, rowD = 0, i = 0, guard = 0;
      while (place.length < want && guard++ < 2000) {
        const it = floorItems[i++ % floorItems.length];
        if (it.max && (used[it.id] || 0) >= it.max) continue;
        used[it.id] = (used[it.id] || 0) + 1;
        if (x + it.w > W / 2 - 0.4) { x = -W / 2 + 0.4; z += rowD + 0.35; rowD = 0; }
        if (z + it.d > D / 2 - 1.6) break;
        place.push([it.id, x + it.w / 2, z + it.d / 2]);
        x += it.w + 0.3; rowD = Math.max(rowD, it.d);
      }
      let wx = -W / 2 + 0.6; const wall = [];
      for (const it of wallItems) { wall.push([it.id, wx + it.w / 2]); wx += it.w + 0.4; }
      const spec = {
        id: 'cu-test', label: 'C', name: '시험 방 · ' + T.name, sub: T.sub, size: { w: W, d: D, h: T.h || 3 },
        light: T.light, music: T.music, stepSfx: T.stepSfx, challenges: [],
        build(ctx) {
          ctx.room(Object.assign({ w: W, d: D, elevators: false }, T.roomOpts(ctx)));
          for (const [id, px, pz] of place) ctx.prop(id, px, pz, 0, Object.assign({ tag: 'cu' }, __cat.ITEM_BY_ID[id].opts || {}));
          for (const [id, px] of wall) ctx.prop(id, px, -D / 2, 0, Object.assign({ tag: 'cuw' }, __cat.ITEM_BY_ID[id].opts || {}));
          T.people.forEach((p, k) => ctx.npc(p.preset, -6 + k * 1.6, D / 2 - 0.9, { role: p.role, rank: p.rank, look: p.look, rotY: Math.PI, lines: p.lines }));
          ctx.spawn(0, D / 2 - 2, Math.PI);
        },
      };
      __lv.registerFloor(spec);
      return { n: place.length, wall: wall.length, people: T.people.length };
    })()`);
    await ev(`__ppg.start("free", { floor: "cu-test" })`);
    await step(30);
    const s0 = await ev('__ppg.state()');
    const views = [];
    for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) { await ev(`__ppg.look(${yaw}, 0.32)`); await step(1); views.push((await ev('__ppg.render()')).calls); }
    if (await qs('diag')) {
      // 종류별로 따로 그려지는 메시 수 (묶이지 않은 것: 화면 + 그림자) — 그리기 호출이 어디서 나오는지
      log(th, 'per-type draws', JSON.stringify(await ev(`(() => {
        const per = {}; const sh = __ppg.gfx.renderer.shadowMap.enabled;
        for (const r of __ppg.G.S.phys.records) { if (r.removed) continue; let n = 0; r.group.traverse((m) => { if (m.isMesh && !m.isInstancedMesh && m.visible) { let v = true; for (let q = m; q; q = q.parent) if (!q.visible) { v = false; break; } if (v) n += 1 + (sh && m.castShadow ? 1 : 0); } }); per[r.type] = (per[r.type] || 0) + n; }
        let inst = 0; __ppg.G.S.F.group.traverse((m) => { if (m.isInstancedMesh && m.visible) inst += 1 + (m.castShadow ? 1 : 0); });
        per._inst = inst; per._npc = __ppg.G.S.npcs.length;
        return Object.fromEntries(Object.entries(per).sort((a, b) => b[1] - a[1]).slice(0, 25));
      })()`)));
    }
    await ev(`__ppg.near(${JSON.stringify(await ev(`__cat.THEME_BY_ID[${JSON.stringify(th)}].items[0]`))}, 4)`).catch(() => {});
    await ev(`__ppg.look(Math.PI, 0.45)`); await step(3);
    await shot(`cat-${th}-${N || 'all'}`);
    const progs = await ev('window.__seen = new Set(__ppg.gfx.renderer.info.programs.map((p) => p.id)); __seen.size');
    const r = { plan, calls: views, max: Math.max(...views), errors: s0.errors, recs: s0.bodies && s0.bodies.records, progs };
    log(th, JSON.stringify(r));
    if (s0.errors) bad.push(th + ' build errors ' + JSON.stringify(await ev('__ppg.errors')));
    out[th] = r;
    if (!doHits) continue;
    // ---- 3. 하나씩 때리기: 종류마다 한 개씩, 부서지거나(destroyed) 돈이 오를 때까지 (최대 40대)
    const recs = await ev(`(() => { const seen = new Set(); return __ppg.G.S.phys.records.filter((r) => !r.removed && (r.tag === 'cu' || r.tag === 'cuw') && !seen.has(r.type) && seen.add(r.type)).map((r) => ({ id: r.id, type: r.type, hp: r.hp, fixed: !!r.fixed, price: r.price, brk: !!r.prop.brk })); })()`);
    const shots = !!(await qs('shots'));
    const res = [];
    for (const it of recs) {
      await ev(`__ppg.near(${it.id}, 1.8)`).catch(() => {});
      const m0 = (await ev('__ppg.state()')).money;
      let hits = 0, last = null;
      const stages = [];
      if (it.brk) await ev(`__ppg.look(__ppg.P.yaw, 0.22)`);
      while (hits < 40) {
        last = await ev(`__ppg.hit(${it.id}, ${it.brk ? 1 : 2}, 1)`); hits++; await step(it.brk ? 4 : 2);
        if (it.brk) { const st = await ev(`__ppg.G.S.phys.records[${it.id}].stage`); if (stages[stages.length - 1] !== st) { stages.push(st); if (shots && st === 2) await shot(`brk-${th}-${it.type}-2`); } }
        if (last && last.destroyed) break;
      }
      await step(it.brk ? 40 : 6);
      if (it.brk && shots) await shot(`brk-${th}-${it.type}-broken`);
      if (it.brk && !/^(0,)?1,2,3,4$/.test(stages.join(','))) bad.push(`${th}/${it.type} stages ${stages.join(',')}`);
      const m1 = (await ev('__ppg.state()')).money;
      const ok = last && last.destroyed && m1 > m0;
      res.push(`${it.type}:${ok ? 'ok' : 'BAD'}(${hits}h,+${m1 - m0}${it.brk ? ',st ' + stages.join('') : ''})`);
      if (!ok) bad.push(`${th}/${it.type} destroyed=${last && last.destroyed} money +${m1 - m0}`);
    }
    await step(30);
    const s1 = await ev('__ppg.state()');
    const progs1 = await ev('__ppg.gfx.renderer.info.programs.filter((p) => !__seen.has(p.id)).map((p) => p.name)');
    if (progs1.length) bad.push(th + ' new programs while smashing ' + JSON.stringify(progs1));
    log(th, 'hits', res.join(' '));
    log(th, 'programs', progs, 'new while smashing', JSON.stringify(progs1), 'money', s1.money, 'errors', s1.errors);
    if (s1.errors) bad.push(th + ' smash errors ' + JSON.stringify(await ev('__ppg.errors')));
    await ev(`__ppg.look(Math.PI, 0.45)`); await step(2);
    await shot(`cat-${th}-smashed`);
  }
  log('ALL', JSON.stringify(out));
  log('RESULT', bad.length ? 'FAIL ' + JSON.stringify(bad) : 'PASS');
};
