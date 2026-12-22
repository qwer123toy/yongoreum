// 물, 바람, 비, 천둥과 용. 반복 음원은 모두 길이 전체가 한 주기라 이음매가 없다.
import {
  TAU, rng, db, lut, mix, clamp, smooth, spectrumPair, addMode, addPartial, biquad, filter, fade, toPeak, toRms, removeDc,
} from './dsp.js';
import { STRING_HZ } from './strings.js';

export const loopSize = (rate) => 2 ** Math.round(Math.log2(rate * 11));
const buffer = (rate, sec, n = 1) => Array.from({ length: n }, () => new Float32Array(Math.round(rate * sec)));

// 옥타브 단위의 꺾은선으로 그린 잡음 스펙트럼
function noise(size, rate, curve, rand) {
  const mag = new Float64Array(size / 2);
  for (let k = 1; k < mag.length; k++) {
    const f = (k * rate) / size;
    if (f > curve[curve.length - 2]) break;
    mag[k] = db(lut(curve, f)) / Math.sqrt(f);
  }
  return spectrumPair(mag, rand);
}

// 느리게 출렁이는 주기 곡선. 반복 길이 안에서 정수 번 도는 사인만 더한다.
function sway(size, rand, slow, fast, terms = 7) {
  const parts = Array.from({ length: terms }, () => [Math.round(mix(slow, fast, rand())), rand() * TAU, 0.5 + rand()]);
  const norm = 1 / Math.sqrt(parts.reduce((s, p) => s + p[2] ** 2 / 2, 0));
  return (i) => {
    let s = 0;
    for (const [n, ph, a] of parts) s += a * Math.sin((TAU * n * i) / size + ph);
    return s * norm;
  };
}

// 곡선을 128샘플마다 계산해 이어 곱한다.
function shape(x, fn) {
  const n = x.length;
  let g = fn(0);
  for (let i = 0; i < n; i += 128) {
    const next = fn((i + 128) % n);
    const d = (next - g) / 128;
    for (let j = i; j < i + 128 && j < n; j++) { x[j] *= g; g += d; }
    g = next;
  }
  return x;
}

// 물방울 하나: 공기 방울이 물속에서 울리며 음이 올라간다. 끝을 넘으면 앞으로 돌아와 이어진다.
function bubble(out, rate, { at, f, rise, t60, amp }) {
  const n = Math.round(t60 * 1.2 * rate);
  const r = 10 ** (-3 / (t60 * rate));
  const up = Math.max(8, 0.0012 * rate);
  let ph = 0, e = amp, i = Math.floor(at * rate) % out.length;
  for (let k = 0; k < n; k++) {
    ph += (TAU * f * (1 + (rise * k) / n)) / rate;
    out[i] += Math.sin(ph) * e * (k < up ? k / up : 1);
    e *= r;
    if (++i === out.length) i = 0;
  }
}

// 먼 물소리. 어둠 속에서 돌 틈으로 졸졸 흐른다.
export function stream(rate) {
  const rand = rng(11);
  const size = loopSize(rate);
  const sec = size / rate;
  const [a, b] = noise(size, rate, [60, -30, 180, -14, 420, -10, 900, -13, 1800, -22, 4000, -40], rand);
  toRms(0.012, a, b);
  const pulse = sway(size, rand, 3, 14);
  for (const ch of [a, b]) {
    shape(ch, (i) => 1 + 0.16 * pulse(i));
    for (let k = 0; k < sec * 62; k++) {
      const at = rand() * sec;
      if (rand() > 0.6 + 0.25 * pulse(at * rate)) continue;
      const f = 330 * 2 ** (2.4 * rand() ** 1.3);
      bubble(ch, rate, { at, f, rise: 0.06 + 0.4 * rand() ** 2, t60: mix(0.075, 0.02, rand()), amp: 0.1 * rand() ** 3 * (400 / f) ** 0.4 });
    }
  }
  toRms(0.06, a, b);
  return [a, b];
}

// 물속. 낮게 웅웅거리고 이따금 물살이 지나간다.
export function under(rate) {
  const rand = rng(12);
  const size = loopSize(rate);
  const low = noise(size, rate, [28, -20, 50, -2, 95, 0, 170, -8, 320, -22, 700, -44], rand);
  const mid = noise(size, rate, [120, -24, 230, -3, 400, 0, 620, -9, 1100, -30], rand);
  const heave = sway(size, rand, 1, 5);
  low.forEach((ch, e) => {
    shape(ch, (i) => 1 + 0.3 * heave((i + e * size * 0.04) % size));
    const sweep = sway(size, rand, 1, 6);
    toRms(0.05, ch);
    toRms(0.022, mid[e]);
    shape(mid[e], (i) => clamp(0.7 + 0.8 * sweep(i), 0, 2.4) ** 1.4);
    for (let i = 0; i < size; i++) ch[i] += mid[e][i];
  });
  toRms(0.07, ...low);
  return low;
}

// 폭포. 대역마다 다른 빠르기로 출렁여 뭉개진 잡음이 아니라 떨어지는 물덩이로 들린다.
export function falls(rate) {
  const rand = rng(13);
  const size = loopSize(rate);
  const out = buffer(1, size, 2);
  const bands = [
    [[25, -30, 45, -4, 80, 0, 130, -20, 200, -50], 0.2, 2, 14, 0.4],
    [[80, -40, 150, -4, 260, 0, 420, -14, 700, -50], 0.26, 8, 34, 0.36],
    [[260, -40, 450, -3, 800, 0, 1300, -10, 2300, -50], 0.24, 16, 60, 0.32],
    [[900, -40, 1500, -3, 2600, 0, 4200, -8, 7500, -40, 12000, -60], 0.105, 30, 110, 0.3],
    [[3000, -40, 5000, -2, 8000, -2, 12000, -12, 16000, -40], 0.034, 40, 160, 0.25],
  ];
  for (const [curve, level, slow, fast, depth] of bands) {
    const pair = noise(size, rate, curve, rand);
    toRms(level, ...pair);
    pair.forEach((ch, e) => {
      const g = sway(size, rand, slow, fast);
      shape(ch, (i) => clamp(1 + depth * g(i), 0.15, 2.5));
      for (let i = 0; i < size; i++) out[e][i] += ch[i];
    });
  }
  toRms(0.1, ...out);
  return out;
}

// 비. 잎과 물 위에 떨어지는 방울을 하나하나 놓고 먼 빗소리를 깐다.
export function rain(rate) {
  const rand = rng(14);
  const size = loopSize(rate);
  const sec = size / rate;
  const out = noise(size, rate, [500, -34, 1200, -12, 2600, -4, 5200, 0, 8500, -3, 12500, -14, 16000, -30], rand);
  toRms(0.03, ...out);
  for (const ch of out) {
    for (let k = 0; k < sec * 700; k++) {
      const f = 1700 * 2 ** (2 * rand());
      addMode(ch, rate, { f, t60: mix(0.004, 0.012, rand()), amp: 0.2 * rand() ** 4, phase: rand() * TAU, at: rand() * sec, wrap: true });
    }
    for (let k = 0; k < sec * 26; k++) {
      bubble(ch, rate, { at: rand() * sec, f: mix(700, 2100, rand()), rise: 0.3 * rand(), t60: 0.03, amp: 0.09 * rand() ** 3 });
    }
  }
  toRms(0.07, ...out);
  return out;
}

// 잡음을 떠도는 공명으로 거른다. 상태 변수 필터를 두 바퀴 돌려 이음매를 없앤다.
function roam(x, rate, freq, q) {
  let lo = 0, bp = 0;
  const n = x.length;
  const y = new Float32Array(n);
  for (let pass = 0; pass < 2; pass++) {
    let g = 0, k = 0;
    for (let i = 0; i < n; i++) {
      if ((i & 63) === 0) { g = Math.tan((Math.PI * freq(i)) / rate); k = 1 / q; }
      const hp = (x[i] - (k + g) * bp - lo) / (1 + g * (g + k));
      const v1 = g * hp + bp;
      const v2 = g * v1 + lo;
      bp = g * hp + v1; lo = g * v1 + v2;
      if (pass) y[i] = v1 * k;
    }
  }
  return y;
}

// 바람. gale이면 휘몰아치는 폭풍, 아니면 구름 위를 스치는 높은 바람.
export function wind(rate, gale) {
  const rand = rng(gale ? 15 : 16);
  const size = loopSize(rate);
  const src = noise(size, rate, [60, -6, 200, 0, 900, 0, 3000, -5, 9000, -16], rand);
  const gust = gale ? sway(size, rand, 2, 9) : sway(size, rand, 1, 4);
  const out = src.map((x, e) => {
    const lag = (i) => (i + e * size * 0.02) % size;
    const own = sway(size, rand, 2, 12);
    const f = (i) => (gale ? 330 : 700) * 2 ** ((gale ? 0.55 : 0.3) * gust(lag(i)) + 0.16 * own(i));
    const body = roam(x, rate, f, gale ? 1.6 : 1.3);
    const edge = roam(x, rate, (i) => f(i) * (gale ? 2.6 : 2.1), gale ? 7 : 6);
    for (let i = 0; i < size; i++) body[i] += edge[i] * (gale ? 0.75 : 0.45);
    return shape(body, (i) => clamp(0.9 + (gale ? 0.34 : 0.17) * gust(lag(i)) + 0.1 * own(i), 0.3, 2.2) ** 1.5);
  });
  toRms(0.08, ...out);
  return out;
}

// 용오름. 물기둥이 도는 만큼 좌우로 돌고 가까워질 때마다 으르렁거린다.
export function spout(rate) {
  const rand = rng(17);
  const size = loopSize(rate);
  const turns = Math.round((size / rate) * 0.92);
  const low = noise(size, rate, [24, -12, 48, 0, 95, -2, 190, -9, 380, -22, 900, -44], rand);
  const mid = noise(size, rate, [150, -14, 400, 0, 1200, -4, 3500, -14, 8000, -34], rand);
  const swell = sway(size, rand, 1, 5);
  const out = low.map((ch, e) => {
    const near = (i) => 0.5 + 0.5 * Math.cos((TAU * turns * i) / size - (e ? 1 : -1) * 1.25);
    const moan = roam(mid[e], rate, (i) => 240 * 2 ** (0.9 * near(i) + 0.25 * swell(i)), 3.2);
    toRms(0.06, ch); toRms(0.05, moan);
    shape(ch, (i) => 0.55 + 0.6 * near(i) + 0.12 * swell(i));
    shape(moan, (i) => (0.25 + 0.9 * near(i)) ** 1.6 * (1 + 0.3 * swell(i)));
    for (let i = 0; i < size; i++) ch[i] += moan[i];
    return ch;
  });
  toRms(0.09, ...out);
  return out;
}

// 여러 사람이 함께 긋는 듯한 지속음(PADsynth). 배음 하나하나가 가우스 모양으로 번져 저절로 합주가 된다.
function pad(rate, seed, notes, { width, tilt, top, body }) {
  const rand = rng(seed);
  const size = loopSize(rate);
  const mag = new Float64Array(size / 2);
  for (const [f0, g] of notes) {
    for (let h = 1; h * f0 < top; h++) {
      const f = f0 * h;
      const bw = f0 * (2 ** (width / 1200) - 1) * h ** 0.85;
      const a = db(g + lut(body, f)) / h ** tilt / Math.sqrt(bw);
      const k0 = (f * size) / rate, s = (bw * size) / rate;
      for (let k = Math.max(1, Math.floor(k0 - 4 * s)); k <= k0 + 4 * s; k++) mag[k] += a * Math.exp(-0.5 * ((k - k0) / s) ** 2);
    }
  }
  const out = spectrumPair(mag, rand);
  toRms(0.1, ...out);
  return out;
}

const [Bb2, Eb3, F3, Bb3, C4, Eb4, F4, G4, , C5] = STRING_HZ;
// 아쟁을 여리게 긋는 듯한 바닥음. 계면조의 도와 솔.
export const drone = (rate) => pad(rate, 21, [[C4 / 4, 0], [G4 / 4, -3], [C4 / 2, -4], [G4 / 2, -11], [C4, -20]], {
  width: 26, tilt: 1.25, top: 2600, body: [60, 0, 220, 0, 500, -3, 900, -8, 2600, -26],
});
// 구름과 병풍 뒤에 깔리는 밝은 숨
export const cloud = (rate) => pad(rate, 22, [[Eb3 / 2, -8], [Bb2, -4], [Eb3, 0], [F3, -9], [Bb3, -2], [C4, -10], [Eb4, -6], [G4, -11], [Bb3 * 2, -15]], {
  width: 34, tilt: 1.7, top: 3200, body: [70, -4, 200, 0, 700, -2, 1600, -8, 3200, -20],
});
// 별자리. 시♭-파-도-솔로 쌓은 5도의 기둥이라 조성이 없다.
export const stars = (rate) => pad(rate, 23, [[Bb2 / 2, -5], [Bb2, -7], [F3, -3], [C4, -4], [G4, -8], [C5, -16], [F4 * 2, -18], [G4 * 2, -19]], {
  width: 20, tilt: 2.1, top: 3000, body: [55, 0, 300, 0, 900, -2, 3000, -12],
});

// 번개 줄기. 구불구불한 길을 잘게 나누고 토막마다 소리가 닿는 시각과 크기, 충격파의 길이를 구한다.
function bolt(rand) {
  const parts = [];
  let x = 190, y = 60, h = 0, dx = 0, dy = 0;
  const near = Math.hypot(x, y);
  while (h < 2600) {
    dx = dx * 0.86 + 11 * (rand() - 0.5);
    dy = dy * 0.86 + 11 * (rand() - 0.5);
    x += dx + 0.25; y += dy; h += 5 + 5 * rand();
    const r = Math.hypot(x, y, h);
    parts.push({
      at: ((r - near) / 340) * 0.72 + 0.004,
      side: clamp(0.5 + (0.5 * x) / r + 0.25 * (rand() - 0.5)),
      amp: (near / r) ** 1.15 * (0.25 + rand() ** 2),
      len: mix(0.0022, 0.011, clamp(r / 1500)) * (0.7 + 0.6 * rand()),
    });
  }
  return parts;
}

// 토막마다 N자 모양 충격파를 하나씩 놓는다.
function claps(out, rate, parts, stretch, dying) {
  for (const { at, side, amp, len } of parts) {
    const s = Math.round(at * rate), n = Math.round(len * stretch * rate);
    out.forEach((ch, e) => {
      const g = amp * Math.sqrt(e ? side : 1 - side) * Math.exp(-at / dying);
      for (let i = 0; i < n && s + i < ch.length; i++) {
        const u = i / n;
        ch[s + i] += g * (1 - 2 * u) * Math.min(1, u * 14, (1 - u) * 14);
      }
    });
  }
}

// 가까운 천둥의 찢는 소리
export function crack(rate, seed) {
  const out = buffer(rate, 1.6, 2);
  claps(out, rate, bolt(rng(600 + seed)), 1, 0.22);
  for (const ch of out) { filter(ch, biquad('hp', rate, 90)); fade(ch, rate, 0, 0.5); }
  toPeak(0.9, ...out);
  return out;
}

// 멀리 구르는 천둥
export function rumble(rate, seed) {
  const rand = rng(610 + seed);
  const out = buffer(rate, 7.5, 2);
  claps(out, rate, bolt(rng(600 + seed)), 2.6, 1e9);
  for (const ch of out) {
    for (const [d, g] of [[0.31, 0.5], [0.74, 0.42], [1.27, 0.34], [1.93, 0.24]]) { // 골짜기를 도는 메아리
      const s = Math.round(d * rate * (0.95 + 0.1 * rand()));
      for (let i = ch.length - 1; i >= s; i--) ch[i] += g * ch[i - s];
    }
    removeDc(filter(filter(ch, biquad('lp', rate, 260, 0.6)), biquad('hp', rate, 26)));
    for (let i = 0; i < ch.length; i++) ch[i] *= Math.exp(-i / (rate * 2.1));
    fade(ch, rate, 0.002, 1.8);
  }
  toPeak(0.9, ...out);
  return out;
}

// 물보라
export function splash(rate, seed) {
  const rand = rng(620 + seed);
  const out = buffer(rate, 2.4, 2);
  out.forEach((ch) => {
    addPartial(ch, rate, { f: 74, amp: 0.75, dur: 0.5, bend: (t) => 1 + 0.9 * Math.exp(-t / 0.03), env: (t) => (1 - Math.exp(-t / 0.004)) * Math.exp(-t / 0.075) });
    const body = new Float32Array(ch.length);
    const spray = new Float32Array(ch.length);
    for (let i = 0; i < ch.length; i++) {
      const t = i / rate;
      body[i] = (rand() * 2 - 1) * (1 - Math.exp(-t / 0.006)) * Math.exp(-t / 0.11);
      spray[i] = (rand() * 2 - 1) * (1 - Math.exp(-t / 0.03)) * (Math.exp(-t / 0.2) + 0.12 * Math.exp(-t / 0.7));
    }
    filter(filter(body, biquad('lp', rate, 900, 0.6)), biquad('hp', rate, 120));
    filter(filter(spray, biquad('bp', rate, 3400, 0.5)), biquad('lp', rate, 7500));
    for (let i = 0; i < ch.length; i++) ch[i] += 1.5 * body[i] + 0.42 * spray[i];
    for (let k = 0; k < 120; k++) {
      const at = 0.05 - 0.42 * Math.log(1 - 0.97 * rand());
      const f = 260 * 2 ** (2.6 * rand());
      bubble(ch, rate, { at: Math.min(at, 2.1), f, rise: 0.15 + 0.7 * rand(), t60: mix(0.03, 0.11, rand()), amp: 0.16 * rand() ** 2 * Math.exp(-at / 0.9) });
    }
    removeDc(ch);
    fade(ch, rate, 0, 0.35);
  });
  toPeak(0.85, ...out);
  return out;
}

// 물속에서 올라오는 공기 방울 한 무리
export function bubbles(rate, seed) {
  const rand = rng(640 + seed);
  const [x] = buffer(rate, 1.5);
  let at = 0.01, f = mix(230, 420, rand());
  for (let k = 0, n = 3 + Math.floor(rand() * 6); k < n && at < 1.2; k++) {
    bubble(x, rate, { at, f, rise: 0.35 + 0.6 * rand(), t60: mix(0.16, 0.07, k / n), amp: 0.5 + 0.5 * rand() });
    at += 0.035 + 0.13 * rand();
    f *= 1.02 + 0.2 * rand();
  }
  removeDc(x);
  toPeak(0.8, x);
  return [fade(x, rate, 0, 0.1)];
}

// 동굴에 떨어지는 물방울 하나
export function drop(rate, seed) {
  const rand = rng(660 + seed);
  const [x] = buffer(rate, 0.35);
  const f = [932, 1047, 1244][seed % 3];
  bubble(x, rate, { at: 0.001, f: f * 0.8, rise: 0.05, t60: 0.02, amp: 0.4 });
  bubble(x, rate, { at: 0.022 + 0.01 * rand(), f, rise: 0.24, t60: 0.13, amp: 1 });
  removeDc(x);
  toPeak(0.8, x);
  return [fade(x, rate, 0, 0.05)];
}

// 자개 조각 하나의 울림. 절반은 5음음계 위에 놓아 음악과 부딪치지 않게 한다.
const NOTES = [Bb3, C4, Eb4, F4, G4];
function shard(out, rate, rand, { at, amp, low = 1900, high = 8200, long = 0.3 }) {
  let f = low * (high / low) ** rand();
  if (rand() < 0.55) {
    const n = NOTES[Math.floor(rand() * NOTES.length)];
    f = n * 2 ** Math.round(Math.log2(f / n));
  }
  const pan = rand();
  const t60 = long * (0.25 + 0.9 * rand()) * (3000 / f) ** 0.5;
  for (const [r, g, d] of [[1, 1, 1], [2.31 + 0.1 * rand(), 0.42, 0.55], [3.86 + 0.2 * rand(), 0.2, 0.35]]) {
    if (f * r > 14000) break;
    const phase = rand() * TAU;
    out.forEach((ch, e) => addMode(ch, rate, { f: f * r, t60: t60 * d, amp: amp * g * Math.sqrt(e ? pan : 1 - pan), phase, at }));
  }
}

// 자개가 바깥으로 터져 흩어진다. 바닥에는 낮은 북.
export function burst(rate, seed) {
  const rand = rng(680 + seed);
  const out = buffer(rate, 4, 2);
  for (let k = 0; k < 300; k++) {
    const late = -0.42 * Math.log(1 - 0.985 * rand());
    shard(out, rate, rand, { at: 0.006 + Math.min(late * late * 1.4 + late * 0.35, 3.3), amp: 0.24 * (0.2 + rand() ** 2) * Math.exp(-late / 0.8), long: mix(0.14, 0.5, rand()) });
  }
  for (const ch of out) {
    const x = new Float32Array(Math.round(rate * 0.5));
    for (let i = 0; i < x.length; i++) x[i] = (rand() * 2 - 1) * Math.exp(-i / (rate * 0.035)) * Math.min(1, i / (rate * 0.0015));
    filter(filter(x, biquad('hp', rate, 2300)), biquad('lp', rate, 9000));
    for (let i = 0; i < x.length; i++) ch[i] += 0.32 * x[i];
    addPartial(ch, rate, { f: 58.3, amp: 0.8, dur: 1.6, bend: (t) => 1 + 0.7 * Math.exp(-t / 0.04), env: (t) => (1 - Math.exp(-t / 0.003)) * Math.exp(-t / 0.24) });
    addPartial(ch, rate, { f: 98, amp: 0.3, dur: 0.8, bend: (t) => 1 + 0.4 * Math.exp(-t / 0.03), env: (t) => (1 - Math.exp(-t / 0.003)) * Math.exp(-t / 0.11) });
    removeDc(ch);
    fade(ch, rate, 0, 0.6);
  }
  toPeak(0.9, ...out);
  return out;
}

// 조각들이 내려앉으며 부딪는 잔소리
export function shimmer(rate, seed) {
  const rand = rng(700 + seed);
  const out = buffer(rate, 2.6, 2);
  for (let k = 0; k < 58; k++) {
    const at = 0.01 + 1.9 * rand() ** 1.7;
    shard(out, rate, rand, { at, amp: 0.2 * (0.15 + rand() ** 2) * (1 - at / 2.4), low: 2300, high: 8800, long: 0.32 });
  }
  for (const ch of out) { removeDc(ch); fade(ch, rate, 0.0005, 0.5); }
  toPeak(0.7, ...out);
  return out;
}

// 용의 노여움. 몸통이 긴 짐승의 성대(40~60Hz, 두 번에 한 번 어긋나는 떨림)를 낮은 포먼트에 통과시키고
// 징의 배음이 뒤에서 부풀어 오른다.
export function roar(rate) {
  const rand = rng(720);
  const sec = 5.4;
  const out = buffer(rate, sec, 2);
  const n = out[0].length;
  const src = new Float32Array(n);
  const pitch = [0, 37, 0.45, 60, 1.5, 55, 2.3, 61, 3.4, 45, 4.4, 34, sec, 28];
  // 목을 긁으며 일어나 1.2초에 터지고, 분이 풀리듯 길게 가라앉는다.
  const force = (t) => (0.45 * smooth(0, 0.18, t) + 0.55 * smooth(0.35, 1.2, t)) * (1 - smooth(2.6, 5, t)) * (0.86 + 0.14 * Math.sin(t * 6.1 + Math.sin(t * 2.3)));
  for (let i = 0, ph = 0, odd = 0, wob = 1, hiss = 0; i < n; i++) {
    const t = i / rate;
    ph += (lut(pitch, t) * wob) / rate;
    if (ph >= 1) { ph -= 1; odd ^= 1; wob = 1 + 0.1 * (rand() - 0.5); }
    const open = ph < 0.62 ? Math.sin((Math.PI * ph) / 0.62) ** 2 * (1 - 0.6 * (ph / 0.62)) : 0;
    hiss += 0.35 * (rand() * 2 - 1 - hiss);
    src[i] = ((odd ? 0.5 : 1) * open + 0.55 * open * hiss + 0.05 * hiss) * force(t);
  }
  removeDc(src);
  out.forEach((ch, e) => {
    const lean = e ? 1.025 : 0.975;
    for (const [track, q, g] of [
      [[0, 120, 0.5, 215, 1.6, 250, 3.2, 170, sec, 110], 3, 1],
      [[0, 330, 0.5, 520, 1.6, 590, 3.2, 420, sec, 300], 5, 0.75],
      [[0, 800, 0.6, 1150, 1.8, 1240, 3.2, 950, sec, 760], 7, 0.36],
      [[0, 1700, 0.7, 2150, 1.8, 2250, sec, 1600], 8, 0.15],
    ]) {
      const y = roam(src, rate, (i) => lut(track, i / rate) * lean, q);
      for (let i = 0; i < n; i++) ch[i] += y[i] * g * q;
    }
    toPeak(1, ch);
    for (let i = 0; i < n; i++) ch[i] = Math.tanh(ch[i] * 2.2) * 0.62;
    // 뒤에서 피어나는 징
    [2, 3, 4, 5.02, 6.03, 7.4, 8.9, 10.7, 13.1].forEach((r, k) => {
      addPartial(ch, rate, {
        f: 58.27 * r, amp: 0.27 / (1 + 0.36 * k), phase: rand() * TAU, dur: sec - 0.02,
        bend: (t) => 0.95 + 0.05 * smooth(0, 1.8, t), env: (t) => smooth(0.05, 1.1 + 0.08 * k, t) * Math.exp(-Math.max(0, t - 1.2) / mix(1.6, 0.7, k / 8)),
      });
    });
    addPartial(ch, rate, { f: 1, amp: 0.2, dur: sec - 0.02, bend: (t) => lut(pitch, t) * 0.75, env: (t) => force(t) * 0.9 });
    filter(filter(ch, biquad('hp', rate, 34)), biquad('peak', rate, 420, 0.7, 4));
    fade(ch, rate, 0.004, 1);
  });
  toPeak(0.9, ...out);
  return out;
}
