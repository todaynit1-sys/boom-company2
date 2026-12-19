// 회사 뿌개기 — props4: 내 맵 만들기의 학교 · 체육관 소품 + 바닥 · 벽 텍스처 (tex4).
// props2 의 도우미 · 재질 캐시(K)를 그대로 쓰고, level.js 가 addProps(D4) 로 props2 목록에 더한다 (가격은 props2 와 같은
// ×10 단위 → level.js 가 0.1 배). 단계별로 부서지는 것(brk)은 props3.js 머리말의 약속을 따른다.
// 학교 소품은 어른(선생님 · 교직원)이 일하는 학교 — 학생 캐릭터는 만들지 않는다. 이름 · 글자는 전부 가상.
import * as THREE from 'three';
import { K } from './props2.js';
import { rng, finishTex, KFONT } from './tex.js';

const { M, G, boxG, cylG, sphG, planeG, torG, add, B, RB, C, S, noShadow, dyn, grp, rod, texMat, glowMat, glow, fitText, rrect, bake, crackMat, scatterG } = K;
const PI = Math.PI;
const D4 = {};

function pivot(parent, px, py, pz, build) {
  const body = dyn(grp(parent, px, py, pz));
  const loose = new THREE.Group(); loose.position.set(-px, -py, -pz);
  build(loose);
  bake(loose, body);
  return body;
}
const easeIn = (k) => k * k;

// 공용 재질 (같은 키 → 같은 재질, 셰이더도 같은 것)
const steelM = () => M('#aeb6bf', 0.35, 0.55);
const tubeM = () => M('#3f6f5a', 0.45, 0.35);         // 책걸상 초록 철제
const lamM = () => M('#e3c79b', 0.5);                  // 밝은 합판 상판
const edgeM = () => M('#9b7a52', 0.55);
const rubberM = () => M('#2b2d33', 0.8);

// ================================================================= 학생 책상 (교실)
D4.schoolDesk = (g) => {
  const top = lamM(), tube = tubeM();
  RB(g, 0.66, 0.03, 0.46, 0.012, top, 0, 0.71, 0, 2);
  B(g, 0.66, 0.012, 0.46, edgeM(), 0, 0.703, 0);
  // 책 넣는 칸
  B(g, 0.58, 0.012, 0.36, tube, 0, 0.56, -0.02); B(g, 0.58, 0.14, 0.012, tube, 0, 0.56, -0.2);
  for (const sx of [-1, 1]) {
    B(g, 0.032, 0.7, 0.032, tube, sx * 0.3, 0, 0.19); B(g, 0.032, 0.7, 0.032, tube, sx * 0.3, 0, -0.19);
    B(g, 0.032, 0.032, 0.38, tube, sx * 0.3, 0.1, 0);
    C(g, 0.022, 0.022, 0.015, rubberM(), sx * 0.3, 0, 0.19, 8); C(g, 0.022, 0.022, 0.015, rubberM(), sx * 0.3, 0, -0.19, 8);
  }
  B(g, 0.6, 0.032, 0.032, tube, 0, 0.1, -0.19);
  return { name: '학생 책상', mass: 14, price: 200000, material: 'wood' };
};

// ================================================================= 학생 의자
D4.schoolChair = (g) => {
  const seat = lamM(), tube = tubeM();
  RB(g, 0.4, 0.025, 0.38, 0.012, seat, 0, 0.42, 0, 2);
  RB(g, 0.4, 0.2, 0.022, 0.01, seat, 0, 0.62, -0.19, 2, -0.08);
  for (const sx of [-1, 1]) {
    B(g, 0.028, 0.42, 0.028, tube, sx * 0.18, 0, 0.16); B(g, 0.028, 0.82, 0.028, tube, sx * 0.18, 0, -0.17, -0.04);
    C(g, 0.02, 0.02, 0.012, rubberM(), sx * 0.18, 0, 0.16, 8);
  }
  B(g, 0.36, 0.025, 0.025, tube, 0, 0.4, 0.16);
  return { name: '학생 의자', mass: 5, price: 120000, material: 'wood' };
};

// ================================================================= 교탁
D4.lectern = (g) => {
  const wood = M('#b98a58', 0.55), woodD = M('#8a5f38', 0.6), cream = M('#f1e6cf', 0.7);
  RB(g, 1.0, 0.9, 0.55, 0.04, wood, 0, 0.04, 0, 2);
  RB(g, 1.08, 0.05, 0.62, 0.02, woodD, 0, 0.94, 0, 2);
  B(g, 1.04, 0.05, 0.58, rubberM(), 0, 0, 0);
  RB(g, 0.82, 0.62, 0.02, 0.01, cream, 0, 0.18, 0.28, 1);
  // 출석부 · 분필통
  RB(g, 0.3, 0.025, 0.22, 0.006, M('#2f5aa0', 0.6), -0.22, 0.99, 0.04, 1, 0, 0.12);
  C(g, 0.05, 0.045, 0.08, M('#d8d2c4', 0.6), 0.32, 0.99, -0.08, 12);
  for (let i = 0; i < 3; i++) C(g, 0.008, 0.008, 0.06, M(['#ffffff', '#f6d24a', '#ef7f7f'][i], 0.9), 0.31 + i * 0.012, 1.04, -0.08, 6);
  return { name: '교탁', mass: 45, price: 450000, material: 'wood' };
};

// ================================================================= 칠판 (벽, 단계별로 부서짐)
// 1: 금 · 2: 분필 받침이 떨어지고 금이 커짐 · 3: 판 한쪽이 벽에서 들려 기운다 · 부서짐: 판이 통째로 떨어져 엎어진다
const BB = { W: 2.6, H: 1.15, D: 0.09 };
function chalkTex() {
  return texMat('bbChalk', 512, 226, (x, w, h) => {
    x.fillStyle = '#2f5a46'; x.fillRect(0, 0, w, h);
    const r = rng(11);
    x.globalAlpha = 0.12; for (let i = 0; i < 40; i++) { x.fillStyle = '#dfe9e0'; x.beginPath(); x.ellipse(r() * w, r() * h, 20 + r() * 60, 6 + r() * 14, r() * 3, 0, 7); x.fill(); }
    x.globalAlpha = 1;
    x.fillStyle = '#f3f3ea'; x.font = `bold 26px ${KFONT}`; x.textAlign = 'left'; x.textBaseline = 'top';
    x.fillText('오늘의 할 일', 24, 18);
    x.font = `22px ${KFONT}`; x.fillText('1. 교무 회의 3시', 34, 62); x.fillText('2. 학부모 상담 준비', 34, 96); x.fillText('3. 공문 마감 (오늘!!)', 34, 130);
    x.fillStyle = '#f6d24a'; x.fillText('★ 주번 선생님: 김OO', 300, 176);
    x.strokeStyle = '#f3f3ea'; x.lineWidth = 3; x.beginPath(); x.moveTo(300, 40); x.lineTo(470, 40); x.stroke();
    x.fillStyle = '#ef9f9f'; x.font = `bold 20px ${KFONT}`; x.fillText('12월 19일 (금)', 340, 14);
  }, {}, 0.95);
}
D4.blackboard = (g) => {
  const { W, H, D } = BB;
  const frameM = M('#b98a58', 0.55), alu = steelM();
  const face = chalkTex();
  // 판: 아래 모서리 앞쪽을 축으로 앞으로 넘어갈 수 있게
  const board = pivot(g, 0, 0, D, (L) => {
    B(L, W, H, D * 0.6, frameM, 0, 0, D * 0.3);
    noShadow(add(L, planeG(W - 0.1, H - 0.1), face, 0, H / 2, D * 0.6 + 0.002));
  });
  const crack = noShadow(add(board, planeG(W - 0.12, H - 0.12), crackMat(1), 0, H / 2, D * 0.6 + 0.006 - D));
  crack.visible = false; crack.renderOrder = 3;
  // 분필 받침 (떨어져 나감)
  const tray = pivot(g, 0, -0.04, D, (L) => {
    B(L, W * 0.9, 0.03, 0.09, alu, 0, -0.06, D + 0.04);
    for (let i = 0; i < 4; i++) C(L, 0.009, 0.009, 0.07, M(['#ffffff', '#f6d24a', '#ef7f7f', '#8fc6ff'][i], 0.9), -0.5 + i * 0.3, -0.03, D + 0.05, 6, 0, 0, PI / 2);
    B(L, 0.14, 0.05, 0.06, M('#4a4a52', 0.9), 0.75, -0.03, D + 0.04);
  });
  // 벽 쪽 고정 틀 (남는다)
  B(g, W + 0.06, 0.04, 0.02, alu, 0, -0.02, 0.01); B(g, W + 0.06, 0.04, 0.02, alu, 0, H - 0.02, 0.01);
  let fall = 0, fallV = 0, done = false, dropH = null;
  return {
    name: '칠판', mass: 0, price: 1800000, material: 'wood', hp: 8, brk: 'stone', mount: 'wall',
    fxAt: [0, H * 0.55, D + 0.05], parts: { root: g, drops: { 2: [tray] } },
    live: { broken: { k: 'smoke', sec: 4, at: [0, 0.3, D + 0.3] } },
    set(s) {
      if (s === 'broken') { crack.material = crackMat(3); crack.visible = true; fall = 0.12; return; }
      const st = Math.max(0, Math.min(3, s | 0));
      crack.visible = st > 0; if (st) crack.material = crackMat(st);
      tray.visible = st < 2;
      board.rotation.x = st >= 3 ? 0.05 : 0;
      board.rotation.z = st >= 3 ? 0.03 : 0;
    },
    // 부서진 뒤: 판이 앞으로 엎어지며 바닥까지 떨어진다 (축 = 판 아래 앞 모서리, 내려갈 높이 = 벽에 건 높이)
    tick(dt) {
      if (done) return 'done';
      if (dropH == null) dropH = Math.max(0, (g.parent ? g.parent.position.y : 0) + g.position.y - 0.03);
      fallV += dt * 6; fall = Math.min(1.35, fall + fallV * dt);
      const k = easeIn(fall / 1.35);
      board.rotation.x = 0.05 + k * 1.52;
      board.position.y = -k * dropH;
      if (fall >= 1.35) { done = true; return 'land'; }
      return null;
    },
  };
};

// ================================================================= 사물함 (단계별로 부서짐)
// 1: 문 하나가 덜컹 열림 · 2: 문 두 개가 열리고 책 · 공책이 쏟아짐 · 3: 몸통이 앞으로 기움 · 부서짐: 문이 떨어지고 와르르
const LK = { W: 1.7, H: 1.25, D: 0.45, cols: 5, rows: 3 };
const LK_COLS = ['#f0a33c', '#5ab0d8', '#7cc56a', '#ef7f7f', '#b48ee0'];
let bookGeo = null;
function bookMesh() {
  if (!bookGeo) bookGeo = new THREE.BoxGeometry(0.17, 0.03, 0.24);
  const m = new THREE.Mesh(bookGeo, M(LK_COLS[(Math.random() * LK_COLS.length) | 0], 0.7));
  m.castShadow = false; m.receiveShadow = true;
  return m;
}
D4.lockers = (g) => {
  const { W, H, D, cols, rows } = LK;
  const body = M('#e8e2d4', 0.55), inner = M('#3a3530', 0.85);
  const cw = W / cols, rh = H / rows;
  const doorM = (c) => M(LK_COLS[c % LK_COLS.length], 0.5, 0.05);
  const knob = steelM();
  const loose = [[1, 2], [3, 1], [0, 0]]; // 움직이는 문 (col, row)
  const isLoose = (c, r) => loose.some(([a, b]) => a === c && b === r);
  const tilt = pivot(g, 0, 0, D / 2, (L) => {
    RB(L, W, H, D, 0.02, body, 0, 0, 0, 1);
    for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
      const x = -W / 2 + cw * (c + 0.5), y = rh * r;
      if (isLoose(c, r)) { B(L, cw - 0.04, rh - 0.04, 0.01, inner, x, y + 0.02, D / 2 - 0.02); continue; }
      RB(L, cw - 0.03, rh - 0.03, 0.02, 0.008, doorM(c + r), x, y + 0.015, D / 2 + 0.005, 1);
      B(L, 0.025, 0.06, 0.02, knob, x + cw / 2 - 0.06, y + rh / 2 - 0.03, D / 2 + 0.02);
    }
  });
  const doors = loose.map(([c, r]) => {
    const hx = -W / 2 + cw * c + 0.015, y = rh * r;
    // (tilt 좌표: z 0 = 몸통 앞면) 왼쪽 경첩
    return pivot(tilt, hx, y, 0.01, (L) => {
      RB(L, cw - 0.03, rh - 0.03, 0.02, 0.008, doorM(c + r), hx + (cw - 0.03) / 2, y + 0.015, 0.005, 1);
      B(L, 0.025, 0.06, 0.02, knob, hx + cw - 0.075, y + rh / 2 - 0.03, 0.02);
    });
  });
  let fall = 0, fallV = 0, done = false;
  return {
    name: '사물함', mass: 0, price: 900000, material: 'metal', hp: 8, brk: 'metal',
    fxAt: [0, H * 0.6, D / 2 + 0.05],
    parts: { root: g, drops: { broken: [doors[0], doors[1]] }, bits: { make: bookMesh, at: [0, H * 0.5, D / 2 + 0.15], n: { 2: 4, 3: 3, broken: 8 } } },
    set(s) {
      if (s === 'broken') { fall = 0.05; for (const d of doors) d.rotation.y = -1.9; return; }
      const st = Math.max(0, Math.min(3, s | 0));
      doors[0].rotation.y = st >= 1 ? -0.5 : 0;
      doors[1].rotation.y = st >= 2 ? -1.4 : 0;
      doors[2].rotation.y = st >= 2 ? -0.9 : 0;
      tilt.rotation.x = st >= 3 ? 0.05 : 0;
    },
    tick(dt) {
      if (done) return 'done';
      fallV += dt * 3; fall = Math.min(0.28, fall + fallV * dt);
      tilt.rotation.x = 0.05 + fall;
      if (fall >= 0.28) { done = true; return 'land'; }
      return null;
    },
  };
};

// ================================================================= 게시판 (벽, 맞으면 떨어짐)
D4.noticeBoard = (g) => {
  const cork = texMat('corkBoard', 256, 160, (x, w, h) => {
    x.fillStyle = '#c99a62'; x.fillRect(0, 0, w, h);
    const r = rng(23); x.globalAlpha = 0.35;
    for (let i = 0; i < 900; i++) { x.fillStyle = r() < 0.5 ? '#a8783f' : '#dcb27c'; x.fillRect(r() * w, r() * h, 2, 2); }
    x.globalAlpha = 1;
    const notes = [[14, 14, 70, 56, '#ffffff', '급식 메뉴'], [96, 20, 64, 48, '#fff4a8', '회의 4시'], [172, 12, 70, 60, '#d6f0ff', '방과후 안내'], [30, 86, 80, 60, '#ffd9e6', '안전 교육'], [128, 82, 56, 46, '#e3ffd6', '당번표'], [194, 90, 52, 56, '#ffffff', '공지']];
    for (const [nx, ny, nw, nh, c, t] of notes) {
      x.fillStyle = 'rgba(0,0,0,0.18)'; x.fillRect(nx + 3, ny + 3, nw, nh);
      x.fillStyle = c; x.fillRect(nx, ny, nw, nh);
      x.fillStyle = '#333'; fitText(x, t, nx + nw / 2, ny + 14, nw - 8, 13);
      x.fillStyle = '#999'; for (let k = 0; k < 3; k++) x.fillRect(nx + 6, ny + 26 + k * 8, nw - 12, 2);
      x.fillStyle = '#d23a32'; x.beginPath(); x.arc(nx + nw / 2, ny + 4, 4, 0, 7); x.fill();
    }
  }, {}, 0.9);
  const frame = M('#8a5f38', 0.55);
  B(g, 1.3, 0.85, 0.03, frame, 0, 0, 0.015);
  noShadow(add(g, planeG(1.22, 0.77), cork, 0, 0.425, 0.032));
  for (const y of [0, 0.82]) B(g, 1.3, 0.03, 0.05, frame, 0, y, 0.025);
  for (const sx of [-1, 1]) B(g, 0.03, 0.85, 0.05, frame, sx * 0.635, 0, 0.025);
  return { name: '게시판', mass: 4, price: 150000, material: 'wood', mount: 'wall' };
};

// ================================================================= 방송 스피커 (벽, 맞으면 떨어짐)
D4.paSpeaker = (g) => {
  const body = M('#f1ede4', 0.5), grill = texMat('paGrill', 64, 64, (x, w, h) => {
    x.fillStyle = '#5b5f68'; x.fillRect(0, 0, w, h); x.fillStyle = '#2f3238';
    for (let i = 0; i < 8; i++) for (let k = 0; k < 8; k++) { x.beginPath(); x.arc(4 + i * 8, 4 + k * 8, 2.4, 0, 7); x.fill(); }
  }, {}, 0.7);
  RB(g, 0.42, 0.3, 0.16, 0.04, body, 0, 0, 0.08, 2, -0.18);
  noShadow(add(g, planeG(0.32, 0.2), grill, 0, 0.15, 0.175, -0.18));
  B(g, 0.12, 0.05, 0.06, steelM(), 0, 0.26, 0.03);
  return { name: '방송 스피커', mass: 2, price: 120000, material: 'plastic', mount: 'wall' };
};

// ================================================================= 대걸레 양동이
D4.mopBucket = (g) => {
  const yel = M('#f2c230', 0.45), grey = M('#6b7078', 0.5);
  C(g, 0.2, 0.17, 0.32, yel, 0, 0.06, 0, 18);
  noShadow(C(g, 0.18, 0.18, 0.01, M('#8fa7a0', 0.2, 0, { transparent: true, opacity: 0.8 }, 'mopWater'), 0, 0.33, 0, 16));
  add(g, torG(0.2, 0.012, 5, 18, PI), grey, 0, 0.38, 0, 0, 0, 0);
  for (const [x, z] of [[-0.14, -0.14], [0.14, -0.14], [-0.14, 0.14], [0.14, 0.14]]) S(g, rubberM(), x, 0.03, z, 0.03, 0.03, 0.03, 8, 6);
  B(g, 0.32, 0.04, 0.32, grey, 0, 0.03, 0);
  rod(g, 0.014, M('#3c7fd0', 0.4), [0.06, 0.1, -0.02], [0.18, 1.3, -0.12], 8);
  S(g, M('#e9e3d2', 0.95), 0.06, 0.18, -0.02, 0.09, 0.1, 0.09, 10, 8);
  return { name: '대걸레 양동이', mass: 4, price: 30000, material: 'plastic' };
};

// ================================================================= 실험대 (단계별로 부서짐 — 물)
// 1: 비커가 덜컹 · 2: 비커 · 플라스크가 떨어진다 · 3: 수도꼭지에서 물이 샌다 · 부서짐: 수도꼭지가 떨어지고 물줄기
const LB = { W: 1.74, H: 0.9, D: 0.74 };
let flaskGeo = null;
function flaskMesh() {
  if (!flaskGeo) flaskGeo = new THREE.CylinderGeometry(0.025, 0.045, 0.12, 10);
  const m = new THREE.Mesh(flaskGeo, M(['#8fd6ff', '#b8f0a0', '#ffc6e0'][(Math.random() * 3) | 0], 0.1, 0, { transparent: true, opacity: 0.6 }, 'flaskBit'));
  m.castShadow = false; m.receiveShadow = true;
  return m;
}
D4.labBench = (g) => {
  const { W, H, D } = LB;
  const top = M('#24262b', 0.35, 0.1), cab = M('#e9e4d8', 0.55), door = M('#cdd6c8', 0.5);
  RB(g, W, 0.05, D, 0.015, top, 0, H - 0.05, 0, 1);
  RB(g, W - 0.06, H - 0.1, D - 0.08, 0.02, cab, 0, 0.05, -0.02, 1);
  B(g, W - 0.1, 0.05, D - 0.12, rubberM(), 0, 0, -0.02);
  for (let i = 0; i < 4; i++) { RB(g, W / 4 - 0.04, H - 0.2, 0.015, 0.006, door, -W / 2 + W / 8 + i * W / 4, 0.1, D / 2 - 0.05, 1); B(g, 0.08, 0.02, 0.02, steelM(), -W / 2 + W / 8 + i * W / 4, H - 0.2, D / 2 - 0.035); }
  // 개수대
  B(g, 0.36, 0.012, 0.3, M('#7c838b', 0.3, 0.6), 0.55, H - 0.004, -0.08);
  const tap = pivot(g, 0.55, H, -0.25, (L) => {
    C(L, 0.015, 0.015, 0.26, steelM(), 0.55, H, -0.25, 8);
    rod(L, 0.013, steelM(), [0.55, H + 0.26, -0.25], [0.55, H + 0.26, -0.13], 8);
    B(L, 0.06, 0.02, 0.02, M('#d23a32', 0.5), 0.55, H + 0.12, -0.24);
  });
  // 비커 · 플라스크 (떨어져 나감)
  const glassM = M('#cfeefa', 0.08, 0, { transparent: true, opacity: 0.45, depthWrite: false }, 'labGlass');
  const liquid = [M('#6fcf7a', 0.3, 0, { emissive: '#2f8f3a', emissiveIntensity: 0.4 }, 'labLiqG'), M('#ef6fa8', 0.3, 0, { emissive: '#a02f6a', emissiveIntensity: 0.4 }, 'labLiqP')];
  const ware = pivot(g, -0.4, H, 0.05, (L) => {
    for (let i = 0; i < 3; i++) {
      const x = -0.65 + i * 0.22;
      C(L, 0.045, 0.06, 0.06, liquid[i % 2], x, H, 0.05, 12);
      noShadow(C(L, 0.028, 0.065, 0.16, glassM, x, H, 0.05, 12));
    }
    C(L, 0.03, 0.03, 0.18, M('#e8e2d4', 0.6), -0.05, H, -0.12, 10);
    for (let i = 0; i < 4; i++) noShadow(C(L, 0.012, 0.012, 0.13, glassM, -0.1 + i * 0.03, H + 0.05, -0.12, 6));
  });
  return {
    name: '실험대', mass: 0, price: 1200000, material: 'glass', hp: 7, brk: 'water',
    fxAt: [0, H + 0.2, 0.1],
    parts: { root: g, drops: { 2: [ware], broken: [tap] }, bits: { make: flaskMesh, at: [-0.3, H + 0.1, 0.1], n: { 2: 3, broken: 5 } } },
    live: { 3: { k: 'drip', sec: 6, at: [0.55, H + 0.24, -0.13] }, broken: { k: 'jet', sec: 7, at: [0.55, H + 0.1, -0.2], dir: [0, 1, 0.15] } },
    set(s) {
      if (s === 'broken') { tap.visible = false; ware.visible = false; return; }
      const st = Math.max(0, Math.min(3, s | 0));
      ware.visible = st < 2;
      ware.rotation.z = st >= 1 ? 0.04 : 0;
    },
  };
};

// ================================================================= 급식 배식대 (단계별로 부서짐 — 금속)
// 1: 가림 유리 금 · 2: 식판이 쏟아짐 · 3: 가림 유리가 떨어질 듯 기움 · 부서짐: 가림막이 떨어지고 식판 와르르, 김이 피어오름
const SC = { W: 1.94, H: 0.9, D: 0.7 };
let trayGeo = null;
function trayMesh() {
  if (!trayGeo) trayGeo = new THREE.BoxGeometry(0.36, 0.022, 0.26);
  const m = new THREE.Mesh(trayGeo, M('#c9ced4', 0.3, 0.6));
  m.castShadow = false; m.receiveShadow = true;
  return m;
}
D4.servingCounter = (g) => {
  const { W, H, D } = SC;
  const st = M('#c9ced4', 0.3, 0.6), stD = M('#9aa1a9', 0.35, 0.6);
  RB(g, W, H - 0.04, D, 0.02, st, 0, 0, 0, 1);
  B(g, W + 0.04, 0.04, D + 0.04, stD, 0, H - 0.04, 0);
  for (let i = 0; i < 3; i++) B(g, W - 0.1, 0.012, 0.02, stD, 0, 0.18 + i * 0.22, D / 2 + 0.005);
  const food = texMat('foodWells', 256, 64, (x, w, h) => {
    x.fillStyle = '#9aa1a9'; x.fillRect(0, 0, w, h);
    const cols = ['#f4f1e6', '#e07a3a', '#8bbf5a', '#c9452f'];
    for (let i = 0; i < 4; i++) { x.fillStyle = '#7c838b'; rrect(x, 6 + i * 62, 6, 56, 52, 6); x.fill(); x.fillStyle = cols[i]; rrect(x, 10 + i * 62, 10, 48, 44, 8); x.fill();
      x.fillStyle = 'rgba(255,255,255,0.35)'; for (let k = 0; k < 6; k++) x.fillRect(14 + i * 62 + k * 7, 14 + (k % 3) * 12, 4, 4); }
  }, {}, 0.5);
  noShadow(add(g, planeG(W - 0.16, 0.4), food, 0, H + 0.002, 0.08, -PI / 2));
  // 국자
  rod(g, 0.008, stD, [0.5, H + 0.02, 0.0], [0.62, H + 0.22, -0.2], 6);
  // 식판 더미 (앞 끝)
  for (let i = 0; i < 6; i++) B(g, 0.36, 0.02, 0.26, st, -W / 2 + 0.24, H + i * 0.022, 0.2);
  // 가림 유리 (떨어져 나감)
  const guard = pivot(g, 0, H, -0.18, (L) => {
    for (const sx of [-1, 1]) C(L, 0.012, 0.012, 0.42, stD, sx * (W / 2 - 0.1), H, -0.18, 8);
    noShadow(add(L, boxG(W - 0.2, 0.32, 0.01), M('#d8eef6', 0.05, 0, { transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide }, 'sneezeG'), 0, H + 0.26, -0.18));
    B(L, W - 0.18, 0.02, 0.03, stD, 0, H + 0.42, -0.18);
  });
  const crack = noShadow(add(guard, planeG(W - 0.24, 0.3), crackMat(1), 0, 0.26, 0.012));
  crack.visible = false; crack.renderOrder = 3;
  return {
    name: '급식 배식대', mass: 0, price: 1500000, material: 'metal', hp: 9, brk: 'metal',
    fxAt: [0, H + 0.2, D / 2],
    parts: { root: g, drops: { broken: [guard] }, bits: { make: trayMesh, at: [-W / 2 + 0.3, H + 0.1, 0.3], n: { 2: 3, 3: 2, broken: 6 } } },
    live: { broken: { k: 'smoke', sec: 8, at: [0, H + 0.1, 0.05] } },
    set(s) {
      if (s === 'broken') { guard.visible = false; return; }
      const k = Math.max(0, Math.min(3, s | 0));
      crack.visible = k > 0; if (k) crack.material = crackMat(k);
      guard.rotation.x = k >= 3 ? 0.18 : 0;
    },
  };
};

// ================================================================= 식판 더미
D4.trayStack = (g) => {
  const st = M('#c9ced4', 0.3, 0.6);
  for (let i = 0; i < 9; i++) RB(g, 0.36, 0.02, 0.23, 0.006, st, (i % 3 - 1) * 0.006, i * 0.021, (i % 2) * 0.006, 1);
  return { name: '식판 더미', mass: 3, price: 20000, material: 'metal' };
};

// ================================================================= 신발장
D4.shoeRack = (g) => {
  const wood = M('#d2b285', 0.55), dk = M('#7b5a3a', 0.6);
  const W = 1.2, H = 1.05, D = 0.34;
  B(g, W, 0.03, D, wood, 0, 0, 0); B(g, W, 0.03, D, wood, 0, H - 0.03, 0);
  for (let i = 0; i <= 4; i++) B(g, 0.025, H, D, wood, -W / 2 + 0.0125 + i * (W - 0.025) / 4, 0, 0);
  for (let r = 1; r < 4; r++) B(g, W, 0.02, D, wood, 0, r * H / 4, 0);
  B(g, W, H, 0.012, dk, 0, 0, -D / 2 + 0.006);
  // 실내화 (둥근 덩어리 두 짝)
  const shoes = ['#f3f3f1', '#5ab0d8', '#f3f3f1', '#ef9f9f', '#f3f3f1', '#7cc56a'];
  let k = 0;
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
    if ((r * 4 + c) % 3 === 2) continue;
    const x = -W / 2 + (c + 0.5) * W / 4, y = r * H / 4 + 0.03, col = M(shoes[k++ % shoes.length], 0.6);
    for (const sx of [-1, 1]) RB(g, 0.09, 0.07, 0.24, 0.035, col, x + sx * 0.055, y, 0.02, 2);
  }
  return { name: '신발장', mass: 30, price: 150000, material: 'wood' };
};

// ================================================================= 농구 골대 (이동식, 단계별로 부서짐 — 금속)
// 1: 백보드 금 · 2: 그물이 떨어짐 · 3: 기둥이 휜다 · 부서짐: 통째로 앞으로 쿵
const HP = { H: 2.75 };
D4.basketHoop = (g, o) => {
  const base = M('#2f5fa8', 0.5, 0.2), pole = M('#3a3d44', 0.45, 0.5), orange = M('#e8622a', 0.4, 0.3);
  RB(g, 0.9, 0.3, 1.0, 0.06, base, 0, 0, -0.15, 2);
  for (const [x, z] of [[-0.38, -0.6], [0.38, -0.6], [-0.38, 0.3], [0.38, 0.3]]) C(g, 0.05, 0.05, 0.06, rubberM(), x, 0, z, 10);
  const tower = pivot(g, 0, 0.3, -0.15, (L) => {
    C(L, 0.06, 0.07, 2.0, pole, 0, 0.3, -0.15, 12);
    rod(L, 0.05, pole, [0, 2.25, -0.15], [0, 2.35, 0.32], 10);
    rod(L, 0.03, pole, [0, 1.3, -0.15], [0, 2.3, 0.3], 8);
    RB(L, 1.1, 0.72, 0.04, 0.02, M('#f3f3f1', 0.35), 0, HP.H - 0.72, 0.36, 1);
    B(L, 0.44, 0.32, 0.005, orange, 0, HP.H - 0.6, 0.383);
    B(L, 0.36, 0.25, 0.006, M('#f3f3f1', 0.35), 0, HP.H - 0.565, 0.384);
    add(L, torG(0.2, 0.014, 6, 24), orange, 0, HP.H - 0.66, 0.6, PI / 2);
    B(L, 0.1, 0.06, 0.04, orange, 0, HP.H - 0.69, 0.4);
  });
  const crack = noShadow(add(tower, planeG(1.06, 0.68), crackMat(1), 0, HP.H - 0.36 - 0.3, 0.385 + 0.15));
  crack.visible = false; crack.renderOrder = 3;
  const net = pivot(tower, 0, HP.H - 0.66 - 0.3, 0.6 + 0.15, (L) => {
    noShadow(add(L, cylG(0.2, 0.13, 0.32, 12, true), texMat('hoopNet', 64, 64, (x, w, h) => {
      x.clearRect(0, 0, w, h); x.strokeStyle = '#ffffff'; x.lineWidth = 3;
      for (let i = -8; i < 16; i++) { x.beginPath(); x.moveTo(i * 8, 0); x.lineTo(i * 8 + 32, h); x.stroke(); x.beginPath(); x.moveTo(i * 8 + 32, 0); x.lineTo(i * 8, h); x.stroke(); }
    }, { transparent: true, alphaTest: 0.4, side: THREE.DoubleSide }, 0.9), 0, HP.H - 0.66 - 0.3 - 0.16, 0.6 + 0.15));
  });
  let fall = 0, fallV = 0, done = false;
  return {
    name: '농구 골대', mass: 0, price: 1600000, material: 'metal', hp: 9, brk: 'metal',
    fxAt: [0, 1.4, 0.1], parts: { root: g, drops: { 2: [net] } },
    set(s) {
      if (s === 'broken') { fall = 0.08; net.visible = false; return; }
      const k = Math.max(0, Math.min(3, s | 0));
      crack.visible = k > 0; if (k) crack.material = crackMat(k);
      net.visible = k < 2;
      tower.rotation.x = k >= 3 ? 0.08 : 0;
    },
    tick(dt) {
      if (done) return 'done';
      fallV += dt * 4.5; fall = Math.min(1.25, fall + fallV * dt);
      tower.rotation.x = 0.08 + easeIn(fall / 1.25) * 1.17;
      if (fall >= 1.25) { done = true; return 'land'; }
      return null;
    },
  };
};

// ================================================================= 공 바구니
D4.ballCart = (g) => {
  const frame = steelM(), orange = M('#e8622a', 0.55);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { rod(g, 0.014, frame, [sx * 0.38, 0.08, sz * 0.28], [sx * 0.4, 0.9, sz * 0.3], 6); S(g, rubberM(), sx * 0.38, 0.04, sz * 0.28, 0.04, 0.04, 0.04, 8, 6); }
  for (const y of [0.1, 0.5, 0.9]) {
    rod(g, 0.01, frame, [-0.4, y, -0.3], [0.4, y, -0.3], 6); rod(g, 0.01, frame, [-0.4, y, 0.3], [0.4, y, 0.3], 6);
    rod(g, 0.01, frame, [-0.4, y, -0.3], [-0.4, y, 0.3], 6); rod(g, 0.01, frame, [0.4, y, -0.3], [0.4, y, 0.3], 6);
  }
  const balls = scatterG('ballPile', new THREE.SphereGeometry(0.12, 12, 8), 14, 41, (i, r) => ({ x: ((i % 3) - 1) * 0.24 + (r() - 0.5) * 0.04, y: 0.24 + Math.floor(i / 6) * 0.22 + r() * 0.04, z: ((Math.floor(i / 3) % 2) - 0.5) * 0.26, sx: 1, ry: r() * 6 }));
  add(g, balls, orange);
  const seam = M('#3a2a20', 0.8);
  for (let i = 0; i < 3; i++) add(g, torG(0.121, 0.004, 3, 16), seam, -0.24 + i * 0.24, 0.92, 0.13, PI / 2, 0, 0.4);
  return { name: '공 바구니', mass: 15, price: 80000, material: 'metal' };
};

// ================================================================= 뜀틀
D4.vaultBox = (g) => {
  const wood = M('#d8b88a', 0.55), woodD = M('#b48c5c', 0.6), pad = M('#f3f0e6', 0.8), red = M('#d23a32', 0.6);
  const tiers = 5;
  for (let i = 0; i < tiers; i++) {
    const w = 0.62 - i * 0.03, d = 1.25 - i * 0.04;
    RB(g, w, 0.17, d, 0.03, i % 2 ? woodD : wood, 0, i * 0.17, 0, 2);
    for (const sx of [-1, 1]) B(g, 0.01, 0.05, 0.25, M('#5a3e26', 0.7), sx * (w / 2 + 0.003), i * 0.17 + 0.06, 0);
  }
  RB(g, 0.5, 0.1, 1.08, 0.05, pad, 0, tiers * 0.17, 0, 2);
  noShadow(add(g, planeG(0.5, 0.14), red, 0, tiers * 0.17 + 0.05, 0.545));
  return { name: '뜀틀', mass: 35, price: 250000, material: 'wood' };
};

// ================================================================= 체육 매트
D4.gymMat = (g, o) => {
  const col = o.color || '#2f6fd6';
  RB(g, 1.74, 0.14, 0.94, 0.05, M(col, 0.85), 0, 0, 0, 2);
  for (const sx of [-0.3, 0.3]) noShadow(B(g, 0.02, 0.004, 0.94, M('#1d3f8a', 0.9), sx, 0.14, 0));
  for (const sx of [-1, 1]) B(g, 0.2, 0.02, 0.03, M('#1d1e22', 0.8), sx * 0.6, 0.06, 0.48);
  return { name: '체육 매트', mass: 10, price: 120000, material: 'soft' };
};

// ================================================================= (테마 소품 2) 학교: 급식 식탁 · 풍금 · 벽시계 · 청소 도구함 · 교실 TV · 인체 모형
// 급식 식탁: 긴 식탁 양쪽에 의자가 붙어 있다 (식판 셋)
D4.cafeteriaTable = (g) => {
  const top = M('#eef0ec', 0.45), steel = steelM(), seat = M('#3f8f6a', 0.5);
  const L = 1.8;
  RB(g, L, 0.035, 0.72, 0.012, top, 0, 0.72, 0, 2);
  for (const sx of [-1, 1]) {
    B(g, 0.06, 0.7, 0.06, steel, sx * 0.7, 0.02, 0);
    B(g, 0.05, 0.04, 1.4, steel, sx * 0.7, 0, 0);
    B(g, 0.05, 0.04, 1.4, steel, sx * 0.7, 0.38, 0);
  }
  B(g, 1.4, 0.04, 0.05, steel, 0, 0.38, 0);
  for (const sz of [-1, 1]) RB(g, L - 0.1, 0.05, 0.3, 0.02, seat, 0, 0.42, sz * 0.58, 2);
  const tray = texMat('cuTray', 128, 96, (x, w, h) => {
    x.fillStyle = '#c9ced4'; x.fillRect(0, 0, w, h);
    const wells = [[6, 6, 54, 40, '#f6f3ea'], [66, 6, 56, 40, '#e0873a'], [6, 52, 36, 38, '#d24a2e'], [46, 52, 36, 38, '#8bbf5a'], [86, 52, 36, 38, '#f2d27a']];
    for (const [a, b, c, d, col] of wells) { x.fillStyle = '#9aa1a9'; rrect(x, a, b, c, d, 6); x.fill(); x.fillStyle = col; rrect(x, a + 4, b + 4, c - 8, d - 8, 8); x.fill(); }
  }, {}, 0.45);
  for (const [x, z] of [[-0.55, -0.17], [0.05, 0.17], [0.6, -0.17]]) { B(g, 0.36, 0.015, 0.27, steel, x, 0.755, z); noShadow(add(g, planeG(0.34, 0.25), tray, x, 0.7705, z, -PI / 2)); }
  return { name: '급식 식탁', mass: 55, price: 350000, material: 'metal' };
};

// 풍금 (발로 밟는 옛 오르간)
D4.organ = (g) => {
  const wood = M('#6b3f26', 0.5), woodL = M('#8a5634', 0.5), dark = rubberM();
  const keys = texMat('organKeys', 256, 32, (x, w, h) => {
    x.fillStyle = '#f6f2e6'; x.fillRect(0, 0, w, h);
    x.fillStyle = '#9a948a'; for (let i = 0; i <= 28; i++) x.fillRect(i * w / 28, 0, 1, h);
    x.fillStyle = '#1d1e22'; for (let i = 0; i < 28; i++) if ([0, 1, 3, 4, 5].includes(i % 7)) x.fillRect((i + 0.65) * w / 28, 0, w / 28 * 0.6, h * 0.62);
  }, {}, 0.5);
  RB(g, 1.1, 1.05, 0.38, 0.02, wood, 0, 0, -0.1, 2);
  B(g, 1.16, 0.05, 0.42, woodL, 0, 1.05, -0.1);
  B(g, 1.1, 0.06, 0.22, woodL, 0, 0.7, 0.19);
  noShadow(add(g, planeG(0.98, 0.15), keys, 0, 0.762, 0.2, -PI / 2));
  B(g, 1.1, 0.12, 0.03, woodL, 0, 0.76, 0.075);
  for (const sx of [-1, 1]) B(g, 0.06, 0.7, 0.06, wood, sx * 0.5, 0, 0.27);
  for (const sx of [-1, 1]) B(g, 0.14, 0.03, 0.2, dark, sx * 0.12, 0.04, 0.14, 0.25);
  B(g, 0.6, 0.26, 0.02, woodL, 0, 0.88, -0.02, -0.25);
  B(g, 0.26, 0.18, 0.006, M('#f3efe2', 0.8), 0.04, 0.92, 0.0, -0.25);
  return { name: '풍금', mass: 70, price: 700000, material: 'wood' };
};

// 벽시계 (벽, 맞으면 떨어짐)
D4.wallClock = (g) => {
  const face = texMat('clockFace', 128, 128, (x, w, h) => {
    x.fillStyle = '#fbfaf5'; x.fillRect(0, 0, w, h);
    x.fillStyle = '#222'; x.font = `bold 15px ${'sans-serif'}`; x.textAlign = 'center'; x.textBaseline = 'middle';
    for (let i = 1; i <= 12; i++) { const a = i * PI / 6 - PI / 2; x.fillText(String(i), 64 + Math.cos(a) * 48, 64 + Math.sin(a) * 48); }
    x.strokeStyle = '#222'; x.lineCap = 'round';
    x.lineWidth = 5; x.beginPath(); x.moveTo(64, 64); x.lineTo(64 + Math.cos(-PI / 2 + 10 / 12 * PI * 2) * 28, 64 + Math.sin(-PI / 2 + 10 / 12 * PI * 2) * 28); x.stroke();
    x.lineWidth = 3; x.beginPath(); x.moveTo(64, 64); x.lineTo(64 + Math.cos(-PI / 2 + 2 / 12 * PI * 2) * 40, 64 + Math.sin(-PI / 2 + 2 / 12 * PI * 2) * 40); x.stroke();
    x.strokeStyle = '#d23a32'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(64, 64); x.lineTo(64, 18); x.stroke();
  }, {}, 0.5);
  add(g, cylG(0.19, 0.19, 0.05, 24), M('#2f5aa0', 0.45), 0, 0.19, 0.025, PI / 2);
  noShadow(add(g, G('clockDisc', () => new THREE.CircleGeometry(0.165, 24)), face, 0, 0.19, 0.0515));
  return { name: '벽시계', mass: 1.2, price: 50000, material: 'glass', mount: 'wall' };
};

// 청소 도구함 (철제 함 + 앞에 기댄 빗자루)
D4.cleaningLocker = (g) => {
  const W = 0.8, H = 1.8, Dp = 0.45;
  const body = M('#8fa3b8', 0.45, 0.25), dk = M('#5f7184', 0.5, 0.3);
  RB(g, W, H, Dp, 0.02, body, 0, 0, 0, 1);
  B(g, 0.012, H - 0.1, 0.01, dk, 0, 0.05, Dp / 2 + 0.002);
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 4; i++) B(g, 0.22, 0.014, 0.01, dk, sx * 0.2, 1.45 + i * 0.05, Dp / 2 + 0.003);
    B(g, 0.02, 0.12, 0.03, steelM(), sx * 0.05, 0.92, Dp / 2 + 0.012);
  }
  noShadow(add(g, planeG(0.34, 0.08), texMat('cleanTag', 128, 32, (x, w, h) => { x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, h); x.fillStyle = '#2b2d33'; fitText(x, '청소 도구함', w / 2, h / 2 + 1, w - 8, 20); }, {}, 0.8), -0.2, 1.33, Dp / 2 + 0.004));
  // 빗자루
  rod(g, 0.013, M('#d8b06a', 0.6), [0.28, 0.12, Dp / 2 + 0.16], [0.33, 1.4, Dp / 2 + 0.03], 6);
  RB(g, 0.24, 0.14, 0.06, 0.02, M('#c8433a', 0.8), 0.28, 0, Dp / 2 + 0.17, 1);
  return { name: '청소 도구함', mass: 35, price: 180000, material: 'metal' };
};

// 교실 TV (벽 받침대, 맞으면 떨어짐)
D4.classTV = (g) => {
  const blk = M('#1b1c20', 0.4), steel = steelM();
  B(g, 0.3, 0.3, 0.02, steel, 0, 0.2, 0.01);
  B(g, 0.06, 0.06, 0.28, steel, 0, 0.32, 0.16);
  RB(g, 1.1, 0.66, 0.07, 0.02, blk, 0, 0.02, 0.34, 1);
  noShadow(add(g, planeG(1.02, 0.58), glowMat('classTvScr', 256, 146, (x, w, h) => {
    const gr = x.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#2f7ad0'); gr.addColorStop(1, '#1d4f9a'); x.fillStyle = gr; x.fillRect(0, 0, w, h);
    x.fillStyle = '#ffffff'; fitText(x, '오늘의 학교 소식', w / 2, 26, w - 30, 24);
    x.fillStyle = '#f6d24a'; fitText(x, '체육 대회 D-3', w / 2, 70, w - 30, 28);
    x.fillStyle = '#dfe9ff'; fitText(x, '오후 3시 교직원 회의 (도서실)', w / 2, 112, w - 24, 16, 'normal');
  }, 0.7), 0, 0.35, 0.3755));
  return { name: '교실 TV', mass: 9, price: 450000, material: 'glass', mount: 'wall' };
};

// 인체 골격 모형 (과학실)
D4.anatomyModel = (g) => {
  const bone = M('#efe8d6', 0.6), stand = M('#3a3d44', 0.5, 0.3);
  C(g, 0.2, 0.22, 0.04, stand, 0, 0, 0, 18);
  C(g, 0.014, 0.014, 1.1, stand, 0, 0.04, -0.12, 8);
  rod(g, 0.012, stand, [0, 1.1, -0.12], [0, 1.1, -0.04], 6);
  S(g, bone, 0, 1.5, 0, 0.1, 0.12, 0.11, 12, 8);
  B(g, 0.1, 0.05, 0.08, bone, 0, 1.36, 0.02);
  C(g, 0.016, 0.016, 0.5, bone, 0, 0.86, -0.02, 6);
  for (let i = 0; i < 5; i++) add(g, torG(0.12 - Math.abs(i - 1.5) * 0.012, 0.012, 4, 14, PI * 1.5), bone, 0, 1.26 - i * 0.06, 0.0, PI / 2, 0, PI * 0.25);
  RB(g, 0.26, 0.1, 0.12, 0.04, bone, 0, 0.8, 0, 1);
  for (const sx of [-1, 1]) {
    rod(g, 0.016, bone, [sx * 0.15, 1.3, 0], [sx * 0.2, 1.02, 0.02], 6);
    rod(g, 0.013, bone, [sx * 0.2, 1.02, 0.02], [sx * 0.22, 0.78, 0.08], 6);
    S(g, bone, sx * 0.22, 0.74, 0.09, 0.03, 0.04, 0.02, 8, 6);
    rod(g, 0.02, bone, [sx * 0.08, 0.82, 0], [sx * 0.09, 0.44, 0.02], 6);
    rod(g, 0.016, bone, [sx * 0.09, 0.44, 0.02], [sx * 0.09, 0.06, 0], 6);
    B(g, 0.06, 0.03, 0.12, bone, sx * 0.09, 0.04, 0.03);
  }
  B(g, 0.32, 0.012, 0.012, bone, 0, 1.32, 0);
  return { name: '인체 모형', mass: 6, price: 250000, material: 'plastic' };
};

// ================================================================= (테마 소품 2) 체육관: 점수판 · 관람석 · 배구 네트 · 평균대 · 허들 · 훌라후프 걸이
// 점수판 (벽, 맞으면 떨어짐)
D4.scoreboard = (g) => {
  RB(g, 1.6, 0.9, 0.12, 0.03, M('#1b1c20', 0.5), 0, 0, 0.06, 1);
  noShadow(add(g, planeG(1.5, 0.8), glowMat('scoreFace', 320, 172, (x, w, h) => {
    x.fillStyle = '#0d0f12'; x.fillRect(0, 0, w, h);
    x.fillStyle = '#5ab0ff'; fitText(x, '청팀', 70, 22, 110, 22); x.fillStyle = '#ffffff'; fitText(x, '백팀', w - 70, 22, 110, 22);
    x.fillStyle = '#ff4a3a'; x.font = `bold 72px monospace`; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText('24', 70, 92); x.fillText('19', w - 70, 92);
    x.fillStyle = '#ffb02a'; x.font = `bold 34px monospace`; x.fillText('07:42', w / 2, 70);
    x.fillStyle = '#7cff7a'; fitText(x, '2 쿼터', w / 2, 122, 120, 20);
    x.fillStyle = '#ffb02a'; fitText(x, '반칙 3 · 2', w / 2, 152, 160, 16, 'normal');
  }, 0.9), 0, 0.45, 0.1215));
  for (const sx of [-1, 1]) B(g, 0.06, 0.1, 0.04, steelM(), sx * 0.5, 0.86, 0.02);
  return { name: '점수판', mass: 14, price: 900000, material: 'glass', mount: 'wall' };
};

// 관람석 계단 (단계별로 부서짐 — 금속)
// 1: 맨 앞 발판이 덜컹 · 2: 맨 윗단 의자판이 떨어져 나감 + 조각 · 3: 몸통이 앞으로 기움 · 부서짐: 앞으로 주저앉는다
const BL = { W: 2.4, D: 1.2, step: 0.4 };
let plankGeo = null;
function plankMesh() {
  if (!plankGeo) plankGeo = new THREE.BoxGeometry(0.32, 0.04, 0.1);
  const m = new THREE.Mesh(plankGeo, M(['#2f6fd6', '#f2c230', '#d23a32'][(Math.random() * 3) | 0], 0.5));
  m.castShadow = false; m.receiveShadow = true;
  return m;
}
D4.bleachers = (g) => {
  const { W, D, step } = BL;
  const steel = M('#8f98a3', 0.4, 0.5), riser = M('#4a5058', 0.6, 0.2);
  const seatC = [M('#2f6fd6', 0.5), M('#f2c230', 0.5), M('#d23a32', 0.5)];
  // 몸통 (축 = 앞 아래 모서리): 기둥 · 받침 + 아래 두 단 (단 i: 앞에서 i 번째, 의자판 윗면 y = step·(i+1))
  const zc = (i) => D / 2 - step / 2 - i * step;
  const body = pivot(g, 0, 0, D / 2, (L) => {
    for (const sx of [-W / 2 + 0.05, 0, W / 2 - 0.05]) {
      rod(L, 0.025, steel, [sx, 0, D / 2 - 0.02], [sx, step * 3 - 0.08, -D / 2 + 0.05], 6);
      for (let i = 0; i < 3; i++) B(L, 0.05, step * (i + 1) - 0.06, 0.05, steel, sx, 0, zc(i) - step / 2 + 0.05);
      B(L, 0.05, 0.05, D, steel, sx, 0, 0);
    }
    for (let i = 0; i < 3; i++) {
      if (i < 2) RB(L, W, 0.06, step - 0.04, 0.02, seatC[i], 0, step * (i + 1) - 0.06, zc(i), 1);
      B(L, W, step - 0.06, 0.02, riser, 0, step * i, zc(i) + step / 2 - 0.02);
    }
  });
  // 맨 윗단 의자판 (떨어져 나감) — body 좌표: z 0 = 앞 모서리
  const topSeat = pivot(body, 0, step * 3 - 0.06, zc(2) - D / 2, (L) => {
    RB(L, W, 0.06, step - 0.04, 0.02, seatC[2], 0, step * 3 - 0.06, zc(2) - D / 2, 1);
  });
  let fall = 0, fallV = 0, done = false;
  return {
    name: '관람석', mass: 0, price: 1400000, material: 'metal', hp: 9, brk: 'metal',
    fxAt: [0, 0.8, D / 2], parts: { root: g, drops: { 2: [topSeat] }, bits: { make: plankMesh, at: [0, 1.0, 0.2], n: { 2: 3, 3: 3, broken: 8 } } },
    live: { broken: { k: 'smoke', sec: 4, at: [0, 0.3, 0.5] } },
    set(s) {
      if (s === 'broken') { fall = 0.04; topSeat.visible = false; return; }
      const k = Math.max(0, Math.min(3, s | 0));
      topSeat.visible = k < 2;
      body.rotation.z = k >= 1 ? 0.012 : 0;
      body.rotation.x = k >= 3 ? 0.06 : 0;
    },
    tick(dt) {
      if (done) return 'done';
      fallV += dt * 3.5; fall = Math.min(0.3, fall + fallV * dt);
      body.rotation.x = 0.06 + fall;
      body.position.y = -fall * 0.5;
      if (fall >= 0.3) { done = true; return 'land'; }
      return null;
    },
  };
};

// 배구 네트 (기둥 둘 + 무거운 받침)
D4.volleyNet = (g) => {
  const pole = M('#d8dde2', 0.35, 0.5), base = M('#2f5fa8', 0.5, 0.2), white = M('#f3f3f1', 0.6);
  const net = texMat('volleyNet', 128, 48, (x, w, h) => {
    x.clearRect(0, 0, w, h); x.strokeStyle = '#1d1e22'; x.lineWidth = 2;
    for (let i = 0; i <= w; i += 8) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, h); x.stroke(); }
    for (let i = 0; i <= h; i += 8) { x.beginPath(); x.moveTo(0, i); x.lineTo(w, i); x.stroke(); }
  }, { transparent: true, alphaTest: 0.4, side: THREE.DoubleSide }, 0.9);
  for (const sx of [-1, 1]) {
    C(g, 0.18, 0.2, 0.12, base, sx * 1.25, 0, 0, 16);
    C(g, 0.035, 0.035, 2.3, pole, sx * 1.25, 0.12, 0, 10);
    C(g, 0.045, 0.045, 0.08, white, sx * 1.25, 2.2, 0, 10);
  }
  noShadow(add(g, planeG(2.42, 0.86), net, 0, 1.82, 0));
  B(g, 2.46, 0.06, 0.012, white, 0, 2.22, 0);
  B(g, 2.46, 0.03, 0.01, white, 0, 1.38, 0);
  return { name: '배구 네트', mass: 30, price: 300000, material: 'metal' };
};

// 평균대
D4.balanceBeam = (g) => {
  const suede = M('#c9a27a', 0.85), steel = steelM(), foot = rubberM();
  RB(g, 2.4, 0.1, 0.1, 0.03, suede, 0, 0.6, 0, 2);
  for (const sx of [-1, 1]) {
    B(g, 0.08, 0.04, 0.5, foot, sx * 0.9, 0, 0);
    rod(g, 0.025, steel, [sx * 0.9, 0.04, -0.2], [sx * 0.9, 0.6, 0], 6);
    rod(g, 0.025, steel, [sx * 0.9, 0.04, 0.2], [sx * 0.9, 0.6, 0], 6);
  }
  return { name: '평균대', mass: 28, price: 350000, material: 'wood' };
};

// 허들
D4.hurdle = (g) => {
  const steel = steelM(), foot = rubberM();
  const bar = texMat('hurdleBar', 128, 16, (x, w, h) => { for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#1d1e22' : '#f3f3f1'; x.fillRect(i * w / 8, 0, w / 8, h); } }, {}, 0.6);
  for (const sx of [-1, 1]) {
    B(g, 0.04, 0.04, 0.5, foot, sx * 0.44, 0, 0);
    B(g, 0.035, 0.74, 0.035, steel, sx * 0.44, 0.02, 0);
  }
  add(g, boxG(0.9, 0.08, 0.02), bar, 0, 0.7, 0);
  return { name: '허들', mass: 3, price: 50000, material: 'metal' };
};

// 훌라후프 걸이
D4.hoopRack = (g) => {
  const steel = steelM(), foot = rubberM();
  const cols = [M('#ff4fa0', 0.45), M('#3fae5a', 0.45), M('#f2c230', 0.45)];
  for (const sx of [-1, 1]) { B(g, 0.05, 0.04, 0.44, foot, sx * 0.45, 0, 0); B(g, 0.035, 1.34, 0.035, steel, sx * 0.45, 0.02, 0); }
  B(g, 0.94, 0.035, 0.035, steel, 0, 1.32, 0);
  for (let i = 0; i < 6; i++) add(g, torG(0.37, 0.012, 4, 28), cols[i % 3], (i - 2.5) * 0.02, 1.32 - 0.37, -0.12 + i * 0.045, 0, 0, 0);
  return { name: '훌라후프 걸이', mass: 7, price: 60000, material: 'plastic' };
};

// ================================================================= (테마 소품 2) 회식집: 메뉴판 · 계산대 · 좌식 상 · 방석 · 소주 상자
// 메뉴판 (벽, 맞으면 떨어짐) — 가게 이름 없이 메뉴만
D4.menuBoard = (g) => {
  const frame = M('#5a3522', 0.6);
  B(g, 1.4, 0.82, 0.04, frame, 0, 0, 0.02);
  noShadow(add(g, planeG(1.3, 0.72), texMat('cuMenu', 360, 200, (x, w, h) => {
    x.fillStyle = '#f3e6c8'; x.fillRect(0, 0, w, h);
    x.fillStyle = '#8a2a1e'; fitText(x, '차 림 표', w / 2, 22, 200, 26);
    x.fillStyle = '#8a2a1e'; x.fillRect(20, 40, w - 40, 2);
    const L = [['삼겹살 (200g)', '15,000'], ['목살 (200g)', '15,000'], ['돼지갈비', '16,000'], ['된장찌개', '7,000'], ['공깃밥', '1,000'], ['소주 · 맥주', '5,000']];
    L.forEach(([a, b], i) => { const y = 60 + i * 23; x.fillStyle = '#3a2418'; fitText(x, a, 26, y, 190, 17, 'bold', 'left'); fitText(x, b, w - 26, y, 110, 17, 'bold', 'right'); });
  }, {}, 0.85), 0, 0.41, 0.0415));
  return { name: '메뉴판', mass: 3, price: 120000, material: 'wood', mount: 'wall' };
};

// 계산대 (단계별로 부서짐 — 전기): 1: 계산기 화면 금 · 2: 계산기가 떨어져 나감 + 사탕 · 3: 돈통이 열림 · 부서짐: 돈통이 튀어나오고 동전 와르르
const PC = { W: 1.5, H: 1.0, D: 0.6 };
let coinGeo4 = null;
function coinMesh4() {
  if (!coinGeo4) coinGeo4 = new THREE.CylinderGeometry(0.03, 0.03, 0.008, 10);
  const m = new THREE.Mesh(coinGeo4, M('#d9a93a', 0.35, 0.7));
  m.castShadow = false; m.receiveShadow = true;
  return m;
}
D4.payCounter = (g) => {
  const { W, H, D } = PC;
  const wood = M('#8a5634', 0.55), top = M('#3a2a20', 0.45), dark = rubberM(), steel = steelM();
  RB(g, W, H - 0.05, D, 0.02, wood, 0, 0, 0, 1);
  B(g, W + 0.06, 0.05, D + 0.06, top, 0, H - 0.05, 0);
  for (let i = 0; i < 3; i++) B(g, W - 0.1, 0.02, 0.012, top, 0, 0.2 + i * 0.25, D / 2 + 0.004);
  // 사탕 바구니 · 이쑤시개
  C(g, 0.1, 0.08, 0.06, M('#c9a26a', 0.8), -0.5, H, 0.12, 12);
  S(g, M('#f6f3ea', 0.5), -0.5, H + 0.06, 0.12, 0.08, 0.03, 0.08, 10, 6);
  C(g, 0.025, 0.025, 0.09, M('#d8d2c4', 0.6), -0.3, H, 0.18, 8);
  // 계산기 (떨어져 나감)
  const scrM = glowMat('payCtrScr', 128, 80, (x, w, h) => {
    x.fillStyle = '#eef4fb'; x.fillRect(0, 0, w, h); x.fillStyle = '#1d4f9a'; x.fillRect(0, 0, w, 18);
    x.fillStyle = '#fff'; fitText(x, '계산', w / 2, 10, w - 10, 13);
    x.fillStyle = '#2b2e34'; fitText(x, '4번 상 58,000원', w / 2, 44, w - 10, 14); x.fillStyle = '#d8352a'; fitText(x, '카드 · 현금', w / 2, 66, w - 10, 12, 'normal');
  }, 0.8);
  const pos = pivot(g, 0.3, H, -0.05, (L) => {
    B(L, 0.3, 0.05, 0.24, dark, 0.3, H, -0.05);
    B(L, 0.05, 0.16, 0.05, dark, 0.3, H + 0.05, -0.1);
    RB(L, 0.32, 0.22, 0.03, 0.01, dark, 0.3, H + 0.18, -0.1, 1, -0.3);
    noShadow(add(L, planeG(0.28, 0.18), scrM, 0.3, H + 0.29, -0.081, -0.3));
    B(L, 0.08, 0.03, 0.14, M('#d8dde2', 0.4), 0.55, H, 0.08);
  });
  const crack = noShadow(add(pos, planeG(0.28, 0.18), crackMat(1), 0, 0.291, -0.027, -0.3)); // (pos 좌표)
  crack.visible = false; crack.renderOrder = 3;
  // 돈통 (앞쪽 아래 — 계산하는 쪽이 아니라 손님 쪽으로 튀어나온다)
  const drawer = pivot(g, 0, 0.62, D / 2, (L) => {
    B(L, 0.6, 0.12, 0.04, top, 0, 0.62, D / 2 + 0.01);
    B(L, 0.12, 0.025, 0.03, steel, 0, 0.67, D / 2 + 0.04);
  });
  return {
    name: '계산대', mass: 0, price: 1300000, material: 'wood', hp: 8, brk: 'elec',
    fxAt: [0.3, H + 0.2, 0.1],
    parts: { root: g, drops: { 2: [pos] }, bits: { make: coinMesh4, at: [0, 0.7, D / 2 + 0.15], n: { 3: 5, broken: 14 } }, cash: { n: 4, amt: 5000, label: '계산대 돈통' } },
    live: { 2: { k: 'spark', sec: 3, at: [0.3, H + 0.05, -0.05] }, broken: { k: 'smoke', sec: 4, at: [0, H, 0] } },
    set(s) {
      if (s === 'broken') { pos.visible = false; drawer.position.z = D / 2 + 0.3; drawer.rotation.x = 0.5; return; }
      const k = Math.max(0, Math.min(3, s | 0));
      crack.visible = k > 0; if (k) crack.material = crackMat(k);
      pos.visible = k < 2;
      drawer.position.z = D / 2 + (k >= 3 ? 0.18 : 0); drawer.rotation.x = 0;
    },
  };
};

// 좌식 상 (가운데 불판 + 반찬)
D4.lowTable = (g) => {
  const wood = M('#a0683e', 0.5), dark = rubberM(), bowl = M('#f4f2ee', 0.4);
  RB(g, 1.2, 0.04, 0.72, 0.015, wood, 0, 0.3, 0, 2);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) B(g, 0.05, 0.3, 0.05, wood, sx * 0.54, 0, sz * 0.3);
  C(g, 0.2, 0.2, 0.03, dark, 0, 0.34, 0, 18);
  noShadow(C(g, 0.16, 0.16, 0.004, glow('#ff7a2a', '#ff4a0a', 1.6), 0, 0.372, 0, 16));
  add(g, torG(0.17, 0.01, 4, 18), M('#3a3b40', 0.5, 0.3), 0, 0.385, 0, PI / 2);
  const side = [M('#d23a2c', 0.7), M('#6fb23d', 0.7), M('#f3e9a0', 0.7)];
  [[-0.42, -0.2], [-0.42, 0.18], [0.42, -0.2], [0.42, 0.18], [0.3, 0.26], [-0.28, -0.26]].forEach(([x, z], i) => { C(g, 0.06, 0.045, 0.03, bowl, x, 0.34, z, 12); S(g, side[i % 3], x, 0.372, z, 0.045, 0.014, 0.045, 10, 6); });
  return { name: '좌식 상', mass: 16, price: 250000, material: 'wood' };
};

// 방석
D4.cushion = (g) => {
  RB(g, 0.48, 0.07, 0.48, 0.03, M('#b8433a', 0.9), 0, 0, 0, 2);
  noShadow(add(g, planeG(0.3, 0.3), M('#e0a03a', 0.9), 0, 0.071, 0, -PI / 2, 0, PI / 4));
  return { name: '방석', mass: 0.8, price: 15000, material: 'soft' };
};

// 소주 상자 더미 (초록 플라스틱 상자 둘 + 병목)
D4.sojuCrate = (g) => {
  const crate = M('#2f8f4a', 0.55), dark = M('#1d3a26', 0.7), neck = M('#5fbf7a', 0.15, 0, { transparent: true, opacity: 0.75 }, 'cuSojuNeck');
  for (let k = 0; k < 2; k++) {
    const y = k * 0.28, ry = k ? 0.08 : 0;
    const L = grp(g, 0, y, 0, 0, ry, 0);
    RB(L, 0.44, 0.27, 0.32, 0.015, crate, 0, 0, 0, 1);
    noShadow(add(L, planeG(0.4, 0.28), dark, 0, 0.271, 0, -PI / 2));
    if (k === 1) for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) C(L, 0.022, 0.03, 0.08, neck, -0.15 + i * 0.1, 0.24, -0.09 + j * 0.09, 8);
  }
  return { name: '소주 상자', mass: 14, price: 80000, material: 'plastic' };
};

// ================================================================= 텍스처: 교실 마루 · 체육관 마루 · 학교 벽
const TC = new Map();
const cached = (k, make) => { if (!TC.has(k)) TC.set(k, make()); return TC.get(k); };
function cvs(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function boards(x, w, h, n, cols, r, seam) {
  const bh = h / n;
  for (let i = 0; i < n; i++) {
    let px = -r() * w * 0.6;
    while (px < w) {
      const bw = w * (0.4 + r() * 0.5);
      x.fillStyle = cols[(r() * cols.length) | 0]; x.fillRect(px, i * bh, bw, bh);
      x.globalAlpha = 0.18; for (let k = 0; k < 6; k++) { x.fillStyle = r() < 0.5 ? '#7a5634' : '#f1d6a8'; x.fillRect(px, i * bh + 2 + r() * (bh - 4), bw, 1); }
      x.globalAlpha = 1; x.fillStyle = seam; x.fillRect(px, i * bh, 2, bh);
      px += bw;
    }
    x.fillStyle = seam; x.fillRect(0, i * bh, w, 2);
  }
}
export const tex4 = {
  // 교실 나무 마루 (텍스처 1장 ≈ 2 m)
  classFloor: () => cached('classFloor', () => { const c = cvs(512, 512), x = c.getContext('2d'); boards(x, 512, 512, 8, ['#c99a62', '#be8f58', '#d2a66c', '#c3945c'], rng(61), '#8a6238'); return finishTex(c); }),
  // 체육관 마루: 밝은 단풍나무 + 코트 선 (텍스처 1장 = 방 전체로 펴서 쓴다)
  gymFloor: () => cached('gymFloor', () => {
    const c = cvs(1024, 768), x = c.getContext('2d'); const r = rng(62);
    x.save(); x.scale(1, 1); boards(x, 1024, 768, 30, ['#e8c690', '#e2bd84', '#edcd9a', '#dfb97f'], r, '#c39a62'); x.restore();
    x.strokeStyle = '#d23a32'; x.lineWidth = 6; x.strokeRect(40, 40, 944, 688);
    x.beginPath(); x.moveTo(512, 40); x.lineTo(512, 728); x.stroke();
    x.beginPath(); x.arc(512, 384, 90, 0, 7); x.stroke();
    x.strokeStyle = '#2f6fd6';
    for (const sx of [40, 984]) { x.beginPath(); x.arc(sx, 384, 230, sx < 500 ? -PI / 2 : PI / 2, sx < 500 ? PI / 2 : PI * 1.5); x.stroke(); x.strokeRect(sx < 500 ? 40 : 794, 300, 190, 168); }
    return finishTex(c);
  }),
  // 체육관 마루 (방 크기에 맞춘 코트): 1 m = 40 px. 테두리 · 중앙선 · 센터서클 · 양 끝 제한 구역 · 자유투 원 · 3점 라인
  // 골대 자리 = 양 끝 벽에서 1.6 m (map.js 의 체육관 자동 배치와 같은 값)
  gymCourt: (w, d) => cached('gymCourt' + w + 'x' + d, () => {
    const P = 40, cw = Math.round(w * P), ch = Math.round(d * P);
    const c = cvs(cw, ch), x = c.getContext('2d'); const r = rng(64);
    boards(x, cw, ch, Math.round(d / 0.25), ['#e8c690', '#e2bd84', '#edcd9a', '#dfb97f'], r, '#c39a62');
    const m = 0.5 * P, L = cw - m * 2, Wd = ch - m * 2, cx = cw / 2, cy = ch / 2;
    const hoopIn = 1.6 * P - m; // 골대 = 끝선에서 안쪽
    const keyL = Math.min(5.8 * P, L * 0.24), keyW = Math.min(4.9 * P, Wd * 0.36), ftR = Math.min(1.8 * P, keyW / 2);
    const R3 = Math.min(6.75 * P, L / 2 - hoopIn - 1.2 * P, Wd / 2 - 0.3 * P);
    // 제한 구역 칠
    x.fillStyle = 'rgba(47,95,168,0.55)';
    x.fillRect(m, cy - keyW / 2, keyL, keyW); x.fillRect(cw - m - keyL, cy - keyW / 2, keyL, keyW);
    x.fillStyle = 'rgba(210,58,50,0.35)'; x.beginPath(); x.arc(cx, cy, 1.8 * P, 0, 7); x.fill();
    x.lineWidth = 5; x.strokeStyle = '#f7f3ea';
    x.strokeRect(m, m, L, Wd);
    x.beginPath(); x.moveTo(cx, m); x.lineTo(cx, ch - m); x.stroke();
    x.beginPath(); x.arc(cx, cy, 1.8 * P, 0, 7); x.stroke();
    x.beginPath(); x.arc(cx, cy, 0.6 * P, 0, 7); x.stroke();
    x.save(); x.beginPath(); x.rect(m, m, L, Wd); x.clip();
    for (const sd of [-1, 1]) {
      const bx = sd < 0 ? m : cw - m, hx = bx - sd * hoopIn;
      x.strokeRect(sd < 0 ? m : cw - m - keyL, cy - keyW / 2, keyL, keyW);
      x.beginPath(); x.arc(bx - sd * keyL, cy, ftR, 0, 7); x.stroke();
      // 3점 라인: 골대 둘레 원 + 끝선까지 곧은 선
      const a0 = Math.asin(Math.min(1, (Wd / 2 - 0.9 * P) / R3));
      x.beginPath();
      if (sd < 0) x.arc(hx, cy, R3, -a0, a0); else x.arc(hx, cy, R3, PI - a0, PI + a0);
      x.stroke();
      const yy = Math.sin(a0) * R3, xx = hx - sd * Math.cos(a0) * R3;
      for (const sy of [-1, 1]) { x.beginPath(); x.moveTo(bx, cy + sy * yy); x.lineTo(xx, cy + sy * yy); x.stroke(); }
    }
    x.restore();
    return finishTex(c);
  }),
  // 학교 벽: 아래 연두 징두리 + 위 크림색 (텍스처 1장 = 폭 2 m × 높이 3 m)
  schoolWall: () => cached('schoolWall', () => {
    const c = cvs(256, 384), x = c.getContext('2d');
    x.fillStyle = '#f2ecd9'; x.fillRect(0, 0, 256, 384);
    x.fillStyle = '#9cc48e'; x.fillRect(0, 384 - 128, 256, 128);
    x.fillStyle = '#6f9a62'; x.fillRect(0, 384 - 132, 256, 6);
    x.globalAlpha = 0.08; const r = rng(63); for (let i = 0; i < 1500; i++) { x.fillStyle = r() < 0.5 ? '#000' : '#fff'; x.fillRect(r() * 256, r() * 384, 2, 2); } x.globalAlpha = 1;
    return finishTex(c);
  }),
  // 체육관 벽: 아래 남색 보호 패드 + 위 흰 벽돌
  gymWall: () => cached('gymWall', () => {
    const c = cvs(256, 384), x = c.getContext('2d');
    x.fillStyle = '#ecebe6'; x.fillRect(0, 0, 256, 384);
    x.strokeStyle = '#d3d1c9'; x.lineWidth = 2;
    for (let i = 0; i < 16; i++) { const y = i * 16; x.beginPath(); x.moveTo(0, y); x.lineTo(256, y); x.stroke(); for (let k = 0; k < 5; k++) { const bx = k * 64 + (i % 2) * 32; x.beginPath(); x.moveTo(bx, y); x.lineTo(bx, y + 16); x.stroke(); } }
    x.fillStyle = '#2f4f8a'; x.fillRect(0, 256, 256, 128);
    x.fillStyle = '#243f70'; for (let k = 0; k < 4; k++) x.fillRect(k * 64, 256, 3, 128);
    return finishTex(c);
  }),
};

export { D4 };
