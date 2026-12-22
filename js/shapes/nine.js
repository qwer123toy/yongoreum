// 구룡: 앞장선 용 한 마리는 그대로 두고, 여덟 마리는 조각을 솎아 작게 짓는다
export const LITTLE = .62;

export function nineShape(dragon, capacity) {
  const budget = Math.floor(capacity * .92), lead = Math.min(dragon.n, Math.floor(budget * .3)), each = Math.min(dragon.n, Math.floor((budget - lead) / 8)), n = lead + each * 8, out = { n, a: new Float32Array(n * 4), b: new Float32Array(n * 4), c: new Float32Array(n * 4), d: new Float32Array(n * 4) }; let q = 0;
  for (let r = 0; r < 9; r++) {
    const m = r ? each : lead, step = dragon.n / m, k = r ? LITTLE : 1, grow = Math.min(1.75, Math.sqrt(step) * (step > 1.01 ? .96 : 1)) * k, hue = r ? (r * .37) % 1 * .5 - .25 : 0;
    for (let i = 0; i < m; i++, q += 4) {
      const o = Math.min(dragon.n - 1, Math.floor(i * step)) * 4; for (const v of 'abcd') for (let j = 0; j < 4; j++) out[v][q + j] = dragon[v][o + j];
      for (let j = 0; j < 3; j++) out.a[q + j] *= k; if (dragon.a[o + 3] > -.9) out.a[q + 3] = dragon.a[o + 3] * k + r * 1000; out.b[q + 3] *= grow; if (out.d[q + 1] < 1.5) out.d[q] += hue;
    }
  }
  return out;
}
