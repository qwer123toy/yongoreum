// 가야금 몸통의 울림. 임펄스 응답으로 만들어 ConvolverNode에 건다.
import { rng, lut, db, addMode, biquad, filter, fade, scale } from './dsp.js';

// 산조가야금 완성품 몸통의 실측 공명 봉우리(노정욱 외 2002, 표 3). 600Hz 위는 오동 울림판의 모드 밀도로 채운다.
const BODY_PEAKS = [
  76.5, 80, 98, 113, 125, 137, 147, 164, 185, 205, 224, 240, 252, 271, 300, 312, 327, 361, 379, 392,
  413, 437, 457, 483, 499, 521, 542, 557,
];

export function bodyIR(rate) {
  const rand = rng(612);
  const n = Math.round(rate * 0.32);
  const out = [new Float32Array(n), new Float32Array(n)];
  const modes = [...BODY_PEAKS];
  for (let f = 590; f < 8000; f += 30 + 16 * rand() + f * 0.008) modes.push(f);
  for (const f of modes) {
    // 뜯은 소리의 실측 배음 크기에 맞춘 방사 곡선. 저음은 약하고 300~1500Hz가 앞에 선다.
    const gain = db(lut([
      76, -20, 116, -9, 180, -6, 250, -2, 450, 0, 1000, -2, 1500, -2.5, 2000, -2.5, 2500, -3, 3000, -5.5, 3500, -8.5, 4500, -11, 5500, -18, 8000, -30,
    ], f)) * (0.72 + 0.56 * rand());
    const q = lut([80, 11, 300, 18, 900, 24, 3000, 30, 8000, 34], f);
    const amp = (gain * f) / q; // 공진기의 최대 이득은 amp*Q/f에 비례한다
    // 낮은 모드는 위상을 모아 골이 깊게 파이지 않게 한다. 골이 깊으면 어떤 음만 죽는다.
    const ph = rand() * lut([80, 0.8, 700, 1.4, 2500, 6.283], f);
    // 두 마이크는 같은 모드를 조금 다른 세기와 위상으로 듣는다.
    for (const ch of out) {
      addMode(ch, rate, { f, t60: (2.2 * q) / f, amp: amp * (0.75 + 0.5 * rand()), phase: ph + (rand() - 0.5) * lut([80, 0.4, 600, 1.5, 3000, 4], f) });
    }
  }
  // 첫 0.4ms를 눌러 임펄스 응답이 0에서 출발하게 한다.
  for (const ch of out) fade(ch, rate, 0.0004, 0);
  for (const ch of out) { filter(ch, biquad('hp', rate, 60)); fade(ch, rate, 0, 0.09); }
  scale(0.00006, ...out);
  return out;
}
