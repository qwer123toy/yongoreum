// 자개 조각 사이로 비치는 검은 옻칠 몸. 조각이 다 모이면 나타나고 흩어지면 사라진다
import { InstancedBufferGeometry, BufferAttribute, Mesh, RawShaderMaterial, GLSL3, DoubleSide, Vector4 } from '../lib/three.min.js';
import { HEAD, HASH, NOISE, LIGHT, SPINE } from '../core/glsl.js';

export function tube(radius, length, squash = 1, rows = 240, around = 20) {
  const n = rows * around, position = new Float32Array(n * 3), normal = new Float32Array(n * 3), s = new Float32Array(n), index = new Uint32Array((rows - 1) * around * 6);
  for (let i = 0, q = 0; i < rows; i++) for (let j = 0; j < around; j++) {
    const o = i * around + j, a = j / around * Math.PI * 2, l = i / (rows - 1) * length, r = radius(l) * .955;
    position.set([Math.sin(a) * r * squash, Math.cos(a) * r, 0], o * 3); normal.set([Math.sin(a), Math.cos(a), 0], o * 3); s[o] = l;
    if (i < rows - 1) { const k = i * around + (j + 1) % around; index.set([o, k, o + around, k, k + around, o + around], q); q += 6; }
  }
  return { position, normal, s, index };
}

export class Body {
  constructor(parts, light, spine) {
    let v = 0, t = 0; for (const p of parts) { v += p.s.length; t += p.index.length; }
    const position = new Float32Array(v * 3), normal = new Float32Array(v * 3), s = new Float32Array(v), kind = new Float32Array(v), index = new Uint32Array(t);
    let o = 0, q = 0;
    for (const p of parts) {
      position.set(p.position, o * 3); normal.set(p.normal, o * 3); s.set(p.s, o); if (p.kind) kind.set(p.kind, o);
      for (let i = 0; i < p.index.length; i++) index[q + i] = p.index[i] + o;
      o += p.s.length; q += p.index.length;
    }
    const g = new InstancedBufferGeometry(); g.instanceCount = 1;
    g.setAttribute('position', new BufferAttribute(position, 3)); g.setAttribute('normal', new BufferAttribute(normal, 3)); g.setAttribute('along', new BufferAttribute(s, 1)); g.setAttribute('kind', new BufferAttribute(kind, 1)); g.setIndex(new BufferAttribute(index, 1));
    this.u = { ...light, tSpine: { value: spine.texture }, uSpine: { value: spine.info }, uWag: { value: new Vector4(0, 1, 1, 1) }, uTime: { value: 0 }, uShow: { value: 1 }, uAnger: { value: 0 }, uLittle: { value: 1 } };
    this.mesh = new Mesh(g, new RawShaderMaterial({
      glslVersion: GLSL3, side: DoubleSide, uniforms: this.u,
      vertexShader: HEAD + SPINE + /* glsl */`
in vec3 position, normal; in float along, kind;
uniform mat4 projectionMatrix, viewMatrix; uniform vec4 uWag; uniform float uTime, uShow, uLittle;       // 뒤따르는 용들은 uLittle 배로 작다
out vec3 vP, vN, vL, vI; out float vK;
void main() {
  vec3 o, r, u, f, l = position; float k = uWag.w * (gl_InstanceID > 0 ? uLittle : 1.), s = along * k;
  spineAt(s + float(gl_InstanceID) * 1000., o, r, u, f);
  l *= k * mix(.35, 1., uShow);
  l.x += sin(s * uWag.y - uTime * uWag.z) * uWag.x * smoothstep(0., 3.5, s);
  vP = o + r * l.x + u * l.y + f * l.z; vN = r * normal.x + u * normal.y + f * normal.z; vL = position + vec3(0., 0., -along); vI = normal; vK = kind;
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
}`,
      fragmentShader: HEAD + HASH + NOISE + LIGHT + /* glsl */`
in vec3 vP, vN, vL, vI; in float vK; uniform float uShow, uTime, uAnger; layout(location = 0) out vec4 o;
void main() {
  cut(vP);
  if (vnoise(vL * 2.6) > uShow * 1.05) discard;
  if (vK > 1.5) {                                     // 이빨과 발톱: 윤나는 상아
    vec3 V = normalize(uEye - vP), N = normalize(vN); if (dot(N, V) < 0.) N = -N;
    float g = vnoise(vL * vec3(9., 2.5, 9.)) - .5;
    o = vec4(applyFog(shadeShell(vP, N, V, Shell(.33, -.85, .05, .16, 1.15), g, .5), vP), 1.); return;
  }
  if (abs(vK) > .5) {                                 // 눈: 세로 동공, 결이 있는 호박색 홍채
    vec3 l = normalize(vI); float r = length(l.xy), a = atan(l.y, l.x), slit = abs(l.x) / max(.02, .19 * sqrt(max(0., 1. - l.y * l.y * 3.4)));
    float str = vnoise(vec3(cos(a) * 7., sin(a) * 7., r * 3.)) * .6 + vnoise(vec3(cos(a) * 19., sin(a) * 19., r * 5.)) * .4;
    vec3 iris = mix(vec3(2.6, 1.15, .18), vec3(1.2, .22, .02), smoothstep(.12, .56, r)) * (.55 + .9 * str); iris = mix(iris, vec3(3.2, .10, .03) * (.6 + .8 * str), uAnger);
    vec3 e = mix(iris, vec3(.10, .035, .02) + vec3(.35, .22, .10) * .12, smoothstep(.54, .62, r)); e *= smoothstep(.85, 1.25, slit) * .97 + .03;
    vec3 V = normalize(uEye - vP), N = normalize(vN);
    vec3 n = normalize(vP - (vP - N)); e += envLight(reflect(-V, n), .06) * .10 * step(.0, dot(V, n));
    o = vec4(applyFog(e * smoothstep(.95, .75, r), vP), 1.); return;
  }
  vec3 V = normalize(uEye - vP), N = normalize(vN); if (dot(N, V) < 0.) N = -N;
  float f = .035 + .965 * pow(1. - sat(dot(N, V)), 5.);
  vec3 Lo = uOrb.xyz - vP; float d2 = dot(Lo, Lo); Lo *= inversesqrt(d2);
  vec3 c = envLight(reflect(-V, N), .12) * f * .55 + vec3(.006, .005, .005) + uOrbCol * uOrb.w / (1. + d2 * .06) * (.012 * sat(dot(N, Lo)) + .5 * f * pow(sat(dot(reflect(-V, N), Lo)), 40.));
  o = vec4(applyFog(c, vP), 1.);
}`,
    }));
    this.mesh.frustumCulled = false;
  }
}
