// 회사 뿌개기 — props4: 내 맵 만들기의 학교 · 체육관 소품 + 바닥 · 벽 텍스처 (tex4).
// props2 의 도우미 · 재질 캐시(K)를 그대로 쓰고, level.js 가 addProps(D4) 로 props2 목록에 더한다 (가격은 props2 와 같은
// ×10 단위 → level.js 가 0.1 배). 단계별로 부서지는 것(brk)은 props3.js 머리말의 약속을 따른다.
// 학교 소품은 어른(선생님 · 교직원)이 일하는 학교 — 학생 캐릭터는 만들지 않는다. 이름 · 글자는 전부 가상.
import * as THREE from 'three';
import { K } from './props2.js';
import { rng, finishTex, KFONT } from './tex.js';

const { M, G, boxG, cylG, sphG, planeG, torG, add, B, RB, C, S, noShadow, dyn, grp, rod, texMat, glowMat, fitText, rrect, bake, crackMat, scatterG } = K;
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
