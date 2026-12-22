// 키프레임: [[진행도, 값], …]. 값은 수 또는 배열. 키 사이는 넘침 없는 3차 곡선(PCHIP)으로 잇는다
export function track(keys) {
  const n = keys.length, wide = Array.isArray(keys[0][1]), dim = wide ? keys[0][1].length : 1;
  const x = keys.map(k => k[0]), y = keys.map(k => wide ? k[1] : [k[1]]), m = y.map(v => v.map(() => 0));
  for (let d = 0; d < dim; d++) for (let i = 1; i < n - 1; i++) {
    const a = (y[i][d] - y[i - 1][d]) / (x[i] - x[i - 1]), b = (y[i + 1][d] - y[i][d]) / (x[i + 1] - x[i]), p = x[i + 1] - x[i], q = x[i] - x[i - 1];
    m[i][d] = a * b <= 0 ? 0 : 3 * (p + q) / ((2 * p + q) / a + (p + 2 * q) / b);
  }
  const out = new Array(dim);
  return p => {
    let i = 0; while (i < n - 2 && p >= x[i + 1]) i++;
    const h = x[i + 1] - x[i], t = Math.min(1, Math.max(0, (p - x[i]) / h)), t2 = t * t, t3 = t2 * t;
    for (let d = 0; d < dim; d++) out[d] = (2 * t3 - 3 * t2 + 1) * y[i][d] + (t3 - 2 * t2 + t) * h * m[i][d] + (3 * t2 - 2 * t3) * y[i + 1][d] + (t3 - t2) * h * m[i + 1][d];
    return wide ? out : out[0];
  };
}
// 구간 a..b 에서 0 → 1
export const ramp = (p, a, b) => { const t = Math.min(1, Math.max(0, (p - a) / (b - a))); return t * t * (3 - 2 * t); };
// a 에서 켜지고 b 에서 꺼진다 (w: 켜지고 꺼지는 너비)
export const window01 = (p, a, b, w = .12) => ramp(p, a, a + w) * (1 - ramp(p, b - w, b));
