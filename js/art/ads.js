// 회사 뿌개기 — 사내 광고판 포스터 (canvas 2D). 크림색 종이 + 사선으로 드는 빛, 굵은 검정 두 줄 제목,
// 오른쪽에 종이를 오려 붙인 듯한 그림 하나. 이 광고들의 브랜드는 전부 지어낸 이름이다 (실제 상표 · 로고 · 주소 없음).
// 진짜 광고(협찬)는 SPONSORS 칸: 그림 파일 + 링크만 넣으면 그림 위 qrRect 자리에 진짜 QR 을 그리고 "광고" 표시를 붙인다.
//   adTex(id)        포스터 텍스처 (광고마다 하나, 광고판끼리 공유). 한글 웹폰트가 늦게 오면 다시 그린다.
//   adAspect(id)     포스터 가로 : 세로 (지어낸 광고 3 : 2, 협찬 광고는 그림 비율) — 광고판 높이 = 폭 / 비율
//   crackTex(stage)  깨짐 겹침 텍스처 1~3단계 (모든 광고판 공유, 같은 씨앗이라 금이 "번져" 보인다)
//   AD_IDS           광고 목록 (배치는 floors/*.js 에서 ad 이름으로 고른다)
import * as THREE from 'three';
import { finishTex, rng, KFONT } from './tex.js';
import { drawQR } from './qr.js';

export const AD_W = 1200, AD_H = 800; // 3 : 2 (광고판 1.5 m × 1.0 m)
const FONT = '"Noto Sans KR", ' + KFONT;

// ---------------------------------------------------------------- 협찬 광고 (진짜 광고 칸)
// img: 그림 파일 (index.html 기준 경로) · size: 그림 픽셀 크기 (판 비율 = 그림 비율, 그림이 오기 전에 판을 만들기 때문)
// qr: QR 로 넣을 링크 · qrRect: [x, y, w, h] 그림 픽셀 — 이 칸을 흰색으로 덮고 4칸 여백 둔 QR 을 가운데에 (가짜 QR 덮기)
// qrLabel: 광고판 앞에 서면 뜨는 QR 카드 글자 (adqr.js) · link: 카드를 누르면(또는 Y 키) 새 탭으로 여는 주소 (없으면 qr)
// respawn: 부서지면 몇 초 뒤 새 광고판으로 다시 걸린다 (toys.js · 협찬 광고만)
// brand · lines · cta · bg · accent: 그림을 못 불러올 때 캔버스로 그리는 대체 포스터 (QR 은 그대로 들어간다)
export const SPONSORS = {
  ailab: {
    sponsor: true, img: 'assets/ads/ai-lab.webp', size: [1672, 941],
    qr: 'https://www.youtube.com/@AI%EC%8B%9C%ED%97%98%EC%97%B0%EA%B5%AC%EC%86%8C', qrRect: [552, 606, 330, 330], qrLabel: 'AI시험연구소 유튜브',
    link: 'https://www.youtube.com/@AI%EC%8B%9C%ED%97%98%EC%97%B0%EA%B5%AC%EC%86%8C', linkText: '유튜브 열기', respawn: [8, 10],
    brand: 'AI시험연구소', lines: ['AI의 원리부터', '내 일에 쓰는 법까지'], cta: '▶ 유튜브에서 보기',
    bg: ['#ffffff', '#eef4ef'], accent: '#14523f',
  },
};

// ---------------------------------------------------------------- 광고 목록
// brand: 작은 상표 글자 · lines: 큰 제목 두 줄 · sub: 가운데 줄 · cta: 왼쪽 아래 화살표 문구 · art: 오른쪽 종이 그림
export const ADS = {
  ask: {
    brand: '물어봐', lines: ['그거,', '물어봤어?'], sub: '글쓰기부터 아이디어 정리까지', cta: '사내 메신저에서 물어보기',
    bg: ['#f6efe1', '#e4d7bf'], accent: '#3faa66', art: drawAsk,
  },
  kaltoe: {
    brand: '칼퇴', lines: ['야근 대신,', '퇴근.'], sub: '6시 정각, 알림 한 번이면 끝', cta: '오늘부터 6시 정각에',
    bg: ['#f8eadf', '#ead1bf'], accent: '#ec6a48', art: drawClock,
  },
  cafe: {
    brand: '얼음콸콸', lines: ['아아 한 잔,', '1,500원.'], sub: '회의 들어가기 전, 3분이면 충분', cta: '1층 로비 카페에서',
    bg: ['#edf2f1', '#d3dedd'], accent: '#5a3a26', art: drawIcedCoffee,
  },
  approval: {
    brand: '결재왕', lines: ['연차 신청,', '아직 결재 중.'], sub: '올린 지 사흘째, 부장님은 회의 중', cta: '결재함 다시 열어 보기',
    bg: ['#efedf4', '#d9d4e4'], accent: '#d6402c', art: drawStamp,
  },
  ramen: {
    brand: '면식이', lines: ['점심은,', '3분이면 돼.'], sub: '탕비실 정수기 옆, 오늘도 그 자리', cta: '탕비실로 가기',
    bg: ['#f8f0da', '#ead9b4'], accent: '#d4382c', art: drawRamen,
  },
};
Object.assign(ADS, SPONSORS);
export const AD_IDS = Object.keys(ADS);
export function adAspect(id) {
  const ad = ADS[id];
  return ad && ad.sponsor ? ad.size[0] / ad.size[1] : AD_W / AD_H;
}

// ---------------------------------------------------------------- 텍스처 (공유 · 폰트 오면 다시 그림)
const TEX = new Map();
export function adTex(id) {
  if (!ADS[id]) id = 'ask';
  let t = TEX.get(id);
  if (t) return t;
  if (ADS[id].sponsor) { t = sponsorTex(ADS[id]); TEX.set(id, t); return t; }
  const c = document.createElement('canvas'); c.width = AD_W; c.height = AD_H;
  drawAd(c.getContext('2d'), ADS[id]);
  t = finishTex(c, { repeat: false, aniso: 8 });
  TEX.set(id, t);
  // 한글 웹폰트는 쓰는 글자 조각만 받아 온다 → 이 광고의 글자로 직접 불러 놓고 다시 그린다
  const ad = ADS[id];
  const text = ad.brand + ad.lines.join('') + ad.sub + ad.cta + '0123456789,.?';
  if (document.fonts && document.fonts.load) {
    Promise.all(['900', '700', '500'].map((w) => document.fonts.load(`${w} 64px "Noto Sans KR"`, text).catch(() => null)))
      .then((r) => { if (r.some((f) => f && f.length)) { drawAd(c.getContext('2d'), ad); t.needsUpdate = true; } })
      .catch(() => {});
  }
  return t;
}
// 협찬 광고: 대체 포스터를 먼저 그려 두고, 그림이 오면 그림 + 진짜 QR + "광고" 표시로 다시 그린다.
// 그림을 못 불러오면 (파일 없음 · 오프라인) 대체 포스터 + QR 그대로 — 게임은 멈추지 않는다.
// 캔버스는 폭 1600 (터치 작은 화면은 1280), 높이는 그림 비율. 그림 좌표 × k = 캔버스 좌표.
function sponsorTex(ad) {
  let small = false;
  try { small = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 900; } catch (e) { /* 그대로 */ }
  const cw = small ? 1280 : 1600, ch = Math.round(cw * ad.size[1] / ad.size[0]), k = cw / ad.size[0];
  const c = document.createElement('canvas'); c.width = cw; c.height = ch;
  const x = c.getContext('2d');
  let img = null;
  const draw = () => {
    x.save();
    x.clearRect(0, 0, cw, ch);
    if (img) { x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, cw, ch); }
    else { x.save(); x.scale(k, k); sponsorFallback(x, ad); x.restore(); }
    const [qx, qy, qw, qh] = ad.qrRect;
    try { drawQR(x, ad.qr, qx * k, qy * k, qw * k, qh * k, 'M'); } catch (e) { /* 링크가 너무 길면 QR 없이 */ }
    x.save(); x.scale(k, k); sponsorLabel(x); x.restore();
    x.restore();
  };
  draw();
  const t = finishTex(c, { repeat: false, aniso: 8 });
  const im = new Image();
  im.decoding = 'async';
  im.onload = () => { if (im.naturalWidth) { img = im; draw(); t.needsUpdate = true; } };
  im.onerror = () => { /* 대체 포스터 그대로 */ };
  im.src = ad.img;
  if (document.fonts && document.fonts.load) {
    const text = ad.brand + ad.lines.join('') + ad.cta + '광고';
    Promise.all(['900', '700'].map((w) => document.fonts.load(`${w} 64px "Noto Sans KR"`, text).catch(() => null)))
      .then((r) => { if (r.some((f) => f && f.length)) { draw(); t.needsUpdate = true; } })
      .catch(() => {});
  }
  t.userData.sponsor = ad;
  t.userData.loaded = () => !!img;
  return t;
}
// 대체 포스터 (그림 좌표계): 흰 종이, 브랜드 · 두 줄 제목 · 화살표 문구 (QR 은 위에서 따로)
function sponsorFallback(x, ad) {
  const [w, h] = ad.size;
  const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, ad.bg[0]); g.addColorStop(1, ad.bg[1]);
  x.fillStyle = g; x.fillRect(0, 0, w, h);
  x.fillStyle = ad.accent; x.globalAlpha = 0.12;
  x.beginPath(); x.arc(w * 0.8, h * 0.5, h * 0.36, 0, Math.PI * 2); x.fill();
  x.globalAlpha = 1;
  x.textAlign = 'left'; x.textBaseline = 'alphabetic';
  setFont(x, 900, 64); x.fillText(ad.brand, 95, 200);
  let size = 120;
  for (const s of ad.lines) { setFont(x, 900, size); while (x.measureText(s).width > w * 0.6 && size > 60) { size -= 4; setFont(x, 900, size); } }
  setFont(x, 900, size);
  x.fillText(ad.lines[0], 90, 410); x.fillText(ad.lines[1], 90, 410 + size * 1.35);
  setFont(x, 700, 52); x.textBaseline = 'middle'; x.fillText(ad.cta, 92, 770);
}
// "광고" 표시: 왼쪽 위 모서리의 작은 딱지
function sponsorLabel(x) {
  x.fillStyle = 'rgba(18,22,20,0.62)';
  rr(x, 24, 22, 88, 44, 22); x.fill();
  x.fillStyle = '#ffffff'; setFont(x, 700, 27); x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText('광고', 68, 45);
}
export function adFontsReady() {
  if (!document.fonts || !document.fonts.check) return true;
  return document.fonts.check('900 64px "Noto Sans KR"', '그거');
}

function drawAd(x, ad) {
  const w = AD_W, h = AD_H;
  x.save();
  x.clearRect(0, 0, w, h);
  paper(x, w, h, ad.bg);
  // 오른쪽 그림 (글자 밑에 깔리지 않게 먼저)
  ad.art(x, 905, 395, 400, ad);
  // 상표
  const L = 84;
  x.fillStyle = ad.accent;
  brandMark(x, L + 15, 112, ad);
  x.fillStyle = '#1b1b1b';
  setFont(x, 800, 38); x.textAlign = 'left'; x.textBaseline = 'middle';
  spacing(x, -0.5);
  x.fillText(ad.brand, L + 44, 113);
  // 큰 제목 두 줄 (두 줄이 같은 크기로, 넓이에 맞춰 줄인다)
  let size = 132;
  for (const s of ad.lines) { setFont(x, 900, size); spacing(x, -6); while (x.measureText(s).width > 640 && size > 70) { size -= 4; setFont(x, 900, size); } }
  x.fillStyle = '#141414'; x.textBaseline = 'alphabetic';
  setFont(x, 900, size); spacing(x, -6);
  x.fillText(ad.lines[0], L - 4, 300);
  x.fillText(ad.lines[1], L - 4, 300 + size * 1.12);
  // 가운데 줄
  spacing(x, -1);
  setFont(x, 700, 40); x.fillStyle = '#2b2b2b';
  x.fillText(ad.sub, L, 300 + size * 1.12 + 92);
  // 왼쪽 아래: 화살표 문구
  setFont(x, 700, 28); x.fillStyle = '#2a2a2a'; spacing(x, 0);
  x.textBaseline = 'middle';
  x.fillText(ad.cta, L, 712);
  const tx = L + x.measureText(ad.cta).width + 26;
  x.strokeStyle = '#2a2a2a'; x.lineWidth = 3; x.lineCap = 'round';
  x.beginPath(); x.moveTo(tx, 712); x.lineTo(tx + 230, 712); x.stroke();
  x.beginPath(); x.moveTo(tx + 216, 702); x.lineTo(tx + 231, 712); x.lineTo(tx + 216, 722); x.stroke();
  spacing(x, 0);
  x.restore();
}
function setFont(x, wt, px) { x.font = `${wt} ${px}px ${FONT}`; }
function spacing(x, px) { if ('letterSpacing' in x) x.letterSpacing = px + 'px'; }

// 크림색 종이: 바탕 그라데이션 + 사선 빛줄기 + 창틀 그림자 + 결
function paper(x, w, h, [c0, c1]) {
  const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, c0); g.addColorStop(1, c1);
  x.fillStyle = g; x.fillRect(0, 0, w, h);
  x.save();
  x.translate(w * 0.42, h * 0.3); x.rotate(-0.62);
  const lg = x.createLinearGradient(0, -260, 0, 260);
  lg.addColorStop(0, 'rgba(255,252,244,0)'); lg.addColorStop(0.45, 'rgba(255,252,244,0.55)'); lg.addColorStop(0.55, 'rgba(255,252,244,0.5)'); lg.addColorStop(1, 'rgba(255,252,244,0)');
  x.fillStyle = lg; x.fillRect(-1400, -260, 2800, 520);
  // 창틀 그림자 두 줄 (부드럽게)
  for (const [y, a] of [[420, 0.07], [560, 0.05]]) {
    const sg = x.createLinearGradient(0, y - 60, 0, y + 60);
    sg.addColorStop(0, 'rgba(70,52,30,0)'); sg.addColorStop(0.5, `rgba(70,52,30,${a})`); sg.addColorStop(1, 'rgba(70,52,30,0)');
    x.fillStyle = sg; x.fillRect(-1400, y - 60, 2800, 120);
  }
  x.restore();
  // 가장자리 살짝 어둡게
  const vg = x.createRadialGradient(w * 0.45, h * 0.42, h * 0.3, w * 0.5, h * 0.5, w * 0.78);
  vg.addColorStop(0, 'rgba(60,40,20,0)'); vg.addColorStop(1, 'rgba(60,40,20,0.16)');
  x.fillStyle = vg; x.fillRect(0, 0, w, h);
  // 종이 결
  const r = rng(91);
  for (let i = 0; i < 7000; i++) { x.fillStyle = r() < 0.5 ? 'rgba(90,70,40,0.05)' : 'rgba(255,255,255,0.08)'; x.fillRect(r() * w, r() * h, 1.6, 1.6); }
}

function brandMark(x, cx, cy, ad) {
  x.save();
  x.beginPath(); x.arc(cx, cy, 15, 0, Math.PI * 2); x.fill();
  if (ad.art === drawAsk) { x.beginPath(); x.moveTo(cx - 12, cy + 7); x.lineTo(cx - 17, cy + 17); x.lineTo(cx - 4, cy + 12); x.fill(); }
  x.fillStyle = '#ffffff'; x.beginPath(); x.arc(cx, cy, 5, 0, Math.PI * 2); x.fill();
  x.restore();
}

// ---------------------------------------------------------------- 종이 오리기 도구
// 면 하나: 그림자(종이 위로 떨어지는) → 두께(어두운 옆면을 몇 겹) → 앞면(빛 받는 그라데이션) → 테두리 하이라이트
function cutFill(x, path, { face, side, depth = 9, shadow = 0.32, light = null }) {
  x.save();
  x.shadowColor = `rgba(60,40,20,${shadow})`; x.shadowBlur = 34; x.shadowOffsetX = 20; x.shadowOffsetY = 26;
  x.fillStyle = side; path(); x.fill();
  x.restore();
  x.fillStyle = side;
  for (let i = depth; i > 0; i--) { x.save(); x.translate(i * 0.6, i * 0.8); path(); x.fill(); x.restore(); }
  x.fillStyle = face; path(); x.fill();
  if (light) { x.save(); path(); x.clip(); x.fillStyle = light; x.fillRect(0, 0, AD_W, AD_H); x.restore(); }
  x.save(); x.strokeStyle = 'rgba(255,255,255,0.45)'; x.lineWidth = 2.2; x.translate(-1, -1); path(); x.stroke(); x.restore();
}
// 띠 (종이 리본을 세워 말아 놓은 모양): 그림자 → 두께 → 바깥 면 → 안쪽 말린 면 → 윗변 하이라이트
function cutStroke(x, path, width, { face, inner, side, shadow = 0.3 }) {
  x.save(); x.lineCap = 'round'; x.lineJoin = 'round';
  x.save(); x.shadowColor = `rgba(50,40,20,${shadow})`; x.shadowBlur = 38; x.shadowOffsetX = 22; x.shadowOffsetY = 30;
  x.strokeStyle = side; x.lineWidth = width; path(); x.stroke(); x.restore();
  x.strokeStyle = side;
  for (let i = 10; i > 0; i--) { x.save(); x.translate(i * 0.7, i * 0.95); x.lineWidth = width; path(); x.stroke(); x.restore(); }
  x.strokeStyle = face; x.lineWidth = width; path(); x.stroke();
  x.strokeStyle = inner; x.lineWidth = width * 0.42; x.save(); x.translate(width * 0.12, width * 0.14); path(); x.stroke(); x.restore();
  x.strokeStyle = 'rgba(255,255,255,0.5)'; x.lineWidth = 3.5; x.save(); x.translate(-width * 0.3, -width * 0.32); path(); x.stroke(); x.restore();
  x.restore();
}
const lin = (x, x0, y0, x1, y1, stops) => { const g = x.createLinearGradient(x0, y0, x1, y1); stops.forEach(([o, c]) => g.addColorStop(o, c)); return g; };
function rr(x, X, Y, W, H, r) { x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + W, Y, X + W, Y + H, r); x.arcTo(X + W, Y + H, X, Y + H, r); x.arcTo(X, Y + H, X, Y, r); x.arcTo(X, Y, X + W, Y, r); x.closePath(); }

// ---------------------------------------------------------------- 그림 1: 말린 초록 종이 리본 물음표 (윗부분이 말풍선)
function drawAsk(x, cx, cy, s) {
  const PI = Math.PI;
  const bx = cx + 0.02 * s, by = cy - 0.2 * s, r = 0.3 * s;
  const a0 = 0.72 * PI, a1 = 2.28 * PI;
  const ex = bx + r * Math.cos(a1), ey = by + r * Math.sin(a1);
  const tx = -Math.sin(a1), ty = Math.cos(a1); // 원이 끝나는 방향 (왼쪽 아래) → 줄기로 부드럽게 이어진다
  const path = () => {
    x.beginPath();
    x.moveTo(bx - 0.37 * s, by + 0.37 * s);                         // 말풍선 꼬리 끝
    x.lineTo(bx + r * Math.cos(a0), by + r * Math.sin(a0));
    x.arc(bx, by, r, a0, a1, false);                                // 위로 한 바퀴 → 오른쪽 아래
    x.bezierCurveTo(ex + tx * 0.12 * s, ey + ty * 0.12 * s, cx + 0.0 * s, cy + 0.15 * s, cx, cy + 0.31 * s); // 줄기
  };
  cutStroke(x, path, 0.15 * s, {
    face: lin(x, cx - s * 0.4, cy - s * 0.5, cx + s * 0.4, cy + s * 0.4, [[0, '#7fd08f'], [0.5, '#45b267'], [1, '#2f8f50']]),
    inner: 'rgba(28,110,60,0.55)', side: '#246f3f',
  });
  // 점: 둥글게 오린 종이
  const dot = () => { x.beginPath(); x.ellipse(cx - 0.01 * s, cy + 0.5 * s, 0.085 * s, 0.08 * s, 0, 0, PI * 2); };
  cutFill(x, dot, { face: lin(x, cx - 0.1 * s, cy + 0.42 * s, cx + 0.1 * s, cy + 0.58 * s, [[0, '#86d696'], [1, '#33955a']]), side: '#246f3f', depth: 8 });
}

// 그림 2: 종이 자명종 (6시 정각)
function drawClock(x, cx, cy, s, ad) {
  const PI = Math.PI, R = 0.36 * s;
  // 종 두 개 + 다리
  for (const k of [-1, 1]) {
    const bell = () => { x.beginPath(); x.arc(cx + k * 0.25 * s, cy - 0.33 * s, 0.11 * s, PI, 0); x.closePath(); };
    x.save(); x.translate(cx + k * 0.25 * s, cy - 0.33 * s); x.rotate(k * 0.55); x.translate(-(cx + k * 0.25 * s), -(cy - 0.33 * s));
    cutFill(x, bell, { face: lin(x, 0, cy - 0.45 * s, 0, cy - 0.3 * s, [[0, '#f59a7c'], [1, '#d9573a']]), side: '#a8402a', depth: 6 });
    x.restore();
    const leg = () => { x.beginPath(); x.moveTo(cx + k * 0.2 * s, cy + 0.3 * s); x.lineTo(cx + k * 0.3 * s, cy + 0.47 * s); x.lineTo(cx + k * 0.23 * s, cy + 0.47 * s); x.lineTo(cx + k * 0.14 * s, cy + 0.32 * s); x.closePath(); };
    cutFill(x, leg, { face: '#d9573a', side: '#a8402a', depth: 5 });
  }
  const body = () => { x.beginPath(); x.arc(cx, cy, R, 0, PI * 2); };
  cutFill(x, body, { face: lin(x, cx - R, cy - R, cx + R, cy + R, [[0, '#f7957a'], [0.55, ad.accent], [1, '#c94a2f']]), side: '#a8402a', depth: 11 });
  const faceP = () => { x.beginPath(); x.arc(cx, cy, R * 0.78, 0, PI * 2); };
  cutFill(x, faceP, { face: lin(x, cx - R, cy - R, cx + R, cy + R, [[0, '#fffaf1'], [1, '#efe4d2']]), side: '#d9c8ae', depth: 4, shadow: 0.18 });
  x.fillStyle = '#3a2a22';
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * PI * 2, big = i % 3 === 0;
    x.save(); x.translate(cx + Math.sin(a) * R * 0.66, cy - Math.cos(a) * R * 0.66); x.rotate(a);
    x.fillRect(-(big ? 4 : 2.5), -(big ? 11 : 7), big ? 8 : 5, big ? 22 : 14); x.restore();
  }
  // 바늘: 6시 정각 (분침 12, 시침 6)
  const hand = (len, wid, a) => () => { x.save(); x.translate(cx, cy); x.rotate(a); x.beginPath(); rr(x, -wid / 2, -len, wid, len + wid * 0.6, wid / 2); x.restore(); };
  cutFill(x, hand(R * 0.62, 13, 0), { face: '#2b2b2b', side: '#111', depth: 3, shadow: 0.25 });
  cutFill(x, hand(R * 0.42, 17, PI), { face: '#2b2b2b', side: '#111', depth: 3, shadow: 0.25 });
  x.fillStyle = ad.accent; x.beginPath(); x.arc(cx, cy, 10, 0, PI * 2); x.fill();
}

// 그림 3: 종이 아이스 아메리카노
function drawIcedCoffee(x, cx, cy, s) {
  const top = cy - 0.36 * s, bot = cy + 0.46 * s, tw = 0.29 * s, bw = 0.21 * s;
  // 빨대
  const straw = () => { x.beginPath(); x.moveTo(cx + 0.04 * s, top - 0.02 * s); x.lineTo(cx + 0.17 * s, top - 0.36 * s); x.lineTo(cx + 0.22 * s, top - 0.34 * s); x.lineTo(cx + 0.09 * s, top); x.closePath(); };
  cutFill(x, straw, { face: lin(x, cx, top - 0.3 * s, cx + 0.2 * s, top, [[0, '#4fb8c9'], [1, '#2c8da0']]), side: '#1f6878', depth: 5 });
  const cup = () => { x.beginPath(); x.moveTo(cx - tw, top); x.lineTo(cx + tw, top); x.lineTo(cx + bw, bot); x.lineTo(cx - bw, bot); x.closePath(); };
  cutFill(x, cup, { face: lin(x, cx - tw, top, cx + tw, bot, [[0, '#f3fbfc'], [1, '#c9dfe2']]), side: '#9db8bc', depth: 9 });
  // 커피 (컵 안 아래 3/4)
  const ly = top + 0.2 * s, k = (ly - top) / (bot - top), lw = tw + (bw - tw) * k;
  const coffee = () => { x.beginPath(); x.moveTo(cx - lw + 12, ly); x.lineTo(cx + lw - 12, ly); x.lineTo(cx + bw - 10, bot - 12); x.lineTo(cx - bw + 10, bot - 12); x.closePath(); };
  cutFill(x, coffee, { face: lin(x, cx, ly, cx, bot, [[0, '#8a5634'], [1, '#3e2416']]), side: '#2a170d', depth: 4, shadow: 0.15 });
  // 얼음
  [[-0.1, 0.0, 0.3], [0.09, 0.05, -0.2], [-0.02, 0.17, 0.1]].forEach(([dx, dy, a]) => {
    const ice = () => { x.save(); x.translate(cx + dx * s, ly + dy * s); x.rotate(a); x.beginPath(); rr(x, -0.07 * s, -0.07 * s, 0.14 * s, 0.14 * s, 10); x.restore(); };
    cutFill(x, ice, { face: 'rgba(235,248,250,0.92)', side: 'rgba(160,190,196,0.9)', depth: 4, shadow: 0.12 });
  });
  // 뚜껑 띠
  const lid = () => { x.beginPath(); rr(x, cx - tw - 12, top - 26, (tw + 12) * 2, 30, 12); };
  cutFill(x, lid, { face: lin(x, 0, top - 26, 0, top + 4, [[0, '#ffffff'], [1, '#d9e7ea']]), side: '#a9c1c5', depth: 5 });
  // 가격 꼬리표
  const tag = () => { x.beginPath(); x.arc(cx - 0.3 * s, cy + 0.33 * s, 0.13 * s, 0, Math.PI * 2); };
  x.save(); cutFill(x, tag, { face: lin(x, 0, cy + 0.2 * s, 0, cy + 0.46 * s, [[0, '#ffd45e'], [1, '#f0a92c']]), side: '#b97a14', depth: 6 }); x.restore();
  x.fillStyle = '#3a2410'; x.textAlign = 'center'; x.textBaseline = 'middle';
  setFont(x, 900, 34); spacing(x, -1); x.fillText('1,500', cx - 0.3 * s, cy + 0.33 * s); spacing(x, 0);
}

// 그림 4: 종이 서류 + 빨간 "결재 중" 도장
function drawStamp(x, cx, cy, s, ad) {
  const W = 0.56 * s, H = 0.74 * s, X = cx - W / 2 - 0.04 * s, Y = cy - H / 2;
  x.save(); x.translate(cx, cy); x.rotate(-0.08); x.translate(-cx, -cy);
  const sheet = () => { x.beginPath(); x.moveTo(X, Y); x.lineTo(X + W - 50, Y); x.lineTo(X + W, Y + 50); x.lineTo(X + W, Y + H); x.lineTo(X, Y + H); x.closePath(); };
  cutFill(x, sheet, { face: lin(x, X, Y, X + W, Y + H, [[0, '#ffffff'], [1, '#e9e4da']]), side: '#c9c0b0', depth: 7 });
  const fold = () => { x.beginPath(); x.moveTo(X + W - 50, Y); x.lineTo(X + W - 50, Y + 50); x.lineTo(X + W, Y + 50); x.closePath(); };
  cutFill(x, fold, { face: '#ddd5c6', side: '#b8ae9c', depth: 2, shadow: 0.12 });
  x.fillStyle = '#2b2b2b'; setFont(x, 900, 34); x.textAlign = 'left'; x.textBaseline = 'middle'; x.fillText('휴가 신청서', X + 34, Y + 56);
  x.fillStyle = 'rgba(60,60,70,0.28)';
  for (let i = 0; i < 6; i++) x.fillRect(X + 34, Y + 104 + i * 30, W - 68 - (i % 3) * 40, 9);
  x.strokeStyle = 'rgba(60,60,70,0.4)'; x.lineWidth = 2;
  for (let i = 0; i < 3; i++) x.strokeRect(X + W - 228 + i * 66, Y + H - 116, 60, 70);
  x.restore();
  // 도장
  const sx = cx + 0.13 * s, sy = cy + 0.14 * s, R = 0.2 * s;
  x.save(); x.translate(sx, sy); x.rotate(-0.32);
  x.shadowColor = 'rgba(120,20,10,0.25)'; x.shadowBlur = 6;
  x.strokeStyle = ad.accent; x.lineWidth = 12; x.beginPath(); x.arc(0, 0, R, 0, Math.PI * 2); x.stroke();
  x.lineWidth = 4; x.beginPath(); x.arc(0, 0, R - 16, 0, Math.PI * 2); x.stroke();
  x.fillStyle = ad.accent; x.textAlign = 'center'; x.textBaseline = 'middle'; setFont(x, 900, 54); spacing(x, -2);
  x.fillText('결재 중', 0, 4); spacing(x, 0);
  // 찍힌 자국 (잉크가 빠진 점)
  x.shadowBlur = 0; x.globalCompositeOperation = 'destination-out';
  const r = rng(7); for (let i = 0; i < 260; i++) { x.fillStyle = `rgba(0,0,0,${0.3 + r() * 0.6})`; const a = r() * 6.28, d = r() * (R + 8); x.fillRect(Math.cos(a) * d, Math.sin(a) * d, 2 + r() * 3, 2 + r() * 3); }
  x.restore();
  // destination-out 은 종이까지 지우므로, 지운 자리에 종이색을 다시 깐다
  x.save(); x.globalCompositeOperation = 'destination-over'; x.fillStyle = '#e9e4da'; x.fillRect(0, 0, AD_W, AD_H); x.restore();
}

// 그림 5: 종이 컵라면 (뚜껑 반쯤 열림 + 김 + 나무젓가락)
function drawRamen(x, cx, cy, s, ad) {
  const top = cy - 0.12 * s, bot = cy + 0.46 * s, tw = 0.34 * s, bw = 0.25 * s;
  // 김
  for (const [dx, ph] of [[-0.12, 0], [0.04, 1.4], [0.18, 2.6]]) {
    const steam = () => { x.beginPath(); const x0 = cx + dx * s; x.moveTo(x0, top - 0.08 * s); for (let k = 1; k <= 8; k++) x.lineTo(x0 + Math.sin(k * 0.9 + ph) * 0.04 * s, top - 0.08 * s - k * 0.042 * s); };
    cutStroke(x, steam, 0.035 * s, { face: 'rgba(255,255,255,0.95)', inner: 'rgba(220,220,220,0.4)', side: 'rgba(190,180,160,0.6)', shadow: 0.12 });
  }
  const cup = () => { x.beginPath(); x.moveTo(cx - tw, top); x.lineTo(cx + tw, top); x.lineTo(cx + bw, bot); x.lineTo(cx - bw, bot); x.closePath(); };
  cutFill(x, cup, { face: lin(x, cx - tw, top, cx + tw, bot, [[0, '#ffffff'], [1, '#e8e1d4']]), side: '#bfb4a2', depth: 10 });
  // 빨간 띠 두 줄
  for (const [y0, y1] of [[0.1, 0.2], [0.33, 0.37]]) {
    const ya = top + y0 * s, yb = top + y1 * s, ka = (ya - top) / (bot - top), kb = (yb - top) / (bot - top);
    const wa = tw + (bw - tw) * ka, wb = tw + (bw - tw) * kb;
    x.fillStyle = ad.accent; x.beginPath(); x.moveTo(cx - wa, ya); x.lineTo(cx + wa, ya); x.lineTo(cx + wb, yb); x.lineTo(cx - wb, yb); x.closePath(); x.fill();
  }
  x.fillStyle = '#ffffff'; setFont(x, 900, 30); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('3분', cx, top + 0.15 * s);
  // 뚜껑 (반쯤 들림)
  const lid = () => { x.save(); x.translate(cx + tw * 0.15, top - 0.02 * s); x.rotate(-0.38); x.beginPath(); x.ellipse(0, 0, tw * 1.02, 0.07 * s, 0, 0, Math.PI * 2); x.restore(); };
  cutFill(x, lid, { face: lin(x, cx - tw, top - 0.1 * s, cx + tw, top, [[0, '#fff7e0'], [1, '#e9cf8f']]), side: '#b99a52', depth: 6 });
  // 나무젓가락
  for (const k of [0, 1]) {
    const stick = () => { x.save(); x.translate(cx - 0.42 * s, top + 0.02 * s + k * 18); x.rotate(-0.16 - k * 0.05); x.beginPath(); rr(x, 0, -6, 0.88 * s, 12, 6); x.restore(); };
    cutFill(x, stick, { face: lin(x, cx - 0.4 * s, 0, cx + 0.4 * s, 0, [[0, '#f1d8a8'], [1, '#d1ac6c']]), side: '#a07a3c', depth: 4, shadow: 0.22 });
  }
}

// ---------------------------------------------------------------- 깨짐 겹침 (투명 바탕, 1~3 단계)
const CRACK = [];
export function crackTex(stage) {
  stage = Math.max(1, Math.min(3, stage | 0));
  if (CRACK[stage]) return CRACK[stage];
  const w = 1024, h = 683;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d');
  const r = rng(1234);
  const ox = w * 0.4, oy = h * 0.44;
  const reach = [0, 0.3, 0.62, 1.0][stage];
  // 금 (같은 씨앗 → 단계마다 같은 금이 더 길게)
  const rays = [];
  const n = 11;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + (r() - 0.5) * 0.5, L = 260 + r() * 520;
    const pts = [[ox, oy]];
    let px = ox, py = oy, aa = a;
    const seg = 9;
    for (let k = 1; k <= seg; k++) { aa += (r() - 0.5) * 0.45; px += Math.cos(aa) * L / seg; py += Math.sin(aa) * L / seg; pts.push([px, py]); }
    const br = [];
    for (let k = 2; k < seg; k += 2 + ((r() * 2) | 0)) { const ba = aa + (r() < 0.5 ? 0.7 : -0.7), bl = 40 + r() * 120; br.push({ k, pts: [pts[k], [pts[k][0] + Math.cos(ba) * bl, pts[k][1] + Math.sin(ba) * bl], [pts[k][0] + Math.cos(ba + 0.3) * bl * 1.7, pts[k][1] + Math.sin(ba + 0.3) * bl * 1.7]] }); }
    rays.push({ pts, br });
  }
  const line = (pts, upto) => {
    x.beginPath(); x.moveTo(pts[0][0], pts[0][1]);
    const m = Math.max(1, Math.round((pts.length - 1) * upto));
    for (let k = 1; k <= m; k++) x.lineTo(pts[k][0], pts[k][1]);
    for (const [col, lw, d] of [['rgba(20,20,24,0.55)', 4.2, 1.2], ['rgba(255,255,255,0.9)', 1.6, -0.6]]) { x.save(); x.translate(d, d); x.strokeStyle = col; x.lineWidth = lw; x.stroke(); x.restore(); }
  };
  x.lineJoin = 'round'; x.lineCap = 'round';
  // 3단계: 떨어져 나간 조각 (안쪽 어두운 데가 보인다)
  if (stage >= 3) {
    x.fillStyle = 'rgba(18,18,22,0.88)';
    for (const [dx, dy, s] of [[0, 0, 46], [120, -70, 30], [-150, 90, 36], [210, 120, 26]]) {
      x.beginPath(); for (let k = 0; k < 7; k++) { const a = k / 7 * Math.PI * 2, rr2 = s * (0.6 + r() * 0.6); x[k ? 'lineTo' : 'moveTo'](ox + dx + Math.cos(a) * rr2, oy + dy + Math.sin(a) * rr2); } x.closePath(); x.fill();
    }
  }
  for (const ray of rays) {
    line(ray.pts, reach);
    for (const b of ray.br) if (b.k / (ray.pts.length - 1) < reach) line(b.pts, 1);
  }
  // 둥근 금 (거미줄)
  const rings = stage === 1 ? [] : stage === 2 ? [70] : [70, 150, 260];
  for (const R of rings) {
    for (let i = 0; i < n; i++) {
      if (r() < 0.25) continue;
      const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
      const pts = [[ox + Math.cos(a0) * R * (0.85 + r() * 0.3), oy + Math.sin(a0) * R * (0.85 + r() * 0.3)], [ox + Math.cos((a0 + a1) / 2) * R * (0.8 + r() * 0.3), oy + Math.sin((a0 + a1) / 2) * R * (0.8 + r() * 0.3)], [ox + Math.cos(a1) * R * (0.85 + r() * 0.3), oy + Math.sin(a1) * R * (0.85 + r() * 0.3)]];
      line(pts, 1);
    }
  }
  // 맞은 자리: 하얗게 으스러진 별
  const g = x.createRadialGradient(ox, oy, 0, ox, oy, 26 + stage * 10);
  g.addColorStop(0, 'rgba(255,255,255,0.85)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.beginPath(); x.arc(ox, oy, 26 + stage * 10, 0, Math.PI * 2); x.fill();
  const t = finishTex(c, { repeat: false });
  CRACK[stage] = t;
  return t;
}

// ---------------------------------------------------------------- 깨진 포스터 조각 (2 × 2 칸을 삼각형 둘씩 = 8조각, 크기별 캐시)
// 각 조각은 자기 무게중심이 원점, uv 는 포스터 전체 기준 → 포스터 재질을 그대로 쓴다
const PIECES = new Map();
export function posterPieces(W, H) {
  const key = W + 'x' + H;
  if (PIECES.has(key)) return PIECES.get(key);
  const r = rng(77);
  const nx = 2, ny = 2;
  const P = [];
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const inner = i > 0 && i < nx && j > 0 && j < ny;
    const u = i / nx + (inner ? (r() - 0.5) * 0.18 : 0), v = j / ny + (inner ? (r() - 0.5) * 0.18 : 0);
    P.push([u, v]);
  }
  const at = (i, j) => P[j * (nx + 1) + i];
  const out = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1);
    for (const tri of (i + j) % 2 ? [[a, b, c], [a, c, d]] : [[a, b, d], [b, c, d]]) {
      const cu = (tri[0][0] + tri[1][0] + tri[2][0]) / 3, cv = (tri[0][1] + tri[1][1] + tri[2][1]) / 3;
      const pos = [], uv = [];
      for (const [u, v] of tri) { pos.push((u - cu) * W, (v - cv) * H, 0); uv.push(u, v); }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.computeVertexNormals();
      out.push({ geo: g, cx: (cu - 0.5) * W, cy: (cv - 0.5) * H });
    }
  }
  PIECES.set(key, out);
  return out;
}
