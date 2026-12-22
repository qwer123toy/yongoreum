// 물 위에 건 가야금: 열두 줄과 기러기발(안족). 뜯으면 줄이 떨고 물에 파문이 인다
import { Group, Shape, ExtrudeGeometry, InstancedBufferGeometry, InstancedBufferAttribute, AdditiveBlending, Vector3, Vector4 } from '../lib/three.min.js';
import { HASH, NOISE, LIGHT } from '../core/glsl.js';
import { U, shaderMesh, grid } from '../core/mesh.js';

export const GUEUM = ['청', '흥', '둥', '당', '동', '징', '땅', '지', '찡', '칭', '쫑', '쨍'];
const RAD = Math.PI / 180, a = new Vector3(), b = new Vector3(), c = new Vector3();

function foot() {                                     // 기러기발: 줄을 무는 머리와 벌린 두 다리
  const s = new Shape(); s.moveTo(-.085, 1); s.lineTo(-.02, 1); s.lineTo(0, .965); s.lineTo(.02, 1); s.lineTo(.085, 1); s.bezierCurveTo(.10, .90, .05, .86, .085, .76); s.bezierCurveTo(.13, .60, .30, .50, .46, 0); s.lineTo(.30, 0); s.bezierCurveTo(.24, .22, .12, .34, 0, .36); s.bezierCurveTo(-.12, .34, -.24, .22, -.30, 0); s.lineTo(-.46, 0); s.bezierCurveTo(-.30, .50, -.13, .60, -.085, .76); s.bezierCurveTo(-.05, .86, -.10, .90, -.085, 1);
  const g = new ExtrudeGeometry(s, { depth: .15, bevelEnabled: true, bevelThickness: .03, bevelSize: .022, bevelSegments: 3, curveSegments: 10 }); g.translate(0, 0, -.075); return g;
}

export class Strings {
  constructor(light, camera) {
    this.camera = camera; this.group = new Group(); this.level = -5; this.eye = new Vector3(0, 3.4, 27); this.rows = Array.from({ length: 12 }, () => ({})); this.pluckU = this.rows.map(() => new Vector4(99, 0, .5, 0));
    this.u = { ...light, uTime: U(0), uPluck: U(this.pluckU), uPixel: U(.001), uShow: U(0), uLevel: U(-5) };
    const g = new InstancedBufferGeometry(), q = grid(220, 1); g.setAttribute('uv', q.attributes.uv); g.setIndex(q.index); g.instanceCount = 12; g.setAttribute('str', this.str = new InstancedBufferAttribute(new Float32Array(48), 4)); g.setAttribute('len', this.len = new InstancedBufferAttribute(new Float32Array(24), 2));
    this.wires = shaderMesh(g, {
      uniforms: this.u, transparent: true, depthWrite: false, blending: AdditiveBlending,
      vertex: /* glsl */`
in vec2 uv, len; in vec4 str; uniform mat4 viewMatrix, projectionMatrix; uniform vec4 uPluck[12]; uniform float uPixel, uTime, uShow, uLevel; uniform vec3 uEye; out vec3 vP; out vec4 vQ; flat out float vI; out float vGlow;
void main() {
  vec4 k = uPluck[gl_InstanceID]; float x = (uv.x * 2. - 1.) * len.x * mix(.02, 1., uShow), z = str.x, xb = str.y, h = str.z;
  float y = uLevel + (x < xb ? mix(h * .30, h, smoothstep(0., 1., (x + len.x) / (xb + len.x))) : mix(h, h * .42, (x - xb) / (len.x - xb))), q = sat((x - xb) / (len.x - xb)), d = 0., e = 0.;
  for (int n = 1; n < 6; n++) { float m = float(n), a = sin(m * PI * k.z) / (m * m) * 1.35 * sin(m * PI * q), f = exp(-k.x * (.75 + .55 * m)); d += a * f * cos(m * TAU * 5.5 * k.x); e += abs(a) * f; }
  float w = str.w * length(vec3(x, y, z) - uEye) * uPixel, r = w * 2.6 + e * k.y * 1.05, s = (uv.y * 2. - 1.) * r;
  vP = vec3(x, y + s, z); vQ = vec4(s, d * k.y, w, e * k.y); vI = float(gl_InstanceID); vGlow = k.y * exp(-k.x * 1.3) / max(len.y, .01) + .7 * exp(-abs(x - xb - (len.x - xb) * min(k.x * 2.2, 1.)) * 1.2) * step(k.x, .45) * step(xb, x);
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
}`,
      fragment: HASH + NOISE + LIGHT + /* glsl */`
in vec3 vP; in vec4 vQ; flat in float vI; in float vGlow; uniform float uTime, uShow; layout(location = 0) out vec4 o;
void main() {
  cut(vP); float line = smoothstep(vQ.z * 1.5, vQ.z * .45, abs(vQ.x - vQ.y)), z = vQ.x / max(vQ.w, 1e-4), veil = vQ.w > vQ.z ? .16 * smoothstep(1., .93, abs(z)) / sqrt(max(.06, 1. - z * z)) * min(1., vGlow) : 0.;
  float twist = .72 + .28 * sin(vP.x * 9. / (1. + vQ.z * 30.) + vI); vec3 Lo = uOrb.xyz - vP; float near = uOrb.w / (1. + dot(Lo, Lo) * .03);
  vec3 c = mix(vec3(1., .82, .52), nacreRamp(vI * .071 + vP.x * .012 + uTime * .02), .42 + .4 * sat(vGlow)); c = c * (.30 + 1.9 * sat(vGlow) + near * .9 + .16 * pow(sat(1. - abs(vP.x) * .05), 2.)) * (line * twist + veil);
  o = vec4(c * uShow, 1.);
}`,
    });
    this.wires.renderOrder = 8;
    const f = new InstancedBufferGeometry(), e = foot(); for (const k of ['position', 'normal']) f.setAttribute(k, e.attributes[k]); f.setIndex(e.index); f.instanceCount = 12; f.setAttribute('str', this.str); f.setAttribute('len', this.len);
    this.feet = shaderMesh(f, {
      uniforms: this.u,
      vertex: /* glsl */`
in vec3 position, normal; in vec4 str; in vec2 len; uniform mat4 viewMatrix, projectionMatrix; uniform float uShow, uLevel; uniform vec4 uPluck[12]; out vec3 vP, vN, vL; out float vG;
void main() { float a = .46 + .08 * float(gl_InstanceID % 3), c = cos(a), s = sin(a), h = str.z * smoothstep(0., 1., uShow * 1.6 - float(gl_InstanceID) * .05); mat3 R = mat3(c, 0., -s, 0., 1., 0., s, 0., c); vec4 k = uPluck[gl_InstanceID]; vP = R * position * h + vec3(str.y, uLevel, str.x); vN = R * normal; vL = position; vG = k.y / max(len.y, .01) * exp(-k.x * 2.); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`,
      fragment: HASH + NOISE + LIGHT + /* glsl */`
in vec3 vP, vN, vL; in float vG; layout(location = 0) out vec4 o;
void main() { cut(vP); vec3 V = normalize(uEye - vP), N = normalize(vN); if (dot(N, V) < 0.) N = -N; float g = vnoise(vL * vec3(8., 26., 8.)) * 2. - 1., band = smoothstep(.70, .72, vL.y) + smoothstep(.10, .08, vL.y); vec3 c = shadeShell(vP, N, V, Shell(.05 + vL.y * .5 + g * .06, band, .05 + vG * .8, .25, 1.15), g, .5); o = vec4(applyFog(c, vP), 1.); }`,
    });
    this.group.add(this.wires, this.feet);
  }
  // 줄은 멀수록 굵고 낮은 소리를 낸다. 화면에서는 고르게 벌어져 보이도록 놓는다
  layout(asp, fov) {
    const tall = asp < .92, lo = tall ? 9 : 7.6, hi = tall ? 27 : 21.5, side = Math.tan(fov * RAD / 2) * asp;
    this.rows.forEach((r, i) => { const t = i / 11, th = (lo + (hi - lo) * t ** 1.12) * RAD, dist = (this.eye.y - this.level - .8) / Math.tan(th); r.z = this.eye.z - dist; r.half = side * dist; r.x = r.half * (-.70 + 1.12 * t); r.h = dist * Math.tan((2.3 + 2.1 * t) * RAD); r.len = r.half * 1.12; r.amp = dist * Math.tan(.62 * RAD); this.str.setXYZW(i, r.z, r.x, r.h, 1.75 - .85 * t); this.len.setXY(i, r.len, r.amp); });
    this.str.needsUpdate = this.len.needsUpdate = true;
  }
  y(i, x) { const r = this.rows[i]; return this.level + (x < r.x ? r.h * (.3 + .7 * (x + r.len) / (r.x + r.len)) : r.h * (1 - .58 * (x - r.x) / (r.len - r.x))); }
  // 화면의 가로 자리 nx 에서 줄 i 가 지나는 높이와 그때의 세상 좌표
  at(i, nx) { const r = this.rows[i], p = (x, v) => v.set(x, this.y(i, x), r.z).project(this.camera); p(-r.len, a); p(r.x, b); p(r.len, c); const [m, n, x0, x1] = nx < b.x ? [a, b, -r.len, r.x] : [b, c, r.x, r.len], t = (nx - m.x) / (n.x - m.x); return { y: m.y + (n.y - m.y) * t, x: x0 + (x1 - x0) * t }; }
  pluck(i, v, x) { const r = this.rows[i], u = Math.min(.93, Math.max(.07, (x - r.x) / (r.len - r.x))); this.pluckU[i].set(0, r.amp * (.45 + .75 * v), u, 0); }
  update(dt, show) { this.u.uShow.value = show; for (const p of this.pluckU) p.x += dt; }
  dispose() { this.group.removeFromParent(); for (const m of [this.wires, this.feet]) { m.geometry.dispose(); m.material.dispose(); } }
}
