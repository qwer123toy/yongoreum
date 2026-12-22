// 자개 조각 시스템: 위치·속도·회전을 GPU 텍스처에서 계산하고, 조각마다 다각형 하나로 그린다
import {
  WebGLRenderTarget, DataTexture, FloatType, HalfFloatType, RGBAFormat, NearestFilter, RawShaderMaterial, GLSL3, DoubleSide,
  InstancedBufferGeometry, BufferGeometry, Float32BufferAttribute, Mesh, Points, OrthographicCamera, NoBlending, Matrix4, Vector2, Vector3, Vector4, Sphere, DataUtils,
} from '../lib/three.min.js';
import { HEAD, HASH, NOISE, ROT, LIGHT, SPINE } from '../core/glsl.js';
import { AMBIENT_GLSL, ambientUniforms } from './ambient.js';

const tex = (data, w, h, type) => {
  const t = new DataTexture(data, w, h, RGBAFormat, type);
  t.minFilter = t.magFilter = NearestFilter; t.needsUpdate = true;
  return t;
};
const half = src => { const o = new Uint16Array(src.length); for (let i = 0; i < src.length; i++) o[i] = DataUtils.toHalfFloat(src[i]); return o; };

const EVAL = /* glsl */`
struct Goal { vec3 p, n, t; float size; };
// B 가 참이면 두 번째 모양, 아니면 첫 번째 모양에서 조각 i 가 있어야 할 자리
void shapeGoal(bool B, vec4 rnd, int i, inout Goal g) {
  if (i >= (B ? uCntB : uCntA)) {                    // 모양에 쓰이지 않은 조각은 배경이 된다. 번호는 뒤에서부터 센다
    ambient(B ? uAmbB : uAmbA, rnd, float(textureSize(tPos, 0).x * textureSize(tPos, 0).y - 1 - i), g.p, g.n, g.t, g.size); return;
  }
  ivec2 tc = ivec2(i % 512, i / 512); vec4 a; vec3 bn, ct; float sway;
  if (B) { a = texelFetch(tB0, tc, 0); bn = texelFetch(tB1, tc, 0).xyz; ct = texelFetch(tB2, tc, 0).xyz; sway = texelFetch(tB3, tc, 0).w; }
  else { a = texelFetch(tA0, tc, 0); bn = texelFetch(tA1, tc, 0).xyz; ct = texelFetch(tA2, tc, 0).xyz; sway = texelFetch(tA3, tc, 0).w; }
  mat4 M = B ? uMatB : uMatA; vec4 wag = B ? uWagB : uWagA;
  g.size = 1.;
  if (a.w < -.9) {
    g.p = (M * vec4(a.xyz, 1.)).xyz; g.n = normalize(mat3(M) * bn); g.t = normalize(mat3(M) * ct);
    if (sway > 0.) g.p += g.n * sin(uTime * 1.3 + a.x * 2. + a.y * 1.7) * sway;
    return;
  }
  float k = wag.w, along = a.w - 1000. * floor((a.w + 100.) / 1000.);             // 몸 크기, 그 용의 머리에서 잰 거리
  vec3 o, r, u, f; spineAt(a.w * k, o, r, u, f);
  float w = sin(along * wag.y - uTime * wag.z) * wag.x * smoothstep(0., 3.5, along);
  vec3 l = a.xyz;
  if (sway > 0.) {
    float q = along * .55 - l.z * .4;
    l += sway * vec3(sin(uTime * 1.9 - q * 1.5 + l.y * .8), .8 * cos(uTime * 1.5 - q * 1.3 + l.x * .7), .3 * sin(uTime * 1.2 - q));
    l += sway * .35 * vec3(sin(uTime * 4.1 - q * 3.7 + l.x), cos(uTime * 3.7 - q * 4.1 + l.y), 0.);
  }
  l.x += w; l *= k; g.size = k;
  g.p = o + r * l.x + u * l.y + f * l.z;
  float dw = cos(along * wag.y - uTime * wag.z) * wag.x * wag.y;   // 휘는 만큼 법선도 돌린다
  bn.z += bn.x * dw; ct.x -= ct.z * dw;
  g.n = normalize(r * bn.x + u * bn.y + f * bn.z);
  g.t = normalize(r * ct.x + u * ct.y + f * ct.z);
}`;

// 셈은 정점 셰이더가 한다: 조각마다 점 하나를 찍어 텍스처 한 칸을 채운다.
// (픽셀 셰이더로 세 장에 한꺼번에 적으면 Windows 에서 첫 실행 때 화면이 몇 초 멈춘다)
const SIM = HEAD + HASH + NOISE + ROT + SPINE + /* glsl */`
flat out vec4 oPos, oVel, oRot;
uniform sampler2D tPos, tVel, tA0, tA1, tA2, tA3, tB0, tB1, tB2, tB3;
uniform float uTime, uDt, uMix, uMixPrev, uRebase, uJolt, uWarp, uSwirl, uDrag, uSame;
uniform int uAmbA, uAmbB, uCntA, uCntB;
uniform mat4 uMatA, uMatB;
uniform vec4 uWagA, uWagB;
uniform vec4 uBlast; uniform float uBlastR;
uniform vec3 uWind, uGrav; uniform float uGust, uHold;
uniform vec3 uPearl;
` + AMBIENT_GLSL + EVAL + /* glsl */`
void main() {
  int i = gl_VertexID, W = textureSize(tPos, 0).x; ivec2 tc = ivec2(i % W, i / W); float id = float(i);
  gl_Position = vec4((vec2(tc) + .5) / float(W) * 2. - 1., 0., 1.); gl_PointSize = 1.;
  vec4 P = texelFetch(tPos, tc, 0), V = texelFetch(tVel, tc, 0);
  vec4 rnd = h41(id + .37);
  float lock = P.w, act = V.w;
  float on = step(rnd.x * .998 + .001, uMix), was = step(rnd.x * .998 + .001, uMixPrev);
  bool stay = i < min(uCntA, uCntB) ? float(i) < uSame : i >= max(uCntA, uCntB) && uAmbA == uAmbB;
  if (uRebase > .5) { act = on; was = on; if (uJolt > .5) lock = min(lock, -.3 * rnd.y); }
  if (stay) was = on;
  if (on != was) lock = min(lock, -.34 * rnd.y);
  act = clamp(act + sign(on - act) * uDt * 1.4, 0., 1.);

  Goal g;
  shapeGoal(on > .5, rnd, i, g);

  vec3 p = P.xyz, v = V.xyz;
  if (uWarp > .5) { p = g.p + (rnd.yzw - .5) * 9.; v = vec3(0.); lock = .20 + .55 * rnd.x; }       // 장면을 건너뛰면 새 자리 둘레에서 바로 모인다

  // 꾹 누르면 일부가 여의주로 빨려 든다
  float pull = uHold * step(rnd.y, .12 + .38 * uHold);
  if (pull > 0.) {
    float a = uTime * (5. + 5. * rnd.z) + rnd.w * TAU, h = (rnd.z - .5) * PI, rr = 1.1 + 2.6 * rnd.w * (1.15 - uHold * .6);
    vec3 s = vec3(cos(a) * cos(h), sin(h) * .9, sin(a) * cos(h));
    g.p = mix(g.p, uPearl + qrot(qaxis(normalize(vec3(.4, 1., .2)), rnd.x * 2.), s) * rr, pull);
    lock = min(lock, .62);
  }
  if (uBlast.w > 0. && (uBlast.w > .5 || i >= (on > .5 ? uCntB : uCntA))) {
    vec3 d = p - uBlast.xyz; float L = length(d), f = uBlast.w * exp(-L * L / (uBlastR * uBlastR));
    if (f > .03) { v += normalize(d + (rnd.yzw - .5) * 1.1) * f * (6. + 24. * rnd.y); lock = min(lock, -f * (.15 + .75 * rnd.z)); }
  }
  if (uGust > .01) {
    float e = vnoise(p * .22 + vec3(uTime * .8, 0., uTime * .5)) * uGust * 1.5;
    if (e > rnd.w * .9 + .12) lock = min(lock, -.12 * rnd.y);
    if (lock < .8) v += uWind * uDt * (.4 + rnd.z);
  }

  lock = min(1., lock + uDt * (lock < 0. ? .85 : .62));
  if (lock < 1.) {
    vec3 cu = curl(p * .15 + vec3(0., -uTime * .08, rnd.w * .25));
    if (lock < 0.) {
      v += (cu * 7. + uGrav) * uDt; v *= exp(-uDt * uDrag);
    } else {
      vec3 to = g.p - p; float L = length(to);
      vec3 want = to * (1.5 + 7. * lock * lock);
      want *= min(1., (24. + 60. * lock) / max(length(want), 1e-3));
      want += cu * uSwirl * (1. - lock) * min(L * .5, 5.);
      v = mix(v, want, 1. - exp(-uDt * (2. + 10. * lock)));
    }
    p += v * uDt;
    float follow = lock > 0. ? lock * lock * lock : 0.;
    p = mix(p, g.p, 1. - pow(1. - follow * .9999, uDt * 60.));
  } else {
    v = clamp((g.p - p) / max(uDt, 1e-3), -40., 40.); p = g.p;
  }

  vec4 qT = qbasis(normalize(cross(g.t, g.n)), g.t, g.n);
  vec4 qF = qaxis(normalize(rnd.yzw - .5), uTime * (1.2 + 3.4 * rnd.w) + id);
  float k = smoothstep(.3, 1., lock);
  vec4 q = normalize(mix(qF * (dot(qF, qT) < 0. ? -1. : 1.), qT, k));
  if (q.w < 0.) q = -q;
  float size = mix(max(g.size, .55), g.size, smoothstep(.2, .9, lock));

  oPos = vec4(p, lock); oVel = vec4(v, act); oRot = vec4(q.xyz, size);
}`;

const STORE = HEAD + /* glsl */`
flat in vec4 oPos, oVel, oRot; layout(location = 0) out vec4 a; layout(location = 1) out vec4 b; layout(location = 2) out vec4 c;
void main() { a = oPos; b = oVel; c = oRot; }`;

const VERT = HEAD + HASH + ROT + /* glsl */`
in vec3 position;                 // x 둘레 위치 0..1, y 0 중심 1 가장자리, z 번호
uniform sampler2D tPos, tVel, tRot, tA1, tA2, tA3, tB1, tB2, tB3;
uniform mat4 projectionMatrix, viewMatrix;
uniform vec3 uEye; uniform float uPixel, uTime; uniform int uCntA, uCntB, uKeepA, uKeepB, uSkip;
uniform sampler2D tImg; uniform vec4 uImg; uniform float uImgOn; uniform vec2 uImgMap;
out vec3 vP, vN; out vec2 vUv; flat out vec4 vM; flat out vec3 vS;
vec3 outline(float type, vec3 seed) {
  float a = position.x * TAU, e = position.y;
  if (type < .5) {                                    // 비늘: 끝이 둥근 부채꼴
    float s = sin(a), c = cos(a);
    return vec3(c * (s < 0. ? .36 : .5) * e, (s < 0. ? s * .42 : s * .60) * e, (1. - e) * .10);
  }
  if (type > 3.5) return vec3((abs(fract(position.x + .125) * 4. - 2.) < 1. ? 1. : -1.) * .055 * e, (fract(position.x) < .5 ? .5 : -.5) * e, 0.);   // 끊음질: 길게 자른 자개 실
  if (type < 1.5 || type > 2.95) {                    // 깨진 조각과 네모판
    bool tile = type > 2.95; float m = tile ? 4. : floor(3.6 + seed.x * 2.8), k = floor(position.z / 10. * m);
    float b = (k + (tile ? .5 : .75 * (fract(seed.y * 57. + k * .618) - .5))) / m * TAU;
    vec2 q = vec2(cos(b), sin(b)) * (tile ? .66 : .34 + .28 * fract(seed.z * 91. + k * .377)) * e;
    return vec3(q * (tile ? vec2(1.12, .9) : vec2(1.)), (1. - e) * .03);
  }
  float s = sin(a), c = cos(a), y = s * .5;           // 털: 양 끝이 가는 잎
  float w = (.028 + .19 * fract(type)) * pow(max(0., 1. - s * s), .5) * (1.15 - .5 * s);
  return vec3(sign(c) * w * e, y * e, (1. - e) * .03);
}
void read(bool B, int i, vec3 seed, float tone, vec3 P, out float size, out float type, out vec4 mat) {
  if (i >= (B ? uCntB : uCntA)) {
    if (textureSize(tPos, 0).x * textureSize(tPos, 0).y - 1 - i >= (B ? uKeepB : uKeepA)) { size = 0.; type = 1.; mat = vec4(0.); return; }      // 걷은 조각
    size = .05 + .07 * seed.y * seed.y; type = 1.; mat = vec4(fract(seed.x * 7.3) * .5 - .22, seed.z > .95 ? 1. : 0., 0., 0.);
    if (tone > 5.5) { size = .2; type = 2.86; float f = floor(float(textureSize(tPos, 0).x * textureSize(tPos, 0).y - 1 - i) / 44.); mat = vec4(.04 + .20 * h11(f * 1.7) - .30 * step(.74, h11(f * 3.1)) + seed.x * .05, step(.965, h11(f * 5.3)), .02, 0.); }
    else if (tone > 4.5) { size = .2; type = 4.; mat = vec4(.24 + (seed.x - .5) * .22, seed.z > .95 ? 1. : -.25, .05, 0.); }
    else if (tone > 3.5) { size = .2; type = 4.; mat = vec4(.16 * sin(P.x * .045 + P.y * .10 + uTime * .13) + .20 * sin(P.y * .16 - P.x * .03 + 2.) + (seed.x - .5) * .12 - .06, seed.z > .93 ? 1. : 0., .03, 0.); }
    return;
  }
  ivec2 c = ivec2(i % 512, i / 512);
  if (B) { size = texelFetch(tB1, c, 0).w; type = texelFetch(tB2, c, 0).w; mat = texelFetch(tB3, c, 0); }
  else { size = texelFetch(tA1, c, 0).w; type = texelFetch(tA2, c, 0).w; mat = texelFetch(tA3, c, 0); }
}
void main() {
  int W = textureSize(tPos, 0).x, i = gl_InstanceID; if (i >= max(uCntA, uCntB)) i += uSkip;
  ivec2 tc = ivec2(i % W, i / W);
  vec4 P = texelFetch(tPos, tc, 0), R = texelFetch(tRot, tc, 0);
  float m = smoothstep(0., 1., texelFetch(tVel, tc, 0).w);
  vec3 seed = h31(float(i) + .71);
  float tone = floor(R.w / 8.), sa, sb, ka, kb; vec4 ma, mb;
  if (R.w - tone * 8. < .004) { gl_Position = vec4(2., 2., 2., 1.); return; }
  if (m < .999) read(false, i, seed, tone, P.xyz, sa, ka, ma);
  if (m > .001) read(true, i, seed, tone, P.xyz, sb, kb, mb);
  if (m <= .001) { sb = sa; kb = ka; mb = ma; } else if (m >= .999) { sa = sb; ka = kb; ma = mb; }
  float size = mix(sa, sb, m), type = m < .5 ? ka : kb; vec4 mat = mix(ma, mb, m); float lum = 1.;
  if (size <= 0.) { gl_Position = vec4(2., 2., 2., 1.); return; }
  if (min(ma.w, mb.w) < -.5) {                        // 거울 조각: 비친 모습의 밝기와 색을 크기와 빛깔로 옮긴다
    vec4 c = textureLod(tImg, vec2(1., -1.) * (P.xy - uImg.xy) / uImg.zw + .5, 0.); float L = sat((dot(c.rgb, vec3(.30, .55, .15)) - uImgMap.x) * uImgMap.y), warm = c.r - c.b, k = step(mat.w, -.5) * uImgOn;
    lum = mix(1., .05 + 1.55 * pow(L, 1.35), k); size *= mix(1., .42 + .72 * smoothstep(0., .75, L), k);
    mat.x = mix(mat.x, .34 - .62 * (1. - L) + (seed.x - .5) * .10 - .32 * sat((c.b - c.g) * 3.) - .08 * sat((c.g - c.r) * 2.), k); mat.y = mix(mat.y, sat(warm * 2.6 - .10) * .72 - .25 * smoothstep(.72, 1., L), k);
    if (k > .5 && seed.y < sat((c.r - c.g) * 2.2 - .55) * step(.2, c.r)) { mat.y = 2.; mat.z = .28 * L; }       // 붉은 곳에는 주칠 조각이 섞인다
  }
  vec3 l = ka == kb ? outline(ka, seed) : mix(outline(ka, seed), outline(kb, seed), m);
  size *= R.w - tone * 8.;
  vec4 q = vec4(R.xyz, sqrt(max(0., 1. - dot(R.xyz, R.xyz))));
  float dist = length(P.xyz - uEye), px = size / (dist * uPixel);     // 화면에서 몇 픽셀인가
  float keep = min(1., px / 1.5); size *= max(1., min(1.5 / max(px, 1e-4), 6.));
  vec3 w = P.xyz + qrot(q, l * size);
  vP = w; vUv = l.xy;
  bool strand = type > 1.5 && type < 2.95;
  vec3 n = vec3(l.xy * (type < .5 ? 1.15 : strand ? 0. : .32), 1.); if (strand) n.x += l.x / (.028 + .19 * fract(type)) * .8;
  vN = qrot(q, normalize(n));
  if (tone > 3.5) {} else if (tone > 2.5) mat.xyz = vec3(.30 + .06 * seed.x, -.35, .03); else if (tone > 1.5) mat.xyz = vec3(.70, 0., -.02); else if (tone > .5) mat.xyz = vec3(.3, 2., .25);
  vM = vec4(mat.xyz, type); vS = vec3(seed.xy, keep * keep * lum);
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
}`;

const FRAG = HEAD + HASH + NOISE + LIGHT + /* glsl */`
in vec3 vP, vN; in vec2 vUv; flat in vec4 vM; flat in vec3 vS;
layout(location = 0) out vec4 o;
void main() {
  cut(vP);
  vec3 V = normalize(uEye - vP), N = normalize(vN);
  if (dot(N, V) < 0.) N = -N;
  float fw = length(fwidth(vUv));
  // 조개가 자라며 남긴 결
  float g = vnoise2(vUv * vec2(9., 5.) + vS.xy * 61.) * 2. - 1.;
  float ridge = sin((vUv.y + .22 * vUv.x * vUv.x + g * .03) * 74. + vS.x * 40.) * smoothstep(.05, .012, fw);
  N = normalize(N + (g * .10 + ridge * .045) * vec3(vS.y - .5, .5, vS.x - .5));
  Shell m = Shell(vM.x, clamp(vM.y, -1., 1.), vM.z, .32, 1.);
  bool red = vM.y > 1.5;
  if (vM.w < .5) {                                    // 비늘 가장자리: 금선과 그림자
    float e = length(vUv * vec2(1., .84)), rim = smoothstep(.36, .44, e) * step(-.06, vUv.y);
    if (m.metal >= 0.) m.metal = max(m.metal, rim * .55); m.hue += e * .10 - .03;
    m.lift = mix(.42, 1.12, smoothstep(-.34, .22, vUv.y)) * mix(1., 1.25, rim);
  }
  vec3 c;
  if (red) {
    m.metal = 0.; vec3 k = shadeShell(vP, N, V, Shell(m.hue, 1., 0., .4, 1.), g, vS.x);
    c = dot(k, vec3(.4)) * vec3(1., .13, .05) + vec3(.62, .05, .02) * vM.z * 2.4;
  } else c = shadeShell(vP, N, V, m, g + ridge * .4, vS.x);
  o = vec4(applyFog(c * vS.z, vP), 1.);
}`;

export class Shards {
  constructor(renderer, size, light) {
    this.r = renderer; this.size = size; this.count = size * size;
    this.targets = [this.#target(), this.#target()];
    this.shapes = {};
    const U = v => ({ value: v });
    const sim = {
      tPos: U(null), tVel: U(null), tA0: U(null), tA1: U(null), tA2: U(null), tA3: U(null), tB0: U(null), tB1: U(null), tB2: U(null), tB3: U(null),
      uCntA: U(0), uCntB: U(0), uTime: U(0), uDt: U(0), uMix: U(0), uMixPrev: U(0), uSame: U(0), uRebase: U(1), uJolt: U(0), uWarp: U(0), uSwirl: U(1), uDrag: U(1.2), uAmbA: U(0), uAmbB: U(0),
      uMatA: U(new Matrix4()), uMatB: U(new Matrix4()), uWagA: U(new Vector4(0, 1, 1, 1)), uWagB: U(new Vector4(0, 1, 1, 1)),
      uBlast: U(new Vector4()), uBlastR: U(8), uWind: U(new Vector3()), uGrav: U(new Vector3(0, -2, 0)), uGust: U(0), uHold: U(0), uPearl: U(new Vector3()),
      tSpine: U(null), uSpine: U(new Vector2(256, .1)), ...ambientUniforms(),
    };
    const dots = new BufferGeometry(); dots.setDrawRange(0, this.count); dots.boundingSphere = new Sphere(new Vector3(), 1e6);
    // 첫 화면에 필요한 갈래만 담은 짧은 셈을 먼저 굽고, 나머지는 뒤에서 구워 바꿔 끼운다
    const make = defines => new RawShaderMaterial({ glslVersion: GLSL3, vertexShader: SIM, fragmentShader: STORE, uniforms: sim, defines, depthTest: false, depthWrite: false, blending: NoBlending });
    this.short = make({ FIRST: 1 }); this.long = make({}); this.sim = { u: sim, camera: new OrthographicCamera(-1, 1, 1, -1, 0, 1), mesh: new Points(dots, this.short) };
    this.sim.mesh.frustumCulled = false;
    const geo = new InstancedBufferGeometry(), rim = 10, v = [0, 0, 0], ix = [];
    for (let i = 0; i < rim; i++) { v.push(i / rim, 1, i); ix.push(0, i + 1, (i + 1) % rim + 1); }
    geo.setAttribute('position', new Float32BufferAttribute(v, 3)); geo.setIndex(ix);
    geo.instanceCount = this.count; geo.boundingSphere = new Sphere(new Vector3(), 1e6);
    this.material = new RawShaderMaterial({
      glslVersion: GLSL3, vertexShader: VERT, fragmentShader: FRAG, side: DoubleSide,
      uniforms: { ...light, tPos: U(null), tVel: U(null), tRot: U(null), tA1: U(null), tA2: U(null), tA3: U(null), tB1: U(null), tB2: U(null), tB3: U(null), uCntA: U(0), uCntB: U(0), uKeepA: U(1 << 30), uKeepB: U(1 << 30), uSkip: U(0), uPixel: U(.001), uTime: U(0), tImg: U(tex(new Float32Array(4), 1, 1, FloatType)), uImg: U(new Vector4(0, 0, 1, 1)), uImgOn: U(0), uImgMap: U(new Vector2(0, 1)) },
    });
    this.mesh = new Mesh(geo, this.material); this.mesh.frustumCulled = false;
    this.a = this.b = null; this.flip = 0; this.fresh = true;
  }
  #target() {
    const t = new WebGLRenderTarget(this.size, this.size, { count: 3, type: FloatType, format: RGBAFormat, minFilter: NearestFilter, magFilter: NearestFilter, depthBuffer: false });
    t.textures[2].type = HalfFloatType;
    return t;
  }
  // 모양 등록: { n, a, b, c, d }. 이미 있으면 갈아 끼운다
  add(name, d) {
    const old = this.shapes[name]; if (old) requestAnimationFrame(() => old.maps.forEach(t => t.dispose()));
    const n = Math.min(d.n, this.count), h = Math.max(1, Math.ceil(n / 512)), fit = v => { const o = new Float32Array(512 * h * 4); o.set(v.subarray(0, n * 4)); return o; };
    this.shapes[name] = { n, keep: d.keep ?? 0, family: d.family, maps: [tex(fit(d.a), 512, h, FloatType), ...[d.b, d.c, d.d].map(v => tex(half(fit(v)), 512, h, HalfFloatType))] };
    if (this.a === name) this.#bind('A', name); if (this.b === name) this.#bind('B', name);
  }
  #bind(k, name) {
    const { n, maps } = this.shapes[name], s = this.sim.u, m = this.material.uniforms;
    maps.forEach((t, i) => { s[`t${k}${i}`].value = t; if (i) m[`t${k}${i}`].value = t; });
    s[`uCnt${k}`].value = m[`uCnt${k}`].value = n;
  }
  // 같은 식구의 모양끼리는 앞쪽 조각을 함께 쓴다: 글자만 새로 새기고 테두리 무늬는 그대로 둔다
  #shared(a, b) { const A = this.shapes[a], B = this.shapes[b]; return a === b ? 1e9 : A.family && A.family === B.family ? Math.min(A.keep, B.keep) : 0; }
  // 두 모양 사이의 비율 mix (0 = a, 1 = b)
  // 배경 조각이 할 일 (ambient.js 의 번호) 도 함께 넘긴다
  between(a, b, mix, ambA = 0, ambB = ambA) {
    const s = this.sim.u;
    if (a !== this.a || b !== this.b || ambA !== s.uAmbA.value || ambB !== s.uAmbB.value) {
      // 이웃한 장면으로 이어지면 조각은 제자리에 있고, 건너뛰면 새 자리로 날아간다
      const next = a === this.b && ambA === s.uAmbB.value && this.mix > .999, prev = b === this.a && ambB === s.uAmbA.value && this.mix < .001;
      s.uJolt.value = this.a === null || next || prev ? 0 : 1;
      this.#bind('A', a); this.#bind('B', b); this.a = a; this.b = b; s.uAmbA.value = ambA; s.uAmbB.value = ambB; s.uSame.value = this.#shared(a, b); s.uRebase.value = 1;
    }
    this.mix = mix;
  }
  // 모양에 쓰이지 않은 배경 조각을 share 만큼만 그린다. 물고기나 학처럼 눈에 띄는 일은 앞 번호가 맡으므로 뒤 번호부터 걷는다
  sift(share) {
    const m = this.material.uniforms, all = this.count, a = m.uCntA.value, b = m.uCntB.value, keep = n => share > .995 ? all : Math.round((all - n) * share), used = Math.max(a, b);
    m.uKeepA.value = keep(a); m.uKeepB.value = keep(b); const n = Math.min(all, used + Math.max(m.uKeepA.value, m.uKeepB.value)); m.uSkip.value = all - n; this.mesh.geometry.instanceCount = n;
  }
  // 모든 조각을 흩뿌린 상태로 시작
  scatter(fn) {
    const n = this.count, p = new Float32Array(n * 4), v = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) fn(i, p, v, i * 4);
    const a = tex(p, this.size, this.size, FloatType), b = tex(v, this.size, this.size, FloatType);
    this.seed = [a, b];
  }
  step(dt, time) {
    const u = this.sim.u, src = this.targets[this.flip], dst = this.targets[1 - this.flip];
    u.tPos.value = this.seed ? this.seed[0] : src.textures[0]; u.tVel.value = this.seed ? this.seed[1] : src.textures[1];
    u.uDt.value = dt; u.uTime.value = time;
    u.uMixPrev.value = u.uMix.value; u.uMix.value = this.mix;
    this.r.setRenderTarget(dst); this.r.render(this.sim.mesh, this.sim.camera);
    if (this.seed) { this.seed.forEach(t => t.dispose()); this.seed = null; }
    u.uRebase.value = u.uWarp.value = 0; u.uBlast.value.w = 0;
    this.flip = 1 - this.flip;
    const m = this.material.uniforms;
    m.uTime.value = time; m.tPos.value = dst.textures[0]; m.tVel.value = dst.textures[1]; m.tRot.value = dst.textures[2];
  }
  dispose() { this.targets.forEach(t => t.dispose()); Object.values(this.shapes).forEach(s => s.maps.forEach(t => t.dispose())); this.short.dispose(); this.long.dispose(); this.material.dispose(); this.mesh.geometry.dispose(); }
}
