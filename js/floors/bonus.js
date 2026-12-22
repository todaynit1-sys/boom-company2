// 번외 짧은 게임의 방 셋 — 엘리베이터 목록에는 없고 main.js 가 registerFloor 로 등록한다 (규칙은 js/bonus.js).
//   bonusCar    차 뿌수기: 지하 주차장 한 칸. 서쪽 굴에서 차가 들어오고 부서진 차는 동쪽 굴로 밀려 나간다
//   bonusThrow  멀리 던지기: 사내 체육대회 잔디밭. 던지는 원 = (0, 0), 던지는 쪽 = −z, 5 m 마다 줄 · 10 m 마다 숫자
//   bonusGlass  와장창: 사방이 통유리인 방 + 가운데 유리 칸막이 네 줄 (유리 안쪽 줄은 W.inner — 양쪽에서 깨진다)
// 사람: role 'walker' = 구경꾼 (맞지도 놀라지도 않는다), 'worker' = 멀리 던지기 차례를 기다리는 동료
const PI = Math.PI;
const SKY = {}; // 하늘 그림 재질 (시간마다 한 번만)
function skyRing(ctx, R, cx, cz, rot, time = 'skyDay', y0 = 1.6 - 0.38 * 90) {
  const { THREE, tex2 } = ctx;
  if (!SKY[time]) { const t = tex2[time]().clone(); t.repeat.set(2, 1); t.needsUpdate = true; SKY[time] = new THREE.MeshBasicMaterial({ map: t, fog: false, side: THREE.BackSide, depthWrite: false }); }
  const g = new THREE.CylinderGeometry(R, R, 90, 48, 1, true), m = new THREE.Mesh(g, SKY[time]);
  m.position.set(cx, y0 + 45, cz); m.rotation.y = rot; /* (그림 이음매를 안 보이는 쪽으로) */ m.renderOrder = -1; m.castShadow = m.receiveShadow = false; m.frustumCulled = false;
  ctx.add(m, { decor: false }); ctx.dispose(g);
}
const textTex = (ctx, key, w, h, text, color, bg = null) => ctx.canvasTex('bonus:' + key, w, h, (x) => {
  x.clearRect(0, 0, w, h);
  if (bg) { x.fillStyle = bg; x.fillRect(0, 0, w, h); }
  let s = h * 0.82; x.textAlign = 'center'; x.textBaseline = 'middle';
  do { x.font = `900 ${s}px ${ctx.KFONT}`; s -= 4; } while (x.measureText(text).width > w * 0.94 && s > 10);
  x.fillStyle = color; x.fillText(text, w / 2, h / 2 + h * 0.03);
});

// ================================================================ 차 뿌수기
export const bonusCar = {
  id: 'bonusCar', label: '번외', name: '번외 · 차 뿌수기', sub: '지하 주차장', bonus: true, outside: true,
  size: { w: 18, d: 13, h: 3.6 }, light: { preset: 'garage', hemiI: 1.45, exposure: 1.12 }, music: 'rage', stepSfx: 'step',
  build(ctx) {
    const { M, tex2 } = ctx, W = 18, D = 13, H = 3.6, hw = W / 2, hd = D / 2;
    ctx.floor(M.tex('bonusGarage', tex2.parkingFloor(), W / 4, D / 4, { roughness: 0.72, metalness: 0.02 }), W + 12, D);
    ctx.ceiling(M.tex('garageCeil', tex2.concrete(), 28 / 2.4, 18 / 2.4, { roughness: 1, color: '#e6e3dd' }), W, D, H);
    const conc = M.tex('garageWall', tex2.concrete(), 28 / 2.4, 3.1 / 2.4, { roughness: 0.95, color: '#ebe8e2' });
    ctx.wall('x', -hd, -1, -hw - 0.2, hw + 0.2, H, conc); ctx.wall('x', hd, 1, -hw - 0.2, hw + 0.2, H, conc);
    const hole = [{ a0: -1.7, a1: 1.7, top: 2.5 }];
    ctx.wall('z', -hw, -1, -hd, hd, H, conc, hole); ctx.wall('z', hw, 1, -hd, hd, H, conc, hole);
    // 굴 (차가 드나드는 어두운 통로)
    const dark = M.std('rampDark', { color: '#1c2026', roughness: 1 });
    for (const s of [-1, 1]) {
      for (const z of [-1, 1]) ctx.box(6, 2.6, 0.12, dark, s * (hw + 3.2), 0, z * 1.8, { cast: false });
      ctx.box(6, 0.1, 3.7, dark, s * (hw + 3.2), 2.5, 0, { cast: false }); ctx.box(0.1, 2.6, 3.7, dark, s * (hw + 6.1), 0, 0, { cast: false });
    }
    // 벽 띠 + 노란 줄 + 형광등
    const band = M.std('bonusBand', { color: '#d9512f', roughness: 0.8 }), stripe = M.std('garageStripe', { color: '#f2c21b', roughness: 0.6 });
    for (const s of [-1, 1]) { ctx.box(W, 1.0, 0.02, band, 0, 0, s * (hd - 0.012), { cast: false }); ctx.box(W, 0.12, 0.022, stripe, 0, 1.0, s * (hd - 0.012), { cast: false }); }
    const tube = M.std('tube', { color: '#f4fbff', emissive: '#e8f4ff', emissiveIntensity: 1.7, roughness: 0.4 });
    for (let x = -7.2; x <= 7.3; x += 3.6) for (const z of [-4.4, -1.4, 1.4, 4.4]) ctx.box(1.5, 0.05, 0.14, tube, x, H - 0.06, z, { cast: false });
    ctx.light(0, 3.1, 0, { color: '#ffe3b8', intensity: 9, distance: 9 });
    // 가운데 자리: 노란 빗금 테두리 + 차가 지나는 길
    const hatch = ctx.canvasTex('bonusHatch', 256, 32, (x, w, h) => { x.fillStyle = '#f2c21b'; x.fillRect(0, 0, w, h); x.fillStyle = '#23262b'; for (let i = -1; i < 9; i++) { x.beginPath(); x.moveTo(i * 32, h); x.lineTo(i * 32 + 16, h); x.lineTo(i * 32 + 32, 0); x.lineTo(i * 32 + 16, 0); x.fill(); } });
    for (const s of [-1, 1]) { ctx.decal(0, s * 1.75, 6.2, 0.26, { map: hatch, key: 'bonusHatch' }); ctx.decal(s * 6.2, s * 0, 5.4, 0.12, { color: '#e8c41c', key: 'centreDash' }); }
    ctx.decal(0, 4.7, 6.4, 1.1, { map: textTex(ctx, 'carFloor', 768, 128, '마음껏 부수세요', '#f4efe0'), key: 'bonusCarText' });
    // 북쪽 벽: 현수막 · 구경꾼 (바리케이드 뒤)
    ctx.decorProp('banner', 0, 1.72, -hd + 0.03, 0, { text: '오늘의 폐차 · 스트레스 해소 구역', w: 6.4, h: 0.62 }, { cast: false });
    for (const x of [-5.4, -3.6, 3.6, 5.4]) ctx.decorProp('barrier', x, 0, -4.55, 0, {}, { collide: true, cast: false });
    const crowd = [['workerF1', -5.6, 'cheer'], ['workerM2', -3.9, 'talk'], ['glasses', 3.7, 'cheer'], ['chubby', 5.4, 'stretch']];
    crowd.forEach(([p, x, anim], i) => ctx.npc(p, x, -5.5, { rotY: 0, anim, role: 'walker', face: 'smile', variantSeed: 610 + i }));
    for (const [x, z] of [[-7.9, 5.6], [-7.2, 5.8], [7.9, 5.6]]) ctx.decorProp('tireStack', x, 0, z, 0, {}, { collide: true });
    ctx.spawn(0, 2.2, PI);
    ctx.anchor('car', 0, 0);
  },
};

// ================================================================ 멀리 던지기
export const FIELD = 66; // 줄이 그려진 길이 (m)
export const bonusThrow = {
  id: 'bonusThrow', label: '번외', name: '번외 · 멀리 던지기', sub: '사내 체육대회', bonus: true, outside: true,
  size: { w: 48, d: 90, h: 40 },
  light: { preset: 'day', sunDir: [0.5, 0.75, 0.55], fog: '#d9e8f4', fogNear: 60, fogFar: 170, hemiI: 1.05, env: 0.42 },
  music: 'office', stepSfx: 'stepCarpet',
  build(ctx) {
    const { M, THREE } = ctx, zc = -32;
    ctx.bounds(-24, 24, -76, 7);
    skyRing(ctx, 92, 0, zc, PI / 2);
    ctx.floor(M.std('bonusGrassOut', { color: '#79a85c', roughness: 1 }), 200, 200, 0, zc);
    // 5 m 마다 번갈아 깎은 잔디 + 하얀 줄, 10 m 마다 큰 숫자
    const g1 = { color: '#86bd63', key: 'bonusG1' }, g2 = { color: '#77ad57', key: 'bonusG2' }, white = { color: '#f6f5ee', key: 'roadWhite', y: 0.014 };
    ctx.decal(0, 2.5, 26, 9, g2);
    for (let i = 0; i < 14; i++) {
      const z0 = -2 - i * 5 + (i ? 2 : 0), z1 = -(i + 1) * 5;
      ctx.decal(0, (z0 + z1) / 2, 26, Math.abs(z1 - z0), i % 2 ? g2 : g1);
    }
    for (let d = 5; d <= FIELD; d += 5) ctx.decal(0, -d, 26, d % 10 ? 0.09 : 0.2, white);
    for (const s of [-1, 1]) ctx.decal(s * 13, (2 - 70) / 2, 0.14, 72, white);
    for (let d = 10; d <= 60; d += 10) for (const x of [-8.6, 8.6]) ctx.decal(x, -d - 1.35, 4.4, 2.2, { map: textTex(ctx, 'm' + d, 256, 128, d + 'm', '#ffffff'), key: 'bonusM' + d, y: 0.016 });
    // 던지는 원
    ctx.decal(0, 0, 4.4, 4.4, { map: ctx.canvasTex('bonusCircle', 256, 256, (x, w) => { x.clearRect(0, 0, w, w); x.fillStyle = '#c9764e'; x.beginPath(); x.arc(w / 2, w / 2, w * 0.47, 0, 7); x.fill(); x.strokeStyle = '#ffffff'; x.lineWidth = 9; x.stroke(); }), key: 'bonusCircle', y: 0.02 });
    // 먼 쪽 현수막 문 + 양쪽 나무 · 뒤쪽 울타리
    const post = M.std('bonusPost', { color: '#e9e6df', roughness: 0.6 });
    for (const x of [-6, 6]) ctx.box(0.3, 6.2, 0.3, post, x, 0, -68, { cast: false });
    const bn = new THREE.Mesh(new THREE.PlaneGeometry(12, 2), M.std('bonusBanner', { map: textTex(ctx, 'field', 1024, 170, '사내 체육대회 · 동료 멀리 던지기', '#ffffff', '#d8433a'), roughness: 0.8 }));
    bn.position.set(0, 5.1, -67.8); bn.castShadow = false; ctx.add(bn);
    for (let i = 0; i < 9; i++) for (const s of [-1, 1]) ctx.decorProp('streetTree', s * (18.5 + (i % 3) * 1.4), 0, -4 - i * 8.2, i * 1.3, {}, { cast: false, scale: 1.1 + (i % 2) * 0.25 });
    for (let i = 0; i < 6; i++) ctx.decorProp('streetTree', -20 + i * 8, 0, -74.5, i, {}, { cast: false, scale: 1.35 });
    for (const [x, z, y, s, sd] of [[-34, -70, 22, 6, 2], [22, -84, 26, 7, 3], [46, -40, 20, 5, 4]]) ctx.decorProp('cloud', x, y, z, sd, { seed: sd }, { scale: s, cast: false });
    // 구경꾼 (양옆 앞쪽) · 심판
    const crowd = [['workerF2', -5.6, -3.4, 'cheer'], ['glasses', -6.6, -5.4, 'talk'], ['workerM1', 5.7, -4.2, 'cheer'], ['workerF1', 6.7, -6.2, 'cheer']];
    crowd.forEach(([p, x, z, anim], i) => ctx.npc(p, x, z, { rotY: x < 0 ? 1.1 : -1.1, anim, role: 'walker', face: 'smile', variantSeed: 630 + i }));
    // 차례를 기다리는 동료 여섯 (오른쪽 뒤에 한 줄)
    const Q = ctx.anchors.queue = [];
    ['workerM2', 'workerF1', 'chubby', 'glasses', 'workerF2', 'workerM1'].forEach((p, i) => {
      const x = 3.4 + i * 0.95, z = 0.6 + (i % 2) * 0.12; Q.push([x, z]);
      ctx.npc(p, x, z, { rotY: -PI / 2, anim: 'idle', role: 'worker', face: 'normal', variantSeed: 650 + i });
    });
    // 착지 깃발 5개 (꽂히기 전엔 크기 0), 최고 기록 금색 줄, 방향 화살표 + 부채꼴 — bonus.js 가 움직인다
    const A = ctx.anchors, zero = new THREE.Matrix4().makeScale(0, 0, 0);
    const pg = new THREE.CylinderGeometry(0.035, 0.035, 1.7, 6); pg.translate(0, 0.85, 0);
    const fg = new THREE.ConeGeometry(0.34, 0.8, 3); fg.scale(1, 1, 0.12); fg.rotateZ(-PI / 2); fg.translate(0.42, 1.4, 0);
    const poles = new THREE.InstancedMesh(pg, post, 5), cloth = new THREE.InstancedMesh(fg, M.std('bonusFlag', { color: '#e0402f', roughness: 0.7 }), 5);
    for (const im of [poles, cloth]) { for (let i = 0; i < 5; i++) im.setMatrixAt(i, zero); im.frustumCulled = false; im.castShadow = true; ctx.add(im, { decor: false }); ctx.dispose(im); }
    ctx.dispose(pg); ctx.dispose(fg);
    A.flags = [poles, cloth];
    const lg = new THREE.PlaneGeometry(26, 0.3), line = new THREE.Mesh(lg, basic(THREE, 'gold', '#ffc21f'));
    line.rotation.x = -PI / 2; line.position.y = 0.03; line.visible = false; ctx.add(line, { decor: false }); ctx.dispose(lg); A.bestLine = line;
    const s = new THREE.Shape(); s.moveTo(-0.13, 1.0); s.lineTo(-0.13, 2.1); s.lineTo(-0.42, 2.1); s.lineTo(0, 2.75); s.lineTo(0.42, 2.1); s.lineTo(0.13, 2.1); s.lineTo(0.13, 1.0);
    const ag = new THREE.ShapeGeometry(s); ag.rotateX(PI / 2); // (+z 를 본다)
    const arrow = new THREE.Mesh(ag, basic(THREE, 'arrow', '#ff5a1f')); arrow.material.side = THREE.DoubleSide; arrow.material.opacity = 1; arrow.renderOrder = 1; arrow.position.y = 0.05; arrow.visible = false;
    ctx.add(arrow, { decor: false }); ctx.dispose(ag); A.arrow = arrow;
    const cg = new THREE.RingGeometry(2.35, 6.2, 24, 1, PI / 2 - 0.42, 0.84), cone = new THREE.Mesh(cg, basic(THREE, 'cone', '#1fb866'));
    cone.rotation.x = -PI / 2; cone.position.y = 0.035; cone.visible = false; ctx.add(cone, { decor: false }); ctx.dispose(cg); A.cone = cone;
    ctx.spawn(0, 0.5, PI);
  },
};
const BM = new Map();
// 바닥 표시용 (fx.js 목표 표시와 같은 재질 설정 — 새 셰이더 종류를 만들지 않는다)
function basic(THREE, key, color) { let m = BM.get(key); if (!m) { m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }); BM.set(key, m); } return m; }

// ================================================================ 와장창
export const bonusGlass = {
  id: 'bonusGlass', label: '번외', name: '번외 · 와장창', sub: '유리 전시장', bonus: true, outside: true,
  size: { w: 15, d: 11, h: 3.2 },
  light: { preset: 'sunset', fogNear: 60, fogFar: 200 }, music: 'rage', stepSfx: 'step',
  build(ctx) {
    const { M, F } = ctx, W = 15, D = 11, H = 3.2, hw = W / 2, hd = D / 2, y0 = 0.3, y1 = 2.75;
    ctx.floor(M.std('bonusGlassFloor', { color: '#34506b', roughness: 0.55 }), W, D); ctx.ceiling(M.ceilOffice(), W, D, H);
    for (let x = -6; x <= 6; x += 3) for (let z = -4.5; z <= 4.5; z += 3) if (((x + z * 2) / 3) & 1) ctx.decal(x, z, 3, 3, { color: '#40617f', key: 'bonusGlassTile' });
    skyRing(ctx, 80, 0, 0, 0.95, 'skyDusk');
    const sill = M.std('bonusSill', { color: '#f2ead8', roughness: 0.7 }), alu = M.std('bonusFrame', { color: '#ef8a2d', roughness: 0.5 });
    // 바깥 통유리: 남북 10칸 · 동서 7칸
    const outer = (axis, at, side, half, bays) => {
      const w = ctx.window({ axis, at, side, from: -half, to: half, bays, y0, y1 }); w.frag = 1;
      const L = half * 2, bx = (lw, h, y, a, th) => (axis === 'z' ? ctx.box(lw, h, th, y < 1 ? sill : alu, a, y, at + side * 0.06, { cast: false }) : ctx.box(th, h, lw, y < 1 ? sill : alu, at + side * 0.06, y, a, { cast: false }));
      bx(L + 0.3, y0, 0, 0, 0.22); bx(L + 0.3, H - y1, y1, 0, 0.22);
      if (axis === 'z') ctx.collider(0, at + side * 0.06, half, 0.1, y0); else ctx.collider(at + side * 0.06, 0, 0.1, half, y0);
      for (let i = 0; i <= bays; i++) { const a = -half + i * (L / bays); if (axis === 'z') ctx.box(0.07, y1 - y0, 0.09, alu, a, y0, at, { cast: false }); else ctx.box(0.09, y1 - y0, 0.07, alu, at, y0, a, { cast: false }); }
    };
    outer('z', -hd, -1, hw, 10); outer('z', hd, 1, hw, 10); outer('x', -hw, -1, hd, 7); outer('x', hw, 1, hd, 7);
    // 가운데 유리 칸막이 네 줄 (3칸씩): 깨지기 전에는 못 지나간다
    for (const z of [-1.9, 1.7]) for (const s of [-1, 1]) {
      const a = Math.min(s * 1.6, s * 5.8), b = Math.max(s * 1.6, s * 5.8);
      const w = ctx.window({ axis: 'z', at: z, side: 1, from: a, to: b, bays: 3, y0: 0.12, y1: 2.45 });
      w.inner = true; w.frag = 1; F.outZones.pop();
      for (const bay of w.bays) ctx.rect(bay.x, z, w.L / 2, 0.05, 0, 2.5, { active: () => bay.intact });
      ctx.box(b - a + 0.1, 0.1, 0.14, alu, (a + b) / 2, 0.02, z, { cast: false }); ctx.box(b - a + 0.1, 0.07, 0.1, alu, (a + b) / 2, 2.46, z);
      for (let i = 0; i <= 3; i++) ctx.box(0.07, 2.45, 0.09, alu, a + i * w.L, 0.02, z);
    }
    // 유리 소품이 놓일 탁자 둘 (병 · 잔은 bonus.js 가 놓고, 다 깨면 다시 놓는다)
    const T = ctx.anchors.tables = [[-3.7, -0.1], [3.7, -0.1]];
    for (const [x, z] of T) { ctx.box(1.7, 0.06, 0.7, M.std('bonusTable', { color: '#d8b88a', roughness: 0.6 }), x, 0.76, z, { collide: true }); for (const s of [-1, 1]) ctx.box(0.08, 0.76, 0.6, alu, x + s * 0.7, 0, z); ctx.collider(x, z, 0.85, 0.35, 0.8); }
    ctx.light(0, 2.9, 0, { color: '#fff0d8', intensity: 5, distance: 9 });
    ctx.spawn(0, 3.4, PI);
  },
};
export const BONUS_FLOORS = [bonusCar, bonusThrow, bonusGlass];
export const BONUS_FLOOR = { car: 'bonusCar', throw: 'bonusThrow', glass: 'bonusGlass' };
