// 조각 모양을 담는 그릇과 난수

export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// 조각 종류. STRAND 는 소수부가 굵기다: 2.0 가는 털 … 2.9 넓은 잎
export const SCALE = 0, SHARD = 1, STRAND = 2, TILE = 3;
// 척추 거리 s 자리에 FREE 를 적으면 척추를 따르지 않는다
export const FREE = -1;
// metal 자리의 특별한 값
export const RED = 2, IVORY = -1;

export class Builder {
  constructor(capacity) {
    this.max = capacity; this.n = 0;
    for (const k of 'abcd') this[k] = new Float32Array(capacity * 4);
  }
  // 위치(x,y,z)와 척추 거리 s · 법선과 크기 · 결 방향과 종류 · 색조, 금속, 발광, 흔들림
  push(x, y, z, s, nx, ny, nz, size, tx, ty, tz, type, hue, metal = 0, glow = 0, sway = 0) {
    if (this.n >= this.max) return;
    const o = this.n++ * 4, { a, b, c, d } = this, nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl; ny /= nl; nz /= nl;
    const k = tx * nx + ty * ny + tz * nz; tx -= nx * k; ty -= ny * k; tz -= nz * k;   // 결은 법선에 직교
    let tl = Math.hypot(tx, ty, tz);
    if (tl < 1e-4) { tx = -nz; ty = .01; tz = nx; tl = Math.hypot(tx, ty, tz) || 1; }
    a[o] = x; a[o + 1] = y; a[o + 2] = z; a[o + 3] = s;
    b[o] = nx; b[o + 1] = ny; b[o + 2] = nz; b[o + 3] = size;
    c[o] = tx / tl; c[o + 1] = ty / tl; c[o + 2] = tz / tl; c[o + 3] = type;
    d[o] = hue; d[o + 1] = metal; d[o + 2] = glow; d[o + 3] = sway;
  }
}
