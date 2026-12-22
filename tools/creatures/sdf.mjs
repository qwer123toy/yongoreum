// 거리 함수(SDF)로 조각하고, 표면에 점을 뿌리고, 껍데기를 뽑는다
import { clamp, lerp } from '../../js/shards/build.js';

export const ellipsoid = (x, y, z, cx, cy, cz, rx, ry, rz) => {
  x = (x - cx) / rx; y = (y - cy) / ry; z = (z - cz) / rz;
  const k0 = Math.hypot(x, y, z), k1 = Math.hypot(x / rx, y / ry, z / rz);
  return k1 > 1e-6 ? k0 * (k0 - 1) / k1 : -Math.min(rx, ry, rz);
};
export const capsule = (x, y, z, ax, ay, az, bx, by, bz, ra, rb = ra) => {
  const px = x - ax, py = y - ay, pz = z - az, dx = bx - ax, dy = by - ay, dz = bz - az;
  const h = clamp((px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz));
  return Math.hypot(px - dx * h, py - dy * h, pz - dz * h) - (ra + (rb - ra) * h);
};
export const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; };

const E = 1e-3;
export function gradient(f, x, y, z) {
  const gx = f(x + E, y, z) - f(x - E, y, z), gy = f(x, y + E, z) - f(x, y - E, z), gz = f(x, y, z + E) - f(x, y, z - E);
  const l = Math.hypot(gx, gy, gz) || 1;
  return [gx / l, gy / l, gz / l];
}

// 표면 위에 고르게 점을 뿌린다. 서로 minDist 보다 가까우면 버린다
export function sampleSurface(f, box, count, minDist, rand) {
  const out = [], cell = minDist, grid = new Map(), key = (i, j, k) => (i + 512) * 1048576 + (j + 512) * 1024 + (k + 512);
  const [x0, y0, z0, x1, y1, z1] = box;
  for (let tries = 0; out.length < count && tries < count * 12; tries++) {
    let x = lerp(x0, x1, rand()), y = lerp(y0, y1, rand()), z = lerp(z0, z1, rand());
    let d = f(x, y, z);
    if (Math.abs(d) > .5) continue;
    let g;
    for (let i = 0; i < 6; i++) { g = gradient(f, x, y, z); x -= g[0] * d * .9; y -= g[1] * d * .9; z -= g[2] * d * .9; d = f(x, y, z); if (Math.abs(d) < 1e-3) break; }
    if (Math.abs(d) > 4e-3) continue;
    const i = Math.floor(x / cell), j = Math.floor(y / cell), k = Math.floor(z / cell);
    let ok = true;
    for (let a = -1; a < 2 && ok; a++) for (let b = -1; b < 2 && ok; b++) for (let c = -1; c < 2 && ok; c++) {
      const q = grid.get(key(i + a, j + b, k + c));
      if (q && Math.hypot(q[0] - x, q[1] - y, q[2] - z) < minDist) ok = false;
    }
    if (!ok) continue;
    const p = [x, y, z, ...gradient(f, x, y, z)];
    grid.set(key(i, j, k), p); out.push(p);
  }
  return out;
}

// 거리 함수를 삼각형 껍데기로 (surface nets). 자개 밑에 깔리는 검은 옻칠 몸통이 된다
export function mesh(f, box, step) {
  const [x0, y0, z0, x1, y1, z1] = box;
  const nx = Math.ceil((x1 - x0) / step) + 1, ny = Math.ceil((y1 - y0) / step) + 1, nz = Math.ceil((z1 - z0) / step) + 1;
  const v = new Float32Array(nx * ny * nz), at = (i, j, k) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) v[at(i, j, k)] = f(x0 + i * step, y0 + j * step, z0 + k * step);
  const id = new Int32Array(v.length).fill(-1), pos = [], idx = [];
  const corner = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  const edges = [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3], [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const g = corner.map(c => v[at(i + c[0], j + c[1], k + c[2])]);
    let n = 0, sx = 0, sy = 0, sz = 0;
    for (const [p, q] of edges) {
      if ((g[p] < 0) === (g[q] < 0)) continue;
      const t = g[p] / (g[p] - g[q]);
      sx += lerp(corner[p][0], corner[q][0], t); sy += lerp(corner[p][1], corner[q][1], t); sz += lerp(corner[p][2], corner[q][2], t); n++;
    }
    if (!n) continue;
    id[at(i, j, k)] = pos.length / 3;
    pos.push(x0 + (i + sx / n) * step, y0 + (j + sy / n) * step, z0 + (k + sz / n) * step);
  }
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; flip ? idx.push(a, c, b, a, d, c) : idx.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = v[at(i, j, k)] < 0;
    if (s !== (v[at(i + 1, j, k)] < 0)) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !s);
    if (s !== (v[at(i, j + 1, k)] < 0)) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !s);
    if (s !== (v[at(i, j, k + 1)] < 0)) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !s);
  }
  const p = new Float32Array(pos), n = new Float32Array(pos.length);
  for (let i = 0; i < p.length; i += 3) n.set(gradient(f, p[i], p[i + 1], p[i + 2]), i);
  return { position: p, normal: n, index: new Uint32Array(idx) };
}

export const smax = (a, b, k) => -smin(-a, -b, k);

export const norm = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// 휘어진 뿔 모양: 이빨과 발톱 (kind 2 = 상아)
export function cone(at, r, s, rows = 9, around = 9) {
  const position = [], normal = [], index = [];
  for (let j = 0; j < rows; j++) {
    const t = j / (rows - 1), p = at(t), q = at(t + .02), d = norm([q[0] - p[0], q[1] - p[1], q[2] - p[2]]), e = norm(cross(d, Math.abs(d[1]) > .9 ? [1, 0, 0] : [0, 1, 0])), f = cross(d, e), w = r * Math.pow(1 - t, .72) * (1 - .12 * t);
    for (let i = 0; i < around; i++) {
      const a = i / around * 6.2832, n = [0, 1, 2].map(k => e[k] * Math.cos(a) + f[k] * Math.sin(a));
      position.push(p[0] + n[0] * w, p[1] + n[1] * w, p[2] + n[2] * w); normal.push(...norm(n.map((v, k) => v + d[k] * .3)));
      if (j < rows - 1) { const k = j * around + i, l = j * around + (i + 1) % around; index.push(k, l, k + around, l, l + around, k + around); }
    }
  }
  return { position: new Float32Array(position), normal: new Float32Array(normal), s: new Float32Array(position.length / 3).fill(s), index: new Uint32Array(index), kind: 2 };
}
// 눈알: 법선 자리에 눈동자를 바라보는 좌표를 넣는다 (z 가 시선 방향)
export function ball([x, y, z, r], size, side, look = [.80, .10, .60], kind = 1) {
  const n = norm(look), up = norm([-.1, 1, -.12]), rt = norm(cross(up, n)), u2 = cross(n, rt), position = [], normal = [], index = [], A = 26, B = 14;
  for (let j = 0; j <= B; j++) for (let i = 0; i <= A; i++) {
    const u = j / B * 1.75, v = i / A * 6.2832, l = [Math.sin(u) * Math.cos(v), Math.sin(u) * Math.sin(v), Math.cos(u)], p = [0, 1, 2].map(c => rt[c] * l[0] + u2[c] * l[1] + n[c] * l[2]);
    position.push(side * (x + p[0] * r) * size, (y + p[1] * r) * size, (z + p[2] * r) * size); normal.push(...l);
    if (j < B && i < A) { const k = j * (A + 1) + i; index.push(k, k + 1, k + A + 1, k + 1, k + A + 2, k + A + 1); }
  }
  return { position: new Float32Array(position), normal: new Float32Array(normal), s: new Float32Array(position.length / 3), index: new Uint32Array(index), kind: side * kind };
}
