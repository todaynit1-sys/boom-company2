// 회사 뿌개기 — 협찬 광고판 앞에 서면 화면 오른쪽 위에 그 광고의 QR 카드를 띄운다.
// 광고판 포스터에도 진짜 QR 이 그려져 있지만, 카메라가 주인공 뒤 4 m 쯤이라 화면에서는 너무 작다 →
// 휴대폰 카메라로 화면을 찍으면 바로 읽히도록 또렷한 QR (한 칸 = 4 px, 휴대폰 화면은 3 px) 을 따로 보여 준다.
// 카드는 진짜 링크(<a target=_blank rel=noopener>): 휴대폰은 카드를 누르면, PC 는 카드 클릭 또는 Y 키로 광고 링크를 새 탭에 연다.
// (게임 화면 클릭 = 주먹이라 광고판 자체를 눌러 여는 일은 없다: 카드를 직접 누르거나 Y 키를 눌렀을 때만)
//   adQRFrame(S, P, camera, active)  매 프레임 (main.js frameUI). 가까운 협찬 광고판이 앞에 있으면 카드, 아니면 숨김.
//   adQROpen()                       Y 키 (main.js keydown): 카드가 떠 있으면 링크를 새 탭에. 열었으면 true
//   adQRHooks({ beforeOpen })        링크를 열기 직전 (main: 마우스 잠금 풀고 일시정지)
import * as THREE from 'three';
import { ADS } from './art/ads.js';
import { drawQR, qrMatrix } from './art/qr.js';

const PX = 4;          // 캔버스 한 칸 픽셀 (CSS 로 휴대폰은 3/4 크기)
const NEAR = 3.6, FAR = 4.3;  // 나타나는 거리 · 사라지는 거리 (m, 주인공 ↔ 광고판)
let el = null, cv = null, tt = null, hint = null, cur = null;
let hooks = {};
const _f = new THREE.Vector3(), _t = new THREE.Vector3();
const linkOf = (ad) => ad && (ad.link || ad.qr);
const coarse = () => { if (document.documentElement.classList.contains('touch')) return true; try { return matchMedia('(pointer: coarse)').matches; } catch (e) { return false; } };

export function adQRHooks(h) { hooks = h || {}; }

function ensure() {
  if (el) return el;
  const host = document.querySelector('#hud .hud-tr');
  if (!host) return null;
  el = document.createElement('a');
  el.id = 'adqr'; el.hidden = true;
  el.target = '_blank'; el.rel = 'noopener noreferrer';
  cv = document.createElement('canvas');
  cv.setAttribute('aria-hidden', 'true');
  tt = document.createElement('span'); tt.className = 'aq-t';
  const sub = document.createElement('span'); sub.className = 'aq-s'; sub.textContent = '폰 카메라로 찍거나';
  hint = document.createElement('span'); hint.className = 'aq-go';
  el.append(cv, tt, sub, hint);
  // 카드를 누르면 기본 동작(새 탭 열기) 그대로 + 게임 쪽 입력으로는 안 넘긴다
  for (const ev of ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'mousedown']) el.addEventListener(ev, (e) => e.stopPropagation());
  el.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!el.href) { e.preventDefault(); return; }
    try { if (hooks.beforeOpen) hooks.beforeOpen(cur); } catch (err) { /* 그래도 연다 */ }
  });
  host.appendChild(el);
  return el;
}

function show(ad) {
  if (!ensure()) return;
  if (cur !== ad) {
    cur = ad;
    try {
      // 4칸 여백 포함 칸 수 × PX (drawQR 이 흰 바탕 + 여백까지 그린다)
      const n = qrMatrix(ad.qr, 'M').size + 8;
      cv.width = cv.height = n * PX;
      drawQR(cv.getContext('2d'), ad.qr, 0, 0, n * PX, n * PX, 'M');
    } catch (e) { cur = null; el.hidden = true; return; }
    tt.textContent = '';
    const b = document.createElement('b'); b.textContent = '광고';
    tt.append(b, ad.qrLabel || ad.brand);
    const link = linkOf(ad), what = ad.linkText || '링크 열기';
    if (link) el.href = link; else el.removeAttribute('href');
    hint.textContent = link ? (coarse() ? `눌러서 ${what}` : `Y 키 · 클릭으로 ${what}`) : '';
    el.setAttribute('aria-label', `광고: ${ad.qrLabel || ad.brand} — ${link ? what + ' (새 탭)' : 'QR 코드'}`);
  }
  el.hidden = false;
}
function hide() { if (el && !el.hidden) el.hidden = true; }

// Y 키: 키 누름 처리 안에서 부르므로 (사용자 동작) 팝업 차단에 안 걸린다
export function adQROpen() {
  if (!el || el.hidden || !cur) return false;
  const link = linkOf(cur);
  if (!link) return false;
  try { if (hooks.beforeOpen) hooks.beforeOpen(cur); } catch (err) { /* 그래도 연다 */ }
  try { window.open(link, '_blank', 'noopener,noreferrer'); } catch (e) { return false; }
  return true;
}

export function adQRFrame(S, P, camera, active) {
  if (!active || !S) { hide(); return null; }
  if (!S._adSponsors) S._adSponsors = S.phys.records.filter((r) => r.type === 'adBoard' && r.sp && r.sp.opts && ADS[r.sp.opts.ad] && ADS[r.sp.opts.ad].sponsor);
  if (!S._adSponsors.length) { hide(); return null; }
  camera.getWorldDirection(_f);
  let best = null, bd = 1e9;
  const showing = el && !el.hidden;
  for (const r of S._adSponsors) {
    if (r.destroyed || r.removed) continue;
    const p = r.body.position, q = r.body.quaternion;
    const nx = 2 * (q.x * q.z + q.w * q.y), nz = 1 - 2 * (q.x * q.x + q.y * q.y); // 방 쪽 (판의 +z)
    const dx = P.pos.x - p.x, dz = P.pos.z - p.z, d = Math.hypot(dx, dz);
    if (d > (showing ? FAR : NEAR) || dx * nx + dz * nz < 0.25) continue; // 앞쪽에 서 있어야
    _t.set(p.x - camera.position.x, p.y - camera.position.y, p.z - camera.position.z).normalize();
    if (_t.dot(_f) < (showing ? 0.42 : 0.55)) continue; // 화면 쪽을 보고 있어야
    if (d < bd) { bd = d; best = r; }
  }
  if (best) { show(ADS[best.sp.opts.ad]); return best; }
  hide();
  return null;
}
