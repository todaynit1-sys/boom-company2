// 회사 뿌개기 — 내 맵 만들기: 맵 자료(검사 · 저장 · 링크) → 층 spec.
// DOM 은 만지지 않는다 (편집 화면은 editor.js, 놀이는 main.js 가 registerFloor(toSpec(map)) 로 탄다).
//
// 맵 자료 (v1)
//   { v:1, name:'우리 반', theme:'school', w:16, d:12,
//     items:[{ t:'desk', x:1.5, z:-2, r:0 }],                              t = catalog ITEMS id, r = 90° 단위 (0~3)
//     people:[{ p:'workerM1', x:0, z:3, r:0, role:'worker'|'mid'|'boss', name:'' }],
//     spawn:{ x:0, z:5, r:3.14 } }                                          spawn.r = 라디안 (주인공이 보는 쪽)
// 좌표: 방 한가운데가 (0, 0), x 동쪽, z 남쪽(평면도 아래), 0.25 m 격자. 바닥 물건 (x, z) = 자리 한가운데,
// 벽 물건 (wall:true) (x, z) = 벽면 위의 점 (ctx.prop 의 벽 규칙 그대로), r = 방 쪽을 보는 방향.
//
// 링크로 받은 맵은 믿을 수 없는 자료: 언제나 validate() 를 거친다. 이름은 화면에 textContent 로만 쓴다.

const PI = Math.PI;
export const LIMITS = { wMin: 10, wMax: 24, dMin: 8, dMax: 18, items: 150, people: 12, boss: 1, mid: 2, name: 12, pname: 8 };
export const SIZES = [
  { id: 's', name: '작게', w: 12, d: 9 },
  { id: 'm', name: '보통', w: 16, d: 12 },
  { id: 'l', name: '크게', w: 22, d: 16 },
];
export const ROLES = [
  { id: 'worker', name: '직원' },
  { id: 'mid', name: '중간보스' },
  { id: 'boss', name: '보스' },
];
const GRID = 0.25;
const SPAWN_R = 1.0;   // 시작 위치 둘레는 비워 둔다
const LOOSE = 0.12;    // 겹침 여유 (자리 가장자리끼리 이만큼은 겹쳐도 된다)
const P_R = 0.3;       // 사람 하나가 차지하는 반지름
const STORE = 'ppg.maps';
export const SLOTS = 3;
export const LINK_MAX = 6000;

// ---------------------------------------------------------------- 물건 목록 (B 의 catalog.js, 없으면 임시 목록)
const FALLBACK = (() => {
  const P = [
    { preset: 'workerM1', label: '직원', role: 'worker' }, { preset: 'workerF1', label: '직원', role: 'worker' },
    { preset: 'glasses', label: '팀장', role: 'worker' }, { preset: 'boss', label: '부장님', role: 'boss' },
  ];
  const ITEMS = [
    { id: 'desk', name: '책상', cat: '가구', w: 1.75, d: 0.75, themes: 'all', col: '#d8b88a' },
    { id: 'chair', name: '의자', cat: '가구', w: 0.75, d: 0.75, themes: 'all', col: '#3a3d45' },
    { id: 'monitor', name: '모니터', cat: '전자', w: 0.75, d: 0.25, themes: 'all', col: '#2b2d33' },
    { id: 'printer', name: '복합기', cat: '전자', w: 0.75, d: 0.75, themes: 'all', col: '#e9e9e6' },
    { id: 'cabinet', name: '서랍장', cat: '가구', w: 0.5, d: 0.75, themes: 'all', col: '#bfc2c6' },
    { id: 'plant', name: '화분', cat: '장식', w: 0.75, d: 0.75, themes: 'all', col: '#4f9a4a' },
    { id: 'trashcan', name: '휴지통', cat: '장식', w: 0.5, d: 0.5, themes: 'all', col: '#8f949b' },
    { id: 'box', name: '상자', cat: '장식', w: 0.5, d: 0.5, themes: 'all', col: '#c49a63' },
    { id: 'vending', name: '자판기', cat: '전자', w: 1, d: 0.75, themes: 'all', col: '#c8383c' },
  ];
  const THEMES = [{ id: 'office', name: '회사', sub: '늘 다니던 사무실', light: 'indoor', music: 'office', stepSfx: 'stepCarpet', windows: false, people: P }];
  THEMES[0].items = ITEMS.map((i) => i.id);
  function drawIcon(c, id, S) {
    const it = ITEMS.find((i) => i.id === id); if (!it) return;
    const m = Math.max(it.w, it.d), sc = (S * 0.84) / m, w = Math.max(it.w * sc, S * 0.3), h = Math.max(it.d * sc, S * 0.3);
    c.fillStyle = it.col; c.fillRect((S - w) / 2, (S - h) / 2, w, h);
  }
  return { THEMES, ITEMS, CATS: ['가구', '전자', '장식', '구조물', '놀거리'], drawIcon };
})();

let CAT = null;
// 물건 목록을 한 번 읽는다 (동적 import: catalog.js 가 깨져 있어도 게임은 뜬다)
export async function loadCatalog() {
  if (CAT) return CAT;
  let m = null;
  try { m = await import('./catalog.js'); } catch (e) { console.warn('[custom] catalog.js 를 못 읽어 임시 목록을 씁니다', e); }
  const ok = m && Array.isArray(m.THEMES) && m.THEMES.length && Array.isArray(m.ITEMS) && m.ITEMS.length;
  const src = ok ? m : FALLBACK;
  const ITEMS = src.ITEMS.filter((it) => it && typeof it.id === 'string' && it.w > 0 && it.d > 0);
  const THEMES = src.THEMES.filter((t) => t && typeof t.id === 'string');
  const IB = Object.fromEntries(ITEMS.map((it) => [it.id, it]));
  for (const t of THEMES) {
    if (!Array.isArray(t.items)) t.items = ITEMS.filter((it) => it.themes === 'all' || (Array.isArray(it.themes) && it.themes.includes(t.id))).map((it) => it.id);
    t.items = t.items.filter((id) => IB[id]);
    if (!Array.isArray(t.people) || !t.people.length) t.people = FALLBACK.THEMES[0].people;
  }
  CAT = {
    THEMES, ITEMS, IB, TB: Object.fromEntries(THEMES.map((t) => [t.id, t])),
    CATS: Array.isArray(src.CATS) ? src.CATS : FALLBACK.CATS,
    drawIcon: typeof src.drawIcon === 'function' ? src.drawIcon : FALLBACK.drawIcon,
    fallback: !ok,
  };
  return CAT;
}
export const catalog = () => CAT;
// 테마의 사람 목록에서 preset 이 같은 첫 사람 (look · label 을 가져온다)
export function personDef(theme, preset) { return (theme && theme.people || []).find((q) => q.preset === preset) || null; }
const PRESET_OK = new Set(['boss', 'barista', 'workerM1', 'workerM2', 'workerF1', 'workerF2', 'chubby', 'glasses']);

// ---------------------------------------------------------------- 이름 (ui.js cleanName 과 같은 규칙: 보이지 않는 글자 · 꺾쇠 빼고, 공백 하나로)
const BAD_CP = (c) => c < 32 || (c >= 0x7f && c <= 0x9f) || (c >= 0x200b && c <= 0x200f) || (c >= 0x2028 && c <= 0x202e) || (c >= 0x2066 && c <= 0x2069) || c === 0xfeff || c === 60 || c === 62;
export function cleanText(s, max) {
  const t = Array.from(String(s == null ? '' : s).slice(0, 400)).filter((ch) => !BAD_CP(ch.codePointAt(0))).join('').replace(/\s+/g, ' ').trim();
  return Array.from(t).slice(0, max).join('').trim();
}

// ---------------------------------------------------------------- 자리 (평면도와 3D 가 같은 계산을 쓴다)
const num = (v, def = 0) => { const n = Number(v); return Number.isFinite(n) ? n : def; };
const snap = (v, g = GRID) => Math.round(v / g) * g;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const rot4 = (r) => (((Math.round(num(r)) % 4) + 4) % 4);
// 벽 물건: 붙은 벽 → 방 쪽을 보는 r (north = z −, r 0 은 +z 를 본다)
const WALL_R = { north: 0, west: 1, south: 2, east: 3 };
const R_WALL = ['north', 'west', 'south', 'east'];
// 어느 벽에 붙일지: 가장 가까운 벽 (창이 있는 벽은 뺀다 — noWall = 벽 이름 하나 또는 목록)
export function nearestWall(map, x, z, noWall = null) {
  const hw = map.w / 2, hd = map.d / 2;
  const no = Array.isArray(noWall) ? noWall : noWall ? [noWall] : [];
  let c = [['north', z + hd], ['south', hd - z], ['west', x + hw], ['east', hw - x]].filter(([s]) => !no.includes(s));
  if (!c.length) c = [['north', z + hd], ['south', hd - z], ['west', x + hw], ['east', hw - x]];
  c.sort((a, b) => a[1] - b[1]);
  return c[0][0];
}
// 벽 물건을 벽 위의 점으로 (along 은 벽을 따라가는 좌표, 물건 폭만큼 안쪽으로)
export function snapWall(map, it, x, z, side) {
  const hw = map.w / 2, hd = map.d / 2, half = it.w / 2;
  if (side === 'north' || side === 'south') return { x: clamp(snap(x), -hw + half, hw - half), z: side === 'north' ? -hd : hd, r: WALL_R[side] };
  return { x: side === 'west' ? -hw : hw, z: clamp(snap(z), -hd + half, hd - half), r: WALL_R[side] };
}
// 바닥 자리 사각형 (가운데 cx, cz · 반폭 hx, hz) — 벽 물건은 벽에서 방 쪽으로 d/2 들어온 곳
export function footprint(def, o) {
  const r = rot4(o.r), odd = r % 2 === 1;
  const hx = (odd ? def.d : def.w) / 2, hz = (odd ? def.w : def.d) / 2;
  if (!def.wall) return { cx: o.x, cz: o.z, hx, hz };
  const n = [[0, 1], [1, 0], [0, -1], [-1, 0]][r]; // 방 쪽 (r 0: +z)
  return { cx: o.x + n[0] * def.d / 2, cz: o.z + n[1] * def.d / 2, hx, hz };
}
const overlap = (a, b, pad = LOOSE) => Math.abs(a.cx - b.cx) < a.hx + b.hx - pad && Math.abs(a.cz - b.cz) < a.hz + b.hz - pad;
const rectCircle = (a, x, z, r) => { const dx = Math.max(Math.abs(x - a.cx) - a.hx, 0), dz = Math.max(Math.abs(z - a.cz) - a.hz, 0); return dx * dx + dz * dz < r * r; };
export function inRoom(map, f, pad = 0.01) { return Math.abs(f.cx) + f.hx <= map.w / 2 + pad && Math.abs(f.cz) + f.hz <= map.d / 2 + pad; }

// ---------------------------------------------------------------- 무게 (그리기 호출 예산)
// 150개를 놓아도 개수만으로는 안 된다: 묶어 그리지 못하는 물건(수족관 물고기 · 복합기 부품…)과 물건 종류 수가
// 그리기 호출을 늘린다. B 측정(150개 놓음): 학교 ≈487, 회사 ≈773 · 복합기 ≈25, 수족관 ≈85, 서버 랙 ≈7 (한 대당).
// 무게 = 방 바탕 + 종류마다 TYPE_W + 물건마다 W[t] (없으면 W_DEF). 어림값이다 — 놀이 화면의 실제 호출과 대략 맞춘다.
export const WEIGHT = {
  ROOM: 40, TYPE: 4, DEF: 2.5, // (맞춤 시험: 물건 55개 방 → 어림 ≈ 실제 210 안팎)
  AD: 8, // 자동 광고판 하나 (판 · 틀 · 불빛 · 브래킷 · 그림자): adCount(map) 개 — 방 바탕에 더한다
  W: { aquarium: 85, printer: 25, serverRack: 7, vending: 6, drinkVend: 6, glassPane: 4, tv: 4, karaoke: 6,
    blackboard: 3, lockers: 3, labBench: 3, servingCounter: 3, basketHoop: 3, bleachers: 4, payCounter: 4 },
};
export const BUDGET = { pc: 560, phone: 420 }; // (어림 무게 기준: 실제 호출로는 PC ≈450 · 휴대폰 ≈300 안팎)
let budgetNow = BUDGET.pc;
export function setBudget(n) { budgetNow = n > 0 ? n : BUDGET.pc; }
export function budget() { return budgetNow; }
export function weight(map, extra = null) {
  const its = extra ? map.items.concat([extra]) : map.items;
  const types = new Set();
  let w = WEIGHT.ROOM + adCount(map) * WEIGHT.AD;
  for (const q of its) { types.add(q.t); w += WEIGHT.W[q.t] != null ? WEIGHT.W[q.t] : WEIGHT.DEF; }
  return Math.round(w + types.size * WEIGHT.TYPE);
}
// 새 물건 o 를 더하면 예산을 넘나? (끌어 옮기기에는 쓰지 않는다: 무게가 그대로다)
export function tooHeavy(map, o) { return weight(map, o) > budgetNow ? '너무 무거워요 — 더 놓으면 화면이 버벅여요 (무거운 것을 조금 빼 보세요)' : ''; }

// 물건 o 를 놓을 수 있나? (skip = 자기 자신). 막히면 이유 문자열, 되면 ''
export function itemBlocked(map, o, skip = null) {
  const def = CAT && CAT.IB[o.t]; if (!def) return '모르는 물건';
  const f = footprint(def, o);
  if (!inRoom(map, f)) return '방 밖이에요';
  if (def.wall && winSides(map).includes(R_WALL[rot4(o.r)])) return '창이 있는 벽이에요';
  if (!def.wall && rectCircle(f, map.spawn.x, map.spawn.z, SPAWN_R)) return '시작 위치 둘레는 비워 둬요';
  // 무거운 물건은 한 맵에 def.max 개까지 (catalog.js: 묶어 그리기가 안 되는 것)
  if (def.max > 0 && map.items.filter((q) => q.t === o.t && q !== o && q !== skip).length >= def.max) return `${def.name}은(는) ${def.max}개까지예요`;
  for (const q of map.items) {
    if (q === skip || q === o) continue;
    const qd = CAT.IB[q.t]; if (!qd) continue;
    if (!!qd.wall !== !!def.wall) continue; // 벽 물건은 벽 물건끼리만
    if (overlap(f, footprint(qd, q))) return '다른 물건과 겹쳐요';
  }
  if (!def.wall) for (const p of map.people) if (p !== skip && rectCircle(f, p.x, p.z, P_R)) return '사람과 겹쳐요';
  return '';
}
export function personBlocked(map, p, skip = null) {
  const m = P_R + 0.05;
  if (Math.abs(p.x) > map.w / 2 - m || Math.abs(p.z) > map.d / 2 - m) return '방 밖이에요';
  if (Math.hypot(p.x - map.spawn.x, p.z - map.spawn.z) < SPAWN_R) return '시작 위치 둘레는 비워 둬요';
  for (const q of map.items) { const d = CAT.IB[q.t]; if (d && !d.wall && rectCircle(footprint(d, q), p.x, p.z, P_R)) return '물건과 겹쳐요'; }
  for (const q of map.people) if (q !== p && q !== skip && Math.hypot(q.x - p.x, q.z - p.z) < P_R * 2) return '다른 사람과 겹쳐요';
  return '';
}
export function spawnBlocked(map, s) {
  const m = 0.5;
  if (Math.abs(s.x) > map.w / 2 - m || Math.abs(s.z) > map.d / 2 - m) return '방 밖이에요';
  for (const q of map.items) { const d = CAT.IB[q.t]; if (d && !d.wall && rectCircle(footprint(d, q), s.x, s.z, SPAWN_R)) return '물건이 가까워요'; }
  for (const p of map.people) if (Math.hypot(p.x - s.x, p.z - s.z) < SPAWN_R) return '사람이 가까워요';
  return '';
}
// 창 (테마가 창을 원하면 그 벽: 기본 north). 방이 보통 크기 이상이고 테마가 window.more 를 주면 그 옆 벽도 창.
// 창 벽에는 벽 물건을 못 붙이고, 자동 채우기 · 광고판도 피한다.
const SIDES4 = ['north', 'south', 'west', 'east'];
const OPP = { north: 'south', south: 'north', west: 'east', east: 'west' };
export const MID_AREA = 150; // (보통 16×12 = 192 · 작게 12×9 = 108)
export const BIG_AREA = 300; // (크게 22×16 = 352)
export function winSides(map) {
  const th = CAT && CAT.TB[map.theme];
  if (!th || !th.windows) return [];
  const o = th.window || {};
  const s0 = SIDES4.includes(o.side) ? o.side : 'north';
  const out = [s0];
  if (SIDES4.includes(o.more) && o.more !== s0 && o.more !== OPP[s0] && map.w * map.d >= MID_AREA) out.push(o.more);
  return out;
}
// (예전 이름: 첫 창 벽 하나)
export function winSide(map) { return winSides(map)[0] || null; }

// ---------------------------------------------------------------- 광고판 (맵에 저장하지 않는다: 놀 때 · 꾸밀 때 맵에서 같은 자리를 계산)
// 협찬 ailab 판 1개는 언제나, 보통 크기 이상이면 지어낸 광고 1개 더(다른 벽), 큰 방이면 세워 둔 광고판 1개.
// 자리: 창 벽 · 벽 물건(높이까지 보고) · 벽에 붙은 키 큰 바닥 물건을 피한 빈 벽 구간. 시작 위치가 보는 벽부터.
// 벽에 자리가 없으면 세워 둔 광고판으로 빈 바닥(시작 위치 · 사람과 떨어진 곳)에.
// FAKE_ADS = js/art/ads.js 의 ADS 중 지어낸 광고 (협찬 빼고 · 실제 상표 없음). 이 파일은 three 를 안 쓰므로 이름만 적어 둔다.
export const FAKE_ADS = ['ask', 'kaltoe', 'cafe', 'approval', 'ramen'];
export const SPONSOR_AD = 'ailab';
const AD_ASPECT = { ailab: 1672 / 941 }; // (지어낸 광고 3 : 2)
export const AD_Y = 1.05;                 // 벽걸이 판 아랫단 높이
const AD_FR = 0.045 * 2 + 0.02;           // 판 틀 + 아래 띄움 (art/props2.js adBoard)
const TALL_H = 1.15;                      // 이보다 높은 바닥 물건이 벽 앞에 있으면 판을 가린다
const NEAR_WALL = 0.7;                    // 벽에서 이만큼 안에 있는 바닥 물건만 본다
const CORNER = 0.35;                      // 모서리에서 띄울 거리
function adSize(ad, w) { const h = w / (AD_ASPECT[ad] || 1.5); return { fw: w + 0.09, top: AD_Y + h + AD_FR }; }
export function adCount(map) { const a = map.w * map.d; return 1 + (a >= MID_AREA ? 1 : 0) + (a >= BIG_AREA ? 1 : 0); }
// 맵마다 정해진 수 (이름 · 테마 · 크기 — 물건을 놓아도 광고가 바뀌지 않게)
function mapSeed(map) {
  const s = `${map.name}|${map.theme}|${map.w}x${map.d}`;
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
// 벽 위치 · 방 쪽 방향 · 벽을 따라가는 좌표 (north/south = x, west/east = z)
function wallGeo(map, s) {
  const hw = map.w / 2, hd = map.d / 2;
  const ns = s === 'north' || s === 'south';
  return { ns, L: ns ? map.w : map.d, at: s === 'north' ? -hd : s === 'south' ? hd : s === 'west' ? -hw : hw, r: WALL_R[s], n: [[0, 1], [1, 0], [0, -1], [-1, 0]][WALL_R[s]] };
}
// 그 벽에서 판을 가리는 구간 [a0, a1] (band = 판 높이 [y0, y1])
function wallBlocks(map, s, band) {
  const g = wallGeo(map, s), out = [];
  for (const q of map.items) { const iv = blockOn(map, g, s, band, q); if (iv) out.push(iv); }
  return out;
}
// 물건 q 가 벽 s 의 판 높이 band 를 가리면 그 벽을 따라가는 구간, 아니면 null
function blockOn(map, g, s, band, q) {
  const d = CAT.IB[q.t]; if (!d) return null;
  const f = footprint(d, q);
  if (d.wall) {
    if (R_WALL[rot4(q.r)] !== s) return null;
    const y = d.opts && d.opts.y != null ? d.opts.y : d.y != null ? d.y : 1.4, h = d.h || 0.8;
    if (y > band[1] + 0.03 || y + h < band[0] - 0.03) return null; // (높이가 안 겹침: 위의 유도등 · 점수판)
  } else {
    if ((d.h || 1) <= TALL_H) return null;
    const gap = g.ns ? Math.abs(g.at - f.cz) - f.hz : Math.abs(g.at - f.cx) - f.hx; // 벽에서 떨어진 거리
    if (gap > NEAR_WALL) return null;
  }
  const c = g.ns ? f.cx : f.cz, h2 = g.ns ? f.hx : f.hz;
  return [c - h2, c + h2];
}
// 자동 채우기가 비워 둘 광고판 자리: 지금 맵으로 자리를 정해 두고, 그 자리를 가리는 물건은 놓지 않는다
function adZones(map) {
  return adSlots(map).map((a) => {
    if (a.stand) return { foot: a.foot };
    const top = adSize(a.ad, a.w).top;
    return { side: a.side, g: wallGeo(map, a.side), band: [AD_Y, top], a0: a.a - a.half, a1: a.a + a.half };
  });
}
function zoneHit(map, zones, q) {
  const d = CAT.IB[q.t]; if (!d) return false;
  for (const z of zones) {
    if (z.foot) { if (!d.wall && overlap(footprint(d, q), z.foot, -0.1)) return true; continue; }
    const iv = blockOn(map, z.g, z.side, z.band, q);
    if (iv && iv[1] > z.a0 && iv[0] < z.a1) return true;
  }
  return false;
}
// 구간 목록을 피해 half 폭이 들어가는 a 중 pref 에 가장 가까운 것 (없으면 null)
function freeAlong(L, half, blocks, pref = 0) {
  const lo = -L / 2 + CORNER + half, hi = L / 2 - CORNER - half;
  if (hi < lo) return null;
  let best = null;
  for (let a = snap(lo, 0.05); a <= hi + 1e-6; a += 0.05) {
    if (a < lo - 1e-6) continue;
    if (blocks.some(([b0, b1]) => a + half > b0 + 0.02 && a - half < b1 - 0.02)) continue;
    if (best == null || Math.abs(a - pref) < Math.abs(best - pref)) best = a;
  }
  return best == null ? null : +best.toFixed(3);
}
// 세워 둔 판의 바닥 자리 (받침 · 판 · 사선 받침이 차지하는 곳)
function standFoot(x, z, r, w) { const odd = r % 2 === 1, hx = (w + 0.09) / 2 + 0.06, hz = 0.32; return { cx: x, cz: z, hx: odd ? hz : hx, hz: odd ? hx : hz }; }
function standOk(map, f, taken) {
  if (!inRoom(map, f, -0.02)) return false;
  if (rectCircle(f, map.spawn.x, map.spawn.z, 2.4)) return false;
  for (const p of map.people) if (rectCircle(f, p.x, p.z, P_R + 0.6)) return false;
  for (const q of map.items) { const d = CAT.IB[q.t]; if (d && !d.wall && overlap(f, footprint(d, q), -0.1)) return false; }
  for (const t of taken) if (t.foot && overlap(f, t.foot, -0.3)) return false;
  return true;
}
// 시작 위치가 보는 쪽부터 (앞 → 옆 → 뒤)
function wallOrder(map, sides) {
  const fx = Math.sin(map.spawn.r), fz = Math.cos(map.spawn.r);
  return sides.map((s) => {
    const g = wallGeo(map, s), cx = g.ns ? 0 : g.at, cz = g.ns ? g.at : 0;
    const dx = cx - map.spawn.x, dz = cz - map.spawn.z, L = Math.hypot(dx, dz) || 1;
    return { s, k: (dx * fx + dz * fz) / L };
  }).sort((a, b) => b.k - a.k).map((o) => o.s);
}
// 광고판 자리 목록: [{ ad, stand, w, x, z, rotY, side?, a?, half? , foot? }] — 벽걸이 (x, z) = 벽면 위의 점, 세운 판 (x, z) = 받침 한가운데
export function adSlots(map) {
  if (!CAT || !map) return [];
  const n = adCount(map), seed = mapSeed(map);
  const N = FAKE_ADS.length, i1 = seed % N, i2 = (i1 + 1 + ((seed >>> 8) % (N - 1))) % N; // (둘은 언제나 다른 광고)
  const want = [{ ad: SPONSOR_AD, w: 1.6 }];
  if (n >= 2) want.push({ ad: FAKE_ADS[i1], w: 1.5 });
  if (n >= 3) want.push({ ad: FAKE_ADS[i2], w: 1.7, stand: true });
  const wins = winSides(map), open = wallOrder(map, SIDES4.filter((s) => !wins.includes(s)));
  const out = [], used = {};
  const side3 = open.slice(1, -1).concat(open.slice(0, 1), open.length > 1 ? open.slice(-1) : []);
  const putStand = (o) => {
    // 벽에 등 대고 (빈 벽 구간 · 창 벽 빼고: 옆 벽 → 앞 벽 → 뒤 벽), 그다음 아무 빈 바닥 (시작 위치 쪽을 보게)
    for (const s of side3) {
      const g = wallGeo(map, s), half = (o.w + 0.09) / 2 + 0.06;
      const blocks = wallBlocks(map, s, [0, 2.3]).concat(used[s] || []);
      const lo = -g.L / 2 + CORNER + half, hi = g.L / 2 - CORNER - half;
      const cand = [];
      for (let a = snap(lo, 0.25); a <= hi + 1e-6; a += 0.25) if (a >= lo - 1e-6 && !blocks.some(([b0, b1]) => a + half > b0 && a - half < b1)) cand.push(a);
      cand.sort((p, q) => Math.abs(p) - Math.abs(q));
      for (const a of cand) {
        const off = 0.34, x = g.ns ? a : g.at + g.n[0] * off, z = g.ns ? g.at + g.n[1] * off : a;
        const foot = standFoot(x, z, g.r, o.w);
        if (!standOk(map, foot, out)) continue;
        (used[s] || (used[s] = [])).push([a - half, a + half]);
        out.push(Object.assign({}, o, { stand: true, x: +x.toFixed(3), z: +z.toFixed(3), rotY: g.r * PI / 2, side: s, a, half, foot }));
        return true;
      }
    }
    const hw = map.w / 2, hd = map.d / 2;
    for (let k = 0; k < 400; k++) {
      const x = snap(((k * 0.618034) % 1 * 2 - 1) * (hw - 1.2), 0.25), z = snap((((k * 0.381966 + 0.5) % 1) * 2 - 1) * (hd - 1.2), 0.25);
      const ang = Math.atan2(map.spawn.x - x, map.spawn.z - z), r = rot4(ang / (PI / 2));
      const foot = standFoot(x, z, r, o.w);
      if (!standOk(map, foot, out)) continue;
      out.push(Object.assign({}, o, { stand: true, x, z, rotY: r * PI / 2, foot }));
      return true;
    }
    return false;
  };
  for (const o of want) {
    if (o.stand) { putStand(o); continue; }
    const { fw, top } = adSize(o.ad, o.w), half = fw / 2 + 0.1;
    // 앞 벽부터, 이미 판이 걸린 벽은 뒤로 (판끼리 다른 벽에)
    const order = open.filter((s) => !used[s]).concat(open.filter((s) => used[s]));
    let done = false;
    for (const s of order) {
      const g = wallGeo(map, s);
      const a = freeAlong(g.L, half, wallBlocks(map, s, [AD_Y, top]).concat(used[s] || []), 0);
      if (a == null) continue;
      (used[s] || (used[s] = [])).push([a - half - 0.3, a + half + 0.3]);
      const x = g.ns ? a : g.at, z = g.ns ? g.at : a;
      out.push(Object.assign({}, o, { stand: false, x, z, rotY: g.r * PI / 2, side: s, a, half }));
      done = true; break;
    }
    if (!done) putStand(Object.assign({}, o, { w: o.ad === SPONSOR_AD ? 1.6 : 1.7 }));
  }
  return out;
}

// ---------------------------------------------------------------- 검사: 무엇을 받아도 안전한 맵을 돌려준다
export function blankMap(themeId, sizeId = 'm', name = '') {
  const th = (CAT && (CAT.TB[themeId] || CAT.THEMES[0])) || { id: 'office' };
  const sz = SIZES.find((s) => s.id === sizeId) || SIZES[1];
  return { v: 1, name: cleanText(name, LIMITS.name) || '내 맵', theme: th.id, w: sz.w, d: sz.d, items: [], people: [], spawn: { x: 0, z: sz.d / 2 - 1.5, r: PI } };
}
export function validate(raw) {
  if (!CAT) throw new Error('loadCatalog() 먼저');
  const o = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const th = CAT.TB[typeof o.theme === 'string' ? o.theme : ''] || CAT.THEMES[0];
  const half = (v, a, b, def) => clamp(Math.round(num(v, def) * 2) / 2, a, b);
  const map = {
    v: 1, name: cleanText(o.name, LIMITS.name) || '내 맵', theme: th.id,
    w: half(o.w, LIMITS.wMin, LIMITS.wMax, 16), d: half(o.d, LIMITS.dMin, LIMITS.dMax, 12),
    items: [], people: [], spawn: null,
  };
  // 시작 위치 (먼저: 물건이 그 둘레를 비운다)
  const s = o.spawn && typeof o.spawn === 'object' ? o.spawn : {};
  let sr = num(s.r, PI); sr = Math.round((((sr % (2 * PI)) + 2 * PI) % (2 * PI)) / (PI / 2)) * (PI / 2); if (sr > PI + 1e-6) sr -= 2 * PI;
  map.spawn = { x: clamp(snap(num(s.x, 0)), -map.w / 2 + 0.5, map.w / 2 - 0.5), z: clamp(snap(num(s.z, map.d / 2 - 1.5)), -map.d / 2 + 0.5, map.d / 2 - 0.5), r: +sr.toFixed(2) };
  // 물건: 모르는 type · 숫자가 아닌 좌표 · 방 밖 · 겹침 · 150개 넘침은 버린다
  const src = Array.isArray(o.items) ? o.items.slice(0, 2000) : [];
  for (const q of src) {
    if (map.items.length >= LIMITS.items) break;
    if (!q || typeof q !== 'object') continue;
    const def = typeof q.t === 'string' ? CAT.IB[q.t] : null; if (!def) continue;
    const x = Number(q.x), z = Number(q.z);
    if (!Number.isFinite(x) || !Number.isFinite(z) || Math.abs(x) > map.w / 2 + 0.01 || Math.abs(z) > map.d / 2 + 0.01) continue;
    let it = { t: def.id, x: snap(x), z: snap(z), r: rot4(q.r) };
    if (def.wall) { const w = snapWall(map, def, x, z, nearestWall(map, x, z, winSides(map))); it = { t: def.id, x: w.x, z: w.z, r: w.r }; }
    if (itemBlocked(map, it)) continue;
    map.items.push(it);
  }
  // 사람: 아는 얼굴만, 12명까지, 보스 1 · 중간보스 2 넘치면 직원으로
  const ps = Array.isArray(o.people) ? o.people.slice(0, 200) : [];
  let nb = 0, nm = 0;
  for (const q of ps) {
    if (map.people.length >= LIMITS.people) break;
    if (!q || typeof q !== 'object') continue;
    const p = typeof q.p === 'string' && (personDef(th, q.p) || PRESET_OK.has(q.p)) ? q.p : null; if (!p) continue;
    const x = Number(q.x), z = Number(q.z);
    if (!Number.isFinite(x) || !Number.isFinite(z)) continue;
    let role = q.role === 'boss' || q.role === 'mid' ? q.role : 'worker';
    if (role === 'boss' && nb >= LIMITS.boss) role = 'worker';
    if (role === 'mid' && nm >= LIMITS.mid) role = 'worker';
    const it = { p, x: snap(x), z: snap(z), r: rot4(q.r), role, name: cleanText(q.name, LIMITS.pname) };
    if (personBlocked(map, it)) continue;
    if (role === 'boss') nb++; if (role === 'mid') nm++;
    map.people.push(it);
  }
  return map;
}
export const counts = (map) => ({ items: map.items.length, people: map.people.length, boss: map.people.filter((p) => p.role === 'boss').length, mid: map.people.filter((p) => p.role === 'mid').length });

// ---------------------------------------------------------------- 저장 (칸 3개)
export function loadSlots() {
  const out = new Array(SLOTS).fill(null);
  try {
    const a = JSON.parse(localStorage.getItem(STORE) || 'null');
    if (Array.isArray(a)) for (let i = 0; i < SLOTS; i++) if (a[i] && typeof a[i] === 'object') { try { out[i] = validate(a[i]); } catch (e) { out[i] = null; } }
  } catch (e) { /* 저장소를 못 쓰면 빈 칸 */ }
  return out;
}
export function saveSlot(i, map) {
  if (!(i >= 0 && i < SLOTS)) return false;
  const a = loadSlots(); a[i] = validate(map);
  try { localStorage.setItem(STORE, JSON.stringify(a)); return true; } catch (e) { return false; }
}
export function clearSlot(i) {
  const a = loadSlots(); a[i] = null;
  try { localStorage.setItem(STORE, JSON.stringify(a)); return true; } catch (e) { return false; }
}

// ---------------------------------------------------------------- 링크: 짧은 배열 → deflate-raw → base64url (#m=…)
// 압축을 못 하는 브라우저면 'j' + 그냥 base64url, 압축한 것은 'z' + …
function pack(map) {
  const q = (v) => Math.round(v / GRID);
  return [1, map.name, map.theme, map.w * 2, map.d * 2,
    map.items.map((it) => [it.t, q(it.x), q(it.z), it.r]),
    map.people.map((p) => { const a = [p.p, q(p.x), q(p.z), p.r, p.role === 'boss' ? 2 : p.role === 'mid' ? 1 : 0]; if (p.name) a.push(p.name); return a; }),
    [q(map.spawn.x), q(map.spawn.z), Math.round(map.spawn.r / (PI / 2))]];
}
function unpack(a) {
  if (!Array.isArray(a) || a[0] !== 1) return null;
  const g = (v) => num(v, NaN) * GRID;
  const sp = Array.isArray(a[7]) ? a[7] : [];
  return {
    v: 1, name: a[1], theme: a[2], w: num(a[3]) / 2, d: num(a[4]) / 2,
    items: (Array.isArray(a[5]) ? a[5] : []).slice(0, 2000).map((it) => (Array.isArray(it) ? { t: it[0], x: g(it[1]), z: g(it[2]), r: it[3] } : null)),
    people: (Array.isArray(a[6]) ? a[6] : []).slice(0, 200).map((p) => (Array.isArray(p) ? { p: p[0], x: g(p[1]), z: g(p[2]), r: p[3], role: p[4] === 2 ? 'boss' : p[4] === 1 ? 'mid' : 'worker', name: p[5] } : null)),
    spawn: { x: g(sp[0]), z: g(sp[1]), r: num(sp[2], 2) * (PI / 2) },
  };
}
const b64u = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64u = (s) => { const b = atob(s.replace(/-/g, '+').replace(/_/g, '/')); const u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
async function pipe(bytes, stream, cap = 1 << 20) {
  const rd = new Blob([bytes]).stream().pipeThrough(stream).getReader();
  const parts = []; let n = 0;
  for (;;) {
    const { done, value } = await rd.read();
    if (done) break;
    n += value.length; if (n > cap) { try { rd.cancel(); } catch (e) { /* 무시 */ } throw new Error('too big'); }
    parts.push(value);
  }
  const out = new Uint8Array(n); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
export async function encodeMap(map) {
  const bytes = new TextEncoder().encode(JSON.stringify(pack(map)));
  if (typeof CompressionStream === 'function') {
    try { return 'z' + b64u(await pipe(bytes, new CompressionStream('deflate-raw'))); } catch (e) { /* 아래로 */ }
  }
  return 'j' + b64u(bytes);
}
// 망가진 문자열이면 null (예외를 던지지 않는다)
export async function decodeMap(code) {
  try {
    const s = String(code || '').trim();
    if (s.length < 2 || s.length > 40000 || !/^[zj][A-Za-z0-9_-]+$/.test(s)) return null;
    let bytes = unb64u(s.slice(1));
    if (s[0] === 'z') { if (typeof DecompressionStream !== 'function') return null; bytes = await pipe(bytes, new DecompressionStream('deflate-raw'), 400000); }
    const a = JSON.parse(new TextDecoder().decode(bytes));
    const raw = unpack(a);
    return raw ? validate(raw) : null;
  } catch (e) { return null; }
}
export function linkFor(code) { return location.origin + location.pathname.replace(/tools\/[^/]*$/, '') + '#m=' + code; }
// 주소의 #m=… (debug 같은 다른 조각과 & 로 함께 올 수 있다)
export function codeFromHash(h = location.hash) {
  for (const part of String(h || '').replace(/^#/, '').split('&')) if (part.startsWith('m=')) return part.slice(2);
  return null;
}
export function dropHashCode() {
  const rest = String(location.hash || '').replace(/^#/, '').split('&').filter((p) => p && !p.startsWith('m='));
  try { history.replaceState(null, '', location.pathname + location.search + (rest.length ? '#' + rest.join('&') : '')); } catch (e) { /* 무시 */ }
}

// ---------------------------------------------------------------- 자동으로 채우기 (테마마다 그 장소답게)
// 회사: 가운데 책상 줄 + 벽 가구 + 흩뿌리기. 학교: 교실 · 급식실 · 과학실 중 하나. 체육관: 가운데 코트를 비우고 골대 · 관람석 · 기구 구석.
// 회식집: 불판 식탁 묶음 · 좌식 상 · 술 냉장고 · 노래방 구석 · 계산대. 여러 번 불러도 된다 (놓인 자리는 겹침 검사로 건너뛰고 빈 곳만 채움).
const TABLES = ['desk', 'grilltable', 'meetingTable', 'deskL', 'roundTable'];
const SEATS = { desk: 'chair', grilltable: 'stool', meetingTable: 'chair', roundTable: 'cafeChair' };
export const SCHOOL_KINDS = ['class', 'lunch', 'lab'];
// opt.kind: 학교 방 종류 ('class' | 'lunch' | 'lab') — 없으면 이미 놓인 물건으로 알아보고, 빈 방이면 무작위
export function autoFill(map, rnd = Math.random, opt = {}) {
  const th = CAT.TB[map.theme] || CAT.THEMES[0];
  const F = filler(map, th, rnd);
  const lay = LAYOUT[th.id] || fillOffice;
  lay(F, opt || {});
  fillPeople(F);
  return map;
}
function filler(map, th, rnd) {
  const ids = th.items.filter((id) => CAT.IB[id]);
  const hw = map.w / 2, hd = map.d / 2, wins = winSides(map), side = wins[0] || null;
  const SIDES = ['north', 'south', 'west', 'east'];
  const F = {
    map, th, rnd, ids, hw, hd, side, wins, spots: [],
    isWin: (s) => wins.includes(s),
    has: (id) => ids.includes(id),
    pick: (a) => a[(rnd() * a.length) | 0],
    n: (t) => map.items.filter((q) => q.t === t).length,
    full: () => map.items.length >= LIMITS.items,
    push(it) { if (itemBlocked(map, it) || tooHeavy(map, it) || (F.zones.length && zoneHit(map, F.zones, it))) return false; map.items.push(it); return true; },
    // 광고판 자리 맡아 두기 (이 뒤로 놓는 것은 그 자리를 가리지 않는다) — 테마 배치의 큰 틀을 놓은 다음에 부른다
    zones: [],
    reserveAds() { F.zones = []; F.zones = adZones(map); F.reserved = true; },
    // 바닥 물건 (x, z) = 자리 한가운데 · 벽 물건이면 가장 가까운 벽
    put(t, x, z, r = 0) {
      if (!F.has(t) || F.full()) return false;
      const def = CAT.IB[t];
      let it = { t, x: snap(x), z: snap(z), r: rot4(r) };
      if (def.wall) { const w = snapWall(map, def, x, z, nearestWall(map, x, z, wins)); it = { t, x: w.x, z: w.z, r: w.r }; }
      return F.push(it);
    },
    // 벽 물건을 정한 벽에 (a = 벽을 따라가는 좌표)
    wall(t, s, a) {
      if (!F.has(t) || wins.includes(s) || F.full() || !CAT.IB[t].wall) return false;
      const ns = s === 'north' || s === 'south';
      const w = snapWall(map, CAT.IB[t], ns ? a : (s === 'west' ? -hw : hw), ns ? (s === 'north' ? -hd : hd) : a, s);
      return F.push({ t, x: w.x, z: w.z, r: w.r });
    },
    // 바닥 물건을 벽에 등 대고 방 쪽을 보게 (off = 벽에서 띄울 거리)
    back(t, s, a, off = 0) {
      const def = CAT.IB[t]; if (!def || def.wall) return false;
      const r = WALL_R[s], odd = r % 2 === 1, hx = (odd ? def.d : def.w) / 2, hz = (odd ? def.w : def.d) / 2;
      // (격자에 맞출 때 벽 밖으로 나가지 않게 방 안쪽으로 올림)
      const up = (v) => Math.ceil(v / GRID - 1e-6) * GRID, dn = (v) => Math.floor(v / GRID + 1e-6) * GRID;
      if (s === 'north') return F.put(t, a, up(-hd + hz + off), r);
      if (s === 'south') return F.put(t, a, dn(hd - hz - off), r);
      if (s === 'west') return F.put(t, up(-hw + hx + off), a, r);
      return F.put(t, dn(hw - hx - off), a, r);
    },
    // 벽 쪽에 목록에서 골라 want 개 (창 벽은 뺀다)
    edge(list, want, sides = SIDES) {
      list = list.filter(F.has); sides = sides.filter((s) => !wins.includes(s));
      let n = 0;
      for (let k = 0; k < want * 6 && n < want && list.length && sides.length && !F.full(); k++) {
        const s = F.pick(sides), L = s === 'north' || s === 'south' ? hw : hd;
        if (F.back(F.pick(list), s, (rnd() * 2 - 1) * (L - 0.9))) n++;
      }
      return n;
    },
    walls(list, want, sides = SIDES) {
      if (!F.reserved) F.reserveAds(); // (나머지 채우기 전에 광고판 자리부터)
      list = list.filter((t) => F.has(t) && CAT.IB[t].wall); sides = sides.filter((s) => !wins.includes(s));
      want -= map.items.filter((q) => list.includes(q.t)).length; // (여러 번 불러도 늘어나지 않게)
      let n = 0;
      for (let k = 0; k < want * 6 && n < want && list.length && sides.length && !F.full(); k++) {
        const s = F.pick(sides), L = s === 'north' || s === 'south' ? hw : hd;
        if (F.wall(F.pick(list), s, (rnd() * 2 - 1) * (L - 0.8))) n++;
      }
      return n;
    },
    // 작은 것 흩뿌리기 (box = [x0, x1, z0, z1] 안에서)
    scatter(list, want, box = null) {
      if (!F.reserved) F.reserveAds();
      list = list.filter((t) => F.has(t) && !CAT.IB[t].wall);
      const b = box || [-hw + 0.5, hw - 0.5, -hd + 0.5, hd - 0.5];
      want -= map.items.filter((q) => list.includes(q.t) && Math.abs(q.x - (b[0] + b[1]) / 2) <= (b[1] - b[0]) / 2 + 0.5 && Math.abs(q.z - (b[2] + b[3]) / 2) <= (b[3] - b[2]) / 2 + 0.5).length;
      let n = 0;
      for (let k = 0; k < want * 8 && n < want && list.length && !F.full(); k++) if (F.put(F.pick(list), b[0] + rnd() * (b[1] - b[0]), b[2] + rnd() * (b[3] - b[2]), (rnd() * 4) | 0)) n++;
      return n;
    },
    // 사람이 서면 좋은 자리 (match(def) → 어울리는 사람)
    spot(x, z, r, match = null) { F.spots.push({ x, z, r, match }); },
  };
  return F;
}
// 일정 간격 줄 (a0 ~ a1 안에 step 마다, 가운데 맞춤)
function rowsOf(a0, a1, step, size) {
  const n = Math.max(0, Math.floor((a1 - a0 - size) / step) + 1);
  const span = (n - 1) * step, s0 = (a0 + a1) / 2 - span / 2;
  return Array.from({ length: n }, (_, i) => s0 + i * step);
}

// ---- 회사 (예전 그대로)
function fillOffice(F) {
  const { map, rnd, ids, has, pick, hw, hd } = F;
  const tryItem = (t, x, z, r) => F.put(t, x, z, r);
  const table = TABLES.find((t) => has(t));
  if (table) {
    const def = CAT.IB[table], seat = SEATS[table] && has(SEATS[table]) ? SEATS[table] : has('chair') ? 'chair' : has('stool') ? 'stool' : null;
    const sw = def.w + 0.75, sd = def.d + (seat ? 1.6 : 0.9);
    const nx = Math.max(1, Math.floor((map.w - 4) / sw)), nz = Math.max(1, Math.floor((map.d - 4.5) / sd));
    const x0 = -((nx - 1) * sw) / 2, z0 = -hd + 2.2 + def.d / 2;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      if (rnd() < 0.12) continue;
      const x = x0 + i * sw, z = z0 + j * sd;
      if (!tryItem(table, x, z, 0)) continue;
      if (seat) tryItem(seat, x + (rnd() - 0.5) * 0.4, z + def.d / 2 + 0.55, 2);
    }
  }
  F.reserveAds(); // (책상 줄 다음, 벽 가구 전에: 광고판 벽 자리를 비워 둔다)
  const tall = ids.filter((id) => { const d = CAT.IB[id]; return !d.wall && !TABLES.includes(id) && (d.cat === '구조물' || d.cat === '전자' || (d.cat === '가구' && Math.max(d.w, d.d) >= 1)) && Math.max(d.w, d.d) >= 0.75; });
  const sides = ['north', 'south', 'west', 'east'].filter((s) => !F.isWin(s));
  const nWall = Math.round((map.w + map.d) / 3);
  for (let k = 0; k < nWall * 3 && tall.length; k++) {
    const t = pick(tall), def = CAT.IB[t], side = pick(sides);
    const r = WALL_R[side], odd = r % 2 === 1, hz = (odd ? def.w : def.d) / 2, hx = (odd ? def.d : def.w) / 2;
    let x, z;
    if (side === 'north' || side === 'south') { x = (rnd() * 2 - 1) * (hw - hx - 0.2); z = side === 'north' ? -hd + hz : hd - hz; }
    else { z = (rnd() * 2 - 1) * (hd - hz - 0.2); x = side === 'west' ? -hw + hx : hw - hx; }
    tryItem(t, x, z, r);
    if (map.items.filter((q) => tall.includes(q.t)).length >= nWall) break;
  }
  const wall = ids.filter((id) => CAT.IB[id].wall);
  for (let k = 0; k < 4 && wall.length; k++) tryItem(pick(wall), (rnd() * 2 - 1) * hw, (rnd() * 2 - 1) * hd, 0);
  const small = ids.filter((id) => { const d = CAT.IB[id]; return !d.wall && !TABLES.includes(id) && Math.max(d.w, d.d) <= 1; });
  const want = Math.round(map.w * map.d / 9);
  for (let k = 0; k < want * 4 && small.length; k++) {
    if (map.items.length >= LIMITS.items) break;
    tryItem(pick(small), (rnd() * 2 - 1) * (hw - 0.5), (rnd() * 2 - 1) * (hd - 0.5), (rnd() * 4) | 0);
    if (k > want * 1.5 && map.items.length > want * 2) break;
  }
}

const notBoss = (d) => d.role !== 'boss';
const LAYOUT = {
  office: fillOffice,
  // ---- 학교 (창 = 서쪽, 앞 = 북쪽 칠판, 시작 위치 = 남쪽 뒤)
  school(F, opt) {
    const { hw, hd, rnd } = F;
    let kind = opt.kind;
    if (!SCHOOL_KINDS.includes(kind)) kind = F.n('servingCounter') || F.n('cafeteriaTable') ? 'lunch' : F.n('labBench') ? 'lab' : F.n('schoolDesk') || F.n('lectern') ? 'class' : F.pick(SCHOOL_KINDS);
    if (kind === 'class' || kind === 'lab') {
      F.wall('blackboard', 'north', 0);
      F.wall('wallClock', 'north', Math.min(hw - 0.6, 2.1));
      F.wall('classTV', 'north', -Math.min(hw - 1, 2.7));
      F.wall('paSpeaker', 'north', hw - 0.6);
    }
    if (kind === 'class') {
      F.put('lectern', 0, -hd + 1.15, 0); F.spot(0, -hd + 0.45, 0, notBoss);
      F.put('desk', hw - 1.3, -hd + 1.05, 2); F.put('chair', hw - 1.3, -hd + 0.4, 0); F.put('globe', hw - 0.5, -hd + 1.9, 0);
      F.back('organ', 'north', -hw + 1.0, 0.0);
      for (const a of [-1.9, 1.9, -3.8, 3.8]) F.back('lockers', 'south', a);
      F.back('cleaningLocker', 'south', hw - 0.6); F.put('mopBucket', hw - 1.4, hd - 0.4, 0);
      F.put('trashcan', -hw + 1.4, hd - 0.4, 0); F.put('plant', -hw + 0.6, -hd + 0.6, 0);
      F.wall('noticeBoard', 'east', -1.2); F.wall('noticeBoard', 'east', 1.2);
      F.wall('exitSign', 'south', hw - 1.6); F.wall('hydrantBox', 'east', hd - 1.0);
      // 학생 책걸상: 둘씩 짝 (짝 사이 통로)
      const pairs = (() => { const P = rowsOf(-hw + 1.3, hw - 0.9, 2.15, 1.5); const k = Math.max(0, (P.length - 4) >> 1); return P.slice(k, k + 4); })(), rows = [];
      for (let z = -hd + 2.75; z + 0.25 + 0.75 <= hd - 1.9 && rows.length < 5; z += 1.3) rows.push(z);
      for (const z of rows) for (const px of pairs) for (const dx of [-0.375, 0.375]) {
        if (rnd() < 0.06) continue;
        if (F.put('schoolDesk', px + dx, z, 0)) F.put('schoolChair', px + dx, z + 0.5, 2);
      }
      F.scatter(['box', 'trashcan', 'megaphone', 'trophy', 'extinguisher'], 3, [-hw + 0.6, hw - 0.6, hd - 1.6, hd - 0.4]);
    } else if (kind === 'lunch') {
      const zc = -hd + 1.0 + 0.375;
      F.put('servingCounter', -1.1, zc, 0); F.put('servingCounter', 1.1, zc, 0);
      F.spot(-1.1, -hd + 0.45, 0, (d) => /영양사/.test(d.label)); F.spot(1.1, -hd + 0.45, 0, notBoss);
      for (const x of [-2.6, 2.6, -3.1, 3.1]) F.put('trayStack', x, zc + 0.2, 0);
      const cols = rowsOf(-hw + 1.4, hw - 1.1, 2.9, 2), rows = [];
      for (let z = -hd + 3.4; z + 0.75 <= hd - 1.9; z += 2.35) rows.push(z);
      for (const z of rows) for (const x of cols) if (rnd() > 0.05) F.put('cafeteriaTable', x, z, 0);
      for (const a of [-1.6, -0.9]) F.back('waterCooler', 'east', a);
      for (const a of [0.6, 1.2]) F.back('trashcan', 'east', a);
      F.back('cart', 'east', -hd + 1.0); F.back('vending', 'south', -hw + 2.0); F.back('drinkVend', 'south', -hw + 3.1);
      F.wall('noticeBoard', 'east', hd - 1.6); F.wall('classTV', 'north', hw - 1.3); F.wall('wallClock', 'south', 1.6);
      F.wall('paSpeaker', 'north', -hw + 0.6); F.wall('exitSign', 'south', hw - 1.6);
      F.scatter(['cone', 'mopBucket', 'box', 'trayStack'], 3, [-hw + 0.6, hw - 0.6, hd - 1.6, hd - 0.4]);
    } else {
      F.put('labBench', 0, -hd + 1.25, 0); F.spot(0, -hd + 0.45, 0, notBoss);
      F.put('anatomyModel', hw - 0.6, -hd + 0.6, 0); F.put('globe', -hw + 0.7, -hd + 0.8, 0);
      const cols = rowsOf(-hw + 1.4, hw - 1.4, 3.4, 1.75), rows = []; cols.splice(0, Math.max(0, (cols.length - 3) >> 1)); cols.length = Math.min(cols.length, 3); // (실험대는 한 맵에 6개까지: 앞 1 + 학생 5)
      for (let z = -hd + 3.5; z + 1.2 <= hd - 1.8 && rows.length < 2; z += 2.9) rows.push(z);
      for (const z of rows) for (const x of cols) {
        if (!F.put('labBench', x, z, 0)) continue;
        for (const dx of [-0.45, 0.45]) { F.put('stool', x + dx, z + 0.75, 0); F.put('stool', x + dx, z - 0.75, 0); }
      }
      F.back('bookcase', 'east', -1.4); F.back('bookcase', 'east', 0.6);
      F.back('cleaningLocker', 'south', hw - 0.6); F.back('lockers', 'south', -2.2);
      F.put('extinguisher', -hw + 1.4, -hd + 0.4, 0); F.put('extinguisher', hw - 1.6, -hd + 1.7, 0); // (안전: 앞쪽 구석)
      F.wall('noticeBoard', 'east', hd - 1.6); F.wall('hydrantBox', 'south', 2.2); F.wall('exitSign', 'south', hw - 1.6);
      F.scatter(['box', 'trashcan', 'mopBucket'], 3, [-hw + 0.6, hw - 0.6, hd - 1.6, hd - 0.4]);
    }
    F.walls(['paSpeaker', 'wallClock', 'noticeBoard'], 1);
  },
  // ---- 체육관 (창 = 남쪽, 북쪽 = 관람석 · 점수판, 가운데 코트는 비움)
  gym(F) {
    const { hw, hd } = F;
    F.put('basketHoop', -hw + 0.8, 0, 1); F.put('basketHoop', hw - 0.8, 0, 3);
    F.wall('scoreboard', 'north', 0);
    F.back('bleachers', 'north', -3.2); F.back('bleachers', 'north', 3.2);
    F.back('volleyNet', 'north', hw - 1.9); F.back('volleyNet', 'north', -hw + 1.9);
    // 남서쪽: 매트 · 뜀틀 · 평균대
    F.put('gymMat', -hw + 1.3, hd - 0.6, 0); F.put('gymMat', -hw + 3.2, hd - 0.6, 0);
    F.put('vaultBox', -hw + 0.6, hd - 2.2, 0); F.put('balanceBeam', -hw + 3.0, hd - 1.75, 0);
    // 남동쪽: 공 바구니 · 훌라후프 · 허들 · 고깔
    F.put('ballCart', hw - 0.6, hd - 0.5, 0); F.put('ballCart', hw - 1.7, hd - 0.5, 0);
    F.put('hoopRack', hw - 2.9, hd - 0.35, 0);
    for (const x of [hw - 4.6, hw - 3.4, hw - 2.2]) F.put('hurdle', x, hd - 1.75, 0);
    for (const x of [-1.6, 1.6]) F.put('cone', x, -hd + 2.2, 0);
    F.back('cleaningLocker', 'west', -hd + 0.8); F.back('whiteboard', 'west', -hd + 2.5);
    F.back('shoeRack', 'east', hd - 1.4); F.back('lockers', 'east', -hd + 1.3);
    F.wall('paSpeaker', 'north', -hw + 0.8); F.wall('paSpeaker', 'north', hw - 0.8);
    F.wall('wallClock', 'west', 1.6); F.wall('noticeBoard', 'east', 1.8); F.wall('hydrantBox', 'west', hd - 0.9); F.wall('exitSign', 'east', hd - 0.6);
    F.spot(1.2, 1.0, 0, (d) => /체육/.test(d.label)); F.spot(-2.5, -hd + 2.3, 0, notBoss);
    F.put('waterCooler', -hw + 0.4, -hd + 1.9, 1); F.put('trashcan', hw - 0.4, -hd + 1.9, 0);
    F.scatter(['megaphone', 'trophy', 'trashcan', 'mopBucket'], 2, [-hw + 1.7, -1.9, -hd + 1.5, -hd + 2.2]);
    F.scatter(['megaphone', 'cone', 'trophy'], 2, [1.9, hw - 1.7, -hd + 1.5, -hd + 2.2]);
  },
  // ---- 회식집 (서쪽 = 가게 앞 통유리, 동쪽 = 노래방 구석, 남쪽 = 좌식 · 계산대)
  pub(F) {
    const { hw, hd, rnd } = F;
    // 노래방 구석
    F.back('karaoke', 'east', -hd + 1.4); F.back('speaker', 'east', -hd + 0.45); F.back('speaker', 'east', -hd + 2.5);
    F.put('tambourine', hw - 1.7, -hd + 1.0, 0); F.put('tambourine', hw - 1.9, -hd + 2.0, 1);
    F.wall('neonSign', 'north', hw - 1.4); F.wall('neonSign', 'east', -hd + 3.9 > hd - 0.8 ? 0 : -hd + 3.9);
    // 술 냉장고 · 상자
    F.back('sojuFridge', 'north', -hw + 0.75); F.back('sojuFridge', 'north', -hw + 2.1);
    F.put('sojuCrate', -hw + 3.15, -hd + 0.35, 0); F.put('sojuCrate', -hw + 3.7, -hd + 0.35, 1);
    F.wall('pubMenu', 'north', 0); F.wall('pubMenu', 'south', -hw + 2.4); F.wall('neonSign', 'south', 0.6); // (서쪽 = 가게 앞 통유리)
    // 계산대 (남동, 뒤에 이모님)
    F.back('payCounter', 'south', hw - 1.6, 0.85); F.spot(hw - 1.6, hd - 0.45, 2, (d) => /이모님/.test(d.label));
    // 좌식 상 (남서, 방석 넷)
    for (let x = -hw + 1.3; x < -1.8; x += 2.1) {
      if (!F.put('lowTable', x, hd - 1.35, 0)) continue;
      for (const dx of [-0.3, 0.3]) { F.put('cushion', x + dx, hd - 1.35 - 0.65, 0); F.put('cushion', x + dx, hd - 1.35 + 0.65, 0); }
    }
    // 불판 식탁 + 둥근 의자 넷
    const cols = rowsOf(-hw + 1.2, hw - 3.0, 2.75, 2.2), rows = rowsOf(-hd + 1.8, hd - 2.4, 2.75, 2.2);
    for (const z of rows) for (const x of cols) {
      if (rnd() < 0.06 || !F.put('grilltable', x, z, 0)) continue;
      for (const [dx, dz] of [[0.85, 0], [-0.85, 0], [0, 0.85], [0, -0.85]]) F.put('stool', x + dx, z + dz, 0);
    }
    F.put('drum', hw - 1.2, 0.6, 0); F.put('stool', hw - 1.2, 1.45, 0); F.put('stool', hw - 2.05, 0.6, 0);
    F.wall('wallClock', 'south', -1.8); F.walls(['neonSign', 'pubMenu'], 1);
    F.scatter(['bottle', 'beerMug', 'sojuCrate', 'trashcan'], 4);
  },
};

// 사람: 자리(spot)에 어울리는 사람 먼저, 보스 1 · 중간보스 1 · 직원 몇
function fillPeople(F) {
  const { map, th, rnd, hw, hd } = F;
  const pp = th.people || [];
  const wantP = clamp(Math.round(map.w * map.d / 40), 3, 8);
  if (!pp.length || map.people.length >= wantP) return;
  const c = counts(map);
  const plan = [];
  for (const s of F.spots) {
    const def = pp.find((q) => q.role !== 'boss' && !plan.some((e) => e[0] === q) && (!s.match || s.match(q)));
    if (def) plan.push([def, def.rank === 'mid' && !c.mid ? 'mid' : 'worker', s]);
  }
  const bossDef = pp.find((q) => q.role === 'boss'), midDef = pp.find((q) => q.rank === 'mid') || pp.find((q) => q.role !== 'boss');
  if (bossDef && !c.boss) plan.push([bossDef, 'boss']);
  if (midDef && !c.mid && !plan.some((e) => e[1] === 'mid')) plan.push([midDef, 'mid']);
  const workers = pp.filter((q) => q.role !== 'boss');
  while (plan.length + map.people.length < wantP && workers.length) plan.push([F.pick(workers), 'worker']);
  for (const [def, role, s] of plan) {
    if (map.people.length >= wantP || map.people.length >= LIMITS.people) break;
    if (s) { const p = { p: def.preset, x: snap(s.x), z: snap(s.z), r: rot4(s.r), role, name: '' }; if (!personBlocked(map, p)) { map.people.push(p); continue; } }
    for (let k = 0; k < 40; k++) {
      const p = { p: def.preset, x: snap((rnd() * 2 - 1) * (hw - 1)), z: snap((rnd() * 2 - 1) * (hd - 1)), r: (rnd() * 4) | 0, role, name: '' };
      if (!personBlocked(map, p)) { map.people.push(p); break; }
    }
  }
}

// ---------------------------------------------------------------- 놀이: 맵 → 층 spec (js/floors/README.md 계약)
const DESKY = new Set(['desk', 'deskL', 'meetingTable', 'roundTable', 'grilltable', 'podium', 'ceoDesk', 'cafeteriaTable', 'lowTable']);
export function toSpec(mapIn) {
  const map = validate(mapIn);
  const th = CAT.TB[map.theme] || CAT.THEMES[0];
  const H = num(th.h, 3);
  const W = map.w, D = map.d, hw = W / 2, hd = D / 2;
  const sides = winSides(map), side = sides[0] || null;
  const wo = th.window || {}, night = wo.sky === 'night';
  const spec = {
    id: 'custom', label: '내 맵', key: null, name: map.name, sub: th.name || '', outside: true, custom: true, theme: map.theme,
    size: { w: W, d: D, h: H },
    light: th.light || 'indoor', music: th.music || 'office', stepSfx: th.stepSfx || 'step',
    challenges: [],
    map,
    skyFor: night ? () => 'night' : null, // (회식집: 창밖은 늘 밤거리)
    build(ctx) {
      const { M } = ctx;
      let ro = {};
      try { ro = (th.roomOpts && th.roomOpts(ctx)) || {}; } catch (e) { console.warn('[custom] roomOpts', e); }
      ctx.room(Object.assign({}, ro, { w: W, d: D, h: H, elevators: false, skip: sides }));
      for (const s of sides) windowWall(ctx, s, W, D, H, ro.wall || M.wall(), { label: wo.label || '창밖으로!', awning: night });
      if (sides.length) {
        // 바깥 하늘 · 먼 건물 (한 장: 창 벽들 가운데를 보고, 벽이 둘이면 넓게)
        const C = { north: PI, south: 0, west: -PI / 2, east: PI / 2 };
        let cx = 0, cz = 0; for (const s of sides) { cx += Math.sin(C[s]); cz += Math.cos(C[s]); }
        const center = Math.atan2(cx, cz), span = 2.6 + (sides.length - 1) * (PI / 2 + 0.2);
        try { ctx.sky(night ? 'night' : 'day', { radius: 40, y0: -10, h: 40, center, span }); } catch (e) { /* 하늘이 없어도 논다 */ }
      }
      // 테마 덧꾸밈 (벽 판 · 들보 · 등 · 연기 후드 — 없어도 논다)
      if (typeof th.dress === 'function') { try { th.dress(ctx, { w: W, d: D, h: H, map, side, sides }); } catch (e) { console.warn('[custom] dress', e); } }
      // 물건 (하나가 잘못돼도 나머지는 선다)
      const placed = [];
      for (const it of map.items) {
        const def = CAT.IB[it.t];
        try {
          const o = Object.assign({}, def.opts || {});
          if (def.wall && o.y == null && def.y != null) o.y = def.y;
          const sp = ctx.prop(it.t, it.x, it.z, it.r * PI / 2, o);
          placed.push({ t: it.t, name: def.name, price: (sp && sp.prop && sp.prop.price) || 0, rec: !!(sp && sp.as !== 'decor' && sp.as !== 'sprinkler') });
        } catch (e) { console.warn('[custom] 물건', it.t, e); }
      }
      // 광고판 (저장하지 않는 자동 자리: adSlots — 꾸미기 화면 평면도와 같은 계산). 협찬 ailab 은 부서지면 다시 걸린다 (toys.js)
      for (const a of adSlots(map)) {
        try {
          if (a.stand) ctx.adStand(a.x, a.z, a.rotY, { ad: a.ad, w: a.w });
          else ctx.adBoard(a.x, a.z, a.rotY, { ad: a.ad, w: a.w, y: AD_Y });
        } catch (e) { console.warn('[custom] 광고판', a.ad, e); }
      }
      // 사람
      for (const p of map.people) {
        const pd = personDef(th, p.p) || {};
        const o = { rotY: p.r * PI / 2, anim: pd.anim || 'idle', role: p.role === 'boss' ? 'boss' : 'worker', variantSeed: 900 + map.people.indexOf(p) };
        if (p.role === 'mid') o.rank = 'mid';
        if (pd.look) o.look = pd.look;
        if (pd.label) o.job = pd.label; // 직업 (테마 · 직업별 대사는 npc 쪽이 spec.theme 과 함께 읽는다)
        o.label = p.name || (p.role === pd.role || (p.role === 'mid' && pd.rank === 'mid') ? pd.label : '') || '';
        const lines = Array.isArray(pd.lines) ? pd.lines.slice(0, 4) : [];
        if (p.name) lines.unshift(`${p.name}입니다~`);
        if (lines.length) o.lines = lines;
        try { ctx.npc(p.p, p.x, p.z, o); } catch (e) { console.warn('[custom] 사람', p.p, e); }
      }
      ctx.spawn(map.spawn.x, map.spawn.z, map.spawn.r);
      for (const [x, z] of [[-hw + 1, -hd + 1], [hw - 1, -hd + 1], [-hw + 1, hd - 1], [hw - 1, hd - 1]]) ctx.hide(x, z);
      // 첫 화면 카메라 대신: 시작 위치 뒤 위에서
      const A = ctx.anchors, sx = map.spawn.x, sz = map.spawn.z, fy = Math.sin(map.spawn.r), fz = Math.cos(map.spawn.r);
      A.titleCam = { pos: ctx.V(sx - fy * 3, 2.4, sz - fz * 3), look: ctx.V(sx + fy * 3, 0.8, sz + fz * 3) };
      spec.challenges = makeChallenges(map, placed, sides.length > 0);
    },
    hooks: null,
  };
  return spec;
}
// 창이 있는 벽: 낮은 벽(0.42 m) + 창턱 + 큰 유리(칸 1.2~1.6 m, 벽 전체) + 창틀 + 윗벽. 바깥 하늘은 toSpec 이 한 장으로.
// 북 · 남 벽은 모서리까지 (L + 0.4), 동 · 서 벽은 방 길이만 (ctx.room 의 벽과 같은 짜임 — 두 벽이 만나도 겹치지 않게).
export const WIN_SILL = 0.42, WIN_Y0 = 0.47;
export const winTop = (H) => Math.min(H - 0.3, 3.2);
export const winBays = (L) => Math.max(2, Math.round(L / 1.4));
function windowWall(ctx, side, W, D, H, wallM, o = {}) {
  const { M } = ctx;
  const along = side === 'north' || side === 'south';
  const L = along ? W : D, half = L / 2, len = along ? L + 0.4 : L, lift = along ? 0 : 0.003;
  const at = side === 'north' ? -D / 2 : side === 'south' ? D / 2 : side === 'west' ? -W / 2 : W / 2;
  const out = side === 'north' || side === 'west' ? -1 : 1;
  const bx = (len2, h, th, a, y, off) => (along ? ctx.box(len2, h, th, a.m, a.c, y, at + off * out, a.o) : ctx.box(th, h, len2, a.m, at + off * out, y, a.c, a.o));
  const y0 = WIN_Y0, y1 = winTop(H);
  bx(len, WIN_SILL, 0.22, { m: wallM, c: 0, o: { collide: true } }, 0, 0.11);
  bx(len, 0.05, 0.3, { m: M.sill(), c: 0, o: {} }, WIN_SILL + lift, 0.05);
  bx(len, H - y1, 0.22, { m: wallM, c: 0, o: {} }, y1, 0.11);
  const bays = winBays(L), bw = L / bays;
  for (let i = 0; i <= bays; i++) bx(0.08, y1 - y0, 0.12, { m: M.alu(), c: -half + i * bw, o: { cast: false } }, y0, 0.02);
  bx(len, 0.06, 0.12, { m: M.alu(), c: 0, o: { cast: false } }, y1 - 0.06, 0.02); // (윗 창틀)
  ctx.window({ axis: along ? 'z' : 'x', at: at + out * 0.06, side: out, from: -half, to: half, bays, y0, y1: y1 - 0.06, label: o.label || '창밖으로!' });
  if (o.awning) {
    // 가게 앞: 바깥 차양 + 그 아래 따뜻한 줄 조명 (유리 너머 위쪽에 보인다)
    const aw = M.std('cu:awning', { color: '#7a1f1c', roughness: 0.8 });
    const glow = M.std('cu:awningGlow', { color: '#fff0d0', emissive: '#ffb45a', emissiveIntensity: 2.2, roughness: 0.5 });
    bx(len, 0.08, 0.9, { m: aw, c: 0, o: { cast: false } }, y1 - 0.02, 0.22 + 0.45);
    bx(len, 0.04, 0.05, { m: glow, c: 0, o: { cast: false } }, y1 - 0.08, 1.05);
  }
}
// 도전과제 6개: 놓인 물건에서 (가장 많은 것 N개 부수기, 가장 비싼 것, 엎기, 창밖, 사람)
function makeChallenges(map, placed, windows) {
  const C = [], keys = new Set();
  const add = (c) => { const k = c.kind + ':' + (c.type || c.role || '') + ':' + (c.n || 1); if (keys.has(k) || C.length >= 6) return; keys.add(k); C.push(Object.assign({ id: 'c' + (C.length + 1) }, c)); };
  const recs = placed.filter((p) => p.rec);
  const by = new Map();
  for (const p of recs) { const e = by.get(p.t) || { t: p.t, name: p.name, n: 0, price: p.price }; e.n++; by.set(p.t, e); }
  const common = [...by.values()].sort((a, b) => b.n - a.n || b.price - a.price);
  const dear = recs.slice().sort((a, b) => b.price - a.price)[0];
  if (common[0] && common[0].n >= 2) { const n = Math.min(common[0].n, Math.max(2, Math.round(common[0].n * 0.6))); add({ text: `${common[0].name} ${n}개 부수기`, kind: 'break', type: common[0].t, n, bonus: 80000 }); }
  if (dear && dear.price > 0) add({ text: `제일 비싼 ${dear.name} 부수기`, kind: 'break', type: dear.t, n: 1, bonus: 100000 });
  if (windows) add({ text: '창밖으로 3개 던지기', kind: 'out', n: 3, bonus: 70000 }); // (창이 있는 테마면 언제나: 6개 안에 들게 앞쪽에)
  const boss = map.people.some((p) => p.role === 'boss');
  if (boss) add({ text: '보스 기절시키기', kind: 'ko', role: 'boss', bonus: 90000 });
  const flips = recs.filter((p) => DESKY.has(p.t)).length;
  if (flips) add({ text: flips > 1 ? `탁자 ${Math.min(3, flips)}개 엎기` : '탁자 엎기', kind: 'flip', n: Math.min(3, flips), bonus: 60000 });
  if (map.people.length) add({ text: `사람 ${Math.min(3, map.people.length)}명 날려 보내기`, kind: 'knock', n: Math.min(3, map.people.length), bonus: 50000 });
  if (common[1] && common[1].n >= 2) add({ text: `${common[1].name} ${Math.min(common[1].n, 3)}개 날리기`, kind: 'hit', type: common[1].t, n: Math.min(common[1].n, 3), bonus: 50000 });
  if (recs.length >= 3) add({ text: `아무거나 ${Math.min(10, recs.length)}개 부수기`, kind: 'break', n: Math.min(10, recs.length), bonus: 60000 });
  if (recs.length >= 2) add({ text: `아무거나 ${Math.min(15, recs.length)}개 날리기`, kind: 'hit', n: Math.min(15, recs.length), bonus: 40000 });
  add({ text: '필살기 쓰기', kind: 'count', key: 'special', bonus: 40000 });
  if (map.people.length > 1) add({ text: '사람 2명 기절시키기', kind: 'ko', n: 2, bonus: 70000 });
  if (recs.length) add({ text: '아무거나 하나 부수기', kind: 'break', n: 1, bonus: 20000 });
  return C;
}
