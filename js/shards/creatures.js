// tools/bake.mjs 가 구운 용과 잉어를 읽는다 (gzip, 성분별 차이값). 한 번 끊긴 것은 잠시 뒤 다시 받는다
import { wait } from '../app/dom.js';

const weave = (v, w) => { const n = v.length / w, o = new v.constructor(v.length); for (let j = 0; j < w; j++) for (let i = 0, last = 0; i < n; i++) o[i * w + j] = last += v[j * n + i], last = o[i * w + j]; return o; };

// tell(0..1): 지금까지 받은 몫. 서버가 길이를 알려 주지 않으면 어림한다
export async function loadCreatures(url, tell = () => {}) {
  const pull = async () => {
    const res = await fetch(url); if (!res.ok) throw new Error('자개 도안을 불러오지 못했습니다'); let got = 0; const all = +res.headers.get('content-length') || 85e4;
    const count = new TransformStream({ transform(part, out) { got += part.length; tell(Math.min(1, got / all)); out.enqueue(part); } });
    return new Response(res.body.pipeThrough(count).pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  };
  const buf = await pull().catch(() => wait(1500).then(pull)), len = new DataView(buf).getUint32(0, true), base = 4 + len;
  const info = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len))), out = {};
  for (const [name, { shards: s, core: c }] of Object.entries(info)) {
    const n = s.n, P = weave(new Int16Array(buf, base + s.pos, n * 4), 4), R = weave(new Int8Array(buf, base + s.rest, n * 12), 12);
    const a = new Float32Array(n * 4), b = new Float32Array(n * 4), e = new Float32Array(n * 4), d = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const o = i * 4, r = i * 12;
      a[o] = P[o] / s.kp; a[o + 1] = P[o + 1] / s.kp; a[o + 2] = P[o + 2] / s.kp; a[o + 3] = P[o + 3] / s.ks;
      b[o] = R[r] / 127; b[o + 1] = R[r + 1] / 127; b[o + 2] = R[r + 2] / 127; b[o + 3] = (R[r + 3] / 127) ** 2 * 2;
      e[o] = R[r + 4] / 127; e[o + 1] = R[r + 5] / 127; e[o + 2] = R[r + 6] / 127; e[o + 3] = R[r + 7] / 40;
      d[o] = R[r + 8] / 100; d[o + 1] = R[r + 9] / 60; d[o + 2] = R[r + 10] / 60; d[o + 3] = R[r + 11] / 90;
    }
    const Q = weave(new Int16Array(buf, base + c.pos, c.v * 4), 4), N = weave(new Int8Array(buf, base + c.nor, c.v * 4), 4), I = weave(new (c.wide ? Uint32Array : Uint16Array)(buf, base + c.index, c.t), 1);
    const position = new Float32Array(c.v * 3), normal = new Float32Array(c.v * 3), along = new Float32Array(c.v), kind = new Float32Array(c.v);
    for (let i = 0; i < c.v; i++) { for (let j = 0; j < 3; j++) { position[i * 3 + j] = Q[i * 4 + j] / c.kp; normal[i * 3 + j] = N[i * 4 + j] / 127; } along[i] = Q[i * 4 + 3] / 700; kind[i] = N[i * 4 + 3]; }
    out[name] = { shards: { n, a, b, c: e, d }, core: { position, normal, s: along, kind, index: I } };
  }
  return out;
}
