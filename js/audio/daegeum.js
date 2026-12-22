// 대금. 배음과 숨소리를 따로 만들고 청(갈대 속청)의 울림을 얹는다.
// 근거: 대금의 청 울림에 따른 음색 연구(윤지원·조희영 2006). 청은 7번째 배음 위쪽을 고르게 끌어올리고
// 두세 군데가 봉긋하게 솟으며, 숨소리 잡음은 바꾸지 않는다.
import { TAU, clamp, db, lut, mix } from './dsp.js';
import { Gesture } from './gesture.js';

const MAX = 40;
const hz = (m) => 440 * 2 ** ((m - 69) / 12);

// 청을 울리지 않은 음색의 배음(dB). 저취는 3배음이, 평취는 2배음이 도드라진다.
const LOW = [0, -20, -13, -21, -27, -32, -38, -46, -52, -58];
const MID = [0, -9, -17, -25, -33, -40, -47, -54, -60, -66];
const HIGH = [0, -17, -26, -33, -40, -46, -52, -58, -64, -70];

export class Daegeum {
  constructor(rate, rand = Math.random) {
    this.rate = rate;
    this.rand = rand;
    this.queue = [];
    this.hand = new Gesture();
    this.note = null;
    this.t = 0;
    this.pitch = 0;
    this.phase = 0;
    this.breath = 0;
    this.tone = 0;
    this.buzz = 0;
    this.air = 0;
    this.f = 0;
    this.drift = 0;
    this.rasp = 0;
    this.soft = new Float32Array(MAX + 1);
    this.reed = new Float32Array(MAX + 1);
    this.count = 0;
    this.shaped = 0;
    this.res = [0, 0, 0, 0, 0, 0];
    this.w1 = 0;
    this.w2 = 0;
    this.hp = 0;
    this.lp = 0;
  }

  // note = { at, m, breath: [초, 세기, ...], curve, vib, buzz, slur }. breath의 끝값이 0이면 숨을 거둔다.
  play(notes) { this.queue.push(...notes); this.queue.sort((a, b) => a.at - b.at); }

  // 지금 음을 자연스럽게 놓고 남은 악보를 버린다.
  release() {
    this.queue.length = 0;
    if (this.note) this.note = { ...this.note, breath: [this.t, this.breath, this.t + 0.35, 0] };
  }

  get busy() { return this.note !== null || this.queue.length > 0; }

  // 음높이에 따라 배음 표를 고친다. 떨림 정도로는 다시 계산하지 않는다.
  shape(m) {
    this.shaped = m;
    const f = hz(m);
    const n = Math.min(MAX, Math.floor(Math.min(9500, this.rate * 0.45) / f));
    this.count = n;
    const toMid = clamp((m - 66) / 5);
    const toHigh = clamp((m - 77) / 6);
    for (let k = 1; k <= MAX; k++) {
      const i = Math.min(k - 1, 9);
      const base = mix(mix(LOW[i], MID[i], toMid), HIGH[i], toHigh) - (k > 10 ? 7 * (k - 10) : 0);
      this.soft[k] = k <= n ? db(base) : 0;
      const fk = f * k;
      // 청이 만드는 고른 언덕. 4.1k, 6.6k 부근이 솟고 8k 위는 눌러 따갑지 않게 한다.
      const hill = 6 * Math.exp(-(((fk - 4000) / 900) ** 2)) + 5 * Math.exp(-(((fk - 6500) / 900) ** 2));
      const floor = lut([1200, -56, 2000, -37, 2800, -32, 5000, -33, 7000, -36, 9000, -45, 11500, -58], fk);
      this.reed[k] = k <= n && k >= 4 ? db(floor + hill) : 0;
    }
  }

  process(out, n, now) {
    const { rate, rand, queue } = this;
    while (queue.length && queue[0].at < now + n / rate) {
      const next = queue.shift();
      const fresh = this.breath < 0.02;
      if (this.note && next.slur) this.from = this.pitch; else this.from = null;
      this.note = next;
      this.t = 0;
      this.hand.set(next.curve || null, next.vib || null);
      if (fresh) { this.pitch = next.m; this.f = 0; }
      this.shape(next.m);
    }
    const { note, hand } = this;
    if (!note) return false;

    const dt = n / rate;
    this.t += dt;
    const { t } = this;
    // 운지가 바뀌는 데 걸리는 짧은 미끄러짐
    const base = this.from === null ? note.m : mix(this.from, note.m, 1 - Math.exp(-t / 0.022));
    this.pitch = base;
    let s = hand.at(t, dt, rand);
    const wave = hand.env * hand.wave;
    if (note.vib) s += note.vib.depth * 0.5 * wave;
    this.drift += 0.02 * (rand() - 0.5) - this.drift * 0.03; // 숨이 만드는 몇 센트의 흔들림
    const f = hz(base + s + this.drift);
    if (Math.abs(base - this.shaped) > 0.7) this.shape(base);

    // 숨의 세기가 음량, 밝기, 청의 떨림을 함께 움직인다.
    const goal = lut(note.breath, t);
    this.breath += (goal - this.breath) * (1 - Math.exp(-dt / (goal > this.breath ? 0.045 : 0.07)));
    const b = this.breath * (1 + 0.13 * wave);
    this.rasp += (rand() - 0.5 - this.rasp) * 0.35;
    const tone1 = b ** 1.5 * (1 + 0.5 * this.drift);
    const buzz1 = b ** 2.6 * (note.buzz ?? 0.6) * (1 + 0.35 * wave + 0.7 * this.rasp);
    const chiff = this.from === null ? Math.exp(-t / 0.05) : 0;
    const air1 = b ** 1.1 * (0.055 + 0.05 * chiff);

    const df = (f - (this.f || f)) / n;
    let fi = this.f || f;
    let { phase, tone, buzz, air, hp, lp, w1, w2 } = this;
    const dTone = (tone1 - tone) / n, dBuzz = (buzz1 - buzz) / n, dAir = (air1 - air) / n;
    const { soft, reed, count, res } = this;
    // 관 안에서 울린 숨소리: 처음 세 배음 자리의 공진기
    const c = [], r2 = [], g = [];
    for (let k = 0; k < 3; k++) {
      const r = Math.exp((-Math.PI * f * (k + 1)) / (rate * 9));
      c.push(2 * r * Math.cos((TAU * f * (k + 1)) / rate));
      r2.push(r * r);
      g.push((1 - r * r) * [9, 4, 2.5][k]);
    }
    const kh = 1 - Math.exp((-TAU * 1600) / rate);
    const kl = 1 - Math.exp((-TAU * 6500) / rate);

    for (let i = 0; i < n; i++) {
      fi += df;
      phase += (TAU * fi) / rate;
      tone += dTone; buzz += dBuzz; air += dAir;
      const s1 = Math.sin(phase);
      const c2 = 2 * Math.cos(phase);
      let a = 0, bb = s1, y1 = soft[1] * s1, y2 = 0;
      for (let k = 2; k <= count; k++) {
        const v = c2 * bb - a;
        a = bb; bb = v;
        y1 += soft[k] * v;
        y2 += reed[k] * v;
      }
      const w = rand() * 2 - 1;
      let q = 0;
      for (let k = 0, j = 0; k < 3; k++, j += 2) {
        const v = g[k] * (w - w2) + c[k] * res[j] - r2[k] * res[j + 1];
        res[j + 1] = res[j]; res[j] = v;
        q += v;
      }
      w2 = w1; w1 = w;
      hp += kh * (w - hp);
      lp += kl * (w - hp - lp);
      out[i] += tone * y1 + buzz * y2 + air * (q + 0.7 * lp) * (1 + 0.5 * s1);
    }
    this.phase = phase % TAU;
    this.f = f;
    this.tone = tone1; this.buzz = buzz1; this.air = air1;
    this.hp = hp; this.lp = lp;
    this.w1 = w1; this.w2 = w2;
    if (this.breath < 0.004 && goal === 0) { this.note = null; this.breath = 0; this.tone = this.buzz = this.air = 0; }
    return true;
  }
}
