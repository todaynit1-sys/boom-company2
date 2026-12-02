// QR 코드 PNG 굽기 (의존성 없음: js/art/qr.js + node zlib). 게임은 포스터 위에 같은 QR 을 직접 그리고,
// 이 PNG 는 인쇄 · 확인용 사본이다.
//   node tools/make-qr.mjs <url> <out.png> [모듈 픽셀=10] [오류정정=M]
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { qrMatrix } from '../js/art/qr.js';

const [url, out, px = '10', ecl = 'M'] = process.argv.slice(2);
if (!url || !out) { console.error('usage: node tools/make-qr.mjs <url> <out.png> [px] [L|M|Q|H]'); process.exit(1); }
const q = qrMatrix(url, ecl), s = +px, n = (q.size + 8) * s;
const raw = Buffer.alloc((n + 1) * n, 255);
for (let y = 0; y < n; y++) {
  raw[y * (n + 1)] = 0; // filter: none
  for (let x = 0; x < n; x++) {
    const c = Math.floor(x / s) - 4, r = Math.floor(y / s) - 4;
    if (c >= 0 && r >= 0 && c < q.size && r < q.size && q.dark(c, r)) raw[y * (n + 1) + 1 + x] = 0;
  }
}
const CRC = new Int32Array(256).map((_, k) => { let c = k; for (let i = 0; i < 8; i++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc = (b) => { let c = -1; for (const v of b) c = CRC[(c ^ v) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
const chunk = (type, data) => {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const c = Buffer.alloc(4); c.writeUInt32BE(crc(td));
  return Buffer.concat([len, td, c]);
};
const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(n, 0); ihdr.writeUInt32BE(n, 4); ihdr[8] = 8; ihdr[9] = 0; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
writeFileSync(out, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
console.log(`QR v${q.version}-${q.ecl} mask ${q.mask}: ${q.size}×${q.size} modules (+4 quiet) → ${n}×${n}px ${out}`);
