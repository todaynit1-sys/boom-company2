// 내 맵 만들기 (js/custom/map.js · editor.js): 첫 화면 카드 → 꾸미기 → 실제 클릭(터치)으로 놓기 · 돌리기 · 옮기기 · 지우기 ·
// 사람 역할 · 이름 · 되돌리기 · 자동 채우기 → 저장 → 새로 고침해도 남음 → 링크 → 그 링크로 열면 같은 맵 → 망가진 / 이상한 링크 →
// 해 보기(3D: 물건이 그 자리에, 부서지고 돈이 오름) → 멈춤 [꾸미기로 돌아가기] → 1분 난동 끝 청구서(맵 이름, 기록 안 섞임) →
// 청구서 [꾸미기로 돌아가기]. 터치판 · 세로 화면은 짧게(놓기 · 옮기기 · 채우기 · 해 보기 · 돌아가기 + 스크린샷).
//   PC:   PPG_BASE=http://localhost:4262 timeout 240 node tools/drive.mjs tools/sc-custom.mjs <out> 1280x720
//   터치: PPG_BASE=http://localhost:4262 timeout 240 node tools/drive.mjs tools/sc-custom.mjs <out> 844x390 touch=1
//   세로: PPG_BASE=http://localhost:4262 timeout 240 node tools/drive.mjs tools/sc-custom.mjs <out> 390x844 touch=1
//   PC 전체는 240초를 넘으니 나눠서: only=edit (꾸미기 · 저장 · 링크) / only=play (자동 채운 회사 방으로 해 보기 · 1분 난동 · 청구서)
import { makeInput } from './inp.mjs';
export default async ({ ev, shot, log, sleep, send, step, W, H }) => {
  const I = makeInput({ send, ev, sleep });
  const fails = [];
  const expect = (c, msg) => { if (!c) { fails.push(msg); log('FAIL', msg); } else log('ok', msg); };
  const touch = await ev('document.documentElement.classList.contains("touch")');
  const full = !touch && W >= H;
  const only = await ev('new URLSearchParams(location.search).get("only")');
  const BASE = (process.env.PPG_BASE || 'http://localhost:4260').replace(/\/$/, '');
  const ED = (expr) => ev(`(() => { const E = __ppg.custom.ed(); return ${expr}; })()`);
  const st = () => ED('E ? E.state() : null');
  const scr = (x, z) => ED(`E.toScreen(${x}, ${z})`);
  // 누르기: 터치판은 touch 이벤트, 아니면 마우스
  const tap = async (p) => {
    if (touch) { await I.touch('touchStart', [{ x: p.x, y: p.y, id: 1 }]); await sleep(30); await I.touch('touchEnd', []); }
    else await I.click(p.x, p.y);
    await sleep(60);
  };
  const tapSel = async (sel) => { await ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (e && e.scrollIntoView) e.scrollIntoView({ block: 'nearest', inline: 'nearest' }); return true; })()`); const r = await I.rect(sel); if (!r) throw new Error('not visible: ' + sel); await tap(r); return r; };
  const dragTo = async (a, b) => {
    if (touch) {
      await I.touch('touchStart', [{ x: a.x, y: a.y, id: 1 }]);
      for (let i = 1; i <= 8; i++) { await I.touch('touchMove', [{ x: a.x + (b.x - a.x) * i / 8, y: a.y + (b.y - a.y) * i / 8, id: 1 }]); await sleep(16); }
      await I.touch('touchEnd', []);
    } else await I.drag(a.x, a.y, b.x, b.y, 10);
    await sleep(80);
  };
  const waitOpen = (n) => I.waitFor(`(() => { const E = __ppg.custom.ed(); return E && E.state().open && E.state().step === ${n} && (${n} === 1 || E.state().view.s > 4); })()`, 15000);
  const btnByText = async (scope, text) => {
    const sel = await ev(`(() => { const L = [...document.querySelectorAll(${JSON.stringify(scope)})].filter((b) => b.textContent.trim() === ${JSON.stringify(text)} && !b.closest('[hidden]')); if (!L.length) return null; L[0].setAttribute('data-t', 'x' + Math.random().toString(36).slice(2)); return '[data-t="' + L[0].getAttribute('data-t') + '"]'; })()`);
    if (!sel) throw new Error('no button: ' + text);
    return sel;
  };
  const clickText = async (scope, text) => tapSel(await btnByText(scope, text));

  await I.waitFor('!document.getElementById("title").hidden && document.getElementById("boot").hidden', 20000);
  await ev('localStorage.removeItem("ppg.maps"); true');
  const save0 = await ev('localStorage.getItem("ppg.save")');
  let s, saved = null, link = null;
  if (only === 'play') {
    // (꾸미기 부분 건너뛰기: 보통 크기 회사 방을 자동으로 채워 바로 2단계로)
    await tapSel('#t-custom');
    await waitOpen(1);
    await tapSel('.ce-seg [data-size="m"]');
    await tapSel('.ce-next');
    await waitOpen(2);
    s = await st();
    expect(s.map.items.length >= 15, 'only=play: auto-filled room ' + s.map.items.length);
  } else {

  // ------------------------------------------------ 첫 화면 카드 → 꾸미기 1단계
  expect(!!(await I.rect('#t-custom')), 'title card "내 맵 만들기" visible');
  await shot('cu-0-title');
  await tapSel('#t-custom');
  await waitOpen(1);
  expect(await ev('document.getElementById("title").hidden'), 'title hidden while editing');
  const themes = await ev('[...document.querySelectorAll(".ce-th")].map((b) => b.dataset.theme)');
  log('themes', themes.join(','));
  expect(themes.length >= 2, 'at least two themes: ' + themes.length);
  // 다른 테마를 눌렀다가 첫 테마로
  await tapSel(`.ce-th[data-theme="${themes[1]}"]`);
  expect((await st()).map.theme === themes[1], 'theme picked: ' + themes[1]);
  await tapSel(`.ce-th[data-theme="${themes[0]}"]`);
  expect((await st()).map.theme === themes[0], 'theme picked back: ' + themes[0]);
  await tapSel('.ce-seg [data-size="m"]');
  // 맵 이름 (꺾쇠는 빠진다)
  await ev('document.querySelector(".ce-name").value = ""; true');
  await tapSel('.ce-name');
  await send('Input.insertText', { text: '우리<b>사무실' });
  await I.tap('Enter');
  await sleep(50);
  log('name', (await st()).map.name);
  await shot('cu-1-step1');
  await tapSel('.ce-next-empty');
  await waitOpen(2);
  s = await st();
  expect(s.map.items.length === 0 && s.map.name.indexOf('<') < 0 && s.map.name.length > 0, `step 2, empty room, name "${s.map.name}"`);

  // ------------------------------------------------ 실제 클릭으로 물건 · 사람 놓기
  await tapSel('.ce-tab[data-tab="가구"]');
  await tapSel('.ce-it[data-tool="item:desk"]');
  await tap(await scr(-3, -2));
  await tap(await scr(2, -2));
  await tapSel('.ce-it[data-tool="item:chair"]');
  await tap(await scr(-3, -0.75));
  s = await st();
  expect(s.map.items.length === 3 && s.map.items[0].t === 'desk' && s.map.items[0].x === -3 && s.map.items[0].z === -2, 'placed 2 desks + chair by clicking: ' + JSON.stringify(s.map.items));
  // 겹치는 곳에는 안 놓인다
  await tapSel('.ce-it[data-tool="item:desk"]');
  await tap(await scr(-1.9, -2)); // (옆 책상과 반쯤 겹치는 곳 — 책상 자체를 누르면 고르기가 된다)
  expect((await st()).map.items.length === 3 && !(await st()).sel, 'overlap refused');
  await tapSel('.ce-it[data-tool="item:desk"]'); // (도구 끄기)
  expect((await st()).tool === null, 'tool toggled off');
  await tapSel('.ce-tab[data-tab="사람"]');
  const bossI = await ED('E.state() && __ppg.custom.cm.catalog().TB[E.state().map.theme].people.findIndex((p) => p.role === "boss")');
  await tapSel('.ce-it[data-tool="person:0"]');
  await tap(await scr(0, 1));
  if (bossI >= 0) { await tapSel(`.ce-it[data-tool="person:${bossI}"]`); await tap(await scr(4, 1)); }
  await tapSel('.ce-it[aria-pressed="true"]'); // 끄기
  s = await st();
  expect(s.map.people.length === (bossI >= 0 ? 2 : 1) && (bossI < 0 || s.map.people[1].role === 'boss'), 'people placed: ' + JSON.stringify(s.map.people));

  // ------------------------------------------------ 고르기 → 돌리기 · 옮기기 · 지우기
  await tap(await scr(-3, -2));
  s = await st();
  expect(s.sel && s.sel.kind === 'item' && s.sel.i === 0, 'tap selects the desk: ' + JSON.stringify(s.sel));
  await clickText('.ce-sel .btn', '돌리기');
  s = await st();
  expect(s.map.items[0].r === 1, 'rotated: r=' + s.map.items[0].r);
  await dragTo(await scr(-3, -2), await scr(-5, 2.5));
  s = await st();
  expect(s.map.items[0].x !== -3 && s.map.items[0].z > 1, `dragged to (${s.map.items[0].x}, ${s.map.items[0].z})`);
  await tap(await scr(2, -2));
  expect((await st()).sel && (await st()).sel.i === 1, 'second desk selected');
  await clickText('.ce-sel .btn', '지우기');
  s = await st();
  expect(s.map.items.length === 2 && !s.map.items.some((q) => q.x === 2 && q.z === -2), 'deleted: ' + s.map.items.length);
  // 사람: 역할 · 이름
  await tap(await scr(0, 1));
  s = await st();
  expect(s.sel && s.sel.kind === 'person', 'person selected');
  await tapSel('.ce-roles [data-role="mid"]');
  await tapSel('.ce-pname');
  await send('Input.insertText', { text: '박팀장' });
  await I.tap('Enter');
  await sleep(50);
  s = await st();
  expect(s.map.people[0].role === 'mid' && s.map.people[0].name === '박팀장', 'role + name: ' + JSON.stringify(s.map.people[0]));
  await shot('cu-2-placed');
  // 되돌리기 (이름 지우기 → 다시)
  const u0 = s.undo;
  await clickText('.ce-tools .btn', '되돌리기');
  s = await st();
  expect(s.undo === u0 - 1 && s.map.people[0].name === '', 'undo removed the name');
  // 자동으로 채우기
  await clickText('.ce-tools .btn', '자동으로 채우기');
  s = await st();
  expect(s.map.items.length >= 15 && s.map.people.length >= 3, `auto-fill: ${s.map.items.length} items, ${s.map.people.length} people`);
  const cnt = await ev('document.querySelector(".ce-count").textContent');
  expect(/물건 \d+\/150 · 사람 \d+\/12/.test(cnt), 'counter: ' + cnt);
  // 한 번 더 고르기 → 도구 판 (사람)
  await tap(await scr(s.map.people[0].x, s.map.people[0].z));
  await sleep(120);
  await shot(touch ? (H > W ? 'cu-3-editor-portrait' : 'cu-3-editor-touch') : 'cu-3-editor-pc');
  await tap(await scr(s.map.people[0].x, s.map.people[0].z)); // (그대로)

  if (full) {
    // ------------------------------------------------ 저장 → 새로 고침해도 남음
    await clickText('.ce-play .btn', '저장');
    await I.waitFor('!document.querySelector(".ce-modal").hidden');
    await tapSel('.ce-mbody .ce-slot[data-slot="0"]');
    await sleep(80);
    saved = await ev('JSON.stringify(JSON.parse(localStorage.getItem("ppg.maps"))[0])');
    s = await st();
    expect(!!saved && s.slot === 0 && !s.dirty && JSON.stringify(s.map) === saved, 'saved to slot 1');
    // ------------------------------------------------ 링크
    await clickText('.ce-play .btn', '링크 복사');
    await I.waitFor('document.querySelector(".ce-linkbox") && document.querySelector(".ce-linkbox").value.length > 10');
    link = await ev('document.querySelector(".ce-linkbox").value');
    log('link length', link.length);
    expect(/#m=z[A-Za-z0-9_-]+$/.test(link) && link.length < 6000, 'link made (deflate): ' + link.slice(0, 60) + '…');
    await shot('cu-4-link');
    await clickText('.ce-mbtns .btn', '닫기');

    await send('Page.navigate', { url: `${BASE}/?n=1#debug` });
    await sleep(800);
    await I.waitFor('!!window.__ppg && !document.getElementById("title").hidden && document.getElementById("boot").hidden', 30000);
    const kept = await ev('localStorage.getItem("ppg.maps")');
    expect(!!kept && JSON.stringify(JSON.parse(kept)[0]) === saved, 'slot survives reload');
    await tapSel('#t-custom');
    await waitOpen(1);
    expect(await ev('document.querySelector(".ce-slot[data-slot=\\"0\\"] b").textContent') === JSON.parse(saved).name, 'slot 1 listed with its name');
    await tapSel('.ce-slot[data-slot="0"]');
    await waitOpen(2);
    expect(JSON.stringify((await st()).map) === saved, 'slot 1 loads the same map');

    // ------------------------------------------------ 링크로 열기 → 같은 맵, 바로 저장하지 않음
    const code = link.split('#m=')[1];
    await ev('localStorage.removeItem("ppg.maps"); true');
    await send('Page.navigate', { url: `${BASE}/?n=2#debug&m=${code}` });
    await sleep(800);
    await I.waitFor('!!window.__ppg && __ppg.custom.ed() && __ppg.custom.ed().state().modal === "친구가 보낸 맵"', 30000);
    expect(!/m=/.test(await ev('location.hash')), 'hash code dropped: ' + (await ev('location.hash')));
    expect(await ev('localStorage.getItem("ppg.maps")') === null, 'link map not saved by itself');
    await shot('cu-5-link-open');
    await clickText('.ce-mbtns .btn', '꾸미기에서 보기');
    await waitOpen(2);
    expect(JSON.stringify((await st()).map) === saved, 'link opens the same map');
    // 내 칸에 저장 (링크 창에서)
    await send('Page.navigate', { url: `${BASE}/?n=3#debug&m=${code}` });
    await sleep(800);
    await I.waitFor('!!window.__ppg && __ppg.custom.ed() && __ppg.custom.ed().state().modal === "친구가 보낸 맵"', 30000);
    await clickText('.ce-mbtns .btn', '내 칸에 저장');
    await tapSel('.ce-mbody .ce-slot[data-slot="2"]');
    await sleep(80);
    const s3 = await ev('JSON.parse(localStorage.getItem("ppg.maps"))[2]');
    expect(!!s3 && JSON.stringify(s3) === saved, 'link map saved into slot 3 on request');

    // ------------------------------------------------ 망가진 링크 · 이상한 값
    await send('Page.navigate', { url: `${BASE}/?n=4#debug&m=zGARBAGE___` });
    await sleep(800);
    await I.waitFor('!!window.__ppg && document.getElementById("boot").hidden', 30000);
    await sleep(400);
    expect(await ev('__ppg.errors.length') === 0, 'broken link: no errors');
    const toastTxt = await ev('document.getElementById("toast").textContent');
    log('toast', toastTxt);
    const weird = await ev(`(async () => {
      const cm = __ppg.custom.cm; await cm.loadCatalog();
      const raw = { v: 1, name: '<img src=x onerror=alert(1)>', theme: 'nope', w: 1e9, d: -3,
        items: [...Array(1000)].map((_, i) => ({ t: i % 5 ? 'desk' : 'unknownThing', x: (i % 9) * 2 - 8, z: i % 4 === 0 ? 1e9 : ((i / 9) | 0) % 10 - 5, r: 7 })),
        people: [{ p: 'boss', x: 0, z: 0, role: 'boss' }, { p: 'boss', x: 2, z: 2, role: 'boss' }, { p: 'alien', x: 1, z: 1 }, { p: 'workerM1', x: NaN, z: 0 }],
        spawn: { x: 'a', z: 1e9, r: 'q' } };
      const v = cm.validate(raw);
      const code = await cm.encodeMap(raw); // 검사 없이 줄인 (나쁜 사람이 만든) 링크
      return { name: v.name, theme: v.theme, w: v.w, d: v.d, n: v.items.length, bad: v.items.filter((q) => q.t !== 'desk' || Math.abs(q.z) > v.d / 2).length, bosses: v.people.filter((p) => p.role === 'boss').length, people: v.people.length, spawn: v.spawn, code };
    })()`);
    log('weird', JSON.stringify(Object.assign({}, weird, { code: weird.code.length })));
    expect(weird.name.indexOf('<') < 0 && weird.theme === themes[0] && weird.w === 24 && weird.d === 8 && weird.n <= 150 && weird.bad === 0 && weird.bosses <= 1 && weird.people <= 2 && Number.isFinite(weird.spawn.x), 'weird values filtered');
    await send('Page.navigate', { url: `${BASE}/?n=5#debug&m=${weird.code}` });
    await sleep(800);
    await I.waitFor('!!window.__ppg && __ppg.custom.ed() && __ppg.custom.ed().state().modal === "친구가 보낸 맵"', 30000);
    const mt = await ev('document.querySelector(".ce-mcard p").textContent');
    expect(mt.indexOf('<') < 0 && await ev('document.querySelectorAll("#cedit img").length') === 0, 'hostile link shown as text only: ' + mt);
    await clickText('.ce-mbtns .btn', '꾸미기에서 보기');
    await waitOpen(2);
    s = await st();
    expect(s.map.items.length <= 150 && s.map.items.length > 0, 'hostile link map loads safely: ' + s.map.items.length + ' items');
    expect(await ev('__ppg.errors.length') === 0, 'no errors after hostile link');
    // 저장해 둔 맵으로 돌아간다 (새로 고쳐서)
    await ev(`localStorage.setItem("ppg.maps", JSON.stringify([${saved}, null, null])); true`);
    await send('Page.navigate', { url: `${BASE}/?n=9#debug` });
    await sleep(800);
    await I.waitFor('!!window.__ppg && !document.getElementById("title").hidden && document.getElementById("boot").hidden', 30000);
    await tapSel('#t-custom');
    await waitOpen(1);
    await tapSel('.ce-slot[data-slot="0"]');
    await waitOpen(2);
  }
  } // (only !== 'play')
  if (only === 'edit') {
    const errs0 = await ev('__ppg.errors.length');
    expect(errs0 === 0, '__ppg.errors empty: ' + errs0);
    log(fails.length ? `FAILED ${fails.length}: ${fails.join(' | ')}` : 'ALL OK');
    if (fails.length) throw new Error(fails.length + ' checks failed');
    return;
  }

  // ------------------------------------------------ 해 보기 (자유 난동): 3D 에 그 자리, 부서지고 돈이 오름
  // (only=play: 자동 채운 맵은 아직 검사 전 — 해 보기가 검사한 모양으로 바꾸므로 그 모양과 견준다. 시작 방향 π → 3.14)
  const map = only === 'play' ? await ev('__ppg.custom.cm.validate(__ppg.custom.ed().state().map)') : (await st()).map;
  await ev('__ppg.fast = true; true');
  await clickText('.ce-play .btn', '해 보기 — 자유 난동');
  await I.waitFor('__ppg.state().floor === "custom" && __ppg.state().scene === "free"', 20000);
  s = await step(20);
  expect(s.mode === 'free' && s.floor === 'custom' && !(await ED('E.state().open')), 'free play on the custom floor');
  const where = await ev(`(() => {
    const cm = __ppg.custom.cm, cat = cm.catalog(), m = __ppg.custom.map;
    const R = __ppg.G.S.phys.records.filter((r) => !r.removed);
    let ok = 0, tot = 0; const miss = [];
    for (const it of m.items) { const d = cat.IB[it.t]; if (d.wall) continue; tot++;
      const f = cm.footprint(d, it);
      const r = R.find((q) => q.type === it.t && Math.hypot(q.body.position.x - f.cx, q.body.position.z - f.cz) < 0.35);
      if (r) ok++; else miss.push(it.t + '@' + it.x + ',' + it.z); }
    return { ok, tot, miss: miss.slice(0, 8), npcs: __ppg.G.S.npcs.length, people: m.people.length, records: R.length, size: [__ppg.G.S.F.bounds.maxX * 2, __ppg.G.S.F.bounds.maxZ * 2], spawn: [__ppg.P.pos.x, __ppg.P.pos.z] };
  })()`);
  log('3D', JSON.stringify(where));
  expect(where.tot > 0 && where.ok / where.tot >= 0.85, `items stand where they were put: ${where.ok}/${where.tot}`);
  expect(where.npcs === where.people && where.size[0] === map.w && where.size[1] === map.d, 'people + room size match');
  expect(Math.abs(where.spawn[0] - map.spawn.x) < 0.6 && Math.abs(where.spawn[1] - map.spawn.z) < 0.6, 'player starts on the start mark');
  // 그리기 호출 ↔ 꾸미기 화면 무게 어림 (네 방향 최대)
  const calls = [];
  for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) { await ev(`__ppg.look(${yaw}, 0.32)`); await step(1); calls.push((await ev('__ppg.render()')).calls); }
  log('draw calls', JSON.stringify({ calls, max: Math.max(...calls), weight: await ev('__ppg.custom.cm.weight(__ppg.custom.map)'), budget: await ev('__ppg.custom.cm.budget()') }));
  // 창: 창 달린 테마(회사)면 창 줄 + 밖으로 존이 있고, 창 쪽으로 세게 날린 물건은 유리를 깨고 '밖으로' 나간다 (기존 층과 같은 toys 경로)
  const win = await ev(`(() => { const F = __ppg.G.S.F; return { windows: F.windows.map((W) => ({ axis: W.axis, at: W.at, side: W.side, bays: W.bays.length, y0: W.y0, y1: W.y1 })), outZones: F.outZones.length }; })()`);
  log('windows', JSON.stringify(win));
  expect(win.windows.length >= 1 && win.outZones >= 1, 'custom office room has a window row + out zone');
  const outRes = await ev(`(() => {
    const S = __ppg.G.S, W = S.F.windows[0]; if (!W) return { err: 'no window' };
    const bay = W.bays[Math.floor(W.bays.length / 2)];
    const r = S.phys.records.find((q) => !q.removed && !q.fixed && !q.out && ['box', 'trashcan', 'chair', 'plant', 'cone', 'stool'].includes(q.type))
      || S.phys.records.find((q) => !q.removed && !q.fixed && !q.out);
    if (!r) return { err: 'no record' };
    const b = r.body, inside = -W.side * 1.2;
    if (W.axis === 'z') b.position.set(bay.x, (W.y0 + W.y1) / 2, W.at + inside); else b.position.set(W.at + inside, (W.y0 + W.y1) / 2, bay.z);
    b.velocity.set(W.axis === 'x' ? W.side * 14 : 0, 2, W.axis === 'z' ? W.side * 14 : 0); b.wakeUp(); r.energized = S.phys.time + 3; // (던진 것 표시: 던지기와 같다)
    window.__outRec = r; return { id: r.id, type: r.type };
  })()`);
  await step(40);
  const outAfter = await ev('(() => { const r = window.__outRec; const W = __ppg.G.S.F.windows[0]; return r ? { out: !!r.out, broken: W ? W.bays.filter((b) => !b.intact).length : -1 } : null; })()');
  log('window throw', JSON.stringify(outRes), JSON.stringify(outAfter));
  expect(outAfter && outAfter.out && outAfter.broken >= 1, 'thrown thing breaks the pane and goes out the window');
  // (사람: 날아가는 사람은 main.keepNpcIn 이 F.outZones 로 창 앞에서 멈춘다 — 기존 층과 같은 windowRow · outZones 를 쓰므로 위 구조 확인으로 갈음)
  const fighters = await ev('__ppg.state().fighters');
  log('fighters', JSON.stringify(fighters));
  const m0 = (await ev('__ppg.state()')).money;
  // 가장 가까운 바닥 물건 앞으로 가서 진짜 키로 때리기
  const tgt = await ev(`(() => { const PRI = ['box', 'trashcan', 'cone', 'chair', 'stool', 'monitor', 'laptop', 'plant', 'cabinet', 'printer']; const R = __ppg.G.S.phys.records.filter((r) => !r.removed && !r.destroyed && !r.fixed && r.hp > 0 && PRI.includes(r.type)).sort((a, b) => PRI.indexOf(a.type) - PRI.indexOf(b.type) || a.hp - b.hp); return R.length ? R[0].id : (__ppg.G.S.phys.records.find((r) => !r.removed && !r.fixed) || {}).id; })()`);
  let broke = false;
  for (let k = 0; k < 24 && !broke; k++) {
    await ev(`__ppg.near(${tgt}, 0.9)`);
    await I.tap(touch ? 'KeyJ' : 'KeyZ');
    await step(16);
    broke = await ev(`(() => { const r = __ppg.G.S.phys.records[${tgt}]; return !!(r && (r.destroyed || r.removed)); })()`);
  }
  s = await step(30);
  expect(s.money > m0, `money rises: ${m0} → ${s.money}`);
  expect(broke || s.items > 0, `smashed with real keys (broke ${broke}, bill items ${s.items})`);
  await ev(`__ppg.look(__ppg.P.yaw + Math.PI, 0.35)`);
  await step(4);
  await shot(touch ? (H > W ? 'cu-6-play-portrait' : 'cu-6-play-touch') : 'cu-6-play-3d');
  // 멈춤 → 꾸미기로 돌아가기
  if (touch) await tapSel('#btn-pause'); else await I.tap('Escape');
  await I.waitFor('!document.getElementById("pause").hidden');
  expect(!(await ev('document.getElementById("p-edit").hidden')), 'pause shows [꾸미기로 돌아가기]');
  await shot(touch ? 'cu-7-pause-touch' : 'cu-7-pause');
  await tapSel('#p-edit');
  await waitOpen(2);
  s = await st();
  expect(JSON.stringify(s.map) === JSON.stringify(map) && (await ev('__ppg.state().mode')) === 'title', 'back in the editor with the same map');

  if (full) {
    // ------------------------------------------------ 1분 난동 끝 청구서 (맵 이름 · 기록 안 섞임)
    await ev('__ppg.fast = true; true');
    await clickText('.ce-play .btn', '1분 난동');
    await I.waitFor('__ppg.state().floor === "custom" && __ppg.state().scene === "rampage"', 20000);
    s = await step(5);
    expect(s.mode === 'rush' && s.timeLeft > 55, 'rush on the custom floor: ' + s.timeLeft);
    log('rush tasks', JSON.stringify(s.challenges.map((c) => c.text)));
    expect(s.challenges.length >= 6, 'auto challenges: ' + s.challenges.length);
    await ev('__ppg.auto(true)');
    for (let i = 0; i < 90 && s.scene !== 'bill'; i++) s = await step(60, 60);
    for (let i = 0; i < 6; i++) s = await step(30);
    await sleep(500);
    expect(s.scene === 'bill', 'rush reached the bill: ' + s.scene);
    const bill = await ev('({ h: document.getElementById("r-h").textContent, meta: document.getElementById("r-meta").textContent, edit: !document.getElementById("b-edit").hidden, best: document.getElementById("r-best").textContent, last: __ppg.state().bill })');
    log('bill', JSON.stringify({ h: bill.h, meta: bill.meta, best: bill.best, total: bill.last.total, custom: bill.last.custom }));
    expect(bill.h.includes(map.name) && bill.meta.includes('내 맵') && bill.edit && bill.last.custom === map.name, 'bill titled with the map name + [꾸미기로 돌아가기]');
    expect(JSON.stringify((JSON.parse((await ev('localStorage.getItem("ppg.save")')) || '{}')).best || {}) === JSON.stringify((JSON.parse(save0 || '{}')).best || {}), 'ppg.save best untouched by custom runs');
    await shot('cu-8-bill');
    await tapSel('#b-edit');
    await waitOpen(2);
    expect(JSON.stringify((await st()).map) === JSON.stringify(map), 'bill → editor with the same map');
  }
  await shot(touch ? (H > W ? 'cu-9-back-portrait' : 'cu-9-back-touch') : 'cu-9-back');
  const errs = await ev('__ppg.errors.length');
  expect(errs === 0, '__ppg.errors empty: ' + errs);
  log(fails.length ? `FAILED ${fails.length}: ${fails.join(' | ')}` : 'ALL OK');
  if (fails.length) throw new Error(fails.length + ' checks failed');
};
