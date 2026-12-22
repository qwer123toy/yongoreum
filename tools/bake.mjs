// 용과 잉어를 미리 계산해 assets/creatures.bin(gzip) 하나로 굽는다.  실행: node tools/bake.mjs
import fs from 'node:fs';
import zlib from 'node:zlib';
import { buildDragon, buildDragonCore } from './creatures/dragon.mjs';
import { buildCarp, buildCarpCore } from './creatures/carp.mjs';

const chunks = []; let at = 0;
const put = view => { const pad = (4 - at % 4) % 4; if (pad) { chunks.push(Buffer.alloc(pad)); at += pad; } const o = at; chunks.push(Buffer.from(view.buffer, view.byteOffset, view.byteLength)); at += view.byteLength; return o; };
// 같은 성분끼리 모으고 앞 값과의 차이만 남기면 gzip 이 훨씬 잘 줄인다
const plane = (v, w) => { const n = v.length / w, o = new v.constructor(v.length); for (let j = 0; j < w; j++) for (let i = 0, last = 0; i < n; i++) { const x = v[i * w + j]; o[j * n + i] = x - last; last = x; } return o; };
const q = (v, k, lo, hi) => Math.max(lo, Math.min(hi, Math.round(v * k)));

function shards(b) {
  const n = b.n, pos = new Int16Array(n * 4), rest = new Int8Array(n * 12);
  let far = 0; for (let i = 0; i < n * 4; i++) if (i % 4 !== 3) far = Math.max(far, Math.abs(b.a[i]));
  const kp = 32000 / far, ks = 700;
  for (let i = 0; i < n; i++) {
    const o = i * 4, r = i * 12;
    for (let j = 0; j < 3; j++) { pos[o + j] = q(b.a[o + j], kp, -32767, 32767); rest[r + j] = q(b.b[o + j], 127, -127, 127); rest[r + 4 + j] = q(b.c[o + j], 127, -127, 127); }
    pos[o + 3] = q(b.a[o + 3], ks, -32767, 32767);
    rest[r + 3] = q(Math.sqrt(Math.max(0, b.b[o + 3]) / 2), 127, 0, 127);
    rest[r + 7] = q(b.c[o + 3], 40, 0, 127);
    rest[r + 8] = q(b.d[o], 100, -127, 127); rest[r + 9] = q(b.d[o + 1], 60, -127, 127); rest[r + 10] = q(b.d[o + 2], 60, 0, 127); rest[r + 11] = q(b.d[o + 3], 90, 0, 127);
  }
  return { n, kp, ks, pos: put(plane(pos, 4)), rest: put(plane(rest, 12)) };
}
function core(parts) {
  let v = 0, t = 0; for (const p of parts) { v += p.s.length; t += p.index.length; }
  const pos = new Int16Array(v * 4), nor = new Int8Array(v * 4), index = v < 65536 ? new Uint16Array(t) : new Uint32Array(t);
  let far = 0; for (const p of parts) for (const x of p.position) far = Math.max(far, Math.abs(x));
  const kp = 32000 / far; let o = 0, i = 0;
  for (const p of parts) {
    for (let k = 0; k < p.s.length; k++) { nor[(o + k) * 4 + 3] = p.kind || 0; for (let j = 0; j < 3; j++) { pos[(o + k) * 4 + j] = q(p.position[k * 3 + j], kp, -32767, 32767); nor[(o + k) * 4 + j] = q(p.normal[k * 3 + j], 127, -127, 127); } pos[(o + k) * 4 + 3] = q(p.s[k], 700, -32767, 32767); }
    for (const x of p.index) index[i++] = x + o;
    o += p.s.length;
  }
  return { v, t, kp, wide: index.BYTES_PER_ELEMENT === 4, pos: put(plane(pos, 4)), nor: put(plane(nor, 4)), index: put(plane(index, 1)) };
}

const t0 = performance.now(), info = {};
const dragon = buildDragon(), carp = buildCarp();
info.dragon = { shards: shards(dragon), core: core(buildDragonCore()) };
info.carp = { shards: shards(carp), core: core(buildCarpCore()) };
let json = JSON.stringify(info); json += ' '.repeat((4 - (json.length + 4) % 4) % 4);
const head = Buffer.alloc(4); head.writeUInt32LE(json.length);
const gz = zlib.gzipSync(Buffer.concat([head, Buffer.from(json), ...chunks]), { level: 9 });
fs.writeFileSync(new URL('../assets/creatures.bin', import.meta.url), gz);
console.log(`용 ${dragon.n}조각, 잉어 ${carp.n}조각, 용 껍데기 ${info.dragon.core.t / 3}면, ${(gz.length / 1024).toFixed(0)}KB, ${(performance.now() - t0).toFixed(0)}ms`);
