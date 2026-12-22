// 합성에 쓰는 순수 계산 도구. DOM에도 AudioContext에도 기대지 않아 워커와 Node 어디서나 돈다.

export const TAU = 2 * Math.PI;

export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const db = (x) => 10 ** (x / 20);
export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

// 구간별 선형 보간표. pts = [x0, y0, x1, y1, ...]
export function lut(pts, x) {
  if (x <= pts[0]) return pts[1];
  for (let i = 2; i < pts.length; i += 2) {
    if (x <= pts[i]) return mix(pts[i - 1], pts[i + 1], (x - pts[i - 2]) / (pts[i] - pts[i - 2]));
  }
  return pts[pts.length - 1];
}

// 제자리 radix-2 FFT. 길이는 2의 거듭제곱.
export function fft(re, im, inverse = false) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      const a = re[i]; re[i] = re[j]; re[j] = a;
      const b = im[i]; im[i] = im[j]; im[j] = b;
    }
  }
  const half = n >> 1;
  const cos = new Float64Array(half);
  const sin = new Float64Array(half);
  const w = ((inverse ? 2 : -2) * Math.PI) / n;
  for (let i = 0; i < half; i++) { cos[i] = Math.cos(w * i); sin[i] = Math.sin(w * i); }
  for (let len = 2; len <= n; len <<= 1) {
    const h = len >> 1;
    const step = n / len;
    for (let i = 0; i < n; i += len) {
      for (let j = i, k = 0; j < i + h; j++, k += step) {
        const c = cos[k], s = sin[k], q = j + h;
        const xr = re[q] * c - im[q] * s;
        const xi = re[q] * s + im[q] * c;
        re[q] = re[j] - xr; im[q] = im[j] - xi;
        re[j] += xr; im[j] += xi;
      }
    }
  }
}

// 크기 스펙트럼 mag[k]에 무작위 위상을 입혀 역변환한다. 주기 신호라 이음매 없이 반복되고,
// 양·음 주파수의 위상을 따로 뽑아 실수부와 허수부가 서로 무관한 두 채널이 된다.
export function spectrumPair(mag, rand) {
  const half = mag.length;
  const re = new Float64Array(half * 2);
  const im = new Float64Array(half * 2);
  for (let k = 1; k < half; k++) {
    const m = mag[k];
    if (m === 0) continue;
    const a = rand() * TAU, b = rand() * TAU;
    re[k] = m * Math.cos(a); im[k] = m * Math.sin(a);
    re[half * 2 - k] = m * Math.cos(b); im[half * 2 - k] = m * Math.sin(b);
  }
  fft(re, im, true);
  return [Float32Array.from(re), Float32Array.from(im)];
}

// 주파수마다 정확한 감쇠를 갖는 사인파 하나를 더한다(2차 공진기 점화식).
export function addMode(out, rate, { f, t60, amp, phase = 0, at = 0, wrap = false }) {
  if (f <= 0 || f > rate * 0.46) return;
  const w = (2 * Math.PI * f) / rate;
  const r = 10 ** (-3 / (t60 * rate));
  const c = 2 * r * Math.cos(w);
  const r2 = r * r;
  let y1 = amp * Math.sin(phase - w) / r;
  let y2 = amp * Math.sin(phase - 2 * w) / r2;
  const start = Math.round(at * rate);
  const len = Math.min(wrap ? out.length : out.length - start, Math.ceil(t60 * 1.35 * rate));
  for (let n = 0; n < len; n++) {
    const y = c * y1 - r2 * y2;
    y2 = y1; y1 = y;
    const i = start + n;
    out[i < out.length ? i : i - out.length] += y;
  }
}

// 시간에 따라 음높이가 움직이는 부분음. bend(t)는 주파수 배율, env(t)는 크기다. 64샘플마다 회전량을 고친다.
export function addPartial(out, rate, { f, amp, phase = 0, at = 0, dur, bend, env }) {
  const start = Math.round(at * rate);
  const end = Math.min(out.length, start + Math.round(dur * rate));
  let c = Math.cos(phase), s = Math.sin(phase);
  let e = amp * env(0);
  for (let i = start; i < end; i += 64) {
    const t = (i - start) / rate;
    const w = (2 * Math.PI * f * bend(t)) / rate;
    const cw = Math.cos(w), sw = Math.sin(w);
    const de = (amp * env(t + 64 / rate) - e) / 64;
    const stop = Math.min(end, i + 64);
    for (let j = i; j < stop; j++) {
      out[j] += s * e;
      e += de;
      const n = c * cw - s * sw;
      s = s * cw + c * sw;
      c = n;
    }
    const g = 1 / Math.hypot(c, s);
    c *= g; s *= g;
  }
}

// RBJ 2차 필터. 오프라인 배열을 그대로 훑는다.
export function biquad(type, rate, f, q = Math.SQRT1_2, gain = 0) {
  const w = (2 * Math.PI * Math.min(f, rate * 0.49)) / rate;
  const c = Math.cos(w), s = Math.sin(w), al = s / (2 * q);
  let b0, b1, b2, a0 = 1 + al, a1 = -2 * c, a2 = 1 - al;
  if (type === 'lp') { b1 = 1 - c; b0 = b2 = b1 / 2; }
  else if (type === 'hp') { b1 = -(1 + c); b0 = b2 = -b1 / 2; }
  else if (type === 'bp') { b0 = al; b1 = 0; b2 = -al; }
  else {
    const A = 10 ** (gain / 40); // 'peak'
    b0 = 1 + al * A; b1 = a1; b2 = 1 - al * A; a0 = 1 + al / A; a2 = 1 - al / A;
  }
  return [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0];
}

export function filter(x, [b0, b1, b2, a1, a2], passes = 1) {
  let z1 = 0, z2 = 0;
  // passes=2면 앞바퀴에서 필터를 데워 반복 음원의 이음매를 없앤다.
  for (let p = 0; p < passes; p++) {
    const write = p === passes - 1;
    for (let i = 0; i < x.length; i++) {
      const v = x[i];
      const y = b0 * v + z1;
      z1 = b1 * v - a1 * y + z2;
      z2 = b2 * v - a2 * y;
      if (write) x[i] = y;
    }
  }
  return x;
}

export function peakOf(...chs) {
  let p = 0;
  for (const x of chs) for (let i = 0; i < x.length; i++) p = Math.max(p, Math.abs(x[i]));
  return p;
}

export function rmsOf(x) {
  let s = 0;
  for (let i = 0; i < x.length; i++) s += x[i] * x[i];
  return Math.sqrt(s / x.length);
}

export function scale(k, ...chs) {
  for (const x of chs) for (let i = 0; i < x.length; i++) x[i] *= k;
}

export const toPeak = (level, ...chs) => scale(level / (peakOf(...chs) || 1), ...chs);
export const toRms = (level, ...chs) => scale(level / (Math.sqrt(chs.reduce((s, x) => s + rmsOf(x) ** 2, 0) / chs.length) || 1), ...chs);

// 앞뒤를 코사인으로 눌러 클릭을 없앤다.
export function fade(x, rate, inSec, outSec) {
  const a = Math.round(inSec * rate), b = Math.round(outSec * rate), n = x.length;
  for (let i = 0; i < a; i++) x[i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / a);
  for (let i = 0; i < b; i++) x[n - 1 - i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / b);
  return x;
}

export function removeDc(x) {
  let m = 0;
  for (let i = 0; i < x.length; i++) m += x[i];
  m /= x.length;
  for (let i = 0; i < x.length; i++) x[i] -= m;
  return x;
}
