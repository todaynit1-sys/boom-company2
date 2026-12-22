// 회사 뿌개기 — 화면 UI (HUD, 메뉴, 터치 조작)
// three.js 나 게임 로직은 가져오지 않는다 (번외 목록과 자랑 카드 그리기만 가져온다).
import { BONUS } from './bonus.js';
import * as photo from './photo.js';

const $ = (id) => document.getElementById(id);
const root = document.documentElement;
const fmt = (n) => Math.round(Number(n) || 0).toLocaleString('ko-KR');
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const now = () => performance.now();

/* ---------- 설정 ---------- */
const SKEY = 'ppg.settings';
// (예전 저장의 storyLen '짧게·길게'는 이제 안 쓴다: 모르는 칸은 읽지 않고, 다음 저장 때 빠진다)
// gfx: 화질 'auto'(자동) · 'fast'(빠르게) · 'pretty'(예쁘게)
const settings = { sfx: true, bgm: true, vibe: true, calm: false, gender: 'm', gfx: 'auto' };
try {
  const saved = JSON.parse(localStorage.getItem(SKEY) || 'null');
  if (saved && typeof saved === 'object') {
    for (const k of Object.keys(settings)) if (k in saved && typeof saved[k] === typeof settings[k]) settings[k] = saved[k];
  }
} catch (e) { /* 저장소를 못 쓰면 기본값 */ }
if (settings.gender !== 'f') settings.gender = 'm';
if (settings.gfx !== 'fast' && settings.gfx !== 'pretty') settings.gfx = 'auto';
function saveSettings() { try { localStorage.setItem(SKEY, JSON.stringify(settings)); } catch (e) { /* 무시 */ } }

/* ---------- 이름 정하기 (보스 · 중간보스 · 내 이름) ----------
   입력은 글자만: 제어 문자·꺾쇠 빼고, 공백 하나로, 최대 8자. 화면에는 textContent / 캔버스로만 그린다.
   저장: localStorage 'ppg.names'. 링크(#nb=…&nm=…&np=…)로 받은 이름은 이번 판에만 쓰고, 저장은 [저장]을 눌러야. */
const NKEY = 'ppg.names';
const NAME_MAX = 8;
// invisible / control / direction-override characters and angle brackets are dropped
const BAD_CP = (c) => c < 32 || (c >= 0x7f && c <= 0x9f) || (c >= 0x200b && c <= 0x200f) || (c >= 0x2028 && c <= 0x202e) || (c >= 0x2066 && c <= 0x2069) || c === 0xfeff || c === 60 || c === 62;
function cleanName(s) {
  const t = Array.from(String(s == null ? '' : s)).filter((ch) => !BAD_CP(ch.codePointAt(0))).join('').replace(/\s+/g, ' ').trim();
  return Array.from(t).slice(0, NAME_MAX).join('').trim();
}
const names = { boss: '', mid: '', me: '' };
let namesFromLink = false;
try {
  const saved = JSON.parse(localStorage.getItem(NKEY) || 'null');
  if (saved && typeof saved === 'object') for (const k of Object.keys(names)) if (typeof saved[k] === 'string') names[k] = cleanName(saved[k]);
} catch (e) { /* 저장소를 못 쓰면 기본값 */ }
// 친구가 보낸 링크: #nb=김부장&nm=박과장&np=나 (debug 같은 다른 해시 조각과 & 로 함께 올 수 있음)
(function readNameHash() {
  const h = (location.hash || '').replace(/^#/, '');
  if (!/(^|&)n[bmp]=/.test(h)) return;
  const map = { nb: 'boss', nm: 'mid', np: 'me' };
  for (const part of h.split('&')) {
    const i = part.indexOf('='); if (i < 0) continue;
    const k = map[part.slice(0, i)]; if (!k) continue;
    let v = part.slice(i + 1, i + 1 + 200);
    try { v = decodeURIComponent(v.replace(/\+/g, ' ')); } catch (e) { v = ''; }
    names[k] = cleanName(v); namesFromLink = true;
  }
})();
function saveNames() { try { localStorage.setItem(NKEY, JSON.stringify(names)); } catch (e) { /* 무시 */ } }
function nameLink() {
  const q = [['nb', names.boss], ['nm', names.mid], ['np', names.me]].filter(([, v]) => v).map(([k, v]) => k + '=' + encodeURIComponent(v)).join('&');
  return location.origin + location.pathname.replace(/tools\/[^/]*$/, '') + (q ? '#' + q : '');
}
async function copyText(text) {
  try { if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); return true; } } catch (e) { /* 아래 방법으로 */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
    document.body.appendChild(ta); ta.select(); const ok = document.execCommand('copy'); ta.remove(); return ok;
  } catch (e) { return false; }
}

/* ---------- 터치 기기 판별 ---------- */
const qs = new URLSearchParams(location.search);
const mq = (q) => !!(window.matchMedia && matchMedia(q).matches);
let isTouch = mq('(pointer: coarse)') || (mq('(hover: none)') && navigator.maxTouchPoints > 0);
if (qs.get('touch') === '1') isTouch = true;
if (qs.get('touch') === '0') isTouch = false;
root.classList.toggle('touch', isTouch);
root.classList.toggle('calm', !!settings.calm);

/* ---------- 내부 상태 ---------- */
let H = {};
function call(name, ...args) {
  const f = H && H[name];
  if (typeof f === 'function') { try { return f(...args); } catch (e) { console.error('[ui] handler', name, e); } }
}
function blurActive() { const a = document.activeElement; if (a && a !== document.body && a.blur) a.blur(); }
let vw = innerWidth, vh = innerHeight;
function anim(el, frames, opts) {
  if (!el || !el.animate) return null;
  try { return el.animate(frames, opts); } catch (e) { return null; }
}
function later(fn, ms) { return setTimeout(fn, ms); }

/* ---------- 요소 ---------- */
const E = {};
function grab() {
  for (const id of ['hud', 'mission', 'm-title', 'm-sub', 'm-quote', 'm-note', 'tasks', 'stress', 'stress-fill', 'stress-pct',
    'timer', 'money', 'money-lbl', 'money-val', 'btn-pause', 'combo', 'keys', 'world', 'prompt', 'vignette', 'touch', 'joy',
    'joy-knob', 'tbtns', 'subtitle', 'toast', 'banner', 'flash', 'elevator', 'ev-list', 'ev-close', 'title', 't-days',
    't-best', 't-gender', 't-help', 'pause', 'p-resume', 'p-skip', 'p-quit', 'p-title', 'p-keys', 'bill', 'r-co', 'r-meta',
    'r-items', 'r-total', 'r-best', 'r-relief', 'r-relief-bar', 'r-rank', 'r-comment', 'b-retry', 'b-share', 'b-title',
    'fade', 'f-time', 'f-title', 'f-sub', 'boot', 'hearts', 'names', 'n-boss', 'n-mid', 'n-me', 'n-save', 'n-reset', 'n-link',
    'n-close', 'n-note', 't-names', 't-names-sub', 't-diff', 't-story', 't-lv-sub', 't-best-boss', 'f-lv', 'f-goal', 'levels', 'lv-grid',
    'lv-diff', 'lv-stars', 'lv-close', 'r-h', 'r-stars', 'b-next', 'b-levels', 't-gfx', 't-custom', 'p-edit', 'b-edit',
    'bhud', 'bh-main', 'bh-left', 'bh-sub', 't-bonus', 'r-score', 'b-other', 'b-pick', 'b-card', 'b-card-img', 'share', 's-img', 's-note', 's-send', 's-save', 's-copy', 's-close']) E[id] = $(id);
  E.stressIn = E.stress && E.stress.querySelector('.s-in b');
  E.promptKey = E.prompt && E.prompt.querySelector('.kc b');
  E.promptText = E.prompt && E.prompt.querySelector('.pt');
  E.tSpecial = E.tbtns && E.tbtns.querySelector('.t-special');
}
grab();

/* ---------- 스트레스 (부드럽게) ---------- */
let sTarget = 0, sShown = 0, sRaf = 0, sLast = 0, sTxt = '';
function drawStress() {
  const v = sShown;
  E['stress-fill'].style.width = v.toFixed(2) + '%';
  const t = Math.round(v) + '%';
  if (t !== sTxt) { sTxt = t; E['stress-pct'].textContent = t; }
  if (E.stressIn) E.stressIn.textContent = Math.round(sTarget >= 100 ? 100 : v) + '%';
  E.stress.classList.toggle('hot', v >= 80 && sTarget < 100);
}
function stressTick(t) {
  const dt = sLast ? Math.min(0.1, (t - sLast) / 1000) : 0.016;
  sLast = t;
  const diff = sTarget - sShown;
  const step = Math.max(Math.abs(diff) * (1 - Math.exp(-dt * 8)), 45 * dt);
  sShown = Math.abs(diff) <= step ? sTarget : sShown + Math.sign(diff) * step;
  drawStress();
  if (sShown !== sTarget) sRaf = requestAnimationFrame(stressTick);
  else { sRaf = 0; sLast = 0; }
}

/* ---------- 월드 표시: 행동 안내 ---------- */
const P = { vis: false, text: null, key: null, w: 0, h: 0, hold: -1, tx: '' };
/* 말풍선 */
const bubbles = new Map();
/* 금액 팝업 */
const pops = [];
let popIdx = 0;
function makePops() {
  for (let i = 0; i < 14; i++) {
    const w = document.createElement('div');
    w.className = 'pop'; w.hidden = true;
    const s = document.createElement('span');
    w.appendChild(s);
    E.world.appendChild(w);
    pops.push({ w, s, a: null });
  }
}
makePops();

function remeasure() {
  vw = innerWidth; vh = innerHeight;
  P.w = 0;
  for (const b of bubbles.values()) b.w = 0;
}
addEventListener('resize', remeasure);
if (document.fonts && document.fonts.ready) document.fonts.ready.then(remeasure);

/* ---------- 타이머 ---------- */
let tLast = null;
function fmtTime(s) {
  const n = Math.max(0, Math.ceil(s));
  const m = Math.floor(n / 60), r = n % 60;
  return String(m).padStart(2, '0') + ':' + String(r).padStart(2, '0');
}

/* ---------- 필살기 ---------- */
let qCap = null, spRatio = 0;
let tLabelKey = ''; // 터치 버튼 이름 (touchLabels)
function drawSpecial() {
  const r = spRatio, ready = r >= 1;
  if (qCap) { qCap.style.setProperty('--c', r); qCap.classList.toggle('ready', ready); }
  if (E.tSpecial) { E.tSpecial.style.setProperty('--c', r); E.tSpecial.classList.toggle('ready', ready); }
}

/* ---------- 자막 / 알림 / 배너 ---------- */
const timers = {};
function showFor(key, el, ms) {
  clearTimeout(timers[key]);
  el.hidden = false;
  if (ms > 0 && ms < Infinity) {
    timers[key] = later(() => {
      const a = anim(el, [{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: 'forwards' });
      timers[key] = later(() => { el.hidden = true; if (a) a.cancel(); }, 220);
    }, ms);
  }
}

/* ---------- 장면 전환 ---------- */
let fadeAnim = null, fadeShownAt = 0, fadeMs = 0, handA = 0, minA = 0;
function setClock(time) {
  const m = /(\d{1,2})\s*[:시]\s*(\d{1,2})/.exec(time || '');
  if (!m) return;
  const hh = +m[1] % 12, mm = +m[2];
  const tM = mm * 6, tH = hh * 30 + mm * 0.5;
  minA += ((tM - (minA % 360)) + 720) % 360 + 360;
  handA += ((tH - (handA % 360)) + 720) % 360;
  const [h, mi] = E.fade.querySelectorAll('.clock i');
  h.style.transform = `rotate(${handA}deg)`;
  mi.style.transform = `rotate(${minA}deg)`;
}

/* ---------- 터치 조작 ---------- */
const joy = { x: 0, y: 0 };
const look = { dx: 0, dy: 0 };
const T = { joyId: null, lookId: null, cx: 0, cy: 0, lx: 0, ly: 0, R: 50, pressed: new Map(), bound: false };
function joyReset() {
  T.joyId = null; joy.x = 0; joy.y = 0;
  if (E.joy) { E.joy.classList.remove('on'); E.joy.style.transform = ''; }
  if (E['joy-knob']) E['joy-knob'].style.transform = '';
}
function releaseButtons() {
  for (const [btn, name] of T.pressed) { btn.classList.remove('on'); call('action', name, false); }
  T.pressed.clear();
}
function bindTouch() {
  if (T.bound || !E.touch) return;
  T.bound = true;
  const layer = E.touch;
  const stop = (e) => e.preventDefault();
  layer.addEventListener('contextmenu', stop);
  document.addEventListener('gesturestart', stop, { passive: false });
  layer.addEventListener('pointerdown', (e) => {
    if (e.target.closest && e.target.closest('.tbtn')) return;
    e.preventDefault();
    if (innerWidth !== vw || innerHeight !== vh) remeasure();
    const x = e.clientX, y = e.clientY;
    if (T.joyId === null && x < vw * 0.45 && y > vh * 0.28) {
      T.joyId = e.pointerId;
      E.joy.style.transform = '';
      const r = E.joy.getBoundingClientRect();
      T.R = r.width / 2;
      const hx = r.left + T.R, hy = r.top + T.R;
      const cx = clamp(x, T.R + 6, vw - T.R - 6), cy = clamp(y, T.R + 6, vh - T.R - 6);
      T.cx = cx; T.cy = cy;
      E.joy.style.transform = `translate3d(${cx - hx}px,${cy - hy}px,0)`;
      E.joy.classList.add('on');
      moveJoy(x, y);
    } else if (T.lookId === null) {
      T.lookId = e.pointerId; T.lx = x; T.ly = y;
    } else return;
    try { layer.setPointerCapture(e.pointerId); } catch (err) { /* 무시 */ }
  });
  layer.addEventListener('pointermove', (e) => {
    if (e.pointerId === T.joyId) { e.preventDefault(); moveJoy(e.clientX, e.clientY); }
    else if (e.pointerId === T.lookId) {
      e.preventDefault();
      look.dx += e.clientX - T.lx; look.dy += e.clientY - T.ly;
      T.lx = e.clientX; T.ly = e.clientY;
    }
  });
  const end = (e) => {
    if (e.pointerId === T.joyId) joyReset();
    if (e.pointerId === T.lookId) T.lookId = null;
  };
  layer.addEventListener('pointerup', end);
  layer.addEventListener('pointercancel', end);
  layer.addEventListener('lostpointercapture', end);

  for (const btn of E.tbtns.querySelectorAll('.tbtn')) {
    const name = btn.dataset.act;
    btn.addEventListener('contextmenu', stop);
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      try { btn.setPointerCapture(e.pointerId); } catch (err) { /* 무시 */ }
      if (T.pressed.has(btn)) return;
      T.pressed.set(btn, name);
      btn.classList.add('on');
      call('action', name, true);
    });
    const up = (e) => {
      if (e) e.stopPropagation();
      if (!T.pressed.has(btn)) return;
      T.pressed.delete(btn);
      btn.classList.remove('on');
      call('action', name, false);
    };
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointercancel', up);
    btn.addEventListener('lostpointercapture', up);
  }
}
function moveJoy(x, y) {
  let dx = x - T.cx, dy = y - T.cy;
  const d = Math.hypot(dx, dy), R = T.R || 50;
  if (d > R) { dx *= R / d; dy *= R / d; }
  E['joy-knob'].style.transform = `translate3d(${dx}px,${dy}px,0)`;
  let jx = dx / R, jy = -dy / R;
  const m = Math.hypot(jx, jy);
  if (m < 0.12) { jx = 0; jy = 0; }
  joy.x = jx; joy.y = jy;
}

/* ---------- 첫 화면 ---------- */
function syncTitleOpts() {
  for (const b of E['t-gender'].querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.g === settings.gender));
  for (const b of E.title.querySelectorAll('.tg')) b.setAttribute('aria-pressed', String(!!settings[b.dataset.set]));
  if (E['t-gfx']) for (const b of E['t-gfx'].querySelectorAll('button')) b.setAttribute('aria-checked', String(b.dataset.q === settings.gfx));
}

/* ---------- 번외 게임 (목록은 bonus.js) ---------- */
const bonusBtn = (b, best) => {
  const el = document.createElement('button');
  el.type = 'button'; el.dataset.bonus = b.id; if (b.rule) el.title = b.rule;
  const n = document.createElement('b'); n.textContent = b.name;
  const s = document.createElement('small'); s.textContent = best > 0 ? '최고 ' + scoreText(best, b.unit, true) : '기록 없음';
  el.append(n, s);
  return el;
};
// 점수 글자: 피해액 '12,000원' · 거리 '12.3m' · 장수 '34장' (short: 좁은 버튼에서 백만 원부터 만원 단위)
function scoreText(v, unit, short) {
  const n = Number(v) || 0;
  if (unit === 'm') return n.toFixed(1) + 'm';
  if (unit === 'count') return fmt(n) + '장';
  return short && n >= 1e6 ? fmt(Math.floor(n / 1e4)) + '만원' : fmt(n) + '원';
}
let bonusBest = {};
function drawBonusMenu(best) {
  bonusBest = best && typeof best === 'object' ? best : {};
  const el = E['t-bonus']; if (!el) return;
  el.textContent = '';
  for (const b of BONUS) el.appendChild(bonusBtn(b, Number(bonusBest[b.id]) || 0));
}
function startBonus(e) {
  const b = e.target.closest('[data-bonus]'); if (!b) return;
  blurActive();
  call('start', 'bonus', { bonus: b.dataset.bonus, floor: 'office', gender: settings.gender });
}

/* ---------- 난이도 칩 (첫 화면 · 레벨 선택 창에 같은 모양) ----------
   목록과 지금 값은 main.js 가 diff.js 에서 읽어 넘긴다 (ui 는 다른 모듈을 가져오지 않는다) */
const FALLBACK_DIFFS = [{ id: 'easy', n: '쉬움', sub: '' }, { id: 'normal', n: '보통', sub: '' }, { id: 'hard', n: '어려움', sub: '' }];
let diffList = FALLBACK_DIFFS, diffCur = 'normal';
function drawDiffs(el) {
  if (!el) return;
  if (el.childElementCount !== diffList.length || el.dataset.ids !== diffList.map((d) => d.id).join()) {
    el.textContent = '';
    for (const d of diffList) {
      const b = document.createElement('button');
      b.type = 'button'; b.dataset.diff = d.id; b.setAttribute('role', 'radio'); b.className = 'dchip d-' + d.id; if (d.sub) b.title = d.sub;
      const n = document.createElement('b'); n.textContent = d.n || d.id;
      const s = document.createElement('small'); s.textContent = d.sub || '';
      b.append(n, s); el.appendChild(b);
    }
    el.dataset.ids = diffList.map((d) => d.id).join();
  }
  for (const b of el.children) { const on = b.dataset.diff === diffCur; b.setAttribute('aria-checked', String(on)); b.setAttribute('aria-pressed', String(on)); }
}
function setDiffData(d) {
  if (d && Array.isArray(d.diffs) && d.diffs.length) diffList = d.diffs;
  if (d && d.diff) diffCur = d.diff;
  drawDiffs(E['t-diff']); drawDiffs(E['lv-diff']);
}

/* ---------- 레벨 선택 창 ---------- */
const STAR_ON = '★', STAR_OFF = '☆';
const starText = (n) => STAR_ON.repeat(clamp(n | 0, 0, 3)) + STAR_OFF.repeat(3 - clamp(n | 0, 0, 3));
function drawLevels(d) {
  const grid = E['lv-grid']; if (!grid || !d) return;
  setDiffData(d);
  if (E['lv-stars']) E['lv-stars'].textContent = `★ ${d.stars || 0} / ${d.starsMax || 0}`;
  grid.textContent = '';
  for (const r of d.levels || []) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'lv-card' + (r.open ? '' : ' locked') + (r.clear ? ' clear' : '') + (r.n === d.next && r.open ? ' next' : '') + (r.boss ? ' boss' : r.mid ? ' mid' : '');
    b.dataset.lv = String(r.n);
    if (!r.open) { b.setAttribute('aria-disabled', 'true'); b.title = '앞 레벨을 깨면 열려요'; }
    // [번호] 제목 / 층 · 시각 / ★★☆ 최고(또는 목표) — 잠긴 판은 자물쇠 + 안내
    const num = document.createElement('span'); num.className = 'lv-n'; num.textContent = r.n;
    const tx = document.createElement('span'); tx.className = 'lv-tx';
    const t = document.createElement('b'); t.textContent = r.title;
    const s = document.createElement('small'); s.textContent = `${r.fl} · ${r.time}`;
    const st = document.createElement('span'); st.className = 'lv-st';
    if (r.open) {
      const stars = document.createElement('i'); stars.className = 'stars'; stars.textContent = starText(r.stars); stars.setAttribute('aria-label', `별 ${r.stars}개`);
      const best = document.createElement('em'); best.textContent = r.best > 0 ? `최고 ${fmt(r.best)}원` : `목표 ${fmt(r.goal)}원`;
      st.append(stars, best);
    } else { const lk = document.createElement('i'); lk.className = 'lock'; lk.setAttribute('aria-label', '잠김'); const em = document.createElement('em'); em.textContent = '앞 레벨을 깨면 열려요'; st.append(lk, em); }
    tx.append(t, s, st);
    b.append(num, tx);
    if (r.tag) { const tg = document.createElement('span'); tg.className = 'lv-tag'; tg.textContent = r.tag; b.appendChild(tg); }
    grid.appendChild(b);
  }
}
function openLevels(show, d) {
  const el = E.levels; if (!el) return;
  if (!show) { el.hidden = true; return; }
  drawLevels(d);
  el.hidden = false;
  const sc = el.querySelector('.lv-scroll'); if (sc) sc.scrollTop = 0;
  const nx = el.querySelector('.lv-card.next');
  if (nx && nx.scrollIntoView) { try { nx.scrollIntoView({ block: 'nearest' }); } catch (e) { /* 무시 */ } }
}
function helpHTML() {
  if (isTouch) return '왼쪽 아래를 끌어 걷고, 오른쪽 화면을 끌어 둘러봐요. 오른쪽 버튼으로 때리고 집고 뛰어요. 사람 앞에서 행동 = 잡기, 잡은 채로 돌리기 = 빙빙!';
  const k = (t, s) => `<span class="hi"><span class="kc"><b>${t}</b></span>${s}</span>`;
  return [k('WASD', '이동'), '<span class="hi">마우스 시점</span>', k('E', '행동·잡기'), k('Z', '·좌클릭 때리기 (잡은 채로 꾹 = 빙빙)'), k('X', '발차기'), k('C', '막기'), k('Q', '필살기'), k('ESC', '멈춤')].join(' · ');
}
const PAUSE_KEYS_DESK = [['WASD', '이동'], ['마우스', '시점'], ['SPACE', '점프'], ['좌클릭/Z/J', '때리기'], ['우클릭/X/K', '발차기'], ['C/L/Shift', '막기(꾹)'], ['E', '행동(집기·엎기·사람 잡기 — 쓰러진 사람도)'],
  ['잡은 채로', 'Z 던지기 · Z 꾹 돌리기 · X 메치기 · SPACE 내려찍기 · E 놓기'], ['Q', '필살기'], ['ESC/P', '멈춤']];
const PAUSE_KEYS_TOUCH = [['왼쪽 아래', '끌어서 이동'], ['오른쪽 화면', '끌어서 시점'], ['때리기', '때리기'], ['막기', '꾹 눌러 막기'], ['행동', '집기·엎기·사람 잡기 (쓰러진 사람도)'],
  ['잡은 채로', '던지기 · 돌리기(막기 자리) · 메치기 · 내려찍기 · 놓기'], ['점프', '점프'], ['필살기', '게이지가 차면']];
function syncNames() {
  const sub = E['t-names-sub'];
  if (sub) {
    const b = names.boss || '부장님', m = names.mid || '과장님';
    sub.textContent = `${b} · ${m}` + (names.me ? ` · ${names.me}` : '');
  }
}
function openNames(show) {
  const el = E.names; if (!el) return;
  if (!show) { el.hidden = true; return; }
  E['n-boss'].value = names.boss; E['n-mid'].value = names.mid; E['n-me'].value = names.me;
  E['n-note'].textContent = namesFromLink ? '링크로 받은 이름이에요. [저장]을 누르면 이 기기에 남아요.' : '비워 두면 기본 이름(부장님 · 과장님)을 써요. 최대 8자.';
  el.hidden = false;
}
function readNameFields() {
  names.boss = cleanName(E['n-boss'].value); names.mid = cleanName(E['n-mid'].value); names.me = cleanName(E['n-me'].value);
}

/* ---------- 청구서 ---------- */
// 번외 결과의 [다른 번외]: 버튼 자리에 나머지 번외를 보여 준다
function pickBonus(show) {
  const el = E['b-pick']; if (!el) return;
  el.hidden = !show;
  E.bill.querySelector('.b-btns').hidden = !!show;
  if (!show) return;
  el.textContent = '';
  const cur = lastBill && lastBill.bonus && lastBill.bonus.id;
  for (const b of BONUS) if (b.id !== cur) { const x = bonusBtn(b, Number(bonusBest[b.id]) || 0); x.classList.add('btn'); el.appendChild(x); }
  const back = document.createElement('button');
  back.type = 'button'; back.className = 'btn ghost'; back.dataset.back = '1'; back.textContent = '뒤로';
  el.appendChild(back);
}
const MODE_LABEL = { story: '본게임', rush: '1분 난동 · 일반', boss: '1분 난동 · 보스전', free: '자유 난동', bonus: '번외 게임' };
const modeLabel = (d) => (d.custom ? `내 맵 · ${d.mode === 'rush' ? '1분 난동' : '자유 난동'}` : d.mode === 'story' && d.level ? `레벨 ${d.level.n} · ${d.level.title}` : MODE_LABEL[d.mode] || '난동');
let lastBill = null;
const siteUrl = () => location.origin + location.pathname.replace(/tools\/[^/]*$/, '');
function shareText(d) {
  if (d.mode === 'bonus' && d.bonus) return `회사 뿌개기 번외 「${d.bonus.name || ''}」 ${scoreText(d.bonus.score, d.bonus.unit)}` + (d.bonus.isBest ? ' · 신기록' : '');
  const mode = d.custom ? `내 맵 「${d.custom}」` : d.mode === 'story' && d.level ? `레벨 ${d.level.n} ${starText(d.level.stars)}` : MODE_LABEL[d.mode] || '회사 뿌개기';
  return `회사 뿌개기 ${mode} 피해 청구서: ${fmt(d.total)}원` + (d.diff ? ` · ${d.diff}` : '') +
    (d.title ? ` · 칭호 「${d.title}」` : '') +
    (d.relief != null ? ` · 스트레스 ${Math.round(d.relief)}% 해소` : '');
}
// 글자만 공유 (카드를 만들지 못했을 때): 공유 창이 없으면 복사
async function shareTextOnly(d) {
  if (navigator.share) {
    try { await navigator.share({ title: '회사 뿌개기', text: shareText(d), url: siteUrl() }); return; }
    catch (e) { if (e && e.name === 'AbortError') return; }
  }
  await copyShareText(d);
}
async function copyShareText(d) {
  const ok = await copyText(shareText(d) + '\n' + siteUrl());
  ui.toast(ok ? '글자를 복사했어요. 붙여 넣어 자랑해 보세요' : '복사하지 못했어요. 화면을 캡처해 주세요', 2600);
}

/* ---------- 자랑 카드 (그리기는 photo.js) ----------
   결과 화면이 뜨면 이 기기 안에서 한 장 만들어 미리보기로 보여 준다. 저장 · 공유는 버튼을 눌렀을 때만. */
let cardJob = null; // { d, p: Promise<job|null>, blob, url, file }
function cardData(d) {
  const b = d.mode === 'bonus' ? d.bonus || {} : null;
  const items = b ? (b.lines || []).map((l) => [String(l[0] == null ? '' : l[0]), String(l[1] == null ? '' : l[1])])
    : [...(d.items || []), ...(d.people || [])].sort((x, y) => y.amount - x.amount).map((it) => [it.name + (it.count > 1 ? ` ×${it.count}` : ''), fmt(it.amount) + '원']);
  if (b && b.unit === 'm' && items.length > 3) items.sort((x, y) => (parseFloat(y[1]) || 0) - (parseFloat(x[1]) || 0)); // 던지기: 멀리 간 순서로 셋
  const best = b ? b.isBest : d.isBest;
  return {
    photo: d.photo,
    heading: b ? b.name || '번외 게임' : d.custom ? d.custom : '피해 청구서',
    mode: b ? '번외 게임' : (d.mode === 'story' && d.level ? `레벨 ${d.level.n} ${starText(d.level.stars)}` : modeLabel(d)) + (d.diff ? ` · ${d.diff}` : ''),
    scoreLabel: b ? '기록' : '합계',
    score: b ? scoreText(b.score, b.unit) : fmt(d.total) + '원',
    stamp: best ? '신기록' : '', title: d.title || '',
    items, who: d.who || names.me, boss: names.boss,
    url: siteUrl().replace(/^https?:\/\//, '').replace(/\/(index\.html)?$/, ''),
  };
}
function dropCard() {
  if (cardJob && cardJob.url) { const u = cardJob.url; later(() => URL.revokeObjectURL(u), 4000); } // (막 누른 저장이 끝날 시간)
  cardJob = null;
  if (E['b-card']) { E['b-card'].hidden = true; E['b-card'].classList.remove('ready'); E['b-card-img'].removeAttribute('src'); }
  if (E.share) { E.share.hidden = true; E['s-img'].removeAttribute('src'); }
}
function makeCard(d) {
  dropCard();
  const job = { d };
  cardJob = job;
  if (E['b-card']) E['b-card'].hidden = false; // 자리를 먼저 잡아 둔다 (나중에 끼어들어 버튼을 밀면 잘못 누르게 된다)
  // 결과 화면이 먼저 뜨고 나서 그린다
  job.p = new Promise((r) => later(r, 120)).then(() => (cardJob === job ? photo.card(cardData(d)) : null)).then((blob) => {
    if (!blob || cardJob !== job) return null;
    job.blob = blob; job.url = URL.createObjectURL(blob);
    try { job.file = new File([blob], '회사뿌개기.jpg', { type: blob.type }); } catch (e) { job.file = null; }
    E['b-card-img'].src = job.url;
    E['b-card'].classList.add('ready');
    anim(E['b-card-img'], [{ opacity: 0 }, { opacity: 1 }], { duration: 240 });
    return job;
  }).catch((e) => { console.warn('[ui] card', e && e.message); if (cardJob === job && E['b-card']) E['b-card'].hidden = true; return null; });
}
const canShareFile = (job) => { try { return !!(job && job.file && navigator.share && navigator.canShare && navigator.canShare({ files: [job.file] })); } catch (e) { return false; } };
function openShare(job) {
  if (!E.share || !job || !job.url) return;
  E['s-img'].src = job.url;
  E['s-send'].hidden = !canShareFile(job);
  E['s-note'].textContent = isTouch ? '저장이 안 되면 그림을 길게 눌러 저장해 주세요.' : '이미지를 저장해서 단톡방에 올려 보세요.';
  E.share.hidden = false;
}
async function sendCard(job) {
  try { await navigator.share({ files: [job.file], title: '회사 뿌개기', text: shareText(job.d) + '\n' + siteUrl() }); return true; }
  catch (e) { return !!(e && e.name === 'AbortError'); } // (스스로 닫은 것은 실패가 아니다)
}
let sharing = false;
async function shareBill() {
  if (sharing) return;
  sharing = true;
  const d = lastBill || {};
  try {
    const job = cardJob && cardJob.d === d ? await cardJob.p : null;
    if (lastBill !== d) return;
    if (!job) { await shareTextOnly(d); return; }
    if (canShareFile(job) && await sendCard(job)) return;
    if (lastBill === d) openShare(job);
  } finally { sharing = false; }
}
function saveCard() {
  const job = cardJob; if (!job || !job.url) return;
  const a = document.createElement('a');
  a.href = job.url; a.download = `회사뿌개기-${Date.now().toString(36)}.jpg`;
  document.body.appendChild(a); a.click(); a.remove();
  ui.toast('이미지를 저장했어요', 2000);
}

/* ---------- 버튼 연결 ---------- */
let bound = false;
function bindUI() {
  if (bound) return;
  bound = true;
  const on = (el, fn) => el && el.addEventListener('click', (e) => { fn(e); blurActive(); });
  on(E['btn-pause'], () => call('pause'));
  for (const b of E.title.querySelectorAll('[data-mode]')) on(b, () => call('start', b.dataset.mode, { floor: 'office', gender: settings.gender }));
  // 출근하기 → 레벨 선택 창
  on(E['t-story'], () => call('levels'));
  for (const b of E.title.querySelectorAll('[data-free]')) on(b, () => call('start', 'free', { floor: b.dataset.free, gender: settings.gender }));
  // 번외 게임: 첫 화면 카드 · 결과 화면의 [다른 번외]
  if (E['t-bonus']) E['t-bonus'].addEventListener('click', startBonus);
  if (E['b-pick']) E['b-pick'].addEventListener('click', (e) => { if (e.target.closest('[data-back]')) { blurActive(); pickBonus(false); } else startBonus(e); });
  on(E['b-other'], () => pickBonus(true));
  // 자랑 카드
  on(E['b-card'], () => openShare(cardJob));
  on(E['s-send'], async () => { const job = cardJob; if (job && !(await sendCard(job))) ui.toast('공유하지 못했어요. 이미지를 저장해 주세요', 2400); });
  on(E['s-save'], () => saveCard());
  on(E['s-copy'], () => copyShareText(lastBill || {}));
  on(E['s-close'], () => { E.share.hidden = true; });
  if (E.share) E.share.addEventListener('pointerdown', (e) => { if (e.target === E.share) E.share.hidden = true; });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && E.share && !E.share.hidden) { e.preventDefault(); E.share.hidden = true; } });
  // 난이도 칩 (첫 화면 · 레벨 선택 창): 누르면 바로 저장 (main → diff.js setDiff)
  for (const el of [E['t-diff'], E['lv-diff']]) if (el) el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-diff]'); if (!b) return;
    blurActive(); diffCur = b.dataset.diff; drawDiffs(E['t-diff']); drawDiffs(E['lv-diff']);
    call('diff', b.dataset.diff);
  });
  if (E['lv-grid']) E['lv-grid'].addEventListener('click', (e) => {
    const b = e.target.closest('.lv-card'); if (!b) return;
    blurActive();
    if (b.classList.contains('locked')) { ui.toast('앞 레벨을 깨면 열려요', 1500); anim(b, [{ transform: 'translateX(-5px)' }, { transform: 'translateX(5px)' }, { transform: 'translateX(0)' }], { duration: 220 }); return; }
    call('level', +b.dataset.lv);
  });
  on(E['lv-close'], () => openLevels(false));
  if (E.levels) E.levels.addEventListener('pointerdown', (e) => { if (e.target === E.levels) openLevels(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && E.levels && !E.levels.hidden) { e.preventDefault(); openLevels(false); } });
  on(E['b-next'], () => call('next'));
  on(E['b-levels'], () => call('levels'));
  for (const b of E['t-gender'].querySelectorAll('button')) on(b, () => {
    settings.gender = b.dataset.g; saveSettings(); syncTitleOpts(); call('setting', 'gender', settings.gender);
  });
  // 화질 (자동 · 빠르게 · 예쁘게): 누르면 바로 바뀌고 저장
  if (E['t-gfx']) for (const b of E['t-gfx'].querySelectorAll('button')) on(b, () => {
    settings.gfx = b.dataset.q; saveSettings(); syncTitleOpts(); call('setting', 'gfx', settings.gfx);
  });
  for (const b of E.title.querySelectorAll('.tg')) on(b, () => {
    const k = b.dataset.set;
    settings[k] = !settings[k]; saveSettings(); syncTitleOpts();
    if (k === 'calm') root.classList.toggle('calm', settings.calm);
    call('setting', k, settings[k]);
  });
  // 이름 정하기
  on(E['t-names'], () => openNames(true));
  on(E['n-close'], () => openNames(false));
  on(E['n-save'], () => {
    readNameFields(); saveNames(); namesFromLink = false; syncNames(); openNames(false);
    ui.toast('이름을 저장했어요', 1600); call('names', Object.assign({}, names));
  });
  on(E['n-reset'], () => { E['n-boss'].value = ''; E['n-mid'].value = ''; E['n-me'].value = ''; });
  on(E['n-link'], async () => {
    readNameFields(); syncNames(); call('names', Object.assign({}, names));
    const ok = await copyText(nameLink());
    ui.toast(ok ? '링크를 복사했어요. 친구도 같은 이름으로 놀아요' : '복사하지 못했어요', 2200);
  });
  if (E.names) {
    // the inputs: max 8 characters as you type (also for pasted text), Enter saves, Esc closes
    for (const id of ['n-boss', 'n-mid', 'n-me']) {
      const inp = E[id];
      inp.addEventListener('input', () => { const c = Array.from(inp.value).slice(0, NAME_MAX).join(''); if (c !== inp.value) inp.value = c; });
      inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); E['n-save'].click(); } else if (e.key === 'Escape') { e.preventDefault(); openNames(false); } });
    }
    E.names.addEventListener('pointerdown', (e) => { if (e.target === E.names) openNames(false); });
  }
  on(E['p-resume'], () => call('resume'));
  on(E['p-skip'], () => call('skipTask'));
  on(E['p-quit'], () => call('quit'));
  on(E['p-title'], () => call('toTitle'));
  // 내 맵 만들기: 첫 화면 카드 · 멈춤 / 청구서의 [꾸미기로 돌아가기]
  on(E['t-custom'], () => call('custom'));
  on(E['p-edit'], () => call('editMap'));
  on(E['b-edit'], () => call('editMap'));
  on(E['b-retry'], () => call('retry'));
  on(E['b-title'], () => call('toTitle'));
  on(E['b-share'], () => shareBill());
  on(E['ev-close'], () => { ui.elevator(null); call('elevator', null); });
  E['ev-list'].addEventListener('click', (e) => {
    const b = e.target.closest('.ev-btn');
    if (!b || b.classList.contains('cur')) return;
    blurActive();
    ui.elevator(null);
    call('elevator', b.dataset.id);
  });
  // 모달 안 스크롤만 허용, 바깥에서 길게 눌러 선택 막기
  document.addEventListener('selectstart', (e) => { if (!(e.target.closest && e.target.closest('input,textarea'))) e.preventDefault(); });
}

const BH = { main: null, sub: undefined, left: undefined, t: 0 };
const THROWS = 5; // 멀리 던지기 기회 수 (점 다섯 개)

/* ================= 공개 API ================= */
export const ui = {
  settings,
  isTouch,
  joy,
  look,

  // 이름 (main reads these live): boss / mid / me, '' = default
  names,
  get namesFromLink() { return namesFromLink; },
  setNames(o = {}, save = false) {
    for (const k of Object.keys(names)) if (k in o) names[k] = cleanName(o[k]);
    if (save) saveNames();
    syncNames();
    return Object.assign({}, names);
  },
  cleanName,
  nameLink,

  // 기력 (hearts): shown once a fight has started; `hit` shakes the row, `down` greys it out
  hearts(n, max = 5, { show = true, hit = false, down = false } = {}) {
    const el = E.hearts; if (!el) return;
    if (!show) { el.hidden = true; return; }
    if (el.childElementCount !== max) { el.textContent = ''; for (let i = 0; i < max; i++) { const h = document.createElement('i'); el.appendChild(h); } }
    el.hidden = false;
    const hs = el.children;
    for (let i = 0; i < max; i++) {
      const full = i < n;
      if (hs[i].classList.contains('on') !== full) {
        hs[i].classList.toggle('on', full);
        if (full) anim(hs[i], [{ transform: 'scale(1.6)' }, { transform: 'scale(1)' }], { duration: 260, easing: 'cubic-bezier(.2,.8,.3,1)' });
        else if (!root.classList.contains('calm')) anim(hs[i], [{ transform: 'scale(1.5) rotate(-15deg)' }, { transform: 'scale(1)' }], { duration: 320, easing: 'ease-out' });
      }
    }
    el.classList.toggle('down', !!down);
    el.classList.toggle('low', n <= 1 && !down);
    if (hit && !root.classList.contains('calm')) anim(el, [{ transform: 'translateX(-5px)' }, { transform: 'translateX(5px)' }, { transform: 'translateX(-3px)' }, { transform: 'translateX(0)' }], { duration: 260 });
  },

  init(handlers = {}) {
    H = handlers || {};
    bindUI();
    if (isTouch) bindTouch();
    syncTitleOpts();
    syncNames();
    E['t-help'].innerHTML = helpHTML();
    const boot = E.boot;
    if (boot && !boot.hidden) {
      boot.classList.add('out');
      later(() => { boot.hidden = true; }, 520);
    }
    return ui;
  },

  title(show, d = {}) {
    E.title.hidden = !show;
    if (!show) { openNames(false); openLevels(false); return; }
    syncTitleOpts();
    syncNames();
    setDiffData(d);
    E['t-help'].innerHTML = helpHTML();
    const best = Number(d.best) || 0, bestBoss = Number(d.bestBoss) || 0;
    // (버튼이 좁아 백만 원부터는 '만원' 단위로)
    const won = (n) => (n >= 1e6 ? `${fmt(Math.floor(n / 1e4))}만원` : `${fmt(n)}원`);
    E['t-best'].textContent = best > 0 ? `최고 ${won(best)}` : '기록 없음';
    if (E['t-best-boss']) E['t-best-boss'].textContent = bestBoss > 0 ? `최고 ${won(bestBoss)}` : '기록 없음';
    drawBonusMenu(d.bonusBest);
    ui.bonusHud(null);
    const N = d.levelN || 8, nx = d.next || 1;
    if (E['t-lv-sub']) E['t-lv-sub'].textContent = d.stars > 0 ? `레벨 1~${N} · 다음 레벨 ${nx}` : `레벨 1~${N} · 하루를 레벨로`;
    const dd = E['t-days'];
    if (d.stars > 0) { dd.textContent = `★ ${d.stars}/${d.starsMax || N * 3}`; dd.hidden = false; } else dd.hidden = true;
    if (E.levels && !E.levels.hidden) drawLevels(d);
  },
  // 레벨 선택 창: { levels: [{ n, title, time, fl, tag, goal, open, stars, best, clear }], stars, starsMax, next, diffs, diff }
  levels(show, d) { openLevels(show, d); },
  levelsRefresh(d) { setDiffData(d); if (E.levels && !E.levels.hidden) drawLevels(d); },
  get levelsOpen() { return !!(E.levels && !E.levels.hidden); },

  hud(show) {
    E.hud.hidden = !show;
    const pad = !!(show && isTouch);
    if (!pad) { joyReset(); T.lookId = null; releaseButtons(); }
    E.touch.hidden = !pad;
  },

  mission(info) {
    const m = E.mission;
    if (!info) { m.hidden = true; return; }
    m.hidden = false;
    E['m-title'].textContent = info.title || '';
    E['m-sub'].textContent = info.sub || '';
    E['m-sub'].hidden = !info.sub;
    const q = info.quote ? String(info.quote) : '';
    E['m-quote'].textContent = q && !/^["“'‘]/.test(q) ? `“${q}”` : q;
    E['m-quote'].hidden = !q;
    E['m-note'].textContent = info.note || '';
    E['m-note'].hidden = !info.note;
    m.classList.toggle('rage', info.tone === 'rage');
  },

  tasks(list) {
    const ul = E.tasks;
    const prev = new Map([...ul.children].map((li) => [li.dataset.t, li.classList.contains('done')]));
    ul.textContent = '';
    for (const t of list || []) {
      const li = document.createElement('li');
      const text = String(t.text || '');
      li.dataset.t = text;
      if (t.plain) li.classList.add('plain');
      if (t.done) li.classList.add('done');
      if (!t.plain) { const cb = document.createElement('span'); cb.className = 'cb'; li.appendChild(cb); }
      const s = document.createElement('span'); s.className = 'tt'; s.textContent = text; li.appendChild(s);
      if (!prev.has(text)) li.classList.add('new');
      else if (t.done && !prev.get(text)) anim(li, [{ transform: 'scale(1.06)' }, { transform: 'scale(1)' }], { duration: 300, easing: 'ease-out' });
      ul.appendChild(li);
    }
  },

  stress(pct, { pulse } = {}) {
    const v = clamp(Number(pct) || 0, 0, 100);
    sTarget = v;
    E.stress.classList.toggle('full', v >= 100);
    if (pulse && !root.classList.contains('calm')) {
      E.stress.classList.remove('pulse'); void E.stress.offsetWidth; E.stress.classList.add('pulse');
    }
    if (!sRaf) { sLast = 0; sRaf = requestAnimationFrame(stressTick); }
  },

  money(amount, label = '피해액') {
    const a = Math.round(Number(amount) || 0);
    const txt = fmt(a) + '원';
    if (E['money-lbl'].textContent !== label) E['money-lbl'].textContent = label;
    if (E['money-val'].textContent !== txt) {
      const grew = a > (ui._money || 0);
      E['money-val'].textContent = txt;
      if (grew) anim(E['money-val'], [{ transform: 'scale(1.22)', color: '#fff3a0' }, { transform: 'scale(1)' }], { duration: 280, easing: 'cubic-bezier(.2,.8,.3,1)' });
    }
    ui._money = a;
    E.money.classList.toggle('big', a > 0);
  },
  _money: 0,

  timer(seconds) {
    const el = E.timer;
    if (seconds == null) { el.hidden = true; tLast = null; return; }
    el.hidden = false;
    const n = Math.max(0, Math.ceil(seconds));
    if (n === tLast) return;
    tLast = n;
    el.textContent = fmtTime(n);
    const low = n <= 10;
    el.classList.toggle('low', low);
    if (low && n > 0) anim(el, [{ transform: 'scale(1.25)' }, { transform: 'scale(1)' }], { duration: 320, easing: 'ease-out' });
  },

  // 번외 진행 표시: { id, main 큰 점수, sub 작은 설명, left 남은 기회 } — 매 프레임 불러도 됨. null 이면 끔 (스트레스 · 기력 · 피해액은 번외에서 숨긴다)
  bonusHud(d) {
    const el = E.bhud; if (!el) return;
    if (!d) { if (!el.hidden) { el.hidden = true; E.hud.classList.remove('bonus'); BH.main = null; BH.sub = BH.left = undefined; } return; }
    if (el.hidden) { el.hidden = false; E.hud.classList.add('bonus'); }
    const main = String(d.main == null ? '' : d.main), sub = String(d.sub == null ? '' : d.sub), left = d.left == null || !Number.isFinite(+d.left) ? null : Math.max(0, Math.round(+d.left));
    if (main !== BH.main) {
      const first = BH.main == null; BH.main = main;
      E['bh-main'].textContent = main;
      const t = now();
      if (!first && t - (BH.t || 0) > 120 && !root.classList.contains('calm')) { BH.t = t; anim(E['bh-main'], [{ transform: 'scale(1.16)' }, { transform: 'scale(1)' }], { duration: 220, easing: 'cubic-bezier(.2,.8,.3,1)' }); }
    }
    if (sub !== BH.sub) { BH.sub = sub; E['bh-sub'].textContent = sub; E['bh-sub'].hidden = !sub; }
    if (left !== BH.left) {
      BH.left = left;
      const lf = E['bh-left']; lf.hidden = left == null; lf.textContent = '';
      if (left != null) {
        lf.setAttribute('aria-label', `남은 기회 ${left}번`);
        lf.append('남은 기회');
        for (let i = 0; i < Math.max(THROWS, left); i++) { const p = document.createElement('i'); if (i < left) p.className = 'on'; lf.appendChild(p); }
      }
    }
  },

  // grows with the count (tiers recolour it at 10 / 20 / 30); every hit kicks it, milestones kick harder
  combo(n) {
    const el = E.combo;
    if (!n || n < 2) { el.hidden = true; el.dataset.tier = '0'; return; }
    n = Math.round(n);
    el.hidden = false;
    el.innerHTML = `x<b>${n}</b> 연타`;
    const tier = n >= 30 ? 3 : n >= 20 ? 2 : n >= 10 ? 1 : 0;
    el.dataset.tier = String(tier);
    const cs = 1 + Math.min(n, 40) * 0.018;
    el.style.transform = `scale(${cs.toFixed(3)})`;
    const calm = root.classList.contains('calm');
    const big = n % 10 === 0;
    anim(el, calm ? [{ opacity: 0.6 }, { opacity: 1 }] : [
      { transform: `scale(${(cs * (big ? 1.7 : 1.32)).toFixed(3)}) rotate(${big ? -8 : (n % 2 ? -5 : 5)}deg)` },
      { transform: `scale(${(cs * 0.94).toFixed(3)}) rotate(0deg)`, offset: 0.55 },
      { transform: `scale(${cs.toFixed(3)})` },
    ], { duration: big ? 420 : 240, easing: 'cubic-bezier(.2,.8,.3,1)' });
  },

  special(ratio) {
    const r = clamp(Number(ratio) || 0, 0, 1);
    if (Math.abs(r - spRatio) < 0.004 && (r >= 1) === (spRatio >= 1)) return;
    spRatio = r;
    drawSpecial();
  },

  // 터치 버튼 이름 바꾸기 ({ attack, kick, interact, jump, guard } — 사람을 잡은 동안 던지기 · 메치기 · 놓기 · 내려찍기 · 돌리기),
  // null 이면 원래 이름으로. 같은 값이면 아무것도 안 한다 (매 프레임 불러도 됨)
  touchLabels(map) {
    const key = map ? JSON.stringify(map) : '';
    if (key === tLabelKey || !E.tbtns) return;
    tLabelKey = key;
    for (const btn of E.tbtns.querySelectorAll('.tbtn')) {
      const act = btn.dataset.act;
      if (act === 'special') continue; // (게이지가 든 span — 그대로)
      if (btn.dataset.label == null) btn.dataset.label = btn.textContent;
      const want = map && map[act] ? map[act] : btn.dataset.label;
      if (btn.textContent !== want) btn.textContent = want;
      btn.classList.toggle('alt', !!(map && map[act]));
    }
  },

  keys(list) {
    const el = E.keys;
    qCap = null;
    el.textContent = '';
    if (!list || !list.length) { el.hidden = true; return; }
    el.hidden = false;
    for (const it of list) {
      const d = document.createElement('div'); d.className = 'kh';
      const kc = document.createElement('span'); kc.className = 'kc';
      const b = document.createElement('b'); b.textContent = it.k; kc.appendChild(b);
      const t = document.createElement('span'); t.textContent = it.t || '';
      d.append(kc, t); el.appendChild(d);
      if (String(it.k).toUpperCase() === 'Q') { qCap = kc; kc.classList.add('charge'); }
    }
    drawSpecial();
  },

  prompt(p) {
    const el = E.prompt;
    if (!p) { if (P.vis) { el.hidden = true; P.vis = false; } P.sx = 0; return; }
    if (innerWidth !== vw || innerHeight !== vh) remeasure();
    if (!P.vis) { el.hidden = false; P.vis = true; }
    const text = p.text || '';
    if (text !== P.text) { E.promptText.textContent = text; P.text = text; P.w = 0; }
    const key = p.key || 'E';
    if (key !== P.key) { E.promptKey.textContent = key; P.key = key; P.w = 0; }
    const hold = p.hold > 0 ? Math.min(1, Math.round(p.hold * 50) / 50) : 0;
    if (hold !== P.hold) {
      P.hold = hold;
      el.classList.toggle('hold', hold > 0);
      el.style.setProperty('--h', hold);
    }
    if (!P.w) { P.w = el.offsetWidth; P.h = el.offsetHeight; }
    const x = clamp(p.x - P.w / 2, 6, vw - P.w - 6), y = clamp(p.y - P.h / 2, 6, vh - P.h - 6);
    // follow the object smoothly: the raw screen point shivers while walking (camera lag + step rounding),
    // so ease toward it, snap when it first shows or jumps to another object, and ignore 1–2 px wobble
    const now = performance.now();
    const dtp = Math.min(0.1, Math.max(0, (now - (P.t || now)) / 1000)); P.t = now;
    if (!P.sx || Math.hypot(x - P.sx, y - P.sy) > 160) { P.sx = x; P.sy = y; }
    else { const k = 1 - Math.exp(-dtp * 10); P.sx += (x - P.sx) * k; P.sy += (y - P.sy) * k; }
    if (Math.abs(P.sx - (P.rx || 0)) >= 1.5 || Math.abs(P.sy - (P.ry || 0)) >= 1.5) { P.rx = Math.round(P.sx); P.ry = Math.round(P.sy); }
    const tx = `translate3d(${P.rx}px,${P.ry}px,0)`;
    if (tx !== P.tx) { el.style.transform = tx; P.tx = tx; }
  },

  bubble(id, b) {
    let o = bubbles.get(id);
    if (!b) { if (o && o.vis) { o.el.hidden = true; o.vis = false; } return; }
    if (!o) {
      const el = document.createElement('div');
      el.className = 'bubble';
      E.world.appendChild(el);
      o = { el, text: null, w: 0, h: 0, vis: true, tx: '' };
      bubbles.set(id, o);
    }
    if (!o.vis) { o.el.hidden = false; o.vis = true; }
    const text = b.text || '';
    if (text !== o.text) {
      o.text = text; o.el.textContent = text; o.w = 0;
      o.el.classList.toggle('long', text.length > 22);
      if (o.vis) anim(o.el, [{ opacity: 0 }, { opacity: 1 }], { duration: 160 });
    }
    if (!o.w) { o.w = o.el.offsetWidth; o.h = o.el.offsetHeight; }
    const x = clamp(b.x - o.w / 2, 6, vw - o.w - 6), y = clamp(b.y - o.h - 10, 6, vh - o.h - 6);
    const tx = `translate3d(${x | 0}px,${y | 0}px,0)`;
    if (tx !== o.tx) { o.el.style.transform = tx; o.tx = tx; }
  },

  // size grows with the amount and the combo; colour steps at 10k / 50k / 200k (t1…t3)
  moneyPop(x, y, amount, combo = 0, label = null) {
    const p = pops[popIdx];
    popIdx = (popIdx + 1) % pops.length;
    if (p.a) p.a.cancel();
    const a = Math.round(Number(amount) || 0);
    // 큰 사건(main 이 photo.note 로 알림, 50~)이 없던 판에도 명장면이 남게: 화면에 뜬 가장 큰 금액을 가볍게(20~40) 알린다
    if (a >= 10000) photo.note('money', Math.min(40, 5 * Math.log10(a)));
    p.s.textContent = (a >= 0 ? '+' : '') + (label ? label + ' ' : '') + fmt(a) + '원'; // "+치료비 20,000원"
    const tier = a >= 200000 ? 3 : a >= 50000 ? 2 : a >= 10000 ? 1 : 0;
    p.w.classList.toggle('huge', tier >= 2);
    p.w.dataset.tier = String(tier);
    p.w.style.transform = `translate3d(${x | 0}px,${y | 0}px,0)`;
    p.w.hidden = false;
    const sc = Math.min(1.9, (0.72 + 0.2 * Math.log10(Math.max(1000, a) / 1000)) * (1 + Math.min(Number(combo) || 0, 30) * 0.012));
    const tilt = ((popIdx % 3) - 1) * 4 - 6, drift = ((popIdx % 5) - 2) * 9;
    const base = `translate(-50%,-50%) rotate(${tilt}deg)`;
    const calm = root.classList.contains('calm');
    const k = p.s.animate ? p.s.animate(calm ? [
      { transform: `${base} scale(${sc.toFixed(2)})`, opacity: 0 },
      { transform: `${base} scale(${sc.toFixed(2)})`, opacity: 1, offset: 0.15 },
      { transform: `${base} translateY(-50px) scale(${sc.toFixed(2)})`, opacity: 0 },
    ] : [
      { transform: `${base} translateY(14px) scale(${(sc * 0.3).toFixed(2)})`, opacity: 0 },
      { transform: `${base} translate(${drift * 0.3}px,-18px) scale(${(sc * 1.35).toFixed(2)})`, opacity: 1, offset: 0.13 },
      { transform: `${base} translate(${drift * 0.5}px,-4px) scale(${(sc * 0.9).toFixed(2)})`, opacity: 1, offset: 0.24 },
      { transform: `${base} translate(${drift * 0.6}px,-16px) scale(${(sc * 1.06).toFixed(2)})`, opacity: 1, offset: 0.34 },
      { transform: `${base} translate(${drift * 0.7}px,-12px) scale(${sc.toFixed(2)})`, opacity: 1, offset: 0.45 },
      { transform: `${base} translate(${drift}px,-80px) scale(${(sc * 0.92).toFixed(2)})`, opacity: 0 },
    ], { duration: 1150 + tier * 150, easing: 'cubic-bezier(.2,.7,.4,1)', fill: 'forwards' }) : null;
    p.a = k;
    if (k) k.onfinish = () => { if (p.a === k) { p.w.hidden = true; p.a = null; } };
    else later(() => { p.w.hidden = true; }, 1100);
  },

  subtitle(speaker, text, ms = 2600) {
    const el = E.subtitle;
    if (!text) { clearTimeout(timers.sub); el.hidden = true; return; }
    el.querySelector('.sp').textContent = speaker || '';
    el.querySelector('.tx').textContent = text;
    const wasHidden = el.hidden;
    el.getAnimations && el.getAnimations().forEach((a) => a.cancel());
    showFor('sub', el, ms);
    if (wasHidden) anim(el, [{ opacity: 0, transform: 'translate(-50%, 8px)' }, { opacity: 1, transform: 'translate(-50%, 0)' }], { duration: 180, easing: 'ease-out' });
  },

  toast(text, ms = 2000) {
    const el = E.toast;
    if (!text) { clearTimeout(timers.toast); el.hidden = true; return; }
    el.textContent = text;
    el.getAnimations && el.getAnimations().forEach((a) => a.cancel());
    showFor('toast', el, ms);
    anim(el, [{ opacity: 0, transform: 'translate(-50%, 10px) scale(.95)' }, { opacity: 1, transform: 'translate(-50%, 0) scale(1)' }], { duration: 200, easing: 'ease-out' });
  },

  banner(text, sub, ms = 1800) {
    const el = E.banner;
    if (!text) { clearTimeout(timers.banner); el.hidden = true; return; }
    el.querySelector('strong').textContent = text;
    el.querySelector('span').textContent = sub || '';
    el.getAnimations && el.getAnimations().forEach((a) => a.cancel());
    showFor('banner', el, ms);
    const calm = root.classList.contains('calm');
    anim(el.querySelector('strong'), calm
      ? [{ opacity: 0 }, { opacity: 1 }]
      : [{ transform: 'scale(2.2) rotate(-4deg)', opacity: 0 }, { transform: 'scale(.92) rotate(1deg)', opacity: 1, offset: 0.6 }, { transform: 'scale(1) rotate(0)', opacity: 1 }],
    { duration: 380, easing: 'cubic-bezier(.2,.8,.3,1)' });
  },

  flash(color = '#fff', ms = 180) {
    const el = E.flash;
    el.style.background = color;
    const peak = root.classList.contains('calm') ? 0.3 : 0.75;
    anim(el, [{ opacity: peak }, { opacity: 0 }], { duration: ms, easing: 'ease-out' });
  },

  // special wind-up: speed lines rushing in from the screen edges (calm: a soft vignette pulse instead)
  windup(ms = 500) {
    let el = E.speed;
    if (!el) { el = E.speed = document.createElement('div'); el.id = 'speed'; el.setAttribute('aria-hidden', 'true'); E.flash.parentNode.insertBefore(el, E.flash); }
    el.classList.toggle('soft', root.classList.contains('calm'));
    el.getAnimations && el.getAnimations().forEach((a) => a.cancel());
    el.style.display = 'block';
    const k = anim(el, [
      { opacity: 0, transform: 'scale(1.25)' },
      { opacity: 1, transform: 'scale(1.05)', offset: 0.35 },
      { opacity: 1, transform: 'scale(1)', offset: 0.9 },
      { opacity: 0, transform: 'scale(.98)' },
    ], { duration: ms, easing: 'ease-in' });
    if (k) k.onfinish = () => { el.style.display = 'none'; }; else later(() => { el.style.display = 'none'; }, ms);
  },

  vignette(level) {
    const l = clamp(Number(level) || 0, 0, 1);
    E.vignette.style.opacity = l;
    E.vignette.classList.toggle('beat', l > 0.55);
  },

  fade(info, ms = 1600) {
    const el = E.fade;
    el.classList.toggle('blank', !info);
    if (info) {
      if (E['f-lv']) E['f-lv'].textContent = info.lv || ''; // "레벨 3 · 7층 · 보통"
      E['f-time'].textContent = info.time || '';
      E['f-title'].textContent = info.title || '';
      E['f-sub'].textContent = info.sub || '';
      if (E['f-goal']) E['f-goal'].textContent = info.goal || ''; // "★ 목표 피해액 … · 중간보스가 덤벼요"
    }
    const wasHidden = el.hidden;
    el.hidden = false;
    if (info && info.time) {
      if (wasHidden) requestAnimationFrame(() => setClock(info.time)); else setClock(info.time);
    }
    fadeMs = ms;
    if (fadeAnim) fadeAnim.cancel();
    const from = wasHidden ? 0 : Number(getComputedStyle(el).opacity) || 0;
    const dur = Math.round(Math.min(450, ms * 0.3) * (1 - from));
    return new Promise((res) => {
      const done = () => { el.style.opacity = 1; fadeShownAt = now(); res(); };
      if (dur < 16 || !el.animate) { done(); return; }
      el.style.opacity = from;
      const a = el.animate([{ opacity: from }, { opacity: 1 }], { duration: dur, easing: 'ease-out', fill: 'forwards' });
      fadeAnim = a;
      let settled = false;
      a.onfinish = () => { if (settled) return; settled = true; if (fadeAnim === a) fadeAnim = null; done(); };
      a.oncancel = () => { if (settled) return; settled = true; res(); };
      later(() => { if (!settled) { settled = true; if (fadeAnim === a) fadeAnim = null; a.cancel(); done(); } }, dur + 250);
    });
  },

  fadeOut() {
    const el = E.fade;
    if (el.hidden) return Promise.resolve();
    const wait = Math.max(0, fadeShownAt + fadeMs - now());
    return new Promise((res) => {
      later(() => {
        if (fadeAnim) fadeAnim.cancel();
        let doneOut = false;
        const finish = () => { if (doneOut) return; doneOut = true; el.hidden = true; el.style.opacity = 0; res(); };
        if (!el.animate) { finish(); return; }
        const a = el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 450, easing: 'ease-in', fill: 'forwards' });
        fadeAnim = a;
        a.onfinish = () => { if (fadeAnim === a) fadeAnim = null; finish(); };
        a.oncancel = () => { if (!doneOut) { doneOut = true; res(); } };
        // never let a stalled animation clock (throttled frames) hold the game frozen behind the card
        later(() => { if (!doneOut) { if (fadeAnim === a) { fadeAnim = null; a.cancel(); } finish(); } }, 700);
      }, wait);
    });
  },

  elevator(panel) {
    const el = E.elevator;
    if (!panel) { el.hidden = true; return; }
    const list = E['ev-list'];
    list.textContent = '';
    for (const f of panel.floors || []) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'ev-btn'; b.dataset.id = f.id;
      const cur = f.id === panel.current;
      if (cur) { b.classList.add('cur'); b.setAttribute('aria-disabled', 'true'); }
      if (panel.sel === f.id) b.classList.add('sel');
      const fl = document.createElement('span'); fl.className = 'fl' + (String(f.label || '').length > 1 ? ' long' : ''); fl.textContent = f.label || f.id;
      const tx = document.createElement('span'); tx.className = 'tx';
      const bb = document.createElement('b'); bb.textContent = f.name || f.label || '';
      const sm = document.createElement('small'); sm.textContent = cur ? '지금 여기' : (f.sub || '이 층으로 가기');
      tx.append(bb, sm); b.append(fl, tx);
      if (f.keyLabel) { const k = document.createElement('span'); k.className = 'kc ev-key'; const kb = document.createElement('b'); kb.textContent = f.keyLabel; k.appendChild(kb); b.appendChild(k); }
      list.appendChild(b);
    }
    el.hidden = false;
  },

  pause(show, { canSkip, level = 0, custom = false } = {}) {
    E.pause.hidden = !show;
    if (!show) return;
    if (E['p-edit']) E['p-edit'].hidden = !custom;
    E['p-skip'].hidden = !canSkip;
    E['p-skip'].textContent = level ? '이 상황 건너뛰고 난동으로' : '할 일 하나 건너뛰기';
    E['p-quit'].textContent = level ? '그만두기 (조퇴 · 별 없음)' : '그만두고 청구서 받기';
    const ul = E['p-keys'];
    ul.textContent = '';
    for (const [k, t] of isTouch ? PAUSE_KEYS_TOUCH : PAUSE_KEYS_DESK) {
      const li = document.createElement('li');
      if (t.length > 22) li.className = 'wide'; // (잡은 채로 … : 한 줄 전체)
      const kc = document.createElement('span'); kc.className = 'kc';
      const b = document.createElement('b'); b.textContent = k; kc.appendChild(b);
      const s = document.createElement('span'); s.textContent = t;
      li.append(kc, s); ul.appendChild(li);
    }
    joyReset(); releaseButtons();
  },

  bill(data) {
    const el = E.bill;
    if (!data) { el.hidden = true; lastBill = null; dropCard(); return; }
    if (data.photo === undefined) data.photo = photo.best();
    lastBill = data;
    const B = data.mode === 'bonus' ? data.bonus || {} : null;
    E['r-co'].textContent = data.company || '(주)가족같은회사';
    const d = new Date();
    const p2 = (n) => String(n).padStart(2, '0');
    const L = data.mode === 'story' && data.level ? data.level : null;
    el.classList.toggle('lv', !!L);
    el.classList.toggle('fail', !!(L && L.fail));
    if (E['r-h']) E['r-h'].textContent = L && L.fail === 'ko' ? '퇴사 처리 통지서' : L && L.fail === 'quit' ? '조퇴 처리 통지서' : B ? `${B.name || '번외 게임'} 결과` : data.custom ? `「${data.custom}」 피해 청구서` : '피해 청구서';
    el.classList.toggle('custom', !!data.custom);
    if (E['b-edit']) E['b-edit'].hidden = !data.custom;
    E['r-meta'].textContent = `${modeLabel(data)}` + (data.diff ? ` · ${data.diff}` : '') + ` · ${d.getFullYear()}.${p2(d.getMonth() + 1)}.${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}` + (data.meta ? ` · ${data.meta}` : '') + (data.who ? ` · 청구 대상 ${data.who}` : '');
    el.classList.toggle('bonus', !!B);
    if (E['r-score']) { E['r-score'].hidden = !B; E['r-score'].textContent = B ? scoreText(B.score, B.unit) : ''; }
    // 레벨 별: ★ 클리어 · ★ 목표 피해액 · ★ 안 쓰러짐
    const rs = E['r-stars'];
    if (rs) {
      rs.textContent = '';
      rs.hidden = !L;
      if (L) {
        const why = ['끝까지 버티기', `목표 ${fmt(L.goal)}원`, '한 번도 안 쓰러지기'];
        for (let i = 0; i < 3; i++) {
          const on = !!(L.got && L.got[i]);
          const s = document.createElement('span'); s.className = 'rs' + (on ? ' on' : '');
          s.style.setProperty('--d', (0.7 + i * 0.22) + 's');
          const ic = document.createElement('i'); ic.textContent = on ? STAR_ON : STAR_OFF; ic.setAttribute('aria-hidden', 'true');
          const t = document.createElement('small'); t.textContent = why[i];
          s.append(ic, t); rs.appendChild(s);
        }
        rs.setAttribute('aria-label', `별 ${L.stars}개`);
      }
    }
    // 버튼: 레벨이면 [다음 레벨 | 다시 도전] · 다시 하기 · 레벨 선택 · 자랑하기, 아니면 다시 하기 · 자랑하기 · 처음으로
    const next = !!(L && !L.fail && L.hasNext && L.nextOpen);
    el.classList.toggle('next', next);
    if (E['b-next']) { E['b-next'].hidden = !next; E['b-next'].textContent = L && L.unlocked ? `레벨 ${L.n + 1} 열림! 다음 레벨` : '다음 레벨'; }
    if (E['b-levels']) E['b-levels'].hidden = !L;
    E['b-retry'].textContent = L ? (L.fail ? '다시 도전' : '다시 하기') : '다시 하기';
    E['b-retry'].classList.toggle('primary', !next);
    E['b-share'].hidden = !!(L && L.fail);
    E['b-title'].hidden = !!L;
    if (E['b-other']) E['b-other'].hidden = !B;
    if (B && B.id && B.isBest) bonusBest[B.id] = Math.max(Number(bonusBest[B.id]) || 0, Number(B.score) || 0);
    pickBonus(false);
    const tb = E['r-items'];
    tb.textContent = '';
    const items = data.items || [], people = data.people || [];
    if (B) for (const l of B.lines || []) {
      const tr = document.createElement('tr');
      const n = document.createElement('td'); n.className = 'n'; n.colSpan = 2; n.textContent = l[0];
      const a = document.createElement('td'); a.className = 'a'; a.textContent = l[1] == null ? '' : l[1];
      tr.append(n, a); tb.appendChild(tr);
    }
    if (!B && !items.length && !people.length) {
      const tr = document.createElement('tr'); tr.className = 'empty';
      const td = document.createElement('td'); td.colSpan = 3; td.textContent = '부순 물건이 없어요. 참 착한 직원이네요';
      tr.appendChild(td); tb.appendChild(tr);
    }
    const row = (it) => {
      const tr = document.createElement('tr');
      const n = document.createElement('td'); n.className = 'n'; n.textContent = it.name;
      const c = document.createElement('td'); c.className = 'c'; c.textContent = it.count > 1 ? `×${it.count}` : '';
      const a = document.createElement('td'); a.className = 'a'; a.textContent = fmt(it.amount) + '원';
      tr.append(n, c, a); tb.appendChild(tr);
    };
    if (!B) for (const it of items) row(it);
    // 기절시킨 사람들 (치료비 · 위자료) as their own section under the things
    if (!B && people.length) {
      const tr = document.createElement('tr'); tr.className = 'sec';
      const td = document.createElement('td'); td.colSpan = 3; td.textContent = '사람 (치료비 · 위자료)';
      tr.appendChild(td); tb.appendChild(tr);
      for (const it of people) row(it);
    }
    E['r-total'].textContent = fmt(data.total) + '원';
    const best = E['r-best'];
    best.textContent = '';
    const bl = L ? `레벨 ${L.n} ` : data.mode === 'boss' ? '보스전 ' : data.mode === 'rush' ? '일반 ' : '';
    if (B) { // 번외: 신기록은 도장으로, 아니면 최고 기록 한 줄
      const bb = Number(B.best) || 0;
      if (B.isBest) best.textContent = bb > 0 && bb !== Number(B.score) ? `이전 최고 ${scoreText(bb, B.unit)}` : '';
      else if (bb > 0) best.textContent = `최고 기록 ${scoreText(bb, B.unit)}`;
    } else if (data.isBest) {
      const nb = document.createElement('span'); nb.className = 'nb'; nb.textContent = '신기록';
      best.append(nb, document.createTextNode(data.best > 0 && data.best !== data.total ? `${bl}이전 최고 ${fmt(data.best)}원` : `${bl}최고 기록 갱신`));
    } else if (data.best > 0) best.textContent = `${bl}최고 기록 ${fmt(data.best)}원`;
    best.hidden = !best.textContent;
    const r = clamp(Math.round(Number(data.relief) || 0), 0, 100);
    E['r-relief'].textContent = r + '%';
    E['r-relief-bar'].style.width = '0%';
    E['r-rank'].textContent = B && B.isBest ? '신기록' : data.title || '';
    E['r-comment'].textContent = data.comment || '';
    el.hidden = false;
    el.querySelector('.r-scroll').scrollTop = 0;
    requestAnimationFrame(() => requestAnimationFrame(() => { E['r-relief-bar'].style.width = r + '%'; }));
    joyReset(); releaseButtons();
    if (L && L.fail) dropCard(); else makeCard(data);
  },
};

/* 화면 전환 시계가 처음 뜰 때 바늘을 돌리기 위한 초기값 */
handA = 0; minA = 0;

export default ui;
