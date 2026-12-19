// 회사 뿌개기 — 내 맵 만들기: 꾸미기 화면.
// 1단계: 배경(테마) · 방 크기 · 맵 이름 · 저장한 맵 불러오기
// 2단계: 위에서 본 평면도(canvas) + 팔레트(분류 탭 · 사람 · 시작 위치). 고르고 누르면 놓이고(연속), 놓인 것을 누르면
//        골라서 끌어 옮기기 · 돌리기 · 지우기. 되돌리기, 자동으로 채우기, 전부 지우기, 저장(칸 3개), 링크 복사, 해 보기.
// 글자는 전부 textContent / value 로만 넣는다 (링크로 받은 맵 이름도 그대로 그리지 않는다).
// main.js 가 init({ ui, cm, play(map, mode), exit() }) 로 연결한다.

const PI = Math.PI;
let UI = null, CM = null, H = {};
let root = null, R = {};            // DOM
let cur = null;                     // 꾸미는 맵 (CM.validate 를 거친 모양)
let slot = -1, dirty = false;       // 지금 맵이 저장된 칸, 저장 뒤 바뀌었나
let step = 1, tool = null, sel = null, tab = null, drag = null;
let undo = [];
let isOpen = false;
const lastR = {};                   // 물건마다 마지막으로 돌린 방향 (다음에 놓을 때)
let view = { s: 40, ox: 0, oz: 0, dpr: 1, cw: 0, ch: 0 };
let raf = 0;

const ROLE_COL = { worker: '#4e8cff', mid: '#ff8a2a', boss: '#ff4b5c' };
const TINT = { office: '#46597f', pub: '#7a5a40', school: '#a3825a', cafe: '#8a6a4e', gym: '#b07a4a', hospital: '#9fb4bf', shop: '#8c8f99' };
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const btn = (cls, text, fn) => { const b = el('button', cls, text); b.type = 'button'; if (fn) b.addEventListener('click', (e) => { fn(e); }); return b; };
const toast = (t, ms = 1800) => { if (UI && UI.toast) UI.toast(t, ms); };
const CAT = () => CM.catalog();
const theme = () => CAT().TB[cur.theme] || CAT().THEMES[0];

// ================================================================ 공개
export function init(o) {
  UI = o.ui; CM = o.cm; H = o;
  // 휴대폰(손가락 화면 · 좁은 화면)은 그리기 예산을 낮춘다
  const phone = (window.matchMedia && matchMedia('(pointer: coarse)').matches) || Math.min(innerWidth, innerHeight) < 500;
  CM.setBudget(phone ? CM.BUDGET.phone : CM.BUDGET.pc);
  build();
}
// o: {} = 1단계 (지금 맵이 있으면 이어서), { back: true } = 2단계로 바로, { link: map } = 링크로 받은 맵 고르기
export function open(o = {}) {
  if (!cur) cur = CM.blankMap(CAT().THEMES[0].id, 'm');
  isOpen = true;
  root.hidden = false;
  document.documentElement.classList.add('ce-open');
  if (o.link) { showStep(1); linkDialog(o.link); return; }
  showStep(o.back ? 2 : 1);
}
export function close() {
  isOpen = false; drag = null;
  root.hidden = true;
  modal(null);
  document.documentElement.classList.remove('ce-open');
}
export const opened = () => isOpen;
// 시험용: 지금 상태 · 평면도 좌표 → 화면 좌표
export function state() {
  return { open: isOpen, step, tool, sel: sel ? selInfo() : null, slot, dirty, undo: undo.length, tab, modal: R.modal && !R.modal.hidden ? R.mTitle.textContent : null, map: cur ? JSON.parse(JSON.stringify(cur)) : null, view: { s: view.s } };
}
export function toScreen(x, z) { const r = R.cv.getBoundingClientRect(); return { x: r.left + view.ox + x * view.s, y: r.top + view.oz + z * view.s }; }
export function current() { return cur ? CM.validate(cur) : null; }

// ================================================================ DOM
function build() {
  if (root) return;
  root = el('div', 'ce'); root.id = 'cedit'; root.hidden = true;
  root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', '내 맵 만들기');
  (document.getElementById('ui') || document.body).appendChild(root);

  // ---------------- 1단계
  const s1 = R.s1 = el('div', 'ce-s1');
  const c1 = el('div', 'ce-card');
  const h1 = el('div', 'ce-head');
  h1.append(el('h3', '', '내 맵 만들기'), btn('btn ghost ce-exit', '나가기', () => tryExit()));
  c1.appendChild(h1);
  c1.appendChild(el('p', 'ce-lbl', '배경 고르기'));
  R.themes = el('div', 'ce-themes'); c1.appendChild(R.themes);
  const row = el('div', 'ce-row2');
  const szBox = el('div', 'ce-col');
  szBox.appendChild(el('p', 'ce-lbl', '방 크기'));
  R.sizes = el('div', 'ce-seg'); szBox.appendChild(R.sizes);
  for (const s of CM.SIZES) {
    const b = btn('', '', () => setSize(s.id));
    b.dataset.size = s.id;
    b.append(el('b', '', s.name), el('small', '', `${s.w}×${s.d}m`));
    R.sizes.appendChild(b);
  }
  const nmBox = el('div', 'ce-col');
  nmBox.appendChild(el('p', 'ce-lbl', '맵 이름'));
  R.name = el('input', 'ce-name'); R.name.type = 'text'; R.name.maxLength = 24; R.name.placeholder = '내 맵'; R.name.autocomplete = 'off'; R.name.spellcheck = false; R.name.setAttribute('enterkeyhint', 'done');
  R.name.addEventListener('input', () => { const c = Array.from(R.name.value).slice(0, CM.LIMITS.name).join(''); if (c !== R.name.value) R.name.value = c; });
  R.name.addEventListener('change', () => { cur.name = CM.cleanText(R.name.value, CM.LIMITS.name) || '내 맵'; dirty = true; syncTop(); });
  R.name.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); R.name.blur(); } });
  nmBox.appendChild(R.name);
  row.append(szBox, nmBox);
  c1.appendChild(row);
  R.go1 = el('div', 'ce-go1');
  c1.appendChild(R.go1);
  c1.appendChild(el('p', 'ce-lbl', '저장한 맵'));
  R.slots = el('div', 'ce-slots'); c1.appendChild(R.slots);
  s1.appendChild(c1);
  root.appendChild(s1);

  // ---------------- 2단계
  const s2 = R.s2 = el('div', 'ce-s2');
  const top = el('div', 'ce-top');
  R.back = btn('btn ghost ce-back', '배경 · 크기', () => showStep(1));
  R.title = el('div', 'ce-title');
  R.tName = el('b'); R.tSub = el('small');
  R.title.append(R.tName, R.tSub);
  R.count = el('div', 'ce-count');
  R.exit2 = btn('btn ghost ce-exit', '나가기', () => tryExit());
  top.append(R.back, R.title, R.count, R.exit2);
  s2.appendChild(top);

  const main = el('div', 'ce-main');
  const plan = R.plan = el('div', 'ce-plan');
  R.cv = el('canvas', 'ce-cv'); R.cv.setAttribute('aria-label', '평면도');
  plan.appendChild(R.cv);
  R.hint = el('p', 'ce-hint', '');
  plan.appendChild(R.hint);
  R.adNote = el('p', 'ce-adnote', '광고판은 자동으로 걸려요');
  plan.appendChild(R.adNote);
  // 고른 것 도구 (평면도 위에 뜬다)
  R.sel = el('div', 'ce-sel'); R.sel.hidden = true;
  R.selName = el('b', 'ce-sel-n');
  R.selRot = btn('btn', '돌리기', () => rotateSel());
  R.selDel = btn('btn warn', '지우기', () => deleteSel());
  R.selClose = btn('btn ghost ce-sel-x', '닫기', () => select(null));
  const sr1 = el('div', 'ce-sel-r'); sr1.append(R.selName, R.selRot, R.selDel, R.selClose);
  R.selP = el('div', 'ce-sel-r ce-sel-p');
  R.roles = el('div', 'ce-seg ce-roles');
  for (const r of CM.ROLES) { const b = btn('', r.name, () => setRole(r.id)); b.dataset.role = r.id; R.roles.appendChild(b); }
  R.pName = el('input', 'ce-pname'); R.pName.type = 'text'; R.pName.maxLength = 16; R.pName.placeholder = '이름 (선택)'; R.pName.autocomplete = 'off'; R.pName.spellcheck = false;
  R.pName.addEventListener('input', () => { const c = Array.from(R.pName.value).slice(0, CM.LIMITS.pname).join(''); if (c !== R.pName.value) R.pName.value = c; });
  R.pName.addEventListener('change', () => setPName(R.pName.value));
  R.pName.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); setPName(R.pName.value); R.pName.blur(); } });
  R.selP.append(R.roles, R.pName);
  R.sel.append(sr1, R.selP);
  // (고른 것 도구 판은 팔레트 쪽 맨 위: 평면도를 가리지 않는다)
  main.appendChild(plan);

  const side = R.side = el('div', 'ce-side');
  R.tabs = el('div', 'ce-tabs'); R.tabs.setAttribute('role', 'tablist');
  R.pal = el('div', 'ce-pal');
  side.append(R.sel, R.tabs, R.pal);
  main.appendChild(side);
  s2.appendChild(main);

  const bar = el('div', 'ce-bar');
  const tools = el('div', 'ce-tools');
  R.undo = btn('btn', '되돌리기', () => doUndo());
  R.fill = btn('btn', '자동으로 채우기', () => doFill());
  R.clear = btn('btn ghost', '전부 지우기', () => confirmBox('전부 지울까요?', '놓은 물건과 사람이 모두 사라져요. (되돌리기로 살릴 수 있어요)', '전부 지우기', () => { push(); cur.items = []; cur.people = []; select(null); changed(); toast('전부 지웠어요'); }));
  tools.append(R.undo, R.fill, R.clear);
  const go = el('div', 'ce-play');
  R.save = btn('btn', '저장', () => slotDialog());
  R.link = btn('btn share', '링크 복사', () => doLink());
  R.rush = btn('btn warn', '1분 난동', () => play('rush'));
  R.free = btn('btn primary', '해 보기', () => play('free'));
  R.free.appendChild(el('span', 'ce-long', ' — 자유 난동')); // (휴대폰 세로: "해 보기"만)
  go.append(R.save, R.link, R.rush, R.free);
  bar.append(tools, go);
  s2.appendChild(bar);
  root.appendChild(s2);

  // ---------------- 작은 창 (확인 · 저장 칸 · 링크)
  R.modal = el('div', 'ce-modal'); R.modal.hidden = true;
  const mc = el('div', 'ce-mcard');
  R.mTitle = el('h4'); R.mText = el('p'); R.mBody = el('div', 'ce-mbody'); R.mBtns = el('div', 'ce-mbtns');
  mc.append(R.mTitle, R.mText, R.mBody, R.mBtns);
  R.modal.appendChild(mc);
  R.modal.addEventListener('pointerdown', (e) => { if (e.target === R.modal && R.modal.dataset.soft) modal(null); });
  root.appendChild(R.modal);

  // ---------------- 입력
  const cv = R.cv;
  cv.addEventListener('pointerdown', onDown);
  cv.addEventListener('pointermove', onMove);
  cv.addEventListener('pointerup', onUp);
  cv.addEventListener('pointercancel', onCancel);
  cv.addEventListener('contextmenu', (e) => e.preventDefault());
  addEventListener('keydown', onKey);
  if (window.ResizeObserver) new ResizeObserver(() => fit()).observe(R.plan);
  addEventListener('resize', () => fit());
  root.addEventListener('selectstart', (e) => { if (!(e.target.closest && e.target.closest('input'))) e.preventDefault(); });
}

// ================================================================ 1단계
function showStep(n) {
  step = n;
  R.s1.hidden = n !== 1; R.s2.hidden = n !== 2;
  modal(null);
  if (n === 1) drawStep1();
  else { if (!tab) tab = firstTab(); drawTabs(); drawPal(); select(null); syncTop(); requestAnimationFrame(() => { fit(); }); }
}
function drawStep1() {
  R.themes.textContent = '';
  for (const t of CAT().THEMES) {
    const b = btn('ce-th', '', () => setTheme(t.id));
    b.dataset.theme = t.id;
    b.setAttribute('aria-pressed', String(t.id === cur.theme));
    const sw = el('i', 'ce-sw'); sw.style.background = t.plan || TINT[t.id] || '#6b7280';
    const tx = el('span', 'ce-th-tx');
    tx.append(el('b', '', t.name || t.id), el('small', '', t.sub || ''));
    b.append(sw, tx);
    R.themes.appendChild(b);
  }
  const szId = (CM.SIZES.find((s) => s.w === cur.w && s.d === cur.d) || {}).id;
  for (const b of R.sizes.children) b.setAttribute('aria-pressed', String(b.dataset.size === szId));
  R.name.value = cur.name;
  R.go1.textContent = '';
  const has = cur.items.length + cur.people.length > 0;
  if (has) R.go1.append(btn('btn primary ce-next', '계속 꾸미기', () => { readName(); showStep(2); }), btn('btn ghost', '새 맵', () => confirmBox('새 맵을 만들까요?', '지금 꾸민 것은 저장하지 않으면 사라져요.', '새로 만들기', () => { push(); const t = cur.theme; cur = CM.blankMap(t, 'm', ''); slot = -1; dirty = false; drawStep1(); })));
  else R.go1.append(btn('btn ce-next-empty', '빈 방으로 시작', () => { readName(); showStep(2); }), btn('btn primary ce-next', '자동으로 채워서 시작', () => { readName(); push(); CM.autoFill(cur); dirty = true; showStep(2); toast(`물건 ${cur.items.length}개 · 사람 ${cur.people.length}명을 놓았어요. 마음대로 바꿔 보세요`, 2600); }));
  drawSlots();
}
function drawSlots() {
  R.slots.textContent = '';
  const S = CM.loadSlots();
  S.forEach((m, i) => {
    const b = btn('ce-slot' + (m ? '' : ' empty') + (i === slot ? ' cur' : ''), '', () => { if (!m) return; const go = () => { cur = m; slot = i; dirty = false; undo = []; showStep(2); toast(`칸 ${i + 1} 「${m.name}」를 불러왔어요`); }; if (dirty && (cur.items.length || cur.people.length)) confirmBox('불러올까요?', '지금 꾸민 것은 저장하지 않으면 사라져요.', '불러오기', go); else go(); });
    b.dataset.slot = String(i);
    b.append(el('i', 'ce-sn', String(i + 1)));
    const tx = el('span', 'ce-st');
    if (m) { const th = CAT().TB[m.theme]; tx.append(el('b', '', m.name), el('small', '', `${th ? th.name : ''} · 물건 ${m.items.length} · 사람 ${m.people.length}`)); }
    else tx.append(el('b', '', '빈 칸'), el('small', '', '꾸민 맵을 [저장]하면 여기에'));
    b.appendChild(tx);
    if (!m) b.disabled = true;
    R.slots.appendChild(b);
  });
}
function readName() { if (step !== 1) return; cur.name = CM.cleanText(R.name.value, CM.LIMITS.name) || '내 맵'; }
function setTheme(id) {
  if (id === cur.theme) return;
  push();
  const before = cur.items.length + cur.people.length;
  cur = CM.validate(Object.assign({}, cur, { theme: id }));
  // 새 배경에 없는 사람은 그 배경의 사람으로 바꿔 둔다 (validate 가 버리기 전에)
  dirty = true; tab = null;
  drawStep1();
  const lost = before - (cur.items.length + cur.people.length);
  if (lost > 0) toast(`새 배경에 안 맞는 ${lost}개를 뺐어요`, 2200);
}
function setSize(id) {
  const s = CM.SIZES.find((q) => q.id === id); if (!s || (s.w === cur.w && s.d === cur.d)) return;
  push();
  const before = cur.items.length + cur.people.length;
  const k = s.d / cur.d;
  cur = CM.validate(Object.assign({}, cur, { w: s.w, d: s.d, spawn: { x: cur.spawn.x * s.w / cur.w, z: cur.spawn.z * k, r: cur.spawn.r } }));
  dirty = true;
  drawStep1();
  const lost = before - (cur.items.length + cur.people.length);
  if (lost > 0) toast(`방 밖으로 나간 ${lost}개를 뺐어요`, 2200);
}

// ================================================================ 2단계: 팔레트
function tabsList() {
  const th = theme();
  const cats = CAT().CATS.filter((c) => th.items.some((id) => CAT().IB[id].cat === c));
  return [...cats, '사람', '시작 위치'];
}
function firstTab() { return tabsList()[0]; }
function drawTabs() {
  const L = tabsList();
  if (!L.includes(tab)) tab = L[0];
  R.tabs.textContent = '';
  for (const t of L) {
    const b = btn('ce-tab', t, () => { tab = t; drawTabs(); drawPal(); });
    b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(t === tab)); b.dataset.tab = t;
    R.tabs.appendChild(b);
  }
}
function drawPal() {
  R.pal.textContent = '';
  const th = theme();
  const mk = (key, name, draw, sub) => {
    const b = btn('ce-it', '', () => { setTool(tool && tool.key === key ? null : key); });
    b.dataset.tool = key;
    b.setAttribute('aria-pressed', String(!!(tool && tool.key === key)));
    const c = el('canvas', 'ce-ic'); c.width = 72; c.height = 72;
    try { draw(c.getContext('2d'), 72); } catch (e) { /* 그림이 없어도 이름은 보인다 */ }
    const tx = el('span', 'ce-it-tx'); tx.append(el('b', '', name)); if (sub) tx.append(el('small', '', sub));
    b.append(c, tx);
    R.pal.appendChild(b);
  };
  if (tab === '사람') {
    th.people.forEach((p, i) => mk('person:' + i, p.label || '사람', (c, S) => drawPersonIcon(c, S, p.role === 'boss' ? 'boss' : p.rank === 'mid' ? 'mid' : 'worker'), p.role === 'boss' ? '보스' : p.rank === 'mid' ? '중간보스' : '직원'));
  } else if (tab === '시작 위치') {
    mk('spawn', '시작 위치', (c, S) => drawSpawnIcon(c, S), '누른 곳에서 시작');
  } else {
    for (const id of th.items) { const d = CAT().IB[id]; if (d.cat !== tab) continue; mk('item:' + id, d.name, (c, S) => CAT().drawIcon(c, id, S), [d.wall ? '벽에 붙어요' : '', d.max ? `${d.max}개까지` : ''].filter(Boolean).join(' · ') || null); }
  }
  hint();
}
function setTool(key) {
  tool = key ? { key, kind: key.split(':')[0], id: key.split(':')[1] } : null;
  for (const b of R.pal.children) b.setAttribute('aria-pressed', String(!!(tool && b.dataset.tool === tool.key)));
  if (tool) select(null);
  hint();
}
function hint() {
  R.hint.textContent = tool ? (tool.kind === 'spawn' ? '평면도를 누르면 시작 위치가 옮겨져요' : '평면도를 누르면 놓여요 · 계속 누르면 계속 놓여요') : '팔레트에서 고르고 평면도를 누르세요 · 놓인 것을 누르면 옮기기 · 돌리기 · 지우기';
}
function syncTop() {
  if (!cur) return;
  R.tName.textContent = cur.name;
  R.tSub.textContent = `${theme().name} · ${cur.w}×${cur.d}m`;
  const c = CM.counts(cur);
  const wt = Math.round(CM.weight(cur) / CM.budget() * 100);
  R.count.textContent = `물건 ${c.items}/${CM.LIMITS.items} · 사람 ${c.people}/${CM.LIMITS.people} · 무게 ${wt}%`;
  R.count.classList.toggle('heavy', wt >= 90);
  R.undo.disabled = !undo.length;
}

// ================================================================ 평면도
function fit() {
  if (!isOpen || step !== 2) return;
  const r = R.plan.getBoundingClientRect();
  const cw = Math.max(50, Math.floor(r.width)), ch = Math.max(50, Math.floor(r.height));
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  view.cw = cw; view.ch = ch; view.dpr = dpr;
  const pad = Math.max(10, Math.min(cw, ch) * 0.04);
  view.s = Math.max(4, Math.min((cw - pad * 2) / cur.w, (ch - pad * 2) / cur.d));
  view.ox = cw / 2; view.oz = ch / 2;
  R.cv.width = Math.round(cw * dpr); R.cv.height = Math.round(ch * dpr);
  R.cv.style.width = cw + 'px'; R.cv.style.height = ch + 'px';
  draw();
}
function redraw() { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; draw(); }); }
function draw() {
  if (!isOpen || step !== 2) return;
  const c = R.cv.getContext('2d'), { s, ox, oz, dpr } = view;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, view.cw, view.ch);
  const W = cur.w, D = cur.d, x0 = ox - W / 2 * s, z0 = oz - D / 2 * s;
  const th = theme();
  // 바닥 + 격자 (0.5 m 옅게, 1 m 진하게)
  c.fillStyle = th.plan || TINT[th.id] || '#5b6270';
  c.fillRect(x0, z0, W * s, D * s);
  c.lineWidth = 1;
  for (let k = 0.5; k < Math.max(W, D); k += 0.5) {
    const major = Math.abs(k - Math.round(k)) < 1e-6;
    if (s * 0.5 < 6 && !major) continue;
    c.strokeStyle = major ? 'rgba(255,255,255,.16)' : 'rgba(255,255,255,.07)';
    c.beginPath();
    if (k < W) { c.moveTo(Math.round(x0 + k * s) + 0.5, z0); c.lineTo(Math.round(x0 + k * s) + 0.5, z0 + D * s); }
    if (k < D) { c.moveTo(x0, Math.round(z0 + k * s) + 0.5); c.lineTo(x0 + W * s, Math.round(z0 + k * s) + 0.5); }
    c.stroke();
  }
  // 벽 (창이 있는 벽은 하늘색 띠)
  const wt = Math.max(3, s * 0.16);
  c.fillStyle = '#d9dde4';
  c.fillRect(x0 - wt, z0 - wt, W * s + wt * 2, wt); c.fillRect(x0 - wt, z0 + D * s, W * s + wt * 2, wt);
  c.fillRect(x0 - wt, z0, wt, D * s); c.fillRect(x0 + W * s, z0, wt, D * s);
  for (const ws of CM.winSides(cur)) {
    c.fillStyle = '#8fd0ee';
    const seg = (ax, az, bw, bh) => c.fillRect(ax, az, bw, bh);
    if (ws === 'north') seg(x0, z0 - wt * 0.75, W * s, wt * 0.5);
    if (ws === 'south') seg(x0, z0 + D * s + wt * 0.25, W * s, wt * 0.5);
    if (ws === 'west') seg(x0 - wt * 0.75, z0, wt * 0.5, D * s);
    if (ws === 'east') seg(x0 + W * s + wt * 0.25, z0, wt * 0.5, D * s);
  }
  drawAds(c);
  // 시작 위치 (둘레 1 m 는 비운다)
  const sp = cur.spawn, spx = ox + sp.x * s, spz = oz + sp.z * s;
  c.save();
  c.setLineDash([5, 4]); c.strokeStyle = 'rgba(255,210,63,.75)'; c.lineWidth = 2;
  c.beginPath(); c.arc(spx, spz, 1.0 * s, 0, PI * 2); c.stroke();
  c.restore();
  // 물건 (바닥 → 벽)
  const items = cur.items.slice().sort((a, b) => (CAT().IB[a.t].wall ? 1 : 0) - (CAT().IB[b.t].wall ? 1 : 0));
  for (const it of items) drawItem(c, it);
  for (const p of cur.people) drawPerson(c, p);
  drawSpawn(c, spx, spz, sp.r, sel && sel.kind === 'spawn');
  // 고른 것 테두리
  if (sel) {
    const bb = selBox();
    if (bb) {
      const bad = drag && drag.moved && drag.bad;
      c.save(); c.strokeStyle = bad ? '#ff4b5c' : '#ffd23f'; c.lineWidth = 3; c.setLineDash(bad ? [6, 4] : []);
      c.strokeRect(ox + bb.x0 * s - 3, oz + bb.z0 * s - 3, (bb.x1 - bb.x0) * s + 6, (bb.z1 - bb.z0) * s + 6);
      c.restore();
    }
  }
}
// 광고판이 걸릴 자리 (옅게 · 지울 수 없음): 벽걸이는 벽 안쪽 띠, 세워 둔 판은 바닥 자리 테두리. 놀 때와 같은 CM.adSlots 계산
function drawAds(c) {
  let L = [];
  try { L = CM.adSlots(cur); } catch (e) { return; }
  const { s, ox, oz } = view;
  c.save();
  c.font = `800 ${Math.max(9, Math.round(s * 0.26))}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
  for (const a of L) {
    const sp = a.ad === 'ailab';
    let bx0, bz0, bw, bh;
    if (a.stand && a.foot) { const f = a.foot; bx0 = f.cx - f.hx; bz0 = f.cz - f.hz; bw = f.hx * 2; bh = f.hz * 2; }
    else {
      const half = (a.w + 0.09) / 2, dep = 0.28, ns = a.side === 'north' || a.side === 'south';
      const n = { north: [0, 1], south: [0, -1], west: [1, 0], east: [-1, 0] }[a.side] || [0, 1];
      const cx = a.x + n[0] * dep / 2, cz = a.z + n[1] * dep / 2;
      bx0 = cx - (ns ? half : dep / 2); bz0 = cz - (ns ? dep / 2 : half); bw = ns ? half * 2 : dep; bh = ns ? dep : half * 2;
    }
    const px = ox + bx0 * s, pz = oz + bz0 * s, pw = bw * s, ph = bh * s;
    c.globalAlpha = 0.5;
    c.fillStyle = sp ? '#3fd18a' : '#ffd23f';
    c.fillRect(px, pz, pw, ph);
    c.globalAlpha = 0.85;
    c.setLineDash([4, 3]); c.lineWidth = 1.5; c.strokeStyle = sp ? '#9df0c4' : '#ffe58a';
    c.strokeRect(px + 0.5, pz + 0.5, pw - 1, ph - 1);
    c.setLineDash([]);
    if (s >= 14) {
      const lx = px + pw / 2, lz = pz + ph / 2, vert = ph > pw * 1.5;
      c.save(); c.translate(lx, lz); if (vert) c.rotate(-PI / 2);
      c.globalAlpha = 0.9; c.fillStyle = '#10121a'; c.fillText('광고', 0, 0.5);
      c.restore();
    }
  }
  c.restore();
  if (R.adNote) R.adNote.textContent = L.length ? `광고판 ${L.length}개는 자동으로 걸려요 (옅은 칸 · 지울 수 없어요)` : '';
}
function drawItem(c, it) {
  const d = CAT().IB[it.t]; if (!d) return;
  const f = CM.footprint(d, it), { s, ox, oz } = view;
  const S = Math.max(d.w, d.d) * s / 0.84;
  c.save();
  c.translate(ox + f.cx * s, oz + f.cz * s);
  c.rotate(-it.r * PI / 2);
  c.translate(-S / 2, -S / 2);
  try { CAT().drawIcon(c, it.t, S); } catch (e) { c.fillStyle = d.col || '#aaa'; c.fillRect(S * 0.08, S * 0.08, S * 0.84, S * 0.84); }
  c.restore();
}
function drawPerson(c, p) {
  const { s, ox, oz } = view, x = ox + p.x * s, y = oz + p.z * s, r = Math.max(6, 0.3 * s);
  const col = ROLE_COL[p.role] || ROLE_COL.worker;
  c.save();
  c.beginPath(); c.arc(x, y, r, 0, PI * 2); c.fillStyle = col; c.fill();
  c.lineWidth = 2; c.strokeStyle = '#fff'; c.stroke();
  // 보는 쪽 (r 0 = 아래)
  const a = p.r * PI / 2, fx = Math.sin(a), fz = Math.cos(a);
  c.beginPath(); c.arc(x + fx * r * 0.55, y + fz * r * 0.55, r * 0.28, 0, PI * 2); c.fillStyle = '#fff'; c.fill();
  if (p.role !== 'worker') { c.fillStyle = '#fff'; c.font = `900 ${Math.round(r * 0.9)}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(p.role === 'boss' ? '보' : '중', x - fx * r * 0.2, y - fz * r * 0.2); }
  const label = p.name || '';
  if (label && s >= 18) {
    c.font = `700 ${Math.max(10, Math.round(s * 0.28))}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'top';
    const w = c.measureText(label).width + 8;
    c.fillStyle = 'rgba(16,18,26,.8)'; c.fillRect(x - w / 2, y + r + 2, w, Math.max(12, s * 0.34));
    c.fillStyle = '#fff'; c.fillText(label, x, y + r + 3);
  }
  c.restore();
}
function drawSpawn(c, x, y, rad, on) {
  const r = Math.max(8, view.s * 0.32);
  c.save();
  c.translate(x, y); c.rotate(-rad);
  c.beginPath(); c.moveTo(0, r * 1.25); c.lineTo(r * 0.85, -r * 0.7); c.lineTo(0, -r * 0.25); c.lineTo(-r * 0.85, -r * 0.7); c.closePath();
  c.fillStyle = '#ffd23f'; c.fill(); c.lineWidth = 2; c.strokeStyle = on ? '#fff' : '#2a1600'; c.stroke();
  c.restore();
  c.save(); c.font = `900 ${Math.max(10, Math.round(view.s * 0.3))}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'top';
  c.fillStyle = '#ffd23f'; c.fillText('시작', x, y + r * 1.4); c.restore();
}
function drawPersonIcon(c, S, role) {
  c.beginPath(); c.arc(S / 2, S / 2, S * 0.3, 0, PI * 2); c.fillStyle = ROLE_COL[role]; c.fill(); c.lineWidth = S * 0.05; c.strokeStyle = '#fff'; c.stroke();
  c.beginPath(); c.arc(S / 2, S / 2 + S * 0.15, S * 0.09, 0, PI * 2); c.fillStyle = '#fff'; c.fill();
}
function drawSpawnIcon(c, S) {
  const r = S * 0.3; c.translate(S / 2, S / 2);
  c.beginPath(); c.moveTo(0, r * 1.25); c.lineTo(r * 0.85, -r * 0.7); c.lineTo(0, -r * 0.25); c.lineTo(-r * 0.85, -r * 0.7); c.closePath();
  c.fillStyle = '#ffd23f'; c.fill(); c.lineWidth = 2; c.strokeStyle = '#2a1600'; c.stroke();
}

// ================================================================ 고르기 · 놓기 · 옮기기
function world(e) { const r = R.cv.getBoundingClientRect(); return { x: (e.clientX - r.left - view.ox) / view.s, z: (e.clientY - r.top - view.oz) / view.s }; }
const snap = (v) => Math.round(v / 0.25) * 0.25;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
function hitTest(pt) {
  const touch = 0.12;
  // 사람 · 시작 위치가 물건보다 위
  for (let i = cur.people.length - 1; i >= 0; i--) { const p = cur.people[i]; if (Math.hypot(pt.x - p.x, pt.z - p.z) < 0.42) return { kind: 'person', o: p }; }
  if (Math.hypot(pt.x - cur.spawn.x, pt.z - cur.spawn.z) < 0.5) return { kind: 'spawn', o: cur.spawn };
  const L = cur.items.map((o) => ({ o, d: CAT().IB[o.t] })).filter((q) => q.d);
  L.sort((a, b) => (b.d.wall ? 1 : 0) - (a.d.wall ? 1 : 0) || a.d.w * a.d.d - b.d.w * b.d.d); // 벽 물건 · 작은 것 먼저
  for (const { o, d } of L) { const f = CM.footprint(d, o); if (Math.abs(pt.x - f.cx) <= f.hx + touch && Math.abs(pt.z - f.cz) <= f.hz + touch) return { kind: 'item', o }; }
  return null;
}
function select(h) {
  sel = h;
  R.sel.hidden = !h;
  R.side.classList.toggle('selecting', !!h); // (좁은 화면: 고르는 동안 팔레트 대신 도구 판)
  if (h) {
    if (h.kind === 'item') { const d = CAT().IB[h.o.t]; R.selName.textContent = d.name; R.selRot.disabled = !!d.wall; R.selDel.hidden = false; R.selP.hidden = true; }
    else if (h.kind === 'person') {
      const pd = CM.personDef(theme(), h.o.p) || {};
      R.selName.textContent = h.o.name || pd.label || '사람'; R.selRot.disabled = false; R.selDel.hidden = false; R.selP.hidden = false;
      for (const b of R.roles.children) b.setAttribute('aria-pressed', String(b.dataset.role === h.o.role));
      R.pName.value = h.o.name || '';
    } else { R.selName.textContent = '시작 위치'; R.selRot.disabled = false; R.selDel.hidden = true; R.selP.hidden = true; }
  }
  redraw();
}
function selInfo() { const o = sel.o; return sel.kind === 'item' ? { kind: 'item', i: cur.items.indexOf(o), t: o.t } : sel.kind === 'person' ? { kind: 'person', i: cur.people.indexOf(o), role: o.role, name: o.name } : { kind: 'spawn' }; }
function selBox() {
  if (!sel) return null;
  if (sel.kind === 'item') { const f = CM.footprint(CAT().IB[sel.o.t], sel.o); return { x0: f.cx - f.hx, x1: f.cx + f.hx, z0: f.cz - f.hz, z1: f.cz + f.hz }; }
  const o = sel.o, r = sel.kind === 'spawn' ? 0.45 : 0.35;
  return { x0: o.x - r, x1: o.x + r, z0: o.z - r, z1: o.z + r };
}
function newItem(id, pt) {
  const d = CAT().IB[id];
  if (d.wall) { const w = CM.snapWall(cur, d, pt.x, pt.z, CM.nearestWall(cur, pt.x, pt.z, CM.winSides(cur))); return { t: id, x: w.x, z: w.z, r: w.r }; }
  const r = lastR[id] || 0, odd = r % 2 === 1, hx = (odd ? d.d : d.w) / 2, hz = (odd ? d.w : d.d) / 2;
  return { t: id, x: clamp(snap(pt.x), -cur.w / 2 + hx, cur.w / 2 - hx), z: clamp(snap(pt.z), -cur.d / 2 + hz, cur.d / 2 - hz), r };
}
function place(pt) {
  if (tool.kind === 'item') {
    if (cur.items.length >= CM.LIMITS.items) { toast(`물건은 ${CM.LIMITS.items}개까지예요`); return; }
    const it = newItem(tool.id, pt);
    const why = CM.itemBlocked(cur, it) || CM.tooHeavy(cur, it);
    if (why) { toast(why, why.length > 30 ? 2600 : 1300); return; }
    push(); cur.items.push(it); changed();
  } else if (tool.kind === 'person') {
    if (cur.people.length >= CM.LIMITS.people) { toast(`사람은 ${CM.LIMITS.people}명까지예요`); return; }
    const def = theme().people[+tool.id]; if (!def) return;
    const c = CM.counts(cur);
    let role = def.role === 'boss' ? 'boss' : def.rank === 'mid' ? 'mid' : 'worker';
    if (role === 'boss' && c.boss >= CM.LIMITS.boss) { role = 'worker'; toast('보스는 한 명이라 직원으로 놓았어요', 2000); }
    if (role === 'mid' && c.mid >= CM.LIMITS.mid) { role = 'worker'; toast('중간보스는 두 명까지라 직원으로 놓았어요', 2000); }
    const p = { p: def.preset, x: snap(pt.x), z: snap(pt.z), r: 0, role, name: '' };
    const why = CM.personBlocked(cur, p);
    if (why) { toast(why, 1300); return; }
    push(); cur.people.push(p); changed();
  } else if (tool.kind === 'spawn') {
    const s = { x: snap(pt.x), z: snap(pt.z), r: cur.spawn.r };
    const why = CM.spawnBlocked(cur, s);
    if (why) { toast(why, 1300); return; }
    push(); cur.spawn = s; changed();
  }
}
function onDown(e) {
  if (e.button != null && e.button > 0) return;
  e.preventDefault();
  try { R.cv.setPointerCapture(e.pointerId); } catch (err) { /* 무시 */ }
  const pt = world(e), h = hitTest(pt);
  if (h) {
    select(h);
    drag = { id: e.pointerId, h, sx: e.clientX, sy: e.clientY, dx: h.o.x - pt.x, dz: h.o.z - pt.z, orig: { x: h.o.x, z: h.o.z, r: h.o.r }, snap: JSON.stringify(cur), moved: false, bad: false };
    return;
  }
  if (tool) { place(pt); return; }
  select(null);
}
function onMove(e) {
  if (!drag || e.pointerId !== drag.id) return;
  if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 6) return;
  drag.moved = true;
  const pt = world(e), o = drag.h.o;
  const x = pt.x + drag.dx, z = pt.z + drag.dz;
  if (drag.h.kind === 'item') {
    const d = CAT().IB[o.t];
    if (d.wall) { const w = CM.snapWall(cur, d, x, z, CM.nearestWall(cur, x, z, CM.winSides(cur))); o.x = w.x; o.z = w.z; o.r = w.r; }
    else { const odd = o.r % 2 === 1, hx = (odd ? d.d : d.w) / 2, hz = (odd ? d.w : d.d) / 2; o.x = clamp(snap(x), -cur.w / 2 + hx, cur.w / 2 - hx); o.z = clamp(snap(z), -cur.d / 2 + hz, cur.d / 2 - hz); }
    drag.bad = !!CM.itemBlocked(cur, o, o);
  } else if (drag.h.kind === 'person') { o.x = snap(x); o.z = snap(z); drag.bad = !!CM.personBlocked(cur, o, o); }
  else { o.x = snap(x); o.z = snap(z); drag.bad = !!CM.spawnBlocked(cur, o); }
  redraw();
}
function onUp(e) {
  if (!drag || e.pointerId !== drag.id) return;
  const d = drag; drag = null;
  if (!d.moved) { redraw(); return; }
  const o = d.h.o;
  const why = d.h.kind === 'item' ? CM.itemBlocked(cur, o, o) : d.h.kind === 'person' ? CM.personBlocked(cur, o, o) : CM.spawnBlocked(cur, o);
  if (why) { o.x = d.orig.x; o.z = d.orig.z; o.r = d.orig.r; toast(why + ' — 제자리로', 1400); redraw(); return; }
  if (o.x === d.orig.x && o.z === d.orig.z && o.r === d.orig.r) { redraw(); return; }
  undo.push(d.snap); if (undo.length > 60) undo.shift();
  changed();
}
function onCancel(e) {
  if (!drag || e.pointerId !== drag.id) return;
  const o = drag.h.o; o.x = drag.orig.x; o.z = drag.orig.z; o.r = drag.orig.r; drag = null; redraw();
}
function onKey(e) {
  if (!isOpen || step !== 2 || (R.modal && !R.modal.hidden)) return;
  if (e.target && e.target.closest && e.target.closest('input,textarea')) return;
  if ((e.ctrlKey || e.metaKey) && (e.key === 'z' || e.key === 'Z')) { e.preventDefault(); doUndo(); return; }
  if (!sel) { if (e.key === 'Escape' && tool) { setTool(null); e.preventDefault(); } return; }
  if (e.key === 'r' || e.key === 'R') { rotateSel(); e.preventDefault(); }
  else if (e.key === 'Delete' || e.key === 'Backspace') { deleteSel(); e.preventDefault(); }
  else if (e.key === 'Escape') { select(null); e.preventDefault(); }
}
function rotateSel() {
  if (!sel) return;
  const o = sel.o;
  if (sel.kind === 'spawn') { push(); let r = o.r - PI / 2; if (r <= -PI - 1e-6) r += 2 * PI; o.r = +r.toFixed(2); changed(); return; }
  if (sel.kind === 'person') { push(); o.r = (o.r + 1) % 4; changed(); return; }
  const d = CAT().IB[o.t]; if (d.wall) return;
  const snapS = JSON.stringify(cur), orig = { x: o.x, z: o.z, r: o.r };
  o.r = (o.r + 1) % 4;
  // 돌리면 자리가 바뀌니 벽 안으로 당겨 넣는다
  const odd = o.r % 2 === 1, hx = (odd ? d.d : d.w) / 2, hz = (odd ? d.w : d.d) / 2;
  o.x = clamp(o.x, -cur.w / 2 + hx, cur.w / 2 - hx); o.z = clamp(o.z, -cur.d / 2 + hz, cur.d / 2 - hz);
  const why = CM.itemBlocked(cur, o, o);
  if (why) { Object.assign(o, orig); toast('돌리면 ' + why, 1400); redraw(); return; }
  lastR[o.t] = o.r;
  undo.push(snapS); if (undo.length > 60) undo.shift();
  changed();
}
function deleteSel() {
  if (!sel || sel.kind === 'spawn') return;
  push();
  if (sel.kind === 'item') cur.items.splice(cur.items.indexOf(sel.o), 1);
  else cur.people.splice(cur.people.indexOf(sel.o), 1);
  select(null); changed();
}
function setRole(role) {
  if (!sel || sel.kind !== 'person' || sel.o.role === role) return;
  const c = CM.counts(cur);
  if (role === 'mid' && c.mid >= CM.LIMITS.mid) { toast('중간보스는 두 명까지예요', 1800); return; }
  push();
  if (role === 'boss') { const old = cur.people.find((p) => p.role === 'boss' && p !== sel.o); if (old) { old.role = 'worker'; toast('보스는 한 명이에요. 원래 보스는 직원이 됐어요', 2200); } }
  sel.o.role = role;
  select(sel); changed();
}
function setPName(v) {
  if (!sel || sel.kind !== 'person') return;
  const n = CM.cleanText(v, CM.LIMITS.pname);
  if (n === (sel.o.name || '')) { R.pName.value = n; return; }
  push(); sel.o.name = n; R.pName.value = n; select(sel); changed();
}

// ================================================================ 되돌리기 · 채우기 · 바뀜
function push() { undo.push(JSON.stringify(cur)); if (undo.length > 60) undo.shift(); }
function doUndo() {
  if (!undo.length) return;
  cur = JSON.parse(undo.pop());
  select(null); dirty = true;
  if (step === 1) drawStep1(); else { drawTabs(); drawPal(); syncTop(); fit(); }
  toast('되돌렸어요', 1000);
}
function changed() { dirty = true; syncTop(); redraw(); }
function doFill() {
  const n0 = cur.items.length, p0 = cur.people.length;
  if (n0 >= CM.LIMITS.items) { toast('물건이 가득 찼어요'); return; }
  push();
  CM.autoFill(cur);
  const n = cur.items.length - n0, p = cur.people.length - p0;
  if (!n && !p) { undo.pop(); toast('더 놓을 자리가 없어요'); return; }
  select(null); changed();
  toast(`물건 ${n}개${p ? ` · 사람 ${p}명` : ''}을 채웠어요`, 1800);
}

// ================================================================ 저장 · 링크 · 놀기 · 나가기
function slotDialog(map = null, then = null) {
  const m = map || CM.validate(cur);
  const S = CM.loadSlots();
  modal({ title: '어느 칸에 저장할까요?', text: `「${m.name}」 · 물건 ${m.items.length} · 사람 ${m.people.length}`, soft: true });
  S.forEach((q, i) => {
    const b = btn('ce-slot' + (q ? '' : ' empty') + (i === slot && !map ? ' cur' : ''), '', () => {
      if (!CM.saveSlot(i, m)) { toast('저장하지 못했어요 (저장 공간을 확인해 주세요)', 2400); return; }
      if (!map) { cur = CM.validate(cur); slot = i; dirty = false; }
      modal(null); toast(`칸 ${i + 1}에 저장했어요`, 1800);
      if (step === 1) drawSlots();
      if (then) then(i);
    });
    b.dataset.slot = String(i);
    b.append(el('i', 'ce-sn', String(i + 1)));
    const tx = el('span', 'ce-st');
    if (q) tx.append(el('b', '', q.name), el('small', '', `덮어쓰기 · 물건 ${q.items.length} · 사람 ${q.people.length}`));
    else tx.append(el('b', '', '빈 칸'), el('small', '', '여기에 저장'));
    b.appendChild(tx);
    R.mBody.appendChild(b);
  });
  R.mBtns.appendChild(btn('btn ghost', '취소', () => modal(null)));
}
async function doLink() {
  const m = CM.validate(cur);
  let code = '';
  try { code = await CM.encodeMap(m); } catch (e) { toast('링크를 만들지 못했어요', 2000); return; }
  const url = CM.linkFor(code);
  if (url.length > CM.LINK_MAX) { modal({ title: '너무 커서 링크로는 못 보내요', text: `링크가 ${url.length.toLocaleString('ko-KR')}자예요 (${CM.LINK_MAX.toLocaleString('ko-KR')}자까지). 물건을 조금 줄여 보세요.`, soft: true }); R.mBtns.appendChild(btn('btn primary', '알겠어요', () => modal(null))); return; }
  const ok = await copyText(url);
  modal({ title: ok ? '링크를 복사했어요' : '링크를 만들었어요', text: ok ? '친구에게 붙여 넣어 보내면 같은 맵에서 놀 수 있어요.' : '아래 주소를 길게 눌러 복사해 주세요.', soft: true });
  const inp = el('input', 'ce-linkbox'); inp.type = 'text'; inp.readOnly = true; inp.value = url;
  inp.addEventListener('focus', () => inp.select());
  R.mBody.appendChild(inp);
  R.mBtns.appendChild(btn('btn primary', '닫기', () => modal(null)));
}
async function copyText(text) {
  try { if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); return true; } } catch (e) { /* 아래 방법으로 */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
    document.body.appendChild(ta); ta.select(); const ok = document.execCommand('copy'); ta.remove(); return ok;
  } catch (e) { return false; }
}
function play(mode) {
  // (이름은 1단계에서 정한다: 2단계에서 옛 입력값을 다시 읽지 않는다)
  const m = CM.validate(cur);
  if (!m.items.length && !m.people.length) { toast('부술 것을 먼저 놓아 주세요 (자동으로 채우기도 있어요)', 2200); return; }
  cur = m;
  if (H.play) H.play(m, mode);
}
function tryExit() {
  if (step === 1) readName();
  const go = () => { close(); if (H.exit) H.exit(); };
  if (dirty && (cur.items.length || cur.people.length)) {
    modal({ title: '저장하지 않았어요', text: '나가도 이번에 켜 둔 동안은 남아 있지만, 새로 고치면 사라져요.' });
    R.mBtns.append(btn('btn', '저장하기', () => slotDialog(null, () => go())), btn('btn warn', '그냥 나가기', () => { modal(null); go(); }), btn('btn ghost', '계속 꾸미기', () => modal(null)));
    return;
  }
  go();
}
// 링크로 받은 맵: 바로 저장하지 않고 고르게
function linkDialog(m) {
  const th = CAT().TB[m.theme];
  modal({ title: '친구가 보낸 맵', text: `「${m.name}」 · ${th ? th.name : ''} · 물건 ${m.items.length} · 사람 ${m.people.length}` });
  R.mBtns.append(
    btn('btn primary ce-lk-play', '해 보기 — 자유 난동', () => { modal(null); cur = m; slot = -1; dirty = true; undo = []; if (H.play) H.play(m, 'free'); }),
    btn('btn ce-lk-edit', '꾸미기에서 보기', () => { cur = m; slot = -1; dirty = true; undo = []; showStep(2); }),
    btn('btn share ce-lk-save', '내 칸에 저장', () => slotDialog(m, (i) => { cur = CM.loadSlots()[i] || m; slot = i; dirty = false; undo = []; showStep(1); })),
    btn('btn ghost ce-lk-close', '닫기', () => { modal(null); close(); if (H.exit) H.exit(); }),
  );
}
function confirmBox(title, text, okText, fn) {
  modal({ title, text, soft: true });
  R.mBtns.append(btn('btn warn', okText, () => { modal(null); fn(); }), btn('btn ghost', '취소', () => modal(null)));
}
function modal(o) {
  if (!R.modal) return;
  if (!o) { R.modal.hidden = true; R.mBody.textContent = ''; R.mBtns.textContent = ''; return; }
  R.mTitle.textContent = o.title || ''; R.mText.textContent = o.text || '';
  R.mBody.textContent = ''; R.mBtns.textContent = '';
  if (o.soft) R.modal.dataset.soft = '1'; else delete R.modal.dataset.soft;
  R.modal.hidden = false;
}
