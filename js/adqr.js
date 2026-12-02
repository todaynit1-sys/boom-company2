// 회사 뿌개기 — 협찬 광고판 앞에 서면 화면 오른쪽 위에 그 광고의 QR 카드를 띄운다.
// 광고판 포스터에도 진짜 QR 이 그려져 있지만, 카메라가 주인공 뒤 4 m 쯤이라 화면에서는 너무 작다 →
// 휴대폰 카메라로 화면을 찍으면 바로 읽히도록 또렷한 QR (한 칸 = 4 px, 휴대폰 화면은 3 px) 을 따로 보여 준다.
//   adQRFrame(S, P, camera, active)  매 프레임 (main.js frameUI). 가까운 협찬 광고판이 앞에 있으면 카드, 아니면 숨김.
import * as THREE from 'three';
import { ADS } from './art/ads.js';
import { drawQR, qrMatrix } from './art/qr.js';

const PX = 4;          // 캔버스 한 칸 픽셀 (CSS 로 휴대폰은 3/4 크기)
const NEAR = 3.6, FAR = 4.3;  // 나타나는 거리 · 사라지는 거리 (m, 주인공 ↔ 광고판)
let el = null, cv = null, tt = null, cur = null;
const _f = new THREE.Vector3(), _t = new THREE.Vector3();

function ensure() {
  if (el) return el;
  const host = document.querySelector('#hud .hud-tr');
  if (!host) return null;
  el = document.createElement('div');
  el.id = 'adqr'; el.hidden = true;
  el.setAttribute('aria-label', '광고 QR 코드');
  cv = document.createElement('canvas');
  tt = document.createElement('span'); tt.className = 'aq-t';
  const sub = document.createElement('span'); sub.className = 'aq-s'; sub.textContent = '폰 카메라로 찍어 보세요';
  el.append(cv, tt, sub);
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
  }
  el.hidden = false;
}
function hide() { if (el && !el.hidden) el.hidden = true; }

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
