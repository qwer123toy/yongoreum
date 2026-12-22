// 산조가야금 12현의 물리 모델(디지털 도파관).
// 음색 근거: 산조가야금 단위음 역필터링(조상진·정의필 2004)의 루프 필터, 서울대 측정(노정욱 외 2002)의
// "배음이 적고 빨리 사라지는 어둡고 우아한 음색". 조율은 실제 악기와 음정 간격이 같고 전체를 5도 올렸다.
import { TAU, clamp, db, mix } from './dsp.js';
import { Gesture } from './gesture.js';

export const MIDI = [46, 51, 53, 58, 60, 63, 65, 67, 70, 72, 75, 77];
export const STRING_HZ = MIDI.map((m) => 440 * 2 ** ((m - 69) / 12));

// 몸통 공명 때문에 줄마다 달라지는 음량을 맞추는 값(dB). bodyIR을 통과시켜 K가중 음량으로 잰 결과다.
const TRIM = [5, -2.4, 0, 0.5, 0, -1.5, 2.5, 3, 2.7, 4.5, 6.5, 1.5];

const SIZE = 2048;
const MASK = SIZE - 1;

// 1차 저역 필터 H = (1+a)/(1+a z^-1)의 크기와 위상 지연
const mag = (a, w) => (1 + a) / Math.sqrt(1 + 2 * a * Math.cos(w) + a * a);
const lag = (a, w) => Math.atan2(-a * Math.sin(w), 1 + a * Math.cos(w)) / w;

class SilkString {
  constructor(rate, i) {
    const f = STRING_HZ[i];
    const k = i / 11;
    this.rate = rate;
    this.f = f;
    // 기음과 2kHz의 잔향 시간을 정해 두고 루프 필터를 거꾸로 푼다.
    const t0 = mix(5.4, 2.1, k ** 0.8);
    const tHigh = mix(0.17, 0.29, k);
    const w0 = (TAU * f) / rate;
    const wh = (TAU * 2000) / rate;
    const want = (60 / tHigh - 60 / t0) / (20 * f);
    let lo = -0.97, hi = -1e-4;
    for (let n = 0; n < 40; n++) {
      const a = (lo + hi) / 2;
      if (Math.log10(mag(a, w0) / mag(a, wh)) > want) lo = a; else hi = a;
    }
    this.a = (lo + hi) / 2;
    // 줄은 두 방향으로 떤다. 울림판에 수직인 쪽은 빨리, 나란한 쪽은 천천히 잦아든다.
    this.gA = Math.min(0.9999, 10 ** (-3 / (t0 * 0.28 * f)) / mag(this.a, w0));
    this.gB = Math.min(0.9999, 10 ** (-3 / (t0 * f)) / mag(this.a * 0.99, w0));
    this.beta = mix(0.07, 0.165, k); // 현침에서 뜯는 자리까지의 비율
    this.level = (0.62 * db(TRIM[i])) / (Math.sin(Math.PI * this.beta) * mix(1, 0.8, k));
    const pan = mix(-0.32, 0.32, k);
    this.gl = Math.cos(((pan + 1) * Math.PI) / 4);
    this.gr = Math.sin(((pan + 1) * Math.PI) / 4);
    this.gateK = 1 - Math.exp(-1 / (rate * 0.0009));
    this.A = new Float32Array(SIZE);
    this.B = new Float32Array(SIZE);
    this.w = 0;
    this.ya = 0;
    this.yb = 0;
    this.hand = new Gesture();
    this.live = false;
    this.next = null;
    this.t = 0;
    this.D = 0;
    this.ex = -1;
    this.dampT = 0;
    this.gate = 1;
    this.quiet = 0;
  }

  pluck({ v = 0.7, nail = 0, harm = 1, curve = null, vib = null }, rand) {
    const { rate } = this;
    this.t = 0;
    this.hand.set(curve, vib);
    this.glide = 0.1 * v * v; // 세게 뜯으면 장력이 올라 음이 살짝 높게 시작한다
    this.period = rate / (this.f * 2 ** ((curve ? curve[1] : 0) / 12));
    this.harm = harm;
    this.ex = 0;
    this.exEnd = this.period + rate * 0.02;
    const soft = 2300 * 2 ** (1.5 * v) * (1 + 0.7 * nail);
    this.k = 1 - Math.exp((-TAU * soft) / rate);
    this.l1 = 0;
    this.l2 = 0;
    this.amp = this.level * v ** 1.35 * (harm > 1 ? 0.8 : 1) * (1 + 0.04 * (rand() - 0.5));
    this.hiss = mix(0.05, 0.16, v) * (1 - 0.5 * nail);
    this.hissFall = Math.exp(-1 / (rate * mix(0.006, 0.0035, v)));
    this.beta1 = this.beta * (1 + 0.12 * (rand() - 0.5));
    this.dampT = 0;
    this.gateLow = this.live ? 0.12 : 1; // 울리던 줄은 손가락이 닿는 순간 잦아든다
    if (!this.live) this.D = 0;
    this.live = true;
    this.quiet = 0;
  }

  // 농현은 줄을 눌러 내므로 본음 위쪽으로만 흔들린다.
  bend(dt, rand) {
    const { t, hand } = this;
    const s = hand.at(t, dt, rand) + this.glide * Math.exp(-t / 0.075);
    return hand.env ? s + hand.vib.depth * hand.env * (0.5 + 0.5 * hand.wave) : s;
  }

  run(L, R, from, to, rand) {
    const { A, B, rate, a } = this;
    const len = to - from;
    const f = this.f * 2 ** (this.bend(len / rate, rand) / 12);
    const target = rate / f - lag(a, (TAU * f) / rate);
    let D = this.D || target;
    const dD = (target - D) / len;
    this.t += len / rate;

    const damp = this.dampT > 0 ? 10 ** (-3 / (this.dampT * f)) : 1;
    const gA = this.gA * damp * (1 + a);
    const aB = a * 0.99;
    const gB = this.gB * damp * (1 + aB);
    const { gl, gr } = this;
    let { w: at, ya, yb, gate } = this;
    const striking = this.ex >= 0 || gate < 0.9999;
    const still = !striking && Math.abs(dD) < 1e-5; // 음높이가 멈춘 줄은 보간 계수를 다시 구하지 않는다
    let d = 0, c0 = 0, c1 = 0, c2 = 0, c3 = 0;
    let top = 0;

    for (let i = from; i < to; i++) {
      if (!still || i === from) {
        D += dD;
        d = D | 0;
        const m = D - d, m1 = m - 1, m2 = m - 2, p1 = m + 1;
        c0 = -m * m1 * m2 / 6; c1 = p1 * m1 * m2 / 2; c2 = -p1 * m * m2 / 2; c3 = p1 * m * m1 / 6;
      }
      const r = at - d;
      const i0 = (r + 1) & MASK, i1 = r & MASK, i2 = (r - 1) & MASK, i3 = (r - 2) & MASK;
      ya = gA * (c0 * A[i0] + c1 * A[i1] + c2 * A[i2] + c3 * A[i3]) - a * ya;
      yb = gB * (c0 * B[i0] + c1 * B[i1] + c2 * B[i2] + c3 * B[i3]) - aB * yb;
      let va = ya, vb = yb;
      if (striking) {
        const x = this.ex >= 0 ? this.strike(rand) : 0;
        gate += this.gateK * (this.gateLow - gate);
        va = ya * gate + x * 0.8;
        vb = yb * gate + x * 0.38;
      }
      const j = at++ & MASK;
      A[j] = va;
      B[j] = vb;
      const y = va + vb;
      L[i] += y * gl;
      R[i] += y * gr;
      const ay = y < 0 ? -y : y;
      if (ay > top) top = ay;
    }
    this.D = still ? target : D;
    this.w = at & MASK;
    this.ya = ya; this.yb = yb;
    this.gate = gate;
    // -84dB 아래로 0.1초 머물면 계산을 쉰다.
    this.quiet = top < 6e-5 ? this.quiet + len : 0;
    if (this.quiet > rate * 0.1 && this.ex < 0) { this.live = false; A.fill(0); B.fill(0); this.ya = this.yb = 0; }
  }

  // 손가락이 줄을 놓는 순간: 뜯는 자리만큼 폭이 정해진 네모 파동 한 주기를 두 번 거른다.
  strike(rand) {
    const { period, harm, k } = this;
    const lobe = period / harm;
    const e = this.ex++;
    let u = 0;
    if (e < period) u = (e % lobe) < this.beta1 * lobe ? 1 : -this.beta1 / (1 - this.beta1);
    this.hiss *= this.hissFall;
    u += this.hiss * (rand() * 2 - 1);
    this.l1 += k * (u - this.l1);
    this.l2 += k * (this.l1 - this.l2);
    if (e > period) this.gateLow = 1;
    if (e > this.exEnd) this.ex = -1;
    return this.l2 * this.amp;
  }
}

export class StringBank {
  constructor(rate, rand = Math.random) {
    this.strings = STRING_HZ.map((_, i) => new SilkString(rate, i));
    this.rand = rand;
  }

  // at: 다음 process 블록 안에서 뜯을 샘플 위치
  pluck(i, at, note) { this.strings[clamp(i | 0, 0, 11)].next = { at, note }; }

  mute(t60) { for (const s of this.strings) s.dampT = t60; }

  process(L, R, n) {
    for (const s of this.strings) {
      let from = 0;
      if (s.next) {
        from = s.next.at;
        if (s.live && from > 0) s.run(L, R, 0, from, this.rand);
        s.pluck(s.next.note, this.rand);
        s.next = null;
      }
      if (s.live) s.run(L, R, from, n, this.rand);
    }
  }
}
