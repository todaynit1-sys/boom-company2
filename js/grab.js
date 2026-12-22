// 회사 뿌개기 — 잡기 · 던지기 (grab moves). 난동 중에 사람 앞(2 m 안)에서 E / 행동 = 멱살 잡기 (멀면 휙 미끄러져 붙는다),
// 바닥에 뻗은 사람(깨꼬닥 · 넘어진 사람)도 집어 올린다. 잡은 채로:
//   때리기(Z · 클릭) 톡        = 던지기: 앞으로 휙 — 날아간 사람이 다른 사람을 볼링처럼 쓰러뜨리고, 부딪힌 물건을 부순다
//   Z 꾹(0.35초) · 이동하며 Z  = 빙빙 돌려 던지기: 세 바퀴 돌리며 주변을 쓸고 멀리 던진다 (터치: 돌리기 버튼)
//   발차기(X · 우클릭)         = 메치기: 어깨 너머로 넘겨 그 자리에 쾅 (작은 충격파)
//   점프(SPACE)                = 내려찍기: 머리 위로 들고 뛰어올랐다가 바닥에 쾅 (큰 충격파)
//   E / 행동 한 번 더           = 놓기
// 잡힌 사람은 ~4초 버둥대다 빠져나간다 (중간보스는 더 빨리, 보스도 최소 2초, 어려움은 더 빨리). 보스는 어지러울 때(딱! 막기 뒤)
// 또는 멘탈이 50% 이하로 떨어졌을 때만 잡힌다. 깨꼬닥한 사람은 버둥대지 않고, 던져도 멘탈 피해 · 기술 보너스 없이 볼링 · 물건 부수기만.
// 날아간 사람이 벽 · 책상에 박히면 '벽꽝!' · '책상꽝!' 보너스 + 멘탈 한 칸 더,
// 유리창 쪽으로 날아가면 유리를 깨고 창밖으로 휘익 (main.js npcOutCheck → npc.js 'out': 하늘에서 반짝 ✨, 몇 초 뒤 어질어질
// 돌아온다 — 기절로 계산). 보스 · 중간보스도 잡아서 던졌을 때만 나간다. 장면 중 · 대본 인물은 예전처럼 유리만 깨지고 안에 남는다.
// 만화식 슬랩스틱: 아무도 진짜로 다치지 않는다 (깨꼬닥 → 몇 초 뒤 일어나 비틀비틀 퇴장).
import * as THREE from 'three';
import { collideCircle } from './nav.js';
import { D as diffNow } from './diff.js';
import * as LN from './lines.js';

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
const HOLD = { base: 4, mid: 0.6, boss: 0.5, angry: 0.85, bossMin: 2 };
const REACH = 2.0;    // 잡기 거리 (m): 이보다 가까우면 E 안내가 뜬다 (0.9 m 넘으면 잡는 순간 짧게 미끄러져 붙는다)
const CHARGE = 0.35;  // Z 꾹 누르기 → 빙빙 돌리기 (초)
const KO_HOLD = 99;   // 깨꼬닥한 사람: 버둥대지 않는다 (E 로 내려놓거나 던질 때까지)
// 말풍선: lines.js (grabbed · bossGrab · swung · thrown · freed · fighterFree · struggle · bossStruggle — 테마별)
// 잡을 수 있는 상태 (서 있거나 걷거나 싸우는 중, 넘어져 누운 중; 날아가는 · 일어나는(wake) · 퇴장 중은 안 됨)
// 깨꼬닥(ko · 멈춰 가는 축 늘어진 몸)은 koBody() 로 따로
const GRABBABLE = new Set(['idle', 'walk', 'flee', 'shock', 'cower', 'stumble', 'dizzy', 'ready', 'fight', 'windup', 'swing', 'recover', 'stun', 'taunt', 'down', 'slide']);
const koBody = (n) => n.state === 'ko' || (n.state === 'slide' && (n.koAfter || n.limp));

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _f = new THREE.Vector3();

export function createGrab(D) {
  // D: { G, P, fx, sfx, ui, TOUCH, fight, hitPerson, hitRec, addMoney, addItem, bumpCombo, count, emit, shake, hitStop,
  //      camKick, fovPunch, slowMo, vibrate, isCalm, npcCtx, keepNpcIn, toys, alarmAt, placePlayer, isMoving, flippable, report }
  const { G, P } = D;
  let g = null; // { n, S, mode: 'hold' | 'throw' | 'suplex' | 'swing' | 'slam', t, len, … }
  const flyers = []; // thrown people being watched (props, pins, walls)
  const stats = { koGrabs: 0, koThrows: 0, chargeSwings: 0, grabs: 0, throws: 0, suplex: 0, swing: 0, slam: 0, free: 0, letGo: 0, walls: 0, desks: 0, pins: 0, props: 0, windows: 0, strikes: 0 };
  let tipShown = false;

  const fwd = (out = _f) => out.set(Math.sin(P.yaw), 0, Math.cos(P.yaw));
  const isBoss = (n) => (n.fighter && n.fighter.rank === 'boss') || (!n.fighter && n.vip);
  // 보스: 어지러울 때(딱! 막기 뒤 stun · 한 대 남은 dizzy) 또는 멘탈 50% 이하
  function bossOpen(n) { return n.state === 'stun' || n.state === 'dizzy' || n.mental <= Math.max(2, Math.ceil(n.mentalMax * 0.5)); }
  function canGrab(n) {
    if (!n || n.gone || n.role === 'walker') return false;
    if (D.spinMode && D.spinMode()) return D.only() === n && GRABBABLE.has(n.state); // (번외 멀리 던지기: 원 앞에 나온 사람만)
    if (koBody(n)) return true; // 바닥에 뻗은 사람은 누구든 (보스도) 집어 올린다
    if (n.isKo || !GRABBABLE.has(n.state)) return false;
    if (n.state === 'air' || n.y > 0.5) return false;
    if (isBoss(n) && !bossOpen(n)) return false;
    return true;
  }
  // where the hands go: the chest of a body on the floor, the feet of someone standing
  function grabPoint(n) { if (koBody(n) || n.lying) { n.anchors(); return n.chest; } return n.pos; }

  // ---------------------------------------------------------------- E 잡기 후보 (main.js rampageCandidate 가 점수 비교)
  function candidate(f) {
    const S = G.S;
    if (!S || g || !G.canDamage || P.y > 0.3) return null;
    let best = null, bs = 1e9, locked = null, lbs = 1e9;
    for (const n of S.npcs) {
      if (n.gone || n.role === 'walker' || n.state === 'air' || n.state === 'wake' || n.state === 'carried') continue;
      const q = grabPoint(n);
      const dx = q.x - P.pos.x, dz = q.z - P.pos.z, d = Math.hypot(dx, dz);
      if (d > REACH) continue;
      const a = d > 0.01 ? Math.acos(clamp((dx * f.x + dz * f.z) / d, -1, 1)) : 0;
      // close by: almost any side; farther: roughly in front (a wide cone, narrowing a little with the distance)
      if (d > 0.9 && a > (d < 1.5 ? 1.35 : 1.05)) continue;
      const s = d + a * 0.6;
      if (!canGrab(n)) { if (isBoss(n) && GRABBABLE.has(n.state) && s < lbs) { lbs = s; locked = n; } continue; }
      if (s < bs) { bs = s; best = n; }
    }
    if (!best) {
      // the boss right in front but not open yet: a hint (no action)
      if (locked && lbs < 1.2 && G.rtime - (G._bossGrabHint || -99) > 6) { G._bossGrabHint = G.rtime; D.ui.toast('보스는 어지러울 때 잡을 수 있어요 (딱! 막기)', 1800); }
      return null;
    }
    const n = best, q = grabPoint(n), low = koBody(n) || n.lying;
    return { id: 'grab' + n.id, pos: new THREE.Vector3(q.x, 0, q.z), h: (low ? 0.9 : 1.95) * n.sc, obj: null, text: '잡기', hold: 0, range: 99, score: bs, npc: n, onDone: () => grab(n) };
  }

  // ---------------------------------------------------------------- grab hold
  function grab(n) {
    if (g || !canGrab(n) || !G.S) return false;
    const ko = koBody(n);
    const q = grabPoint(n), qx = q.x, qz = q.z;
    n.standUp(true);
    n.path = null; n.onArrive = null; n.char.lookAt(null);
    n.state = 'grabbed'; n.t = 0; n.panicked = true; n.starsOn = false; n.ghostOn = false; n.trip_ = false; n.hopV = 0;
    n.vel.set(0, 0, 0); n.group.rotation.set(0, n.yaw, 0);
    if (ko) {
      // out cold: hangs limp, no struggle, no bubble
      n.char.setAnim('fall'); n.char.setFace('ko');
    } else {
      n.char.setAnim('grabbed'); n.char.setFace(isBoss(n) ? 'shock' : 'scared');
      LN.say(n, isBoss(n) ? 'bossGrab' : 'grabbed', 1.6, G.rtime);
    }
    const d = diffNow(), rank = n.fighter && n.fighter.rank;
    const k = clamp(Math.pow(d.windupMul || 1, 0.8), 0.6, 1.3);
    let len = HOLD.base * k * (rank === 'boss' ? HOLD.boss : rank === 'mid' ? HOLD.mid : rank === 'angry' ? HOLD.angry : 1);
    if (rank === 'boss' || isBoss(n)) len = Math.max(HOLD.bossMin, len);
    if (ko || (D.spinMode && D.spinMode())) len = KO_HOLD;
    g = { n, S: G.S, mode: 'hold', t: 0, len, ko, swept: new Set(), aim: 0, spun: 0, half: 0, wasAir: false, said: false, charge: null, dash: null };
    P.yaw = Math.atan2(qx - P.pos.x, qz - P.pos.z);
    // a little out of reach: a quick slide up to them (a short dash, not a teleport); they wait there meanwhile
    const dist = Math.hypot(qx - P.pos.x, qz - P.pos.z);
    if (dist > 0.9) {
      const ux = (qx - P.pos.x) / dist, uz = (qz - P.pos.z) / dist, stop = dist - 0.6;
      g.dash = { t: 0, len: clamp(stop / 9, 0.07, 0.17), x0: P.pos.x, z0: P.pos.z, x1: P.pos.x + ux * stop, z1: P.pos.z + uz * stop };
      if (ko) { n.pos.set(qx, 0, qz); n.yaw = P.yaw + PI; } // (picked up by the middle)
      P.vel.set(0, 0, 0);
      D.sfx('whooshKick', { vol: 0.4, pitch: 1.3 });
    }
    P.char.playOnce('take');
    D.sfx('grab', { vol: 0.8 });
    D.hitStop(0.035); D.shake(0.18); D.vibrate(25);
    D.alarmAt(P.pos, 5);
    stats.grabs++; if (ko) stats.koGrabs++; D.count('grab'); D.emit('grab');
    if (!tipShown && !(D.spinMode && D.spinMode())) {
      tipShown = true;
      D.ui.toast(D.TOUCH ? '잡았다! 던지기 · 돌리기 버튼 = 빙빙 · 점프 = 내려찍기' : '잡았다! Z 톡 = 던지기 · Z 꾹 = 빙빙 돌리기 · SPACE = 내려찍기', 2600);
    }
    if (g.dash) dashStep(0); else place(0);
    return true;
  }
  // the slide-in: the player glides up to the person (walls still stop the player), then the hold starts
  function dashStep(dt) {
    const Dh = g.dash, n = g.n, S = G.S;
    Dh.t += dt;
    const u = clamp(Dh.t / Dh.len, 0, 1), e = 1 - (1 - u) * (1 - u);
    P.pos.x = Dh.x0 + (Dh.x1 - Dh.x0) * e; P.pos.z = Dh.z0 + (Dh.z1 - Dh.z0) * e;
    P.vel.set(0, 0, 0);
    if (S) collideCircle(P.pos, P.r || 0.3, S.lists, P.y);
    D.placePlayer();
    // they freeze where they stand (a startled hop), facing the player
    n.y = 0.04; n.yaw = Math.atan2(P.pos.x - n.pos.x, P.pos.z - n.pos.z); n.place();
    if (u >= 1) { g.dash = null; place(0); }
  }
  // hold pose: the person dangles in front of the player at chest height, feet off the floor, kicking
  // (a knocked-out one hangs limp: no kicking, no wobble)
  function place(dt) {
    const n = g.n, f = fwd();
    const k = g.ko ? 0 : clamp(g.t / Math.max(0.1, g.len), 0, 1); // struggle grows toward the escape
    const wob = g.ko ? Math.sin(G.rtime * 3) * 0.01 : Math.sin(G.rtime * (24 + k * 16)) * (0.015 + k * 0.05);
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
  // Z / 클릭: 톡 = 던지기, 꾹(CHARGE 초) = 빙빙 돌리기 (decided in update() on the release / the time),
  // moving + Z or kind 'swing' (터치 돌리기 버튼) = 빙빙 돌리기 right away, X = 메치기
  function attack(kind, moving) {
    if (!g || g.mode !== 'hold' || !G.canDamage) return;
    if (g.dash) { g.dash.t = g.dash.len; dashStep(0); } // (pressed mid slide-in: finish it first)
    if (D.spinMode && D.spinMode()) { if (kind !== 'kick') startSpin(); return; }
    if (kind === 'kick') return startSuplex();
    if (kind === 'swing' || moving) return startSwing();
    if (g.charge == null) g.charge = 0;
  }
  function startThrow() {
    // 던지기: a short heave, the person leaves on the swing of the arms
    g.mode = 'throw'; g.t = 0; g.charge = null;
    P.char.playOnce('heave');
    D.sfx('whooshKick', { vol: 0.6, pitch: 0.75 });
    P.attackT = 0.4;
  }
  function koFace(n, face) { n.char.setFace(g && g.ko ? 'ko' : face); }
  function startSuplex() {
    g.mode = 'suplex'; g.t = 0; g.charge = null;
    g.n.char.setAnim('fall'); koFace(g.n, 'shock');
    P.char.playOnce('suplex');
    D.sfx('whooshKick', { vol: 0.65, pitch: 0.65 });
    P.attackT = 0.6;
  }
  // 번외 멀리 던지기: 누르고 있는 동안 점점 빨리 돌고, 놓는 순간 그 방향 · 그 힘으로 날아간다 (계산은 bonus.js onRelease)
  function startSpin() {
    g.mode = 'spin'; g.t = 0; g.half = 0; g.charge = null; g.ang = 0; g.aim = P.yaw;
    g.n.char.setAnim('fall'); g.n.char.setFace('shock');
    LN.say(g.n, 'swung', 1.6, G.rtime);
    D.sfx('spin', { vol: 0.6 });
  }
  function spinTick(dt) {
    const n = g.n, k = clamp(g.t / D.spinFull, 0, 1);
    g.ang += (5 + 6.5 * k) * dt;
    P.yaw = g.aim + g.ang; D.placePlayer();
    const ff = fwd();
    n.pos.set(P.pos.x + ff.x * 0.38, 0, P.pos.z + ff.z * 0.38);
    n.y = P.y + 0.8 + k * 0.2 + Math.sin(g.ang * 2) * 0.05;
    n.yaw = P.yaw; n.group.rotation.x = PI / 2 - 0.12; n.group.rotation.z = 0; n.place();
    const half = Math.floor(g.ang / PI);
    if (half !== g.half) {
      g.half = half; D.sfx('whooshKick', { vol: 0.3 + k * 0.5, pitch: 0.7 + k * 0.6 });
      if (k > 0.4) { D.fx.dustRing(_v.set(P.pos.x, 0, P.pos.z), 0.7 + k * 0.6, 6); D.shake(0.12 + k * 0.12); }
      if (k >= 1) P.char.setFace('dizzy');
    }
    D.onSpin(k, g.t);
    const slip = g.t > D.spinSlip;
    if (!slip && (g.t < 0.12 || D.attackHeld())) return;
    const t = g.t; g = null;
    P.yaw = Math.atan2(Math.sin(P.yaw), Math.cos(P.yaw));
    n.group.rotation.x = 0; n.group.rotation.z = 0;
    stats.swing++;
    D.onRelease(n, t, k, slip);
  }
  function startSwing() {
    g.mode = 'swing'; g.t = 0; g.aim = P.yaw; g.half = 0; g.swept.clear(); g.charge = null;
    g.n.char.setAnim('fall'); koFace(g.n, 'shock');
    if (!g.ko) LN.say(g.n, 'swung', 1.4, G.rtime);
    D.sfx('spin', { vol: 0.6 });
    P.attackT = 1.3;
  }
  // SPACE: 내려찍기 (lift overhead, hop, slam)
  function jump() {
    if (!g || g.mode !== 'hold' || !P.onGround || !G.canDamage || (D.spinMode && D.spinMode())) return false;
    if (g.dash) { g.dash.t = g.dash.len; dashStep(0); }
    g.mode = 'slam'; g.t = 0; g.charge = null;
    g.n.char.setAnim('fall'); koFace(g.n, 'shock');
    P.vy = 5.2; P.onGround = false;
    P.char.playOnce('jump');
    D.sfx('jump', { vol: 0.5, pitch: 0.8 }); D.sfx('whooshKick', { vol: 0.5, pitch: 0.6 });
    P.attackT = 0.75;
    return true;
  }
  // E 한 번 더: 놓기 (they stumble off and run)
  function release() { if (D.spinMode && D.spinMode()) return; if (g && g.mode === 'hold') { stats.letGo++; letGo(false); } }
  // a blow on the player / a scene / anything else: they drop out of the hold
  function drop() { if (g) letGo(false, true); }
  function letGo(escaped, quiet = false) {
    const n = g.n, f = fwd(_w).clone(), ko = g.ko;
    g = null;
    if (!n || n.gone || n.state !== 'grabbed') return;
    n.group.rotation.x = 0; n.group.rotation.z = 0;
    if (ko) {
      // out cold: laid back down in front (lands, slides a hair, back to 깨꼬닥 — the KO clock starts over)
      n.throwLimp(P.pos.x + f.x * 0.45, P.y + 0.5, P.pos.z + f.z * 0.45, f.x * 0.5, 0.5, f.z * 0.5, P.yaw + PI / 2);
      D.keepNpcIn(n.pos, n.r);
      if (!quiet) D.sfx('drop', { vol: 0.35, pitch: 0.7 });
      return;
    }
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
      LN.say(n, n.fighter ? 'fighterFree' : 'freed', 1.4, G.rtime);
      n.char.setFace(n.fighter ? 'rage' : 'scared');
      if (n.fighter) n.cool = 0.35;
      D.sfx('struggle', { vol: 0.7, pitch: 1.1 }); D.shake(0.2);
      stats.free++; D.count('grabFree');
    } else if (!quiet) D.sfx('drop', { vol: 0.35, pitch: 0.8 });
  }

  // ---------------------------------------------------------------- release into a flight (throw / swing) or a slam
  function fling(kind, dir, power, dmg, o = {}) {
    const n = g.n, S = g.S, ko = g.ko;
    g = null;
    n.group.rotation.x = 0; n.group.rotation.z = 0;
    n._flungAt = G.rtime; // (잡아서 던진 사람: 보스도 창밖으로 나갈 수 있다 — main.js outOk)
    if (ko) {
      // a knocked-out body: flies limp (no 멘탈 to lose — the fun is the bowling and the broken props)
      const h = 1.6 + power * 3.3, vy = 2.6 + power * 0.6;
      n.throwLimp(n.pos.x, n.y, n.pos.z, dir.x * h, vy, dir.z * h, Math.atan2(dir.x, dir.z) + PI / 2);
      D.keepNpcIn(n.pos, n.r);
      if (o.flyer !== false) flyers.push({ n, S, t: 0, dir: dir.clone(), pins: 0, hit: new Set(), wall: false, lp: n.pos.clone(), lv: n.vel.clone(), dt: 0, kind: o.move, ko: true });
      return 3;
    }
    n.state = 'idle'; n.t = 1; // (hit() leaves "already flying" alone; a plain state lets the blow land)
    const r = D.hitPerson(n, dir, kind, { power, dmg, direct: true });
    if (!r) { n.state = 'idle'; n.char.setAnim('idle'); return 0; }
    // 던져져 날아가는 중 (아직 버티는 사람): 맞은 말 대신 날아가는 말을 가끔 (말풍선 수는 그대로 — 같은 사람의 말을 바꿈)
    if (r === 1 && n.state === 'air' && (kind === 'grabThrow' || kind === 'swing')) LN.say(n, 'thrown', 1.4, G.rtime, 0.6);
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
    const n = g.n, f = fwd().clone(), ko = g.ko;
    n.pos.set(P.pos.x + f.x * 0.75, 0, P.pos.z + f.z * 0.75); n.y = P.y + 0.55;
    D.keepNpcIn(n.pos, n.r);
    fling('grabThrow', f, 1.55, 2, { move: 'throw' });
    D.sfx('whooshKick', { vol: 0.85, pitch: 0.85 });
    D.camKick(f, 0.12); D.shake(0.35);
    stats.throws++; if (ko) stats.koThrows++; D.count('throwLive'); D.emit('throwLive');
    if (!ko) payMove('throw', _v.set(n.pos.x, n.y + 1.6, n.pos.z));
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
    const f = fwd(), ko = g.ko;
    switch (g.mode) {
      case 'hold': {
        if (g.dash) { dashStep(rdt); break; }
        // Z held: 톡 (let go before CHARGE) = 던지기, 꾹 = 빙빙 돌리기
        if (g.charge != null) {
          g.charge += rdt;
          if (g.charge >= CHARGE) { stats.chargeSwings++; startSwing(); break; }
          if (!(D.attackHeld && D.attackHeld())) { startThrow(); break; }
        }
        place(gdt);
        if (!ko && !g.said && g.t > g.len - 0.7) { g.said = true; LN.say(n, isBoss(n) ? 'bossStruggle' : 'struggle', 0.8, G.rtime); D.sfx('struggle', { vol: 0.5 }); }
        if (g.t >= g.len) letGo(!ko);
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
          if (!ko) payMove('suplex', _v.set(P.pos.x - f.x * 0.85, 1.6, P.pos.z - f.z * 0.85));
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
          if (!ko) payMove('swing', _v.set(n.pos.x, n.y + 1.4, n.pos.z));
        }
        break;
      }
      case 'spin': spinTick(gdt); break;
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
          if (!ko) payMove('slam', _v.set(P.pos.x + f.x * 0.7, 1.8, P.pos.z + f.z * 0.7));
        }
        break;
      }
    }
  }
  // the swung body sweeps people (they fly) and props (they get batted) once each
  function sweep(ff, held, u) {
    const S = G.S; if (!S || u < 0.12) return;
    const L = 2.35 * held.sc; // (a bit past the feet: the swing reaches a good arm's length)
    const tg = new THREE.Vector3(ff.z, 0, -ff.x); // the way the far end moves (yaw grows → clockwise from above)
    for (const m of S.npcs) {
      if (m === held || g.swept.has(m) || m.gone || !m.targetable || m.state === 'air') continue;
      const dx = m.pos.x - P.pos.x, dz = m.pos.z - P.pos.z, along = dx * ff.x + dz * ff.z;
      if (along < 0.2 || along > L + 0.2) continue;
      const lat = Math.abs(dx * ff.z - dz * ff.x);
      if (lat > m.r + 0.45) continue;
      g.swept.add(m);
      const dir = new THREE.Vector3(tg.x * 0.8 + ff.x * 0.6, 0, tg.z * 0.8 + ff.z * 0.6).normalize();
      D.hitPerson(m, dir, 'domino', { power: 1.1 + u * 0.3, dmg: 2 });
      D.sfx('bonk', { vol: 0.5, pitch: rnd(0.9, 1.1) });
      stats.pins++; D.count('swingHit');
      g.nSwept = (g.nSwept || 0) + 1; if (D.onSweep) D.onSweep(g.nSwept);
    }
    for (const r of S.phys.records) {
      if (r.removed || r.held || r.riding || r.out || g.swept.has(r)) continue;
      const p = r.body.position;
      if (p.y > 1.8 || p.y < 0.05 - r.hy) continue;
      const dx = p.x - P.pos.x, dz = p.z - P.pos.z, along = dx * ff.x + dz * ff.z;
      const ext = Math.min(0.6, Math.max(r.hx, r.hz));
      if (along < 0.2 - ext || along > L + ext) continue;
      if (Math.abs(dx * ff.z - dz * ff.x) > 0.45 + ext) continue;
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
          if (dx * dx + dz * dz > (0.42 + ext) * (0.42 + ext)) continue;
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
          const dx = b.pos.x - n.pos.x, dz = b.pos.z - n.pos.z, rr = n.r + b.r + 0.32;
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
        // window panes: the glass goes — and the person with it (창밖으로, main.js npcOutCheck), or stays inside when they may not leave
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
      const out = !!(D.outOk && D.outOk(n));
      T.breakBay(S, W, bay, { dir: F.dir, big: true });
      stats.windows++; D.count('personWindow');
      if (out) return; // (사람도 그대로 창밖으로 — npc.js 'air' 의 outCheck 가 바로 다음에 데려간다)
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
    if (G.canDamage && !F.ko) { // (a knocked-out body thrown again: the crash, no bonus)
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
    if (g.mode === 'swing' || g.mode === 'spin') return 'giantSwing';
    if (g.mode === 'slam') return 'liftOver';
    return 'grab';
  }
  // the context prompt while holding someone ("Z 던지기 · Z 꾹 돌리기 · X 메치기 · SPACE 내려찍기 · E 놓기")
  function hint() {
    if (!g || g.mode !== 'hold') return null;
    if (D.spinMode && D.spinMode()) return { key: D.TOUCH ? '돌리기' : 'Z', text: '꾹 눌러 돌리고, 놓으면 던지기' };
    const mv = D.isMoving();
    if (D.TOUCH) return { key: '잡았다', text: '던지기 · 돌리기 · 메치기 · 내려찍기 · 놓기' };
    if (g.charge != null) return { key: 'Z', text: '꾹… 빙빙 돌리기!' };
    return { key: 'Z', text: (mv ? '돌려 던지기' : '던지기 · Z 꾹 돌리기') + ' · X 메치기 · SPACE 내려찍기 · E 놓기' };
  }
  // touch buttons while holding someone (null = back to 때리기 / 발차기 / 행동 / 점프 / 막기);
  // 막기 is no use while holding, so that button becomes 돌리기 the whole time
  function labels() {
    if (!g || (D.spinMode && D.spinMode())) return null;
    return { attack: D.isMoving() ? '돌리기' : '던지기', kick: '메치기', interact: '놓기', jump: '내려찍기', guard: '돌리기' };
  }
  function reset() { g = null; flyers.length = 0; }
  function state() {
    return {
      holding: !!g, mode: g ? g.mode : null, t: g ? +g.t.toFixed(2) : 0, len: g ? +g.len.toFixed(2) : 0, ko: g ? !!g.ko : false,
      dash: !!(g && g.dash), charge: g && g.charge != null ? +g.charge.toFixed(2) : null,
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
