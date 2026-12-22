// 검은 물: 옻칠한 거울. 물결 방정식을 GPU로 풀어 파문을 만들고, 뒤집은 세상을 비춘다
import { DoubleSide, PerspectiveCamera, Matrix4, Vector2, Vector4, LinearFilter, FloatType, HalfFloatType } from '../lib/three.min.js';
import { HASH, NOISE, LIGHT } from '../core/glsl.js';
import { U, shaderMesh, grid } from '../core/mesh.js';
import { Pass, target } from '../core/pass.js';

const DROPS = 14;

// 폭풍의 너울과 물기둥 둘레의 소용돌이: 높이와 기울기
const WAVES = /* glsl */`
uniform float uWave; uniform vec4 uVortex;
float waves(vec2 p, out vec2 s) {
  float h = 0.; s = vec2(0.);
  if (uWave > .001) {
    vec2 d = normalize(vec2(1., .35)); float k = .20, a = 1.;
    for (int i = 0; i < 6; i++) { float f = dot(d, p) * k + uTime * sqrt(9.8 * k) * .8 + float(i) * 1.9, e = exp(sin(f) - 1.); h += a * e; s += a * e * cos(f) * k * d; d = mat2(.62, .785, -.785, .62) * d; k *= 1.42; a *= .64; }
    h = (h - 1.) * uWave; s *= uWave;
  }
  if (uVortex.z > .001) {
    vec2 q = p - uVortex.xy; float r = length(q) + 1e-3, a = 6. * exp(-r * r / 6.), b = -1.8 * exp(-(r - 8.) * (r - 8.) / 22.);
    h += uVortex.z * (a + b); s += uVortex.z * q / r * (a * -r / 3. + b * -(r - 8.) / 11.);
  }
  return h;
}
`;

// 셰이더의 waves 와 같은 너울의 높이 (uWave 를 곱하기 전). 눈이 물마루에 묻히지 않게 할 때 쓴다
export function swellAt(x, z, time) {
  let dx = 1 / Math.hypot(1, .35), dz = .35 * dx, k = .2, a = 1, h = -1;
  for (let i = 0; i < 6; i++) { h += a * Math.exp(Math.sin((dx * x + dz * z) * k + time * Math.sqrt(9.8 * k) * .8 + i * 1.9) - 1); [dx, dz] = [.62 * dx - .785 * dz, .785 * dx + .62 * dz]; k *= 1.42; a *= .64; }
  return h;
}

export class Water {
  constructor(light, { size = 256, half = 40, center = [0, -8], floatLinear = true } = {}) {
    this.level = -5;
    this.sim = [0, 1].map(() => target(size, size, { type: floatLinear ? FloatType : HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter }));
    this.map = new Vector4(center[0], center[1], half, 1);
    this.drops = Array.from({ length: DROPS }, () => new Vector4());
    this.next = 0;
    this.pass = new Pass(/* glsl */`
uniform sampler2D tMap; uniform vec4 uMap, uDrop[${DROPS}]; uniform float uKeep; out vec4 o;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy), m = textureSize(tMap, 0) - 1;
  vec2 c = texelFetch(tMap, p, 0).xy;
  float n = (texelFetch(tMap, clamp(p + ivec2(1, 0), ivec2(0), m), 0).x + texelFetch(tMap, clamp(p - ivec2(1, 0), ivec2(0), m), 0).x + texelFetch(tMap, clamp(p + ivec2(0, 1), ivec2(0), m), 0).x + texelFetch(tMap, clamp(p - ivec2(0, 1), ivec2(0), m), 0).x) * .25;
  float v = (c.y + (n - c.x) * 1.7) * uKeep, h = (c.x + v) * .9985;
  vec2 w = (vUv - .5) * 2. * uMap.z + uMap.xy;
  for (int i = 0; i < ${DROPS}; i++) if (uDrop[i].w != 0.) { float d = length(w - uDrop[i].xy) / uDrop[i].z; h += uDrop[i].w * exp(-d * d * 2.) * .5; }
  vec2 e = abs(vUv - .5) * 2.; float edge = smoothstep(1., .88, max(e.x, e.y)); o = vec4(vec2(h, v) * mix(.92, 1., edge), 0., 1.);
}`, { tMap: U(null), uMap: U(this.map), uDrop: U(this.drops), uKeep: U(.988) });
    this.u = {
      ...light, tRipple: U(this.sim[0].texture), tMirror: U(null), uMap: U(this.map), uRes: U(new Vector2(1, 1)), uTime: U(0), uLevel: U(this.level), uMirror: U(1), uCalm: U(1), uDeep: U(new Vector2(.004, .0036)), uWave: U(0), uVortex: U(new Vector4(0, -4, 0, 0)), uSkyGlow: U(new Vector4(.1, .14, .18, 1)),
    };
    this.mesh = shaderMesh(grid(120, 150), {
      uniforms: this.u, side: DoubleSide,
      vertex: `uniform float uTime;${WAVES}` + /* glsl */`
in vec2 uv; uniform mat4 viewMatrix, projectionMatrix; uniform float uLevel; uniform vec3 uEye; out vec3 vP;
void main() { float a = uv.x * TAU, r = 1000. * pow(uv.y, 4.); vec2 s; vP = vec3(uEye.x + cos(a) * r, uLevel, uEye.z + sin(a) * r); vP.y += waves(vP.xz, s) * smoothstep(400., 60., r); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`,
      fragment: HASH + NOISE + LIGHT + /* glsl */`
in vec3 vP; uniform sampler2D tRipple, tMirror; uniform vec4 uMap, uSkyGlow; uniform vec2 uRes, uDeep; uniform float uTime, uMirror, uCalm; layout(location = 0) out vec4 o;
${WAVES}
vec2 slope(vec2 p) {
  vec2 q = (p - uMap.xy) / (uMap.z * 2.) + .5, s = vec2(0.);
  if (all(greaterThan(q, vec2(.004))) && all(lessThan(q, vec2(.996)))) { float e = 1. / float(textureSize(tRipple, 0).x); float h = texture(tRipple, q).x; s = vec2(texture(tRipple, q + vec2(e, 0.)).x - h, texture(tRipple, q + vec2(0., e)).x - h) / (e * uMap.z * 2.) * uMap.w; }
  return s;
}
float swell(vec2 p) { return vnoise2(p * .16 + uTime * .10) + .5 * vnoise2(p * .37 - uTime * .13) + .22 * vnoise2(p * vec2(.9, 1.4) + uTime * .3); }
void main() {
  vec3 V = uEye - vP; float dist = length(V); V /= dist;
  float near = exp(-dist * .018);
  vec2 s = slope(vP.xz), e = vec2(.12, 0.); float h = swell(vP.xz);
  s += vec2(swell(vP.xz + e.xy) - h, swell(vP.xz + e.yx) - h) / .12 * .10 * uCalm * (.25 + .75 * near);
  vec2 ws; float wh = waves(vP.xz, ws); s += ws * smoothstep(420., 60., dist);
  vec3 N = normalize(vec3(-s.x, 1., -s.y)); bool under = V.y < 0. && uWave < .001; if (under) N = -N;   // 폭풍 바다에서 눈높이보다 솟은 물마루는 밖에서 본 물이다
  float nv = sat(dot(N, V));
  if (under) {                                        // 물속에서 올려다본 수면: 둥근 하늘창과 그 바깥의 거울
    vec3 T = refract(-V, N, 1.33); float win = dot(T, T) > .5 ? 1. - pow(1. - sat(-dot(T, N)), 4.) : 0.;
    vec3 sky = envLight(T, .35) * 1.5 + uSkyGlow.rgb * uSkyGlow.w, wall = uFogCol * 1.6 + vec3(.002, .010, .012);
    vec3 c = mix(wall, sky, win); float g = pow(sat(dot(T, uMoonDir)), 60.); c += uMoonCol * g * win * 1.6;
    o = vec4(mix(hazeCol(-V), c, exp(-dist * uFogDen * .8)), 1.); return;
  }
  float f = .022 + .978 * pow(1. - nv, 5.);
  vec2 uv = gl_FragCoord.xy / uRes + N.xz * vec2(.55, .9) * (.25 + .75 * near) * .22;
  vec3 mir = texture(tMirror, clamp(uv, .002, .998)).rgb; if (uWave > .001) mir = mix(mir, hazeCol(reflect(-V, N)), smoothstep(.02, -.03, V.y));   // 비침 그림에는 수평선 위가 없다
  vec3 c = vec3(uDeep, uDeep.y) + mir * mix(.55, 1., f) * mix(.36, 1., sqrt(f)) * uMirror * vec3(.92, .97, 1.);
  vec3 R = reflect(-V, N), Lo = uOrb.xyz - vP; float d2 = dot(Lo, Lo); Lo /= sqrt(d2);
  c += uMoonCol * pow(sat(dot(R, uMoonDir)), 340.) * .30 + uOrbCol * uOrb.w * (pow(sat(dot(R, Lo)), 90.) * .8 + .012) / (1. + d2 * .08);
  if (uWave > .001) {                                 // 폭풍 바다: 깊은 물빛, 부서지는 흰 물결, 물기둥으로 감기는 거품
    float t = sat(wh / uWave * .5 + .35), n = vnoise2(vP.xz * 1.7 + uTime * .4) * .6 + vnoise2(vP.xz * 4.3 - uTime * .7) * .4;
    c += vec3(.004, .016, .019) * t * t * 2.5 * min(uWave, 1.) + uFlash * vec3(.10, .13, .19) * (.4 + n);
    float foam = smoothstep(.62, .95, t + (n - .5) * .55) * .55;
    vec2 q = vP.xz - uVortex.xy; float r = length(q), an = atan(q.y, q.x); foam += uVortex.z * exp(-r * .055) * smoothstep(.52, .95, n * .7 + .5 + .5 * sin(an * 4. - log(r + 1.) * 7. - uTime * 4.) - .25) * .7;
    c += (vec3(.10, .125, .13) + uMoonCol * .10 + uFlash * .5) * foam * smoothstep(.1, .9, n);
  }
  o = vec4(mix(hazeCol(-V), c, exp(-dist * uFogDen * 1.3)), 1.);
}`,
    });
    this.camera = new PerspectiveCamera(); this.camera.matrixAutoUpdate = false; this.camera.matrixWorldAutoUpdate = false;
    this.flipM = new Matrix4(); this.flip = 0; this.debt = 0;
  }
  drop(x, z, r, power) { this.drops[this.next = (this.next + 1) % DROPS].set(x, z, r, power); }
  step(renderer, dt) {
    this.debt = Math.min(3, this.debt + dt * 60);
    while (this.debt >= 1) {
      this.debt--; this.pass.u.tMap.value = this.sim[this.flip].texture; this.flip = 1 - this.flip;
      this.pass.render(renderer, this.sim[this.flip]); this.drops.forEach(d => { d.w = 0; });
    }
    this.u.tRipple.value = this.sim[this.flip].texture;
  }
  get ripple() { return this.sim[this.flip].texture; }
  resize(w, h) { this.mirror?.dispose(); this.mirror = target(w, h, { depthBuffer: true, samples: 0 }); this.u.tMirror.value = this.mirror.texture; }
  // 수면에 대해 뒤집은 카메라
  reflectCamera(cam) {
    const W = this.level, m = this.flipM.set(1, 0, 0, 0, 0, -1, 0, 2 * W, 0, 0, 1, 0, 0, 0, 0, 1), c = this.camera;
    c.projectionMatrix.copy(cam.projectionMatrix); c.projectionMatrixInverse.copy(cam.projectionMatrixInverse);
    c.matrixWorldInverse.multiplyMatrices(cam.matrixWorldInverse, m); c.matrixWorld.copy(c.matrixWorldInverse).invert();
    return c;
  }
}
