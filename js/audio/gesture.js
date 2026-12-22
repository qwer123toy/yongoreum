// 음을 다루는 손길 하나. 정해 둔 음높이 곡선 위에 떨림을 얹는다.
// curve = [초, 반음, 초, 반음, ...], vib = { rate, depth, delay, rise, until }
import { mix } from './dsp.js';

export class Gesture {
  constructor() { this.set(null, null); }

  set(curve, vib) {
    this.curve = curve;
    this.vib = vib;
    this.seg = 0;
    this.phase = 0;
    this.pace = 1;
    this.reach = 1;
    this.env = 0;
    this.wave = 0;
  }

  // t: 음이 시작된 뒤 흐른 시간. wave에는 떨림의 현재 위치(-1..1)가 남는다.
  at(t, dt, rand) {
    const { curve, vib } = this;
    let s = 0;
    if (curve) {
      let i = this.seg;
      while (i + 2 < curve.length && t >= curve[i + 2]) i += 2;
      this.seg = i;
      if (t <= curve[0]) s = curve[1];
      else if (i + 2 >= curve.length) s = curve[i + 1];
      else {
        const u = (t - curve[i]) / (curve[i + 2] - curve[i]);
        s = mix(curve[i + 1], curve[i + 3], u * u * (3 - 2 * u));
      }
    }
    this.env = 0;
    if (vib && t > vib.delay) {
      const q = t - vib.delay;
      this.env = Math.min(1, q / vib.rise) * (t > vib.until ? Math.exp((vib.until - t) / 0.3) : 1) * this.reach;
      const was = Math.floor(this.phase);
      this.phase += vib.rate * this.pace * dt;
      if (Math.floor(this.phase) > was) { // 손과 숨으로 하는 일이라 매번 조금씩 다르다
        this.pace = 1 + 0.16 * (rand() - 0.5);
        this.reach = 1 + 0.24 * (rand() - 0.5);
      }
      this.wave = -Math.cos(2 * Math.PI * this.phase);
    }
    return s;
  }
}
