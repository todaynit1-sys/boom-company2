// 회사 뿌개기 — shared toys. Everything here works on any floor that places the matching props; floors never
// call into this file directly. Triggered from main.js through: candidate() (E prompts), attack()/special()
// (consumed when riding or holding a weapon), update(dt) (rides, spray, rain, windows, out-throws),
// afterHit(rec) / onDestroy(rec) (staged cars, safes, tanks, drums, balloons, hanging things).
//
//   ride        chair / cart (E 타기 → WASD rolls fast, ramming damages + counts 'ram'), forklift (attack raises /
//               lowers the fork, lifts and tips cars → 'lift')
//   weapons     hold:true props (+ extinguisher): E 들기. megaphone → attack/Q shout ('shout'), tambourine jingles
//               ('weapon'), trophy / bottle clubs, extinguisher → hold attack to spray, get pushed, fly ('fly')
//   alarmBell   E 비상벨 누르기 (or break it) → every sprinkler on the floor rains, puddles, people flee ('alarm')
//   car         hp thresholds → set(1..4): glass, dents, wheel off, wreck ('carStage' n = stage)
//   ceoSafe / aquarium / sojuFridge / watertank / balloon / drum / gate / barrierGate: break states + effects
//   windows     ctx.window() panes crack (punch, slow hit), then shatter (kick, thrown thing, flying person; special /
//               big blast → a whole row in turn); anything past an out-zone falls away → distant crash + money ('out').
//               People flung through a broken pane fly out too (main.js flyPersonOut → npc.js state 'out')
import * as THREE from 'three';
import { posterPieces, ADS } from './art/ads.js';

const PI = Math.PI;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const rnd = (a, b) => a + Math.random() * (b - a);
function wrapA(a) { while (a > PI) a -= 2 * PI; while (a < -PI) a += 2 * PI; return a; }

export const RIDE = {
  chair: { label: '바퀴의자', speed: 6.4, accel: 2.6, r: 0.42, y: 0, anim: 'sit', ram: 1, back: 0.04, yawOff: 0, seatBack: 0 },
  cart: { label: '택배 카트', speed: 7.0, accel: 2.4, r: 0.52, y: 0.19, anim: 'rageIdle', ram: 1.3, back: -0.15, yawOff: -PI / 2, seatBack: 0 },
  forklift: { label: '지게차', speed: 3.8, accel: 1.8, r: 0.9, y: 0.42, anim: 'sit', ram: 2.4, back: -0.35, yawOff: 0, seatBack: 0, steer: true },
  // 회사 앞 거리
  scooter: { label: '배달 스쿠터', speed: 8.2, accel: 2.4, r: 0.55, y: 0.34, anim: 'sit', ram: 1.5, back: -0.28, yawOff: 0, seatBack: 0 },
  kickboard: { label: '공유 킥보드', speed: 7.4, accel: 2.6, r: 0.4, y: 0.16, anim: 'rageIdle', ram: 1.0, back: -0.05, yawOff: 0, seatBack: 0 },
};
// held weapon behaviour by prop type
export const WEAPON = { megaphone: 'shout', tambourine: 'jingle', trophy: 'club', bottle: 'bottle', beerMug: 'bottle', extinguisher: 'spray' };
const WEAPON_TEXT = { shout: '소리치기', jingle: '흔들기', club: '휘두르기', bottle: '휘두르기', spray: '뿌리기(누르고 있기)' };
const CAR_HP = { normal: 18, boss: 26 };
const SPRAY_MAX = 7; // seconds of extinguisher
const GOLD = { geo: null, mat: null }; // 금고 금괴 (공유)
const MIRROR_M = new Map(); // 차 거울 조각 재질 (색마다 하나)

export function createToys(api) {
  const { G, P, fx, sfx, after, ui } = api;
  const T = {
    ride: null,        // { rec, kind, spec, vel: Vector3, yaw, fork, forkWant, carried, carry, cool: Map }
    spray: 0, sprayT: 0, flew: false, shoutCool: 0, swingCool: 0, sprayV: V(), sprayY: 0,
  };
  const _v = V(), _w = V(), _q = new THREE.Quaternion(), _e = new THREE.Euler();

  // ------------------------------------------------------------- per floor setup (once, lazily)
  function prep(S) {
    if (S.toy) return S.toy;
    const st = S.toy = { alarmT: 0, bellT: 0, rainT: 0, rainAcc: 0, puddles: null, puddleK: 0, alarmed: false };
    for (const r of S.phys.records) {
      if (r.type === 'car') { r.hpMax = r.hp = r.prop.name === '사장님 차' ? CAR_HP.boss : CAR_HP.normal; }
      if (r.type === 'balloon' || r.prop.floats) r.hpMax = r.hp = 1;
    }
    return st;
  }
  function setState(rec, s) {
    if (!rec.prop.set) return;
    if (rec.inst) rec.inst(rec); // leave the instanced batch before moving inner parts
    try { rec.prop.set(s); } catch (e) { api.report(e); }
  }
  const recPos = (r, out = V()) => out.set(r.body.position.x, r.body.position.y, r.body.position.z);
  const fwd = () => V(Math.sin(P.yaw), 0, Math.cos(P.yaw));

  // ------------------------------------------------------------- E prompts
  function candidate() {
    const S = G.S; if (!S) return null;
    prep(S);
    if (T.ride) {
      const k = T.ride.kind;
      return { id: 'ride-off', pos: P.pos.clone(), h: 2.1, obj: null, text: '내리기', hold: 0, range: 99, onDone: () => dismount() };
    }
    if (P.held || P.carry) return null;
    const f = fwd();
    let best = null, bs = 1e9;
    for (const r of S.phys.records) {
      if (r.removed || r.held || r.destroyed && r.type !== 'forklift') continue;
      const kind = RIDE[r.type] ? 'ride' : r.type === 'alarmBell' && !S.toy.alarmed ? 'alarm' : null;
      if (!kind) continue;
      const p = r.body.position;
      if (kind === 'ride' && (r.flipped || api.upright(r) < 0.85)) continue;
      const dx = p.x - P.pos.x, dz = p.z - P.pos.z, d = Math.hypot(dx, dz);
      const reach = (kind === 'alarm' ? 1.5 : 0.9) + Math.min(0.9, Math.max(r.hx, r.hz) * 0.75);
      if (d > reach) continue;
      const a = d > 0.01 ? Math.acos(clamp((dx * f.x + dz * f.z) / d, -1, 1)) : 0;
      if (a > 1.2 && d > 0.7) continue;
      // rides must be in front of you (standing on a chair at a desk still flips the desk)
      if (kind === 'ride' && (d < 0.3 || a > 1.0)) continue;
      const s = d + a * 0.8 + (kind === 'ride' ? 0.5 : -0.15);
      if (s < bs) { bs = s; best = { r, kind }; }
    }
    if (!best) return null;
    const r = best.r;
    if (best.kind === 'alarm') return { id: 'alarm' + r.id, rec: r, score: bs, pos: V(r.body.position.x, 0, r.body.position.z), h: r.body.position.y + 0.35, obj: r.group, text: '비상벨 누르기', hold: 0.3, range: 99, onDone: () => triggerAlarm(r) };
    return { id: 'ride' + r.id, rec: r, toy: true, score: bs, pos: V(r.body.position.x, 0, r.body.position.z), h: r.body.position.y + r.hy + 0.5, obj: r.group, text: RIDE[r.type].label + ' 타기', hold: 0, range: 99, onDone: () => mount(r) };
  }
  // label for the "throw / use" prompt while holding something
  function heldText() { const w = P.held && WEAPON[P.held.type]; return w ? WEAPON_TEXT[w] : null; }
  const isWeapon = (rec) => !!(rec && WEAPON[rec.type]);

  // ------------------------------------------------------------- rides
  function mount(rec) {
    const S = G.S, spec = RIDE[rec.type];
    if (!spec || T.ride) return;
    api.unseat && api.unseat();
    rec.riding = true; rec.solid = false; rec.kicked = true;
    S.phys.setKinematic(rec, true);
    rec.body.allowSleep = false;
    // stand where the vehicle is, face its forward
    const q = rec.body.quaternion;
    const yawR = Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y));
    const yaw = wrapA(yawR - spec.yawOff);
    T.ride = { rec, kind: rec.type, spec, vel: V(), yaw, fork: 0, forkWant: 0, carried: null, carry: null, cool: new Map(), t: 0 };
    P.yaw = yaw; P.vel.set(0, 0, 0);
    P.pos.set(rec.body.position.x, 0, rec.body.position.z);
    P.char.setAnim(spec.anim);
    sfx(rec.type === 'forklift' ? 'engine' : 'pickup', { vol: 0.6 });
    if (rec.type === 'forklift') ui.toast(api.TOUCH ? '때리기 버튼: 포크 올리기 / 내리기' : '클릭·Z: 포크 올리기 / 내리기', 2200);
  }
  function dismount() {
    const R = T.ride; if (!R) return;
    const S = G.S, rec = R.rec;
    if (R.carried) dropCarried(true);
    T.ride = null;
    rec.riding = false; rec.body.allowSleep = true;
    S.phys.setKinematic(rec, false);
    rec.body.velocity.set(R.vel.x, 0.2, R.vel.z); // a chair keeps rolling
    rec.energized = S.phys.time + 1.5;
    // step off to the right
    const rx = Math.cos(P.yaw), rz = -Math.sin(P.yaw);
    P.pos.x += -rx * (R.spec.r + 0.35); P.pos.z += -rz * (R.spec.r + 0.35);
    P.y = 0; P.vy = 0; P.onGround = true;
    P.char.setAnim('idle');
    sfx('land', { vol: 0.4 });
  }
  // movement while riding (mx, mz = desired world direction, |m| ≤ 1). Called instead of walking.
  function updateRide(dt, mx, mz) {
    const R = T.ride, S = G.S, rec = R.rec, spec = R.spec;
    R.t += dt;
    if (rec.removed) { T.ride = null; P.char.setAnim('idle'); return; }
    const m = Math.hypot(mx, mz);
    const f = V(Math.sin(R.yaw), 0, Math.cos(R.yaw));
    if (spec.steer) {
      // forklift: tank-ish steering, can reverse
      if (m > 0.15) {
        const want = Math.atan2(mx, mz), dot = (mx * f.x + mz * f.z) / m;
        const target = dot < -0.35 ? wrapA(want + PI) : want;
        R.yaw += clamp(wrapA(target - R.yaw), -1.9 * dt, 1.9 * dt);
        const sp = (dot < -0.35 ? -0.6 : 1) * spec.speed * Math.min(1, m);
        R.vel.lerp(_v.set(Math.sin(R.yaw) * sp, 0, Math.cos(R.yaw) * sp), Math.min(1, dt * spec.accel));
      } else R.vel.multiplyScalar(1 - Math.min(1, dt * 3));
    } else {
      const sp = spec.speed * Math.min(1, m);
      R.vel.lerp(_v.set(mx * spec.speed, 0, mz * spec.speed), Math.min(1, dt * (m > 0.1 ? spec.accel : 1.1)));
      const s = Math.hypot(R.vel.x, R.vel.z);
      if (s > 0.4) R.yaw += wrapA(Math.atan2(R.vel.x, R.vel.z) - R.yaw) * Math.min(1, dt * 6);
      void sp;
    }
    const speed = Math.hypot(R.vel.x, R.vel.z);
    P.prev.copy(P.pos);
    P.pos.x += R.vel.x * dt; P.pos.z += R.vel.z * dt;
    // ram things in front
    if (speed > 2.2) ram(R, speed);
    // walls / heavy things stop us (bounce a bit)
    const hit = api.collide(P.pos, spec.r);
    if (hit) { const real = Math.hypot(P.pos.x - P.prev.x, P.pos.z - P.prev.z) / Math.max(dt, 1e-4); if (real < speed * 0.6) R.vel.multiplyScalar(0.5); }
    P.yaw = R.yaw; P.speed = Math.hypot(P.pos.x - P.prev.x, P.pos.z - P.prev.z) / Math.max(dt, 1e-4);
    // vehicle body follows (kinematic, slightly behind the integration so it lands on the player)
    const yawV = R.yaw + spec.yawOff;
    const bx = P.pos.x - Math.sin(R.yaw) * spec.back, bz = P.pos.z - Math.cos(R.yaw) * spec.back;
    rec.body.velocity.set(R.vel.x, 0, R.vel.z);
    rec.body.position.set(bx - R.vel.x * dt, rec.hy, bz - R.vel.z * dt);
    rec.body.quaternion.setFromEuler(0, yawV, 0);
    rec.body.angularVelocity.set(0, 0, 0);
    // forklift fork + carried car
    if (R.kind === 'forklift') {
      const k = Math.min(1, dt * 0.85);
      R.fork += clamp(R.forkWant - R.fork, -k, k);
      setState(rec, R.fork);
      if (R.fork > 0.1 && !R.carried) tryLift(R);
      if (R.carried) carryUpdate(R, dt);
      if (R.carried && R.fork < 0.06 && R.forkWant === 0) dropCarried(false);
    }
    P.y = spec.y;
    P.onGround = true;
    P.char.group.position.set(P.pos.x, P.y, P.pos.z);
    P.char.group.rotation.y = P.yaw;
    if (P.char.anim !== spec.anim) P.char.setAnim(spec.anim);
    P.char.update(dt, R.kind === 'cart' ? 0 : 0);
    S.phys.setPlayer(P.pos.x, P.y, P.pos.z, R.vel.x, 0, R.vel.z);
  }
  function ram(R, speed) {
    const S = G.S, f = V(R.vel.x, 0, R.vel.z).normalize();
    const cx = P.pos.x + f.x * R.spec.r * 0.8, cz = P.pos.z + f.z * R.spec.r * 0.8;
    const now = G.rtime;
    for (const r of S.phys.records) {
      if (r === R.rec || r.removed || r.held || r === R.carried) continue;
      const p = r.body.position;
      if (p.y > 1.9) continue;
      const dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz);
      if (d > R.spec.r * 0.6 + Math.min(1.2, Math.max(r.hx, r.hz) * 0.85)) continue;
      if ((R.cool.get(r) || 0) > now) continue;
      R.cool.set(r, now + 0.7);
      api.hitRec(r, R.spec.ram > 2 ? 2 : 1, f, speed * 0.45 * R.spec.ram, { direct: true, big: true, ram: true });
      api.emit('ram', R.rec);
      sfx('crash', { vol: 0.45, pitch: rnd(1.1, 1.3) });
      G.shake = Math.max(G.shake, 0.35);
      R.vel.multiplyScalar(r.heavy ? 0.35 : 0.7);
      break;
    }
    for (const n of S.npcs) {
      if (!n.targetable || n.state === 'air') continue;
      if (Math.hypot(n.pos.x - cx, n.pos.z - cz) > R.spec.r * 0.6 + 0.35) continue;
      if ((R.cool.get(n) || 0) > now) continue;
      R.cool.set(n, now + 1);
      // run over by a ride: 멘탈 2 (a body on the floor just gets bumped along)
      if (api.knockNpc(n, f, 1.1, 'ram', { direct: true })) { api.emit('ram', R.rec); sfx('punch', { vol: 0.7 }); }
    }
  }
  // forklift: lift whatever heavy thing sits on the forks (cars first)
  function tryLift(R) {
    const S = G.S, f = V(Math.sin(R.yaw), 0, Math.cos(R.yaw)), rt = V(Math.cos(R.yaw), 0, -Math.sin(R.yaw));
    let best = null, bd = 1e9;
    for (const r of S.phys.records) {
      if (r === R.rec || r.removed || r.held || r.fixed || r.riding) continue;
      if (!(r.type === 'car' || r.mass >= 30)) continue;
      const dx = r.body.position.x - P.pos.x, dz = r.body.position.z - P.pos.z;
      const along = dx * f.x + dz * f.z, lat = dx * rt.x + dz * rt.z;
      // half-extents of the thing along / across the forks
      const q = r.body.quaternion, ry = Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y)), d = R.yaw - ry;
      const ext = r.hx * Math.abs(Math.sin(d)) + r.hz * Math.abs(Math.cos(d)), latExt = r.hx * Math.abs(Math.cos(d)) + r.hz * Math.abs(Math.sin(d));
      if (along - ext < -0.3 || along - ext > 2.05 || Math.abs(lat) > latExt + 0.3) continue;
      if (along < bd) { bd = along; best = r; }
    }
    if (!best) return;
    const r = best;
    if (r.inst) r.inst(r);
    S.phys.setKinematic(r, true);
    r.riding = true; r.body.allowSleep = false;
    const dx = r.body.position.x - P.pos.x, dz = r.body.position.z - P.pos.z;
    const q = r.body.quaternion;
    const ry = Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y));
    R.carried = r;
    R.carry = { along: dx * f.x + dz * f.z, lat: dx * rt.x + dz * rt.z, yaw: wrapA(ry - R.yaw), y0: r.body.position.y, counted: false };
    sfx('breakMetal', { vol: 0.5, pitch: 0.7 });
    G.shake = Math.max(G.shake, 0.3);
  }
  function carryUpdate(R, dt) {
    const r = R.carried, c = R.carry;
    const f = V(Math.sin(R.yaw), 0, Math.cos(R.yaw)), rt = V(Math.cos(R.yaw), 0, -Math.sin(R.yaw));
    const lift = R.fork * 1.45;
    const x = P.pos.x + f.x * c.along + rt.x * c.lat, z = P.pos.z + f.z * c.along + rt.z * c.lat;
    r.body.position.set(x, c.y0 + lift, z);
    // tip it back toward the mast as it rises
    _e.set(0, 0, 0, 'YXZ'); _e.y = R.yaw + c.yaw; _q.setFromEuler(_e);
    const tip = new THREE.Quaternion().setFromAxisAngle(rt, -R.fork * 0.32);
    r.body.quaternion.set(_q.x, _q.y, _q.z, _q.w);
    const bq = new THREE.Quaternion(r.body.quaternion.x, r.body.quaternion.y, r.body.quaternion.z, r.body.quaternion.w).premultiply(tip);
    r.body.quaternion.set(bq.x, bq.y, bq.z, bq.w);
    r.body.velocity.set(R.vel.x, 0, R.vel.z);
    api.syncRec(r);
    if (!c.counted && lift > 0.5) {
      c.counted = true;
      api.emit('lift', r);
      api.addMoney(Math.round(Math.max(20000, r.price * 0.1) / 1000) * 1000, V(x, c.y0 + lift + 1, z), false, true);
      ui.toast('번쩍! 차를 들어 올렸다', 1600);
      sfx('whoosh', { vol: 0.8, pitch: 0.6 });
    }
  }
  function dropCarried(tip) {
    const R = T.ride || {}, r = R.carried;
    if (!r) return;
    const S = G.S;
    R.carried = null; R.carry = null;
    r.riding = false; r.body.allowSleep = true;
    S.phys.setKinematic(r, false);
    r.energized = S.phys.time + 3;
    r.body.wakeUp();
    if (tip || r.body.position.y > r.hy + 0.4) {
      const rt = V(Math.cos(P.yaw), 0, -Math.sin(P.yaw));
      r.body.angularVelocity.set(rt.x * rnd(1.5, 3), rnd(-0.5, 0.5), rt.z * rnd(1.5, 3));
    }
  }

  // ------------------------------------------------------------- attack / special while riding or holding
  function attack(kind) {
    if (T.ride) {
      if (T.ride.kind === 'forklift') { T.ride.forkWant = T.ride.forkWant > 0.5 ? 0 : 1; sfx('beep', { vol: 0.5 }); P.attackT = 0.35; }
      else { P.attackT = 0.3; } // no punching from a chair
      return true;
    }
    const w = P.held && WEAPON[P.held.type];
    if (!w) return false;
    if (w === 'spray') { if (T.spray < SPRAY_MAX) return true; club(1); return true; } // spraying is handled in update (hold)
    if (w === 'shout') { shout(); return true; }
    club(w === 'bottle' ? 2 : w === 'jingle' ? 1 : 2, w);
    return true;
  }
  function special() {
    if (P.held && WEAPON[P.held.type] === 'shout') { shout(true); return true; }
    if (T.ride) return true;
    return false;
  }
  function club(dmg, w = 'club') {
    if (T.swingCool > G.rtime || P.attackT > 0) return;
    T.swingCool = G.rtime + 0.32;
    P.attackT = 0.32;
    P.swing ^= 1;
    P.char.playOnce(P.swing ? 'punch' : 'punchL');
    sfx(w === 'jingle' ? 'jingle' : 'whooshPunch', { vol: 0.6 });
    after(0.12, () => {
      if (!G.canDamage || !G.S || !P.held) return;
      const held = P.held;
      const tg = api.pickTarget(2.05);
      if (!tg) return;
      const dir = tg.kind === 'rec' ? V(tg.t.body.position.x - P.pos.x, 0, tg.t.body.position.z - P.pos.z) : V(tg.t.pos.x - P.pos.x, 0, tg.t.pos.z - P.pos.z);
      if (dir.lengthSq() < 1e-4) dir.copy(fwd()); dir.normalize();
      if (tg.kind === 'npc') { sfx(w === 'jingle' ? 'jingle' : 'punch', { vol: 0.8 }); if (api.knockNpc(tg.t, dir, w === 'jingle' ? 0.6 : 0.9, 'weapon', { direct: true, dmg: dmg > 1 ? 2 : 1 })) api.emit('weapon', held); }
      else { api.hitRec(tg.t, dmg, dir, 1.6, { direct: true, big: dmg > 1 }); api.emit('weapon', held); if (w === 'jingle') sfx('jingle', { vol: 0.8, pitch: rnd(0.9, 1.2) }); }
      if (w === 'bottle') { // bottles break on the first hit
        const c = recPos(held);
        sfx('breakGlass', { vol: 0.8 }); fx.debris(V(P.pos.x, 1.1, P.pos.z), held.colors, 8, 2, 0.04);
        api.destroyHeld(); void c;
      }
    });
  }
  function shout(big = false) {
    if (T.shoutCool > G.rtime) return;
    T.shoutCool = G.rtime + 0.9;
    const S = G.S, c = P.pos.clone();
    P.char.playOnce('special');
    sfx('horn', { vol: 0.9, pitch: rnd(0.95, 1.08) });
    fx.shockwave(V(c.x, 0, c.z), big ? 6 : 4.2);
    api.emit('shout');
    G.shake = Math.max(G.shake, 0.3);
    const f = fwd();
    for (const r of S.phys.records) {
      if (r.removed || r.held || r.fixed || r.riding) continue;
      const p = r.body.position, dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz);
      if (d > 3.6 || r.mass > 30) continue;
      if ((dx * f.x + dz * f.z) < -0.3 * d) continue;
      api.hitRec(r, 0, V(dx / (d || 1), 0, dz / (d || 1)), 1.4 * (1 - d / 4), { shake: false, vol: 0.2 });
    }
    for (const n of S.npcs) {
      if (n.gone) continue;
      const d = n.pos.distanceTo(c);
      // close by: hands over the ears, stumble back (멘탈 1); further: they panic
      if (d < (big ? 3.4 : 2.6)) api.knockNpc(n, d > 0.05 ? V(n.pos.x - c.x, 0, n.pos.z - c.z).normalize() : fwd(), 0.35, 'shout');
      else if (d < 8) n.alarm(api.npcCtx(), c);
    }
  }

  // ------------------------------------------------------------- extinguisher spray (hold attack)
  function updateSpray(dt, down) {
    const held = P.held;
    if (!held || WEAPON[held.type] !== 'spray' || !down || T.spray >= SPRAY_MAX || !G.canDamage) {
      if (T.sprayT > 0) T.sprayT = 0;
      T.sprayV.multiplyScalar(1 - Math.min(1, dt * 2.5));
      return { thrust: 0 };
    }
    T.spray += dt; T.sprayT += dt;
    const f = fwd();
    const nz = V(P.pos.x + f.x * 0.45, P.y + 1.05, P.pos.z + f.z * 0.45);
    for (let i = 0; i < 2; i++) fx.puff(nz, V(f.x * rnd(4.5, 6.5) + rnd(-0.6, 0.6), rnd(-0.4, 0.6), f.z * rnd(4.5, 6.5) + rnd(-0.6, 0.6)), 0.16, 0.85);
    if ((T.sprayT % 0.25) < dt) sfx('spray', { vol: 0.55 });
    // recoil: pushed backwards, and up once the jet has been going for a moment → flight
    T.sprayV.x += -f.x * 9 * dt; T.sprayV.z += -f.z * 9 * dt;
    const sp = Math.hypot(T.sprayV.x, T.sprayV.z); if (sp > 3.4) T.sprayV.multiplyScalar(3.4 / sp);
    // hover a little: never into the ceiling (character ≈ 1.75 m tall)
    const cap = Math.max(0.7, Math.min(1.5, G.S.F.ceilY - 1.8));
    const thrust = T.sprayT > 0.3 ? (P.y < cap ? 23 : 14) : 0;
    if (P.y > 0.55 && !T.flew) { T.flew = true; api.emit('fly'); ui.toast('소화기 비행!', 1400); }
    // people in front flinch / flee, light things get blown about
    const S = G.S;
    if ((T.sprayT % 0.3) < dt) {
      for (const n of S.npcs) {
        if (n.gone || n.pos.distanceTo(nz) >= 3.2 || ((n.pos.x - P.pos.x) * f.x + (n.pos.z - P.pos.z) * f.z) <= 0) continue;
        // right in the jet: they slip on the foam (멘탈 1, at most once a second); further: they panic
        if (n.pos.distanceTo(nz) < 2.4 && (n.sprayCool || 0) < G.rtime && n.state !== 'air') { n.sprayCool = G.rtime + 1.2; api.knockNpc(n, f, 0.3, 'spray'); }
        else n.alarm(api.npcCtx(), P.pos);
      }
      for (const r of S.phys.records) {
        if (r.removed || r.held || r.fixed || r.riding || r.mass > 6) continue;
        const p = r.body.position, dx = p.x - P.pos.x, dz = p.z - P.pos.z, d = Math.hypot(dx, dz);
        if (d > 2.6 || (dx * f.x + dz * f.z) < 0.5 * d) continue;
        r.body.wakeUp(); r.body.velocity.x += f.x * 1.6; r.body.velocity.z += f.z * 1.6; r.body.velocity.y += 0.6; r.energized = S.phys.time + 1;
      }
    }
    if (T.spray >= SPRAY_MAX) { ui.toast('소화기가 다 떨어졌어요 · 이제 휘둘러요', 1800); sfx('uiBack', { vol: 0.5 }); }
    return { thrust, vmax: P.y < cap - 0.45 ? 3.0 : 0.7 };
  }

  // ------------------------------------------------------------- fire alarm → sprinklers
  function triggerAlarm(rec) {
    const S = G.S, st = prep(S);
    if (rec) setState(rec, true);
    P.char.playOnce('punch');
    if (st.alarmed) return;
    st.alarmed = true; st.alarmT = 14; st.rainT = 16; st.bellT = 0;
    api.emit('alarm');
    ui.toast('비상벨! 스프링클러 작동', 1800);
    sfx('fireBell', { vol: 0.9 });
    vibrateSafe(60);
    // everyone panics and heads out
    const ctx = api.npcCtx();
    for (const n of S.npcs) if (!n.gone && n.role !== 'walker') n.alarm(ctx, rec ? recPos(rec) : P.pos);
    if (S.F.sprinklers.length) makePuddles(S);
  }
  function vibrateSafe(ms) { try { api.vibrate && api.vibrate(ms); } catch (e) { /* ignore */ } }
  const PUD_GEO = new THREE.CircleGeometry(1, 20); PUD_GEO.rotateX(-PI / 2);
  const PUD_MAT = new THREE.MeshStandardMaterial({ color: '#7fc2ea', roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  function makePuddles(S) {
    const sp = S.F.sprinklers, st = S.toy;
    const im = new THREE.InstancedMesh(PUD_GEO, PUD_MAT, sp.length);
    im.castShadow = false; im.receiveShadow = true; im.renderOrder = 1; im.frustumCulled = false;
    const m = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < sp.length; i++) im.setMatrixAt(i, m);
    S.F.group.add(im);
    st.puddles = im; st.puddleK = 0;
  }
  function updateRain(S, dt) {
    const st = S.toy;
    if (st.alarmT > 0) {
      st.alarmT -= dt; st.bellT -= dt;
      if (st.bellT <= 0) { st.bellT = 0.85; sfx('fireBell', { vol: 0.5 }); }
    }
    if (st.rainT > 0) {
      st.rainT -= dt;
      const sp = S.F.sprinklers;
      if (sp.length) {
        st.rainAcc += dt * Math.min(320, sp.length * 28);
        while (st.rainAcc > 1) {
          st.rainAcc -= 1;
          const s = sp[(Math.random() * sp.length) | 0];
          const a = rnd(0, PI * 2), r = rnd(0.05, 1.3);
          fx.drop(_w.set(s.x + Math.cos(a) * 0.05, s.y - 0.05, s.z + Math.sin(a) * 0.05), V(Math.cos(a) * r * 1.6, rnd(-1.5, -0.4), Math.sin(a) * r * 1.6));
        }
      }
    }
    if (st.puddles && st.puddleK < 1) {
      st.puddleK = Math.min(1, st.puddleK + dt / 4);
      const m = new THREE.Matrix4(), sp = S.F.sprinklers;
      for (let i = 0; i < sp.length; i++) { const s = (0.6 + ((i * 37) % 10) / 14) * st.puddleK; m.makeScale(s * 1.3, 1, s); m.setPosition(sp[i].x + ((i * 13) % 7) / 20, 0.008, sp[i].z); st.puddles.setMatrixAt(i, m); }
      st.puddles.instanceMatrix.needsUpdate = true;
    }
  }

  // ------------------------------------------------------------- hit / destroy reactions
  function afterHit(rec) {
    if (rec.type === 'car') {
      const f = rec.hp / rec.hpMax;
      const st = rec.hp <= 0 ? 4 : f < 0.3 ? 3 : f < 0.55 ? 2 : f < 0.85 ? 1 : 0;
      if (st > rec.stage && st < 4) carStage(rec, st);
    } else if (rec.type === 'ceoSafe' && !rec.destroyed) {
      setState(rec, clamp(1 - rec.hp / rec.hpMax, 0, 1) * 0.35);
    } else if (rec.type === 'adBoard' && !rec.destroyed) {
      adHit(rec);
    } else if (rec.prop.brk && !rec.destroyed) {
      brkHit(rec);
    } else if (rec.type === 'watertank' && !rec.destroyed && rec.hp / rec.hpMax < 0.6 && rec.stage < 1) {
      rec.stage = 1; setState(rec, 'leak'); sfx('splash', { vol: 0.5 });
      fx.water(V(rec.body.position.x, 0.8, rec.body.position.z), 18, 1.6);
    }
  }
  function carStage(rec, st) {
    rec.stage = st;
    setState(rec, st);
    const c = recPos(rec);
    api.emit('carStage', rec, 1, st);
    if (st === 1) {
      sfx('breakGlass', { vol: 0.95 }); sfx('hitMetal', { vol: 0.6 }); after(0.25, () => sfx('carAlarm', { vol: 0.7 }));
      fx.debris(V(c.x, c.y + 0.6, c.z), [0x9fd6ee, 0xcfeefa, 0x5d7e98], 14, 2.6, 0.05);
      if (fx.shards) fx.shards(V(c.x, c.y + 0.7, c.z), 28, 3, null, 0.05);
      ui.toast(rec.tag === 'bossCar' ? '사장님 차 유리가 와장창!' : '차 유리가 와장창!', 1500);
    } else if (st === 2) {
      sfx('breakMetal', { vol: 0.9 }); fx.debris(c, rec.colors, 14, 3, 0.09);
      tossPart(rec, 'mirror');
    } else if (st === 3) {
      sfx('crash', { vol: 0.8 }); fx.debris(c, rec.colors, 16, 3.2, 0.1);
      tossPart(rec, 'wheel');
      for (let i = 0; i < 6; i++) fx.puff(V(c.x + rnd(-0.6, 0.6), c.y + 0.3, c.z + rnd(-0.6, 0.6)), V(rnd(-0.5, 0.5), rnd(0.6, 1.4), rnd(-0.5, 0.5)), 0.3, 1.4);
    }
    G.shake = Math.max(G.shake, 0.4 + st * 0.12);
  }
  // ---- 광고판: 남은 체력 비율로 단계 (금 → 기울고 깜빡 → 귀퉁이 벗겨지고 거의 꺼짐), 마지막에 산산조각 + 판이 떨어짐
  function adPoint(rec, u, v, out = V()) {
    const pp = rec.prop.parts; pp.poster.updateWorldMatrix(true, false);
    return pp.poster.localToWorld(out.set(u * pp.W, v * pp.H, 0.02));
  }
  function adHit(rec) {
    const f = rec.hp / rec.hpMax;
    const st = f < 0.3 ? 3 : f < 0.58 ? 2 : f < 0.85 ? 1 : 0;
    const c = adPoint(rec, -0.1, 0.06);
    if (st > rec.stage) {
      rec.stage = st;
      setState(rec, st);
      if (st === 1) { sfx('breakGlass', { vol: 0.45, pitch: 1.25 }); fx.shards(c, 10, 2.2, fwd(), 0.035); }
      if (st === 2) { sfx('breakGlass', { vol: 0.6, pitch: 1.05 }); sfx('hitMetal', { vol: 0.5, pitch: 1.5 }); fx.sparks(adPoint(rec, 0.5, 0.5), 16, 4.5, null, 1.2); fx.papers(c, 2, 1.4); }
      if (st === 3) { sfx('breakGlass', { vol: 0.75, pitch: 0.95 }); sfx('hitMetal', { vol: 0.6, pitch: 1.7 }); fx.sparks(adPoint(rec, 0.5, 0.5), 24, 5.5, null, 1.4); fx.papers(c, 3, 1.6); G.shake = Math.max(G.shake, 0.35); }
    } else if (rec.stage >= 2) {
      // 금이 간 뒤에는 맞을 때마다 안쪽 전선에서 불똥
      fx.sparks(adPoint(rec, rnd(-0.45, 0.45), rnd(-0.4, 0.45)), 7, 3.5, null, 0.9);
    }
  }
  function adBreak(rec) {
    const S = G.S, pp = rec.prop.parts;
    if (rec.inst) rec.inst(rec);
    pp.poster.updateWorldMatrix(true, false);
    const q = new THREE.Quaternion(); pp.poster.getWorldQuaternion(q);
    const n = V(0, 0, 1).applyQuaternion(q); n.y = 0; n.normalize(); // 방 쪽
    const yaw = Math.atan2(n.x, n.z);
    pp.posterM.emissiveIntensity = 0; pp.lipM.emissiveIntensity = 0;
    // 포스터 조각 8장: 포스터 재질 그대로, 바닥에 닿으면 납작하게 눕는다
    for (const pc of posterPieces(pp.W, pp.H)) {
      const outer = new THREE.Group(), m = new THREE.Mesh(pc.geo, pp.posterM);
      // (outer: yaw 먼저, 그다음 앞뒤로 기울기 — 벽에 붙은 모습으로 출발해서 바닥에서는 x · z 기울기가 0 = 누움)
      m.rotation.x = -PI / 2; m.position.y = 0.004; m.castShadow = false; outer.add(m);
      outer.rotation.order = 'YXZ'; outer.rotation.set(PI / 2, yaw, 0);
      const p = adPoint(rec, pc.cx / pp.W, pc.cy / pp.H);
      fx.toss(outer, p, V(n.x * rnd(1.4, 3.2) + rnd(-1.2, 1.2), rnd(1.0, 3.2), n.z * rnd(1.4, 3.2) + rnd(-1.2, 1.2)), 9, S.F.group);
    }
    // 테두리 틀이 통째로 떨어진다 (같은 기하 · 재질을 쓰는 복제): 아랫단은 벽 쪽, 윗단이 방 쪽으로 넘어가며 눕는다
    const fr = new THREE.Group(), fm = new THREE.Mesh(pp.frame.geometry, pp.frame.material);
    fm.rotation.x = -PI / 2; fm.position.y = pp.d / 2; fm.castShadow = true; fr.add(fm);
    fr.rotation.order = 'YXZ'; fr.rotation.set(PI / 2 - 0.1, yaw, -0.12);
    fx.toss(fr, adPoint(rec, 0, -0.1), V(n.x * 1.1, 0.5, n.z * 1.1), 0, S.F.group, V(-2.6, rnd(-0.3, 0.3), 0.2));
    after(0.42, () => { sfx('breakMetal', { vol: 0.7, pitch: 0.9 }); fx.dustRing(V(fr.position.x, 0, fr.position.z), 0.9, 10); });
    setState(rec, 'broken');
    const c = adPoint(rec, 0, 0);
    fx.shards(c, 30, 3.2, n, 0.05);
    fx.sparks(adPoint(rec, 0.1, 0.48), 34, 6.5, null, 1.6);
    fx.debris(c, [0xf3ead8, 0xe6dcc6, 0x2b2e34, 0xfff1d6], 18, 3.2, 0.05, n);
    fx.papers(c, 6, 2.4);
    sfx('crash', { vol: 0.7, pitch: 1.1 });
    ui.toast('광고판 박살!', 1200);
    // 협찬 광고는 몇 초 뒤 새 판으로 다시 걸린다 (지어낸 광고는 부서진 채)
    const ad = adOf(rec);
    if (ad && ad.sponsor && ad.respawn) rec.respawnAt = G.rtime + rnd(ad.respawn[0], ad.respawn[1]);
  }
  const adOf = (rec) => ADS[rec.sp && rec.sp.opts && rec.sp.opts.ad] || null;
  // ---- 협찬 광고 재게시: 때가 되면 (다른 층에 가 있었으면 돌아왔을 때 바로) 깨끗한 새 판 · 새 체력 10~20 으로.
  // 부술 때마다 청구서 · 돈 · 횟수는 그대로 한 번씩 더 쌓인다 (paid 를 0 으로)
  const POP = 0.45;
  function updateAds(S, dt) {
    if (!S._adRe) S._adRe = S.phys.records.filter((r) => r.type === 'adBoard' && (adOf(r) || {}).respawn);
    for (const r of S._adRe) {
      if (r.destroyed && r.respawnAt && G.rtime >= r.respawnAt && !r.removed) adRespawn(r);
      if (r.popT != null) {
        r.popT += dt;
        const k = Math.min(1, r.popT / POP), e = 1 + 2.2 * Math.pow(k - 1, 3) + 1.2 * Math.pow(k - 1, 2); // (살짝 튀어나왔다 자리 잡기)
        r.prop.parts.pivot.scale.setScalar(Math.max(0.01, e));
        if (k >= 1) { r.prop.parts.pivot.scale.setScalar(1); r.popT = null; }
      }
    }
  }
  function adRespawn(rec) {
    rec.respawnAt = 0; rec.destroyed = false; rec.stage = 0; rec.paid = 0;
    rec.hpMax = rec.hp = 10 + Math.floor(Math.random() * 11);
    rec.respawns = (rec.respawns || 0) + 1;
    setState(rec, 'fresh');
    rec.prop.parts.pivot.scale.setScalar(0.01); rec.popT = 0;
    const c = adPoint(rec, 0, 0);
    fx.sparks(c, 18, 2.6, null, 0.9);
    sfx('ding', { vol: 0.45, pitch: 1.25 });
    ui.toast('광고 재게시!', 1100);
    api.emit('adRespawn', rec);
  }
  // ---- 단계별로 부서지는 구조물 (art/props3.js: prop.brk). 남은 체력 85 · 58 · 30 % 에서 1 · 2 · 3단계, 0 이면 무너짐.
  // 떨어져 나가는 부분(parts.drops)은 복제해서 던지고, 쏟아지는 것(parts.bits) · 계속되는 효과(live) · 무너지는 움직임(tick)은 여기서 돌린다.
  const GLASS_C = [0xcfeefa, 0x9fd6ee, 0xffffff], STONE_C = [0xd8cdbf, 0xb8afa2, 0x8f8b84, 0xece6dc];
  const BRK = {
    glass: {
      s: (r, s, c) => { sfx('breakGlass', { vol: 0.3 + s * 0.15, pitch: 1.4 - s * 0.12 }); fx.shards(c, 5 + s * 5, 1.8 + s * 0.4, fwd(), 0.03 + s * 0.006); },
      tap: (r, c) => { sfx('hitGlass', { vol: 0.5, pitch: rnd(1.1, 1.3) }); fx.shards(c, 4, 1.6, fwd(), 0.03); },
      b: (r, c) => { sfx('breakGlass', { vol: 1 }); after(0.09, () => sfx('breakGlass', { vol: 0.75, pitch: 0.82 })); fx.shards(c, 46, 3.6, null, 0.06); fx.shards(V(c.x, c.y + 0.7, c.z), 20, 2.4, null, 0.05); fx.debris(c, GLASS_C, 16, 3, 0.05); },
    },
    elec: {
      s: (r, s, c) => { sfx('hitMetal', { vol: 0.5, pitch: 1.3 + s * 0.1 }); fx.sparks(c, 10 + s * 6, 4 + s, null, 1.1); if (s >= 2) for (let i = 0; i < 4; i++) fx.puff(V(c.x + rnd(-0.2, 0.2), c.y + 0.3, c.z + rnd(-0.2, 0.2)), V(rnd(-0.3, 0.3), rnd(0.6, 1.1), rnd(-0.3, 0.3)), 0.26, 1.5); },
      tap: (r, c) => fx.sparks(c, 7, 3.5, null, 0.9),
      b: (r, c) => { sfx('boom', { vol: 0.55, pitch: 1.3 }); sfx('breakMetal', { vol: 0.9 }); fx.sparks(c, 40, 6.5, null, 1.6); if (!ui.settings.calm) ui.flash('#bfe4ff', 120); for (let i = 0; i < 8; i++) fx.puff(V(c.x + rnd(-0.3, 0.3), c.y + 0.2, c.z + rnd(-0.3, 0.3)), V(rnd(-0.5, 0.5), rnd(0.7, 1.6), rnd(-0.5, 0.5)), 0.32, 2.0); },
    },
    water: {
      s: (r, s, c) => { sfx(s >= 2 ? 'splash' : 'hitGlass', { vol: 0.4 + s * 0.1, pitch: 1.1 }); if (r.prop.material === 'glass') fx.shards(c, 4 + s * 3, 2, fwd(), 0.035); fx.water(c, 6 + s * 6, 1.2 + s * 0.3); },
      tap: (r, c) => fx.water(c, 5, 1.0),
      b: (r, c) => { sfx('splash', { vol: 1 }); after(0.12, () => sfx('splash', { vol: 0.7, pitch: 0.8 })); fx.water(c, 60, 3.0); if (r.prop.material === 'glass') { sfx('breakGlass', { vol: 0.9 }); fx.shards(c, 30, 3.2, null, 0.055); } },
    },
    cans: {
      s: (r, s, c) => { sfx('hitMetal', { vol: 0.55, pitch: 0.9 }); if (s === 1) { sfx('breakGlass', { vol: 0.4, pitch: 1.3 }); fx.shards(c, 8, 2, fwd(), 0.035); } else fx.sparks(c, 8, 3.5, null, 0.9); },
      tap: (r, c) => sfx('coin', { vol: 0.25, pitch: 0.7 }),
      b: (r, c) => { sfx('breakMetal', { vol: 1 }); sfx('breakGlass', { vol: 0.7 }); fx.shards(c, 24, 3, fwd(), 0.05); fx.sparks(c, 22, 5, null, 1.2); },
    },
    stone: {
      s: (r, s, c) => { sfx('breakCeramic', { vol: 0.45 + s * 0.12, pitch: 1.2 - s * 0.08 }); fx.debris(c, STONE_C, 8 + s * 4, 2.4, 0.06); fx.dustRing(V(c.x, 0, c.z), 0.5 + s * 0.15, 8); },
      tap: (r, c) => fx.debris(c, STONE_C, 4, 1.8, 0.04),
      b: (r, c) => { sfx('crash', { vol: 0.8, pitch: 0.95 }); sfx('breakCeramic', { vol: 0.9, pitch: 0.85 }); fx.debris(c, STONE_C, 26, 3.4, 0.09); fx.dustRing(V(c.x, 0, c.z), 1.3, 14); for (let i = 0; i < 6; i++) fx.puff(V(c.x + rnd(-0.4, 0.4), rnd(0.3, 1.8), c.z + rnd(-0.4, 0.4)), V(rnd(-0.6, 0.6), rnd(0.2, 0.7), rnd(-0.6, 0.6)), 0.35, 1.8); },
    },
    metal: {
      s: (r, s, c) => { sfx('hitMetal', { vol: 0.55 + s * 0.1, pitch: 1.1 - s * 0.08 }); fx.sparks(c, 8 + s * 5, 4 + s * 0.6, null, 1.1); fx.debris(c, r.colors, 5 + s * 2, 2.4, 0.05); },
      tap: (r, c) => fx.sparks(c, 5, 3, null, 0.8),
      b: (r, c) => { sfx('breakMetal', { vol: 1 }); sfx('crash', { vol: 0.6 }); fx.sparks(c, 30, 6, null, 1.4); fx.debris(c, r.colors, 16, 3.2, 0.07); },
    },
    paper: {
      s: (r, s, c) => { sfx('hitPaper', { vol: 0.7 }); sfx('hitWood', { vol: 0.45 }); fx.papers(c, 3 + s * 2, 2.2); },
      tap: (r, c) => fx.papers(c, 2, 1.8),
      b: (r, c) => { sfx('breakWood', { vol: 0.9 }); sfx('paper', { vol: 0.8 }); fx.papers(c, 14, 3.0); fx.debris(c, r.colors, 14, 3, 0.06); },
    },
  };
  const brkPt = (rec, l, out = V()) => {
    const root = rec.prop.parts && rec.prop.parts.root;
    if (!root || !l) return recPos(rec, out);
    root.updateWorldMatrix(true, false);
    return root.localToWorld(out.set(l[0], l[1], l[2]));
  };
  function brkHit(rec) {
    const f = rec.hp / rec.hpMax;
    const st = f < 0.3 ? 3 : f < 0.58 ? 2 : f < 0.85 ? 1 : 0;
    const c = brkPt(rec, rec.prop.fxAt);
    if (st > rec.stage) { for (let s = rec.stage + 1; s <= st; s++) brkStage(rec, s, c, s === st); }
    else if (rec.stage > 0) (BRK[rec.prop.brk] || BRK.metal).tap(rec, c);
  }
  // loud = 이번 타격의 마지막 단계만 소리 · 효과 (발차기로 두 단계를 건너뛰어도 한 번만 울린다)
  function brkStage(rec, s, c, loud = true) {
    rec.stage = s;
    brkDrops(rec, s);
    setState(rec, s);
    if (loud) { (BRK[rec.prop.brk] || BRK.metal).s(rec, s, c); G.shake = Math.max(G.shake, 0.12 + s * 0.08); }
    brkBits(rec, s);
    brkLive(rec, s);
    api.emit('brkStage', rec, 1, s);
  }
  function brkBreak(rec) {
    const S = G.S, c = brkPt(rec, rec.prop.fxAt);
    for (let s = (rec.stage | 0) + 1; s <= 3; s++) brkStage(rec, s, c, false);
    rec.stage = 4;
    brkDrops(rec, 'broken');
    setState(rec, 'broken');
    (BRK[rec.prop.brk] || BRK.metal).b(rec, c);
    brkBits(rec, 'broken');
    brkLive(rec, 'broken');
    const cash = rec.prop.parts && rec.prop.parts.cash;
    if (cash) {
      for (let i = 0; i < cash.n; i++) after(0.1 + i * 0.09, () => {
        api.addMoney(cash.amt, V(c.x + rnd(-0.4, 0.4), c.y + 0.3 + i * 0.12, c.z + rnd(-0.4, 0.4)), true, true);
        api.addItem(cash.label, cash.amt);
        sfx('coin', { vol: 0.6, pitch: 1 + i * 0.1 });
      });
    }
    if (rec.prop.tick) { const st = S.toy || prep(S); (st.anim || (st.anim = new Set())).add(rec); }
    G.shake = Math.max(G.shake, 0.55);
    ui.toast(rec.name + ' 박살!', 1200);
  }
  const _wq = new THREE.Quaternion(), _ws = V();
  function brkDrops(rec, key) {
    const list = rec.prop.parts && rec.prop.parts.drops && rec.prop.parts.drops[key];
    if (!list) return;
    const S = G.S, out = V(rec.body.position.x - P.pos.x, 0, rec.body.position.z - P.pos.z);
    if (out.lengthSq() < 1e-4) out.set(0, 0, 1); out.normalize();
    for (const o of list) {
      if (!o.visible) continue;
      o.updateWorldMatrix(true, true);
      const cl = o.clone();
      cl.traverse((m) => { if (m.isMesh) { m.onBeforeRender = THREE.Object3D.prototype.onBeforeRender; m.castShadow = false; } });
      const p = V(); o.matrixWorld.decompose(p, _wq, _ws);
      cl.quaternion.copy(_wq); cl.scale.copy(_ws); cl.visible = true;
      fx.toss(cl, p, V(out.x * rnd(1.2, 2.4) + rnd(-0.6, 0.6), rnd(1.0, 2.6), out.z * rnd(1.2, 2.4) + rnd(-0.6, 0.6)), 4, S.F.group);
      after(0.45, () => { sfx('hitMetal', { vol: 0.5, pitch: 0.7 }); fx.dustRing(V(cl.position.x, 0, cl.position.z), 0.6, 8); });
    }
  }
  function brkBits(rec, key) {
    const B = rec.prop.parts && rec.prop.parts.bits; if (!B) return;
    const n = B.n && B.n[key]; if (!n) return;
    const S = G.S, c = brkPt(rec, B.at), q = new THREE.Quaternion();
    rec.prop.parts.root.getWorldQuaternion(q);
    const f = V(0, 0, 1).applyQuaternion(q); f.y = 0; f.normalize();
    for (let i = 0; i < n; i++) {
      const m = B.make();
      m.rotation.set(rnd(0, 6), rnd(0, 6), rnd(0, 6));
      fx.toss(m, V(c.x + rnd(-0.15, 0.15), c.y + rnd(-0.05, 0.1), c.z + rnd(-0.15, 0.15)), V(f.x * rnd(1, 2.6) + rnd(-0.8, 0.8), rnd(0.8, 2.4), f.z * rnd(1, 2.6) + rnd(-0.8, 0.8)), 9, S.F.group);
    }
  }
  function brkLive(rec, key) {
    const L = rec.prop.live && rec.prop.live[key]; if (!L) return;
    const st = G.S.toy || prep(G.S);
    (st.live || (st.live = [])).push({ rec, k: L.k, t: 0, sec: L.sec, at: L.at, dir: L.dir || [0, 0, 1], acc: 0 });
  }
  const _lp = V(), _ld = V(), _lq = new THREE.Quaternion();
  function updateBrk(S, dt) {
    const st = S.toy;
    if (st.anim && st.anim.size) {
      for (const rec of st.anim) {
        let r = null;
        try { r = rec.prop.tick(dt); } catch (e) { api.report(e); r = 'done'; }
        if (r === 'land') {
          const c = recPos(rec);
          sfx('crash', { vol: 0.85, pitch: 0.9 }); sfx('breakMetal', { vol: 0.6, pitch: 0.8 });
          fx.dustRing(V(c.x, 0, c.z), 1.4, 14); G.shake = Math.max(G.shake, 0.6);
          api.alarmAt(c, 10);
        } else if (r === 'done') st.anim.delete(rec);
      }
    }
    if (!st.live || !st.live.length) return;
    for (let i = st.live.length - 1; i >= 0; i--) {
      const L = st.live[i];
      L.t += dt;
      if (L.t > L.sec || L.rec.removed) { st.live.splice(i, 1); continue; }
      const fade = 1 - L.t / L.sec;
      const p = brkPt(L.rec, L.at, _lp);
      const rate = L.k === 'jet' ? 60 : L.k === 'drip' ? 7 : L.k === 'smoke' ? 7 : 3;
      L.acc += dt * rate * (L.k === 'drip' ? 1 : 0.4 + 0.6 * fade);
      while (L.acc > 1) {
        L.acc -= 1;
        if (L.k === 'smoke') fx.puff(V(p.x + rnd(-0.12, 0.12), p.y, p.z + rnd(-0.12, 0.12)), V(rnd(-0.2, 0.2), rnd(0.5, 1.0), rnd(-0.2, 0.2)), 0.22 + rnd(0, 0.12), 1.8);
        else if (L.k === 'spark') { fx.sparks(V(p.x + rnd(-0.1, 0.1), p.y + rnd(-0.1, 0.1), p.z), 6, 3.2, null, 0.8); if (Math.random() < 0.3) sfx('hitMetal', { vol: 0.12, pitch: 2.2 }); }
        else if (L.k === 'drip') fx.drop(p, V(rnd(-0.15, 0.15), rnd(-0.6, -0.1), rnd(-0.15, 0.15)));
        else {
          L.rec.prop.parts.root.getWorldQuaternion(_lq);
          _ld.set(L.dir[0], L.dir[1], L.dir[2]).applyQuaternion(_lq).normalize();
          const sp = 4.2 * (0.45 + 0.55 * fade);
          fx.drop(p, V(_ld.x * sp + rnd(-0.35, 0.35), _ld.y * sp + rnd(-0.2, 0.4), _ld.z * sp + rnd(-0.35, 0.35)));
        }
      }
    }
  }
  const PART_GEO = { mirror: new THREE.BoxGeometry(0.16, 0.1, 0.09), wheel: new THREE.TorusGeometry(0.26, 0.11, 8, 16) };
  const TIRE_MAT = new THREE.MeshStandardMaterial({ color: '#232428', roughness: 0.85 });
  function tossPart(rec, kind) {
    const S = G.S, c = recPos(rec);
    const col = rec.colors[0] || 0x888888;
    let mm = MIRROR_M.get(col); if (!mm) MIRROR_M.set(col, (mm = new THREE.MeshStandardMaterial({ color: col, roughness: 0.4 })));
    const m = new THREE.Mesh(PART_GEO[kind], kind === 'wheel' ? TIRE_MAT : mm);
    m.castShadow = true;
    const d = fwd();
    fx.toss(m, V(c.x, c.y + 0.4, c.z), V(d.x * 3 + rnd(-1.5, 1.5), 4, d.z * 3 + rnd(-1.5, 1.5)), 8, S.F.group);
    if (kind === 'wheel') m.rotation.y = PI / 2;
  }
  // returns true when the default "darken the wreck" should be skipped
  function onDestroy(rec) {
    const S = G.S, c = recPos(rec), t = rec.type;
    if (t === 'car') {
      if (rec.stage < 3) carStage(rec, 3);
      rec.stage = 4; setState(rec, 4);
      api.emit('carStage', rec, 1, 4);
      sfx('boom', { vol: 0.9 }); after(0.2, () => sfx('carAlarm', { vol: 0.6, pitch: 0.8 }));
      fx.shockwave(V(c.x, 0, c.z), 3.5);
      for (let i = 0; i < 12; i++) fx.puff(V(c.x + rnd(-1, 1), c.y + 0.2, c.z + rnd(-1.6, 1.6)), V(rnd(-0.6, 0.6), rnd(0.8, 2), rnd(-0.6, 0.6)), 0.42, 2.2);
      ui.banner(rec.tag === 'bossCar' ? '사장님 차 폐차!' : '폐차!', '', 1300);
      G.shake = 1.0;
      return true;
    }
    if (t === 'adBoard') { adBreak(rec); return true; }
    if (rec.prop.brk) { brkBreak(rec); return true; }
    if (t === 'drum') { drumBurst(rec, c); return false; }
    if (t === 'balloon' || rec.prop.floats) { sfx('pop', { vol: 0.9, pitch: rnd(0.9, 1.2) }); fx.debris(c, rec.colors, 10, 2, 0.03); return true; }
    if (t === 'aquarium' || t === 'sojuFridge') { setState(rec, 'broken'); sfx('splash', { vol: 0.9 }); fx.water(V(c.x, 1.0, c.z), 46, 2.6); return true; }
    if (t === 'watertank') { setState(rec, 'burst'); sfx('splash', { vol: 1 }); after(0.1, () => sfx('splash', { vol: 0.8, pitch: 0.8 })); fx.water(V(c.x, 1.2, c.z), 80, 3.2); return true; }
    if (t === 'ceoSafe') { setState(rec, 1); safeSpill(rec, c); return true; }
    if (t === 'gate') { setState(rec, 1); return true; }
    if (t === 'barrierGate') { const arm = rec.prop.parts && rec.prop.parts.arm; if (rec.inst) rec.inst(rec); if (arm) { arm.rotation.z = -0.2; arm.rotation.x = 0.5; arm.scale.x = 0.7; } sfx('breakWood', { vol: 0.9 }); return true; }
    if (t === 'alarmBell') { triggerAlarm(rec); return true; }
    if (rec.prop.set) return true;
    return false;
  }
  function drumBurst(rec, c) {
    const S = G.S;
    sfx('boom', { vol: 1 });
    if (!ui.settings.calm) ui.flash('#ffb44a', 180);
    fx.shockwave(V(c.x, 0, c.z), 3);
    fx.sparks(V(c.x, c.y + 0.4, c.z), 20, 6);
    for (let i = 0; i < 8; i++) fx.puff(V(c.x + rnd(-0.4, 0.4), c.y + 0.4, c.z + rnd(-0.4, 0.4)), V(rnd(-1.5, 1.5), rnd(1, 2.6), rnd(-1.5, 1.5)), 0.3, 1.5);
    G.shake = Math.max(G.shake, 0.9);
    after(0.05, () => {
      for (const r of S.phys.records) {
        if (r === rec || r.removed || r.held || r.riding) continue;
        const p = r.body.position, dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz);
        if (d > 2.4) continue;
        api.hitRec(r, 1, V(dx / (d || 1), 0, dz / (d || 1)), 3.2 * (1 - d / 2.6), { shake: false, vol: 0.3 });
      }
      for (const n of S.npcs) { if (!n.gone && n.pos.distanceTo(c) < 2.8) api.knockNpc(n, V(n.pos.x - c.x, 0, n.pos.z - c.z).normalize(), 1.2, 'blast'); }
      api.alarmAt(c, 12);
      breakRow(c, 3.4, { small: true }); // (가까운 창도 연달아)
    });
  }
  function safeSpill(rec, c) {
    sfx('breakMetal', { vol: 1 });
    const bar = GOLD.geo || (GOLD.geo = new THREE.BoxGeometry(0.16, 0.06, 0.08)), gm = GOLD.mat || (GOLD.mat = new THREE.MeshStandardMaterial({ color: '#f0c04a', roughness: 0.25, metalness: 0.85 })); // (한 번만 만든다)
    const S = G.S, q = rec.body.quaternion, yaw = Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y));
    const f = V(Math.sin(yaw), 0, Math.cos(yaw));
    const bonus = Math.round(Math.max(20000, rec.price * 0.08));
    for (let i = 0; i < 6; i++) {
      after(0.08 * i, () => {
        const m = new THREE.Mesh(bar, gm); m.castShadow = true;
        fx.toss(m, V(c.x + f.x * 0.4, 0.5, c.z + f.z * 0.4), V(f.x * rnd(1.5, 3) + rnd(-1, 1), rnd(2, 3.5), f.z * rnd(1.5, 3) + rnd(-1, 1)), 6, S.F.group);
        api.addMoney(bonus, V(c.x + rnd(-0.5, 0.5), 1.4 + i * 0.1, c.z + rnd(-0.5, 0.5)), true, true);
        api.addItem('금고 속 금괴', bonus);
        if (i === 5) sfx('bigMoney', { vol: 0.8 }); else sfx('coin', { vol: 0.6, pitch: 1 + i * 0.08 });
      });
    }
    ui.toast('금고가 열렸다! 금괴가 우르르', 1800);
  }

  // ------------------------------------------------------------- windows + out-throws
  // 유리 칸: 약한 충격(주먹 · 느리게 부딪힌 물건) = 금, 금 간 칸에 한 번 더 · 센 충격(발차기 · 던진 물건 · 필살기 · 날아온 사람)
  // = 와장창. 깨질 때: 조각 수십 개(충격 방향으로 · 안쪽 바닥에도 우수수) + 반짝이 가루, 흔들림 · 짧은 멈칫, 소리 크기 · 높낮이를
  // 조금씩 다르게, 옆 칸에 금이 번지거나(확률) 금 간 옆 칸이 따라 깨진다. 깨진 칸은 물리 몸을 확실히 뺀다 (물건 · 사람이 지나간다)
  const _m0 = new THREE.Matrix4().makeScale(0, 0, 0), _m4 = new THREE.Matrix4(), _cq = new THREE.Quaternion(), _cq2 = new THREE.Quaternion();
  const _cs = V(), _cp = V(), _ZA = V(0, 0, 1), _YA = V(0, 1, 0), _cc = new THREE.Color();
  const fxK = () => clamp(api.fxScale ? api.fxScale() : 1, 0.3, 1);
  const calm = () => !!(api.isCalm && api.isCalm());
  const outN = (W) => (W.axis === 'z' ? V(0, 0, W.side) : V(W.side, 0, 0));
  const bayMid = (W, bay, out = V()) => out.set(bay.x, (W.y0 + W.y1) / 2, bay.z);
  // 칸의 물리 몸 빼기: 기억해 둔 몸 + (혹시 남은) 같은 자리 · 같은 크기의 정적 상자까지 — "보이지 않는 유리"가 남지 않게
  function unbody(S, W, bay) {
    const w = S.phys.world;
    if (bay.body) { bay.body0 = bay.body; w.removeBody(bay.body); bay.body = null; }
    const y = (W.y0 + W.y1) / 2;
    for (let i = w.bodies.length - 1; i >= 0; i--) {
      const b = w.bodies[i], sh = b.shapes[0];
      if (b.mass !== 0 || !sh || !sh.halfExtents) continue;
      if (Math.abs(b.position.x - bay.x) < 1e-3 && Math.abs(b.position.z - bay.z) < 1e-3 && Math.abs(b.position.y - y) < 1e-3) w.removeBody(b);
    }
  }
  function crackBay(S, W, bay, o = {}) {
    if (!bay.intact) return false;
    if (bay.crack >= 1) return breakBay(S, W, bay, o);
    bay.crack = 1;
    const h = W.y1 - W.y0, s = Math.min(W.L || 1.5, h) * rnd(0.72, 0.92);
    const ja = rnd(-0.08, 0.08) * (W.L || 1.5), jy = rnd(-0.12, 0.16) * h, off = -W.side * 0.014;
    if (W.axis === 'z') _cp.set(bay.x + ja, (W.y0 + W.y1) / 2 + jy, W.at + off); else _cp.set(W.at + off, (W.y0 + W.y1) / 2 + jy, bay.z + ja);
    bay.cx = _cp.x; bay.cy = _cp.y; bay.cz = _cp.z;
    if (W.crack) {
      const ry = W.axis === 'z' ? (W.side < 0 ? 0 : PI) : (W.side < 0 ? PI / 2 : -PI / 2);
      _cq.setFromAxisAngle(_YA, ry); _cq2.setFromAxisAngle(_ZA, rnd(0, 2 * PI)); _cq.multiply(_cq2);
      _m4.compose(_cp, _cq, _cs.set(s, s, 1));
      W.crack.setMatrixAt(bay.i, _m4); W.crack.instanceMatrix.needsUpdate = true;
      W.crack.setColorAt(bay.i, _cc.setRGB(0.92, 0.97, 1)); if (W.crack.instanceColor) W.crack.instanceColor.needsUpdate = true;
      W.crack.visible = true;
    }
    const n = outN(W);
    fx.shards(_cp, Math.max(2, Math.round(6 * fxK())), 1.6, n.multiplyScalar(-0.6), 0.032, { plane: W.inner ? null : W, life: 1.4, glint: calm() ? 1.6 : 2.8 });
    fx.sparks(_cp, calm() ? 2 : 5, 2);
    sfx('hitGlass', { vol: rnd(0.75, 0.95) * (o.vol || 1), pitch: rnd(1.05, 1.35) });
    if (!o.quiet) G.shake = Math.max(G.shake, calm() ? 0.06 : 0.2);
    api.alarmAt(V(bay.x, 0, bay.z), 5);
    return true;
  }
  function breakBay(S, W, bay, quiet = false, o = null) {
    if (quiet && typeof quiet === 'object') { o = quiet; quiet = !!o.quiet; }
    o = o || {};
    if (!bay.intact) return false;
    bay.intact = false;
    unbody(S, W, bay);
    W.im.setMatrixAt(bay.i, _m0); W.im.instanceMatrix.needsUpdate = true;
    if (bay.crack && W.crack) {
      W.crack.setMatrixAt(bay.i, _m0); W.crack.instanceMatrix.needsUpdate = true;
      bay.crack = 0;
      if (!W.bays.some((b) => b.crack)) W.crack.visible = false;
    }
    const c = bayMid(W, bay), n = outN(W), k = fxK() * (o.chained ? 0.6 : 1), h = W.y1 - W.y0, L = W.L || 1.5; // (연달아 깨지는 칸은 조각을 줄여 풀이 넘치지 않게)
    // 조각이 날아가는 쪽: 바깥 + 맞은 방향 (안에서 밖으로 친 게 보통)
    const dOut = n.clone();
    if (o.dir) { dOut.x += o.dir.x * 0.6; dOut.z += o.dir.z * 0.6; }
    if (dOut.x * n.x + dOut.z * n.z < 0.4) dOut.copy(n);
    dOut.normalize();
    const box = W.axis === 'z' ? [L * 0.42, h * 0.4, 0.03] : [0.03, h * 0.4, L * 0.42];
    const inw = n.clone().multiplyScalar(-0.9);
    if (W.glass !== false) {
      // 크고 넓게 · 번쩍번쩍 (차분 모드: 덜 튀고 덜 반짝인다). 방 안 칸막이(W.inner)는 양쪽 다 바닥이 있다
      const q = calm() ? 0.7 : 1, glint = calm() ? 1.6 : 3.4, plane = W.inner ? null : W;
      fx.shards(c, Math.round(30 * k), 3.9 * q, dOut, 0.13, { plane, life: 3, box, up: 0.55, spread: 0.75, glint });      // 바깥으로 와장창
      fx.shards(c, Math.round(11 * k), 2.9 * q, dOut, 0.27, { plane, life: 3.2, box, up: 0.5, spread: 0.6, glint });     // 큰 판 조각
      fx.shards(c, Math.round(20 * k), 2.6 * q, inw, 0.115, { plane, life: 4.2, box, up: 0.4, spread: 0.75, glint }); // 안쪽 바닥으로 우수수
      fx.shards(c, Math.round(20 * k), 3.0 * q, dOut.clone().multiplyScalar(0.4), 0.032, { plane, life: 1.6, box, up: 0.9, spread: 1.3, glint: glint * 1.3 }); // 반짝이 가루
    }
    fx.sparks(c, calm() ? 3 : 8, 3.2, dOut);
    if (!o.chained && fx.impact) fx.impact(c, o.big ? 1.6 : 1.25, !calm()); // 맞은 자리 번쩍 + 만화 효과선 (연달아 깨지는 칸은 생략)
    sfx('breakGlass', { vol: (quiet ? 0.55 : 0.95) * rnd(0.85, 1.05) * (o.vol || 1), pitch: rnd(0.86, 1.16) });
    if (!o.chained) {
      G.shake = Math.max(G.shake, calm() ? 0.12 : o.big ? 0.7 : 0.45);
      if (api.hitStop) api.hitStop(o.big ? 'break' : 0.045);
    } else G.shake = Math.max(G.shake, calm() ? 0.05 : 0.22);
    api.addMoney(25000, V(bay.x, (W.y0 + W.y1) / 2 + 0.3, bay.z), false, true);
    api.addItem('유리창', 25000);
    api.emit('break', { type: 'window', tag: null });
    api.alarmAt(V(bay.x, 0, bay.z), 8);
    // 옆 칸으로 번진다: 멀쩡한 칸엔 금이 (반쯤), 금 간 칸은 가끔 따라 와장창 (세 칸까지)
    const depth = o.depth || 0;
    if (depth < 3) for (const j of [bay.i - 1, bay.i + 1]) {
      const nb = W.bays[j]; if (!nb || !nb.intact) continue;
      if (nb.crack) { if (Math.random() < 0.35) after(rnd(0.08, 0.16), () => { if (G.S === S) breakBay(S, W, nb, { chained: true, depth: depth + 1, dir: o.dir, vol: 0.7 }); }); }
      else if (Math.random() < 0.45) after(rnd(0.05, 0.12), () => { if (G.S === S) crackBay(S, W, nb, { quiet: true, vol: 0.55 }); });
    }
    return true;
  }
  // 새 유리 끼우기 (번외 와장창): k = 0 … 1, 위에서 드르륵 내려와 1 이면 다 끼워진다 (떼어 둔 물리 몸을 다시 넣는다)
  function restoreBay(S, W, bay, k = 1) {
    if (bay.intact) return false;
    W.im.setMatrixAt(bay.i, _m4.makeTranslation(bay.x, (W.y0 + W.y1) / 2 + (1 - k) * (W.y1 - W.y0), bay.z)); W.im.instanceMatrix.needsUpdate = true;
    if (k < 1) return true;
    bay.intact = true; bay.crack = 0;
    if (bay.body0) { bay.body = bay.body0; S.phys.world.addBody(bay.body); }
    return true;
  }
  function bayAt(W, x, z) { const a = W.axis === 'z' ? x : z; return W.bays.find((b) => a >= b.a0 && a < b.a1) || null; }
  // 필살기 · 큰 폭발: 가까운 칸부터 한 줄이 연달아 와장창 (거리 R 안)
  function breakRow(c, R = 6, o = {}) {
    const S = G.S; if (!S || !S.F.windows.length) return 0;
    const L = [];
    for (const W of S.F.windows) for (const b of W.bays) if (b.intact) { const d = Math.hypot(b.x - c.x, b.z - c.z); if (d < R) L.push({ W, b, d }); }
    L.sort((p, q) => p.d - q.d);
    L.forEach((e, i) => {
      const fn = () => {
        if (G.S !== S || !e.b.intact) return;
        const dir = V(e.b.x - c.x, 0, e.b.z - c.z); if (dir.lengthSq() > 1e-4) dir.normalize(); else dir.copy(outN(e.W));
        breakBay(S, e.W, e.b, { chained: i > 0, quiet: i > 2, vol: Math.max(0.45, 1 - i * 0.08), big: i === 0 && !o.small, depth: 3, dir });
      };
      if (i === 0 && !o.delay) fn(); else after((o.delay || 0) + i * 0.075, fn);
    });
    return L.length;
  }
  // 번외 와장창의 얇은 유리: 벽을 따라 달리며 비스듬히 쳐도 앞쪽 손 닿는 가장 가까운 칸이 한 방에 깨진다
  function punchFrag(S, f) {
    let best = null, bs = 1e9;
    for (const W of S.F.windows) for (const b of W.bays) {
      if (!b.intact) continue;
      const z = W.axis === 'z', a = clamp(z ? P.pos.x + f.x * 0.5 : P.pos.z + f.z * 0.5, b.a0 + 0.1, b.a1 - 0.1);
      const dx = (z ? a : W.at) - P.pos.x, dz = (z ? W.at : a) - P.pos.z, d = Math.hypot(dx, dz) || 1e-3, dot = (dx * f.x + dz * f.z) / d;
      if (d > 1.6 || (dot < 0.1 && d > 0.5) || dot < -0.3) continue;
      const s = d - dot * 0.7; if (s < bs) { bs = s; best = { W, b, dir: V(dx / d, 0, dz / d) }; }
    }
    return best ? breakBay(S, best.W, best.b, { dir: best.dir, big: true }) : false;
  }
  // 주먹 = 금 (금 간 칸이면 와장창), 발차기 = 한 방에 와장창
  function punchWindow(range = 1.25, kind = 'punch') {
    const S = G.S; if (!S || !S.F.windows.length) return false;
    const f = fwd();
    if (S.F.windows[0].frag) return punchFrag(S, f);
    for (const W of S.F.windows) {
      const c = W.axis === 'z' ? P.pos.z : P.pos.x, sd = W.inner ? (c < W.at ? 1 : -1) : W.side; // (방 안 칸막이는 선 쪽에서 본다)
      const dist = (W.at - c) * sd; // positive = window ahead on the outside side
      const facing = (W.axis === 'z' ? f.z : f.x) * sd;
      if (dist < 0 || dist > range || facing < 0.45) continue;
      const bay = bayAt(W, P.pos.x + f.x * dist, P.pos.z + f.z * dist);
      if (bay && bay.intact) {
        if (kind === 'kick') breakBay(S, W, bay, { dir: f.clone(), big: true });
        else crackBay(S, W, bay, { dir: f.clone() });
        return true;
      }
    }
    return false;
  }
  function updateWindows(S, dt) {
    const F = S.F;
    if (F.windows.length) {
      const t = S.phys.time;
      for (const r of S.phys.records) {
        if (r.removed || r.held || r.fixed || r.energized < t) continue;
        const v = r.body.velocity, p = r.body.position;
        for (const W of F.windows) {
          const vw = W.axis === 'z' ? v.z : v.x, sd = W.inner ? (vw < 0 ? -1 : 1) : W.side, vn = vw * sd;
          if (vn < 1.6) continue;
          const d = ((W.axis === 'z' ? p.z : p.x) - W.at) * sd; // < 0 inside
          if (d < -0.25 - vn * dt * 2 - Math.max(r.hx, r.hz) || d > 0.1) continue;
          if (p.y < W.y0 - 0.1 || p.y > W.y1 + 0.2) continue;
          const bay = bayAt(W, p.x, p.z);
          if (!bay || !bay.intact) continue;
          // 센 물건은 유리를 깨고 그대로 나간다, 느리거나 아주 가벼운 건 금만 (같은 물건은 잠깐 쉬었다가)
          if (vn >= 3.2 && r.mass >= 0.2) breakBay(S, W, bay, { dir: _w.set(v.x, 0, v.z).normalize().clone() });
          else if ((r._glassT || 0) < t) { r._glassT = t + 0.6; crackBay(S, W, bay, { quiet: true }); }
        }
      }
    }
    // anything past an out-zone falls out of the building
    if (!F.outZones.length) return;
    for (const r of S.phys.records) {
      if (r.removed || r.held || r.fixed || r.out || r.riding) continue;
      const p = r.body.position;
      for (const Z of F.outZones) {
        const d = ((Z.axis === 'z' ? p.z : p.x) - Z.at) * Z.side;
        const a = Z.axis === 'z' ? p.x : p.z;
        if (d > 0.35 && a >= Z.from && a <= Z.to) { goOut(S, r, Z); break; }
      }
    }
  }
  function goOut(S, rec, Z) {
    rec.out = true;
    rec.body.collisionResponse = false;
    rec.body.wakeUp();
    // 밖으로 쭉 빠져나가며 떨어지는 게 보이게: 바깥쪽 속도를 조금 더 (아래로는 중력)
    const v = rec.body.velocity, vn = (Z.axis === 'z' ? v.z : v.x) * Z.side;
    if (vn < 3) { if (Z.axis === 'z') v.z += (3 - vn) * Z.side; else v.x += (3 - vn) * Z.side; }
    v.y = Math.min(v.y, 1.2);
    rec.energized = 0;
    sfx('fallWhistle', { vol: 0.6, pitch: rnd(0.9, 1.1) });
    const name = rec.name, price = rec.price;
    const rest = Math.max(0, price - rec.paid);
    const bonus = Math.max(5000, Math.round(price * 0.3));
    api.emit('out', rec);
    // remembered for the street below: it lies on the plaza as a wreck when you walk out (floors/street.js)
    const OW = G.outWrecks || (G.outWrecks = []);
    if (OW.length < 12 && G.floorKind !== 'street') OW.push({ type: rec.type, opts: (rec.sp && rec.sp.opts) || {}, from: G.floorKind });
    after(1.5, () => {
      if (!G.S) return;
      if (!rec.removed) S.phys.remove(rec);
      sfx('farCrash', { vol: 0.9 });
      G.shake = Math.max(G.shake, 0.25);
      rec.paid = price; rec.destroyed = true;
      const amt = rest + bonus;
      const at = V(P.pos.x, 2.0, P.pos.z);
      api.addMoney(amt, at, false, true);
      api.addItem('창밖 투척: ' + name, amt);
      ui.toast(`${Z.label || '밖으로!'} ${name} +${Math.round(amt).toLocaleString('ko-KR')}원`, 1800);
    });
  }

  // ------------------------------------------------------------- per tick
  function update(dt, attackDown) {
    const S = G.S; if (!S) return { thrust: 0 };
    prep(S);
    updateAds(S, dt);
    updateBrk(S, dt);
    updateRain(S, dt);
    updateWindows(S, dt);
    if (P.y <= 0.02 && T.flew && !(P.held && WEAPON[P.held.type] === 'spray' && attackDown)) T.flew = false;
    return updateSpray(dt, attackDown);
  }
  function onFloorLeave() {
    if (T.ride) dismount();
    T.sprayT = 0; T.sprayV.set(0, 0, 0);
    if (fx.clearShards) fx.clearShards(); // (유리 조각은 층 밖 fx 에 있다: 다음 층에 떠 보이지 않게)
  }
  function reset() { T.ride = null; T.spray = 0; T.sprayT = 0; T.flew = false; T.sprayV.set(0, 0, 0); }
  function state() {
    const S = G.S, st = S && S.toy;
    return {
      ride: T.ride ? { kind: T.ride.kind, speed: +Math.hypot(T.ride.vel.x, T.ride.vel.z).toFixed(2), fork: +T.ride.fork.toFixed(2), carried: T.ride.carried ? T.ride.carried.type : null } : null,
      weapon: P.held && WEAPON[P.held.type] ? P.held.type : null, spray: +T.spray.toFixed(2), flying: P.y > 0.4 && T.sprayT > 0,
      alarm: st ? { on: st.alarmT > 0, rain: st.rainT > 0, alarmed: st.alarmed } : null,
      windows: S ? S.F.windows.map((W) => W.bays.filter((b) => !b.intact).length) : [],
      cracks: S ? S.F.windows.map((W) => W.bays.filter((b) => b.intact && b.crack).length) : [],
    };
  }

  return {
    T, candidate, heldText, isWeapon, mount, dismount, updateRide, riding: () => !!T.ride, attack, special, update,
    afterHit, onDestroy, punchWindow, triggerAlarm, restoreBay, breakBay, crackBay, breakRow, onFloorLeave, reset, state, prep, setState,
    sprayPush: () => T.sprayV,
  };
}
