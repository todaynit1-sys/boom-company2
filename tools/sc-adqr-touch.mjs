// 휴대폰: 협찬 광고판 앞 QR 카드를 손가락으로 누르면 링크가 새 탭으로 (시험에서는 실제로 열지 않는다)
//   PPG_BASE=http://localhost:4262 node tools/drive.mjs tools/sc-adqr-touch.mjs <out> 412x915
import { makeInput } from './inp.mjs';
export default async ({ ev, log, step, send, sleep, shot }) => {
  const I = makeInput({ send, ev, sleep });
  await ev('__ppg.start("free", { floor: "office" })');
  await step(20);
  const b = await ev(`(() => { const r = __ppg.G.S.phys.records.find(r => r.type === 'adBoard' && r.sp.opts.ad === 'ailab'); const q = r.body.quaternion; return { id: r.id, nx: 2 * (q.x * q.z + q.w * q.y), nz: 1 - 2 * (q.x * q.x + q.y * q.y) }; })()`);
  await ev(`__ppg.near(${b.id}, 1.6, [${b.nx}, ${b.nz}])`);
  await ev(`__ppg.look(Math.atan2(${-b.nx}, ${-b.nz}), 0.1)`);
  await step(3);
  const r = await I.rect('#adqr');
  const hint = await ev(`document.querySelector('#adqr .aq-go') && document.querySelector('#adqr .aq-go').textContent`);
  log('card', JSON.stringify(r), hint);
  if (!r) throw new Error('no QR card on phone');
  if (!/눌러서 유튜브 열기/.test(hint)) throw new Error('phone hint wrong: ' + hint);
  const top = await ev(`(() => { const e = document.elementFromPoint(${r.x}, ${r.y}); return !!(e && e.closest('#adqr')); })()`);
  if (!top) throw new Error('card covered on phone');
  await ev(`(() => { window.__cardClicks = 0; addEventListener('click', (e) => { if (e.target.closest && e.target.closest('#adqr')) { e.preventDefault(); __cardClicks++; } }, true); return true; })()`);
  await ev('__ppg.realtime()');
  await I.touch('touchStart', [{ x: r.x, y: r.y, id: 1 }]);
  await I.touch('touchEnd', []);
  await sleep(400);
  const out = await ev('({ clicks: __cardClicks, opened: __ppg.G.adOpened || 0, paused: __ppg.G.paused })');
  log('tap', JSON.stringify(out));
  await shot('phone-card');
  if (out.clicks !== 1 || out.opened !== 1) throw new Error('tap did not open the link');
  log('ALL OK');
};
