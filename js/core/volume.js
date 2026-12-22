// 절반 해상도로 빛과 구름을 적분하는 패스들: 물속 빛기둥, 구름바다
import { Vector2, Vector3, Vector4, Matrix4, WebGL3DRenderTarget, RGBAFormat, UnsignedByteType, LinearFilter, RepeatWrapping } from '../lib/three.min.js';
import { Pass, target } from './pass.js';
import { HASH, LIGHT } from './glsl.js';

const U = v => ({ value: v });

const RAY = /* glsl */`
uniform sampler2D tDepth; uniform mat4 uUnproject; uniform float uTime, uSeed;
vec3 ray(out float far) {
  float z = texture(tDepth, vUv).r; vec4 h = uUnproject * vec4(vUv * 2. - 1., z * 2. - 1., 1.); vec3 v = h.xyz / h.w - uEye; far = length(v); return v / far;
}
float jitter() { return fract(52.9829189 * fract(dot(gl_FragCoord.xy + uSeed * 5.588238, vec2(.06711056, .00583715)))); }
`;

// 이어 붙여도 표가 나지 않는 3차원 구름 결: R 뭉게뭉게, G 잔결
function cloudNoise(renderer, size = 64) {
  const t = new WebGL3DRenderTarget(size, size, size, { depthBuffer: false, format: RGBAFormat, type: UnsignedByteType });
  t.texture.minFilter = t.texture.magFilter = LinearFilter; t.texture.wrapS = t.texture.wrapT = t.texture.wrapR = RepeatWrapping;
  const pass = new Pass(HASH + /* glsl */`
uniform float uZ; out vec4 o;
float worley(vec3 p, float n) { p *= n; vec3 i = floor(p), f = fract(p); float d = 1.; for (int z = -1; z < 2; z++) for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec3 g = vec3(x, y, z), r = g + h33(mod(i + g, n) + 7.3) - f; d = min(d, dot(r, r)); } return 1. - sqrt(d); }
float grad(vec3 p, float n) { p *= n; vec3 i = floor(p), f = fract(p), u = f * f * f * (f * (f * 6. - 15.) + 10.); float s = 0.; for (int k = 0; k < 8; k++) { vec3 c = vec3(k & 1, (k >> 1) & 1, k >> 2), w = mix(1. - u, u, c); s += w.x * w.y * w.z * dot(h33(mod(i + c, n) + 1.7) * 2. - 1., f - c); } return s; }
void main() {
  vec3 p = vec3(vUv, uZ);
  float w = worley(p, 4.) * .625 + worley(p, 8.) * .25 + worley(p, 16.) * .125, g = grad(p, 4.) * .6 + grad(p, 8.) * .3 + grad(p, 16.) * .15;
  o = vec4(sat(w * .85 + g * .55), sat(worley(p, 10.) * .6 + worley(p, 20.) * .4), sat(g + .5), 1.);
}`, { uZ: U(0) });
  for (let i = 0; i < size; i++) { pass.u.uZ.value = (i + .5) / size; renderer.setRenderTarget(t, i); renderer.render(pass.mesh, pass.camera); }
  renderer.setRenderTarget(null); pass.dispose();
  return t;
}

export class Volume {
  constructor(renderer, light, { steps = 34, ripple } = {}) {
    this.renderer = renderer; this.light = light; this.steps = steps;
    this.common = { ...light, tDepth: U(null), uUnproject: U(new Matrix4()), uTime: U(0), uSeed: U(0) };
    this.shafts = 0; this.clouds = 0; this.ripple = ripple;
    this.mix = new Pass(/* glsl */`
uniform sampler2D tMap, tVol; uniform vec2 uPx; out vec4 o;
void main() { vec4 v = vec4(0.); for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) v += texture(tVol, vUv + uPx * vec2(x, y)); v /= 9.;                        // 3×3 으로 고르면 흩뿌린 표본의 무늬가 사라진다
  o = vec4(texture(tMap, vUv).rgb * v.a + v.rgb, 1.); }`, { tMap: U(null), tVol: U(null), uPx: U(new Vector2()) });
  }
  // 물결이 모은 빛이 물속으로 뻗는 기둥
  #shaft() {
    return this.shaftPass ??= new Pass(HASH + LIGHT + RAY + /* glsl */`
uniform float uAmount, uLevel; uniform vec3 uTint; out vec4 o;
float caustic(vec2 p) {
  mat2 m = mat2(.8, .6, -.6, .8); float a = 0.; float t = uTime * .35; p *= .42;
  for (int i = 0; i < 3; i++) { p = m * p * 1.27 + vec2(t * .6, -t * .4); vec2 q = p + .8 * vec2(sin(p.y * 1.3 + t * 1.7), cos(p.x * 1.1 - t * 1.3)); a += abs(sin(q.x) * sin(q.y)); }
  return pow(sat(1.06 - a * .74), 5.) * 2.2;
}
void main() {
  float far; vec3 d = ray(far); far = min(far, 62.); float dt = far / 20., t = dt * jitter(), s = 0.;
  vec3 L = uMoonDir; float ph = .35 + 1.3 * pow(sat(dot(d, L)), 3.);
  for (int i = 0; i < 20; i++) { vec3 p = uEye + d * t; float dep = uLevel - p.y; if (dep > 0.) s += caustic(p.xz + L.xz / L.y * dep) * exp(-dep * .052 - t * .030) * dt; t += dt; }
  o = vec4(uTint * s * uAmount * ph, 1.);
}`, { ...this.common, uAmount: U(1), uLevel: U(-5), uTint: U(new Vector3(.030, .128, .140)) });
  }
  // 달빛 아래 구름바다. 용이 지나간 자리는 물결판(tRipple)에 고랑으로 남는다
  #cloud() {
    this.noise ??= cloudNoise(this.renderer);
    return this.cloudPass ??= new Pass(`#define STEPS ${this.steps}\n` + HASH + LIGHT + RAY + /* glsl */`
uniform sampler3D tNoise; uniform sampler2D tRipple; uniform vec4 uRipple; uniform float uAmount, uTop, uDrift; uniform vec3 uLit, uShade; out vec4 o;
float field(vec3 p, bool fine) {
  float base = uTop - 9.;
  float big = textureLod(tNoise, vec3(p.x + uDrift, p.z, uTime * .6) * .0075, 0.).r, top = uTop - 5.5 + 7.5 * smoothstep(.30, .85, big);
  vec2 q = (p.xz - uRipple.xy) / (uRipple.z * 2.) + .5; if (all(greaterThan(q, vec2(.01))) && all(lessThan(q, vec2(.99)))) top += textureLod(tRipple, q, 0.).x * 9.;
  float h = (p.y - base) / max(top - base, .5); if (h < 0. || h > 1.15) return 0.;
  float n = textureLod(tNoise, vec3(p.x + uDrift, p.y * 1.25, p.z) * .036 + vec3(0., -uTime * .004, 0.), 0.).r;
  float d = n - mix(.18, .80, h * h);
  if (fine && d > -.12) d -= (1. - textureLod(tNoise, vec3(p.x + uDrift * 1.1, p.y, p.z) * .13, 0.).g) * .20;
  return sat(d * 3.4);
}
void main() {
  float far; vec3 d = ray(far); vec3 c = vec3(0.); float T = 1.;
  float a = (uTop + 2.4 - uEye.y) / d.y, b = (uTop - 9. - uEye.y) / d.y, t0 = max(0., min(a, b)), t1 = min(max(a, b), min(far, 230.));
  if (uEye.y < uTop + 2.4 && uEye.y > uTop - 9.) t0 = 0.;
  if (t1 > t0 && max(a, b) > 0.) {
    float L = t1 - t0, dt = max(L / float(STEPS) * .62, .30), t = t0 + dt * jitter(), m = dot(d, uMoonDir);
    float ph = mix(.55, 3.4 * pow(sat(m * .5 + .5), 9.) + .5, .8);
    for (int i = 0; i < STEPS; i++) {
      if (t > t1 || T < .02) break; vec3 p = uEye + d * t; float k = field(p, true);
      if (k > .004) {
        float s = field(p + uMoonDir * 1.5, false) + field(p + uMoonDir * 4.2, false) * 1.6, lit = exp(-s * 1.35);
        vec3 Lo = uOrb.xyz - p; float od = dot(Lo, Lo);
        vec3 e = uLit * (lit * ph + .10) + uShade * (.45 + .55 * sat((p.y - uTop + 8.) / 9.)) + uOrbCol * uOrb.w * 1.4 / (1. + od * .10) + uFlash * vec3(.6, .7, 1.) * .5;
        float x = exp(-k * dt * .62); vec3 f = mix(hazeCol(d) * 1.4, e, exp(-t * .0105)); c += f * (1. - x) * T; T *= x;
      }
      t += dt * (1. + t * .010) * (k > .004 ? .75 : 1.35);
    }
  }
  o = vec4(c * uAmount, mix(1., T, uAmount));
}`, { ...this.common, tNoise: U(this.noise.texture), tRipple: U(null), uRipple: U(new Vector4()), uAmount: U(1), uTop: U(-4), uDrift: U(0), uLit: U(new Vector3(.62, .66, .74)), uShade: U(new Vector3(.030, .040, .075)) });
  }
  // 미리 컴파일해 두면 장면이 바뀔 때 멈칫하지 않는다
  *passes() { yield this.#shaft(); yield this.#cloud(); yield this.mix; }
  resize(w, h, scale = .5) { this.half?.dispose(); this.full?.dispose(); this.half = target(w * scale, h * scale); this.full = target(w, h); this.mix.u.uPx.value.set(1 / this.half.width, 1 / this.half.height); }
  get active() { return this.shafts > .004 || this.clouds > .004; }
  render(hdr, camera, time) {
    if (!this.active) return hdr;
    const pass = this.clouds > .004 ? this.#cloud() : this.#shaft(), c = this.common;
    c.tDepth.value = hdr.depthTexture; c.uUnproject.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse); c.uTime.value = time; c.uSeed.value = (c.uSeed.value + 1) % 16;
    pass.u.uAmount.value = this.clouds > .004 ? this.clouds : this.shafts; if (pass === this.shaftPass) pass.u.uLevel.value = this.shaftLevel ?? -5; else pass.u.uTop.value = 61;
    pass.render(this.renderer, this.half);
    this.mix.u.tMap.value = hdr.texture; this.mix.u.tVol.value = this.half.texture; this.mix.render(this.renderer, this.full);
    return this.full;
  }
}
