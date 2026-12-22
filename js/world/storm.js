// 폭풍: 바다와 구름을 잇는 물기둥, 그 위에서 도는 먹구름, 갈라지는 번개
import { Group, BufferGeometry, BufferAttribute, DynamicDrawUsage, DoubleSide, AdditiveBlending, CustomBlending, OneFactor, OneMinusSrcAlphaFactor, Vector3, Vector4 } from '../lib/three.min.js';
import { HASH, NOISE, LIGHT } from '../core/glsl.js';
import { U, shaderMesh, grid } from '../core/mesh.js';

// ambient.js 의 spout() 과 같은 축과 굵기
const AXIS = /* glsl */`
uniform vec4 uSpout; uniform vec3 uSpoutAt; uniform float uTime, uShow;
vec3 axisAt(float h) { return uSpoutAt + vec3(2.6 * sin(h * 2.7 + uTime * .5) * h, 0., 2.2 * cos(h * 2.2 + uTime * .37) * h); }
float girth(float h) { return (1.35 + 2.8 * exp(-h * 14.) + 9.5 * pow(h, 2.1)) * uSpout.z; }
`;

export class Storm {
  constructor(light, shared) {
    this.group = new Group();
    this.u = { ...light, uTime: U(0), uShow: U(1), uSpout: shared.uSpout, uSpoutAt: shared.uSpoutAt, uStrike: U(new Vector4(0, 20, 0, 0)) };
    const premult = { transparent: true, depthWrite: false, side: DoubleSide, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor };
    const funnel = shaderMesh(grid(96, 90), {
      uniforms: this.u, ...premult,
      vertex: AXIS + /* glsl */`
in vec2 uv; uniform mat4 viewMatrix, projectionMatrix; out vec3 vP, vN; out vec2 vQ;
void main() {
  float a = uv.x * TAU, h = uv.y, R = girth(h) * .86 * (1. + .10 * sin(a * 3. - h * 16. - uTime * 1.5)); vec3 c = axisAt(h);
  vP = vec3(c.x + cos(a) * R, mix(uSpout.x, uSpout.y, h), c.z + sin(a) * R); vN = vec3(cos(a), -.35 * h, sin(a)); vQ = vec2(a, h);
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
}`,
      fragment: HASH + NOISE + LIGHT + /* glsl */`
in vec3 vP, vN; in vec2 vQ; uniform float uTime, uShow; layout(location = 0) out vec4 o;
float spoutTurn(float h) { return h * (1.8456 + h * (7.2675 + h * (-18.2898 + h * (16.6642 - h * 5.5178)))); }
void main() {
  float a = vQ.x, h = vQ.y, up = h - uTime * .09, sp = spoutTurn(h) * 11. + h * 9.; vec2 c = vec2(cos(a - sp), sin(a - sp));   // 감기며 오르는 물결: 결은 제 길을 따라 오르고, 감긴 정도는 늘지 않는다
  float n = vnoise(vec3(c * 2.2, up * 7.)) * .55 + vnoise(vec3(c * 5.2, up * 19.)) * .30 + vnoise(vec3(c * 11., up * 42.)) * .18;
  vec3 V = normalize(uEye - vP), N = normalize(vN); float nv = abs(dot(N, V));
  float al = sat((n - .25) * 1.7) * mix(.80, .20, nv) * smoothstep(0., .05, h) * smoothstep(1., .80, h) * uShow;
  vec3 l = vec3(.020, .030, .034) + vec3(.10, .135, .145) * n * n + uMoonCol * .08 * n * (.5 + .5 * dot(N, uMoonDir)) + uFlash * vec3(.38, .47, .66) * n;
  vec3 Lo = uOrb.xyz - vP; l += uOrbCol * uOrb.w * (.10 + .7 * n * n) / (1. + dot(Lo, Lo) * .05);
  float fg = exp(-length(vP - uEye) * uFogDen * .7); o = vec4((l * fg + uFogCol * (1. - fg)) * al, al);
}`,
    });
    funnel.renderOrder = 5;
    // 물기둥 둘레로 돌며 내려앉은 먹구름 천장
    const ceiling = shaderMesh(grid(150, 90), {
      uniforms: this.u, side: DoubleSide,
      vertex: HASH + NOISE + AXIS + /* glsl */`
in vec2 uv; uniform mat4 viewMatrix, projectionMatrix; out vec3 vP; out vec2 vQ;
void main() {
  float a = uv.x * TAU, r = 5. + 215. * uv.y * uv.y; vec3 c = axisAt(1.); float n = vnoise(vec3(cos(a) * r * .07, sin(a) * r * .07, uTime * .12)), m = vnoise(vec3(cos(a) * r * .02 + 9., sin(a) * r * .02, uTime * .05));
  vP = vec3(c.x + cos(a) * r, uSpout.y - 1.5 + 11. * (1. - exp(-(r - 5.) * .055)) - 7. * m * smoothstep(8., 40., r) - 2.6 * n, c.z + sin(a) * r); vQ = vec2(a, r); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
}`,
      fragment: HASH + NOISE + LIGHT + /* glsl */`
in vec3 vP; in vec2 vQ; uniform float uTime, uShow; uniform vec4 uStrike; layout(location = 0) out vec4 o;
// 가로로 per 칸마다 되풀이되는 노이즈: 한 바퀴 돌아도 이음매가 없다
float ring(vec2 p, float per) {
  float a = .5, s = 0.;
  for (int i = 0; i < 5; i++) {
    vec2 c = floor(p), f = p - c; f = f * f * (3. - 2. * f); float x = mod(c.x, per), y = mod(c.x + 1., per);
    s += a * mix(mix(h21(vec2(x, c.y)), h21(vec2(y, c.y)), f.x), mix(h21(vec2(x, c.y + 1.)), h21(vec2(y, c.y + 1.)), f.x), f.y);
    p = p * 2. + vec2(0., 3.7); per *= 2.; a *= .5;
  }
  return s;
}
void main() {
  // 안쪽일수록 빨리 돌며 빨려 드는 흐름을 그대로 따라가는 좌표. 시각을 각에 곱하지 않으니 오래 켜 두어도 결이 더 감기지 않는다
  float r = vQ.y; vec2 q = vec2((vQ.x + 9.2 * log(r / (1. + r * .07))) / TAU, (log(r) + uTime * .06) / TAU) * 12.;
  float n = ring(q, 12.), n2 = ring(q * 2.75 + n * 2.4, 33.), n3 = ring(q * 7. + n2 * 2., 84.), k = n * .55 + n2 * .32 + n3 * .16;
  float under = smoothstep(.36, .70, k);
  vec3 c = mix(vec3(.0040, .0060, .0080), vec3(.048, .066, .076), under * under) + uMoonCol * .035 * under * smoothstep(60., 8., r);
  float near = exp(-dot(vP - uStrike.xyz, vP - uStrike.xyz) * .0011); c += vec3(.62, .74, 1.) * uFlash * (pow(k, 2.5) * 1.1 * near + .10 * under);        // 구름 속에서 번진다
  vec3 Lo = uOrb.xyz - vP; c += uOrbCol * uOrb.w * k * .10 / (1. + dot(Lo, Lo) * .03);
  float d = length(vP - uEye); o = vec4(mix(uFogCol, c, exp(-d * uFogDen * .55)), 1.);
}`,
    });
    // 번개: 갈라진 가지마다 화면을 바라보는 띠
    this.max = 700; const g = new BufferGeometry(), n = this.max * 4;
    this.from = new BufferAttribute(new Float32Array(n * 3), 3); this.to = new BufferAttribute(new Float32Array(n * 3), 3); this.side = new BufferAttribute(new Float32Array(n * 3), 3);
    for (const a of [this.from, this.to, this.side]) a.setUsage(DynamicDrawUsage);
    const ix = new Uint16Array(this.max * 6); for (let i = 0; i < this.max; i++) ix.set([0, 1, 2, 1, 3, 2].map(k => k + i * 4), i * 6);
    g.setAttribute('from', this.from); g.setAttribute('to', this.to); g.setAttribute('side', this.side); g.setIndex(new BufferAttribute(ix, 1)); g.setDrawRange(0, 0);
    this.bolt = shaderMesh(g, {
      uniforms: { ...this.u, uGlow: U(0) }, transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
      vertex: /* glsl */`
in vec3 from, to, side; uniform mat4 viewMatrix, projectionMatrix; out vec2 vQ;
void main() { vec4 a = viewMatrix * vec4(from, 1.), b = viewMatrix * vec4(to, 1.); vec2 d = normalize(b.xy - a.xy + 1e-4), s = vec2(-d.y, d.x); float w = side.z * 6.; vec4 v = mix(a, b, side.y); v.xy += s * side.x * w + d * (side.y * 2. - 1.) * w * .25; vQ = vec2(side.x, side.z); gl_Position = projectionMatrix * v; }`,
      fragment: /* glsl */`
in vec2 vQ; uniform float uGlow; layout(location = 0) out vec4 o;
void main() { float x = abs(vQ.x), core = smoothstep(.20, .10, x), halo = exp(-x * 5.) * smoothstep(1., .6, x); o = vec4((vec3(1.6, 1.75, 2.1) * core * 5. + vec3(.35, .52, 1.) * halo * 1.1) * uGlow, 1.); }`,
    });
    this.bolt.renderOrder = 8; this.bolt.visible = false;
    this.group.add(ceiling, funnel);   // 번개는 다른 장면에서도 치므로 따로 둔다
    this.glow = 0; this.wait = 2; this.again = 0;
  }
  // from 에서 to 로 내리치는 번개 한 줄기를 만든다. wide: 줄기의 굵기
  strike(from, to, wide = .20) {
    const F = this.from.array, T = this.to.array, S = this.side.array; let n = 0;
    const seg = (a, b, w) => { if (n >= this.max) return; for (let k = 0; k < 4; k++) { const o = (n * 4 + k) * 3; a.toArray(F, o); b.toArray(T, o); S[o] = k & 1 ? 1 : -1; S[o + 1] = k >> 1; S[o + 2] = w; } n++; };
    const grow = (a, b, w, depth) => {
      let pts = [a.clone(), b.clone()], j = a.distanceTo(b) * .15;
      for (let k = 0; k < (depth ? 4 : 6); k++) { const next = [pts[0]]; for (let i = 1; i < pts.length; i++) { const m = pts[i - 1].clone().lerp(pts[i], .5); m.x += (Math.random() - .5) * j; m.y += (Math.random() - .5) * j * .5; m.z += (Math.random() - .5) * j; next.push(m, pts[i]); } pts = next; j *= .52; }
      for (let i = 1; i < pts.length; i++) {
        const t = i / pts.length; seg(pts[i - 1], pts[i], w * (depth ? 1 - t * .8 : 1 - t * .35));
        if (depth < 2 && Math.random() < (depth ? .05 : .13) && t < .85) { const d = pts[i].clone().sub(pts[i - 1]).normalize(), L = a.distanceTo(b) * (.18 + Math.random() * .30); grow(pts[i], pts[i].clone().add(new Vector3(d.x + (Math.random() - .5) * 1.5, d.y - .1, d.z + (Math.random() - .5) * 1.5).normalize().multiplyScalar(L)), w * .45, depth + 1); }
      }
    };
    grow(from, to, wide, 0);
    this.from.needsUpdate = this.to.needsUpdate = this.side.needsUpdate = true; this.bolt.geometry.setDrawRange(0, n * 6);
    this.u.uStrike.value.set(from.x, from.y, from.z, 1); this.glow = 1; this.again = .13 + Math.random() * .08; this.age = 0;
  }
  // 섬광은 한 번에 두 번까지만, 다음 번개까지는 몇 초를 쉰다
  update(dt, { active, calm = false, onStrike }) {
    if (active) {
      this.wait -= dt;
      if (this.wait < 0) {
        const c = this.u.uSpoutAt.value, s = this.u.uSpout.value, a = Math.random() * 6.283, r = 10 + Math.random() * 34, from = new Vector3(c.x + Math.cos(a) * r, s.y + 3, c.z - 6 - Math.abs(Math.sin(a) * r)), to = new Vector3(from.x + (Math.random() - .5) * 18, s.x, from.z + (Math.random() - .5) * 10);
        this.strike(from, to); this.wait = 3.4 + Math.random() * 5; onStrike?.(from);
      }
    }
    if (this.glow > .002) {
      const was = this.age; this.age += dt; this.glow *= Math.exp(-dt * 6.5);
      if (was < this.again && this.age >= this.again) this.glow = Math.max(this.glow, .75);
    } else this.glow = 0;
    this.bolt.visible = this.glow > .004; this.bolt.material.uniforms.uGlow.value = calm ? this.glow * .25 : this.glow;
    return calm ? 0 : this.glow;
  }
}
