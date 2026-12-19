// 회사 뿌개기 — 내 맵 만들기: 배경 테마 · 놓을 수 있는 물건 목록 · 팔레트 아이콘.
// DOM · three 를 쓰지 않는 순수 데이터 (roomOpts 만 놀이 때 ctx 를 받아 재질을 만든다).
//
// THEMES[i]
//   id, name, sub        테마 이름 · 한 줄 설명
//   roomOpts(ctx)        → { floor, wall, ceiling, lights } : ctx.room({ w, d, h, elevators: false, ...이것 }) 으로 펼쳐 넘긴다
//   light, music, stepSfx  층 spec 과 같은 값 (README 의 Light · music)
//   windows              true = 창이 어울리는 테마. window: { side } = 창을 달 벽 ('north' 권장)
//   h                    (있으면) 방 높이 → spec.size.h (없으면 3)
//   people[]             { preset, label, role, look?, anim?, lines? } → ctx.npc(preset, x, z, { role, look, … })
//   items                이 테마 팔레트에 보일 물건 id 순서 (ITEMS 중 themes 가 맞는 것)
// ITEMS[i]
//   id = ctx.prop 의 type, name, cat, w · d (rotY 0 일 때 바닥 자리 m, 0.25 단위 올림 — 실제 충돌 크기 이상),
//   themes 'all' | [테마 id…], wall true = 벽면에 붙이는 것 ((x, z) = 벽 위의 점, rotY = 방 쪽),
//   opts = ctx.prop 의 o (그대로 넘긴다), col · mark = 아이콘 색 · 표시
//   max (있으면) 한 맵에 놓을 수 있는 최대 개수 — 묶어 그리기가 안 되는 무거운 것(수족관 물고기, 냉장고 병, 단계별로 부서지는 구조물)
//                → 꾸미기 화면이 이 수를 넘게 못 놓게 한다 (150개를 놓아도 그리기 호출 ≈ 450 안쪽)
//
// 만들기 규칙: 모든 물건은 ctx.prop(id, x, z, rotY, opts) 한 줄로 서고, 맞으면 부서지거나 날아가고 돈이 오른다.

export const CATS = ['가구', '전자', '장식', '구조물', '놀거리'];

// ---------------------------------------------------------------- 물건
// prettier-ignore
export const ITEMS = [
  // ---- 회사
  { id: 'desk', name: '책상', cat: '가구', w: 1.5, d: 0.75, themes: ['office', 'school'], col: '#d8b88a', mark: 'desk' },
  { id: 'deskL', name: 'ㄱ자 책상', cat: '가구', w: 1.75, d: 1.75, themes: ['office'], col: '#d8b88a', mark: 'deskL' },
  { id: 'chair', name: '사무 의자', cat: '가구', w: 0.75, d: 0.75, themes: ['office', 'school'], col: '#3a3d45', mark: 'chair' },
  { id: 'monitor', name: '모니터', cat: '전자', w: 0.75, d: 0.25, themes: ['office', 'school'], col: '#2b2d33', mark: 'screen' },
  { id: 'laptop', name: '노트북', cat: '전자', w: 0.5, d: 0.5, themes: ['office', 'school'], col: '#c3c7cc', mark: 'screen' },
  { id: 'printer', name: '복합기', cat: '전자', w: 0.75, d: 0.75, themes: ['office', 'school'], max: 2, col: '#e9e9e6', mark: 'printer' },
  { id: 'cabinet', name: '서랍장', cat: '가구', w: 0.5, d: 0.75, themes: ['office', 'school'], col: '#bfc2c6', mark: 'drawers' },
  { id: 'cabinetTall', name: '서류 캐비닛', cat: '가구', w: 1, d: 0.5, themes: ['office', 'school'], col: '#bfc2c6', mark: 'drawers' },
  { id: 'shelf', name: '서류 선반', cat: '가구', w: 1, d: 0.5, themes: ['office'], col: '#8f949b', mark: 'shelf' },
  { id: 'waterCooler', name: '정수기', cat: '전자', w: 0.5, d: 0.5, themes: 'all', col: '#7fb6e6', mark: 'water' },
  { id: 'whiteboard', name: '화이트보드', cat: '가구', w: 1.5, d: 0.5, themes: ['office', 'school', 'gym'], col: '#f3f3f1', mark: 'board' },
  { id: 'trashcan', name: '휴지통', cat: '장식', w: 0.5, d: 0.5, themes: 'all', col: '#8f949b', mark: 'circle' },
  { id: 'plant', name: '화분', cat: '장식', w: 1, d: 1, themes: 'all', col: '#4f9a4a', mark: 'leaf' },
  { id: 'plantBig', name: '큰 화분', cat: '장식', w: 1.5, d: 1.25, themes: 'all', col: '#2f7a3a', mark: 'leaf' },
  { id: 'sofa', name: '소파', cat: '가구', w: 2, d: 1, themes: ['office', 'pub'], col: '#9ba2ae', mark: 'sofa' },
  { id: 'roundTable', name: '둥근 탁자', cat: '가구', w: 1, d: 1, themes: ['office', 'pub'], col: '#d8b88a', mark: 'circle' },
  { id: 'meetingTable', name: '회의 테이블', cat: '가구', w: 2.5, d: 1.25, themes: ['office', 'school'], col: '#b88f5e', mark: 'table' },
  { id: 'partition', name: '칸막이', cat: '구조물', w: 1.5, d: 0.25, themes: ['office'], col: '#8f9bb1', mark: 'bar' },
  { id: 'vending', name: '자판기', cat: '전자', w: 1, d: 1, themes: 'all', max: 3, col: '#c8383c', mark: 'vend' },
  { id: 'tv', name: 'TV', cat: '전자', w: 1.25, d: 0.5, themes: ['office', 'pub'], col: '#1b1c20', mark: 'screen' },
  { id: 'box', name: '택배 상자', cat: '장식', w: 0.5, d: 0.5, themes: 'all', col: '#c49a63', mark: 'box' },
  { id: 'serverRack', name: '서버 랙', cat: '구조물', w: 0.75, d: 1, themes: ['office'], max: 4, col: '#2b2d33', mark: 'rack' },
  { id: 'drinkVend', name: '음료 자판기', cat: '구조물', w: 1, d: 1, themes: 'all', max: 3, col: '#2f5fa8', mark: 'vend' },
  { id: 'glassPane', name: '유리 칸막이', cat: '구조물', w: 1.5, d: 0.25, themes: ['office'], max: 8, col: '#bfe0ea', mark: 'glass' },
  { id: 'bookcase', name: '책장', cat: '가구', w: 1.75, d: 0.5, themes: ['office', 'school'], col: '#7a5236', mark: 'shelf' },
  { id: 'aquarium', name: '수족관', cat: '장식', w: 2.25, d: 0.75, themes: ['office'], max: 1, col: '#5fb4d8', mark: 'water' },
  { id: 'globe', name: '지구본', cat: '장식', w: 0.75, d: 0.75, themes: ['office', 'school'], col: '#3f8fd0', mark: 'globe' },
  { id: 'trophy', name: '트로피', cat: '놀거리', w: 0.25, d: 0.25, themes: ['office', 'school', 'gym'], col: '#e2b43c', mark: 'star' },
  { id: 'megaphone', name: '확성기', cat: '놀거리', w: 0.5, d: 0.5, themes: 'all', col: '#e8e4da', mark: 'star' },
  { id: 'extinguisher', name: '소화기', cat: '놀거리', w: 0.25, d: 0.25, themes: 'all', col: '#d23a32', mark: 'circle' },
  { id: 'cart', name: '손수레', cat: '놀거리', w: 1.25, d: 0.75, themes: 'all', col: '#3c7fd0', mark: 'cart' },
  { id: 'cone', name: '고깔', cat: '장식', w: 0.5, d: 0.5, themes: 'all', col: '#ec7b2b', mark: 'circle' },
  { id: 'hydrantBox', name: '소화전함', cat: '구조물', w: 0.75, d: 0.5, themes: 'all', wall: true, max: 2, col: '#c8383c', mark: 'box' },
  { id: 'cctv', name: 'CCTV', cat: '전자', w: 0.25, d: 0.5, themes: 'all', wall: true, col: '#e6e6e6', mark: 'circle' },
  { id: 'exitSign', name: '비상구 유도등', cat: '장식', w: 0.5, d: 0.25, themes: 'all', wall: true, opts: { y: 2.3 }, col: '#3fae5a', mark: 'bar' },
  // ---- 학교 · 체육관 (art/props4.js)
  { id: 'schoolDesk', name: '학생 책상', cat: '가구', w: 0.75, d: 0.5, themes: ['school'], col: '#e3c79b', mark: 'desk' },
  { id: 'schoolChair', name: '학생 의자', cat: '가구', w: 0.5, d: 0.5, themes: ['school'], col: '#3f6f5a', mark: 'chair' },
  { id: 'lectern', name: '교탁', cat: '가구', w: 1.25, d: 0.75, themes: ['school'], col: '#b98a58', mark: 'table' },
  { id: 'blackboard', name: '칠판', cat: '구조물', w: 2.75, d: 0.25, themes: ['school'], wall: true, opts: { y: 0.85 }, max: 2, col: '#2f5a46', mark: 'board' },
  { id: 'lockers', name: '사물함', cat: '구조물', w: 1.75, d: 0.5, themes: ['school', 'gym'], max: 3, col: '#f0a33c', mark: 'locker' },
  { id: 'noticeBoard', name: '게시판', cat: '장식', w: 1.5, d: 0.25, themes: ['school', 'gym'], wall: true, opts: { y: 1.1 }, col: '#c99a62', mark: 'board' },
  { id: 'paSpeaker', name: '방송 스피커', cat: '전자', w: 0.5, d: 0.25, themes: ['school', 'gym'], wall: true, opts: { y: 2.2 }, col: '#f1ede4', mark: 'speaker' },
  { id: 'mopBucket', name: '대걸레 양동이', cat: '장식', w: 0.5, d: 0.5, themes: ['school', 'gym'], col: '#f2c230', mark: 'circle' },
  { id: 'labBench', name: '실험대', cat: '구조물', w: 1.75, d: 0.75, themes: ['school'], max: 2, col: '#24262b', mark: 'lab' },
  { id: 'servingCounter', name: '급식 배식대', cat: '구조물', w: 2, d: 0.75, themes: ['school'], max: 2, col: '#c9ced4', mark: 'serve' },
  { id: 'trayStack', name: '식판 더미', cat: '놀거리', w: 0.5, d: 0.25, themes: ['school'], col: '#c9ced4', mark: 'box' },
  { id: 'shoeRack', name: '신발장', cat: '가구', w: 1.25, d: 0.5, themes: ['school', 'gym'], col: '#d2b285', mark: 'shelf' },
  { id: 'basketHoop', name: '농구 골대', cat: '구조물', w: 1.25, d: 1.5, themes: ['gym'], max: 2, col: '#2f5fa8', mark: 'hoop' },
  { id: 'ballCart', name: '공 바구니', cat: '놀거리', w: 1, d: 0.75, themes: ['gym'], col: '#e8622a', mark: 'balls' },
  { id: 'vaultBox', name: '뜀틀', cat: '놀거리', w: 0.75, d: 1.25, themes: ['gym'], col: '#d8b88a', mark: 'vault' },
  { id: 'gymMat', name: '체육 매트', cat: '가구', w: 1.75, d: 1, themes: ['gym'], col: '#2f6fd6', mark: 'mat' },
  // ---- 회식집 (pub 층)
  { id: 'grilltable', name: '고기 불판 식탁', cat: '가구', w: 1.25, d: 1.25, themes: ['pub'], col: '#6b4a34', mark: 'grill' },
  { id: 'stool', name: '둥근 의자', cat: '가구', w: 0.5, d: 0.5, themes: ['pub', 'school', 'gym'], col: '#c8383c', mark: 'circle' },
  { id: 'sojuFridge', name: '술 냉장고', cat: '전자', w: 1.25, d: 0.75, themes: ['pub'], max: 2, col: '#3fae5a', mark: 'vend' },
  { id: 'karaoke', name: '노래방 기계', cat: '전자', w: 1, d: 0.75, themes: ['pub'], max: 2, col: '#6a3fb0', mark: 'screen' },
  { id: 'beerMug', name: '맥주잔', cat: '놀거리', w: 0.25, d: 0.25, themes: ['pub'], col: '#f0c040', mark: 'circle' },
  { id: 'bottle', name: '병', cat: '놀거리', w: 0.25, d: 0.25, themes: ['pub'], col: '#3fae5a', mark: 'circle' },
  { id: 'tambourine', name: '탬버린', cat: '놀거리', w: 0.5, d: 0.5, themes: ['pub'], col: '#e2b43c', mark: 'circle' },
  { id: 'speaker', name: '스피커', cat: '전자', w: 1, d: 0.75, themes: ['pub', 'gym'], col: '#2b2d33', mark: 'speaker' },
  { id: 'neonSign', name: '네온사인', cat: '장식', w: 1.25, d: 0.25, themes: ['pub'], wall: true, opts: { y: 1.9 }, max: 3, col: '#ff4fa0', mark: 'bar' },
  { id: 'drum', name: '드럼통', cat: '구조물', w: 0.75, d: 0.75, themes: ['pub'], col: '#3c6fb0', mark: 'circle' },
];

export const ITEM_BY_ID = Object.fromEntries(ITEMS.map((it) => [it.id, it]));

// ---------------------------------------------------------------- 사람 (look = ctx.npc 의 색 바꾸기)
const OFFICE_PEOPLE = [
  { preset: 'workerM1', label: '직원', role: 'worker' },
  { preset: 'workerF1', label: '직원', role: 'worker' },
  { preset: 'workerM2', label: '대리', role: 'worker' },
  { preset: 'workerF2', label: '과장', role: 'worker' },
  { preset: 'glasses', label: '팀장', role: 'worker', rank: 'mid' },
  { preset: 'chubby', label: '차장', role: 'worker' },
  { preset: 'boss', label: '부장님', role: 'boss' },
];
// 학교 · 체육관: 전부 어른 (선생님 · 교직원). 학생 캐릭터는 없다.
const SCHOOL_PEOPLE = [
  { preset: 'workerF1', label: '국어 선생님', role: 'worker', look: { shirt: '#f3e6d0', skirt: '#7a5a8a', pants: '#4a3a52' }, lines: ['수행평가 채점이 산더미예요…', '교무 회의가 또 있대요'] },
  { preset: 'workerM2', label: '수학 선생님', role: 'worker', look: { shirt: '#dfe9d6', tie: null, pants: '#55524a' }, lines: ['공문 마감이 오늘까지래요', '분필 어디 갔지?'] },
  { preset: 'workerM1', label: '체육 선생님', role: 'worker', look: { shirt: '#2f6fd6', pants: '#23356a', tie: null, glasses: false, lanyard: false }, lines: ['호루라기 못 봤어요?', '체육관 대걸레질 누가 해요'] },
  { preset: 'workerF2', label: '행정실 주무관', role: 'worker', look: { shirt: '#f1d3d8' }, lines: ['결재 올려 주세요~', '예산 정산이 안 맞아요'] },
  { preset: 'barista', label: '영양사 선생님', role: 'worker', look: { apron: '#f3f3f1', shirt: '#ffffff', pants: '#e6e6e2' }, lines: ['오늘 메뉴는 카레예요', '배식 시간 5분 전!'] },
  { preset: 'glasses', label: '학년 부장 선생님', role: 'worker', rank: 'mid', look: { suit: '#7a6a55', tie: '#8a3a2a' }, lines: ['보고서 오늘까지예요', '연수 신청 하셨어요?'] },
  { preset: 'boss', label: '교감 선생님', role: 'boss', look: { vest: '#5a4a3a', tie: '#2f4e8e' }, lines: ['선생님, 잠깐 교무실로…', '공문 처리는 다 됐나요?'] },
];
const PUB_PEOPLE = OFFICE_PEOPLE.concat([{ preset: 'barista', label: '식당 이모님', role: 'worker', look: { apron: '#c8383c', shirt: '#f3efe6' }, lines: ['고기 더 드려요?', '불판 갈아 드릴게요~'] }]);

// ---------------------------------------------------------------- 테마
export const THEMES = [
  {
    id: 'office', name: '회사', sub: '책상 · 복합기 · 서버 랙 — 늘 다니던 사무실',
    roomOpts(ctx) { return { floor: ctx.M.carpet(), wall: ctx.M.wall(), ceiling: ctx.M.ceilOffice() }; },
    light: 'indoor', music: 'office', stepSfx: 'stepCarpet', windows: true, window: { side: 'north' },
    people: OFFICE_PEOPLE,
  },
  {
    id: 'school', name: '학교', sub: '교실 · 교무실 · 급식실 — 선생님들의 하루',
    roomOpts(ctx) { const { w, d } = ctx.size; return { floor: ctx.M.tex('cu:classFloor', ctx.tex4.classFloor(), w / 2, d / 2), wall: ctx.M.tex('cu:schoolWall', ctx.tex4.schoolWall(), 3, 1, { roughness: 0.9 }), ceiling: ctx.M.ceilOffice() }; },
    light: 'indoor', music: 'office', stepSfx: 'step', windows: true, window: { side: 'north' },
    people: SCHOOL_PEOPLE,
  },
  {
    id: 'gym', name: '체육관', sub: '농구 골대 · 뜀틀 · 매트 — 체육 대회 준비 중',
    roomOpts(ctx) { return { floor: ctx.M.tex('cu:gymFloor', ctx.tex4.gymFloor(), 1, 1, { roughness: 0.5 }), wall: ctx.M.tex('cu:gymWall', ctx.tex4.gymWall(), 4, 1, { roughness: 0.85 }), ceiling: ctx.M.std('cu:gymCeil', { color: '#d9dbe0', roughness: 0.9 }), lights: 3 }; },
    h: 3.6, // 천장이 높다 (농구 골대 2.75 m) — spec.size.h 로 쓴다
    light: { preset: 'indoor', hemiI: 1.25 }, music: 'tense', stepSfx: 'step', windows: true, window: { side: 'north' },
    people: SCHOOL_PEOPLE,
  },
  {
    id: 'pub', name: '회식집', sub: '불판 · 술 냉장고 · 노래방 기계 — 2차 가기 전',
    roomOpts(ctx) { return { floor: ctx.M.std('cu:pubFloor', { color: '#8a6a4e', roughness: 0.8 }), wall: ctx.M.cafeWall(), ceiling: ctx.M.std('cu:pubCeil', { color: '#3a2e28', roughness: 0.9 }) }; },
    light: 'indoor', music: 'lobby', stepSfx: 'step', windows: false,
    people: PUB_PEOPLE,
  },
];
for (const th of THEMES) th.items = ITEMS.filter((it) => it.themes === 'all' || it.themes.includes(th.id)).map((it) => it.id);
export const THEME_BY_ID = Object.fromEntries(THEMES.map((t) => [t.id, t]));

// ---------------------------------------------------------------- 아이콘 (위에서 본 그림)
const rr = (c, x, y, w, h, r) => { r = Math.min(r, w / 2, h / 2); c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); };
function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const f = (v) => Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k)));
  return '#' + ((1 << 24) | (f(r) << 16) | (f(g) << 8) | f(b)).toString(16).slice(1);
}
// c2d 의 (0,0)~(size,size) 에 그린다 (호출하는 쪽이 translate 해 둔다). 자리 비율은 지키고, 작은 물건도 보이게 최소 크기를 준다.
export function drawIcon(c2d, id, size) {
  const it = ITEM_BY_ID[id]; if (!it) return;
  const c = c2d, S = size;
  const m = Math.max(it.w, it.d), sc = (S * 0.84) / m;
  let w = Math.max(it.w * sc, S * 0.3), h = Math.max(it.d * sc, S * (it.wall ? 0.22 : 0.3));
  const x = (S - w) / 2, y = (S - h) / 2;
  const col = it.col || '#aaa', dk = shade(col, -0.35), lt = shade(col, 0.45);
  c.save();
  c.lineJoin = 'round'; c.lineCap = 'round';
  const body = (rad = 0.18) => { rr(c, x, y, w, h, Math.min(w, h) * rad); c.fillStyle = col; c.fill(); c.lineWidth = Math.max(1, S * 0.04); c.strokeStyle = dk; c.stroke(); };
  const circle = (cx, cy, r, f, s) => { c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); if (f) { c.fillStyle = f; c.fill(); } if (s) { c.strokeStyle = s; c.lineWidth = Math.max(1, S * 0.04); c.stroke(); } };
  const cx = S / 2, cy = S / 2, lw = Math.max(1, S * 0.05);
  switch (it.mark) {
    case 'circle': case 'globe': case 'leaf': case 'speaker': {
      const r = Math.min(w, h) / 2;
      circle(cx, cy, r, col, dk);
      if (it.mark === 'globe') { c.strokeStyle = lt; c.lineWidth = lw; c.beginPath(); c.ellipse(cx, cy, r * 0.45, r * 0.95, 0, 0, Math.PI * 2); c.stroke(); c.beginPath(); c.moveTo(cx - r, cy); c.lineTo(cx + r, cy); c.stroke(); }
      if (it.mark === 'leaf') for (let i = 0; i < 5; i++) { const a = i * 1.257; circle(cx + Math.cos(a) * r * 0.45, cy + Math.sin(a) * r * 0.45, r * 0.35, lt); }
      if (it.mark === 'speaker') { circle(cx, cy, r * 0.6, dk); circle(cx, cy, r * 0.25, lt); }
      break;
    }
    case 'chair': body(0.35); rr(c, x, y, w, h * 0.25, h * 0.1); c.fillStyle = dk; c.fill(); break;
    case 'deskL': {
      c.fillStyle = col; c.strokeStyle = dk; c.lineWidth = Math.max(1, S * 0.04);
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + w, y); c.lineTo(x + w, y + h * 0.45); c.lineTo(x + w * 0.4, y + h * 0.45); c.lineTo(x + w * 0.4, y + h); c.lineTo(x, y + h); c.closePath(); c.fill(); c.stroke();
      break;
    }
    case 'screen': body(0.12); rr(c, x + w * 0.1, y + h * 0.15, w * 0.8, h * 0.45, 2); c.fillStyle = '#7fb6e6'; c.fill(); break;
    case 'board': body(0.08); c.fillStyle = it.id === 'blackboard' ? '#2f5a44' : '#ffffff'; c.fillRect(x + w * 0.06, y + h * 0.2, w * 0.88, h * 0.6); break;
    case 'drawers': body(0.1); c.strokeStyle = dk; c.lineWidth = lw * 0.7; for (let i = 1; i < 3; i++) { c.beginPath(); c.moveTo(x + w * i / 3, y + h * 0.15); c.lineTo(x + w * i / 3, y + h * 0.85); c.stroke(); } break;
    case 'shelf': case 'rack': body(0.06); c.strokeStyle = it.mark === 'rack' ? '#5fd18a' : lt; c.lineWidth = lw * 0.7; for (let i = 1; i < 5; i++) { c.beginPath(); c.moveTo(x + w * i / 5, y + h * 0.2); c.lineTo(x + w * i / 5, y + h * 0.8); c.stroke(); } break;
    case 'vend': body(0.1); c.fillStyle = lt; c.fillRect(x + w * 0.12, y + h * 0.18, w * 0.5, h * 0.64); circle(x + w * 0.8, cy, Math.min(w, h) * 0.08, '#fff'); break;
    case 'water': body(0.25); circle(cx, cy, Math.min(w, h) * 0.3, lt); break;
    case 'table': case 'desk': case 'grill': body(0.12); if (it.mark === 'grill') { circle(cx, cy, Math.min(w, h) * 0.3, '#2b2d33'); circle(cx, cy, Math.min(w, h) * 0.18, '#e8603a'); } else { c.fillStyle = lt; c.fillRect(x + w * 0.08, y + h * 0.12, w * 0.84, h * 0.18); } break;
    case 'sofa': body(0.3); rr(c, x, y, w, h * 0.32, h * 0.12); c.fillStyle = dk; c.fill(); break;
    case 'printer': body(0.12); c.fillStyle = '#5b5f68'; c.fillRect(x + w * 0.15, y + h * 0.2, w * 0.7, h * 0.35); break;
    case 'bar': case 'glass': body(0.4); break;
    case 'box': body(0.08); c.strokeStyle = dk; c.lineWidth = lw * 0.8; c.beginPath(); c.moveTo(cx, y); c.lineTo(cx, y + h); c.stroke(); break;
    case 'cart': body(0.15); circle(x + w * 0.2, y + h, Math.min(w, h) * 0.14, '#2b2d33'); circle(x + w * 0.8, y + h, Math.min(w, h) * 0.14, '#2b2d33'); break;
    case 'star': {
      c.fillStyle = col; c.strokeStyle = dk; c.lineWidth = Math.max(1, S * 0.04); c.beginPath();
      const R = S * 0.32, r2 = R * 0.45;
      for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rad = i % 2 ? r2 : R; c.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad); }
      c.closePath(); c.fill(); c.stroke(); break;
    }
    case 'locker': body(0.06); for (let i = 0; i < 5; i++) { c.fillStyle = ['#f0a33c', '#5ab0d8', '#7cc56a', '#ef7f7f', '#b48ee0'][i]; c.fillRect(x + w * (0.04 + i * 0.19), y + h * 0.55, w * 0.17, h * 0.35); } break;
    case 'lab': body(0.08); rr(c, x + w * 0.62, y + h * 0.2, w * 0.25, h * 0.55, 3); c.fillStyle = '#7c838b'; c.fill(); circle(x + w * 0.2, cy, Math.min(w, h) * 0.12, '#8fd6ff'); circle(x + w * 0.38, cy, Math.min(w, h) * 0.12, '#ef6fa8'); break;
    case 'serve': body(0.08); for (let i = 0; i < 4; i++) { rr(c, x + w * (0.06 + i * 0.235), y + h * 0.3, w * 0.2, h * 0.5, 3); c.fillStyle = ['#f4f1e6', '#e07a3a', '#8bbf5a', '#c9452f'][i]; c.fill(); } break;
    case 'hoop': {
      rr(c, x + w * 0.1, y, w * 0.8, h * 0.62, 4); c.fillStyle = col; c.fill(); c.strokeStyle = dk; c.lineWidth = Math.max(1, S * 0.04); c.stroke();
      c.fillStyle = '#f3f3f1'; c.fillRect(x, y + h * 0.66, w, h * 0.06);
      circle(cx, y + h * 0.84, Math.min(w, h) * 0.14, null, '#e8622a'); break;
    }
    case 'balls': body(0.12); for (let i = 0; i < 6; i++) circle(x + w * (0.2 + (i % 3) * 0.3), y + h * (0.3 + Math.floor(i / 3) * 0.4), Math.min(w, h) * 0.16, '#e8622a', '#9a3e16'); break;
    case 'vault': body(0.2); c.fillStyle = '#f3f0e6'; rr(c, x + w * 0.12, y + h * 0.06, w * 0.76, h * 0.88, w * 0.2); c.fill(); c.fillStyle = '#d23a32'; c.fillRect(x + w * 0.12, y + h * 0.86, w * 0.76, h * 0.08); break;
    case 'mat': body(0.15); c.strokeStyle = dk; c.lineWidth = lw * 0.7; for (const k of [0.33, 0.66]) { c.beginPath(); c.moveTo(x + w * k, y + 2); c.lineTo(x + w * k, y + h - 2); c.stroke(); } break;
    default: body(0.15);
  }
  if (it.wall) { c.fillStyle = '#5b5f68'; c.fillRect(S * 0.08, y - S * 0.06, S * 0.84, S * 0.05); } // 벽 표시 (그림 위쪽 = 벽)
  c.restore();
}
