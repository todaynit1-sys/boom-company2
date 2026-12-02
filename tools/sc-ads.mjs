// 사내 광고판 — 층마다 1~2개(옥상 · 주차장 · 거리 빼고), 가까이서 한 장씩, 그리고 7층 광고판 하나를 주먹으로
// 부서질 때까지 (단계마다 한 장 + 박살), 다른 하나는 발차기로. 포스터 원본 그림도 PNG 로 저장한다.
// 협찬 광고(AI시험연구소): 층마다 꼭 하나, 포스터 캔버스와 게임 화면 가까이 찍은 사진에서 QR 을 읽어 링크가 맞는지 본다
// (QR 읽기는 시험용으로만 jsQR 을 CDN 에서 불러온다 — 게임은 쓰지 않는다).
//   PPG_BASE=http://localhost:4262 node tools/drive.mjs tools/sc-ads.mjs <outDir> 1280x720
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { makeInput } from './inp.mjs';

const FLOORS = ['exec', 'office', 'hall', 'lobby', 'pub'];
const NONE = ['roof', 'parking', 'street'];
const SPONSOR = 'ailab';
const QR_URL = 'https://www.youtube.com/@AI%EC%8B%9C%ED%97%98%EC%97%B0%EA%B5%AC%EC%86%8C';

export default async ({ ev, shot, log, step, send, sleep, outDir }) => {
  const I = makeInput({ send, ev, sleep });
  const fails = [];
  const expect = (c, msg) => { if (!c) { fails.push(msg); log('FAIL', msg); } else log('ok', msg); };
  // jsQR (시험용)
  const jsqr = await ev(`new Promise((res) => { if (window.jsQR) return res(true); const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js'; s.onload = () => res(true); s.onerror = () => res(false); document.head.appendChild(s); })`);
  log('jsQR loaded:', jsqr);
  // 협찬 포스터 그림이 올 때까지 (최대 6초)
  const waitSponsor = (id) => ev(`new Promise((r) => { const t0 = Date.now(); const f = () => { const m = __ppg.G.S.phys.records[${id}].prop.parts.posterM.map; const ok = m.userData.loaded && m.userData.loaded(); ok || Date.now() - t0 > 6000 ? r(!!ok) : setTimeout(f, 100); }; f(); })`);
  // 캔버스 / 화면 사진에서 QR 읽기 (못 읽으면 null)
  const decodeCanvas = (id, crop) => ev(`(() => { if (!window.jsQR) return 'no-jsqr'; const c = __ppg.G.S.phys.records[${id}].prop.parts.posterM.map.image; const x = c.getContext('2d');
    const [cx, cy, cw, ch] = ${crop ? 'c.width === 0 ? [0,0,1,1] : (() => { const a = __ppg.G.S.phys.records[' + id + '].prop.parts.posterM.map.userData.sponsor; const k = c.width / a.size[0]; return a.qrRect.map((v) => Math.round(v * k)); })()' : '[0, 0, c.width, c.height]'};
    const d = x.getImageData(cx, cy, cw, ch); const q = jsQR(d.data, cw, ch); return q ? q.data : null; })()`);
  const decodeScreen = async (name) => {
    const r = await send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(join(outDir, name + '.png'), Buffer.from(r.result.data, 'base64'));
    return ev(`new Promise((res) => { if (!window.jsQR) return res('no-jsqr'); const im = new Image(); im.onload = () => { const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'); x.drawImage(im, 0, 0); const d = x.getImageData(0, 0, c.width, c.height); const q = jsQR(d.data, c.width, c.height); res(q ? q.data : null); }; im.onerror = () => res('img-err'); im.src = 'data:image/png;base64,${r.result.data}'; })`);
  };
  // 광고판 목록: id · 광고 · 체력 · 방 쪽 방향
  const boards = () => ev(`__ppg.G.S.phys.records.filter(r => r.type === 'adBoard' && !r.removed).map(r => { const q = r.body.quaternion; return { id: r.id, ad: r.sp.opts.ad, hp: r.hp, hpMax: r.hpMax, stage: r.stage, destroyed: r.destroyed, x: +r.body.position.x.toFixed(2), y: +r.body.position.y.toFixed(2), z: +r.body.position.z.toFixed(2), nx: 2 * (q.x * q.z + q.w * q.y), nz: 1 - 2 * (q.x * q.x + q.y * q.y), price: r.price, name: r.name }; })`);
  // 광고판 앞 dist m 에 서서 마주 보기 (카메라는 뒤에서 살짝 위)
  const face = async (b, dist, pitch = 0.1) => {
    await ev(`__ppg.near(${b.id}, ${dist}, [${b.nx}, ${b.nz}])`);
    await ev(`__ppg.look(Math.atan2(${-b.nx}, ${-b.nz}), ${pitch})`);
    await step(3);
  };
  // 포스터 텍스처가 웹폰트로 다시 그려질 때까지 잠깐 (없으면 기본 한글 글꼴로 그대로)
  await ev(`document.fonts ? Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 4000))]).then(() => true) : true`);

  // ---------------------------------------------------------------- 1. 층마다: 1~2개, 체력 10~20, 가까이서 한 장
  const ads = new Set();
  for (const fl of FLOORS) {
    await ev(`__ppg.start("free", { floor: "${fl}" })`);
    await step(20);
    // (폰트 로드 → 텍스처 다시 그림; 오프라인이면 3초 뒤 기본 한글 글꼴 그대로)
    await ev(`new Promise((r) => { const t0 = Date.now(); const f = () => (document.fonts.check('900 64px "Noto Sans KR"', '그거') || Date.now() - t0 > 3000 ? r(true) : setTimeout(f, 100)); f(); })`);
    await sleep(400);
    const L = await boards();
    log(fl, JSON.stringify(L));
    expect(L.length >= 1 && L.length <= 2, `${fl}: ${L.length} ad boards (1~2)`);
    const sp = L.filter((b) => b.ad === SPONSOR);
    expect(sp.length === 1 && L.length === 2, `${fl}: exactly one ${SPONSOR} board + one made-up ad (${L.map((b) => b.ad).join(', ')})`);
    if (sp.length) {
      const loaded = await waitSponsor(sp[0].id);
      expect(loaded, `${fl}: sponsor image loaded into the poster`);
      const asp = await ev(`(() => { const p = __ppg.G.S.phys.records[${sp[0].id}].prop.parts; return [p.W, p.H, p.posterM.map.image.width, p.posterM.map.image.height]; })()`);
      expect(Math.abs(asp[0] / asp[1] - 1672 / 941) < 0.01 && Math.abs(asp[2] / asp[3] - 1672 / 941) < 0.01, `${fl}: sponsor board + texture follow the image aspect ${JSON.stringify(asp)}`);
    }
    for (const b of L) {
      if (!ads.has(b.ad)) { // 포스터 원본 그림 (PNG)
        const url = await ev(`__ppg.G.S.phys.records[${b.id}].prop.parts.posterM.map.image.toDataURL('image/png')`);
        writeFileSync(join(outDir, `poster-${b.ad}.png`), Buffer.from(url.split(',')[1], 'base64'));
      }
      ads.add(b.ad);
      expect(b.hpMax >= 10 && b.hpMax <= 20 && b.hp === b.hpMax, `${fl} #${b.id} ${b.ad}: hp ${b.hpMax} in 10~20`);
      expect(b.y > 1.3 && b.y < 2.2, `${fl} #${b.id}: centre y ${b.y} (punchable, eye level)`);
      await ev('__ppg.P.char.group.visible = false');
      await face(b, 2.6, 0.02);
      await shot(`ads-${fl}-${b.ad}-${b.id}`);
      await ev('__ppg.P.char.group.visible = true');
    }
    const r = await ev('__ppg.render()');
    log(fl, 'render', JSON.stringify(r));
    const s = await ev('__ppg.state()');
    expect(s.errors === 0, `${fl}: no errors`);
  }
  expect(ads.size >= 6, 'sponsor + all 5 made-up ads on the boards: ' + [...ads].join(', '));
  for (const fl of NONE) {
    await ev(`__ppg.start("free", { floor: "${fl}" })`);
    await step(10);
    const n = (await boards()).length;
    expect(n === 0, `${fl}: no ad boards (${n})`);
  }

  // ---------------------------------------------------------------- 2. 7층: 협찬 광고 가까이 + QR 읽기
  await ev('__ppg.start("free", { floor: "office" })');
  await step(20);
  let L = await boards();
  const fontOk = await ev(`document.fonts.check('900 64px "Noto Sans KR"', '그거')`);
  log('Noto Sans KR 900 loaded for canvas:', fontOk);
  // kal = 주먹으로 부술 판 (협찬 광고), ask = 발차기로 부술 판 (지어낸 광고 '칼퇴') — 이름은 예전 그대로
  const ask = L.find((b) => b.ad === 'kaltoe'), kal = L.find((b) => b.ad === SPONSOR);
  expect(await waitSponsor(kal.id), 'office: sponsor image loaded');
  const qPoster = await decodeCanvas(kal.id, false), qCrop = await decodeCanvas(kal.id, true);
  log('QR from poster canvas:', qPoster, '| QR rect crop:', qCrop);
  expect(qPoster === QR_URL && qCrop === QR_URL, 'poster canvas QR decodes to the channel URL');
  // 포스터 가까이 (게임 화면 그대로, 카메라만 판 앞 1.3 m 로 옮겨 한 장 그림) — 3D 로 그려진 포스터 QR 이 읽히는지
  const hudQR = () => ev(`(() => { const e = document.getElementById('adqr'); return !!e && !e.hidden; })()`);
  await ev('__ppg.P.char.group.visible = false');
  await face(kal, 3.0, 0.0);
  await ev(`(() => { const r = __ppg.G.S.phys.records[${kal.id}], p = r.body.position, c = __ppg.camera; c.position.set(p.x + ${kal.nx} * 1.3, p.y, p.z + ${kal.nz} * 1.3); c.lookAt(p.x, p.y, p.z); c.updateMatrixWorld(); __ppg.G.paused = true; __ppg.render(); return true; })()`);
  const qClose = await decodeScreen('ads-ailab-closeup');
  await ev('__ppg.G.paused = false');
  log('QR from in-game poster close-up screenshot:', qClose);
  expect(qClose === QR_URL, 'in-game poster close-up QR decodes to the channel URL');
  await ev('__ppg.P.char.group.visible = true');
  // 평소처럼 판 앞 1.4 m 에 서면 (카메라는 주인공 뒤) 오른쪽 위에 QR 카드 → 화면 사진에서 읽힌다
  await face(kal, 1.4, 0.06);
  await step(2);
  expect(await hudQR(), 'QR card shows in front of the sponsor board');
  const qPlay = await decodeScreen('ads-ailab-play');
  log('QR from normal play view (1.4 m, character visible):', qPlay);
  expect(qPlay === QR_URL, 'normal play view screenshot decodes to the channel URL (QR card)');
  // ---- QR 카드 = 진짜 링크: 누르면(클릭) · Y 키로 새 탭 (시험에서는 탭을 실제로 열지 않는다)
  const card = await ev(`(() => { const e = document.getElementById('adqr'); const cs = getComputedStyle(e); return { tag: e.tagName, href: e.href, target: e.target, rel: e.rel, pe: cs.pointerEvents, hint: e.querySelector('.aq-go').textContent }; })()`);
  log('QR card link:', JSON.stringify(card));
  expect(card.tag === 'A' && card.href === QR_URL && card.target === '_blank' && /noopener/.test(card.rel) && card.pe === 'auto' && /유튜브 열기/.test(card.hint), 'QR card is a tappable new-tab link to the channel with a hint');
  await ev(`(() => { window.__opened = []; window.open = (u, t, f) => { __opened.push([u, t, f]); return null; };
    window.__cardClicks = 0; addEventListener('click', (e) => { if (e.target.closest && e.target.closest('#adqr')) { e.preventDefault(); __cardClicks++; } }, true); return true; })()`);
  await ev('__ppg.realtime()');
  await I.tap('KeyY');
  await sleep(150);
  const yk = await ev('({ opened: __opened, n: __ppg.G.adOpened || 0, paused: __ppg.G.paused })');
  log('Y key:', JSON.stringify(yk));
  expect(yk.opened.length === 1 && yk.opened[0][0] === QR_URL && yk.opened[0][1] === '_blank' && /noopener/.test(yk.opened[0][2]) && yk.n === 1 && yk.paused, 'Y opens the link in a new tab (noopener) and pauses the game');
  await ev('__ppg.pause(false)');
  await step(2);
  const atk0 = (await ev('__ppg.feel()')).hs.length;
  await ev('__ppg.realtime()');
  await I.clickSel('#adqr');
  await sleep(150);
  const ck = await ev('({ clicks: __cardClicks, n: __ppg.G.adOpened || 0, paused: __ppg.G.paused })');
  const atk1 = (await ev('__ppg.feel()')).hs.length;
  log('card click:', JSON.stringify(ck));
  expect(ck.clicks === 1 && ck.n === 2 && ck.paused && atk1 === atk0, 'clicking the card opens the link (no punch thrown)');
  await ev('__ppg.pause(false)');
  await step(2);
  // 지어낸 광고 앞 · 멀리서는 카드 없음
  await face(ask, 1.4, 0.06); await step(2);
  expect(!(await hudQR()), 'no QR card in front of a made-up ad');
  await face(kal, 6.5, 0.06); await step(2);
  expect(!(await hudQR()), 'no QR card far from the sponsor board');

  // ---------------------------------------------------------------- 3. 주먹으로 부수기 (진짜 J 키)
  await face(kal, 0.95, 0.12);
  await shot('hit-0-intact');
  const money0 = (await ev('__ppg.state()')).money;
  await ev('__ppg.sfxLog(true); __ppg.feel(true)');
  let punches = 0, b = kal, stageShot = 0;
  while (!b.destroyed && punches < 40) {
    await I.tap('KeyJ');
    await step(26, 26);
    punches++;
    b = (await boards()).find((x) => x.id === kal.id);
    if (b.stage > stageShot) { stageShot = b.stage; await step(4); await shot(`hit-${b.stage}-stage`); log('stage', b.stage, 'after', punches, 'punches, hp', b.hp); }
  }
  const tBreak = await ev('__ppg.G.rtime');
  await step(3); await shot('hit-4-break');
  await step(40, 20); await shot('hit-5-break-after');
  const st = await ev('__ppg.state()');
  const items = await ev('[...__ppg.G.items.values()].map(i => i.name + ":" + i.count + ":" + i.amount)');
  const sl = (await ev('__ppg.sfxLog()')).map((e) => e.n);
  const fe = await ev('__ppg.feel()');
  log('punch', JSON.stringify({ punches, hpMax: kal.hpMax, money: st.money - money0, items, sfx: [...new Set(sl)], big: fe.big }));
  expect(b.destroyed, 'board destroyed by punches');
  expect(punches === kal.hpMax && punches >= 10 && punches <= 20, `punches to break = ${punches} (hpMax ${kal.hpMax}, 10~20)`);
  expect(stageShot >= 3, 'went through 3 damage stages before breaking');
  expect(items.some((s) => s.startsWith('광고판:')), 'bill has a 광고판 line');
  expect(st.money - money0 >= 60000, `paid ${st.money - money0} won`);
  expect(sl.includes('breakGlass') && sl.includes('crash'), 'break sounds (breakGlass + crash)');
  expect(fe.big >= 1, 'final hit = big moment');
  const visParts = await ev(`(() => { const p = __ppg.G.S.phys.records[${kal.id}].prop.parts; return { panel: p.pivot.visible, posterE: p.posterM.emissiveIntensity }; })()`);
  expect(!visParts.panel && visParts.posterE === 0, 'panel gone from the wall, light off ' + JSON.stringify(visParts));

  // ---------------------------------------------------------------- 4. 발차기 = 2대 몫
  await face(ask, 1.0, 0.12);
  let kicks = 0; b = ask;
  while (!b.destroyed && kicks < 20) {
    await I.tap('KeyK');
    await step(34, 34);
    kicks++;
    b = (await boards()).find((x) => x.id === ask.id);
  }
  log('kick', JSON.stringify({ kicks, hpMax: ask.hpMax }));
  expect(b.destroyed && kicks === Math.ceil(ask.hpMax / 2), `kicks to break = ${kicks} (hpMax ${ask.hpMax} → ${Math.ceil(ask.hpMax / 2)})`);
  await step(30, 30); await shot('kick-break-after');
  // ---------------------------------------------------------------- 5. 협찬 광고 재게시 (8~10초 뒤 새 판 · 새 체력), 지어낸 광고는 그대로
  const recOf = (fl, id) => ev(`(() => { const r = __ppg.G.floors[${JSON.stringify(fl)}].phys.records[${id}], p = r.prop.parts; return { destroyed: r.destroyed, hp: r.hp, hpMax: r.hpMax, stage: r.stage, paid: r.paid, respawns: r.respawns || 0, panel: p.pivot.visible, scale: +p.pivot.scale.x.toFixed(2) }; })()`);
  const lines = () => ev(`(() => { const i = [...__ppg.G.items.values()].find(i => i.name === '광고판'); return i ? i.count : 0; })()`);
  let rs = await recOf('office', kal.id), waited = 0;
  while (rs.destroyed && waited < 900) { await step(30, 30); waited += 30; rs = await recOf('office', kal.id); }
  const tBack = (await ev('__ppg.G.rtime')) - tBreak;
  await step(40, 20);
  rs = await recOf('office', kal.id);
  log('respawn', JSON.stringify({ after: +tBack.toFixed(2), rs }));
  expect(!rs.destroyed && tBack >= 7.9 && tBack <= 10.6, `sponsor board back after ${tBack.toFixed(1)} s (8~10)`);
  expect(rs.hp === rs.hpMax && rs.hpMax >= 10 && rs.hpMax <= 20 && rs.stage === 0 && rs.paid === 0 && rs.panel && rs.scale === 1 && rs.respawns === 1, 'clean board, fresh hp 10~20 ' + JSON.stringify(rs));
  const askNow = await recOf('office', ask.id);
  expect(askNow.destroyed && !askNow.panel, 'made-up ad stays broken');
  await face(kal, 1.4, 0.06); await step(2);
  expect(await hudQR(), 'QR card back in front of the re-posted board');
  await shot('respawn-1');
  // 다시 부수면 청구서 · 돈이 한 번 더
  const n0 = await lines(), m0 = (await ev('__ppg.state()')).money;
  await ev(`(() => { const r = __ppg.G.S.phys.records[${kal.id}]; for (let i = 0; i < 40 && !r.destroyed; i++) __ppg.hit(${kal.id}, 1, 0.3); return r.destroyed; })()`);
  await step(10);
  const n1 = await lines(), m1 = (await ev('__ppg.state()')).money;
  log('second break', JSON.stringify({ lines: [n0, n1], money: m1 - m0 }));
  expect(n1 === n0 + 1 && m1 - m0 >= 60000, `second break counts on the bill (${n0}→${n1}, +${m1 - m0})`);
  // 다른 층에 가 있는 동안 때가 지나면, 돌아왔을 때 바로 새 판
  await ev('__ppg.enter("exec")');
  await step(660, 30);
  const away = await recOf('office', kal.id);
  await ev('__ppg.enter("office")');
  await step(40, 20);
  const back = await recOf('office', kal.id);
  log('revisit', JSON.stringify({ away, back }));
  expect(back.destroyed === false && back.respawns === 2 && back.hp === back.hpMax && back.panel, 'after a floor revisit the sponsor board is back (2nd re-post)');
  expect((await recOf('office', ask.id)).destroyed, 'made-up ad still broken after revisit');
  const s2 = await ev('__ppg.state()');
  expect(s2.errors === 0, 'no errors after breaking');
  log(fails.length ? 'FAILS: ' + fails.length + '\n' + fails.join('\n') : 'ALL OK');
  if (fails.length) throw new Error(fails.length + ' checks failed');
};
