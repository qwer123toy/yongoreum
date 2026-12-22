// 배경 조각의 흐름. 용이나 잉어가 되지 않은 조각 십수만 개가 장면마다 다른 일을 한다.
// 0 윤슬과 밤하늘  1 물고기 떼  2 폭포  3 회오리  4 학과 바람  6 고요한 가루
import { Vector4, Vector3, DataTexture, RGBAFormat, FloatType, NearestFilter } from '../lib/three.min.js';

const blank = new DataTexture(new Float32Array(4), 1, 1, RGBAFormat, FloatType);
blank.minFilter = blank.magFilter = NearestFilter; blank.needsUpdate = true;

export const ambientUniforms = () => ({
  uWater: { value: -5 },
  tRipple: { value: blank },
  uRipple: { value: new Vector4(0, 0, 40, 1) },     // 물결판의 중심 x, z, 반너비, 세기
  uGlade: { value: new Vector3(0, 0, -1) },         // 달빛 길의 방향
  uMoonAt: { value: new Vector4(0, 9.5, -70, 15.5) },  // 달의 자리와 반지름
  uFall: { value: new Vector4(26, -10, -7, 9.5) },   // 폭포: 윗물 y, 아랫물 y, z, 반너비
  uSpout: { value: new Vector4(15, 53, 1, 1) },    // 회오리: 아래 y, 위 y, 굵기, 세기
  uSpoutAt: { value: new Vector3(0, 0, -4) },
  uStill: { value: new Vector3(0, 0, -4) },         // 고요한 가루가 떠 있는 곳의 한가운데
  uFlock: { value: 1 },
  uView: { value: new Vector3(0, 0, 20) },          // 보는 사람의 자리
});

export const AMBIENT_GLSL = /* glsl */`
uniform float uWater, uFlock;
uniform sampler2D tRipple; uniform vec4 uRipple, uMoonAt; uniform vec3 uGlade;
uniform vec4 uFall, uSpout; uniform vec3 uSpoutAt, uStill, uView;
const float TONE = 8.;                              // size 에 더해 재료를 함께 보낸다: 1 주칠, 2 먹, 3 흰 자개, 4 끊음질, 5 흰 끊음질, 6 비늘

vec3 rippleAt(vec2 xz) {
  vec2 q = (xz - uRipple.xy) / (uRipple.z * 2.) + .5;
  if (any(lessThan(q, vec2(.004))) || any(greaterThan(q, vec2(.996)))) return vec3(0.);
  float e = 1. / float(textureSize(tRipple, 0).x);
  float h = textureLod(tRipple, q, 0.).x, hx = textureLod(tRipple, q + vec2(e, 0.), 0.).x, hz = textureLod(tRipple, q + vec2(0., e), 0.).x;
  return vec3(h, (hx - h) / (e * uRipple.z * 2.), (hz - h) / (e * uRipple.z * 2.)) * uRipple.w;
}
float gauss(float a, float b) { return sqrt(-2. * log(max(a, 1e-4))) * cos(TAU * b); }

// 밤하늘의 소용돌이. 흐름 함수의 등고선을 따라 자개 실을 이어 붙인다: 값과 기울기를 돌려준다
const vec4 WHORL[9] = vec4[9](vec4(-40., 21., 7.5, 1.), vec4(-23., 33., 5., -1.), vec4(31., 27., 8.5, -1.), vec4(52., 13., 6., 1.), vec4(2., 38., 5.5, 1.), vec4(-62., 9., 6.5, -1.), vec4(66., 34., 8., 1.), vec4(-55., 38., 7., 1.), vec4(17., 12., 0., 1.));
vec3 psi(vec2 p) {
  float w = p.x * .055 + p.y * .045, c = cos(w); vec3 s = vec3(p.y * .62 + 2.6 * sin(w), 2.6 * .055 * c, .62 + 2.6 * .045 * c);
  for (int i = 0; i < 8; i++) {
    vec2 d = p - WHORL[i].xy; float R = WHORL[i].z, k = 1. / (R * R), g = WHORL[i].w * R * 1.15 * exp(-dot(d, d) * k * .55);
    s += vec3(g, -g * k * 1.1 * d);
  }
  vec2 d = p - uMoonAt.xy; float R = uMoonAt.w, L = max(length(d), .5), e = exp(-(L - R) * (L - R) / 60.);   // 달을 감싸는 고리
  s += vec3(9. * e, -9. * e * (L - R) / 30. * d / L);
  return s;
}
void sky0(vec4 r, float id, out vec3 p, out vec3 n, out vec3 t, out float size) {
  vec4 q = h41(id * .93 + 4.);
  float ph = fract(r.y + uTime * (.030 + .030 * q.x)), gap = .72;
  vec2 h = vec2((r.x * 2. - 1.) * 84., uWater + 1. + 58. * pow(r.z, .92)); vec3 g = psi(h);
  float line = floor(g.x / gap), aim = (line + .5) * gap;
  for (int i = 0; i < 5; i++) { h += vec2(g.z, -g.y) / max(length(g.yz), .05) * ph * 1.9; g = psi(h); }
  for (int i = 0; i < 2; i++) { h -= g.yz * clamp((g.x - aim) / max(dot(g.yz, g.yz), .02), -2., 2.); g = psi(h); }
  vec2 v = vec2(g.z, -g.y) / max(length(g.yz), .05);
  float away = length(h - uMoonAt.xy) - uMoonAt.w, thick = h11(line * 3.7 + 1.);
  float keep = vnoise2(vec2(line * .37, h.x * .055 + line * 1.7)) * 1.25 - .28 + .9 * exp(-max(away, 0.) * .16);      // 줄마다 끊기고 이어진다
  for (int i = 0; i < 8; i++) { vec2 d = h - WHORL[i].xy; keep += .75 * exp(-dot(d, d) / (WHORL[i].z * WHORL[i].z) * .8); }
  p = vec3(h, uMoonAt.z + 5. + 2. * q.y); t = vec3(v, 0.);
  n = normalize(vec3((q.zw - .5) * .7, 1.));
  size = (4.6 + 2.8 * q.w) * (.55 + .75 * thick) * smoothstep(0., .14, ph) * smoothstep(1., .86, ph) * step(q.y, keep) * smoothstep(.4, 1.6, away) * smoothstep(uWater + .5, uWater + 5., h.y);
  size = size < .01 ? 0. : min(size, 7.8) + TONE * 4.;
}
void yunseul(vec4 r, float id, out vec3 p, out vec3 n, out vec3 t, out float size) {
  float part = h11(id * .137 + .5);
  if (part < .60) { sky0(r, id, p, n, t, size); return; }
  if (part > .72) {                                  // 떠다니는 가루
    vec3 b = fract(h31(id * 1.3) + vec3(.002, .006, .001) * uTime * (.4 + r.w)) - .5; p = b * vec3(64., 30., 40.) + vec3(0., uWater + 16., -8.);
    n = normalize(r.xyz - .5 + .8 * sin(uTime * (.4 + r.w) + r.zxy * 20.)); t = n.yzx; size = .62 * step(.86, r.y) * step(uWater, p.y); return;
  }
  float far = pow(r.y, 1.7) * 120.; vec4 q = h41(id * 1.7 + 3.1);
  float z = 18. - far, w = 13. + far * .75;
  float x = (fract(r.x + uTime * .0016 * (1. + q.x)) * 2. - 1.) * w; bool path = q.y < .72;
  if (path) x = uGlade.x / -uGlade.z * far + gauss(q.z, q.w) * (3.2 + far * .07);
  vec3 h = rippleAt(vec2(x, z));
  float a = uTime * (.35 + 1.1 * r.w) + r.z * TAU;
  p = vec3(x, uWater + .03 + h.x, z);
  n = normalize(vec3(.17 * sin(a) - h.y * 1.6, 1., .17 * cos(a * .83) - h.z * 1.6));
  t = vec3(cos(r.w * TAU), 0., sin(r.w * TAU));
  size = (.7 + far * .016) * (path ? 1. : .8) + (path ? TONE * 3. : 0.);
}

vec3 fishPath(float f, float t) {
  vec4 r = h41(f * 3.77 + 5.); float shell = floor(r.x * 3.);
  float R = 8.5 + shell * 3.6 + gauss(r.y, r.z) * 1.5, dir = shell == 1. ? -1. : 1.;
  float a = r.w * TAU + dir * t * (3.4 / R), y = gauss(r.z, r.x) * 2.3 + (shell - 1.) * 2.4;
  vec3 c = vec3(cos(a) * R * 1.25, y + sin(a * 2. + shell * 2. + t * .2) * 1.3, sin(a) * R * .8 - 3.);
  return vec3(0., -12.5, 0.) + c + 1.1 * vec3(sin(t * .7 + r.x * 40.), sin(t * .9 + r.y * 40.), cos(t * .8 + r.z * 40.)) * .5;
}
void school(vec4 r, float id, out vec3 p, out vec3 n, out vec3 t, out float size) {
  const float PER = 44.; float f = floor(id / PER), k = mod(id, PER);
  if (h11(f * 9.1) > uFlock || f > 1150.) {                   // 떠다니는 부유물
    vec3 b = (fract(h31(id) + vec3(.006, .011, .004) * uTime * (r.w - .3)) - .5) * vec3(46., 24., 34.);
    p = b + vec3(0., -14., -4.); n = normalize(r.xyz - .5 + .3 * sin(uTime * r.w + r.y * 9.)); t = n.yzx; size = .22 * step(p.y, uWater); return;
  }
  float tm = uTime * 1.15; vec3 c = fishPath(f, tm), c2 = fishPath(f, tm + .06);
  vec3 away = c - uPearl; float L = length(away), push = 5.5 * exp(-L * L * .05); c += away / max(L, .01) * push;
  vec3 E = uPearl - uView, d = c - uView; float along = clamp(dot(d, E) / dot(E, E), 0., 1.1), wide = 1.1 + 3.4 * along; vec3 off = d - E * along; float Lo = length(off); c += off / max(Lo, .01) * wide * exp(-Lo * Lo / (wide * wide) * 1.2);      // 여의주와 잉어 앞을 틔운다
  vec3 fw = normalize(c2 - fishPath(f, tm) + away / max(L, .01) * push * .012), rt = normalize(cross(fw, vec3(0., 1., 0.))), up = cross(rt, fw);
  float s = .50 + .62 * h11(f * 7.3) * h11(f * 2.9), u, wag; vec3 l, ln, lt = vec3(0., 0., -1.);
  if (k < 32.) {                                     // 몸통: 길쭉한 잎 조각을 네 겹으로 두른다
    float ring = floor(k / 8.), a = mod(k, 8.) / 8. * TAU + ring * .39; u = (ring + .62) / 4.1;
    float prof = sin(pow(u, .66) * PI * .95 + .10) * .235;
    l = vec3(cos(a) * prof * .52, sin(a) * prof, 1.0 - u * 2.0); ln = vec3(cos(a) * 1.7, sin(a), ring < 1. ? .5 : -.12 * (ring - 1.)); size = 3.5 - .3 * ring;
  } else if (k < 34.) {                              // 눈
    float sg = k < 33. ? -1. : 1.; u = .16; l = vec3(sg * .085, .045, .72); ln = vec3(sg, .1, .3); size = .95;
  } else {
    float j = k - 34., sg = mod(j, 2.) * 2. - 1.; u = 1.02 + floor(j / 2.) * .055;
    l = vec3(0., sg * (.04 + floor(j / 2.) * .055), 1.0 - u * 2.0); ln = vec3(1., 0., .2); lt = vec3(0., sg * (.35 + floor(j / 2.) * .16), -1.); size = 3.0;
  }
  wag = sin(uTime * (9. + 4. * h11(f)) - u * 3.4 + f) * .13 * u * u; l.x += wag; l *= s; size = size * s + TONE * (k < 32. ? 6. : k < 34. ? 2. : 5.);
  p = c + rt * l.x + up * l.y + fw * l.z; n = rt * ln.x + up * ln.y + fw * ln.z; t = up * lt.y + fw * lt.z;
}

void cascade(vec4 r, float id, out vec3 p, out vec3 n, out vec3 t, out float size) {
  vec4 q = h41(id * .77 + 9.); float top = uFall.x, low = uFall.y, zf = uFall.z, hw = uFall.w, H = top - low;
  float strand = floor(r.x * 64.), sx = (h11(strand * 3.1) * 2. - 1.) * hw;
  if (q.x < .70) {                                   // 떨어지는 물
    float T = sqrt(2. * H / 15.), tau = fract(r.y + uTime / T * (.86 + .1 * h11(strand)) ) * T;
    float d = .5 * 15. * tau * tau, spread = .22 + .06 * d;
    float x = sx + gauss(r.z, r.w) * spread * .34 + .5 * sin(d * .5 + strand) * d * .03;
    p = vec3(x, top - d, zf + tau * 1.5 + gauss(r.w, q.y) * .25 + q.z * .5);
    vec3 away = p - uPearl; float L = length(away.xy); if (away.z < 3.) p.x += sign(away.x) * 3.4 * exp(-L * L * .16) * smoothstep(-2., 2., -away.y + 3.);
    t = normalize(vec3(0., -15. * tau - 1., 2.2)); n = normalize(vec3((r.z - .5) * 1.1, .10, 1.));
    size = min(1.4 + 3.0 * smoothstep(0., 1.1, tau) * (.4 + q.w), 7.) * smoothstep(0., .06, tau) * step(vnoise2(vec2(strand * 3.7, d * .16 - uTime * 1.9 + r.w * .8)), .14 + .46 * h11(strand * 5.3)); size = size < .05 ? 0. : size + TONE * (h11(strand * 7.7) + r.z * .5 > .80 ? 5. : 4.);
  } else if (q.x < .88) {                            // 튀어 오르는 물보라
    float T = 1.5 + q.z, tau = fract(r.y + uTime / T) * T, a = q.y * TAU, v = 2. + 7. * r.z * r.z;
    vec3 b = vec3((r.x * 2. - 1.) * hw * 1.1, low, zf + 2.6 + q.w * 2.);
    p = b + vec3(cos(a) * v * .4, 0., sin(a) * v * .35 + 1.) * tau; p.y += (3. + v) * tau - 5.5 * tau * tau;
    size = .8 * (1. - tau / T) * step(low - .2, p.y); n = normalize(r.xyz - .5); t = n.zxy;
  } else {                                           // 아랫물에 뜬 조각
    float u = fract(r.y + uTime * .035 * (.6 + q.y)), a = (r.x * 2. - 1.) * 1.35;
    p = vec3(sin(a) * (hw * .7 + u * 26.), low + .1 + .12 * sin(uTime * 2. + r.z * 20. + u * 30.), zf + 3. + cos(a) * u * 28.);
    n = normalize(vec3(.22 * sin(uTime * 1.6 + r.w * 30.), 1., .22 * cos(uTime * 1.3 + r.z * 30.))); t = vec3(cos(r.w * 6.), 0., sin(r.w * 6.)); size = .9 * (1. - u * .7);
  }
}

// 바닥에서 h 까지 오르는 동안 돈 양(빠르기 10/(1.4+굵기) 를 h 로 적분해 맞춘 식). 시각에 빠르기를 곱하면 굵기가 바뀔 때마다 지난 시간만큼 한꺼번에 돌아 버린다
float spoutTurn(float h) { return h * (1.8456 + h * (7.2675 + h * (-18.2898 + h * (16.6642 - h * 5.5178)))); }
vec3 spoutAxis(float h) { return uSpoutAt + vec3(2.6 * sin(h * 2.7 + uTime * .5) * h, 0., 2.2 * cos(h * 2.2 + uTime * .37) * h); }
void spout(vec4 r, float id, out vec3 p, out vec3 n, out vec3 t, out float size) {
  vec4 q = h41(id * .61 + 2.); float lo = uSpout.x, hi = uSpout.y;
  if (h11(id * .171 + 3.) < .30) {                   // 먹구름 밑면을 따라 감기는 자개 실
    float ph = fract(r.y + uTime * (.05 + .03 * q.x)), arm = floor(r.x * 38.), rr = 8. + 74. * r.z * r.z - ph * 7., aa = arm / 38. * TAU - log(rr) * 2.3 + uTime * .16;
    vec3 c = spoutAxis(1.); p = vec3(c.x + cos(aa) * rr, hi - 6.5 + 10. * (1. - exp(-(rr - 5.) * .055)) - 2.6 * vnoise2(vec2(cos(aa), sin(aa)) * rr * .07), c.z + sin(aa) * rr);
    vec3 rd = vec3(cos(aa), 0., sin(aa)); t = normalize(rd * -1. + vec3(-rd.z, 0., rd.x) * 2.3 - vec3(0., .55 * exp(-(rr - 5.) * .055), 0.)); n = normalize(vec3(0., -1., .35) + (q.xzw - .5) * .5);
    size = (3.6 + 3.4 * q.w) * smoothstep(0., .15, ph) * smoothstep(1., .85, ph) * step(vnoise2(vec2(arm * 2.7, rr * .13)), .62); size = size < .05 ? 0. : size + TONE * 4.; return;
  }
  float rise = .045 + .05 * q.x, h = fract(r.y + uTime * rise), R, a, y;
  if (q.y < .22) {                                   // 바닥에서 감기는 물보라
    h = q.x; R = 3. + 15. * r.z * r.z; a = r.x * TAU + uTime * 9. / (R + 1.5); R += 1.2 * sin(uTime + q.w * 9.); y = lo + (1. - h * h) * exp(-abs(R - 5.) * .22) * 6.5 * q.w;
    vec3 c = spoutAxis(0.);
    p = vec3(c.x + cos(a) * R, y, c.z + sin(a) * R); n = normalize(vec3(cos(a), .6, sin(a)) + (q.xyz - .5)); t = vec3(-sin(a), .1, cos(a)); size = 1.; return;
  }
  R = (1.35 + 1.4 * exp(-h * 14.) * 2. + 9.5 * pow(h, 2.1)) * uSpout.z;
  float wall = q.y < .8 ? 1. + gauss(q.z, q.w) * .07 : .35 + .9 * q.z; R *= wall;
  a = r.x * TAU + spoutTurn(h) / rise + h * 9.; R *= 1. + .10 * sin(a * 3. - h * 16. - uTime * 1.5);
  vec3 c = spoutAxis(h); y = mix(lo, hi, h);
  p = vec3(c.x + cos(a) * R, y, c.z + sin(a) * R);
  n = normalize(vec3(cos(a), -.25 - h * .6, sin(a)) + (q.xzw - .5) * .4); t = normalize(vec3(-sin(a), .34, cos(a)));
  size = (2.4 + 3.2 * q.w) * smoothstep(.20, .44, .5 + .5 * sin(a * 2. - h * 25. - uTime * 3.) + (q.w - .5) * .45 + smoothstep(.30, .12, h)) * smoothstep(0., .04, h) * smoothstep(1., .82, h) * uSpout.w; size = size < .05 ? 0. : size + TONE * (q.w > .72 ? 5. : 4.);
}

// 학 한 마리를 조각으로: 몸, 목, 다리, 두 날개
void crane(float k, float per, vec4 r, float f, out vec3 l, out vec3 n, out vec3 t, out float size) {
  float u = r.y, v = r.z, beat = uTime * (2.5 + .5 * h11(f + 3.)) + f * 2.1; t = vec3(0., 0., -1.); size = 1.2;
  if (r.x < .13) { float a = v * TAU, pr = sin(pow(u, .8) * PI) * .26 + .02; l = vec3(cos(a) * pr * .8, sin(a) * pr, .75 - u * 1.7); n = vec3(cos(a), sin(a), 0.); size = 1.6 + TONE * 3.; }
  else if (r.x < .22) { float a = v * TAU, w = .075 * (1. - u * .35); vec3 c = vec3(0., .02 + .38 * sin(u * 2.3), .7 + u * 1.45); l = c + vec3(cos(a), sin(a), 0.) * w; n = vec3(cos(a), sin(a), 0.); size = u > .25 ? .75 + TONE * 2. : .8 + TONE * 3.; if (u > .86) { size = .9 + TONE * (v < .25 ? 1. : 3.); } if (u > .965) { l = c + vec3(0., -.02, .1 + v * .32); size = .5 + TONE * 2.; } }
  else if (r.x < .26) { float sg = r.w < .5 ? -1. : 1.; l = vec3(sg * .07, -.08 - .05 * u, -.7 - u * 1.5); n = vec3(sg, .3, 0.); size = .6 + TONE * 2.; }
  else if (r.x < .32) { float a = (v - .5) * 1.1; l = vec3(sin(a) * u * .7, -.02, -.75 - cos(a) * u * .55); n = vec3(0., 1., 0.); t = vec3(sin(a), 0., -cos(a)); size = 1.3 + TONE * 2.; }
  else {
    float sg = r.w < .5 ? -1. : 1., x = u * 2.95, fl = sin(beat - x * .55) * (.42 + x * .06), ang = fl * .8 + .12;
    float chord = (x < 1.35 ? .98 : .98 * (1. - pow((x - 1.35) / 1.75, 1.7)) + .08), z = .34 - x * .10 - v * chord * (1. + .22 * step(1.7, x) * fract(x * 6.));
    float y = x * sin(ang) * .62 + .16 - .12 * x * x * .16, cx = x * cos(ang * .8);
    l = vec3(sg * cx, y, z); n = vec3(-sg * sin(ang), cos(ang), .1); t = vec3(sg * (.1 + x * .16), 0., -1.);
    size = 2.1 + TONE * ((v > .74 && x < 1.9) || x > 2.35 && v > .3 ? 2. : 3.);
  }
}
void sky(vec4 r, float id, out vec3 p, out vec3 n, out vec3 t, out float size) {
  const float PER = 1500.; float f = floor(id / PER), k = mod(id, PER);
  if (f < 26. * uFlock) {
    vec4 q = h41(f * 5.1 + 1.); float g = floor(f / 7.), m = mod(f, 7.), side = mod(m, 2.) * 2. - 1., rank = ceil(m / 2.);
    float tm = uTime * .34 + g * 2.3;
    vec3 lead = vec3(sin(tm * .52 + g) * 25., 67. + 4. * sin(tm * .4 + g * 1.7) + g * 1.4, -13. - 9. * cos(tm * .52 + g) - g * 4.);
    float t2 = tm + .05; vec3 lead2 = vec3(sin(t2 * .52 + g) * 25., 67. + 4. * sin(t2 * .4 + g * 1.7) + g * 1.4, -13. - 9. * cos(t2 * .52 + g) - g * 4.);
    vec3 fw = normalize(lead2 - lead), rt = normalize(cross(fw, vec3(0., 1., 0.))), up = cross(rt, fw);
    vec3 c = lead + rt * side * rank * 3.6 - fw * rank * 3.1 + up * (q.x - .5) * 1.8 + .4 * vec3(sin(uTime * .8 + f), cos(uTime * .7 + f), 0.);
    vec3 l, ln, lt; crane(k, PER, h41(k * 1.31 + 7.), f, l, ln, lt, size); l *= .78;
    p = c + rt * l.x + up * l.y + fw * l.z; n = normalize(rt * ln.x + up * ln.y + fw * ln.z); t = normalize(rt * lt.x + up * lt.y + fw * lt.z); return;
  }
  vec4 q = h41(id * .43 + 6.); float sp = 5. + 9. * q.x, x = fract(r.x + uTime * sp / 90.) * 90. - 45.;   // 바람결
  float lane = floor(r.y * 60.), ly = (h11(lane) - .35) * 26., lz = lane < 5. ? 2. + lane * 2. : -46. + h11(lane + 9.) * 32.;
  p = vec3(x, 66. + ly + 1.3 * sin(x * .12 + lane) + gauss(r.z, r.w) * .5, lz + 1.6 * cos(x * .09 + lane * 2.));
  t = normalize(vec3(1., .16 * cos(x * .12 + lane), 0.)); n = normalize(vec3(0., .35, 1.) + .3 * (q.yzw - .5));
  size = step(h11(lane * 3.3), .40) * step(r.w, .20 + .14 * h11(lane * 1.9)) * (2.2 + 2. * q.y) * smoothstep(45., 30., abs(x)); size = size < .05 ? 0. : size + TONE * 4.;
}

void still(vec4 r, float id, out vec3 p, out vec3 n, out vec3 t, out float size) {
  vec3 b = fract(h31(id * 1.3) + vec3(.003, -.006, .002) * uTime * (.5 + r.w)) - .5;
  p = b * vec3(60., 36., 46.) + uStill; n = normalize(r.xyz - .5 + .5 * sin(uTime * .6 * r.w + r.zxy * 20.)); t = n.yzx; size = r.x > .10 ? 0. : .55 + TONE * 3.;
}

void ambient(int mode, vec4 r, float id, out vec3 p, out vec3 n, out vec3 t, out float size) {
  if (mode == 0) yunseul(r, id, p, n, t, size);
#ifndef FIRST
  else if (mode == 1) school(r, id, p, n, t, size);
  else if (mode == 2) cascade(r, id, p, n, t, size);
  else if (mode == 3) spout(r, id, p, n, t, size);
  else if (mode == 4) sky(r, id, p, n, t, size);
#endif
  else still(r, id, p, n, t, size);
  t = normalize(t - n * dot(n, t));
}
`;
