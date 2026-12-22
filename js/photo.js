// 회사 뿌개기 — 명장면 사진 · 자랑 카드
// reset()              판을 시작할 때: 지난 사진을 버린다
// note(kind, weight)   큰 사건이 났다고 알린다 (무거운 사건일수록 weight 를 크게). 지금 사진보다 무거울 때만 새로 찍는다
// afterRender(canvas)  3D 를 그린 바로 뒤, 같은 프레임 안에서 부른다 (그리기 버퍼는 다음 프레임에 지워진다)
// best()               이번 판 사진 JPEG dataURL (없거나 까맣게 찍혔으면 null) — 판이 끝난 뒤에 부른다
// card(data)           1080x1350 자랑 카드 이미지 (Promise<Blob>)
// 사진과 카드는 이 기기 안에서만 만들고 어디로도 보내지 않는다.

const DELAY = 220;      // 사건 뒤 이만큼 지나 찍는다 (파편이 퍼지고 몸이 날아가는 때)
const GAP = 500;        // 복사 사이 최소 간격
const STALE = 1500;     // 화면이 이만큼 늦게 그려졌으면 그 사건은 이미 지나갔다
const LONG = 960;       // 사진 긴 변
const MIN_ASPECT = 0.9; // 세로 화면은 가운데(주인공 둘레)만 잘라 담는다

let cv = null, cx = null;             // 사진을 담아 두는 작은 캔버스
let shotW = 0, shotKind = '', has = false;
let pend = null, lastCopy = -1e9, url;

export function reset() { shotW = 0; shotKind = ''; has = false; pend = null; url = undefined; lastCopy = -1e9; }

export function note(kind, weight = 1) {
  const w = Number(weight) || 0;
  if (w <= shotW || (pend && w <= pend.w)) return;
  const t = performance.now();
  pend = { kind: String(kind || ''), w, at: Math.max(t + DELAY, lastCopy + GAP) };
}

export function afterRender(canvas) {
  if (!pend) return;
  const t = performance.now();
  if (t < pend.at) return;
  const p = pend; pend = null;
  if (t - p.at > STALE || !canvas || !canvas.width || !canvas.height) return;
  try {
    const W = canvas.width, H = canvas.height;
    let sh = H, sy = 0;
    if (W / H < MIN_ASPECT) { sh = Math.round(W / MIN_ASPECT); sy = Math.round((H - sh) * 0.45); }
    const k = Math.min(1, LONG / Math.max(W, sh));
    const w = Math.max(1, Math.round(W * k)), h = Math.max(1, Math.round(sh * k));
    if (!cv) { cv = document.createElement('canvas'); cx = cv.getContext('2d', { alpha: false }); }
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    cx.drawImage(canvas, 0, sy, W, sh, 0, 0, w, h);
    has = true; shotW = p.w; shotKind = p.kind; lastCopy = t; url = undefined;
  } catch (e) { has = false; shotW = 0; }
}

// 지워진 버퍼를 찍으면 전체가 한 가지 색(검정)이 된다: 작게 줄여 밝기 차이를 본다
function blank(src) {
  const s = document.createElement('canvas'); s.width = 24; s.height = 24;
  const g = s.getContext('2d', { willReadFrequently: true });
  g.drawImage(src, 0, 0, 24, 24);
  const d = g.getImageData(0, 0, 24, 24).data;
  let lo = 255, hi = 0;
  for (let i = 0; i < d.length; i += 4) { const l = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11; if (l < lo) lo = l; if (l > hi) hi = l; }
  return hi - lo < 6;
}

export function best() {
  if (!has) return null;
  if (url !== undefined) return url;
  try { url = blank(cv) ? null : cv.toDataURL('image/jpeg', 0.88); } catch (e) { url = null; }
  return url;
}
// 시험용: 지금 사진의 종류와 무게
export const info = () => ({ has, kind: shotKind, weight: shotW, w: cv ? cv.width : 0, h: cv ? cv.height : 0, pending: !!pend });

/* ================= 자랑 카드 ================= */
const CW = 1080, CH = 1350;
const HEAD = '"Black Han Sans", "Noto Sans KR", "Malgun Gothic", sans-serif';
const BODY = '"Noto Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
const INK = '#161925', PAPER = '#fffdf6', YEL = '#ffd23f', RED = '#d92335';

// 웹 글꼴은 글자 묶음별로 나뉘어 오므로, 카드에 쓸 글자를 넘겨 그 묶음을 받아 둔다 (늦으면 기본 글꼴로)
function fontsReady(text) {
  const F = document.fonts;
  if (!F || !F.load) return Promise.resolve();
  const all = Promise.all([F.load('400 100px "Black Han Sans"', text), F.load('700 40px "Noto Sans KR"', text), F.load('900 40px "Noto Sans KR"', text)])
    .then(() => F.ready).catch(() => {});
  return Promise.race([all, new Promise((r) => setTimeout(r, 2500))]);
}
function loadPhoto(src) {
  if (!src || !/^(data:image\/|blob:)/.test(src)) return Promise.resolve(null); // 바깥 그림은 캔버스를 오염시키므로 받지 않는다
  return new Promise((res) => {
    const im = new Image();
    im.onload = () => res(im.naturalWidth ? im : null);
    im.onerror = () => res(null);
    im.src = src;
  });
}
// 칸에 맞게 글자를 줄이고(min 까지), 그래도 넘치면 … 로 자른다
function fit(g, text, x, y, max, size, { min = size * 0.6, font = BODY, weight = 700, align = 'left', color = '#24242c' } = {}) {
  let s = size, t = String(text == null ? '' : text);
  const set = () => { g.font = `${weight} ${s}px ${font}`; };
  set();
  while (s > min && g.measureText(t).width > max) { s -= 1; set(); }
  if (g.measureText(t).width > max) {
    const a = Array.from(t);
    while (a.length > 1 && g.measureText(a.join('') + '…').width > max) a.pop();
    t = a.join('') + '…';
  }
  g.textAlign = align; g.fillStyle = color; g.fillText(t, x, y);
  return g.measureText(t).width;
}
function logo(g, x, y, size, rot = -0.05) {
  g.save(); g.translate(x, y); g.rotate(rot);
  g.font = `400 ${size}px ${HEAD}`; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round';
  const a = '회사', b = '뿌개기', wa = g.measureText(a).width + size * 0.18;
  const put = (t, px, fill, under) => {
    g.lineWidth = size * 0.17; g.strokeStyle = '#22160a'; g.strokeText(t, px + size * 0.03, size * 0.04);
    g.fillStyle = under; g.fillText(t, px + size * 0.05, size * 0.07);
    g.lineWidth = size * 0.05; g.strokeText(t, px, 0);
    g.fillStyle = fill; g.fillText(t, px, 0);
  };
  put(a, 0, '#fff', '#5a6078'); put(b, wa, YEL, '#ff4b5c');
  g.restore();
}
const logoW = (g, size) => { g.font = `400 ${size}px ${HEAD}`; return g.measureText('회사').width + size * 0.18 + g.measureText('뿌개기').width; };
// 사진이 없을 때 윗부분: 만화 집중선 + 깨진 조각 + 큰 제목
function drawBurst(g, w, h) {
  const x = w / 2, y = h * 0.52;
  g.fillStyle = '#e2304a'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#ffb81f';
  const N = 22, R = 1300;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2 + 0.06, d = Math.PI / N * (0.5 + (i * 7 % 5) * 0.07);
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a - d) * R, y + Math.sin(a - d) * R); g.lineTo(x + Math.cos(a + d) * R, y + Math.sin(a + d) * R); g.closePath(); g.fill();
  }
  // 가운데 폭발 모양
  const star = (r1, r2, n, rot) => { g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = rot + i * Math.PI / n, r = (i % 2 ? r2 : r1) * (1 + (i * 13 % 7) * 0.02); g.lineTo(x + Math.cos(a) * r * 1.5, y + Math.sin(a) * r); } g.closePath(); };
  g.fillStyle = INK; star(322, 238, 15, 0.1); g.fill();
  // 날아가는 서류와 유리 조각
  const bits = [[110, 130, 92, 66, -0.4], [955, 120, 96, 70, 0.5], [960, 470, 80, 58, -0.3], [120, 490, 84, 60, 0.35], [330, 62, 58, 42, 0.8], [760, 66, 60, 44, -0.7]];
  for (const [bx, by, bw, bh, r] of bits) {
    g.save(); g.translate(bx, by); g.rotate(r);
    g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(-bw / 2 + 7, -bh / 2 + 9, bw, bh);
    g.fillStyle = PAPER; g.fillRect(-bw / 2, -bh / 2, bw, bh);
    g.fillStyle = '#b9b4a4'; for (let i = 0; i < 3; i++) g.fillRect(-bw * 0.36, -bh * 0.27 + i * bh * 0.22, bw * (i === 2 ? 0.45 : 0.72), 5);
    g.restore();
  }
}
function receiptPath(g, x, y, w, h) {
  const n = Math.round(w / 30), s = w / n;
  g.beginPath(); g.moveTo(x + 10, y); g.lineTo(x + w - 10, y); g.quadraticCurveTo(x + w, y, x + w, y + 10); g.lineTo(x + w, y + h);
  for (let i = n; i > 0; i--) { g.lineTo(x + (i - 0.5) * s, y + h + 17); g.lineTo(x + (i - 1) * s, y + h); }
  g.lineTo(x, y + 10); g.quadraticCurveTo(x, y, x + 10, y); g.closePath();
}
function dash(g, x0, x1, y) { g.save(); g.setLineDash([12, 9]); g.lineWidth = 3; g.strokeStyle = '#cfcabb'; g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke(); g.restore(); }
function stamp(g, text, cxp, cyp, max) {
  if (!text) return;
  g.save(); g.translate(cxp, cyp); g.rotate(-0.09);
  let s = 58; g.font = `400 ${s}px ${HEAD}`;
  let t = String(text);
  while (s > 34 && g.measureText(t).width > max) { s -= 1; g.font = `400 ${s}px ${HEAD}`; }
  if (g.measureText(t).width > max) { const a = Array.from(t); while (a.length > 1 && g.measureText(a.join('') + '…').width > max) a.pop(); t = a.join('') + '…'; }
  const w = g.measureText(t).width + 52, h = s * 1.5;
  g.fillStyle = PAPER; g.strokeStyle = RED; g.lineWidth = 7;
  g.beginPath(); g.rect(-w / 2, -h / 2, w, h); g.fill(); g.stroke();
  g.lineWidth = 2.5; g.strokeRect(-w / 2 + 9, -h / 2 + 9, w - 18, h - 18);
  g.fillStyle = RED; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 0, s * 0.05);
  g.restore();
}

// data: { photo, heading, mode, scoreLabel, score, stamp, title, items: [[이름, 값], …], who, boss, url }
export async function card(data) {
  const d = data || {};
  const items = (d.items || []).slice(0, 3);
  const text = ['회사 뿌개기 피해 청구서 신기록 청구 대상 받는 사람 칭호 합계 참다 터지는 하루 0123456789,.원장m×…', d.heading, d.mode, d.score, d.scoreLabel, d.stamp, d.title, d.who, d.boss, d.url, ...items.flat()].filter(Boolean).join(' ');
  const [im] = await Promise.all([loadPhoto(d.photo), fontsReady(text)]);
  const c = document.createElement('canvas'); c.width = CW; c.height = CH;
  const g = c.getContext('2d', { alpha: false });
  if (!g) throw new Error('no 2d');
  g.imageSmoothingQuality = 'high';
  g.fillStyle = INK; g.fillRect(0, 0, CW, CH);

  // 위: 명장면 사진 (칸을 꽉 채우게 자른다)
  const PH = 690;
  if (im) {
    const iw = im.naturalWidth, ih = im.naturalHeight, k = Math.max(CW / iw, PH / ih), sw = CW / k, sh = PH / k;
    g.drawImage(im, (iw - sw) / 2, (ih - sh) * 0.5, sw, sh, 0, 0, CW, PH);
    logo(g, 44, 142, 104);
  } else {
    g.save(); g.beginPath(); g.rect(0, 0, CW, PH); g.clip(); drawBurst(g, CW, PH); g.restore();
    const s = 172; logo(g, (CW - logoW(g, s)) / 2, PH * 0.52 + 72, s, -0.06);
  }
  g.fillStyle = YEL; g.fillRect(0, PH, CW, 10);

  // 아래: 영수증
  const X = 70, W = CW - 140, Y = 622, L = X + 56, R = X + W - 56, IW = R - L, rows = Math.max(1, items.length);
  const H = 1246 - Y;
  g.save(); g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 40; g.shadowOffsetY = 14; g.fillStyle = PAPER; receiptPath(g, X, Y, W, H); g.fill(); g.restore();
  g.textBaseline = 'alphabetic';
  let y = Y + 66;
  fit(g, d.heading || '피해 청구서', L, y + 6, IW * 0.52, 54, { font: HEAD, weight: 400, color: '#1b1b22', min: 32 });
  fit(g, d.mode || '', R, y, IW * 0.44, 30, { align: 'right', color: '#6d6a62', min: 22 });
  y += 28; dash(g, L, R, y);
  // 점수
  y += 118;
  const lw = fit(g, d.scoreLabel || '합계', L, y, 220, 36, { weight: 900 });
  fit(g, d.score || '', R, y + 6, IW - lw - 30, 116, { font: HEAD, weight: 400, align: 'right', color: RED, min: 50 });
  y += 38; dash(g, L, R, y);
  // 상위 항목 셋
  y += 10;
  if (!items.length) { y += 48; fit(g, '부순 물건이 없어요. 참 착한 직원이네요', L, y, IW, 32, { color: '#8a867b' }); y += 8; }
  for (const [n, v] of items) {
    y += 50;
    const vw = v ? fit(g, v, R, y, IW * 0.46, 35, { align: 'right', weight: 900 }) : 0;
    fit(g, n, L, y, IW - vw - 34, 35, { weight: 700, min: 26 });
  }
  y = Y + 66 + 28 + 118 + 38 + 10 + 50 * 3 + 30; dash(g, L, R, y);
  // 이름(정했을 때만)과 도장
  const st = d.stamp || d.title || '', two = d.stamp && d.title;
  const left = [];
  if (two) left.push(['칭호', d.title]);
  if (d.who) left.push(['청구 대상', d.who]);
  if (d.boss) left.push(['받는 사람', d.boss]);
  const area = Y + H - y, lh = 44;
  let ty = y + area / 2 - (left.length - 1) * lh / 2 + 11;
  for (const [k, v] of left) { const kw = fit(g, k, L, ty, 150, 28, { color: '#8a867b' }); fit(g, v, L + Math.max(kw, 118) + 18, ty, IW * 0.32, 32, { weight: 900, min: 24 }); ty += lh; }
  if (!st && !left.length) fit(g, '참다 참다 터지는 하루', CW / 2, y + area / 2 + 16, IW, 44, { font: HEAD, weight: 400, align: 'center', color: '#b9b2a0' });
  if (st) stamp(g, st, left.length ? R - 190 : CW / 2, y + area / 2 + 2, left.length ? 300 : 620);

  // 맨 아래: 게임 이름 · 주소
  g.textBaseline = 'alphabetic';
  const nw = fit(g, '회사 뿌개기', X + 6, 1318, 260, 40, { font: HEAD, weight: 400, color: YEL });
  fit(g, d.url || '', X + W - 6, 1316, W - nw - 50, 32, { align: 'right', weight: 700, color: '#fff', min: 20 });

  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('toBlob'))), 'image/jpeg', 0.92));
}
