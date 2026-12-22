// 첫 화면 배치 · 번외 표시/결과 · 명장면 사진 · 자랑 카드.
//   PPG_BASE=… node tools/drive.mjs tools/sc-card.mjs <out> 1280x720 [only=title,photo,cards,bill,share,real]
// 'real' 은 #debug 없이(그리기 버퍼를 남기지 않는 실제 상태) 진짜 입력으로 한 판을 돌려 사진이 까맣지 않은지 본다.
import { makeInput } from './inp.mjs';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const SIZES = [[1280, 720], [844, 390], [390, 844], [390, 664], [1024, 600], [667, 375], [1920, 1080]];
const BILLS = {
  story: { mode: 'story', company: '(주)가족같은회사', items: [{ name: '모니터', count: 6, amount: 1920000 }, { name: '복합기', count: 1, amount: 1500000 }, { name: '책상', count: 4, amount: 880000 }, { name: '화분', count: 3, amount: 90000 }], people: [{ name: '김부장 치료비', count: 2, amount: 1000000 }], total: 5390000, best: 4100000, isBest: true, relief: 88, title: '전설의 퇴사자', comment: '사무실이 조용해졌어요.', meta: '', who: '', diff: '보통', level: { n: 3, title: '커피 열두 잔 심부름', goal: 3000000, fail: null, stars: 3, got: [true, true, true], hasNext: true, nextOpen: true } },
  plain: { mode: 'rush', items: [{ name: '의자', count: 2, amount: 160000 }], people: [], total: 160000, best: 900000, isBest: false, relief: 12, title: '소심한 반항', comment: '', diff: '쉬움', who: '' },
  empty: { mode: 'free', items: [], people: [], total: 0, best: 0, isBest: false, relief: 0, title: '모범 사원', comment: '', diff: '보통', who: '' },
  longname: { mode: 'boss', items: [{ name: '세상에서제일무서운우리회사부장님 치료비 및 위자료', count: 12, amount: 123456789 }, { name: '초대형 접이식 회의 탁자', count: 33, amount: 98765432 }, { name: '복합기', count: 1, amount: 1 }], people: [], total: 9876543210, best: 0, isBest: true, relief: 100, title: '건물주도 말릴 수 없는 사무실의 재앙', comment: '', diff: '어려움', who: 'WWWWWWWW' },
  custom: { mode: 'rush', custom: '우리 팀 회의실 복수전', company: '내 맵 만들기', items: [{ name: '화이트보드', count: 2, amount: 300000 }, { name: '의자', count: 9, amount: 720000 }], people: [], total: 1020000, best: 0, isBest: false, relief: 60, title: '의자 사냥꾼', comment: '', diff: '보통', who: '김 대리' },
  car: { mode: 'bonus', bonus: { id: 'car', name: '차 뿌수기', score: 84200000, unit: 'won', best: 61000000, isBest: true, lines: [['부순 차', '7대'], ['가장 비싼 차', '회장님 세단'], ['최고 연타', '31']] } },
  throw: { mode: 'bonus', bonus: { id: 'throw', name: '멀리 던지기', score: 23.46, unit: 'm', best: 31.2, isBest: false, lines: [['1번째', '12.0m'], ['2번째', '23.5m'], ['3번째', '선 밖'], ['4번째', '8.1m'], ['5번째', '19.9m']] } },
  glass: { mode: 'bonus', bonus: { id: 'glass', name: '와장창', score: 48, unit: 'count', best: 0, isBest: false } },
};

export default async ({ ev, shot, log, sleep, send, outDir, W, H }) => {
  const I = makeInput({ send, ev, sleep });
  let bad = 0;
  const check = (c, msg) => { log(c ? 'ok  ' : 'FAIL', msg); if (!c) bad++; };
  const only = ((await ev('new URLSearchParams(location.search).get("only")')) || '').split(',').filter(Boolean);
  const run = (k) => !only.length || only.includes(k);
  const size = (w, h) => send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: Math.min(w, h) < 600 });
  const mods = 'Promise.all([import("/js/ui.js"), import("/js/photo.js")]).then(([u, p]) => { window.__ui = u.ui; window.__ph = p; return true; })';
  const saveB64 = (name, url) => writeFileSync(join(outDir, name), Buffer.from(url.split(',')[1], 'base64'));
  await I.waitFor('!document.getElementById("title").hidden && document.getElementById("boot").hidden', 20000);
  await ev(mods);
  await ev('document.fonts.ready.then(() => 1)');

  // ---------------------------------------------------------------- (a) 첫 화면: 화면 안 · 안 겹침 · 글자 안 넘침
  const layout = (root, sel = 'button') => ev(`(() => {
    const els = [...document.querySelectorAll(${JSON.stringify(root)} + ' ' + ${JSON.stringify(sel)})].filter((e) => !e.closest('[hidden]') && e.getClientRects().length);
    const name = (e) => e.id || e.dataset.bonus || e.dataset.mode || e.dataset.free || e.dataset.diff || e.dataset.set || e.dataset.q || e.dataset.g || e.textContent.slice(0, 10);
    const rs = els.map((e) => ({ e, n: name(e), r: e.getBoundingClientRect() }));
    const out = [], hit = [], over = [], cov = [];
    for (const a of rs) {
      if (a.r.left < -0.5 || a.r.top < -0.5 || a.r.right > innerWidth + 0.5 || a.r.bottom > innerHeight + 0.5) out.push(a.n);
      const t = document.elementFromPoint(a.r.left + a.r.width / 2, a.r.top + a.r.height / 2);
      if (!t || !(t === a.e || a.e.contains(t))) cov.push(a.n);
      for (const c of [a.e, ...a.e.querySelectorAll('b')]) if (c.scrollWidth > c.clientWidth + 1 && getComputedStyle(c).display !== 'inline') over.push(a.n);
    }
    for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) { const p = rs[i].r, q = rs[j].r; if (Math.min(p.right, q.right) - Math.max(p.left, q.left) > 1 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 1) hit.push(rs[i].n + '×' + rs[j].n); }
    return { n: rs.length, out, hit, over, cov, minH: Math.round(Math.min(...rs.map((x) => x.r.height))) };
  })()`);
  const okL = (l) => !l.out.length && !l.hit.length && !l.over.length && !l.cov.length;
  if (run('title')) {
    for (const rec of [false, true]) {
      const data = rec ? '{ best: 98765432, bestBoss: 45678901, stars: 14, starsMax: 24, next: 6, levelN: 8, bonusBest: { car: 123456789, throw: 104.25, glass: 1288 } }' : '{}';
      for (const [w, h] of SIZES) {
        await size(w, h); await ev(`__ui.title(true, ${data}); true`); await sleep(350);
        const l = await layout('#title');
        check(okL(l) && l.n >= 25, `첫 화면 ${w}x${h}${rec ? ' 기록 있음' : ''} ` + JSON.stringify(l));
        await shot(`title-${w}x${h}${rec ? '-rec' : ''}`);
      }
    }
    const tx = await ev('[...document.querySelectorAll("#t-bonus button")].map((b) => b.dataset.bonus + ":" + b.textContent)');
    check(tx.length === 3 && /만원/.test(tx[0]) && /104\.[23]m/.test(tx[1]) && /1,288장/.test(tx[2]), '번외 버튼 글자 ' + JSON.stringify(tx));
    await size(W, H); await ev('__ui.title(true, {}); true');
  }

  // ---------------------------------------------------------------- 번외 진행 표시
  if (run('hud')) {
    for (const [w, h] of SIZES.slice(0, 3)) {
      await size(w, h);
      await ev('__ui.title(false); __ui.hud(true); __ui.stress(60); __ui.hearts(4, 5); __ui.timer(31); __ui.bonusHud({ id: "car", main: "12,340,000원", sub: "3대째 · 다음 차가 들어와요" }); true'); await sleep(300);
      let v = await ev('(() => { const f = (s) => document.querySelector(s).getClientRects().length > 0; const r = document.querySelector("#bhud").getBoundingClientRect(); return { stress: f("#stress"), hearts: f("#hearts"), money: f("#money"), hud: f("#bhud"), left: f("#bh-left"), in: r.left >= 0 && r.right <= innerWidth && r.top >= 0 }; })()');
      check(v.hud && v.in && !v.stress && !v.hearts && !v.money && !v.left, `번외 표시(차) ${w}x${h} ` + JSON.stringify(v));
      await shot(`hud-car-${w}x${h}`);
      await ev('__ui.timer(null); __ui.bonusHud({ id: "throw", main: "23.4m", sub: "최고 거리", left: 3 }); true'); await sleep(250);
      v = await ev('document.querySelectorAll("#bh-left i").length + "/" + document.querySelectorAll("#bh-left i.on").length');
      check(v === '5/3', '남은 기회 점 ' + v);
      await shot(`hud-throw-${w}x${h}`);
      await ev('__ui.bonusHud(null); true');
      check(await ev('document.querySelector("#stress").getClientRects().length > 0 && document.querySelector("#bhud").hidden'), '끄면 스트레스 표시가 돌아온다');
    }
    await ev('__ui.bonusHud({}); __ui.bonusHud({ left: "x" }); __ui.bonusHud(null); __ui.hearts(0, 5, { show: false }); __ui.timer(null); __ui.stress(0); __ui.hud(false); __ui.title(true, {}); true');
    await size(W, H);
  }

  // ---------------------------------------------------------------- (b-1) 그리기 버퍼를 남기지 않는 WebGL 캔버스에서 찍기
  const GLT = `(async () => {
    const P = await import('/js/photo.js?iso=1'), c = document.createElement('canvas'); c.width = 1600; c.height = 900; c.style.cssText = 'position:fixed;left:0;top:0;width:64px;height:36px;z-index:99'; document.body.appendChild(c);
    const gl = c.getContext('webgl2', { preserveDrawingBuffer: false }); const raf = () => new Promise((r) => requestAnimationFrame(r));
    const paint = () => { gl.disable(gl.SCISSOR_TEST); gl.clearColor(0.9, 0.2, 0.1, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.SCISSOR_TEST); gl.scissor(400, 200, 500, 400); gl.clearColor(0.1, 0.8, 0.3, 1); gl.clear(gl.COLOR_BUFFER_BIT); };
    const wait = async (ms, draw) => { const t0 = performance.now(); while (performance.now() - t0 < ms) { await raf(); if (draw) { paint(); P.afterRender(c); } else P.afterRender(c); } };
    const out = { attr: gl.getContextAttributes().preserveDrawingBuffer };
    P.reset(); out.none = P.best();
    P.note('small', 1); { const t0 = performance.now(); while (!P.info().has && performance.now() - t0 < 3000) { await raf(); paint(); P.afterRender(c); } out.delay = Math.round(performance.now() - t0); } out.first = P.info(); out.url = P.best(); out.same = P.best() === out.url;
    P.note('lighter', 0.5); await wait(400, true); out.lighter = P.info().kind;
    P.note('big', 5); P.note('mid', 3); await wait(900, true); out.big = P.info().kind;
    P.reset(); await raf(); paint(); await raf(); await raf(); P.note('late', 1); await wait(500, false); out.late = P.info().has; out.lateUrl = P.best();
    { const k = document.createElement('canvas'); k.width = k.height = 8; const kx = k.getContext('2d'); kx.fillStyle = '#000'; kx.fillRect(0, 0, 8, 8); P.reset(); P.note('black', 1); await new Promise((r) => setTimeout(r, 300)); P.afterRender(k); out.black = P.info().has; out.blackUrl = P.best(); }
    P.reset(); c.width = 780; c.height = 1688; P.note('tall', 1); await wait(500, true); out.tall = P.info();
    P.reset(); c.remove(); return out;
  })()`;
  if (run('photo')) {
    const o = await ev(GLT);
    check(o.attr === false && o.none === null, '버퍼를 남기지 않는 캔버스, 사건이 없으면 null');
    check(/* 위 한계는 헤드리스의 느린 프레임 탓에 재지 않는다 */ o.delay >= 200 && o.first.has && o.first.w === 960 && o.first.h === 540, `사건 뒤 ${o.delay}ms 에 960x540 으로 찍음 ` + JSON.stringify(o.first));
    check(/^data:image\/jpeg/.test(o.url || '') && o.same, '그린 직후 복사 → 그림이 있음, JPEG 은 한 번만');
    check(o.lighter === 'small' && o.big === 'big', `가벼운 사건은 무시, 무거운 사건은 바꿈 (${o.lighter} → ${o.big})`);
    log('다음 프레임에 늦게 복사하면:', o.lateUrl === null ? '까맣다 (버림)' : '그림이 남아 있다 (이 브라우저)');
    check(o.black && o.blackUrl === null, '까맣게 찍힌 것은 버린다 (null)');
    check(o.tall.w <= 960 && o.tall.w / o.tall.h > 0.88, '세로 화면은 가운데만 ' + JSON.stringify(o.tall));
    // (e) 부담
    const perf = await ev(`(async () => {
      __ppg.step(1); // (여기부터 게임이 스스로 그리지 않는다: 순수하게 복사만 잰다)
      const flush = document.createElement('canvas'); flush.width = flush.height = 1; const fx = flush.getContext('2d', { willReadFrequently: true });
      const P = await import('/js/photo.js?iso=1'), c = document.getElementById('cv'), sync = () => { fx.drawImage(c, 0, 0, 1, 1); fx.getImageData(0, 0, 1, 1); }; P.reset(); let t = performance.now(); for (let i = 0; i < 1e5; i++) P.afterRender(c); const idle = (performance.now() - t) / 1e5;
      const cost = []; for (let k = 1; k <= 6; k++) { sync(); P.note('p', k); await new Promise((r) => setTimeout(r, 560)); await new Promise((r) => requestAnimationFrame(r)); t = performance.now(); P.afterRender(c); cost.push(+(performance.now() - t).toFixed(2)); }
      const inf = P.info(); t = performance.now(); const got = P.best(); const jpeg = +(performance.now() - t).toFixed(1); P.reset(); return { inf, got: got && got.length, idleUs: +(idle * 1000).toFixed(3), cost, jpeg, cv: c.width + 'x' + c.height };
    })()`);
    log('부담: 평소 프레임', perf.idleUs, 'µs · 복사 ms', JSON.stringify(perf.cost), '· 판 끝 JPEG ms', perf.jpeg, '· 화면', perf.cv, JSON.stringify(perf.inf), perf.got);
    check(perf.inf.kind === 'p' && perf.inf.weight === 6 && perf.got > 5000, '재는 동안 실제로 여섯 번 복사했다');
    check(perf.idleUs < 5, '평소 프레임 비용은 0에 가깝다');
  }

  // 게임 화면 한 장 (디버그 화면은 버퍼가 남아 있다) → 카드 · 결과 화면 시험의 사진으로
  let photo = null;
  if (run('cards') || run('bill') || run('share')) {
    photo = await ev('(() => { const c = document.getElementById("cv"), d = document.createElement("canvas"); d.width = 960; d.height = Math.round(960 * c.height / c.width); __ppg.step(1); d.getContext("2d").drawImage(c, 0, 0, d.width, d.height); return d.toDataURL("image/jpeg", 0.88); })()');
    await ev(`window.__photo = ${JSON.stringify(photo)}; window.__b64 = (b) => new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); }); window.__bills = ${JSON.stringify(BILLS)}; true`);
  }
  // ---------------------------------------------------------------- (c) 카드 그림
  if (run('cards')) {
    // 결과 화면이 만드는 실제 카드를 그대로 꺼낸다 (미리보기 img 의 blob)
    const mk = async (key, withPhoto) => {
      const r = await ev(`(async () => { const t0 = performance.now(); __ui.title(false); __ui.setNames(${key === 'longname' ? '{ boss: "가나다라마바사아자차", me: "WWWWWWWWWW" }' : key === 'custom' ? '{ boss: "박부장", me: "김 대리" }' : '{ boss: "", me: "" }'}); __ui.bill(Object.assign({}, __bills[${JSON.stringify(key)}], { photo: ${withPhoto ? '__photo' : 'null'} }));
        const im = document.getElementById('b-card-img'); for (let i = 0; i < 100 && !(im.src && im.complete && im.naturalWidth); i++) await new Promise((r) => setTimeout(r, 60));
        const b = await (await fetch(im.src)).blob(); return { url: await __b64(b), w: im.naturalWidth, h: im.naturalHeight, kb: Math.round(b.size / 1024), ms: Math.round(performance.now() - t0) }; })()`);
      saveB64(`card-${key}${withPhoto ? '' : '-nophoto'}.jpg`, r.url);
      check(r.w === 1080 && r.h === 1350, `카드 ${key}${withPhoto ? '' : ' 사진 없음'} ${r.w}x${r.h} ${r.kb}KB ${r.ms}ms`);
    };
    await mk('story', true); await mk('plain', false); await mk('empty', false); await mk('longname', true); await mk('custom', true); await mk('car', true); await mk('throw', false); await mk('glass', true);
    await ev('__ui.setNames({ boss: "", me: "" }); __ui.bill(null); __ui.title(true, {}); true');
  }
  // ---------------------------------------------------------------- 결과 화면 배치 · 다른 번외
  if (run('bill')) {
    for (const [w, h] of [[1280, 720], [844, 390], [390, 844], [390, 664]]) {
      await size(w, h);
      for (const key of ['car', 'throw', 'story', 'custom', 'plain']) {
        await ev(`__ui.title(false); __ui.bill(Object.assign({}, __bills.${key}, { photo: __photo })); true`);
        await I.waitFor('document.getElementById("b-card").classList.contains("ready")', 25000); await sleep(900);
        const l = await layout('#bill');
        const rh = await ev('Math.round(document.querySelector("#bill .receipt").getBoundingClientRect().height)');
        check(okL(l) && rh > 150, `결과 ${key} ${w}x${h} 영수증 ${rh}px ` + JSON.stringify(l));
        await shot(`bill-${key}-${w}x${h}`);
      }
      await ev('__ui.bill(Object.assign({}, __bills.car, { photo: null })); true');
      const p0 = await I.rect('#b-share');
      await I.waitFor('document.getElementById("b-card").classList.contains("ready")', 25000);
      const p1 = await I.rect('#b-share');
      check(Math.abs(p0.x - p1.x) < 2 && Math.abs(p0.y - p1.y) < 2, '카드가 뒤늦게 떠도 버튼이 밀리지 않는다');
      await I.clickSel('#b-other'); await sleep(200);
      const l = await layout('#bill');
      const ids = await ev('[...document.querySelectorAll("#b-pick [data-bonus]")].map((b) => b.dataset.bonus).join()');
      check(okL(l) && ids === 'throw,glass', `다른 번외 고르기 ${w}x${h} ${ids} ` + JSON.stringify(l));
      await shot(`pick-${w}x${h}`);
      await I.clickSel('#b-pick [data-back]');
      check(!!(await I.rect('#b-share')), '뒤로 → 버튼이 돌아온다');
    }
    // 값이 비어도 죽지 않는다
    for (const d of ['{ mode: "bonus" }', '{ mode: "bonus", bonus: {} }', '{ mode: "bonus", bonus: { id: "car", lines: [[]] }, photo: null }', '{ mode: "rush" }', '{ mode: "rush", photo: "data:image/jpeg;base64,xxxx" }']) {
      const e = await ev(`(async () => { try { __ui.bill(${d}); for (let i = 0; i < 80 && !document.getElementById('b-card').classList.contains('ready'); i++) await new Promise((r) => setTimeout(r, 100)); return document.getElementById('b-card').classList.contains('ready') ? '' : 'no card'; } catch (e) { return String(e); } })()`);
      check(!e, '빈 값 ' + d + ' ' + e);
    }
    await ev('__ui.bill(null); __ui.title(true, {}); true');
    await size(W, H);
  }
  // ---------------------------------------------------------------- (d) 공유 · 저장 · 복사 (가짜 공유 창 / 저장 누름 엿보기)
  if (run('share')) {
    await ev(`(() => { window.__log = { share: [], saves: [], copies: [] };
      HTMLAnchorElement.prototype.__click = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { if (this.download) __log.saves.push({ name: this.download, href: this.href }); else this.__click(); };
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t) => { __log.copies.push(t); } } });
      window.__fake = (mode) => { // null: 공유 없음, 'text': 글자만, 'file': 파일도, 'abort': 닫음, 'fail': 거절
        const def = (k, v) => Object.defineProperty(navigator, k, { configurable: true, value: v });
        def('share', mode ? async (d) => { __log.share.push({ text: d.text, url: d.url, files: (d.files || []).map((f) => [f.name, f.type, f.size]) }); if (mode === 'abort') throw new DOMException('x', 'AbortError'); if (mode === 'fail') throw new DOMException('x', 'NotAllowedError'); } : undefined);
        def('canShare', mode && mode !== 'text' ? (d) => !!(d && d.files && d.files.length) : undefined); }; return true; })()`);
    const show = async (key, mode) => { await ev(`__fake(${JSON.stringify(mode)}); __log.share.length = __log.saves.length = __log.copies.length = 0; __ui.title(false); __ui.bill(Object.assign({}, __bills.${key}, { photo: __photo })); true`); await I.waitFor('document.getElementById("b-card").classList.contains("ready")', 25000); await sleep(1300); };
    const L = () => ev('JSON.parse(JSON.stringify(Object.assign({ open: !document.getElementById("share").hidden }, __log)))');
    await show('story', null);
    let l = await L();
    check(!l.share.length && !l.saves.length && !l.copies.length && !l.open, '누르기 전에는 저장 · 공유 · 복사가 없다');
    await I.clickSel('#b-share'); await sleep(300); l = await L();
    check(l.open && !l.saves.length && !l.copies.length && !(await I.rect('#s-send')), '공유 API 없음: 고르는 창만 열린다');
    await shot('share-sheet');
    for (const [w, h] of [[844, 390], [390, 844], [390, 664]]) { await size(w, h); await sleep(250); const q = await layout('#share'); const im = await ev('(() => { const r = document.getElementById("s-img").getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), in: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight }; })()'); check(okL(q) && im.in && im.h > 200 && Math.abs(im.w / im.h - 0.8) < 0.03, `카드 창 ${w}x${h} ` + JSON.stringify({ q, im })); await shot(`share-sheet-${w}x${h}`); }
    await size(W, H); await sleep(200);
    await I.clickSel('#s-save'); l = await L();
    check(l.saves.length === 1 && /\.jpg$/.test(l.saves[0].name) && /^blob:/.test(l.saves[0].href), '이미지 저장 ' + JSON.stringify(l.saves));
    await I.clickSel('#s-copy'); await sleep(100); l = await L();
    check(l.copies.length === 1 && /레벨 3/.test(l.copies[0]) && /http/.test(l.copies[0]), '글자 복사 ' + JSON.stringify(l.copies));
    await I.tap('Escape'); await sleep(100); check(!(await L()).open, 'Esc 로 닫힘');
    await show('car', 'file'); await I.clickSel('#b-share'); await sleep(400); l = await L();
    check(l.share.length === 1 && l.share[0].files.length === 1 && l.share[0].files[0][1] === 'image/jpeg' && /차 뿌수기/.test(l.share[0].text) && /http/.test(l.share[0].text) && !l.open && !l.saves.length, '파일 공유 됨: 이미지 + 글자 ' + JSON.stringify(l.share));
    await show('car', 'abort'); await I.clickSel('#b-share'); await sleep(400); l = await L();
    check(l.share.length === 1 && !l.open && !l.copies.length && !l.saves.length, '공유 창을 닫으면 아무 일도 없다');
    await show('car', 'fail'); await I.clickSel('#b-share'); await sleep(400); check((await L()).open, '공유가 거절되면 저장 · 복사 창');
    await show('car', 'text'); await I.clickSel('#b-share'); await sleep(400); check((await L()).open, '글자 공유만 되는 곳: 저장 · 복사 창');
    // 카드를 못 만들 때: 예전 글자 공유
    await ev('window.__tb = HTMLCanvasElement.prototype.toBlob; HTMLCanvasElement.prototype.toBlob = function (f) { f(null); }; __fake("file"); __log.share.length = 0; __ui.bill(Object.assign({}, __bills.plain, { photo: null })); true'); await sleep(1500);
    check(await ev('document.getElementById("b-card").hidden'), '카드 실패: 미리보기 없음');
    await I.clickSel('#b-share'); await sleep(300); l = await L();
    check(l.share.length === 1 && !l.share[0].files.length && /피해 청구서/.test(l.share[0].text) && l.share[0].url, '카드 실패: 글자 공유로 ' + JSON.stringify(l.share));
    await ev('HTMLCanvasElement.prototype.toBlob = __tb; HTMLAnchorElement.prototype.click = HTMLAnchorElement.prototype.__click; __ui.bill(null); __ui.title(true, {}); true');
  }
  let errs = await ev('JSON.stringify(__ppg.errors)');
  check(errs === '[]', '게임 오류 없음 ' + errs);

  // ---------------------------------------------------------------- (b-2) 디버그 아닌 실제 한 판
  if (run('real')) {
    await size(W, H);
    const base = await ev('location.origin + "/"');
    await send('Page.navigate', { url: base + '?real=1' }); await sleep(800);
    await I.waitFor('!window.__ppg && !!document.getElementById("title") && !document.getElementById("title").hidden && document.getElementById("boot").hidden', 40000);
    await ev(mods);
    const attr = await ev('(() => { const c = document.getElementById("cv"); const g = c.getContext("webgl2"); return g ? g.getContextAttributes().preserveDrawingBuffer : "none"; })()');
    check(attr === false, '디버그 아님: preserveDrawingBuffer ' + attr);
    await I.clickSel('#title [data-mode="rush"]');
    await I.waitFor('!document.getElementById("hud").hidden && document.getElementById("fade").hidden && !document.getElementById("timer").hidden', 40000);
    // 앞으로 걸으며 계속 때린다
    const t0 = Date.now();
    let inf = null;
    while (Date.now() - t0 < 60000) {
      const k = ['KeyW', 'KeyA', 'KeyD'][Math.floor((Date.now() - t0) / 2500) % 3];
      await I.down(k); for (let i = 0; i < 4; i++) { await I.tap('KeyZ'); await sleep(170); await I.tap('KeyX'); await sleep(170); } await I.up(k);
      inf = await ev('__ph.info()'); if (inf.has && Date.now() - t0 > 12000) break;
    }
    log('사진 정보', JSON.stringify(inf), '피해액', await ev('document.getElementById("money-val").textContent'));
    check(inf && inf.has, '실제 판에서 사진이 찍혔다');
    if (await ev('document.getElementById("bill").hidden')) { await I.tap('KeyP'); await I.clickSel('#p-quit'); }
    await I.waitFor('!document.getElementById("bill").hidden && document.getElementById("b-card").classList.contains("ready")', 20000); await sleep(1200);
    const px = await ev(`(async () => { const u = __ph.best(); if (!u) return null; const im = new Image(); im.src = u; await im.decode(); const c = document.createElement('canvas'); c.width = 64; c.height = 36; const g = c.getContext('2d'); g.drawImage(im, 0, 0, 64, 36); const d = g.getImageData(0, 0, 64, 36).data; let s = 0, black = 0; const set = new Set(); for (let i = 0; i < d.length; i += 4) { const l = d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11; s += l; if (l < 6) black++; set.add((d[i] >> 4) + ',' + (d[i + 1] >> 4) + ',' + (d[i + 2] >> 4)); } const f = await (await fetch(document.getElementById('b-card-img').src)).blob(); return { mean: Math.round(s / 2304), blackPct: Math.round(black / 23.04), colors: set.size, url: u, card: await new Promise((r) => { const q = new FileReader(); q.onload = () => r(q.result); q.readAsDataURL(f); }) }; })()`);
    if (px) { saveB64('real-photo.jpg', px.url); saveB64('real-card.jpg', px.card); }
    check(px && px.mean > 25 && px.blackPct < 60 && px.colors > 20, '디버그 아닌 사진 픽셀 ' + JSON.stringify(px && { mean: px.mean, blackPct: px.blackPct, colors: px.colors }));
    await shot('real-bill');
    // 첫 화면 버튼으로 번외 한 판: 표시 → 결과 → 다른 번외
    await I.clickSel('#b-title'); await I.waitFor('!document.getElementById("title").hidden', 15000);
    await I.clickSel('#t-bonus [data-bonus="glass"]');
    await I.waitFor('!document.getElementById("bhud").hidden && document.getElementById("fade").hidden', 30000);
    check(!(await I.rect('#stress')) && !(await I.rect('#hearts')) && !(await I.rect('#money')), '실제 번외: 스트레스 · 기력 · 피해액 숨김');
    await I.down('KeyW'); const t1 = Date.now();
    while (Date.now() - t1 < 70000 && await ev('document.getElementById("bill").hidden')) { await I.tap('KeyZ'); await sleep(160); await I.tap('KeyX'); await sleep(160); if (Date.now() - t1 > 9000 && Date.now() - t1 < 9800) await shot('real-bonus-hud'); }
    await I.up('KeyW');
    await I.waitFor('!document.getElementById("bill").hidden && document.getElementById("b-card").classList.contains("ready")', 30000); await sleep(1200);
    const bz = await ev('({ h: document.getElementById("r-h").textContent, s: document.getElementById("r-score").textContent, rows: document.querySelectorAll("#r-items tr").length, photo: !!__ph.best(), hud: document.getElementById("bhud").hidden })');
    check(bz.h === '와장창 결과' && /장$/.test(bz.s) && bz.rows > 0 && bz.hud, '실제 번외 결과 ' + JSON.stringify(bz));
    await shot('real-bonus-bill');
    saveB64('real-bonus-card.jpg', await ev('(async () => { const b = await (await fetch(document.getElementById("b-card-img").src)).blob(); return new Promise((r) => { const q = new FileReader(); q.onload = () => r(q.result); q.readAsDataURL(b); }); })()'));
    await I.clickSel('#b-other'); await I.clickSel('#b-pick [data-bonus="throw"]');
    await I.waitFor('document.getElementById("bill").hidden && !document.getElementById("bhud").hidden && !document.getElementById("bh-left").hidden', 30000); await sleep(3500);
    check((await ev('document.querySelectorAll("#bh-left i.on").length')) === 5, '다른 번외 → 멀리 던지기, 남은 기회 5');
    await shot('real-throw-hud');
  }
  if (bad) throw new Error(bad + '건 실패');
};
