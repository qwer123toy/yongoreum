// 울림방. 지연선 열여섯 갈래를 서로 섞어 돌리는 잔향(FDN).
// 긴 임펄스 응답을 거는 것보다 훨씬 가볍고, 나무 마루방에서 하늘까지 잔향 시간을 끊김 없이 늘일 수 있다.
// 울림은 어두우니 절반 표본율로 계산한다.
import { TAU, biquad, rng } from './dsp.js';

const N = 16;
const LENGTHS = [23, 26.6, 29.8, 33.4, 37, 40.6, 44.6, 48.9, 53.1, 57.7, 62.5, 67.8, 73.2, 79.1, 85.3, 92.1]; // ms
const DIFFUSE = [[2.35, 0.72], [7.03, 0.68], [11.9, 0.62], [18.4, 0.55]]; // [ms, 계수]
const SIZE = 4096;
const MASK = SIZE - 1;
const LEVEL = 0.658; // 잔향 시간 2초일 때 임펄스 응답의 에너지가 1이 되는 크기

const isPrime = (n) => { for (let d = 2; d * d <= n; d++) if (n % d === 0) return false; return true; };
const prime = (n) => { n = Math.round(n); while (!isPrime(n)) n++; return n; };

// 폭 13m, 길이 21m, 높이 8.5m 나무방의 초기 반사음(거울상법). 귀마다 큰 것 아홉 개, [지연 초, 크기].
function reflections() {
  const size = [13, 21, 8.5], src = [6.1, 4, 1.1], mic = [6.6, 9.5, 2.1];
  const straight = Math.hypot(...src.map((s, a) => s - mic[a]));
  return [-0.35, 0.35].map((ear) => {
    const taps = [];
    for (let x = -2; x <= 2; x++) for (let y = -2; y <= 2; y++) for (let z = -1; z <= 1; z++) {
      const bounces = Math.abs(x) + Math.abs(y) + Math.abs(z);
      if (!bounces) continue;
      const p = [x, y, z].map((k, a) => k * size[a] + (k & 1 ? size[a] - src[a] : src[a]));
      const side = p[0] - mic[0];
      const d = Math.hypot(side - ear, p[1] - mic[1], p[2] - mic[2]);
      const pan = 1 + 0.5 * Math.sign(ear) * Math.sign(side) * Math.min(1, (Math.abs(side) / d) * 1.5);
      taps.push([(d - straight) / 343, (straight / d) * 0.8 ** bounces * pan]);
    }
    return taps.sort((a, b) => b[1] - a[1]).slice(0, 9);
  });
}

export class Room {
  constructor(rate) {
    this.rate = rate / 2;
    const at = (ms) => prime((ms * this.rate) / 1000);
    const rand = rng(29);
    this.len = Int32Array.from(LENGTHS, at);
    this.line = new Float32Array(N * SIZE);
    this.low = new Float64Array(N);
    this.gain = new Float64Array(N);
    this.damp = new Float64Array(N);
    this.s = new Float64Array(N);
    this.old = new Float64Array(N);
    this.now = new Float64Array(N);
    this.phase = Float64Array.from(LENGTHS, () => rand() * TAU);
    this.speed = Float64Array.from(LENGTHS, () => ((0.23 + 0.55 * rand()) * TAU) / this.rate);
    this.pass = [0, 1].map((c) => DIFFUSE.map(([ms, g]) => ({ buf: new Float32Array(at(ms + c * 0.5)), g, i: 0 })));
    this.taps = reflections().map((list) => ({ at: Int32Array.from(list, ([t]) => Math.round(t * this.rate)), g: Float64Array.from(list, ([, g]) => g) }));
    this.pre = new Float32Array(SIZE);
    this.cut = biquad('hp', this.rate, 120, 0.6);
    this.z = new Float64Array(8);
    this.w = 0;
    this.decay = 0;
    this.set(2);
  }

  // 저음의 잔향 시간(초). 5kHz에서는 그 0.42배로 진다.
  set(decay) {
    if (Math.abs(decay - this.decay) < 0.01 * decay) return;
    this.decay = decay;
    const c = Math.cos((TAU * 5000) / this.rate);
    for (let i = 0; i < N; i++) {
      const sec = this.len[i] / this.rate;
      this.gain[i] = 10 ** ((-3 * sec) / decay);
      const m = 10 ** ((-6 * sec * (1 / 0.42 - 1)) / decay);
      const u = 1 - m * c;
      this.damp[i] = 1 - (u - Math.sqrt(u * u - (1 - m) ** 2)) / (1 - m);
    }
    this.level = LEVEL / Math.sqrt(decay / 2);
  }

  // 들어온 두 채널을 읽어 울림만 돌려준다. early는 벽에서 바로 튀어 온 소리의 양.
  process(inL, inR, outL, outR, n, early) {
    const { line, low, gain, damp, s, len, old, now, phase, speed, pre, z, level, pass: [passL, passR], taps: [tapL, tapR] } = this;
    const [b0, b1, b2, a1, a2] = this.cut;
    const half = n >> 1;
    const count = tapL.at.length;
    for (let k = 0; k < N; k += 4) { // 쇳소리가 배지 않게 네 갈래의 길이를 조금씩 흔든다
      phase[k] += speed[k] * half;
      old[k] = now[k];
      now[k] = 4 + 4 * Math.sin(phase[k]);
    }
    let { w } = this;
    let [x1, x2, y1, y2, el, er, pl, pr] = z;
    for (let i = 0, j = 0; i < half; i++, j += 2, w = (w + 1) & MASK) {
      const l = (inL[j] + inL[j + 1]) * 0.5, r = (inR[j] + inR[j + 1]) * 0.5;
      let a = b0 * l + x1; x1 = b1 * l - a1 * a + x2; x2 = b2 * l - a2 * a;
      let b = b0 * r + y1; y1 = b1 * r - a1 * b + y2; y2 = b2 * r - a2 * b;

      pre[w] = (a + b) * 0.5;
      let hl = 0, hr = 0;
      for (let t = 0; t < count; t++) {
        hl += tapL.g[t] * pre[(w - tapL.at[t]) & MASK];
        hr += tapR.g[t] * pre[(w - tapR.at[t]) & MASK];
      }
      el += 0.75 * (hl - el); er += 0.75 * (hr - er);

      for (let k = 0; k < 4; k++) {
        const p = passL[k], q = passR[k];
        const u = p.buf[p.i], v = q.buf[q.i];
        const pa = a + p.g * u, qb = b + q.g * v;
        p.buf[p.i] = pa; q.buf[q.i] = qb;
        a = u - p.g * pa; b = v - q.g * qb;
        if (++p.i === p.buf.length) p.i = 0;
        if (++q.i === q.buf.length) q.i = 0;
      }

      const f = i / half;
      for (let k = 0, base = 0; k < N; k++, base += SIZE) {
        let v;
        if (k & 3) v = line[base + ((w - len[k]) & MASK)];
        else {
          const d = len[k] + old[k] + (now[k] - old[k]) * f;
          const e = d | 0, m = d - e;
          v = line[base + ((w - e) & MASK)] * (1 - m) + line[base + ((w - e - 1) & MASK)] * m;
        }
        low[k] += (v - low[k]) * damp[k];
        s[k] = low[k] * gain[k];
      }
      const wl = level * (s[0] - s[2] + s[4] - s[6] + s[8] - s[10] + s[12] - s[14]) + early * el;
      const wr = level * (s[1] - s[3] + s[5] - s[7] + s[9] - s[11] + s[13] - s[15]) + early * er;
      // 하다마르 섞기: 에너지는 그대로 두고 모든 갈래를 고루 섞는다
      for (let k = 0; k < N; k += 4) {
        const p = s[k] + s[k + 1], q = s[k] - s[k + 1], u = s[k + 2] + s[k + 3], v = s[k + 2] - s[k + 3];
        s[k] = p + u; s[k + 1] = q + v; s[k + 2] = p - u; s[k + 3] = q - v;
      }
      for (let k = 0; k < 4; k++) {
        const p = s[k] + s[k + 4], q = s[k] - s[k + 4], u = s[k + 8] + s[k + 12], v = s[k + 8] - s[k + 12];
        s[k] = p + u; s[k + 4] = q + v; s[k + 8] = p - u; s[k + 12] = q - v;
      }
      for (let k = 0, at = w; k < N; k += 2, at += 2 * SIZE) { line[at] = s[k] * 0.25 + a; line[at + SIZE] = s[k + 1] * 0.25 + b; }
      outL[j] = (pl + wl) * 0.5; outL[j + 1] = wl;
      outR[j] = (pr + wr) * 0.5; outR[j + 1] = wr;
      pl = wl; pr = wr;
    }
    this.w = w;
    z.set([x1, x2, y1, y2, el, er, pl, pr]);
  }
}
