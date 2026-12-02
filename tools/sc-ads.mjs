// 사내 광고판 — 층마다 1~2개(옥상 · 주차장 · 거리 빼고), 가까이서 한 장씩, 그리고 7층 광고판 하나를 주먹으로
// 부서질 때까지 (단계마다 한 장 + 박살), 다른 하나는 발차기로. 포스터 원본 그림도 PNG 로 저장한다.
//   PPG_BASE=http://localhost:4262 node tools/drive.mjs tools/sc-ads.mjs <outDir> 1280x720
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { makeInput } from './inp.mjs';

const FLOORS = ['exec', 'office', 'hall', 'lobby', 'pub'];
const NONE = ['roof', 'parking', 'street'];

export default async ({ ev, shot, log, step, send, sleep, outDir }) => {
  const I = makeInput({ send, ev, sleep });
  const fails = [];
  const expect = (c, msg) => { if (!c) { fails.push(msg); log('FAIL', msg); } else log('ok', msg); };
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
  expect(ads.size >= 4, 'at least 4 different ads on the boards: ' + [...ads].join(', '));
  for (const fl of NONE) {
    await ev(`__ppg.start("free", { floor: "${fl}" })`);
    await step(10);
    const n = (await boards()).length;
    expect(n === 0, `${fl}: no ad boards (${n})`);
  }

  // ---------------------------------------------------------------- 2. 7층: 예시 광고 가까이
  await ev('__ppg.start("free", { floor: "office" })');
  await step(20);
  let L = await boards();
  const fontOk = await ev(`document.fonts.check('900 64px "Noto Sans KR"', '그거')`);
  log('Noto Sans KR 900 loaded for canvas:', fontOk);
  const ask = L.find((b) => b.ad === 'ask'), kal = L.find((b) => b.ad === 'kaltoe');
  // 예시 광고 다시 만든 것: 가까이 (주인공 숨김)
  await ev('__ppg.P.char.group.visible = false');
  await face(ask, 1.9, 0.0);
  await shot('ads-ask-closeup');
  await ev('__ppg.P.char.group.visible = true');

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
  const s2 = await ev('__ppg.state()');
  expect(s2.errors === 0, 'no errors after breaking');
  log(fails.length ? 'FAILS: ' + fails.length + '\n' + fails.join('\n') : 'ALL OK');
  if (fails.length) throw new Error(fails.length + ' checks failed');
};
