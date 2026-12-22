// 치는 악기들: 장구, 북, 징, 편경, 편종. 부분음은 실측 논문의 값을 따랐다.
import { rng, db, mix, clamp, addPartial, biquad, filter, fade, toPeak, removeDc } from './dsp.js';
import { STRING_HZ } from './strings.js';

const buffer = (rate, sec, n = 1) => Array.from({ length: n }, () => new Float32Array(Math.round(rate * sec)));

// 채가 닿는 순간의 짧은 잡음
function tick(out, rate, rand, { at = 0, amp, fall, type = 'bp', f, q = 0.7 }) {
  const n = Math.round(rate * fall * 7);
  const x = new Float32Array(n);
  const r = Math.exp(-1 / (rate * fall));
  const up = Math.max(4, rate * 0.0004);
  for (let i = 0, e = 1; i < n; i++, e *= r) x[i] = (rand() * 2 - 1) * e * Math.min(1, i / up);
  filter(x, biquad(type, rate, f, q));
  toPeak(amp, x);
  const s = Math.round(at * rate);
  for (let i = 0; i < n && s + i < out.length; i++) out[s + i] += x[i];
}

// 팽팽해졌다 풀리는 가죽: 맞은 직후 음이 살짝 높다
const skin = (depth, tau) => (t) => 1 + depth * Math.exp(-t / tau);
const fall = (t60, rise = 0.0012) => (t) => (1 - Math.exp(-t / rise)) * 10 ** ((-3 * t) / t60);

// 장구 궁편(쿵). 손바닥으로 눌러 치는 산조 반주의 낮고 둥근 소리.
export function kung(rate, seed) {
  const rand = rng(300 + seed);
  const [x] = buffer(rate, 0.6);
  const f = 98 * (1 + 0.01 * (rand() - 0.5)); // 솔(G2) 언저리. 계면조의 으뜸음과 다투지 않는다
  const strike = 0.35 + 0.3 * rand(); // 가죽 어디를 쳤는가
  [[1, 0, 0.42], [1.59, -8, 0.24], [2.14, -11, 0.18], [2.3, -14, 0.17], [2.65, -15, 0.13], [2.92, -17, 0.12], [3.5, -20, 0.1], [4.06, -23, 0.08]].forEach(([r, g, t60], i) => {
    const amp = db(g) * (i ? mix(0.6, 1.3, Math.abs(Math.sin(i * 2.1 + strike * 5))) : 1);
    addPartial(x, rate, { f: f * r, amp, phase: 0.2 * i, dur: 0.58, bend: skin(0.15 / r ** 0.5, 0.032), env: fall(t60, 0.0022) });
  });
  // 조롱목을 지나 맞은편 채편이 따라 운다
  [[236, -19, 0.3], [355, -22, 0.24], [497, -28, 0.16]].forEach(([g, a, t60]) => {
    addPartial(x, rate, { f: g * (1 + 0.01 * (rand() - 0.5)), amp: db(a), phase: rand() * 6, dur: 0.6, bend: () => 1, env: fall(t60, 0.004) });
  });
  tick(x, rate, rand, { amp: 0.2, fall: 0.006, f: 520, q: 0.6 });
  removeDc(x);
  toPeak(0.9, x);
  return [fade(x, rate, 0, 0.12)];
}

// 장구 채편(덕). 대쪽 열채가 변죽을 때리는 마르고 높은 소리. soft는 채 끝을 가볍게 떨군 '따'.
export function deok(rate, seed, soft = false) {
  const rand = rng(400 + seed);
  const [x] = buffer(rate, 0.27);
  const edge = rand();
  [[236, -15, 0.16], [355, -5, 0.15], [497, -3, 0.12], [680, -4, 0.1], [840, -5, 0.085], [1035, -6, 0.075], [1240, -5, 0.066], [1490, -6, 0.058], [1790, -7, 0.05], [2180, -8, 0.044], [2650, -10, 0.038], [3240, -12, 0.032], [4050, -16, 0.027]].forEach(([f, g, t60], i) => {
    const amp = db(g + 5 * (Math.sin(i * 1.7 + edge * 6) - 0.2));
    addPartial(x, rate, { f: f * (1 + 0.015 * (rand() - 0.5)), amp, phase: rand() * 6.28, dur: 0.26, bend: skin(0.025, 0.012), env: fall(t60, 0.00035) });
  });
  tick(x, rate, rand, { amp: soft ? 0.35 : 1, fall: 0.0016, f: 3000, q: 0.5 });
  if (!soft) tick(x, rate, rand, { at: 0.0024 + 0.001 * rand(), amp: 0.3, fall: 0.0012, f: 4200, q: 0.6 });
  filter(x, biquad('lp', rate, soft ? 3400 : 7200, 0.6));
  filter(x, biquad('hp', rate, 170));
  removeDc(x);
  toPeak(0.8, x);
  return [fade(x, rate, 0, 0.08)];
}

// 큰북. 풍물북 실측 부분음의 간격을 두고 낮춰 좌고의 무게를 준다.
export function buk(rate, seed) {
  const rand = rng(500 + seed);
  const [x] = buffer(rate, 1.3);
  const f = 65.4;
  [[1, 0, 1.15], [1.6, -7, 0.62], [2.43, -10, 0.45], [2.6, -14, 0.4], [3.33, -14, 0.3], [4.3, -17, 0.22], [4.8, -20, 0.2], [5.65, -22, 0.16], [7.2, -26, 0.11]].forEach(([r, g, t60], i) => {
    addPartial(x, rate, { f: f * r * (1 + 0.01 * (rand() - 0.5)), amp: db(g) * mix(0.75, 1.25, rand()), phase: 0.15 * i, dur: 1.28, bend: skin(0.2 / r ** 0.6, 0.045), env: fall(t60, 0.002) });
  });
  tick(x, rate, rand, { amp: 0.34, fall: 0.005, f: 750, q: 0.5 });
  removeDc(x);
  toPeak(0.9, x);
  return [fade(x, rate, 0, 0.3)];
}

// 징. 기음과 정수배 배음이 소프닝으로 3% 낮게 시작해 서서히 제자리로 올라가고,
// 2~5배음 곁의 짧은 부분음이 초반 19Hz 맥놀이를, 3·4배음 곁의 쌍이 끝까지 남는 맥놀이를 만든다(조상진 2015).
export function jing(rate, hard) {
  const rand = rng(hard ? 71 : 70);
  const out = buffer(rate, 8.5, 2);
  const f0 = STRING_HZ[0];
  const depth = hard ? 0.031 : 0.017;
  const bend = (t) => 1 - depth * Math.exp(-t / 0.75);
  const still = () => 1;
  const add = (f, g, t60, rise, b) => {
    const ph = rand() * 6.28;
    const lean = 0.35 * (rand() - 0.5);
    out.forEach((ch, e) => addPartial(ch, rate, {
      f, amp: db(g) * (1 + (e ? lean : -lean)), phase: ph + e * 0.9 * (rand() - 0.5), dur: 8.4, bend: b, env: fall(t60, rise),
    }));
  };
  [[1, -5, 9.5], [2, 0, 8], [3, -2, 10], [4, -6, 7.5], [5, -9, 5.5], [6, -14, 4.2], [7, -16, 3.4], [8, -19, 2.8], [9, -21, 2.4], [10, -23, 2]].forEach(([h, g, t60]) => {
    add(f0 * h, g - (hard ? 0 : 1.1 * h), t60, 0.006 + 0.004 * h, bend);
  });
  [[2.105, -7, 1.5], [3.079, -7, 1.4], [4.035, -11, 1.2], [5.018, -14, 1.1]].forEach(([r, g, t60]) => add(f0 * r, g - (hard ? 0 : 5), t60, 0.012, still));
  [[2.965, -9, 8.5], [3.58, -16, 6.5], [3.65, -17, 6.5]].forEach(([r, g, t60]) => add(f0 * r, g, t60, 0.05, still));
  // 높은 쪽 모드들은 낮은 쪽의 힘을 받아 뒤늦게 피어난다.
  for (let f = 640; f < (hard ? 5200 : 2600); f *= 1.028 + 0.022 * rand()) {
    const u = Math.log2(f / 640);
    add(f, -21 - 5.2 * u - (hard ? 0 : 5 * u + 4) + 7 * (rand() - 0.5), mix(2.6, 0.9, clamp(u / 3)), 0.03 + 0.09 * rand() + 0.05 * u, still);
  }
  for (const ch of out) {
    tick(ch, rate, rand, { amp: hard ? 0.35 : 0.12, fall: 0.012, type: 'lp', f: 420 });
    removeDc(filter(ch, biquad('hp', rate, 60)));
    fade(ch, rate, 0.002, 2);
  }
  toPeak(0.9, ...out);
  return out;
}

// 편경. ㄱ자 돌은 4도 간격의 쌍으로 우는데 쌍의 위쪽이 더 커서 그것이 음이름이 된다(안재현·R. Dudas 2015).
export function stone(rate, i) {
  const rand = rng(900 + i);
  const f = STRING_HZ[i] * 2;
  const k = clamp(Math.log2(f / 233) / 2.6);
  const [x] = buffer(rate, 3.2);
  const ring = mix(3.2, 1.7, k);
  [[0.75, -17, 0.45], [1, 0, 1], [1.003, -12, 0.9], [1.655, -17, 0.5], [1.985, -9, 0.42], [3, -15, 0.26], [3.345, -18, 0.22], [4.6, -23, 0.13], [4.83, -24, 0.12]].forEach(([r, g, t]) => {
    if (f * r < 11000) addPartial(x, rate, { f: f * r, amp: db(g), phase: rand() * 6.28, dur: 3.15, bend: () => 1, env: fall(ring * t, 0.0006) });
  });
  tick(x, rate, rand, { amp: 0.16, fall: 0.0016, f: Math.min(6000, f * 4), q: 0.6 });
  tick(x, rate, rand, { amp: 0.1, fall: 0.006, f: 1300, q: 2 });
  removeDc(x);
  toPeak(0.8, x);
  return [fade(x, rate, 0, 0.5)];
}

// 편종. 타원 단면이라 모드마다 살짝 갈라진 쌍이 생겨 천천히 일렁인다.
export function bronze(rate, i) {
  const rand = rng(960 + i);
  const f = STRING_HZ[i] * 2;
  const [x] = buffer(rate, 5);
  [[0.5, -13, 5.2], [1, 0, 4.6], [1.0021, -7, 4.4], [1.99, -11, 2.6], [1.996, -14, 2.5], [2.42, -17, 1.8], [3.02, -16, 1.5], [4.11, -20, 1], [5.42, -25, 0.6]].forEach(([r, g, t60]) => {
    if (f * r < 9000) addPartial(x, rate, { f: f * r, amp: db(g), phase: rand() * 6.28, dur: 4.95, bend: () => 1, env: fall(t60, 0.0015) });
  });
  tick(x, rate, rand, { amp: 0.12, fall: 0.004, f: 1900, q: 0.8 });
  removeDc(x);
  toPeak(0.8, x);
  return [fade(x, rate, 0, 1)];
}

// 박. 여섯 조각 나무쪽이 한꺼번에 접히며 내는 '딱'. 궁중음악은 이 한 번으로 시작한다.
export function bak(rate) {
  const rand = rng(990);
  const [x] = buffer(rate, 0.5);
  for (let k = 0, at = 0; k < 6; k++, at += 0.0016 + 0.0022 * rand()) {
    [820, 1370, 2140, 3150, 4480].forEach((f, i) => {
      addPartial(x, rate, { f: f * (1 + 0.05 * (rand() - 0.5)), amp: (0.35 + 0.2 * k) * db(-3.5 * i), phase: rand() * 6.28, at, dur: 0.3, bend: () => 1, env: fall(0.11 / (1 + 0.5 * i), 0.0002) });
    });
  }
  removeDc(filter(x, biquad('lp', rate, 6500)));
  toPeak(0.8, x);
  return [fade(x, rate, 0, 0.1)];
}

// 아주 낮고 부드러운 두 번의 고동. 심수(안타레스)의 심장.
export function heart(rate) {
  const [x] = buffer(rate, 1.1);
  for (const [at, g, f] of [[0, 1, 52], [0.27, 0.68, 58]]) {
    addPartial(x, rate, { f, amp: g, at, dur: 0.75, bend: skin(0.35, 0.03), env: fall(0.5, 0.012) });
    addPartial(x, rate, { f: f * 2.1, amp: g * 0.22, at, dur: 0.4, bend: skin(0.2, 0.03), env: fall(0.24, 0.008) });
  }
  removeDc(x);
  toPeak(0.85, x);
  return [fade(x, rate, 0, 0.15)];
}
