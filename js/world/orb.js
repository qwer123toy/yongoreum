// 여의주: 방문자의 손끝에 있는 빛나는 진주. 용은 이것을 쫓는다
import { Mesh, SphereGeometry, PlaneGeometry, RawShaderMaterial, GLSL3, AdditiveBlending, Group, Vector3 } from '../lib/three.min.js';
import { HEAD, HASH, NOISE, LIGHT } from '../core/glsl.js';

const U = v => ({ value: v });

export class Orb {
  constructor(light) {
    this.group = new Group();
    this.u = { ...light, uTime: U(0), uCharge: U(0), uAt: U(new Vector3()), uSize: U(1), uShow: U(1) };
    this.core = new Mesh(new SphereGeometry(.40, 40, 28), new RawShaderMaterial({
      glslVersion: GLSL3, uniforms: this.u,
      vertexShader: HEAD + /* glsl */`
in vec3 position; uniform mat4 viewMatrix, projectionMatrix; uniform vec3 uAt; uniform float uSize, uShow; out vec3 vP, vN;
void main() { vN = normalize(position); vP = uAt + position * uSize * uShow; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`,
      fragmentShader: HEAD + HASH + NOISE + LIGHT + /* glsl */`
in vec3 vP, vN; uniform float uTime, uCharge; layout(location = 0) out vec4 o;
void main() {
  vec3 V = normalize(uEye - vP), N = normalize(vN); float nv = sat(dot(N, V));
  vec3 q = N * 2.1 + vec3(0., uTime * .22, uTime * .13); float n = fbm(q + fbm(q * 1.7) * 1.4);
  vec3 c = nacreRamp(n * 1.1 + (1. - nv) * .5 + uTime * .03);
  c = mix(vec3(1., .93, .80), c, .55) * (.55 + 1.3 * n) + uOrbCol * (1.1 * pow(nv, 1.6) + uCharge * 2.);
  c += envLight(reflect(-V, N), .05) * (.05 + .95 * pow(1. - nv, 4.)) * .8;
  o = vec4(c * 1.25, 1.);
}`,
    }));
    // 불꽃 테와 십자 빛살: 카메라를 바라보는 판
    this.glow = new Mesh(new PlaneGeometry(1, 1), new RawShaderMaterial({
      glslVersion: GLSL3, uniforms: this.u, transparent: true, blending: AdditiveBlending, depthWrite: false,
      vertexShader: HEAD + /* glsl */`
in vec3 position; uniform mat4 viewMatrix, projectionMatrix; uniform vec3 uAt; uniform float uSize; out vec2 vQ;
void main() { vQ = position.xy * 2.; vec4 v = viewMatrix * vec4(uAt, 1.); v.xy += position.xy * 7. * uSize; gl_Position = projectionMatrix * v; }`,
      fragmentShader: HEAD + HASH + NOISE + LIGHT + /* glsl */`
in vec2 vQ; uniform float uTime, uCharge, uShow; layout(location = 0) out vec4 o;
void main() {
  float r = length(vQ), a = atan(vQ.y, vQ.x), k = r * 4.5;
  float fl = vnoise(vec3(cos(a) * 2.4, sin(a) * 2.4, uTime * 1.3 - k * 1.5)) * .65 + vnoise(vec3(cos(a) * 6., sin(a) * 6., uTime * 2.4 - k * 2.6)) * .35;
  float flame = smoothstep(.95 + .9 * uCharge, .40, k - fl * (.75 + uCharge * 1.4)) * smoothstep(.30, .46, k);
  float halo = .05 / (r * r * 14. + .05) * smoothstep(1., .2, r);
  float ray = (exp(-abs(vQ.y) * 90.) * exp(-abs(vQ.x) * 4.5) + exp(-abs(vQ.x) * 90.) * exp(-abs(vQ.y) * 7.)) * .5;
  vec3 c = uOrbCol * (halo * .42 + ray * (.45 + uCharge)) + mix(vec3(1.5, .42, .10), vec3(1.4, 1., .55), fl) * flame * .26;
  o = vec4(c * uShow * (1. + uCharge * .8), 1.);
}`,
    }));
    this.core.frustumCulled = this.glow.frustumCulled = false; this.glow.renderOrder = 20;
    this.group.add(this.core, this.glow);
  }
}
