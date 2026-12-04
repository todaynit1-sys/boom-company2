// 혼자 도는 도구 (drive.mjs 없이): 새 판을 몇 번 한 뒤 힙 스냅샷을 떠서, 살아 있는 물리 세계(World)마다
// GC 뿌리에서 가장 짧은 붙잡는 길을 찍는다. 옛 층을 누가 붙잡고 있는지 찾는 용도.
//   PPG_BASE=http://localhost:4262 node tools/sc-heap-retain.mjs [restarts=4] [Class=World]
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const N = +(process.argv[2] || 4), CLS = process.argv[3] || 'World';
const BASE = (process.env.PPG_BASE || 'http://localhost:4260').replace(/\/$/, '');
const port = 9400 + Math.floor(Math.random() * 400);
const prof = mkdtempSync(join(process.env.SCRATCH || tmpdir(), 'cdp-'));
const chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', '--mute-audio', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`, '--window-size=1280,720', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws;
for (let i = 0; i < 80 && !ws; i++) { try { const l = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); const p = l.find((t) => t.type === 'page'); if (p) ws = new WebSocket(p.webSocketDebuggerUrl); } catch (e) { /* wait */ } await sleep(200); }
if (ws.readyState !== 1) await new Promise((r) => ws.addEventListener('open', r));
let id = 0; const pend = new Map(); let chunks = [];
ws.addEventListener('message', (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } if (d.method === 'HeapProfiler.addHeapSnapshotChunk') chunks.push(d.params.chunk); });
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (e) => { const r = await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true }); return r.result && r.result.result ? r.result.result.value : undefined; };
await send('Runtime.enable'); await send('Page.enable');
await send('Page.navigate', { url: BASE + '/#debug' });
for (let i = 0; i < 200; i++) { if (await ev('!!window.__ppg')) break; await sleep(300); }
for (let i = 0; i < N; i++) { await ev(`__ppg.start("free", { floor: "${i % 2 ? 'office' : 'lobby'}" }); __ppg.step(3); 1`); }
await send('HeapProfiler.enable'); await send('HeapProfiler.collectGarbage');
await send('HeapProfiler.takeHeapSnapshot', { reportProgress: false });
const snap = JSON.parse(chunks.join('')); chunks = null;
const meta = snap.snapshot.meta, NF = meta.node_fields.length, EF = meta.edge_fields.length;
const nodes = snap.nodes, edges = snap.edges, strings = snap.strings;
const nTypes = meta.node_types[0], eTypes = meta.edge_types[0];
const nName = meta.node_fields.indexOf('name'), nEC = meta.node_fields.indexOf('edge_count'), nType = meta.node_fields.indexOf('type');
const eType = meta.edge_fields.indexOf('type'), eNameI = meta.edge_fields.indexOf('name_or_index'), eTo = meta.edge_fields.indexOf('to_node');
const count = nodes.length / NF;
const first = new Uint32Array(count + 1);
for (let i = 0, e = 0; i < count; i++) { first[i] = e; e += nodes[i * NF + nEC] * EF; }
first[count] = edges.length;
// BFS from root, skipping weak edges
const prev = new Int32Array(count).fill(-1), prevE = new Int32Array(count).fill(-1);
const q = [0]; prev[0] = 0;
for (let h = 0; h < q.length; h++) {
  const n = q[h];
  for (let e = first[n]; e < first[n + 1]; e += EF) {
    const t = eTypes[edges[e + eType]]; if (t === 'weak' || t === 'shortcut') continue;
    const to = edges[e + eTo] / NF;
    if (prev[to] !== -1) continue;
    prev[to] = n; prevE[to] = e; q.push(to);
  }
}
const label = (n) => { const t = nTypes[nodes[n * NF + nType]]; return t === 'object' || t === 'closure' ? strings[nodes[n * NF + nName]] : t + ':' + String(strings[nodes[n * NF + nName]]).slice(0, 30); };
const edgeName = (e) => { const t = eTypes[edges[e + eType]]; const v = edges[e + eNameI]; return t === 'element' || t === 'hidden' ? '[' + v + ']' : strings[v]; };
const found = [];
for (let i = 0; i < count; i++) if (nTypes[nodes[i * NF + nType]] === 'object' && strings[nodes[i * NF + nName]] === CLS) found.push(i);
console.log(CLS, 'instances:', found.length);
const seen = new Set();
for (const n of found) {
  const path = []; let c = n, guard = 0;
  while (c !== 0 && prev[c] !== -1 && guard++ < 40) { path.push(edgeName(prevE[c]) + ' ← ' + label(prev[c])); c = prev[c]; }
  const s = path.slice(0, 14).join('\n   ');
  if (seen.has(s)) continue; seen.add(s);
  console.log('---', label(n), '\n   ' + s);
}
ws.close(); chrome.kill(); process.exit(0);
