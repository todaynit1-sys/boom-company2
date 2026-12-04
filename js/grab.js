// 회사 뿌개기 — 잡기 · 던지기 (grab moves). 난동 중에 사람 앞에서 E / 행동 = 멱살 잡기, 잡은 채로:
//   때리기(Z · 클릭)          = 던지기: 앞으로 휙 — 날아간 사람이 다른 사람을 볼링처럼 쓰러뜨리고, 부딪힌 물건을 부순다
//   이동하며 때리기            = 빙빙 돌려 던지기: 세 바퀴 돌리며 주변을 쓸고 멀리 던진다
//   발차기(X · 우클릭)         = 메치기: 어깨 너머로 넘겨 그 자리에 쾅 (작은 충격파)
//   점프(SPACE)                = 내려찍기: 머리 위로 들고 뛰어올랐다가 바닥에 쾅 (큰 충격파)
//   E / 행동 한 번 더           = 놓기
// 잡힌 사람은 ~2.5초 버둥대다 빠져나간다 (중간보스는 더 빨리, 어려움은 더 빨리). 보스는 어지러울 때(딱! 막기 뒤) 또는
// 멘탈이 30% 이하로 떨어졌을 때만 잡힌다. 날아간 사람이 벽 · 책상에 박히면 '벽꽝!' · '책상꽝!' 보너스 + 멘탈 한 칸 더,
// 유리창에 박히면 유리만 깨지고 사람은 안에 남는다 (사람은 절대 건물 밖으로 나가지 않는다 — npc.js 머리말).
// 만화식 슬랩스틱: 아무도 진짜로 다치지 않는다 (깨꼬닥 → 몇 초 뒤 일어나 비틀비틀 퇴장).
import * as THREE from 'three';
import { collideCircle } from './nav.js';
import { D as diffNow } from './diff.js';

const PI = Math.PI;
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[(Math.random() * a.length) | 0];
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// 기술별 청구서 줄 · 보너스 (원, 난이도 보상 배수는 addMoney 가 곱한다). 깨꼬닥 치료비는 따로 (main.js npcKo)
export const MOVES = {
  throw: { label: '사람 던지기', pay: 6000 },
  suplex: { label: '메치기', pay: 9000 },
  swing: { label: '빙빙 돌려 던지기', pay: 12000 },
  slam: { label: '내려찍기', pay: 15000 },
  wall: { label: '벽꽝', pay: 6000 },
  desk: { label: '책상꽝', pay: 6000 },
  pin: { label: '사람 볼링', pay: 3000 },
};
// 버둥 시간(초): 기본 · 중간보스 · 보스 배수 — 난이도의 예고 길이 배수(windupMul: 쉬움 1.35 · 어려움 0.72)를 따른다
const HOLD = { base: 2.5, mid: 0.6, boss: 0.5, angry: 0.85 };
const GRAB_LINES = ['어어?!', '놔, 놔요!', '이거 놔!', '왜 이러세요!', '살려 주세요~'];
const BOSS_GRAB = ['이, 이보게!', '자네 지금 뭐 하는 건가!', '내 양복!'];
const FREE_LINES = ['휴, 살았다!', '어딜!', '빠져나왔다!'];
const FIGHTER_FREE = ['어림없다!', '그걸로 될 줄 알고?', '놓으라고!'];
// 잡을 수 있는 상태 (서 있거나 걷거나 싸우는 중; 누워 있는 · 날아가는 · 깨꼬닥 · 퇴장 중은 안 됨)
const GRABBABLE = new Set(['idle', 'walk', 'flee', 'shock', 'cower', 'stumble', 'dizzy', 'ready', 'fight', 'windup', 'swing', 'recover', 'stun', 'taunt']);

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _f = new THREE.Vector3();

export function createGrab(D) {
  // D: { G, P, fx, sfx, ui, TOUCH, fight, hitPerson, hitRec, addMoney, addItem, bumpCombo, count, emit, shake, hitStop,
  //      camKick, fovPunch, slowMo, vibrate, isCalm, npcCtx, keepNpcIn, toys, alarmAt, placePlayer, isMoving, flippable, report }
  const { G, P } = D;
  let g = null; // { n, S, mode: 'hold' | 'throw' | 'suplex' | 'swing' | 'slam', t, len, … }
  const flyers = []; // thrown people being watched (props, pins, walls)
  const stats = { grabs: 0, throws: 0, suplex: 0, swing: 0, slam: 0, free: 0, letGo: 0, walls: 0, desks: 0, pins: 0, props: 0, windows: 0, strikes: 0 };
  let tipShown = false;

  const fwd = (out = _f) => out.set(Math.sin(P.yaw), 0, Math.cos(P.yaw));
  const isBoss = (n) => (n.fighter && n.fighter.rank === 'boss') || (!n.fighter && n.vip);
  // 보스: 어지러울 때(딱! 막기 뒤 stun · 한 대 남은 dizzy) 또는 멘탈 30% 이하
  function bossOpen(n) { return n.state === 'stun' || n.state === 'dizzy' || n.mental <= Math.max(2, Math.ceil(n.mentalMax * 0.3)); }
  function canGrab(n) {
    if (!n || n.gone || n.role === 'walker' || n.isKo || !GRABBABLE.has(n.state)) return false;
    if (n.state === 'air' || n.y > 0.5) return false;
    if (isBoss(n) && !bossOpen(n)) return false;
    return true;
  }

  // ---------------------------------------------------------------- E 잡기 후보 (main.js rampageCandidate 가 점수 비교)
  function candidate(f) {
    const S = G.S;
    if (!S || g || !G.canDamage || P.y > 0.3) return null;
    let best = null, bs = 1e9, locked = null, lbs = 1e9;
    for (const n of S.npcs) {
      if (n.gone || n.role === 'walker' || n.isKo || n.state === 'air') continue;
      const dx = n.pos.x - P.pos.x, dz = n.pos.z - P.pos.z, d = Math.hypot(dx, dz);
      if (d > 1.35) continue;
      const a = d > 0.01 ? Math.acos(clamp((dx * f.x + dz * f.z) / d, -1, 1)) : 0;
      if (a > 1.1 && d > 0.7) continue;
      const s = d + a * 0.8;
      if (!canGrab(n)) { if (isBoss(n) && GRABBABLE.has(n.state) && s < lbs) { lbs = s; locked = n; } continue; }
      if (s < bs) { bs = s; best = n; }
    }
    if (!best) {
      // the boss right in front but not open yet: a hint (no action)
      if (locked && lbs < 1.2 && G.rtime - (G._bossGrabHint || -99) > 6) { G._bossGrabHint = G.rtime; D.ui.toast('보스는 어지러울 때 잡을 수 있어요 (딱! 막기)', 1800); }
      return null;
    }
    const n = best;
    return { id: 'grab' + n.id, pos: new THREE.Vector3(n.pos.x, 0, n.pos.z), h: 1.95 * n.sc, obj: null, text: '잡기', hold: 0, range: 99, score: bs, npc: n, onDone: () => grab(n) };
  }

  // ---------------------------------------------------------------- grab hold
  function grab(n) {
    if (g || !canGrab(n) || !G.S) return false;
    const ctx = D.npcCtx();
    n.standUp(true);
    n.path = null; n.onArrive = null; n.char.lookAt(null);
    n.state = 'grabbed'; n.t = 0; n.panicked = true; n.starsOn = false; n.trip_ = false; n.hopV = 0;
    n.vel.set(0, 0, 0);
    n.char.setAnim('grabbed'); n.char.setFace(isBoss(n) ? 'shock' : 'scared');
    n.say(pick(isBoss(n) ? BOSS_GRAB : GRAB_LINES), 1.6, G.rtime);
    const d = diffNow(), rank = n.fighter && n.fighter.rank;
    const k = clamp(Math.pow(d.windupMul || 1, 0.8), 0.6, 1.3);
    const len = HOLD.base * k * (rank === 'boss' ? HOLD.boss : rank === 'mid' ? HOLD.mid : rank === 'angry' ? HOLD.angry : 1);
    g = { n, S: G.S, mode: 'hold', t: 0, len, swept: new Set(), aim: 0, spun: 0, half: 0, wasAir: false, said: false };
    P.yaw = Math.atan2(n.pos.x - P.pos.x, n.pos.z - P.pos.z);
    P.char.playOnce('take');
    D.sfx('grab', { vol: 0.8 });
    D.hitStop(0.035); D.shake(0.18); D.vibrate(25);
    D.alarmAt(P.pos, 5);
    stats.grabs++; D.count('grab'); D.emit('grab');
    if (!tipShown) {
      tipShown = true;
      D.ui.toast(D.TOUCH ? '잡았다! 움직이며 던지기 = 빙빙 돌리기 · 점프 = 내려찍기' : '잡았다! 이동하며 Z = 빙빙 돌리기 · SPACE = 내려찍기', 2600);
    }
    place(0);
    return true;
  }
  // hold pose: the person dangles in front of the player at chest height, feet off the floor, kicking
  function place(dt) {
    const n = g.n, f = fwd();
    const k = clamp(g.t / Math.max(0.1, g.len), 0, 1); // struggle grows toward the escape
    const wob = Math.sin(G.rtime * (24 + k * 16)) * (0.015 + k * 0.05);
    n.pos.set(P.pos.x + f.x * 0.58 - f.z * wob, 0, P.pos.z + f.z * 0.58 + f.x * wob);
    const S = G.S;
    // walls only (chairs / desks would shove the dangling body off to the side of the hands)
    if (S) { collideCircle(n.pos, 0.18, [S.F.rects], 0.5); D.keepNpcIn(n.pos, 0.18); }
    n.y = P.y + 0.14 + Math.abs(Math.sin(G.rtime * 9)) * 0.03;
    n.yaw = P.yaw + PI;
    n.group.rotation.x = -0.12; n.group.rotation.z = wob * 2;
    n.place();
  }

  // ---------------------------------------------------------------- the follow-ups
  // Z / 클릭 (moving = 빙빙 돌리기)
  function attack(kind, moving) {
    if (!g || g.mode !== 'hold' || !G.canDamage) return;
    if (kind === 'kick') return startSuplex();
    if (moving) return startSwing();
    // 던지기: a short heave, the person leaves on the swing of the arms
    g.mode = 'throw'; g.t = 0;
    P.char.playOnce('heave');
    D.sfx('whooshKick', { vol: 0.6, pitch: 0.75 });
    P.attackT = 0.55;
  }
  function startSuplex() {
    g.mode = 'suplex'; g.t = 0;
    g.n.char.setAnim('fall'); g.n.char.setFace('shock');
    P.char.playOnce('suplex');
    D.sfx('whooshKick', { vol: 0.65, pitch: 0.65 });
    P.attackT = 0.75;
  }
  function startSwing() {
    g.mode = 'swing'; g.t = 0; g.aim = P.yaw; g.half = 0; g.swept.clear();
    g.n.char.setAnim('fall'); g.n.char.setFace('shock');
    g.n.say(pick(['으아아아~', '세상이 돈다~', '내려 줘요~']), 1.4, G.rtime);
    D.sfx('spin', { vol: 0.6 });
    P.attackT = 1.5;
  }
  // SPACE: 내려찍기 (lift overhead, hop, slam)
  function jump() {
    if (!g || g.mode !== 'hold' || !P.onGround || !G.canDamage) return false;
    g.mode = 'slam'; g.t = 0;
    g.n.char.setAnim('fall'); g.n.char.setFace('shock');
    P.vy = 5.2; P.onGround = false;
    P.char.playOnce('jump');
    D.sfx('jump', { vol: 0.5, pitch: 0.8 }); D.sfx('whooshKick', { vol: 0.5, pitch: 0.6 });
    P.attackT = 0.9;
    return true;
  }
  // E 한 번 더: 놓기 (they stumble off and run)
  function release() { if (g && g.mode === 'hold') { stats.letGo++; letGo(false); } }
  // a blow on the player / a scene / anything else: they drop out of the hold
  function drop() { if (g) letGo(false, true); }
  function letGo(escaped, quiet = false) {
    const n = g.n, f = fwd(_w).clone();
    g = null;
    if (!n || n.gone || n.state !== 'grabbed') return;
    n.group.rotation.x = 0; n.group.rotation.z = 0;
    n.y = 0;
    n.state = 'stumble'; n.t = 0; n.stumbleLen = escaped ? 0.4 : 0.5;
    n.vel.set(f.x * (escaped ? 1.6 : 2.6), 0, f.z * (escaped ? 1.6 : 2.6)); n.hopV = 1.4;
    n.yaw = Math.atan2(-f.x, -f.z);
    n.char.setAnim('scared');
    D.keepNpcIn(n.pos, n.r);
    if (escaped) {
      // wriggled free: shoves the player back a step; a fighter comes right back at you
      if (D.fight && D.fight.FT) D.fight.FT.kb.set(-f.x * 3.2, 0, -f.z * 3.2);
      P.char.playOnce('land');
      n.say(pick(n.fighter ? FIGHTER_FREE : FREE_LINES), 1.4, G.rtime);
      n.char.setFace(n.fighter ? 'rage' : 'scared');
      if (n.fighter) n.cool = 0.35;
      D.sfx('struggle', { vol: 0.7, pitch: 1.1 }); D.shake(0.2);
      stats.free++; D.count('grabFree');
    } else if (!quiet) D.sfx('drop', { vol: 0.35, pitch: 0.8 });
  }

  // ---------------------------------------------------------------- release into a flight (throw / swing) or a slam
  function fling(kind, dir, power, dmg, o = {}) {
    const n = g.n, S = g.S;
    g = null;
    n.group.rotation.x = 0; n.group.rotation.z = 0;
    n.state = 'idle'; n.t = 1; // (hit() leaves "already flying" alone; a plain state lets the blow land)
    const r = D.hitPerson(n, dir, kind, { power, dmg, direct: true });
    if (!r) { n.state = 'idle'; n.char.setAnim('idle'); return 0; }
    if (o.flyer !== false && n.state === 'air') flyers.push({ n, S, t: 0, dir: dir.clone(), pins: 0, hit: new Set(), wall: false, lp: n.pos.clone(), lv: n.vel.clone(), dt: 0, kind: o.move });
    return r;
  }
  function payMove(id, pos) {
    const m = MOVES[id]; if (!m || !G.canDamage) return;
    D.addMoney(m.pay, pos, false, true, m.label);
    D.addItem(m.label, m.pay, true);
    D.bumpCombo();
  }
  function doThrow() {
    const n = g.n, f = fwd().clone();
    n.pos.set(P.pos.x + f.x * 0.75, 0, P.pos.z + f.z * 0.75); n.y = P.y + 0.55;
    D.keepNpcIn(n.pos, n.r);
    fling('grabThrow', f, 1.55, 2, { move: 'throw' });
    D.sfx('whooshKick', { vol: 0.85, pitch: 0.85 });
    D.camKick(f, 0.12); D.shake(0.35);
    stats.throws++; D.count('throwLive'); D.emit('throwLive');
    payMove('throw', _v.set(n.pos.x, n.y + 1.6, n.pos.z));
  }
  // 충격파: people around take a 멘탈 hit and stagger, props hop (a small one for 메치기, bigger for 내려찍기)
  function shockAt(c, R, skip, big) {
    const S = G.S; if (!S) return;
    D.fx.shockwave(_v.set(c.x, 0, c.z), R * 1.15);
    D.fx.dustRing(_v.set(c.x, 0, c.z), big ? 1.3 : 0.9, big ? 16 : 11);
    D.fx.impact(_v.set(c.x, 0.4, c.z), big ? 2.0 : 1.4, !D.isCalm());
    for (const m of S.npcs) {
      if (m === skip || m.gone || !m.targetable || m.state === 'air') continue;
      const dx = m.pos.x - c.x, dz = m.pos.z - c.z, d = Math.hypot(dx, dz);
      if (d > R) continue;
      const dir = d > 0.05 ? new THREE.Vector3(dx / d, 0, dz / d) : fwd().clone();
      D.hitPerson(m, dir, 'blast', { power: (big ? 1.05 : 0.85) * (1 - d / (R * 1.4)) + 0.25, dmg: 1, shake: false });
    }
    for (const r of S.phys.records) {
      if (r.removed || r.held || r.riding || r.out) continue;
      const p = r.body.position, dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz);
      if (d > R * 0.92 || p.y > 2.2) continue;
      const dir = d > 0.05 ? new THREE.Vector3(dx / d, 0, dz / d) : new THREE.Vector3(1, 0, 0);
      D.hitRec(r, big ? 1 : 0, dir, (big ? 1.7 : 1.2) * (1 - d / (R * 1.1)) + 0.4, { shake: false, vol: 0.35 });
    }
  }
  function slamDown(kind, at, dir, big) {
    const n = g.n;
    n.pos.set(at.x, 0, at.z); n.y = 0.05;
    D.keepNpcIn(n.pos, n.r);
    const r = fling(kind, dir, big ? 0.85 : 0.8, 3, { flyer: false });
    // flat on the spot: barely any slide, a small bounce
    if (n.state === 'air') { n.vel.x *= 0.12; n.vel.z *= 0.12; n.vel.y = Math.min(n.vel.y, big ? 2.2 : 2.6); n.airT = Math.max(0.25, 2 * n.vel.y / 14); }
    D.sfx('slam', { vol: big ? 0.95 : 0.8, pitch: big ? 0.85 : 1 });
    D.hitStop('crash'); D.shake(big ? 0.95 : 0.7); D.fovPunch(big ? 6 : 4); D.vibrate(big ? 90 : 60);
    if (big) D.slowMo(0.18, 0.45);
    if (!D.isCalm() && big) D.ui.flash('#fff0c0', 120);
    shockAt(n.pos, big ? 2.7 : 1.9, n, big);
    D.alarmAt(n.pos, 9);
    return r;
  }

  // ---------------------------------------------------------------- per tick (after the player moved, before the NPCs)
  function update(gdt, rdt) {
    updateFlyers(gdt);
    if (!g) return;
    const n = g.n;
    // the hold ends by itself: a scene / the elevator / the bill, a new floor, the player flat on the floor
    if (g.S !== G.S || !G.S || n.gone || n.state !== 'grabbed') { g = null; return; }
    if (G.busy || !G.canDamage || (D.fight && D.fight.playerDown())) { letGo(false, true); return; }
    g.t += gdt;
    const f = fwd();
    switch (g.mode) {
      case 'hold': {
        place(gdt);
        if (!g.said && g.t > g.len - 0.7) { g.said = true; n.say(isBoss(n) ? '이, 이거 못 놓나!' : '으읏…!', 0.8, G.rtime); D.sfx('struggle', { vol: 0.5 }); }
        if (g.t >= g.len) letGo(true);
        break;
      }
      case 'throw': {
        place(gdt);
        if (g.t >= 0.13) doThrow();
        break;
      }
      case 'suplex': {
        // over the shoulder: the body arcs from in front to behind the player, head first
        const T = 0.46, u = Math.min(1, g.t / T), th = u * PI;
        const e = u * u * (3 - 2 * u);
        const rr = 0.62 * Math.cos(th);
        n.pos.set(P.pos.x + f.x * rr, 0, P.pos.z + f.z * rr);
        n.y = P.y + 0.15 + Math.sin(th) * 1.35;
        n.yaw = P.yaw + PI;
        n.group.rotation.x = e * PI * 0.92; n.group.rotation.z = 0;
        n.place();
        if (u >= 1) {
          const back = f.clone().multiplyScalar(-1);
          slamDown('suplex', _w.set(P.pos.x - f.x * 0.85, 0, P.pos.z - f.z * 0.85), back, false);
          stats.suplex++; D.count('suplex'); D.emit('suplex');
          payMove('suplex', _v.set(P.pos.x - f.x * 0.85, 1.6, P.pos.z - f.z * 0.85));
        }
        break;
      }
      case 'swing': {
        // 빙빙: three full turns, speeding up; the body stretched out sideways sweeps everyone / everything around
        const T = 1.25, u = Math.min(1, g.t / T);
        const ang = 6 * PI * (0.35 * u + 0.65 * u * u);
        P.yaw = g.aim + ang;
        D.placePlayer();
        const ff = fwd();
        n.pos.set(P.pos.x + ff.x * 0.38, 0, P.pos.z + ff.z * 0.38);
        n.y = P.y + 0.92 + Math.sin(ang * 2) * 0.05;
        n.yaw = P.yaw; n.group.rotation.x = PI / 2 - 0.12; n.group.rotation.z = 0;
        n.place();
        const half = Math.floor(ang / PI);
        if (half !== g.half) { g.half = half; D.sfx('whooshKick', { vol: 0.35 + u * 0.4, pitch: 0.7 + u * 0.5 }); }
        sweep(ff, n, u);
        if (u >= 1) {
          P.yaw = g.aim; D.placePlayer();
          const fa = fwd().clone();
          n.pos.set(P.pos.x + fa.x * 0.9, 0, P.pos.z + fa.z * 0.9); n.y = P.y + 0.8;
          D.keepNpcIn(n.pos, n.r);
          fling('swing', fa, 2.15, 2, { move: 'swing' });
          D.sfx('throwBig', { vol: 0.9 });
          D.hitStop('kick'); D.shake(0.55); D.camKick(fa, 0.2); D.fovPunch(4); D.vibrate(60);
          stats.swing++; D.count('giantSwing'); D.emit('giantSwing');
          payMove('swing', _v.set(n.pos.x, n.y + 1.4, n.pos.z));
        }
        break;
      }
      case 'slam': {
        // overhead, lying across the shoulders; down with the landing
        const ps = n.sc;
        const ry = P.yaw + PI / 2;
        n.yaw = ry;
        n.pos.set(P.pos.x + Math.sin(ry) * 0.85 * ps, 0, P.pos.z + Math.cos(ry) * 0.85 * ps);
        n.y = P.y + 1.78 + Math.min(0.15, g.t * 0.6);
        n.group.rotation.x = -PI / 2; n.group.rotation.z = 0;
        n.place();
        if ((g.t > 0.12 && P.onGround) || g.t > 1.6) {
          slamDown('slam', _w.set(P.pos.x + f.x * 0.7, 0, P.pos.z + f.z * 0.7), f.clone(), true);
          P.char.playOnce('smash');
          stats.slam++; D.count('bodySlam'); D.emit('bodySlam');
          payMove('slam', _v.set(P.pos.x + f.x * 0.7, 1.8, P.pos.z + f.z * 0.7));
        }
        break;
      }
    }
  }
  // the swung body sweeps people (they fly) and props (they get batted) once each
  function sweep(ff, held, u) {
    const S = G.S; if (!S || u < 0.12) return;
    const L = 2.05 * held.sc;
    const tg = new THREE.Vector3(ff.z, 0, -ff.x); // the way the far end moves (yaw grows → clockwise from above)
    for (const m of S.npcs) {
      if (m === held || g.swept.has(m) || m.gone || !m.targetable || m.state === 'air') continue;
      const dx = m.pos.x - P.pos.x, dz = m.pos.z - P.pos.z, along = dx * ff.x + dz * ff.z;
      if (along < 0.2 || along > L + 0.2) continue;
      const lat = Math.abs(dx * ff.z - dz * ff.x);
      if (lat > m.r + 0.28) continue;
      g.swept.add(m);
      const dir = new THREE.Vector3(tg.x * 0.8 + ff.x * 0.6, 0, tg.z * 0.8 + ff.z * 0.6).normalize();
      D.hitPerson(m, dir, 'domino', { power: 1.1 + u * 0.3, dmg: 2 });
      D.sfx('bonk', { vol: 0.5, pitch: rnd(0.9, 1.1) });
      stats.pins++; D.count('swingHit');
    }
    for (const r of S.phys.records) {
      if (r.removed || r.held || r.riding || r.out || g.swept.has(r)) continue;
      const p = r.body.position;
      if (p.y > 1.8 || p.y < 0.05 - r.hy) continue;
      const dx = p.x - P.pos.x, dz = p.z - P.pos.z, along = dx * ff.x + dz * ff.z;
      const ext = Math.min(0.6, Math.max(r.hx, r.hz));
      if (along < 0.2 - ext || along > L + ext) continue;
      if (Math.abs(dx * ff.z - dz * ff.x) > 0.3 + ext) continue;
      g.swept.add(r);
      D.hitRec(r, 1, tg, 1.4 + u * 0.8, { vol: 0.5 });
      stats.props++;
    }
  }

  // ---------------------------------------------------------------- thrown people in flight: props, pins, walls, windows
  function updateFlyers(gdt) {
    for (let i = flyers.length - 1; i >= 0; i--) {
      const F = flyers[i], n = F.n;
      F.t += gdt;
      const flying = n.state === 'air' || n.state === 'slide';
      if (F.S !== G.S || n.gone || !flying || F.t > 3) { endFlight(F); flyers.splice(i, 1); continue; }
      const S = F.S;
      const hs = Math.hypot(n.vel.x, n.vel.z);
      const dir = hs > 0.1 ? _v.set(n.vel.x / hs, 0, n.vel.z / hs).clone() : F.dir;
      // walls / desks / big fixtures: the move expected vs the move made (the person was stopped by something)
      if (!F.wall && F.dt > 0 && n.state === 'air' && n.y < 1.8) {
        const exp = Math.hypot(F.lv.x, F.lv.z) * F.dt, got = Math.hypot(n.pos.x - F.lp.x, n.pos.z - F.lp.z);
        if (Math.hypot(F.lv.x, F.lv.z) > 3.2 && exp > 0.02 && got < exp * 0.45) wallSlam(F, S);
      }
      if (n.state === 'air' && hs > 2.2 && n.y < 1.7) {
        // props in the way get smashed (the flyer loses a little speed per hit)
        for (const r of S.phys.records) {
          if (r.removed || r.held || r.riding || r.out || F.hit.has(r)) continue;
          const p = r.body.position;
          const ext = Math.min(0.7, Math.max(r.hx, r.hz));
          const dx = p.x - n.pos.x, dz = p.z - n.pos.z;
          if (dx * dx + dz * dz > (0.32 + ext) * (0.32 + ext)) continue;
          if (p.y + r.hy < n.y - 0.1 || p.y - r.hy > n.y + 1.5) continue;
          F.hit.add(r);
          D.hitRec(r, 2, dir, 1.6 + hs * 0.12, { big: true, vol: 0.8 });
          n.vel.x *= 0.82; n.vel.z *= 0.82;
          stats.props++; D.count('personProp');
          if (D.flippable(r) && !F.wall) wallSlam(F, S, r);
        }
        // pins: people in the way go down like bowling pins
        for (const b of S.npcs) {
          if (b === n || F.hit.has(b) || b.gone || !b.targetable || b.state === 'air' || b.state === 'grabbed') continue;
          const dx = b.pos.x - n.pos.x, dz = b.pos.z - n.pos.z, rr = n.r + b.r + 0.2;
          if (dx * dx + dz * dz > rr * rr || n.y > 1.4) continue;
          F.hit.add(b);
          const r = D.hitPerson(b, dir, 'domino', { power: clamp(0.75 + hs * 0.06, 0.9, 1.3), dmg: 2 });
          if (r) {
            F.pins++; stats.pins++; D.count('bowl'); D.emit('domino');
            n.vel.x *= 0.85; n.vel.z *= 0.85;
            D.sfx('bonk', { vol: 0.6, pitch: rnd(0.85, 1.15) });
            if (G.canDamage) D.addMoney(MOVES.pin.pay, _w.set(b.pos.x, 2.0, b.pos.z), true, true, F.pins >= 2 ? '스트라이크!' : '볼링!');
          }
        }
        // window panes: the glass goes, the person stays inside (keepIn bounces them back)
        windowCheck(F, S, n);
      }
      F.lp.copy(n.pos); F.lv.copy(n.vel); F.dt = gdt;
    }
  }
  function windowCheck(F, S, n) {
    const T = D.toys; if (!T || !T.breakBay || !S.F.windows) return;
    for (const W of S.F.windows) {
      const vn = (W.axis === 'z' ? n.vel.z : n.vel.x) * W.side;
      if (vn < 2.5) continue;
      const d = ((W.axis === 'z' ? n.pos.z : n.pos.x) - W.at) * W.side;
      if (d < -0.75 || d > 0.2) continue;
      const y = n.y + 0.5;
      if (y < W.y0 - 0.5 || y > W.y1 + 0.3) continue;
      const a = W.axis === 'z' ? n.pos.x : n.pos.z;
      const bay = W.bays.find((b) => a >= b.a0 - 0.2 && a < b.a1 + 0.2 && b.intact);
      if (!bay) continue;
      T.breakBay(S, W, bay, true);
      D.sfx('breakGlass', { vol: 0.9 });
      stats.windows++; D.count('personWindow');
      if (!F.wall) wallSlam(F, S, null, '창문꽝!');
      return;
    }
  }
  // 벽꽝! / 책상꽝!: one extra 멘탈, a bounce back, a bonus line
  function wallSlam(F, S, rec = null, text = null) {
    const n = F.n;
    F.wall = true;
    const desk = !!rec || nearDesk(S, n);
    const id = desk ? 'desk' : 'wall';
    if (!n.koAfter && !n.limp) {
      n.mental = Math.max(0, n.mental - 1);
      if (n.mental <= 0) { n.koAfter = true; n.koFace = false; n.char.setFace('shock'); }
    }
    n.vel.x *= -0.3; n.vel.z *= -0.3; n.vel.y = Math.min(n.vel.y, 1.2);
    const p = _w.set(n.pos.x, n.y + 0.9, n.pos.z);
    D.fx.impact(p, 1.6, !D.isCalm()); D.fx.sparks(p, 10, 4, F.dir);
    D.sfx('wallSlam', { vol: 0.9, pitch: desk ? 1.1 : 0.95 });
    D.hitStop('crash'); D.shake(0.6); D.camKick(F.dir, 0.12); D.vibrate(50);
    if (G.canDamage) {
      const m = MOVES[id];
      D.addMoney(m.pay, _v.set(n.pos.x, n.y + 1.9, n.pos.z), false, true, text || (desk ? '책상꽝!' : '벽꽝!'));
      D.addItem(m.label, m.pay, true);
      D.bumpCombo();
    }
    if (desk) stats.desks++; else stats.walls++;
    D.count(desk ? 'deskSlam' : 'wallSlam'); D.emit('wallSlam');
    D.alarmAt(n.pos, 7);
  }
  function nearDesk(S, n) {
    for (const r of S.phys.records) {
      if (r.removed || !D.flippable(r)) continue;
      const p = r.body.position, ext = Math.max(r.hx, r.hz) + 0.5;
      if (Math.abs(p.x - n.pos.x) < ext && Math.abs(p.z - n.pos.z) < ext) return true;
    }
    return false;
  }
  function endFlight(F) {
    if (F.pins >= 2 && G.canDamage && F.S === G.S) {
      stats.strikes++; D.count('strike');
      D.ui.banner('스트라이크!', `${F.pins}명 한꺼번에`, 1200);
      D.sfx('strike', { vol: 0.85 });
      D.addMoney(F.pins * 4000, null, true); D.addItem('사람 볼링 스트라이크', F.pins * 4000, true);
    }
  }

  // ---------------------------------------------------------------- hints / anim / debug
  function playerAnim() {
    if (!g) return null;
    if (g.mode === 'swing') return 'giantSwing';
    if (g.mode === 'slam') return 'liftOver';
    return 'grab';
  }
  // the context prompt while holding someone ("Z 던지기 · X 메치기 · E 놓기")
  function hint() {
    if (!g || g.mode !== 'hold') return null;
    const mv = D.isMoving();
    if (D.TOUCH) return { key: '잡았다', text: (mv ? '돌리기' : '던지기') + ' · 메치기 · 내려찍기 · 놓기' };
    return { key: 'Z', text: (mv ? '돌려 던지기' : '던지기') + ' · X 메치기 · SPACE 내려찍기 · E 놓기' };
  }
  // touch buttons while holding someone (null = back to 때리기 / 발차기 / 행동 / 점프)
  function labels() {
    if (!g) return null;
    return { attack: D.isMoving() ? '돌리기' : '던지기', kick: '메치기', interact: '놓기', jump: '내려찍기' };
  }
  function reset() { g = null; flyers.length = 0; }
  function state() {
    return {
      holding: !!g, mode: g ? g.mode : null, t: g ? +g.t.toFixed(2) : 0, len: g ? +g.len.toFixed(2) : 0,
      who: g && G.S ? G.S.npcs.indexOf(g.n) : -1, flyers: flyers.length, stats: Object.assign({}, stats),
    };
  }
  return {
    candidate, grab, attack, jump, release, drop, update, playerAnim, hint, labels, reset, state, canGrab,
    holding: () => !!g,
    // no walking while flipping / spinning / heaving someone; slower while dragging them about
    locked: () => !!g && g.mode !== 'hold' && g.mode !== 'slam',
    speedMul: () => (g ? (g.mode === 'hold' ? 0.58 : g.mode === 'slam' ? 0.4 : 0) : 1),
    held: () => (g ? g.n : null),
  };
}
