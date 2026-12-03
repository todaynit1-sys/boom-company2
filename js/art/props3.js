// 회사 뿌개기 — props3: 단계별로 부서지는 구조물. props2.js 의 도우미 · 재질 캐시(K)를 그대로 쓰고, level.js 가
// addProps(D3) 로 props2 목록에 더한다 (가격은 props2 와 같은 ×10 단위 → level.js 가 0.1 배).
//
// 공통 약속 (toys.js → brkHit / brkBreak 가 읽는다):
//   brk      반응 종류 'glass' | 'elec' | 'water' | 'cans' | 'stone' | 'metal' | 'paper' (소리 · 조각 · 불똥)
//   hp       체력 (주먹 1, 발차기 2). 남은 체력 85 · 58 · 30 % 에서 set(1) · set(2) · set(3), 0 이면 set('broken')
//   fxAt     효과가 나오는 점 (만든 좌표 = 바닥 가운데 기준)
//   parts.root   위 좌표의 기준 Object3D
//   parts.drops  { 1: [obj], 2: [...], 3: [...], broken: [...] } — 그 단계에서 떨어져 나가는 부분 (복제해서 던지고, 원본은 set 이 숨긴다)
//   parts.bits   { make: () => Mesh, at: [x,y,z], n: { 2: 3, broken: 8 } } — 우르르 쏟아지는 작은 것들 (캔 · 타일 · 동전)
//   parts.cash   { n, amt, label } — 부서질 때 쏟아지는 보너스 돈 (정산기 동전통)
//   live     { 2: { k, sec, at, dir }, broken: {...} } — 한동안 계속되는 효과: k = 'smoke' | 'spark' | 'jet' | 'drip'
//   tick(dt) 무너지는 움직임 (부서진 뒤 toys 가 매 틱 부른다): 'land' = 바닥에 닿음(먼지 · 쿵), 'done' = 끝
// 화면 비용: 움직이는 부분은 재질별로 bake 해서 한 덩어리로, 바닥에 놓이는 것들은 noCast 로 놓는다.
import * as THREE from 'three';
import { K } from './props2.js';
import { rng } from './tex.js';

const { M, G, boxG, cylG, planeG, torG, add, B, RB, C, S, noShadow, dyn, grp, rod, texMat, glowMat, fitText, rrect, polyG, bake, T, crackMat } = K;
const PI = Math.PI;
const D3 = {};

// 축(px,py,pz)을 중심으로 돌릴 수 있는 덩어리: build(loose) 는 부모 좌표 그대로 그리고, 재질별로 합쳐 dyn 그룹에 담는다
function pivot(parent, px, py, pz, build) {
  const body = dyn(grp(parent, px, py, pz));
  const loose = new THREE.Group(); loose.position.set(-px, -py, -pz);
  build(loose);
  bake(loose, body);
  return body;
}
const glassM = () => M('#cfe6ee', 0.05, 0, { transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false }, 'glass3');
// 바닥에 흩어진 유리 조각 (부서진 뒤에만 보임)
function floorShards(parent, key, w, d, n, seed, z0 = 0) {
  const grpS = dyn(grp(parent)); grpS.visible = false;
  const sm = M('#cfeefa', 0.05, 0, { transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }, 'shard3');
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    const s = 0.06 + r() * 0.1;
    noShadow(add(grpS, polyG(key + (i % 5), [[0, 0, 0], [s, 0, 0.01], [s * 0.4, 0, s * 0.8]]), sm, (r() - 0.5) * w, 0.006, z0 + (r() - 0.5) * d, 0, r() * 6, 0));
  }
  return grpS;
}
const easeIn = (k) => k * k;

// ================================================================= 유리 칸막이 · 회의실 유리벽 (한 장)
// 금 1 → 2 → 3 (판이 살짝 휜다) → 와장창: 판이 사라지고 바닥에 유리 조각, 틀만 남는다
D3.glassPane = (g, o) => {
  const w = o.w || 1.4, h = o.h || 2.7;
  const al = M('#b7bcc3', 0.35, 0.45);
  B(g, w, 0.06, 0.08, al, 0, 0, 0); B(g, w, 0.06, 0.08, al, 0, h - 0.06, 0);
  for (const sx of [-1, 1]) B(g, 0.045, h, 0.075, al, sx * (w / 2 - 0.022), 0, 0);
  const ph = h - 0.12, pw = w - 0.09;
  const pane = dyn(grp(g, 0, 0.06, 0));
  // 유리 + 반투명 띠(부딪힘 방지 시트)를 한 장의 텍스처로 (그리기 1번)
  const gm = texMat('glassFrost3', 32, 256, (x, W, H) => {
    x.clearRect(0, 0, W, H);
    x.fillStyle = 'rgba(214,236,244,0.2)'; x.fillRect(0, 0, W, H);
    x.fillStyle = 'rgba(255,255,255,0.72)'; x.fillRect(0, H * 0.5, W, H * 0.09);
    x.fillStyle = 'rgba(255,255,255,0.35)'; x.fillRect(0, H * 0.62, W, H * 0.015);
  }, { transparent: true, side: THREE.DoubleSide, depthWrite: false }, 0.05);
  noShadow(add(pane, boxG(pw, ph, 0.012), gm, 0, ph / 2, 0)).renderOrder = 2;
  const crack = noShadow(add(pane, planeG(pw, ph), crackMat(1), 0, ph / 2, 0.008));
  crack.visible = false; crack.renderOrder = 3;
  const crackB = noShadow(add(pane, planeG(pw, ph), crackMat(1), 0, ph / 2, -0.008, 0, PI, 0));
  crackB.visible = false; crackB.renderOrder = 3;
  let shards;
  return {
    name: o.name || '유리 칸막이', mass: 0, price: o.price || 450000, material: 'glass', hp: 5, brk: 'glass',
    fxAt: [0, 1.3, 0.05], parts: { root: g },
    after() { shards = floorShards(g, 'gpS', w, 1.3, 14, 31); },
    set(s) {
      if (s === 'broken') { pane.visible = false; if (shards) shards.visible = true; return; }
      const st = Math.max(0, Math.min(3, s | 0));
      crack.visible = crackB.visible = st > 0;
      if (st) crack.material = crackB.material = crackMat(st);
      pane.rotation.x = st >= 3 ? 0.03 : st >= 2 ? 0.012 : 0;
    },
  };
};

// ================================================================= 서버 랙 (7층 구석)
// 1: 불빛 깜빡 + 불똥 · 2: 앞문이 열리고 연기 · 3: 앞으로 기운다 · 부서짐: 쓰러지듯 기울고 문 떨어짐, 연기 · 불똥이 한동안
const SRV = { W: 0.64, H: 2.0, D: 0.9 };
D3.serverRack = (g) => {
  const { W, H, D } = SRV;
  const blk = M('#1c1e23', 0.45, 0.5), side = M('#2a2d34', 0.5, 0.45);
  const front = texMat('srvFront', 128, 256, (x, w, h) => {
    x.fillStyle = '#121418'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 14; i++) {
      const y = 6 + i * 17.6;
      x.fillStyle = i % 4 === 3 ? '#2b2f37' : '#3a3f48'; x.fillRect(6, y, w - 12, 15);
      x.fillStyle = '#1b1e23'; for (let k = 0; k < 6; k++) x.fillRect(12 + k * 13, y + 3, 10, 9);
      x.fillStyle = '#7d848f'; x.fillRect(w - 26, y + 5, 14, 2);
    }
  }, {}, 0.5);
  const ledOn = glowMat('srvLed', 32, 128, (x, w, h) => {
    x.fillStyle = '#05070a'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 14; i++) for (let k = 0; k < 3; k++) { x.fillStyle = ['#3dff7a', '#3dff7a', '#ffb02e', '#3dd0ff'][(i + k * 3) % 4]; x.fillRect(4 + k * 9, 5 + i * 8.8, 5, 3); }
  }, 1.6);
  const ledRed = glowMat('srvLedR', 32, 128, (x, w, h) => {
    x.fillStyle = '#05070a'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 14; i++) for (let k = 0; k < 3; k++) { x.fillStyle = (i * 7 + k) % 3 ? '#ff2a1a' : '#2a0a08'; x.fillRect(4 + k * 9, 5 + i * 8.8, 5, 3); }
  }, 1.8);
  const ledOff = M('#07080a', 0.6, 0, null, 'srvLedOff');
  // 뒤 아래 모서리를 축으로 앞으로 기울 수 있는 몸통
  const body = pivot(g, 0, 0, -D / 2, (L) => {
    RB(L, W, H, D, 0.02, blk, 0, 0, 0, 1);
    for (const sx of [-1, 1]) B(L, 0.012, H - 0.12, D - 0.1, side, sx * (W / 2 + 0.002), 0.06, 0);
    noShadow(add(L, planeG(W - 0.1, H - 0.18), front, 0, H / 2, D / 2 + 0.004));
    B(L, W + 0.04, 0.08, D + 0.04, side, 0, H - 0.04, 0);
    B(L, W + 0.04, 0.06, D + 0.04, side, 0, 0, 0);
  });
  const led = noShadow(add(body, planeG(0.09, H - 0.24), ledOn, W / 2 - 0.1, H / 2, D + 0.006));
  // 앞문 (철망 유리): 왼쪽 경첩 (몸통 좌표)
  const door = pivot(body, -W / 2 + 0.01, 0.07, D + 0.03, (L) => {
    B(L, W - 0.02, 0.05, 0.025, blk, 0, 0.07, D + 0.03); B(L, W - 0.02, 0.05, 0.025, blk, 0, H - 0.12, D + 0.03);
    for (const sx of [-1, 1]) B(L, 0.05, H - 0.14, 0.025, blk, sx * (W / 2 - 0.035), 0.07, D + 0.03);
    noShadow(add(L, planeG(W - 0.1, H - 0.24), M('#8fa7b8', 0.1, 0.3, { transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }, 'srvDoorG'), 0, H / 2, D + 0.03));
    B(L, 0.03, 0.22, 0.04, M('#b9bfc6', 0.3, 0.7), W / 2 - 0.08, H / 2 - 0.1, D + 0.05);
  });
  let lit = 'on', fall = 0, fallV = 0, landed = false;
  const seed = Math.random() * 50;
  led.onBeforeRender = () => {
    if (lit === 'on') return;
    const t = performance.now() / 1000, hsh = Math.abs(Math.sin(Math.floor(t * 12) * 12.9898 + seed) * 43758.5453 % 1);
    led.material = lit === 'off' ? ledOff : lit === 'red' ? (hsh < 0.3 ? ledOff : ledRed) : (hsh < 0.25 ? ledOff : ledOn);
  };
  return {
    name: '서버 랙', mass: 0, price: 2500000, material: 'metal', hp: 10, brk: 'elec',
    fxAt: [0, 1.4, D / 2 + 0.05], parts: { root: g, drops: { broken: [door] } },
    live: { 2: { k: 'smoke', sec: 5, at: [0, H - 0.1, 0.1] }, 3: { k: 'spark', sec: 6, at: [0.1, 1.2, D / 2] }, broken: { k: 'smoke', sec: 10, at: [0, 1.2, D / 2 + 0.1] } },
    set(s) {
      if (s === 'broken') { door.visible = false; lit = 'off'; led.material = ledOff; fall = 0.06; return; }
      const st = Math.max(0, Math.min(3, s | 0));
      lit = st >= 2 ? 'red' : st >= 1 ? 'flicker' : 'on';
      door.rotation.y = st >= 2 ? -1.15 : st >= 1 ? -0.12 : 0;
      body.rotation.x = st >= 3 ? 0.06 : 0;
    },
    // 부서진 뒤: 앞으로 0.32 rad 까지 기울다 앞 모서리가 바닥에 걸려 멈춘다
    tick(dt) {
      if (landed) return 'done';
      fallV += dt * 2.6; fall = Math.min(0.32, fall + fallV * dt);
      body.rotation.x = fall;
      if (fall >= 0.32) { landed = true; return 'land'; }
      return null;
    },
  };
};

// ================================================================= 음료 자판기 (부서지는 판)
// 1: 앞 유리 금 · 2: 불빛 깜빡, 캔이 몇 개 굴러 나옴 · 3: 앞으로 기움, 캔 더 · 부서짐: 유리 없음, 캔 와르르, 불 꺼짐
const VEND_CANS = ['#e0322c', '#f2b021', '#3fa34d', '#2f6fd6', '#f2f2f2', '#8a4fd0'];
let canGeo = null;
function canMesh() {
  if (!canGeo) canGeo = new THREE.CylinderGeometry(0.033, 0.033, 0.12, 10);
  const m = new THREE.Mesh(canGeo, M(VEND_CANS[(Math.random() * VEND_CANS.length) | 0], 0.35, 0.3));
  m.castShadow = false; m.receiveShadow = true;
  return m;
}
D3.drinkVend = (g, o) => {
  const W = 0.95, H = 1.9, D = 0.78, col = o.color || '#c8352b';
  const bodyM = M(col, 0.42, 0.1), dark = M('#25272c', 0.5), trim = M('#d9dde2', 0.4, 0.3);
  const disp = texMat('dvFront', 192, 288, (x, w, h) => {
    const gr = x.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#f4f7fa'); gr.addColorStop(1, '#d6dee6'); x.fillStyle = gr; x.fillRect(0, 0, w, h);
    for (let r = 0; r < 4; r++) {
      const y = 18 + r * 66;
      for (let c = 0; c < 6; c++) {
        x.fillStyle = VEND_CANS[(r * 2 + c) % 6]; rrect(x, 10 + c * 30, y, 22, 42, 5); x.fill();
        x.fillStyle = 'rgba(255,255,255,0.45)'; x.fillRect(14 + c * 30, y + 4, 4, 34);
        x.fillStyle = '#2b2e34'; x.fillRect(12 + c * 30, y + 48, 18, 9);
        x.fillStyle = '#ff7a2a'; x.font = 'bold 8px sans-serif'; x.fillText(String(9 + (c % 4) * 3) + '00', 13 + c * 30, y + 55);
      }
      x.fillStyle = '#b9c0c8'; x.fillRect(4, y + 59, w - 8, 3);
    }
  }, {}, 0.5);
  const signOn = glowMat('dvSign', 256, 52, (x, w, h) => {
    x.fillStyle = '#1d4f9a'; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; fitText(x, '시원한 음료 · 커피', w / 2, h / 2 + 2, w - 20, 30);
  }, 0.75);
  const signOff = M('#1a2a44', 0.6, 0, null, 'dvSignOff');
  const body = pivot(g, 0, 0, -D / 2, (L) => {
    RB(L, W, H, D, 0.03, bodyM, 0, 0, 0, 1);
    B(L, W - 0.06, H - 0.12, 0.02, M('#f2f4f6', 0.45), 0, 0.06, D / 2);
    noShadow(add(L, planeG(0.6, 1.14), disp, -0.1, 1.15, D / 2 + 0.012));
    B(L, 0.18, 0.55, 0.02, trim, 0.32, 1.05, D / 2 + 0.01);
    B(L, 0.09, 0.11, 0.015, dark, 0.32, 1.12, D / 2 + 0.025);
    B(L, 0.55, 0.2, 0.05, dark, -0.1, 0.16, D / 2 - 0.01);
  });
  // (아래는 몸통 좌표: z 0 = 뒷면)
  const sign = noShadow(add(body, planeG(0.84, 0.17), signOn, 0, 1.79, D + 0.012));
  const glass = noShadow(add(body, planeG(0.6, 1.14), M('#cfe6ee', 0.05, 0, { transparent: true, opacity: 0.22, depthWrite: false }, 'dvGlass'), -0.1, 1.15, D + 0.024));
  glass.renderOrder = 2;
  const crack = noShadow(add(body, planeG(0.6, 1.14), crackMat(1), -0.1, 1.15, D + 0.03));
  crack.visible = false; crack.renderOrder = 3;
  let lit = 'on', fall = 0, fallV = 0, done = false;
  const seed = Math.random() * 50;
  sign.onBeforeRender = () => {
    if (lit === 'on') return;
    const hsh = Math.abs(Math.sin(Math.floor(performance.now() / 90) * 12.9898 + seed) * 43758.5453 % 1);
    sign.material = lit === 'off' ? signOff : hsh < (lit === 'dying' ? 0.75 : 0.3) ? signOff : signOn;
  };
  return {
    name: '음료 자판기', mass: 0, price: 1200000, material: 'metal', hp: 9, brk: 'cans',
    fxAt: [-0.1, 1.1, D / 2 + 0.05], parts: { root: g, bits: { make: canMesh, at: [-0.1, 0.35, D / 2 + 0.1], n: { 2: 3, 3: 4, broken: 9 } } },
    live: { broken: { k: 'spark', sec: 4, at: [0.32, 1.3, D / 2 + 0.05] } },
    set(s) {
      if (s === 'broken') { glass.visible = false; crack.visible = false; lit = 'off'; sign.material = signOff; fall = 0.1; return; }
      const st = Math.max(0, Math.min(3, s | 0));
      crack.visible = st > 0; if (st) crack.material = crackMat(st);
      lit = st >= 3 ? 'dying' : st >= 2 ? 'flicker' : 'on';
      body.rotation.x = st >= 3 ? 0.07 : 0;
    },
    tick(dt) {
      if (done) return 'done';
      fallV += dt * 3; fall = Math.min(0.24, fall + fallV * dt); body.rotation.x = fall;
      if (fall >= 0.24) { done = true; return 'land'; }
      return null;
    },
  };
};

// ================================================================= 청동 조형물 (돌 받침 + 청동 조각 셋)
// 1: 맨 위 공이 기우뚱 · 2: 공이 굴러 떨어진다 · 3: 고리가 기운다 · 부서짐: 고리 · 각기둥이 떨어지고 받침만
D3.sculpture = (g) => {
  const stone = M('#cfc8bc', 0.75), stoneD = M('#a9a296', 0.8), bronze = M('#a8743c', 0.32, 0.75), bronzeD = M('#6f4a26', 0.4, 0.7);
  RB(g, 1.0, 0.12, 1.0, 0.02, stoneD, 0, 0, 0, 1);
  RB(g, 0.82, 0.78, 0.82, 0.02, stone, 0, 0.12, 0, 1);
  B(g, 0.84, 0.04, 0.84, stoneD, 0, 0.9, 0);
  const plate = texMat('sculpPlate', 192, 64, (x, w, h) => {
    x.fillStyle = '#d8b25a'; rrect(x, 2, 2, w - 4, h - 4, 6); x.fill();
    x.fillStyle = '#3b2a12'; fitText(x, '도약 · 2026', w / 2, 24, w - 20, 22); fitText(x, '창립 30주년 기념', w / 2, 46, w - 20, 14, 'normal');
  }, {}, 0.35);
  noShadow(add(g, planeG(0.42, 0.14), plate, 0, 0.62, 0.412));
  const y0 = 0.94;
  // 비틀린 각기둥 (아래), 고리 (가운데), 공 (위) — 각자 떨어질 수 있게 따로
  const prism = pivot(g, 0, y0, 0, (L) => {
    add(L, G('sculpPrism', () => { const ge = new THREE.CylinderGeometry(0.16, 0.22, 0.9, 4, 3); ge.translate(0, 0.45, 0); const p = ge.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), a = y * 0.9; const x = p.getX(i), z = p.getZ(i); p.setXYZ(i, x * Math.cos(a) - z * Math.sin(a), y, x * Math.sin(a) + z * Math.cos(a)); } ge.computeVertexNormals(); return ge; }), bronze, 0, y0, 0);
  });
  const ring = pivot(g, 0, y0 + 0.9, 0, (L) => {
    add(L, torG(0.36, 0.06, 10, 28), bronze, 0, y0 + 0.9 + 0.36, 0);
    add(L, torG(0.2, 0.035, 8, 22), bronzeD, 0, y0 + 0.9 + 0.36, 0, 0, PI / 2, 0);
  });
  const ball = pivot(g, 0, y0 + 1.6, 0, (L) => { S(L, bronze, 0, y0 + 1.6 + 0.17, 0, 0.17, 0.17, 0.17, 18, 12); });
  return {
    name: '청동 조형물', mass: 0, price: 2000000, material: 'metal', hp: 10, brk: 'metal',
    fxAt: [0, 1.6, 0.2], parts: { root: g, drops: { 2: [ball], broken: [ring, prism] } },
    set(s) {
      if (s === 'broken') { ball.visible = ring.visible = prism.visible = false; return; }
      const st = Math.max(0, Math.min(3, s | 0));
      ball.visible = st < 2; ball.rotation.z = st >= 1 ? 0.25 : 0; ball.position.x = st >= 1 ? 0.05 : 0;
      ring.rotation.z = st >= 3 ? -0.32 : 0; ring.rotation.x = st >= 3 ? 0.12 : 0;
      prism.rotation.z = st >= 3 ? 0.06 : 0;
    },
  };
};

// ================================================================= 행사장 스피커 타워 (트러스 + 매단 스피커 둘)
// 1: 스피커가 흔들 · 2: 아래 스피커가 떨어짐 · 3: 트러스가 휜다 · 부서짐: 타워가 옆으로 쓰러진다 (쿵 + 먼지)
// o.left: 스피커 팔이 -x 쪽 (무대 반대편 타워) — 쓰러지는 쪽도 팔 쪽
D3.speakerTower = (g, o) => {
  const H = o.h || 3.4, ax = o.left ? -1 : 1;
  const alu = M('#c4c8ce', 0.35, 0.6), base = M('#2a2c31', 0.6, 0.3), spk = M('#1c1d21', 0.7);
  const grille = texMat('spkGrille3', 128, 64, (x, w, h) => {
    x.fillStyle = '#1c1d21'; x.fillRect(0, 0, w, h); x.fillStyle = '#0c0d10';
    for (let i = 0; i < 32; i++) for (let j = 0; j < 16; j++) { x.beginPath(); x.arc(2 + i * 4 + (j % 2) * 2, 2 + j * 4, 1.3, 0, 7); x.fill(); }
    x.fillStyle = '#c9ced4'; x.fillRect(w - 22, h - 9, 16, 4);
  }, {}, 0.8);
  RB(g, 0.9, 0.08, 0.9, 0.02, base, 0, 0, 0, 1);
  // 트러스 기둥 (바닥 모서리를 축으로 옆으로 쓰러진다)
  const px = ax * 0.18, py = 0.08;
  const tower = pivot(g, px, py, 0, (L) => {
    const a = 0.14;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) C(L, 0.022, 0.022, H - 0.08, alu, sx * a, 0.08, sz * a, 8);
    for (let y = 0.3; y < H - 0.2; y += 0.42) {
      for (const sz of [-1, 1]) rod(L, 0.01, alu, [-a, y, sz * a], [a, y + 0.38, sz * a], 6);
      for (const sx of [-1, 1]) rod(L, 0.01, alu, [sx * a, y, -a], [sx * a, y + 0.38, a], 6);
    }
    B(L, 0.42, 0.06, 0.42, alu, 0, H - 0.06, 0);
    B(L, 0.9, 0.06, 0.08, alu, ax * 0.2, H - 0.12, 0); // 팔 (스피커를 매단다)
  });
  // 매단 스피커: 만든 좌표로 그리고, 타워 좌표(축만큼 빼기)에 단다
  const hang = (y) => {
    const s2 = pivot(tower, ax * 0.5 - px, H - 0.12 - py, 0, (L) => {
      L.position.set(-ax * 0.5, -(H - 0.12), 0);
      rod(L, 0.008, M('#9aa0a7', 0.4, 0.6), [ax * 0.5, H - 0.12, 0], [ax * 0.5, y + 0.42, 0], 5);
      RB(L, 0.56, 0.42, 0.5, 0.03, spk, ax * 0.5, y, 0, 1);
      noShadow(add(L, planeG(0.5, 0.36), grille, ax * 0.5, y + 0.21, 0.252));
    });
    return s2;
  };
  const spkA = hang(H - 0.7), spkB = hang(H - 1.18);
  let st = 0, fall = 0, fallV = 0, done = false;
  if (spkA.children[0]) spkA.children[0].onBeforeRender = () => {
    if (st < 1 || st > 3) return;
    const sw = Math.sin(performance.now() / 260) * (0.05 + st * 0.03);
    spkA.rotation.z = sw; spkB.rotation.z = -sw * 0.8;
  };
  return {
    name: '스피커 타워', mass: 0, price: 1800000, material: 'metal', hp: 10, brk: 'metal',
    fxAt: [ax * 0.2, 1.4, 0.1], parts: { root: g, drops: { 2: [spkB], broken: [spkA] } },
    set(s) {
      if (s === 'broken') { st = 4; spkA.visible = spkB.visible = false; return; }
      st = Math.max(0, Math.min(3, s | 0));
      spkB.visible = st < 2;
      tower.rotation.z = st >= 3 ? -ax * 0.07 : 0;
    },
    tick(dt) {
      if (done) return 'done';
      fallV += dt * 5.5; fall = Math.min(1.42, fall + fallV * dt);
      tower.rotation.z = -ax * (0.07 + easeIn(fall / 1.42) * 1.35);
      if (fall >= 1.42) { done = true; return 'land'; }
      return null;
    },
  };
};

// ================================================================= 소화전함 (벽걸이, 빨간 함)
// 1: 문이 찌그러짐 · 2: 문이 열리고 호스가 늘어진다 · 3: 노즐에서 물이 샌다 · 부서짐: 문이 떨어지고 물줄기가 한동안 뿜는다
D3.hydrantBox = (g) => {
  const W = 0.72, H = 0.95, Dp = 0.22;
  const red = M('#cf2a24', 0.45, 0.15), redD = M('#8f1d19', 0.5), steel = M('#b9bfc6', 0.35, 0.6);
  B(g, W, H, 0.03, redD, 0, 0, 0.015);
  for (const sx of [-1, 1]) B(g, 0.03, H, Dp, red, sx * (W / 2 - 0.015), 0, Dp / 2);
  for (const y of [0, H - 0.03]) B(g, W, 0.03, Dp, red, 0, y, Dp / 2);
  add(g, torG(0.2, 0.05, 8, 22), M('#e9e3d2', 0.8), -0.08, 0.5, 0.11);
  C(g, 0.03, 0.03, 0.1, steel, -0.08, 0.45, 0.11, 10, PI / 2, 0, 0);
  B(g, 0.12, 0.16, 0.06, steel, 0.22, 0.58, 0.07);
  const hose = dyn(grp(g)); hose.visible = false;
  const label = texMat('hydLabel', 128, 64, (x, w, h) => {
    x.fillStyle = '#cf2a24'; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; fitText(x, '소화전', w / 2, 24, w - 16, 28); fitText(x, '비상시 문을 여세요', w / 2, 50, w - 16, 12, 'normal');
  }, {}, 0.5);
  const door = pivot(g, -W / 2 + 0.02, 0, Dp, (L) => {
    B(L, W - 0.04, H - 0.04, 0.025, red, 0, 0.02, Dp);
    noShadow(add(L, planeG(0.4, 0.2), label, 0, 0.72, Dp + 0.0135));
    noShadow(add(L, planeG(0.42, 0.3), M('#bfe0ee', 0.1, 0.2, { transparent: true, opacity: 0.45, depthWrite: false }, 'hydWin'), 0, 0.38, Dp + 0.0135));
    B(L, 0.03, 0.12, 0.03, steel, W / 2 - 0.08, 0.4, Dp + 0.02);
  });
  return {
    name: '소화전함', mass: 0, price: 400000, material: 'metal', hp: 6, brk: 'water', mount: 'wall',
    fxAt: [0, 0.5, Dp + 0.05], parts: { root: g, drops: { broken: [door] } },
    live: { 3: { k: 'drip', sec: 6, at: [0.1, 0.25, Dp + 0.2] }, broken: { k: 'jet', sec: 7, at: [0.1, 0.3, Dp + 0.25], dir: [0.15, 0.25, 1] } },
    after() {
      // 늘어진 호스: 함에서 바닥까지
      const hm = M('#e9e3d2', 0.8);
      rod(hose, 0.035, hm, [-0.08, 0.5, 0.18], [0.0, 0.2, 0.42], 8);
      rod(hose, 0.035, hm, [0.0, 0.2, 0.42], [0.1, 0.03, 0.75], 8);
      C(hose, 0.03, 0.02, 0.18, steel, 0.1, 0.03, 0.8, 10, PI / 2, 0, 0);
    },
    set(s) {
      if (s === 'broken') { door.visible = false; hose.visible = true; return; }
      const st = Math.max(0, Math.min(3, s | 0));
      door.rotation.y = st >= 2 ? -1.9 : st >= 1 ? -0.08 : 0;
      door.rotation.x = st === 1 ? 0.04 : 0;
      hose.visible = st >= 2;
    },
  };
};

// ================================================================= 기둥 마감재 (대리석 타일을 붙인 기둥)
// 단계마다 타일이 우수수 떨어져 시멘트 기둥이 드러난다 (타일 메시 한 장의 모양만 바꾼다 → 그리기 1번)
const CLAD_KEEP = [1, 0.72, 0.42, 0.14, 0];
function cladGeo(h, stage) {
  return G('clad' + h + ':' + stage, () => {
    const r = rng(41), list = [], rows = Math.round(h / 0.6), th = 0.045, s = 0.6, tw = s / 2 - 0.006, ry = h / rows - 0.008;
    for (let f = 0; f < 4; f++) for (let row = 0; row < rows; row++) for (let c = 0; c < 2; c++) {
      // 같은 씨앗이라 단계가 올라가도 순서가 같다 (아래쪽 타일이 조금 먼저)
      const keepScore = r() * 0.8 + (row / rows) * 0.25 + (c === 0 ? 0.05 : 0);
      if (keepScore > CLAD_KEEP[stage] * 1.05) continue;
      const bg = new THREE.BoxGeometry(tw, ry, th).toNonIndexed();
      bg.translate(-s / 4 + c * s / 2, row * (h / rows) + ry / 2 + 0.004, s / 2 - th / 2);
      bg.rotateY(f * PI / 2);
      list.push(bg);
    }
    if (!list.length) list.push(new THREE.BoxGeometry(0.001, 0.001, 0.001).toNonIndexed());
    const m = K.mergeGeo(list); list.forEach((x) => x.dispose()); return m;
  });
}
D3.cladPillar = (g, o) => {
  const h = o.h || 3.0, col = o.color || '#d8cdbf';
  const conc = M('#8f8b84', 0.95, 0, null, 'cladConc'), concX = texMat('cladConcX', 128, 256, (x, w, hh) => {
    x.fillStyle = '#8a857d'; x.fillRect(0, 0, w, hh);
    const r = rng(9); for (let i = 0; i < 900; i++) { x.fillStyle = r() < 0.5 ? '#77736c' : '#9c978f'; x.fillRect(r() * w, r() * hh, 2, 2); }
    x.strokeStyle = '#3d3b37'; x.lineWidth = 2;
    for (let k = 0; k < 5; k++) { x.beginPath(); let px = r() * w, py = r() * hh; x.moveTo(px, py); for (let j = 0; j < 6; j++) { px += (r() - 0.5) * 40; py += r() * 30; x.lineTo(px, py); } x.stroke(); }
  }, {}, 0.95);
  const tile = M(col, 0.35, 0.05, null, 'cladTile' + col);
  B(g, 0.62, 0.1, 0.62, M('#6d6a64', 0.6), 0, 0, 0);
  const core = add(dyn(grp(g)), boxG(0.5, h, 0.5), conc, 0, h / 2, 0); // (재질을 바꾸므로 합치지 않는다)
  const clad = add(dyn(grp(g)), cladGeo(h, 0), tile, 0, 0, 0);
  // 드러난 철근 (2단계부터)
  const rebar = dyn(grp(g)); rebar.visible = false;
  const rm = M('#5b4a3c', 0.6, 0.5);
  for (const [x, z] of [[-0.2, 0.255], [0.2, 0.255], [0.255, -0.2]]) C(rebar, 0.012, 0.012, h * 0.55, rm, x, h * 0.08, z, 6);
  let tileGeoS = null;
  const tileBit = () => { if (!tileGeoS) tileGeoS = new THREE.BoxGeometry(0.22, 0.18, 0.04); const m = new THREE.Mesh(tileGeoS, tile); m.castShadow = false; return m; };
  return {
    name: '기둥 마감재', mass: 0, price: o.price || 300000, material: 'ceramic', hp: 8, brk: 'stone',
    fxAt: [0, 1.2, 0.32], parts: { root: g, bits: { make: tileBit, at: [0, 1.3, 0.32], n: { 1: 2, 2: 3, 3: 3, broken: 4 } } },
    set(s) {
      const st = s === 'broken' ? 4 : Math.max(0, Math.min(3, s | 0));
      clad.geometry = cladGeo(h, st);
      rebar.visible = st >= 2;
      core.material = st >= 3 ? concX : conc;
    },
  };
};

// ================================================================= 횟집 수조 (활어)
// 1: 금 · 2: 물이 샌다 (물높이 ↓) · 3: 금이 커지고 더 샌다 · 부서짐: 앞 유리 없음, 물 와르르, 생선이 바닥에서 파닥
D3.liveTank = (g) => {
  const W = 1.6, Dp = 0.7, cabH = 0.7, tH = 0.75;
  const st1 = M('#c9ced5', 0.3, 0.7), st2 = M('#9aa1a9', 0.4, 0.6);
  RB(g, W, cabH, Dp, 0.02, st1, 0, 0, 0, 1);
  for (const sx of [-1, 1]) B(g, W / 2 - 0.06, cabH - 0.16, 0.012, st2, sx * W / 4, 0.08, Dp / 2);
  B(g, W, 0.04, Dp, st2, 0, cabH, 0);
  B(g, W, 0.06, Dp, st2, 0, cabH + tH, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) B(g, 0.035, tH, 0.035, st2, sx * (W / 2 - 0.018), cabH, sz * (Dp / 2 - 0.018));
  const sign = texMat('tankSign', 192, 48, (x, w, h) => { x.fillStyle = '#1d4f9a'; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; fitText(x, '오늘의 활어 · 시가', w / 2, h / 2 + 1, w - 14, 24); }, {}, 0.5);
  noShadow(add(g, planeG(0.9, 0.22), sign, 0, cabH + tH + 0.2, Dp / 2 - 0.02));
  B(g, 0.9, 0.24, 0.03, st2, 0, cabH + tH + 0.08, Dp / 2 - 0.05);
  C(g, 0.02, 0.02, 0.4, st2, W / 2 - 0.15, cabH + tH, -0.1, 8); // 산소 관
  const water = dyn(grp(g, 0, cabH + 0.04, 0));
  noShadow(add(water, boxG(W - 0.08, tH - 0.1, Dp - 0.08), T.water(), 0, (tH - 0.1) / 2, 0)).renderOrder = 1;
  noShadow(add(g, boxG(W - 0.02, tH - 0.02, Dp - 0.02), T.waterGlass(), 0, cabH + 0.04 + (tH - 0.02) / 2, 0)).renderOrder = 2;
  const front = dyn(grp(g, 0, cabH + 0.04, Dp / 2 - 0.006));
  noShadow(add(front, planeG(W - 0.04, tH - 0.03), M('#bfe6f7', 0.05, 0, { transparent: true, opacity: 0.16, depthWrite: false }, 'tankFront'), 0, (tH - 0.03) / 2, 0.004)).renderOrder = 3;
  const crack = noShadow(add(front, planeG(W - 0.04, tH - 0.03), crackMat(1), 0, (tH - 0.03) / 2, 0.009));
  crack.visible = false; crack.renderOrder = 4;
  // 물고기 넷 (광어 · 우럭 느낌: 납작한 회갈색), 한 그룹이 같이 헤엄친다 (몸 + 꼬리를 한 덩어리로)
  const school = dyn(grp(g, 0, cabH + 0.2, 0));
  const fm = [M('#8a7c66', 0.6), M('#5d6066', 0.55)];
  const fishGeo = G('tankFish', () => {
    const b = new THREE.SphereGeometry(1, 10, 6).toNonIndexed(); b.scale(0.11, 0.035, 0.05);
    const t = new THREE.ConeGeometry(0.04, 0.06, 4).toNonIndexed(); t.rotateZ(PI / 2); t.translate(-0.12, 0, 0);
    const m = K.mergeGeo([b, t]); b.dispose(); t.dispose(); return m;
  });
  const fish = [];
  for (let i = 0; i < 4; i++) {
    const f = grp(school, -0.5 + i * 0.3, (i % 3) * 0.13, -0.18 + (i % 2) * 0.3);
    add(f, fishGeo, fm[i % 2], 0, 0, 0);
    f.userData.base = f.position.clone(); f.userData.ph = i * 1.3; fish.push(f);
  }
  let broken = false;
  fish[0].children[0].onBeforeRender = () => {
    const t = performance.now() * 0.001;
    fish.forEach((f, i) => {
      const ph = f.userData.ph;
      if (broken) { f.rotation.z = PI / 2 + Math.sin(t * 14 + ph) * 0.35 * (Math.sin(t * 0.7 + ph) > 0.2 ? 1 : 0); return; }
      const b = f.userData.base;
      f.position.set(b.x * 0.3 + Math.sin(t * 0.4 + ph) * 0.45, b.y + Math.sin(t * 1.1 + ph) * 0.02, b.z);
      f.rotation.set(0, Math.cos(t * 0.4 + ph) > 0 ? 0 : PI, Math.sin(t * 5 + ph) * 0.08);
    });
  };
  let shards;
  return {
    name: '활어 수조', mass: 0, price: 1500000, material: 'glass', hp: 9, brk: 'water',
    fxAt: [0, cabH + 0.4, Dp / 2 + 0.05], parts: { root: g },
    live: { 2: { k: 'drip', sec: 30, at: [0.3, cabH + 0.1, Dp / 2 + 0.03] }, 3: { k: 'drip', sec: 30, at: [-0.4, cabH + 0.2, Dp / 2 + 0.03] }, broken: { k: 'jet', sec: 2.5, at: [0, cabH + 0.3, Dp / 2 + 0.1], dir: [0, 0.2, 1] } },
    after() {
      shards = floorShards(g, 'ltS', W, 1.2, 12, 52, Dp / 2 + 0.6);
      noShadow(add(shards, cylG(1, 1, 0.01, 24), T.puddle(), 0, 0.008, Dp / 2 + 0.75, 0, 0, 0, 1.25, 1, 0.7));
    },
    set(s) {
      if (s === 'broken') {
        broken = true; front.visible = false; water.scale.y = 0.12; if (shards) shards.visible = true;
        fish.forEach((f, i) => { f.parent.remove(f); g.add(f); f.position.set(-0.6 + i * 0.4, 0.04, Dp / 2 + 0.45 + (i % 2) * 0.4); f.rotation.set(0, i * 1.7, PI / 2); });
        return;
      }
      const st = Math.max(0, Math.min(3, s | 0));
      crack.visible = st > 0; if (st) crack.material = crackMat(st);
      water.scale.y = st >= 3 ? 0.6 : st >= 2 ? 0.82 : 1;
    },
  };
};

// ================================================================= 주차 요금 무인 정산기
// 1: 화면 금 · 2: 화면 깜빡 + 불똥 · 3: 동전통 문이 열려 동전이 조금 · 부서짐: 기울고 화면 꺼짐, 동전 와르르 (+보너스)
let coinGeo = null;
function coinMesh() {
  if (!coinGeo) coinGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.006, 10);
  const m = new THREE.Mesh(coinGeo, M(Math.random() < 0.5 ? '#d9b44a' : '#c9ced4', 0.3, 0.8)); m.castShadow = false; return m;
}
D3.payStation = (g, o) => {
  const W = 0.62, H = 1.62, Dp = 0.46, col = o.color || '#f2c21b';
  const bodyM = M(col, 0.45, 0.1), grey = M('#3a3d44', 0.5, 0.3), steel = M('#b9bfc6', 0.35, 0.6);
  RB(g, 0.7, 0.08, 0.56, 0.02, M('#55585e', 0.8), 0, 0, 0, 1);
  const scrOn = glowMat('payScr', 160, 128, (x, w, h) => {
    x.fillStyle = '#f2f6fb'; x.fillRect(0, 0, w, h); x.fillStyle = '#1d4f9a'; x.fillRect(0, 0, w, 26);
    x.fillStyle = '#fff'; fitText(x, '주차 요금 정산', w / 2, 14, w - 10, 16);
    x.fillStyle = '#2b2e34'; fitText(x, '차량번호 4자리', w / 2, 48, w - 20, 15, 'normal');
    for (let i = 0; i < 4; i++) { x.strokeStyle = '#1d4f9a'; x.lineWidth = 2; x.strokeRect(22 + i * 30, 62, 24, 28); }
    x.fillStyle = '#d8352a'; fitText(x, '요금 3,000원', w / 2, 110, w - 20, 15);
  }, 0.85);
  const scrOff = M('#0d1014', 0.3, 0.2, null, 'payScrOff');
  const body = pivot(g, 0, 0.08, -Dp / 2, (L) => {
    RB(L, W, H, Dp, 0.04, bodyM, 0, 0.08, 0, 2);
    B(L, W - 0.08, 0.42, 0.03, grey, 0, 0.98, Dp / 2 - 0.01);
    B(L, 0.2, 0.05, 0.03, grey, -0.12, 0.8, Dp / 2);
    B(L, 0.12, 0.08, 0.04, steel, 0.16, 0.8, Dp / 2);
    B(L, W + 0.04, 0.06, Dp + 0.06, grey, 0, H + 0.08, 0);
    noShadow(add(L, planeG(W - 0.1, 0.1), glowMat('paySign', 128, 24, (x, w, h) => { x.fillStyle = '#1d4f9a'; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; fitText(x, '무인 정산기', w / 2, h / 2 + 1, w - 8, 16); }, 0.6), 0, H + 0.02, Dp / 2 + 0.006));
  });
  // (아래는 몸통 좌표: y 0 = 받침 위, z 0 = 뒷면)
  const scr = noShadow(add(body, planeG(W - 0.14, 0.36), scrOn, 0, 1.11, Dp + 0.008));
  const crack = noShadow(add(body, planeG(W - 0.14, 0.36), crackMat(1), 0, 1.11, Dp + 0.012));
  crack.visible = false; crack.renderOrder = 3;
  // 동전통 문 (아래, 왼쪽 경첩)
  const door = pivot(body, -W / 2 + 0.06, 0.22, Dp + 0.01, (L) => {
    B(L, W - 0.14, 0.34, 0.02, M(K.shade(col, -0.12), 0.5), 0, 0.22, Dp + 0.01);
    B(L, 0.04, 0.05, 0.03, steel, W / 2 - 0.13, 0.36, Dp + 0.025);
  });
  let lit = 'on';
  scr.onBeforeRender = () => {
    if (lit === 'on') return;
    const hsh = Math.abs(Math.sin(Math.floor(performance.now() / 70) * 78.233) * 43758.5453 % 1);
    scr.material = lit === 'off' ? scrOff : hsh < 0.35 ? scrOff : scrOn;
  };
  return {
    name: '무인 정산기', mass: 0, price: 1600000, material: 'metal', hp: 8, brk: 'elec',
    fxAt: [0, 1.1, Dp / 2 + 0.05], parts: { root: g, bits: { make: coinMesh, at: [0, 0.45, Dp / 2 + 0.1], n: { 3: 6, broken: 14 } }, cash: { n: 4, amt: 6000, label: '정산기 동전통' } },
    live: { 2: { k: 'spark', sec: 4, at: [0.1, 1.2, Dp / 2 + 0.03] }, broken: { k: 'smoke', sec: 5, at: [0, 1.4, Dp / 2] } },
    set(s) {
      if (s === 'broken') { lit = 'off'; scr.material = scrOff; door.rotation.y = -2.0; body.rotation.x = 0.16; return; }
      const st = Math.max(0, Math.min(3, s | 0));
      crack.visible = st > 0; if (st) crack.material = crackMat(st);
      lit = st >= 2 ? 'flicker' : 'on';
      door.rotation.y = st >= 3 ? -1.5 : 0;
      body.rotation.x = st >= 3 ? 0.04 : 0;
    },
  };
};

// ================================================================= 옥상 위성 안테나 (삼발이 받침 + 접시)
// 1: 접시가 돌아감 · 2: 접시가 꺾이고 불똥 · 3: 기둥이 휜다 · 부서짐: 접시가 떨어져 나간다
D3.satDish = (g) => {
  const steel = M('#9aa1a9', 0.4, 0.6), conc = M('#a9a59e', 0.9), dark = M('#2b2d33', 0.5);
  for (const [x, z] of [[-0.5, -0.4], [0.5, -0.4], [0, 0.5]]) RB(g, 0.36, 0.14, 0.36, 0.02, conc, x, 0, z, 1);
  for (const [x, z] of [[-0.5, -0.4], [0.5, -0.4], [0, 0.5]]) rod(g, 0.02, steel, [x, 0.14, z], [0, 1.0, 0], 6);
  const mast = pivot(g, 0, 0.14, 0, (L) => { C(L, 0.04, 0.04, 1.35, steel, 0, 0.14, 0, 10); });
  const dishGeo = G('satDish', () => { const pts = []; for (let i = 0; i <= 10; i++) { const r = i * 0.055; pts.push(new THREE.Vector2(r, r * r * 0.7)); } const ge = new THREE.LatheGeometry(pts, 24); ge.rotateX(PI / 2); return ge; });
  // (접시는 기둥 좌표: y 는 받침 위 0.14 만큼 아래)
  const dish = pivot(mast, 0, 1.24, 0, (L) => {
    add(L, dishGeo, M('#e9ebee', 0.45, 0.1, { side: THREE.DoubleSide }, 'satDishM'), 0, 1.38, 0.02, -0.35, 0, 0);
    rod(L, 0.012, steel, [0, 1.18, 0.12], [0, 1.4, 0.62], 6);
    B(L, 0.08, 0.08, 0.12, dark, 0, 1.36, 0.6);
    C(L, 0.05, 0.05, 0.12, steel, 0, 1.32, -0.06, 10, PI / 2, 0, 0);
  });
  return {
    name: '위성 안테나', mass: 0, price: 900000, material: 'metal', hp: 7, brk: 'metal',
    fxAt: [0, 1.3, 0.3], parts: { root: g, drops: { broken: [dish] } },
    live: { 2: { k: 'spark', sec: 3, at: [0, 1.5, 0.6] }, broken: { k: 'spark', sec: 4, at: [0, 1.45, 0] } },
    set(s) {
      if (s === 'broken') { dish.visible = false; mast.rotation.z = 0.22; return; }
      const st = Math.max(0, Math.min(3, s | 0));
      dish.rotation.y = st >= 1 ? 0.5 : 0; dish.rotation.x = st >= 2 ? 0.45 : 0; dish.rotation.z = st >= 2 ? 0.2 : 0;
      mast.rotation.z = st >= 3 ? 0.12 : 0;
    },
  };
};

// ================================================================= 옥상 배기 팬 (터빈 벤틸레이터: 바람에 빙글빙글)
// 1~3: 흔들림이 커지고 머리가 기운다 · 부서짐: 머리가 날아가고 멈춘다
D3.roofVent = (g) => {
  const galv = M('#b9bfc6', 0.4, 0.55), galvD = M('#8e959d', 0.45, 0.5);
  RB(g, 0.7, 0.12, 0.7, 0.02, M('#a9a59e', 0.9), 0, 0, 0, 1);
  C(g, 0.26, 0.26, 0.55, galvD, 0, 0.12, 0, 18);
  C(g, 0.27, 0.27, 0.05, galv, 0, 0.62, 0, 18);
  const headGeo = G('ventHead', () => {
    const parts = [];
    for (let i = 0; i < 18; i++) { const b = new THREE.BoxGeometry(0.012, 0.36, 0.12).toNonIndexed(); b.translate(0.3, 0.18, 0); b.rotateY(0.35); b.rotateY(i * PI * 2 / 18); parts.push(b); }
    const top = new THREE.SphereGeometry(0.31, 18, 8, 0, PI * 2, 0, PI / 2).toNonIndexed(); top.translate(0, 0.36, 0); parts.push(top);
    const m = K.mergeGeo(parts); parts.forEach((x) => x.dispose()); return m;
  });
  const head = dyn(grp(g, 0, 0.67, 0));
  const spin = dyn(grp(head));
  const hm = add(spin, headGeo, galv, 0, 0, 0);
  let st = 0, last = performance.now(), on = true;
  hm.onBeforeRender = () => {
    const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!on) return;
    spin.rotation.y += dt * (2.2 + st * 1.2);
    if (st >= 1) head.rotation.z = Math.sin(now / (150 - st * 30)) * 0.03 * st + (st >= 3 ? 0.18 : 0);
  };
  return {
    name: '배기 팬', mass: 0, price: 350000, material: 'metal', hp: 5, brk: 'metal',
    fxAt: [0, 0.85, 0.25], parts: { root: g, drops: { broken: [head] } },
    set(s) {
      if (s === 'broken') { on = false; head.visible = false; return; }
      st = Math.max(0, Math.min(3, s | 0));
      if (!st) head.rotation.z = 0;
    },
  };
};

// ================================================================= 공중전화 부스 (거리)
// 1·2: 유리에 금 · 3: 문짝이 기운다 · 부서짐: 유리가 다 깨지고 수화기가 줄에 매달려 흔들린다, 불똥
D3.phoneBooth = (g) => {
  const W = 1.0, Dp = 1.0, H = 2.3;
  const frame = M('#c8372b', 0.4, 0.2), grey = M('#3a3d44', 0.5, 0.3), steel = M('#b9bfc6', 0.35, 0.6);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) B(g, 0.06, H, 0.06, frame, sx * (W / 2 - 0.03), 0, sz * (Dp / 2 - 0.03));
  RB(g, W + 0.08, 0.14, Dp + 0.08, 0.03, frame, 0, H, 0, 1);
  B(g, W, 0.06, Dp, M('#55585e', 0.8), 0, 0, 0);
  for (const sx of [-1, 1]) B(g, 0.02, 0.1, Dp - 0.06, frame, sx * (W / 2 - 0.03), 0.95, 0);
  const sign = glowMat('boothSign', 192, 40, (x, w, h) => { x.fillStyle = '#c8372b'; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; fitText(x, '공중전화', w / 2, h / 2 + 1, w - 12, 28); }, 0.7);
  for (const z of [Dp / 2 + 0.042, -Dp / 2 - 0.042]) noShadow(add(g, planeG(0.8, 0.12), sign, 0, H + 0.07, z, 0, z < 0 ? PI : 0, 0));
  // 전화기 (뒷벽)
  B(g, 0.32, 0.46, 0.14, grey, 0, 1.15, -Dp / 2 + 0.1);
  B(g, 0.2, 0.12, 0.012, M('#9fd0a0', 0.4, 0, { emissive: '#2f7a3a', emissiveIntensity: 0.6 }, 'boothLcd'), 0, 1.45, -Dp / 2 + 0.177);
  // 유리 (옆 둘 + 뒤): 한 덩어리
  const panes = dyn(grp(g));
  const pg = G('boothPanes', () => {
    const L = [];
    for (const sx of [-1, 1]) { const p = new THREE.PlaneGeometry(Dp - 0.12, H - 0.16).toNonIndexed(); p.rotateY(PI / 2); p.translate(sx * (W / 2 - 0.03), H / 2, 0); L.push(p); }
    const b = new THREE.PlaneGeometry(W - 0.12, H - 0.16).toNonIndexed(); b.translate(0, H / 2, -Dp / 2 + 0.03); L.push(b);
    const m = K.mergeGeo(L); L.forEach((x) => x.dispose()); return m;
  });
  noShadow(add(panes, pg, glassM(), 0, 0, 0)).renderOrder = 2;
  const crack = noShadow(add(panes, pg, crackMat(1), 0, 0, 0)); crack.visible = false; crack.renderOrder = 3;
  const door = pivot(g, -W / 2 + 0.06, 0, Dp / 2 - 0.03, (L) => {
    for (const sx of [-1, 1]) B(L, 0.04, H - 0.1, 0.04, frame, sx * (W / 2 - 0.08), 0.05, Dp / 2 - 0.03);
    B(L, W - 0.12, 0.04, 0.04, frame, 0, 0.05, Dp / 2 - 0.03); B(L, W - 0.12, 0.04, 0.04, frame, 0, H - 0.09, Dp / 2 - 0.03);
    B(L, 0.03, 0.3, 0.05, steel, W / 2 - 0.14, 1.0, Dp / 2);
  });
  // (문 유리는 문 좌표: x 0 = 경첩)
  const dg = noShadow(add(door, planeG(W - 0.2, H - 0.22), glassM(), W / 2 - 0.06, H / 2, 0.0)); dg.renderOrder = 2;
  const dcrack = noShadow(add(door, planeG(W - 0.2, H - 0.22), crackMat(1), W / 2 - 0.06, H / 2, 0.005)); dcrack.visible = false; dcrack.renderOrder = 3;
  // 수화기: 평소엔 걸려 있고, 부서지면 줄에 매달려 흔들린다
  const hand = dyn(grp(g, 0.1, 1.32, -Dp / 2 + 0.2));
  B(hand, 0.05, 0.2, 0.05, grey, 0, -0.1, 0);
  const cord = C(hand, 0.006, 0.006, 0.01, M('#1b1c20', 0.6), 0, -0.01, 0, 5);
  let swinging = false, shards;
  hand.children[0].onBeforeRender = () => {
    if (!swinging) return;
    const t = performance.now() / 1000;
    hand.rotation.z = Math.sin(t * 2.6) * 0.5; hand.rotation.x = Math.sin(t * 1.9 + 1) * 0.25;
  };
  return {
    name: '공중전화 부스', mass: 0, price: 1000000, material: 'glass', hp: 8, brk: 'glass',
    fxAt: [0, 1.3, Dp / 2], parts: { root: g },
    live: { broken: { k: 'spark', sec: 4, at: [0, 1.3, -Dp / 2 + 0.2] } },
    after() { shards = floorShards(g, 'pbS', 1.8, 1.8, 18, 63); },
    set(s) {
      if (s === 'broken') {
        panes.visible = false; dg.visible = dcrack.visible = false; door.rotation.y = -1.3; door.rotation.z = 0.12;
        if (shards) shards.visible = true;
        swinging = true; hand.position.y = 0.95; cord.scale.y = 30; cord.position.y = 0.15;
        return;
      }
      const st = Math.max(0, Math.min(3, s | 0));
      crack.visible = dcrack.visible = st > 0;
      if (st) crack.material = dcrack.material = crackMat(st);
      door.rotation.y = st >= 3 ? -0.35 : 0; door.rotation.z = st >= 3 ? 0.05 : 0;
    },
  };
};

// ================================================================= 거리 가판대 (신문 · 잡지 · 복권)
// 1: 잡지가 날린다 · 2: 차양이 기운다 · 3: 진열대가 앞으로 무너진다 · 부서짐: 차양이 떨어지고 종이가 우수수
D3.newsStand = (g) => {
  const W = 1.8, Dp = 0.9;
  const green = M('#2f7a5a', 0.5, 0.1), steel = M('#9aa1a9', 0.4, 0.5), wood = M('#b98d5a', 0.7);
  RB(g, W, 0.95, Dp, 0.02, green, 0, 0, 0, 1);
  B(g, W + 0.04, 0.04, Dp + 0.06, steel, 0, 0.95, 0);
  for (const sx of [-1, 1]) B(g, 0.05, 2.2, 0.05, steel, sx * (W / 2 - 0.03), 0, -Dp / 2 + 0.03);
  const mags = texMat('nsMags', 256, 128, (x) => {
    const r = rng(17), cols = ['#d8352a', '#2f6fd6', '#f2b021', '#3fa34d', '#8a4fd0', '#f27a9a', '#2b2e34'];
    for (let i = 0; i < 10; i++) for (let j = 0; j < 2; j++) {
      const X = 4 + i * 25, Y = 4 + j * 62; x.fillStyle = cols[(i + j * 3) % cols.length]; x.fillRect(X, Y, 22, 56);
      x.fillStyle = 'rgba(255,255,255,0.85)'; x.fillRect(X + 2, Y + 4, 18, 6); x.fillRect(X + 3, Y + 40, 12 + r() * 4, 3);
      x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(X + 4, Y + 16, 14, 18);
    }
  }, {}, 0.7);
  const rack = pivot(g, 0, 0.95, Dp / 2, (L) => {
    B(L, W - 0.1, 0.7, 0.05, wood, 0, 0.95, Dp / 2 - 0.1, -0.3, 0, 0);
    noShadow(add(L, planeG(W - 0.14, 0.62), mags, 0, 1.31, Dp / 2 - 0.02, -0.3, 0, 0));
  });
  const awnM = texMat('nsAwning', 128, 32, (x, w, h) => { for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#f3f3f1' : '#2f7a5a'; x.fillRect(i * 16, 0, 16, h); } }, { side: THREE.DoubleSide }, 0.8);
  const awn = pivot(g, 0, 2.2, -Dp / 2 + 0.03, (L) => {
    add(L, boxG(W + 0.2, 0.03, Dp + 0.5), awnM, 0, 2.2, 0.2, 0.22, 0, 0);
    B(L, W + 0.2, 0.18, 0.02, M('#2f7a5a', 0.6), 0, 1.98, 0.7);
  });
  const signT = texMat('nsSign', 192, 48, (x, w, h) => { x.fillStyle = '#f2c21b'; x.fillRect(0, 0, w, h); x.fillStyle = '#1e1e20'; fitText(x, '신문 · 잡지 · 복권', w / 2, h / 2 + 1, w - 12, 24); }, {}, 0.6);
  noShadow(add(g, planeG(1.2, 0.24), signT, 0, 0.65, Dp / 2 + 0.005));
  return {
    name: '거리 가판대', mass: 0, price: 600000, material: 'wood', hp: 7, brk: 'paper',
    fxAt: [0, 1.3, Dp / 2 + 0.1], parts: { root: g, drops: { broken: [awn] } },
    set(s) {
      if (s === 'broken') { awn.visible = false; rack.rotation.x = 1.1; return; }
      const st = Math.max(0, Math.min(3, s | 0));
      awn.rotation.x = st >= 2 ? 0.28 : 0; awn.rotation.z = st >= 2 ? 0.08 : 0;
      rack.rotation.x = st >= 3 ? 0.55 : 0;
    },
  };
};

export { D3 };
