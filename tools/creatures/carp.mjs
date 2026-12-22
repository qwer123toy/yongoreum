// 잉어. 용과 같은 척추 좌표계를 쓴다. 옆줄 비늘은 실제 잉어처럼 정확히 서른여섯 장
import { Builder, rng, lerp, smooth, clamp, SCALE, STRAND, RED, IVORY } from '../../js/shards/build.js';
import { ellipsoid, smin, capsule, sampleSurface, mesh, ball, norm, cross } from './sdf.mjs';

const END = 4.3, COLS = 36;
const tall = s => .17 + .80 * Math.pow(Math.max(0, Math.sin(Math.PI * Math.min(1, .30 + s / END * .67))), 1.15);
const wide = s => tall(s) * lerp(.64, .40, clamp(s / END));
const skull = (x, y, z) => { let d = ellipsoid(x, y, z, 0, .0, -.12, .5, .78, 1.02); d = smin(d, ellipsoid(x, y, z, 0, -.1, .74, .27, .30, .34), .34); return smin(d, capsule(x, y, z, 0, -.13, .98, 0, -.16, 1.12, .17, .13), .1); };
const EYE = [.40, .16, .52, .105];
// 홍백: 진주빛 몸에 주칠 무늬
const patch = (s, f) => Math.sin(s * 2.1 + .6) + .75 * Math.cos(f * 1.4 + s * .9) + .35 * Math.sin(s * 5.3 + f * 3) > .92 && Math.abs(f) < 1.75;

export function buildCarp(seed = 36) {
  const rand = rng(seed), b = new Builder(40000), jit = k => (rand() - .5) * k;
  for (let i = 0; i < COLS; i++) {
    const s = .06 + i * (END - .14) / COLS, h = tall(s), w = wide(s), a = lerp(.235, .16, i / COLS), half = Math.max(4, Math.round(Math.PI * Math.sqrt((h * h + w * w) / 2) / (a * .66)));
    for (let side = -1; side <= 1; side += 2) for (let j = 0; j <= half; j++) {
      const f = side * (Math.PI / 2 + (j - Math.floor(half / 2) + (i & 1 ? .5 : 0) * (j === Math.floor(half / 2) ? 0 : 1)) * Math.PI / half);
      const af = Math.abs(f); if (af < .06 || af > Math.PI - .05) continue;
      const sn = Math.sin(f), cs = Math.cos(f), n = norm([sn / w, cs / h, 0]), line = j === Math.floor(half / 2), red = patch(s, f), k = .28;
      b.push(sn * w, cs * h, 0, s, n[0], n[1], k, a * 1.22, n[0] * k, n[1] * k, -1, SCALE, lerp(.33, .24, af / Math.PI) + jit(.05), red ? RED : line ? 1 : af < .5 ? .25 : 0, red ? .05 : line ? .22 : 0, 0);
    }
  }
  for (const [x, y, z, nx, ny, nz] of sampleSurface(skull, [-.6, -.9, -.15, .6, .9, 1.4], 2600, .036, rand)) {
    const a = Math.abs(x); if (z < -.08 || Math.hypot(a - EYE[0], y - EYE[1], z - EYE[2]) < EYE[3] + .015) continue;
    const gill = Math.abs(Math.hypot((y + .05) / .62, (z - .02) / .34) - 1) < .10 && z > -.05 && a > .2, red = y > .28 && z < .55 && z > .02 || (z > .98 && y > -.2);
    b.push(x, y, z, 0, nx, ny, nz, .078 * (z > .8 ? .8 : 1), 0, .1, -1, SCALE, .34 + jit(.05), red ? RED : gill ? .9 : 0, red ? .05 : 0, 0);
  }
  // 지느러미: 살 하나가 조각 여러 장. fan(뿌리, 방향, 길이)
  const ray = (p, d, L, seg, sway, hue, metal, s0, curve = [0, 0, 0], thick = .55) => {
    const n = norm(cross(d, [.3, .2, 1])), dir = norm(d);
    for (let j = 0; j < seg; j++) {
      const t = (j + .5) / seg, x = p[0] + dir[0] * L * t + curve[0] * t * t, y = p[1] + dir[1] * L * t + curve[1] * t * t, z = p[2] + dir[2] * L * t + curve[2] * t * t;
      b.push(x, y, Math.max(0, z), s0 + Math.max(0, -z), n[0] + jit(.4), n[1] + jit(.4), n[2] + jit(.3), L / seg * 1.9, dir[0] + curve[0] * 2 * t / L, dir[1] + curve[1] * 2 * t / L, dir[2] + curve[2] * 2 * t / L, STRAND + thick * (1 - t * .5), hue + jit(.05), lerp(metal, .1, t), .05, sway * t * t);
    }
  };
  for (let i = 0; i < 30; i++) for (let k = 0; k < 2; k++) { const u = lerp(-1, 1, i / 29) + jit(.05), L = 1.25 + 1.25 * Math.pow(Math.abs(u), .8); ray([0, u * .16, -.02], [jit(.05), u * .95, -1.05], L, 9, .62, lerp(.34, .52, Math.abs(u)), .5, END - .22, [jit(.1), u * .1, -.35]); }
  for (let i = 0; i < 26; i++) { const u = i / 25, s = lerp(.5, 2.9, u), h = lerp(.85, .32, u) * (.6 + .4 * smooth(0, .15, u)); ray([0, tall(s) * .97, 0], [jit(.06), 1, -.75], h, 5, .16, .36, .55, s); }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 20; i++) { const u = i / 19; ray([side * .40, -.42 - u * .08, .0], [side * lerp(1.1, .35, u), lerp(-.10, -.72, u), lerp(-.25, -1, u)], lerp(1.35, .75, u), 7, .42, lerp(.34, .5, u), .5, .22, [side * -.15, -.12, -.3]); }
    for (let i = 0; i < 13; i++) { const u = i / 12; ray([side * .2, -tall(1.7) * .92, 0], [side * lerp(.7, .2, u), -.8, lerp(-.3, -1, u)], lerp(.85, .5, u), 5, .28, .38, .5, 1.7, [0, 0, -.2]); }
    for (const [y, L] of [[-.22, .55], [-.12, .32]]) for (let j = 0; j < 12; j++) { const t = (j + .5) / 12; b.push(side * (.15 + .26 * Math.sin(t * 1.5)), y - .25 * t * t, 1.02 - t * L * .5, 0, 1, .3, .2, .11, side * .5, -.5 * t, -.5, STRAND + .3, .33, .9, .08, t * t * .1); }
  }
  for (let i = 0; i < 12; i++) { const u = i / 11, s = lerp(2.95, 3.45, u); ray([0, -tall(s) * .95, 0], [jit(.05), -1, -.8], lerp(.75, .4, u), 5, .16, .4, .5, s); }
  return b;
}

export function buildCarpCore() {
  const rows = 40, around = 18, position = [], normal = [], s = [], index = [];
  for (let i = 0; i < rows; i++) for (let j = 0; j < around; j++) {
    const l = i / (rows - 1) * END, a = j / around * 6.2832, w = wide(l) * .95, h = tall(l) * .95;
    position.push(Math.sin(a) * w, Math.cos(a) * h, 0); normal.push(...norm([Math.sin(a) / w, Math.cos(a) / h, 0])); s.push(l);
    if (i < rows - 1) { const o = i * around + j, k = i * around + (j + 1) % around; index.push(o, k, o + around, k, k + around, o + around); }
  }
  const head = mesh((x, y, z) => skull(x, y, z) + .01, [-.65, -.9, -.5, .65, .9, 1.45], .06);
  return [
    { position: new Float32Array(position), normal: new Float32Array(normal), s: new Float32Array(s), index: new Uint32Array(index) },
    { ...head, s: new Float32Array(head.position.length / 3) }, ball(EYE, 1, 1, [.95, .12, .25], 1), ball(EYE, 1, -1, [.95, .12, .25], 1),
  ];
}
