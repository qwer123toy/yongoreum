// glsl.js 의 노이즈를 그대로 옮긴 것. 움직이지 않는 지형은 불러올 때 한 번만 계산한다
const fr = x => x - Math.floor(x), mix = (a, b, t) => a + (b - a) * t, ss = t => t * t * (3 - 2 * t);
const h3 = (x, y, z) => { x = fr(x * .1031); y = fr(y * .1031); z = fr(z * .1031); const d = x * (z + 31.32) + y * (y + 31.32) + z * (x + 31.32); return fr((x + d + y + d) * (z + d)); };
const h2 = (x, y) => { x = fr(x * .1031); y = fr(y * .1031); const d = x * (y + 33.33) + y * (x + 33.33) + x * (x + 33.33); return fr((x + d + y + d) * (x + d)); };
export function noise3(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = ss(x - i), v = ss(y - j), w = ss(z - k);
  return mix(mix(mix(h3(i, j, k), h3(i + 1, j, k), u), mix(h3(i, j + 1, k), h3(i + 1, j + 1, k), u), v), mix(mix(h3(i, j, k + 1), h3(i + 1, j, k + 1), u), mix(h3(i, j + 1, k + 1), h3(i + 1, j + 1, k + 1), u), v), w);
}
export function noise2(x, y) { const i = Math.floor(x), j = Math.floor(y), u = ss(x - i), v = ss(y - j); return mix(mix(h2(i, j), h2(i + 1, j), u), mix(h2(i, j + 1), h2(i + 1, j + 1), u), v); }
// per 칸마다 되풀이되어 이음매 없이 깔리는 노이즈
export function tile2(x, y, per, seed = 0) { const i = Math.floor(x), j = Math.floor(y), u = ss(x - i), v = ss(y - j), a = i % per + seed, b = (i + 1) % per + seed, c = j % per + seed, d = (j + 1) % per + seed; return mix(mix(h2(a, c), h2(b, c), u), mix(h2(a, d), h2(b, d), u), v); }
export const smoothstep = (a, b, x) => ss(Math.min(1, Math.max(0, (x - a) / (b - a))));
