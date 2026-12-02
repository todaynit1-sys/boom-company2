// 회사 뿌개기 — renderer, lighting presets, post (bloom + outline on desktop), adaptive quality, highlight fallback.
// 화질: 6단계(LEVELS) + 모드 '자동'(기기 짐작으로 시작 → 실제 프레임 간격으로 오르내림) · '빠르게' · '예쁘게'.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { OutlinePass } from 'three/addons/postprocessing/OutlinePass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// time-of-day presets. sunDir points FROM the scene TOWARD the sun.
export const PRESETS = {
  day: { sun: '#fff0da', sunI: 2.4, sunDir: [-0.35, 0.72, -0.6], hemiSky: '#f4f1ea', hemiGround: '#7a6a58', hemiI: 0.95, top: '#fff6e8', topI: 0.55, amb: 0.14, exposure: 0.95, fog: '#dfe5ec', fogNear: 26, fogFar: 70, env: 0.38, sky: 'day' },
  noon: { sun: '#fff4e2', sunI: 2.7, sunDir: [0.25, 0.9, -0.45], hemiSky: '#f6f3ec', hemiGround: '#8a7a64', hemiI: 1.0, top: '#fff6e8', topI: 0.55, amb: 0.15, exposure: 0.97, fog: '#e6ebf0', fogNear: 28, fogFar: 80, env: 0.4, sky: 'day' },
  sunset: { sun: '#ff9548', sunI: 4.2, sunDir: [-0.42, 0.2, -1.0], hemiSky: '#ffc49a', hemiGround: '#4c3e5c', hemiI: 0.72, top: '#ffd6b0', topI: 0.32, amb: 0.12, exposure: 0.98, fog: '#d99a86', fogNear: 24, fogFar: 64, env: 0.28, sky: 'sunset' },
  lobby: { sun: '#fff4e2', sunI: 2.3, sunDir: [0.3, 0.85, -0.5], hemiSky: '#f3efe8', hemiGround: '#6e6456', hemiI: 0.62, top: '#fff3e2', topI: 0.3, amb: 0.1, exposure: 0.86, fog: '#e4e7ea', fogNear: 30, fogFar: 85, env: 0.32, sky: 'day' },
  title: { sun: '#fff0da', sunI: 2.4, sunDir: [-0.35, 0.72, -0.6], hemiSky: '#f4f1ea', hemiGround: '#7a6a58', hemiI: 0.95, top: '#fff6e8', topI: 0.55, amb: 0.14, exposure: 0.95, fog: '#dfe5ec', fogNear: 26, fogFar: 70, env: 0.38, sky: 'day' },
  // underground: no sky. A soft top-down "sun" only to keep contact shadows; cool fill, readable (not a cave)
  garage: { sun: '#e6eeff', sunI: 1.15, sunDir: [0.18, 1.0, 0.32], hemiSky: '#d5deec', hemiGround: '#5d6470', hemiI: 1.25, top: '#eef3ff', topI: 0.62, amb: 0.2, exposure: 1.06, fog: '#2a313b', fogNear: 17, fogFar: 46, env: 0.42, sky: 'none' },
  // windowless interiors (hall, pub) — warm
  indoor: { sun: '#fff1de', sunI: 1.2, sunDir: [0.2, 1.0, 0.25], hemiSky: '#f6efe4', hemiGround: '#6e5e50', hemiI: 1.1, top: '#fff3e2', topI: 0.55, amb: 0.16, exposure: 1.0, fog: '#3a3340', fogNear: 20, fogFar: 55, env: 0.38, sky: 'none' },
};

// ---- 이 기기가 약한지 짐작 (첫 화면부터 버벅이지 않게 낮은 단계로 시작 → 빠르면 올라간다)
//   soft: 소프트웨어 렌더러 (SwiftShader · llvmpipe · Microsoft Basic Render) — 거의 확실히 느림
//   igpu: 내장 그래픽 (Intel UHD / HD / Iris, AMD Radeon(TM) Graphics · Vega 내장)
//   weak: 코어 4개 이하 또는 메모리 4GB 이하
export function probeDevice() {
  const out = { gpu: '', soft: false, igpu: false, weak: false };
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (gl) {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      out.gpu = String((ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) || gl.getParameter(gl.RENDERER) || '');
      const lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext();
    }
  } catch (e) { /* 모르면 보통 기기로 */ }
  const g = out.gpu.toLowerCase();
  out.soft = /swiftshader|llvmpipe|softpipe|software|basic render/.test(g);
  out.igpu = !out.soft && (/intel|uhd|iris|hd graphics/.test(g) || /radeon\(tm\) graphics|radeon graphics|vega \d+ graphics|radeon\(tm\) vega/.test(g));
  const cores = navigator.hardwareConcurrency || 8, mem = navigator.deviceMemory || 8;
  out.weak = cores <= 4 || mem <= 4;
  return out;
}

// ---- 화질 단계 (0 = 가장 예쁨). 단계마다 눈에 띄게 가벼워진다 (devicePixelRatio 1 에서도):
//   0 후처리(블룸 · 윤곽선) + 2048 그림자   1 후처리 끔   2 반사 환경광 끔 · 그림자 갱신 절반
//   3 그림자 끔   4 해상도 0.7 · HUD 흐림 끔   5 해상도 0.6 (= '빠르게')
export const LOWEST = 5;
const AUTO_KEY = 'ppg.gfxAuto';

export function createGfx(canvas, { touch = false, debug = false, mode = 'auto', fixed = false } = {}) {
  const dev = probeDevice();
  let saved = null;
  try { const v = JSON.parse(localStorage.getItem(AUTO_KEY) || 'null'); if (v && v.gpu === dev.gpu && v.level >= 0 && v.level <= LOWEST) saved = v.level | 0; } catch (e) { /* 무시 */ }
  const topLv = touch ? 1 : 0; // 자동이 올라갈 수 있는 가장 예쁜 단계 (휴대폰은 후처리 없이)
  // 자동의 첫 단계: 지난번에 자리 잡은 단계, 없으면 기기 짐작
  let guess = topLv;
  if (dev.soft) guess = LOWEST;
  else if (dev.igpu && dev.weak) guess = 3;
  else if (dev.igpu || dev.weak) guess = 2;
  guess = Math.max(topLv, guess);
  const startLevel = mode === 'fast' ? LOWEST : mode === 'pretty' || fixed ? topLv : saved != null ? Math.max(topLv, saved) : guess;
  // 계단 현상 줄이기(MSAA)는 컨텍스트를 만들 때만 정할 수 있다: 가장 낮은 단계로 시작할 때만 끈다 (다음 실행부터 반영)
  const antialias = startLevel < 4;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias, powerPreference: 'high-performance', stencil: false, preserveDrawingBuffer: debug });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.info.autoReset = false;
  renderer.shadowMap.autoUpdate = false;
  let shadowN = 0, lastW = 0, lastH = 0;
  // 캔버스 크기(해상도 배율 포함)는 그리기 바로 앞에서만 바꾼다: 캔버스 크기를 바꾸면 그려 둔 그림이 지워져서,
  // 그린 뒤에 바꾸면 그 프레임이 통째로 검게 나간다 (자동 화질이 단계를 바꿀 때마다 깜박이던 원인)
  let sizeDirty = true, postDirty = true;
  const _sz = new THREE.Vector2();

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#cfd8e2');
  scene.fog = new THREE.Fog('#dfe5ec', 26, 70);
  const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.08, 160);

  // environment for metals / glass
  // (조각마다 큐브맵을 여러 번 읽는 비싼 부분: 낮은 단계에서는 끄고 주변광으로 밝기를 메운다)
  let envTex = null;
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
  } catch (e) { /* no env on very old GPUs */ }
  scene.environment = envTex;
  scene.environmentIntensity = 0.38;

  const hemi = new THREE.HemisphereLight('#eef3ff', '#8a7a66', 1.2); scene.add(hemi);
  const amb = new THREE.AmbientLight('#ffffff', 0.18); scene.add(amb);
  const top = new THREE.DirectionalLight('#fff8ee', 0.7); top.position.set(0.3, 10, 0.6); scene.add(top); scene.add(top.target);
  const sun = new THREE.DirectionalLight('#fff1de', 2.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.035;
  sun.shadow.radius = 3;
  scene.add(sun); scene.add(sun.target);

  // ---- post
  let composer = null, outline = null, bloom = null;
  function makeComposer() {
    if (composer) return;
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 });
    composer = new EffectComposer(renderer, rt);
    composer.addPass(new RenderPass(scene, camera));
    outline = new OutlinePass(new THREE.Vector2(size.x, size.y), scene, camera);
    outline.edgeStrength = 5; outline.edgeGlow = 0.35; outline.edgeThickness = 1.6; outline.pulsePeriod = 0;
    outline.visibleEdgeColor.set('#ffd23f'); outline.hiddenEdgeColor.set('#000000'); // additive overlay: black = no outline through the player / walls
    outline.downSampleRatio = 2;
    composer.addPass(outline);
    bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.3, 0.5, 1.35);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
  }

  // ---- quality
  const dpr = Math.min(window.devicePixelRatio || 1, touch ? 1.5 : 2);
  // shEvery: 그림자 지도 갱신 간격 배수 · env: 반사 환경광 · lowUI: HUD 의 배경 흐림(backdrop-filter) 끔
  const COOL = 4;
  const LEVELS = [
    { pr: dpr, shadow: 2048, post: !touch, shadows: true, shEvery: 1, env: true },
    { pr: Math.min(dpr, 1.5), shadow: 1024, post: false, shadows: true, shEvery: 1, env: true },
    { pr: Math.min(dpr, 1.0), shadow: 1024, post: false, shadows: true, shEvery: 2, env: false },
    { pr: Math.min(dpr, 0.85), shadow: 1024, post: false, shadows: false, shEvery: 1, env: false },
    { pr: Math.min(dpr, 0.7), shadow: 1024, post: false, shadows: false, shEvery: 1, env: false, lowUI: true },
    { pr: Math.min(dpr, 0.6), shadow: 1024, post: false, shadows: false, shEvery: 1, env: false, lowUI: true },
  ];
  const G = {
    renderer, scene, camera, sun, hemi, amb, top, level: startLevel, preset: 'day', bounds: null,
    dev, mode, antialias, levels: LEVELS.length,
    get composer() { return composer; },
    get usingPost() { return !!(composer && LEVELS[G.level].post); },
    setQuality(level) {
      level = Math.max(0, Math.min(LEVELS.length - 1, level | 0));
      G.level = level;
      const L = LEVELS[level];
      if (sun.shadow.mapSize.x !== L.shadow) {
        sun.shadow.mapSize.set(L.shadow, L.shadow);
        if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
      }
      sun.castShadow = L.shadows;
      // 그림자를 (다시) 켜거나 지도를 새로 만들면 바로 이번 그리기에서 채운다 (빈 지도 = 온 방이 그림자로 한 프레임 어두워짐)
      renderer.shadowMap.needsUpdate = L.shadows;
      applyEnv();
      if (L.post) { makeComposer(); postDirty = true; }
      document.documentElement.classList.toggle('lowgfx', !!L.lowUI);
      A.grace = 1.5; A.win.length = 0; A.winT = 0; A.cool = COOL;
      sizeDirty = true; // (해상도는 다음 그리기 바로 앞에서: G.render)
    },
    // 화질 고르기: 'auto' (기기 짐작 + 실제 속도로 오르내림) · 'fast' (가장 낮은 단계) · 'pretty' (가장 예쁜 단계)
    setMode(m) {
      m = m === 'fast' || m === 'pretty' ? m : 'auto';
      G.mode = m;
      A.failed.clear(); A.good = 0; A.probe = 0; A.bottom = LEVELS.length - 1; A.downFrom = -1; A.noGain = 0; A.wantUp = -1;
      if (m === 'fast') G.setQuality(LOWEST);
      else if (m === 'pretty') G.setQuality(topLv);
      else G.setQuality(saved != null ? Math.max(topLv, saved) : guess);
      G.warm();
      return G.level;
    },
    // 매 프레임 (main): dt = 실제 프레임 간격(초), live = 재도 되는 때 (탭이 보이고 · 멈춤 아님),
    // calm = 단계를 올려도 되는 때 (첫 화면 · 페이드 카드 밑). 놀고 있을 때 올리기는 미뤄 두었다가 settle() 에서
    adapt(dt, live, calm = true) { adaptStep(dt, live, calm); },
    adaptReset(grace = 1.5) { A.grace = Math.max(A.grace, grace); A.win.length = 0; A.winT = 0; },
    // 새 층을 다 놓은 직후 (페이드 카드 밑): 미뤄 둔 화질 올리기를 하고, 쓸 셰이더를 미리 만든다
    settle() {
      if (G.adaptOn && A.wantUp >= 0 && A.wantUp < G.level && !A.failed.has(A.wantUp)) { const l = A.wantUp; A.probe = l < A.bottom ? 1 : 0; setAuto(l); }
      A.wantUp = -1;
      return G.warm();
    },
    get adaptOn() { return G.mode === 'auto' && !fixed; },
    adaptState() { return { level: G.level, mode: G.mode, failed: [...A.failed], bottom: A.bottom, good: A.good, probe: A.probe, wantUp: A.wantUp, cool: +A.cool.toFixed(2), lastMed: +(A.lastMed * 1000).toFixed(1), guess, saved, dev, antialias }; },
    // 캔버스 · 후처리 버퍼 크기 맞추기. 그리기 바로 앞(G.render)에서만 부른다 — 위 sizeDirty 설명
    resize() {
      const w = innerWidth, h = innerHeight, pr = LEVELS[G.level].pr;
      lastW = w; lastH = h; sizeDirty = false;
      renderer.getSize(_sz);
      // (같은 크기로 다시 넣어도 캔버스는 지워진다: 정말 바뀔 때만)
      if (_sz.x !== w || _sz.y !== h || renderer.getPixelRatio() !== pr) renderer.setDrawingBufferSize(w, h, pr);
      camera.aspect = w / h; camera.updateProjectionMatrix();
      postDirty = true;
    },
    // fit the shadow camera of the sun to the room bounds
    fit(bounds, ceilY = 3) {
      G.bounds = bounds;
      const cx = (bounds.minX + bounds.maxX) / 2, cz = (bounds.minZ + bounds.maxZ) / 2;
      const P = G.cur || PRESETS[G.preset] || PRESETS.day;
      const d = new THREE.Vector3(...P.sunDir).normalize();
      sun.target.position.set(cx, 0, cz);
      sun.position.set(cx + d.x * 40, d.y * 40, cz + d.z * 40);
      const half = Math.hypot(bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ) / 2 + 1.5;
      const c = sun.shadow.camera;
      c.left = -half; c.right = half; c.top = half; c.bottom = -half; c.near = 5; c.far = 90;
      c.updateProjectionMatrix();
      top.target.position.set(cx, 0, cz);
      top.position.set(cx + 0.3, 10, cz + 0.6);
    },
    // name: a PRESETS key, or an object { preset?: key, ...overrides } (floor modules' custom light)
    applyPreset(name) {
      G.presetArg = name;
      let P;
      if (name && typeof name === 'object') { P = Object.assign({}, PRESETS[name.preset] || PRESETS.day, name); name = name.preset || 'custom'; }
      else P = PRESETS[name] || PRESETS.day;
      G.preset = name; G.cur = P;
      sun.color.set(P.sun); sun.intensity = P.sunI;
      hemi.color.set(P.hemiSky); hemi.groundColor.set(P.hemiGround); hemi.intensity = P.hemiI;
      top.color.set(P.top); top.intensity = P.topI;
      amb.intensity = P.amb;
      renderer.toneMappingExposure = P.exposure;
      scene.fog.color.set(P.fog); scene.fog.near = P.fogNear; scene.fog.far = P.fogFar;
      scene.background.set(P.fog);
      applyEnv();
      if (bloom) { bloom.strength = name === 'sunset' ? 0.38 : 0.3; bloom.threshold = name === 'sunset' ? 1.2 : 1.35; }
      if (G.bounds) G.fit(G.bounds);
      return P;
    },
    render(shadowEvery = 1) {
      // some browsers (iOS rotation, emulators) report the new size after the resize event, or skip it
      if (sizeDirty || innerWidth !== lastW || innerHeight !== lastH) G.resize();
      renderer.info.reset();
      if (sun.castShadow && ++shadowN >= shadowEvery * LEVELS[G.level].shEvery) { shadowN = 0; renderer.shadowMap.needsUpdate = true; }
      if (G.usingPost) {
        if (postDirty) sizePost();
        composer.render();
      }
      else renderer.render(scene, camera);
    },
    // highlight: OutlinePass when post is on, otherwise an emissive pulse on cloned materials
    highlight(obj, t = 0) {
      if (obj && obj.userData.unbatch) obj.userData.unbatch();
      if (G.usingPost) {
        hl.clear();
        outline.selectedObjects = obj ? [obj] : [];
        return;
      }
      if (outline) outline.selectedObjects = [];
      hl.set(obj, t);
    },
  };

  // ---- emissive highlight fallback
  const hlCache = new Map();
  const hl = {
    obj: null, swapped: [],
    clear() {
      for (const [m, orig] of hl.swapped) m.material = orig;
      hl.swapped.length = 0; hl.obj = null;
    },
    set(obj, t) {
      if (obj !== hl.obj) {
        hl.clear();
        hl.obj = obj;
        if (obj) obj.traverse((m) => {
          if (!m.isMesh || !m.material || Array.isArray(m.material)) return;
          let c = hlCache.get(m.material);
          if (!c) {
            c = m.material.clone();
            if (m.material.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile) { c.onBeforeCompile = m.material.onBeforeCompile; c.customProgramCacheKey = () => m.material.customProgramCacheKey() + ':hl'; }
            if (c.emissive) { c.emissive = new THREE.Color('#ffc21a'); c.emissiveMap = null; }
            hlCache.set(m.material, c);
          }
          hl.swapped.push([m, m.material]); m.material = c;
        });
      }
      if (obj) {
        const k = 0.28 + Math.sin(t * 7) * 0.14;
        for (const [m] of hl.swapped) if (m.material.emissive) m.material.emissiveIntensity = k;
      }
    },
  };
  G.clearHighlight = () => { hl.clear(); if (outline) outline.selectedObjects = []; };

  // ---- 반사 환경광 켜고 끄기 (끌 때는 그만큼 주변광 · 하늘빛을 올려 밝기를 맞춘다)
  // (사무실 · 로비 화면 평균 밝기를 켰을 때와 맞춘 값: tools/sc-prof 와 같은 방식으로 readPixels 평균 비교)
  const ENV_AMB = 2.8, ENV_HEMI = 1.4;
  function applyEnv() {
    const P = G.cur || PRESETS.day, on = !!(envTex && LEVELS[G.level].env);
    scene.environment = on ? envTex : null;
    scene.environmentIntensity = P.env;
    amb.intensity = P.amb + (on ? 0 : P.env * ENV_AMB);
    hemi.intensity = P.hemiI + (on ? 0 : P.env * ENV_HEMI);
  }

  // ---- 자동 화질: 1초 남짓 창마다 프레임 간격 중앙값을 보고 오르내린다. 흔들리지 않게:
  //   · 느려서 내려온 단계(failed)로는 다시 안 올라간다 (이번 실행 동안)
  //   · 올라가기는 6창(≈6초+) 연속 넉넉할 때 한 단계씩만
  //   · 내렸는데 하나도 안 빨라지면 (절전 모드 30fps 고정 같은 경우) 되돌리고 더 안 내린다 (bottom)
  //   · 단계를 바꾼 직후 · 층을 새로 지은 직후 1.5초는 안 잰다 (셰이더 컴파일 끊김)
  //   · 놀고 있을 때(calm 아님)는 내리기만 한다. 올리기는 미뤄 두었다가 다음 층 페이드 카드 밑(settle)에서
  //   · 내린 뒤 COOL 초 동안은 또 내리지 않는다 (아주 느리거나, 올라가 본 단계가 버거울 때는 바로)
  const A = { win: [], winT: 0, grace: 2, good: 0, failed: new Set(), bottom: LEVELS.length - 1, probe: 0, lastMed: 0, downFrom: -1, downMed: 0, noGain: 0, capFrom: 0, cool: 0, wantUp: -1 };
  const SLOW = 0.0205, VERY_SLOW = 0.045, FINE = 0.0175;
  function adaptStep(dt, live, calm) {
    if (!G.adaptOn || !live || !(dt > 0)) return;
    if (A.cool > 0) A.cool -= dt;
    if (A.grace > 0) { A.grace -= dt; return; }
    A.win.push(Math.min(dt, 0.5)); A.winT += dt;
    if (A.winT < 1.0 || A.win.length < 6) return;
    const s = A.win.sort((a, b) => a - b), med = s[s.length >> 1];
    let mean = 0; for (const v of s) mean += v; mean /= s.length;
    A.win.length = 0; A.winT = 0; A.lastMed = med;
    const slow = med > SLOW || mean > SLOW * 1.25;
    // 두 번 내려도 하나도 안 빨라지면: 화면이 아니라 다른 데(절전 모드 30fps · 탭 제한)가 묶고 있다
    // → 처음 내리기 전 단계로 되돌리고 그 아래로는 안 내린다
    if (A.downFrom >= 0) {
      const from = A.downFrom; A.downFrom = -1;
      if (slow && med > A.downMed * 0.92 && A.downMed < VERY_SLOW) {
        if (++A.noGain === 1) A.capFrom = from;
        else { const c = A.capFrom; A.noGain = 0; A.failed.delete(c); A.bottom = c; if (calm) setAuto(c); else A.wantUp = c; return; }
      } else A.noGain = 0;
    }
    if (slow) {
      A.good = 0;
      if (A.wantUp !== A.bottom) A.wantUp = -1; // (미뤄 둔 올리기는 없던 일로 · 되돌리기는 그대로)
      const failedProbe = !!A.probe; A.probe = 0; // 올라가 본 단계가 버거웠다
      if (G.level >= A.bottom) return;
      if (A.cool > 0 && !failedProbe && med <= VERY_SLOW) return;
      const to = Math.min(A.bottom, G.level + (med > VERY_SLOW ? 2 : 1));
      A.failed.add(G.level); A.downFrom = G.level; A.downMed = med;
      setAuto(to);
      return;
    }
    A.probe = 0;
    if (med <= FINE && mean <= FINE * 1.15) {
      if (++A.good >= 6 && G.level > topLv && !A.failed.has(G.level - 1)) {
        A.good = 0;
        if (calm) { A.probe = 1; setAuto(G.level - 1); } else A.wantUp = G.level - 1;
      }
    } else A.good = 0;
  }
  function setAuto(l) {
    G.setQuality(l);
    saved = G.level;
    try { localStorage.setItem(AUTO_KEY, JSON.stringify({ level: G.level, gpu: dev.gpu })); } catch (e) { /* 무시 */ }
  }

  // ---- 셰이더 미리 만들기: 단계마다 반사 환경광 · 그림자 · 후처리(그리는 곳) 조합이 달라 재질마다 셰이더가 따로 필요하다.
  // 단계를 바꾸는 순간 처음 만들면 0.5~2초 멈춘다 → 새 층을 지은 직후(페이드 카드 밑) 지금 단계 근처 조합을 미리 만들어 둔다.
  // (three 는 재질마다 만든 셰이더를 버리지 않고 두므로, 그 뒤로 단계를 오가도 다시 만들지 않는다)
  // 만들기(compile)는 화면 밖 물건까지 전부, 한 번 그려 보기는 드라이버가 처음 그릴 때 하는 마무리(소프트웨어 렌더러의 JIT,
  // D3D 의 입력 배치별 셰이더)까지 끝내 둔다. 그려 본 그림은 마지막에 지금 단계로 다시 그려 덮는다 (카드 밑이라 안 보인다)
  const sig = (L) => (L.post ? 'p' : '-') + (L.env && envTex ? 'e' : '-') + (L.shadows ? 's' : '-');
  const parallel = renderer.extensions.has('KHR_parallel_shader_compile');
  function sizePost() {
    postDirty = false;
    const pr = renderer.getPixelRatio();
    if (composer._pixelRatio !== pr) composer.setPixelRatio(pr); // (EffectComposer: 크기가 같으면 버퍼를 다시 만들지 않는다)
    composer.setSize(lastW, lastH);
  }
  // renderer.compile 은 재질 하나를 처음 만난 물건 하나로만 만든다. 같은 재질을 여러 개 찍기(InstancedMesh) · 색 붙은 것 ·
  // 그림자 받는 것 · 뼈대 있는 것이 같이 쓰면 셰이더가 따로 필요한데 빠진다 (예: 종이 소품 ↔ 날리는 종이 효과)
  // → 재질마다 갈래(variant)별로 대표 물건을 골라, 갈래 순번마다 한 번씩 compile 한다 (보통 1~3번)
  function compileAll(async) {
    const byMat = new Map();
    scene.traverse((o) => {
      if (!(o.isMesh || o.isPoints || o.isLine || o.isSprite) || !o.material) return;
      const g = o.geometry, at = g && g.attributes;
      const v = (o.isInstancedMesh ? 'i' : '') + (o.instanceColor ? 'c' : '') + (o.isBatchedMesh ? 'b' : '') + (o.isSkinnedMesh ? 'k' : '') + (o.receiveShadow ? 'r' : '')
        + (at && at.color ? 'v' + at.color.itemSize : '') + (at && at.tangent ? 't' : '') + (at && at.uv1 ? 'u' : '') + (g && g.morphAttributes && Object.keys(g.morphAttributes).length ? 'm' : '');
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        let vs = byMat.get(m);
        if (!vs) byMat.set(m, (vs = new Map()));
        if (!vs.has(v)) vs.set(v, o);
      }
    });
    let passes = 0;
    for (const vs of byMat.values()) passes = Math.max(passes, vs.size);
    G.warmInfo = { mats: byMat.size, passes }; // (시험 · 디버그용)
    for (let i = 0; i < passes; i++) {
      const reps = new Set();
      for (const vs of byMat.values()) { const o = [...vs.values()][i]; if (o) reps.add(o); }
      // (compile 이 부르는 traverse 만 흉내 내는 가짜 장면: 대표 물건만 · 불빛은 진짜 장면에서)
      const pick = { traverse(cb) { for (const o of reps) cb(o); }, traverseVisible() {} };
      if (async) renderer.compileAsync(pick, camera, scene).catch(() => { /* 무시 */ });
      else renderer.compile(pick, camera, scene);
    }
    return passes;
  }
  // (lo, hi: 시험용으로 범위를 직접 줄 때)
  G.warm = function warm(lo, hi, draw = true) {
    if (lo == null) lo = G.adaptOn ? Math.max(topLv, G.level - 1) : G.level;
    if (hi == null) hi = G.adaptOn ? Math.min(A.bottom, G.level + 2) : G.level;
    if (sizeDirty || innerWidth !== lastW || innerHeight !== lastH) G.resize();
    const keepEnv = scene.environment, keepCast = sun.castShadow, keepRT = renderer.getRenderTarget(), cur = sig(LEVELS[G.level]);
    const done = new Set();
    let n = 0, drew = false;
    try {
      for (let l = lo; l <= hi; l++) {
        const L = LEVELS[l], k = sig(L);
        if (done.has(k)) continue;
        done.add(k);
        scene.environment = L.env && envTex ? envTex : null;
        sun.castShadow = L.shadows;
        if (L.post) { makeComposer(); renderer.setRenderTarget(composer.readBuffer); } else renderer.setRenderTarget(null);
        // compileAsync: 셰이더 병렬 컴파일을 지원하는 GPU 에서는 기다리지 않고 뒤에서 만든다
        compileAll(parallel);
        renderer.setRenderTarget(null);
        if (draw && (k !== cur || L.post)) {
          if (L.shadows) renderer.shadowMap.needsUpdate = true;
          if (L.post) {
            if (postDirty) sizePost();
            // 윤곽선은 고른 물건이 있을 때만 제 셰이더(깊이 · 가리개 · 번짐 7~8개 + 층 물건 갈래마다 깊이 셰이더)를 쓴다
            // → 아무 물건이나 하나 골라 같이 만든다 (층마다: 새 층의 찍기 · 뼈대 물건 갈래)
            const keepSel = outline.selectedObjects;
            let one = null;
            scene.traverseVisible((o) => { if (!one && o.isMesh && !o.isInstancedMesh) one = o; });
            if (one && !keepSel.length) outline.selectedObjects = [one];
            composer.render();
            outline.selectedObjects = keepSel;
          } else renderer.render(scene, camera);
          drew = true;
        }
        n++;
      }
    } catch (e) { G.warmErr = String(e && e.message || e); /* 미리 못 만들면 쓸 때 만든다 */ }
    scene.environment = keepEnv; sun.castShadow = keepCast; renderer.setRenderTarget(keepRT);
    if (drew) { renderer.shadowMap.needsUpdate = sun.castShadow; G.render(); }
    return n;
  };

  // ---- WebGL 컨텍스트를 잃었다 되찾으면 (드라이버 재시작 · GPU 메모리 부족): three 가 버퍼 · 텍스처는 다시 올리지만
  // GPU 에서 그려 만든 반사 환경광 · 그림자 지도 · 후처리 버퍼는 비어 있다 → 다시 만든다
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); G.lost = (G.lost || 0) + 1; }, false);
  canvas.addEventListener('webglcontextrestored', () => {
    try {
      if (envTex) {
        const pmrem = new THREE.PMREMGenerator(renderer);
        const t = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
        pmrem.dispose(); envTex.dispose(); envTex = t;
      }
    } catch (e) { envTex = null; }
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    if (composer) { composer.dispose(); composer = null; outline = null; bloom = null; }
    G.setQuality(G.level);
    G.applyPreset(G.presetArg || 'day');
  }, false);

  G.setQuality(G.level);
  G.applyPreset('day');
  addEventListener('resize', () => { sizeDirty = true; });
  return G;
}
