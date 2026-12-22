// 번외 짧은 게임 3종 — 차 뿌수기 · 멀리 던지기 · 와장창. 목록(BONUS)은 첫 화면 메뉴도 가져다 쓴다.
export const BONUS = [
  { id: 'car', name: '차 뿌수기', sub: '45초 동안 줄줄이 들어오는 차를 부순다', unit: 'won', seconds: 45, rule: '가운데 차를 때려 부수면 더 비싼 다음 차가 들어온다' },
  { id: 'throw', name: '멀리 던지기', sub: '기회 5번 · 빙빙 돌려 가장 멀리', unit: 'm', seconds: 0, rule: '동료를 잡고 꾹 눌러 돌리다가 거리선 쪽을 볼 때 놓는다' },
  { id: 'glass', name: '와장창', sub: '30초 동안 유리란 유리는 다 깬다', unit: 'count', seconds: 30, rule: '쉬지 않고 이어 깨면 배수가 오른다 · 다 깨면 새 유리가 끼워진다' },
];
export const bonusOf = (id) => BONUS.find((b) => b.id === id) || null;

// ================================================================ 놀이 규칙 (main.js 가 createBonus(api) 로 만들어 잇는다)
// 차례: main.start('bonus') → begin(id) → 3·2·1 → go() → 매 틱 tick() → 시간이 다 되거나 다섯 번 던지면 api.end() → result() 로 청구서
// 방은 floors/bonus.js, 돌리기는 grab.js 의 'spin', 유리 깨기 · 끼우기는 toys.js.
const PI = Math.PI, GRAV = 14;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[(Math.random() * a.length) | 0];
const fmt = (n) => Math.round(n).toLocaleString('ko-KR');
const wrap = (a) => { while (a > PI) a -= 2 * PI; while (a < -PI) a += 2 * PI; return a; };

// 차 뿌수기: 갈수록 단단하고 비싸다 (hp = 주먹 몇 대, 발차기는 2대 몫). 다 부수면 마지막 차가 색만 바꿔 1.25배씩 더 단단하게
const CARS = [
  { n: '낡은 경차', hp: 10, price: 3800000, o: { color: '#e9c33f', plate: '11가 1004' } },
  { n: '출퇴근 소형차', hp: 13, price: 9000000, o: { color: '#4a86d0', plate: '22나 0815' } },
  { n: '택시', hp: 16, price: 17000000, o: { taxi: true, plate: '33바 3333' } },
  { n: '주말용 빨간 차', hp: 19, price: 28000000, o: { color: '#d9433a', plate: '44다 7777' } },
  { n: '새로 뽑은 흰 차', hp: 22, price: 42000000, o: { color: '#eceae4', plate: '55라 0001' } },
  { n: '민트색 한정판', hp: 26, price: 68000000, o: { color: '#4fbf9f', plate: '66마 8282' } },
  { n: '사장님 차', hp: 30, price: 150000000, o: { boss: true, plate: '01가 0001' } },
];
// 와장창: 이어 깬 장수 → 배수 (배수가 오르면 옆 칸도 그만큼 따라 깨진다)
const CHAIN_AT = [0, 4, 9, 16], CHAIN_SEC = 1.6, PANE = 25000;
const THROWS = 5, SPIN_FULL = 3.2, SPIN_SLIP = 5.2;

export function createBonus(D) {
  // D: { THREE, G, P, CAM, camera, fx, sfx, ui, after, toys, grab, npcCtx, addMoney, addItem, makeAny, syncRec, shake, hitStop, slowMo, fovPunch,
  //      bigMoment, vibrate, isCalm, note, end, best(id), TOUCH }
  const { THREE, G, P, fx, sfx, ui } = D;
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  let B = null; // 지금 판
  const cp = V(), cl = V();
  const id = () => (B ? B.id : null);
  const running = () => !!(B && B.on);
  const hud = (main, sub, left = null) => { if (ui.bonusHud && B) ui.bonusHud({ id: B.id, main, sub, left }); };

  // ---------------------------------------------------------------- 시작 · 끝
  function begin(which) {
    const def = bonusOf(which) || BONUS[0];
    B = G.bonus = { id: def.id, def, on: false, t: 0, best: D.best(def.id), S: G.S };
    P.controls = false; P.rage = true;
    if (def.id === 'car') carInit(); else if (def.id === 'throw') throwInit(); else glassInit();
    ui.mission({ title: def.name, sub: def.rule, tone: 'rage' });
    ui.timer(def.seconds || null);
    show();
    if (B.id === 'throw') camThrow(0, true);
    const b = B;
    for (let i = 0; i < 3; i++) D.after(0.35 + i * 0.75, () => { if (B !== b) return; ui.banner(String(3 - i), i === 0 ? def.rule : '', 740); sfx('beep', { vol: 0.5, pitch: 1 }); });
    D.after(0.35 + 3 * 0.75, () => { if (B === b) go(); });
  }
  function go() {
    B.on = true; B.t = 0;
    P.controls = true; G.rampage = true; G.canDamage = true; G.timeLeft = B.def.seconds || null;
    ui.banner('시작!', '', 900); sfx('whistle', { vol: 0.7 });
    if (B.id === 'throw') nextUp();
  }
  function stop() { if (ui.bonusHud) ui.bonusHud(null); if (B) B.on = false; }
  function clear() { B = null; G.bonus = null; if (ui.bonusHud) ui.bonusHud(null); }
  function show() {
    if (!B) return;
    if (B.id === 'car') hud(`${fmt(G.money)}원`, B.cur.dead ? `${B.n}대 폐차` : `${B.n + 1}대째 · ${B.cur.def.n}`);
    else if (B.id === 'glass') hud(`${B.panes}장`, B.mul > 1 ? `연속 ${B.chain}장 · ${B.mul}배` : `피해액 ${fmt(G.money)}원`);
    else {
      const s = B.phase === 'spin' ? `힘 ${Math.round(B.k * 100)}%` : B.phase === 'fly' ? `${Math.max(0, -B.who.pos.z).toFixed(1)}m` : B.top > 0 ? `${B.top.toFixed(1)}m` : '0.0m';
      const t = B.phase === 'spin' ? (B.k >= 1 ? '어질어질… 얼른 놓기!' : '화살표가 거리선 쪽일 때 놓기!') : B.phase === 'fly' ? '날아가는 중' : B.phase === 'ready' ? (D.TOUCH ? '돌리기 버튼을 꾹!' : 'Z를 꾹 눌러 돌리기') : B.top > 0 ? '이번 판 최고' : '다음 사람 나와요';
      hud(s, t, THROWS - B.dists.length);
    }
  }
  // 청구서에 줄 것
  function result() {
    const L = [];
    let score = 0;
    if (B.id === 'car') {
      score = Math.round(G.money);
      L.push(['부순 차', `${B.n}대`]);
      if (B.cur && !B.cur.dead && B.cur.rec.stage > 0) L.push(['부수다 만 차', B.cur.def.n]);
      if (B.done.length) L.push(['제일 비싼 차', B.done[B.done.length - 1]]);
    } else if (B.id === 'throw') {
      score = Math.round(B.top * 10) / 10;
      B.dists.forEach((d, i) => L.push([`${i + 1}번째`, `${d.toFixed(1)}m`]));
    } else {
      score = B.panes;
      L.push(['피해액', `${fmt(G.money)}원`], ['최고 연속', `${B.topChain}장`]);
      if (B.sets) L.push(['새 유리로 갈아 끼움', `${B.sets}번`]);
    }
    return { id: B.id, name: B.def.name, score, unit: B.def.unit, lines: L };
  }
  function title(score) {
    const T = {
      car: [[0, '세차만 하고 감', '차가 더 깨끗해졌어요.'], [15e6, '초보 폐차공', '손맛을 보기 시작했어요.'], [6e7, '폐차장 에이스', '사장님이 명함을 달래요.'], [1.6e8, '걸어 다니는 압축기', '차들이 피해 다녀요.'], [3e8, '주차장의 전설', '보험사에서 전화가 왔어요.']],
      throw: [[0, '살짝 내려놓기', '배려심이 넘쳐요.'], [12, '동료 배웅', '꽤 멀리 보냈어요.'], [28, '사내 체육대회 대표', '인사팀이 기록을 재고 있어요.'], [42, '인간 투석기', '점처럼 작아졌어요.'], [54, '항공사 스카우트', '비행기보다 빨라요.']],
      glass: [[0, '유리 닦고 감', '반짝반짝하네요.'], [15, '유리 가게 단골', '사장님이 웃고 있어요.'], [40, '와장창 전문가', '소리가 아주 시원해요.'], [80, '유리 폭풍', '남은 유리가 없어요.'], [130, '유리의 악몽', '유리들이 먼저 떨어요.']],
    }[B.id];
    let r = T[0]; for (const x of T) if (score >= x[0]) r = x;
    return { title: r[1], comment: r[2] };
  }

  // ---------------------------------------------------------------- 매 틱 (gdt = 게임 시간, rdt = 실제 시간)
  function tick(gdt, rdt) {
    if (!B || B.S !== G.S) return;
    B.t += gdt;
    G.special = 0;
    if (B.id === 'car') carTick(gdt);
    else if (B.id === 'throw') throwTick(gdt, rdt);
    else glassTick(gdt);
  }
  // main.js emit() 이 알려 준다: 'carStage'(value = 단계) · 'break'
  function onEmit(kind, rec, value) {
    if (!B) return;
    if (B.id === 'car' && kind === 'carStage') carParts(rec, value);
    if (B.id === 'car' && kind === 'break' && B.cur && rec === B.cur.rec) carDown();
    if (B.id === 'glass' && kind === 'break') paneBroken(rec);
  }

  // ================================================================ 차 뿌수기
  const INX = -12.4, GAP = 4.75; // 다음 차가 기다리는 굴 속 자리, 두 차 사이
  function carInit() { B.n = 0; B.made = 0; B.done = []; B.out = []; B.bits = []; B.cur = makeCar(0); B.next = makeCar(INX); }
  function makeCar(x) {
    const i = B.made++, last = CARS.length - 1, over = Math.max(0, i - last);
    const def = over ? Object.assign({}, CARS[last], { n: `사장님 차 ${over + 1}호`, hp: Math.round(CARS[last].hp * Math.pow(1.25, over)), price: Math.round(CARS[last].price * Math.pow(1.25, over) / 1e6) * 1e6 }) : CARS[i];
    const S = B.S, prop = D.makeAny('car', def.o);
    S.F.group.add(prop.group);
    const rec = S.phys.addProp(prop, x, 0, 0, PI / 2, 'bonusCar', { prop, type: 'car' });
    rec.hp = rec.hpMax = def.hp; rec.price = def.price; rec.rawPrice = def.price; rec.name = def.n;
    return { rec, def, x, dead: false, off: new Set() };
  }
  function place(C, x) { C.x = x; const b = C.rec.body; b.position.x = x; b.position.z = 0; b.velocity.set(0, 0, 0); b.angularVelocity.set(0, 0, 0); D.syncRec(C.rec); b.sleep(); }
  // 단계마다 진짜 부품이 떨어져 나간다: 1 문 · 2 앞 범퍼 + 문 · 3 보닛 + 뒤 범퍼 · 4 남은 문
  const DROP = [[], [['doors', 2]], [['bumpers', 0], ['doors', 0]], [['hood'], ['bumpers', 1]], [['doors', 1], ['doors', 3]]];
  function carParts(rec, st) {
    const C = B.cur; if (!C || C.rec !== rec) return;
    const pp = rec.prop.parts, c = rec.body.position;
    for (let k = 1; k <= st; k++) for (const [key, i] of DROP[k]) {
      const part = i == null ? pp[key] : pp[key][i];
      if (!part || C.off.has(part)) continue;
      C.off.add(part);
      part.updateWorldMatrix(true, true);
      const g = new THREE.Group(), pos = V(), q = new THREE.Quaternion(), s = V();
      part.matrixWorld.decompose(pos, q, s);
      for (const m of part.children) if (m.isMesh) { const x = new THREE.Mesh(m.geometry, m.material); x.position.copy(m.position); x.quaternion.copy(m.quaternion); x.scale.copy(m.scale); x.castShadow = m.castShadow; g.add(x); }
      g.quaternion.copy(q);
      const out = V(pos.x - c.x, 0, pos.z - c.z); if (out.lengthSq() < 0.01) out.set(rnd(-1, 1), 0, rnd(-1, 1)); out.normalize();
      const f = V(Math.sin(P.yaw), 0, Math.cos(P.yaw));
      fx.toss(g, pos, V(out.x * 2.6 + f.x * 1.6 + rnd(-0.6, 0.6), rnd(3.6, 5.2), out.z * 2.6 + f.z * 1.2 + rnd(-0.6, 0.6)), 7, B.S.F.group);
      B.bits.push({ g, car: C });
      sfx('hitMetal', { vol: 0.6, pitch: rnd(0.7, 1) });
    }
    for (const p of C.off) p.visible = false; // (set(단계)가 되살린 것까지)
    if (st >= 1) fx.shards(V(c.x, 1.0, c.z), st === 1 ? 26 : 12, 3.6, null, 0.11, { life: 3, up: 0.8, glint: D.isCalm() ? 1.6 : 3.4, box: [1.0, 0.2, 0.6] });
    show();
  }
  function carDown() {
    const C = B.cur; C.dead = true; B.n++; B.done.push(C.def.n);
    const n = B.n; D.after(0.02, () => ui.banner(`${C.def.n} 폐차!`, `${n}대째 · ${fmt(C.def.price)}원`, 1200)); // (toys.js 의 '폐차!' 다음에)
    D.note('bigBreak', 60 + Math.min(9, B.n));
    B.moveT = -0.55; // 잠깐 구경하고 → 다음 차가 밀고 들어온다
    show();
  }
  function carTick(dt) {
    const C = B.cur;
    if (C.dead && B.next && G.rampage) {
      B.moveT += dt;
      if (B.moveT >= 0) {
        const N = B.next;
        if (!N.go) { N.go = true; sfx('horn', { vol: 0.55 }); sfx('engine', { vol: 0.5 }); }
        const u = clamp(B.moveT / 0.85, 0, 1), x = INX * Math.pow(1 - u, 2.2);
        if (x + GAP > C.x && !C.hit) { C.hit = true; sfx('crash', { vol: 0.6 }); D.shake(0.5); fx.sparks(V(C.x - 2, 0.6, 0), 18, 5, V(1, 0, 0), 1.3); }
        place(N, x);
        if (C.hit) C.vx = Math.max(C.vx || 0, 15);
        // 길 위에 서 있으면 옆으로 비켜 준다 (밀려난다)
        if (Math.abs(P.pos.z) < 1.35 && Math.abs(P.pos.x - x) < 3) P.pos.z += (P.pos.z < 0 ? -1 : 1) * dt * 7;
        if (u >= 1) { C.gone = true; B.out.push(C); B.cur = N; B.next = makeCar(INX); ui.toast(`${N.def.n} · ${fmt(N.def.price)}원`, 1300); sfx('land', { vol: 0.6 }); show(); }
      }
    }
    for (const O of C.dead ? [...B.out, C] : B.out) {
      if (!O.vx) continue;
      place(O, O.x + O.vx * dt);
      if (O.x > 13 && !O.rec.removed) scrap(O);
    }
    B.out = B.out.filter((O) => !O.rec.removed);
    B.showT = (B.showT || 0) + dt; if (B.showT > 0.1) { B.showT = 0; show(); }
  }
  // 굴 밖으로 나간 차: 치우고, 이 차만의 기하를 버린다 (떨어진 부품도 두 대 전 것까지는 치운다)
  function scrap(O) {
    const own = new Set();
    O.rec.group.traverse((m) => { if (m.geometry && m.geometry.userData.own) own.add(m.geometry); });
    B.S.phys.remove(O.rec);
    B.bits = B.bits.filter((b) => { if (b.car !== O) return true; fx.untoss(b.g); return false; });
    for (const g of own) g.dispose();
  }

  // ================================================================ 멀리 던지기
  function throwInit() {
    const A = B.S.F.anchors;
    Object.assign(B, { phase: 'wait', pt: 0, i: 0, dists: [], top: 0, k: 0, who: null, line: B.S.npcs.filter((n) => n.role === 'worker'), res: null });
    A.bestLine.visible = B.best > 0; A.bestLine.position.z = -B.best;
  }
  const inThrow = () => !!(B && B.id === 'throw');
  function phase(p) { B.phase = p; B.pt = 0; show(); }
  function walk(n, x, z, speed, yaw, anim = 'walk', then = null) {
    n.walkTo(D.npcCtx(), x, z, { speed, anim, onArrive: () => { n.state = 'idle'; n.t = 0; n.yaw = yaw; n.char.setAnim('idle'); if (then) then(); } });
  }
  function nextUp() {
    const n = B.who = B.line[B.i], Q = B.S.F.anchors.queue;
    phase('walk');
    n.char.setFace('normal');
    n.say(pick(['저요?', '제 차례네요', '살살 부탁해요!', '안전벨트는요?', '저 멀미 있어요', '기록 한번 내 볼까요']), 1.8, G.rtime);
    walk(n, 0, -0.95, 3.0, 0, 'run', () => { if (B && B.who === n && B.phase === 'walk') phase('ready'); });
    for (let j = B.i + 1; j < B.line.length; j++) { const q = Q[j - B.i - 1]; if (q) walk(B.line[j], q[0], q[1], 1.4, -PI / 2); }
  }
  // 때리기 · 돌리기 버튼: 앞에 선 사람을 바로 잡아 돌린다 (주먹질은 없다). true = main.attack 은 여기서 끝
  function onAttack(kind) {
    if (!inThrow()) return false;
    if (D.grab.holding()) { if (kind !== 'kick') D.grab.attack('punch', false); return true; }
    if (B.on && B.phase === 'ready' && kind !== 'kick' && D.grab.grab(B.who)) D.grab.attack('punch', false);
    return true;
  }
  // grab.js: 도는 동안 매 틱 / 놓았을 때
  function onSpin(k, t) { if (B.phase !== 'spin') phase('spin'); B.k = k; B.spinT = t; show(); }
  function onRelease(n, t, k, slip) {
    const err = slip ? rnd(-PI, PI) : wrap(P.yaw - PI); // 0 = 거리선 한가운데
    const a = Math.abs(err), good = a <= 1.2;
    const q = good ? 1 - Math.pow(a / 1.2, 1.5) * 0.45 : 0.35;
    const perfect = good && a < 0.27 && !slip;
    const R = (4.5 + 50 * Math.pow(k, 1.2)) * q * (perfect ? 1.06 : 1) * (slip ? 0.7 : 1) * rnd(0.985, 1.015);
    const el = 0.62 + k * 0.14, sp = Math.sqrt(R * GRAV / Math.sin(2 * el)), yaw = PI + (good ? err * 0.3 : err);
    const vh = sp * Math.cos(el), vy = sp * Math.sin(el);
    n.pos.set(P.pos.x + Math.sin(yaw) * 0.9, 0, P.pos.z + Math.cos(yaw) * 0.9); n.y = 0.9;
    n.state = 'script'; n.t = 0; n.char.setAnim('fall'); n.char.setFace('shock');
    n.say(pick(['으아아아~!', '칼퇴다~!', '하늘을 난다~!', '구름이다~!', '저 먼저 퇴근합니다~!', '바람 시원하다~!']), 2.4, G.rtime);
    B.v = V(Math.sin(yaw) * vh, vy, Math.cos(yaw) * vh); B.T = (vy + Math.sqrt(vy * vy + 2 * GRAV * 0.9)) / GRAV; B.turns = Math.max(1, Math.round(1 + k * 2.4));
    B.yaw0 = yaw; B.puff = 0;
    B.res = { err, perfect, slip, k, t, note: slip ? '손이 미끄러졌어요' : perfect ? '완벽한 타이밍!' : !good ? '엉뚱한 쪽으로 날아갔어요' : a < 0.6 ? '좋아요!' : err < 0 ? '조금 일찍 놓았어요' : '조금 늦게 놓았어요' };
    if (perfect) ui.banner('완벽!', '', 700);
    sfx('throwBig', { vol: 0.95 }); sfx('fallWhistle', { vol: 0.35 + k * 0.4, pitch: 0.95 - k * 0.2 });
    D.hitStop('kick'); D.shake(0.4 + k * 0.4); D.fovPunch(4 + k * 4); D.vibrate(60);
    if (perfect && !D.isCalm()) D.slowMo(0.25, 0.4);
    if (k > 0.55) D.note('throw', 55 + k * 10);
    phase('fly');
  }
  function throwTick(dt, rdt) {
    const A = B.S.F.anchors, n = B.who;
    B.pt += rdt;
    // 던지는 원을 벗어나지 않는다
    const r = Math.hypot(P.pos.x, P.pos.z); if (r > 1.7) { P.pos.x *= 1.7 / r; P.pos.z *= 1.7 / r; }
    const spin = B.phase === 'spin', aim = spin || B.phase === 'ready';
    A.arrow.visible = aim; A.cone.visible = aim;
    if (aim) {
      A.arrow.position.set(P.pos.x, 0.05, P.pos.z); A.arrow.rotation.y = P.yaw; A.arrow.scale.set(1.1 + (spin ? B.k * 0.5 : 0), 1, 1.15 + (spin ? B.k * 0.45 : 0));
      A.cone.position.set(P.pos.x, 0.035, P.pos.z);
      const hot = Math.abs(wrap(P.yaw - PI)) < 0.6; A.cone.material.opacity = spin ? (hot ? 0.95 : 0.4) : 0.35;
    }
    if (B.phase === 'spin' && !D.grab.holding()) phase('ready'); // (멈춤 등으로 손에서 놓침)
    if (B.phase === 'fly') {
      const h = B.v; h.y -= GRAV * dt;
      n.pos.x += h.x * dt; n.pos.z += h.z * dt; n.y += h.y * dt;
      const u = clamp(n.t / B.T, 0, 1);
      n.yaw = B.yaw0; n.char.group.rotation.x = u * 2 * PI * B.turns;
      B.puff -= dt; if (B.puff <= 0) { B.puff = 0.06; fx.puff(V(n.pos.x, n.y + 0.4, n.pos.z), V(rnd(-0.3, 0.3), 0.2, rnd(-0.3, 0.3)), 0.1 + B.k * 0.05, 0.6); }
      if (n.y <= 0 && h.y < 0) landed(n, h);
      show();
    } else if (B.phase === 'land') {
      if (n.state === 'down') n.downLen = 99;
      if (B.pt > 2.0) {
        n.standUp(true); n.state = 'idle'; n.char.setFace('dizzy');
        n.say(pick(['한 번 더요!', '다녀왔습니다…', '하늘이 노래요', '착륙 성공!', '집이 보였어요']), 2.2, G.rtime);
        const Q = A.queue[A.queue.length - 1]; walk(n, Q[0] + 0.95, Q[1], 5.2, -PI / 2, 'stagger', () => { n.starsOn = false; });
        B.i++;
        if (B.i >= THROWS) { phase('done'); D.after(0.4, () => { if (inThrow() && G.rampage) D.end(); }); } else nextUp();
      }
    }
  }
  function landed(n, v) {
    n.y = 0;
    const d = Math.round(Math.max(0, -n.pos.z) * 10) / 10, A = B.S.F.anchors, i = B.dists.length, rec = d > Math.max(B.top, B.best) && d > 0;
    B.dists.push(d); if (d > B.top) B.top = d;
    const m = new THREE.Matrix4().makeTranslation(n.pos.x + (n.pos.x > 0 ? -1.1 : 1.1), 0, n.pos.z);
    for (const im of A.flags) { im.setMatrixAt(i, m); im.instanceMatrix.needsUpdate = true; }
    if (B.top >= Math.max(B.best, B.top) && B.top > 0) { A.bestLine.visible = true; A.bestLine.position.z = -B.top; }
    // 통 튀고 → 미끄러지다 → 벌렁 (npc.js 'air' → 'slide' → 'down')
    n.char.group.rotation.x = 0; n.trip_ = false; n.koAfter = false; n.limp = false; n.koFace = false; n.yaw0 = n.yaw; n.airT = 1; n.tumble = 0; n.twirl = 0;
    n.state = 'air'; n.t = 0; n.bounced = true; n.squashT = 0; n.vel.set(v.x * 0.16, Math.min(3.4, -v.y * 0.3), v.z * 0.16);
    n.char.setAnim('knocked'); n.char.setFace('dizzy');
    n.starsOn = true; n.starSize = n.sc; n.anchors(); fx.koStars(n);
    const c = V(n.pos.x, 0, n.pos.z);
    fx.shockwave(c, 1.6 + B.res.k * 2); fx.dustRing(c, 0.8, 9); fx.impact(V(c.x, 0.4, c.z), 1.6, !D.isCalm());
    sfx('slam', { vol: 0.8 }); D.after(0.3, () => sfx('clap', { vol: rec ? 0.9 : 0.5 }));
    if (rec) D.after(0.35, () => sfx('comboUp', { vol: 0.7 }));
    D.shake(0.5); D.vibrate(50);
    ui.banner(`${d.toFixed(1)}m`, (rec ? '최고 기록! · ' : '') + B.res.note, 1900);
    if (rec) D.note('land', 50 + Math.min(20, d / 4));
    B.log = (B.log || []).concat([{ t: +B.res.t.toFixed(2), k: +B.res.k.toFixed(2), err: +B.res.err.toFixed(2), slip: B.res.slip, d }]);
    phase('land');
  }
  // 카메라: 던지는 원 뒤 → 날아가는 사람 뒤 위 → 착지 지점 옆
  function camThrow(dt, snap = false) {
    const wide = innerWidth < innerHeight ? 1.4 : 1, n = B.who, p = V(), l = V();
    let kp = 5, kl = 7;
    if (B.phase === 'fly') {
      const d = V(B.v.x, 0, B.v.z).normalize();
      p.set(n.pos.x - d.x * 6.2 * wide, Math.max(2.4, n.y * 0.92 + 2.6), n.pos.z - d.z * 6.2 * wide); l.set(n.pos.x + d.x * 2.5, n.y * 0.86 + 0.4, n.pos.z + d.z * 2.5); kp = 6; kl = 10;
    } else if (B.phase === 'land' || B.phase === 'done') {
      p.set(n.pos.x + (n.pos.x > 0 ? -2.6 : 2.6) * wide, 2.3, n.pos.z + 4.4 * wide); l.set(n.pos.x, 0.7, n.pos.z - 0.4); kp = 4;
    } else {
      const s = B.phase === 'spin' ? B.k : 0;
      p.set(0.0, 3.0 + s * 0.7, (6.0 + s * 1.3) * wide); l.set(0, 0.9, -2.4);
    }
    if (snap) { cp.copy(p); cl.copy(l); } else { cp.lerp(p, Math.min(1, dt * kp)); cl.lerp(l, Math.min(1, dt * kl)); }
  }
  // main.updateCamera 가 먼저 묻는다: { pos, look } 이면 그대로 쓴다
  function cam(dt) { if (!inThrow() || B.S !== G.S) return null; camThrow(dt); D.CAM.yaw = PI; return { pos: cp, look: cl }; }

  // ================================================================ 와장창
  function glassInit() { Object.assign(B, { panes: 0, chain: 0, chainT: 0, topChain: 0, mul: 1, sets: 0, refill: 0, goods: [] }); goods(); }
  const bays = () => { const L = []; for (const W of B.S.F.windows) for (const b of W.bays) L.push({ W, b }); return L; };
  // 탁자 위 병 · 잔 (깨지면 치워지고, 새 유리가 끼워질 때 다시 놓인다)
  function goods() {
    B.goods = B.goods.filter((r) => !r.removed && !r.destroyed);
    for (const [x, z] of B.S.F.anchors.tables) for (let i = 0; i < 5; i++) {
      const px = x - 0.64 + i * 0.32;
      if (B.goods.some((r) => Math.hypot(r.body.position.x - px, r.body.position.z - z) < 0.2)) continue;
      const prop = D.makeAny(i % 2 ? 'beerMug' : 'bottle', {});
      B.S.F.group.add(prop.group);
      const r = B.S.phys.addProp(prop, px, 0.83, z + (i % 2 ? 0.12 : -0.1), rnd(0, 6), null, { prop, type: prop.type });
      r.hp = r.hpMax = 1; B.goods.push(r);
    }
  }
  function paneBroken(rec) {
    const win = rec && rec.type === 'window';
    if (!win && !(rec && rec.material === 'glass')) return;
    B.panes++; B.chain++; B.chainT = CHAIN_SEC;
    if (B.chain > B.topChain) B.topChain = B.chain;
    let m = 1; while (m < CHAIN_AT.length && B.chain >= CHAIN_AT[m]) m++;
    if (m > B.mul) {
      B.mul = m; ui.banner(`${m}배!`, `연속 ${B.chain}장`, 750); sfx('comboUp', { vol: 0.7, pitch: 0.9 + m * 0.12 });
      D.note('glassChain', 50 + m * 3);
    }
    if (B.mul > 1) { D.addMoney(PANE * (B.mul - 1), null, true); D.addItem('연속 와장창 보너스', PANE * (B.mul - 1)); }
    show();
    // 배수만큼 옆 칸이 따라 깨진다 (따라 깨진 칸은 다시 번지지 않는다)
    if (win && B.mul > 1 && !B.echo && G.rampage) {
      const p = P.pos, S = B.S;
      const L = bays().filter((e) => e.b.intact).map((e) => ({ W: e.W, b: e.b, d: Math.hypot(e.b.x - p.x, e.b.z - p.z) })).filter((e) => e.d < 3.4).sort((a, b) => a.d - b.d).slice(0, B.mul - 1);
      L.forEach((e, i) => D.after(0.09 + i * 0.09, () => {
        if (!B || G.S !== S || !G.rampage || !e.b.intact) return;
        B.echo = true; try { D.toys.breakBay(S, e.W, e.b, { chained: true, depth: 3, vol: 0.75, dir: V(e.b.x - p.x, 0, e.b.z - p.z).normalize() }); } finally { B.echo = false; }
      }));
    }
  }
  function glassTick(dt) {
    if (B.chainT > 0) { B.chainT -= dt; if (B.chainT <= 0) { B.chain = 0; B.mul = 1; show(); } }
    if (B.refill > 0) {
      B.refill += dt; B.chainT = Math.max(B.chainT, 0.5); // (유리를 기다리는 동안 연속은 끊기지 않는다)
      const L = B.reL; let all = true;
      L.forEach((e, i) => {
        const u = clamp((B.refill - 0.35 - (i % 12) * 0.035) / 0.42, 0, 1); if (u < 1) all = false;
        if (u > 0 && !e.b.intact) D.toys.restoreBay(B.S, e.W, e.b, 1 - Math.pow(1 - u, 2));
      });
      if (all) { B.refill = 0; B.reL = null; B.sets++; goods(); sfx('hitGlass', { vol: 0.9, pitch: 0.8 }); sfx('twinkle', { vol: 0.7 }); D.shake(0.3); }
    } else if (G.rampage && !bays().some((e) => e.b.intact)) {
      B.refill = 0.001; B.reL = bays();
      ui.banner('싹 다 깼다!', '새 유리 들어갑니다', 1100);
      sfx('bonus', { vol: 0.8 }); D.after(0.3, () => { sfx('printerWhirr', { vol: 0.9, pitch: 1.3 }); });
      D.addMoney(300000, null, true); D.addItem('유리 전부 깨기', 300000);
    }
  }
  return {
    begin, go, stop, clear, tick, onEmit, onAttack, onSpin, onRelease, result, title, cam, id, running,
    spinMode: inThrow, only: () => (inThrow() ? B.phase === 'ready' || B.phase === 'spin' ? B.who : {} : null),
    labels: () => (inThrow() && B.on ? { attack: '돌리기', guard: '돌리기' } : null),
    carRec: () => (B && B.id === 'car' && B.cur && !B.cur.dead ? B.cur.rec : null),
    SPIN_FULL, SPIN_SLIP,
    state: () => (B ? { id: B.id, on: B.on, phase: B.phase || null, n: B.n, panes: B.panes, chain: B.chain, mul: B.mul, sets: B.sets, topChain: B.topChain, refill: B.refill, dists: B.dists, top: B.top, k: B.k, spinT: B.spinT, log: B.log, car: B.cur ? { n: B.cur.def.n, hp: B.cur.rec.hp, stage: B.cur.rec.stage, x: +B.cur.x.toFixed(2), dead: B.cur.dead } : null } : null),
  };
}
