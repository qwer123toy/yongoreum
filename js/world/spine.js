// 용의 척추: 머리가 여의주를 쫓아 헤엄치고, 몸은 머리가 지나간 길을 그대로 따라간다
import { DataTexture, FloatType, NearestFilter, RGBAFormat, Vector2, Vector3 } from '../lib/three.min.js';

const N = 256, STEP = .09;
const V = () => new Vector3();
const a = V(), b = V(), c = V(), side = V(), want = V();

class Trail {
  constructor(length, seed) {
    this.length = length; this.seed = seed;
    this.max = Math.ceil(length / STEP) + 8;
    this.p = new Float32Array(this.max * 6);       // 위치 3 + 위쪽 방향 3
    this.head = V(); this.dir = new Vector3(0, 0, 1); this.up = new Vector3(0, 1, 0); this.speed = 8; this.turn = 0; this.phase = seed * 10;
    this.place(new Vector3(0, 2, 6), new Vector3(1, 0, 0));
  }
  // 몸을 한 줄로 펴서 놓는다
  place(pos, dir, curve) {
    this.head.copy(pos); this.dir.copy(dir).normalize(); this.n = this.max; this.i = 0;
    for (let k = 0; k < this.max; k++) {
      const s = k * STEP;
      if (curve) curve(s, a, b); else { a.copy(pos).addScaledVector(this.dir, -s); b.set(0, 1, 0); }
      this.p.set([a.x, a.y, a.z, b.x, b.y, b.z], k * 6);
    }
    this.up.fromArray(this.p, 3);
  }
  push() {
    this.i = (this.i - 1 + this.max) % this.max;
    this.p.set([this.head.x, this.head.y, this.head.z, this.up.x, this.up.y, this.up.z], this.i * 6);
  }
  update(dt, goal, o) {
    const t = this.phase += dt;
    a.subVectors(goal, this.head); const dist = a.length(); a.divideScalar(dist || 1);
    // 가까우면 여의주 둘레를 돈다
    const R = o.orbit;
    c.set(Math.sin(t * .23 + this.seed) * .55, 1, Math.cos(t * .19 + this.seed * 2) * .55).normalize();
    side.crossVectors(c, a).normalize();
    const near = 1 - Math.min(1, Math.max(0, (dist - R * .8) / (R * 1.5)));
    want.copy(a).multiplyScalar(1 - near + near * (dist - R) / R * 1.1).addScaledVector(side, near * o.spin);
    // 몸을 물결치게 하는 헤엄
    b.crossVectors(this.dir, this.up);
    want.addScaledVector(this.up, Math.sin(t * o.wave) * o.swim).addScaledVector(b, Math.cos(t * o.wave * .61 + 1) * o.swim * .8).normalize();
    const cos = Math.min(1, Math.max(-1, this.dir.dot(want))), ang = Math.acos(cos), lim = o.turn * dt;
    b.crossVectors(this.dir, want);
    this.turn += ((ang > 1e-3 ? b.dot(this.up) : 0) - this.turn) * Math.min(1, dt * 3);
    if (ang > 1e-4) {
      const k = Math.min(1, lim / ang) * Math.min(1, .25 + ang);
      if (b.lengthSq() < 1e-6) b.copy(this.up);
      this.dir.applyAxisAngle(b.normalize(), ang * k).normalize();
    }
    const sp = Math.min(o.max, Math.max(o.min, dist * 1.15)) * (1 - .35 * Math.min(1, ang));
    this.speed += (sp - this.speed) * Math.min(1, dt * 1.6);
    // 몸통 비틀림: 세상의 위쪽을 천천히 되찾고, 도는 쪽으로 기운다
    this.up.addScaledVector(this.dir, -this.up.dot(this.dir)).normalize();
    b.set(0, 1, 0).addScaledVector(this.dir, -this.dir.y); const flat = b.length();
    if (flat > .15) { side.crossVectors(this.dir, b).normalize(); b.normalize().addScaledVector(side, -this.turn * .9).normalize(); this.up.lerp(b, Math.min(1, dt * 1.7 * flat)).normalize(); }
    let go = this.speed * dt;
    while (go > 0) { const s = Math.min(go, STEP - (this.rest || 0)); this.head.addScaledVector(this.dir, s); this.rest = (this.rest || 0) + s; go -= s; if (this.rest >= STEP - 1e-6) { this.push(); this.rest = 0; } }
  }
  // 다른 창에서 받은 등뼈(같은 간격의 점들)를 지나온 길로 삼는다
  adopt(data, gap) {
    const w = N * 4, at = (row, x, o) => { const i = Math.min(N - 2, x | 0), t = Math.min(1, x - i), j = row * w + i * 4; return data[j + o] + (data[j + 4 + o] - data[j + o]) * t; };
    for (let k = 0; k < this.max; k++) { const x = Math.min(N - 1.001, k * STEP / gap); for (let o = 0; o < 3; o++) { this.p[k * 6 + o] = at(0, x, o); this.p[k * 6 + 3 + o] = at(2, x, o); } }
    this.i = 0; this.rest = 0; this.head.fromArray(this.p, 0); this.up.fromArray(this.p, 3).normalize(); this.dir.set(at(3, 0, 0), at(3, 0, 1), at(3, 0, 2)).normalize();
  }
  // 물살이나 바람이 몸 전체를 떠민다
  drift(x, y, z) { for (let i = 0; i < this.p.length; i += 6) { this.p[i] += x; this.p[i + 1] += y; this.p[i + 2] += z; } this.head.x += x; this.head.y += y; this.head.z += z; }
  // 머리에서 같은 간격으로 점을 뽑아 텍스처 네 줄에 적는다
  write(data, row, gap) {
    const p = this.p, m = this.max, rest = this.rest || 0, w = N * 4;
    const o0 = row * w, o1 = o0 + w, o2 = o1 + w, o3 = o2 + w;
    for (let k = 0; k < N; k++) {
      let s = k * gap, x, y, z, ux, uy, uz;
      if (s < rest) { const j = this.i * 6; x = this.head.x - this.dir.x * s; y = this.head.y - this.dir.y * s; z = this.head.z - this.dir.z * s; ux = p[j + 3]; uy = p[j + 4]; uz = p[j + 5]; }
      else {
        const f = Math.min((s - rest) / STEP, m - 1.001), q = f | 0, g = f - q, j = ((this.i + q) % m) * 6, l = ((this.i + q + 1) % m) * 6;
        x = p[j] + (p[l] - p[j]) * g; y = p[j + 1] + (p[l + 1] - p[j + 1]) * g; z = p[j + 2] + (p[l + 2] - p[j + 2]) * g;
        ux = p[j + 3] + (p[l + 3] - p[j + 3]) * g; uy = p[j + 4] + (p[l + 4] - p[j + 4]) * g; uz = p[j + 5] + (p[l + 5] - p[j + 5]) * g;
      }
      data[o0 + k * 4] = x; data[o0 + k * 4 + 1] = y; data[o0 + k * 4 + 2] = z;
      data[o2 + k * 4] = ux; data[o2 + k * 4 + 1] = uy; data[o2 + k * 4 + 2] = uz;
    }
    for (let k = 0; k < N; k++) {
      const i = Math.max(0, k - 1) * 4, j = Math.min(N - 1, k + 1) * 4;
      a.set(data[o0 + i] - data[o0 + j], data[o0 + i + 1] - data[o0 + j + 1], data[o0 + i + 2] - data[o0 + j + 2]).normalize();
      if (k === 0) a.copy(this.dir);
      b.set(data[o2 + k * 4], data[o2 + k * 4 + 1], data[o2 + k * 4 + 2]);
      b.addScaledVector(a, -b.dot(a)).normalize(); c.crossVectors(b, a).normalize();
      data[o1 + k * 4] = c.x; data[o1 + k * 4 + 1] = c.y; data[o1 + k * 4 + 2] = c.z;
      data[o2 + k * 4] = b.x; data[o2 + k * 4 + 1] = b.y; data[o2 + k * 4 + 2] = b.z;
      data[o3 + k * 4] = a.x; data[o3 + k * 4 + 1] = a.y; data[o3 + k * 4 + 2] = a.z;
    }
  }
}

export class Spine {
  // length: 몸 길이, max: 함께 다닐 수 있는 용의 수
  constructor(length = 44, max = 9) {
    this.length = length; this.gap = length / (N - 1); this.max = max; this.count = 1;
    this.trails = [new Trail(length, 0)];
    this.data = new Float32Array(N * 4 * 4 * max);
    this.texture = new DataTexture(this.data, N, 4 * max, RGBAFormat, FloatType);
    this.texture.minFilter = this.texture.magFilter = NearestFilter;
    this.info = new Vector2(N, this.gap);
    this.options = { orbit: 5.2, spin: 1, wave: 1.7, swim: .42, turn: 1.9, min: 6, max: 17 };
    this.sync();
  }
  get lead() { return this.trails[0]; }
  setCount(n) {
    while (this.trails.length < n) { const t = new Trail(this.length, this.trails.length * 1.7), l = this.lead; t.place(b.copy(l.head).add(a.set(Math.random() - .5, Math.random() - .5, -1).multiplyScalar(14)).clone(), l.dir.clone()); this.trails.push(t); }
    this.count = n;
  }
  // quiet: 텍스처에 적지 않고 헤엄만 친다
  update(dt, goal, options, quiet = false) {
    const o = { ...this.options, ...options }, f = o.flow;
    if (f) for (let i = 0; i < this.count; i++) this.trails[i].drift(f[0] * dt, f[1] * dt, f[2] * dt);
    for (let i = 0; i < this.count; i++) {
      const q = this.trails[0].phase, g = i ? c.set(Math.sin(i * 2.4 + q * .3) * 15, Math.cos(i * 1.9 + q * .23) * 7 + 1, Math.sin(i * 3.1 + q * .17) * 9 - 5).add(goal).clone() : goal;
      this.trails[i].update(dt, g, o);
    }
    if (!quiet) this.sync();
  }
  sync() { for (let i = 0; i < this.count; i++) this.trails[i].write(this.data, i * 4, this.gap); this.texture.needsUpdate = true; }
  // 척추 위 한 점 (s: 머리에서 잰 거리)
  at(s, out) { const k = Math.min(N - 1, Math.max(0, Math.round(s / this.gap))) * 4; return out.set(this.data[k], this.data[k + 1], this.data[k + 2]); }
}
