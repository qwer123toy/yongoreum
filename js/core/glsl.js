// 모든 셰이더가 함께 쓰는 GLSL 조각들

export const HEAD = /* glsl */`
precision highp float;
precision highp int;
precision highp sampler2D;
precision highp sampler3D;
#define PI 3.14159265359
#define TAU 6.28318530718
#define sat(x) clamp(x, 0., 1.)
`;

export const HASH = /* glsl */`
float h11(float p) { p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 h22(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
vec3 h31(float p) { vec3 q = fract(vec3(p) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }
vec4 h41(float p) { vec4 q = fract(vec4(p) * vec4(.1031, .1030, .0973, .1099)); q += dot(q, q.wzxy + 33.33); return fract((q.xxyz + q.yzzw) * q.zywx); }
vec3 h33(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float h31f(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
`;

export const NOISE = /* glsl */`
float vnoise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(h31f(i), h31f(i + vec3(1, 0, 0)), f.x), mix(h31f(i + vec3(0, 1, 0)), h31f(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(h31f(i + vec3(0, 0, 1)), h31f(i + vec3(1, 0, 1)), f.x), mix(h31f(i + vec3(0, 1, 1)), h31f(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float vnoise2(vec2 x) {
  vec2 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec3 p) { float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + 17.1; a *= .5; } return s; }
float fbm2(vec2 p) { float a = .5, s = 0.; for (int i = 0; i < 5; i++) { s += a * vnoise2(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.7; a *= .5; } return s; }
// 값과 기울기를 함께 주는 노이즈
vec4 dnoise(vec3 x) {
  vec3 i = floor(x), w = fract(x);
  vec3 u = w * w * w * (w * (w * 6. - 15.) + 10.), du = 30. * w * w * (w * (w - 2.) + 1.);
  float a = h31f(i), b = h31f(i + vec3(1, 0, 0)), c = h31f(i + vec3(0, 1, 0)), d = h31f(i + vec3(1, 1, 0));
  float e = h31f(i + vec3(0, 0, 1)), f = h31f(i + vec3(1, 0, 1)), g = h31f(i + vec3(0, 1, 1)), h = h31f(i + vec3(1, 1, 1));
  float k0 = a, k1 = b - a, k2 = c - a, k3 = e - a, k4 = a - b - c + d, k5 = a - c - e + g, k6 = a - b - e + f, k7 = -a + b + c - d + e - f - g + h;
  return vec4(k0 + k1 * u.x + k2 * u.y + k3 * u.z + k4 * u.x * u.y + k5 * u.y * u.z + k6 * u.z * u.x + k7 * u.x * u.y * u.z,
    du * vec3(k1 + k4 * u.y + k6 * u.z + k7 * u.y * u.z, k2 + k5 * u.z + k4 * u.x + k7 * u.z * u.x, k3 + k6 * u.x + k5 * u.y + k7 * u.x * u.y));
}
// 두 기울기의 외적은 발산이 없다: 조각들이 뭉치지 않고 소용돌이친다
vec3 curl(vec3 p) { return cross(dnoise(p).yzw, dnoise(p.yzx * 1.07 + 31.4).yzw) * 2.2; }
`;

export const ROT = /* glsl */`
vec3 qrot(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
vec4 qaxis(vec3 a, float r) { r *= .5; return vec4(a * sin(r), cos(r)); }
vec4 qmul(vec4 a, vec4 b) { return vec4(a.w * b.xyz + b.w * a.xyz + cross(a.xyz, b.xyz), a.w * b.w - dot(a.xyz, b.xyz)); }
// 열벡터 x, y, z 로 이루어진 회전 → 쿼터니언
vec4 qbasis(vec3 x, vec3 y, vec3 z) {
  float t = x.x + y.y + z.z; vec4 q;
  if (t > 0.) { float s = sqrt(t + 1.) * 2.; q = vec4((y.z - z.y) / s, (z.x - x.z) / s, (x.y - y.x) / s, .25 * s); }
  else if (x.x > y.y && x.x > z.z) { float s = sqrt(1. + x.x - y.y - z.z) * 2.; q = vec4(.25 * s, (y.x + x.y) / s, (z.x + x.z) / s, (y.z - z.y) / s); }
  else if (y.y > z.z) { float s = sqrt(1. + y.y - x.x - z.z) * 2.; q = vec4((y.x + x.y) / s, .25 * s, (z.y + y.z) / s, (z.x - x.z) / s); }
  else { float s = sqrt(1. + z.z - x.x - y.y) * 2.; q = vec4((z.x + x.z) / s, (z.y + y.z) / s, .25 * s, (x.y - y.x) / s); }
  return q;
}
`;

// 장면의 빛: 달, 여의주, 하늘. 모든 재질이 같은 값을 읽는다
export const LIGHT = /* glsl */`
uniform vec3 uEye;
uniform vec3 uMoonDir, uMoonCol, uSkyTop, uSkyLow, uRim, uFogCol, uKey;
uniform vec4 uOrb;        // xyz 위치, w 세기
uniform vec3 uOrbCol;
uniform float uFlash;     // 번개
uniform float uFogDen, uHaze;                      // 달무리가 안개에 번지는 정도
uniform float uSkin;      // 0 자개 1 금 2 청자 3 먹
uniform float uClipY, uClipSign;                      // 물에 비친 모습을 그릴 때 수면 아래를 자른다
void cut(vec3 P) { if ((P.y - uClipY) * uClipSign < 0.) discard; }

vec3 envLight(vec3 d, float rough) {
  float m = sat(dot(d, uMoonDir));
  vec3 c = mix(uSkyLow, uSkyTop, smoothstep(-.4, .9, d.y));
  c += uMoonCol * (pow(m, mix(260., 7., rough)) * mix(7., .75, rough) + .12 * m * m);
  float a = dot(d, normalize(vec3(-.78, .22, -.42))), b = dot(d, normalize(vec3(.86, -.12, -.3)));
  c += uRim * (smoothstep(.72 - rough * .3, .98, a) * 1.6 + smoothstep(.8 - rough * .3, .99, b) * .9);
  c += uKey * (smoothstep(.55 - rough * .5, .97, dot(d, vec3(-.32, .62, .716))) * 1.5 + .22 * smoothstep(-.2, 1., d.z));   // 관객석 쪽에서 비추는 부드러운 빛
  c += uFlash * vec3(.75, .85, 1.15) * smoothstep(-.1, .9, d.y) * 2.2;
  return c;
}

// 자개 빛깔. 전복 껍데기를 기울일 때 도는 순서로만 돈다: 청록 → 연둣빛 진주 → 진주 → 분홍 → 보라 → 파랑
vec3 nacreRamp(float x) {
  const vec3 C[6] = vec3[6](vec3(.012, .56, .45), vec3(.44, .88, .74), vec3(.98, .87, .86), vec3(.93, .23, .47), vec3(.20, .12, .90), vec3(.012, .22, .88));
  x = fract(x) * 6.; int i = int(x); float f = x - float(i);
  return mix(C[i], C[(i + 1) % 6], f * f * (3. - 2. * f));
}

struct Shell { float hue; float metal; float glow; float rough; float lift; };

vec3 shadeShell(vec3 P, vec3 N, vec3 V, Shell m, float grain, float seed) {
  float nv = abs(dot(N, V));
  vec3 R = reflect(-V, N);
  // 비스듬히 볼수록 색이 밀린다
  float ph = m.hue - (1. - nv) * .44 + grain * .035 + (seed - .5) * .07;
  vec3 film = nacreRamp(ph), pearl = vec3(.94, .94, .90);
  vec3 tint = mix(film, pearl, .13 + .20 * pow(1. - nv, 3.));
  vec3 gold = vec3(1., .69, .30) * mix(.88, 1.10, grain * .5 + .5);
  tint = mix(tint, gold, sat(m.metal));
  tint = mix(tint, vec3(1., .93, .80), sat(-m.metal));
  // 재료 바꾸기
  vec3 leaf = mix(vec3(1., .69, .27), vec3(1., .86, .56), pow(1. - nv, 2.) + .3 * grain);
  vec3 celadon = mix(vec3(.42, .66, .56), vec3(.74, .90, .80), .5 + .5 * grain) * (.7 + .3 * nv);
  tint = mix(tint, leaf, sat(1. - abs(uSkin - 1.)));
  tint = mix(tint, mix(celadon, gold, m.metal * .8), sat(1. - abs(uSkin - 2.)));

  vec3 env = envLight(R, m.rough);
  float wrap = .5 + .5 * dot(N, uMoonDir);
  vec3 diff = envLight(N, 1.) * .10 + uMoonCol * wrap * wrap * .085;
  vec3 Lo = uOrb.xyz - P; float d2 = dot(Lo, Lo); Lo *= inversesqrt(d2);
  float att = uOrb.w / (1. + d2 * .045);
  float on = sat(dot(N, Lo) * .6 + .4), os = pow(sat(dot(R, Lo)), mix(60., 10., m.rough));
  vec3 orb = uOrbCol * att * (on * .30 + os * 2.6);
  vec3 c = tint * (env * (.34 + .66 * pow(1. - nv, 2.) + .35 * m.metal) + diff + orb);
  // 결이 맞는 순간의 반짝임
  float spark = pow(sat(dot(R, uMoonDir)), 900.) * 26. + pow(sat(dot(R, Lo)), 500.) * 9. * att;
  c += mix(pearl, tint, .6) * spark;
  c += tint * m.glow;
  return c * m.lift;
}

// 안개는 바라보는 방향의 지평선 색을 띤다: 물 끝과 하늘이 이어져 보인다
vec3 hazeCol(vec3 d) { if (uHaze < 0.) return uFogCol * mix(.18, 2.3, smoothstep(-.75, .80, d.y)); float m = sat(dot(d, uMoonDir)); return uFogCol + uMoonCol * uHaze * (.055 * pow(m, 40.) + .028 * pow(m, 7.)) * mix(vec3(1.), vec3(1.12, .90, .74), 1. - m); }
vec3 applyFog(vec3 c, vec3 P) {
  vec3 v = P - uEye; float d = length(v);
  return mix(hazeCol(v / d), c, exp(-d * uFogDen));
}
`;

// 용이 지나간 길(척추)을 읽는 함수. 한 줄에 256점, 네 행: 위치·오른쪽·위·앞
export const SPINE = /* glsl */`
uniform sampler2D tSpine;
uniform vec2 uSpine;      // 점 개수, 점 사이 거리
void spineAt(float s, out vec3 p, out vec3 r, out vec3 u, out vec3 f) {
  float k = floor((s + 100.) / 1000.); s -= k * 1000.;
  float x = clamp(s / uSpine.y, 0., uSpine.x - 1.001);
  int i = int(x), row = int(k) * 4; float t = x - float(i);
  vec4 a = texelFetch(tSpine, ivec2(i, row), 0), b = texelFetch(tSpine, ivec2(i + 1, row), 0);
  p = mix(a.xyz, b.xyz, t);
  r = normalize(mix(texelFetch(tSpine, ivec2(i, row + 1), 0).xyz, texelFetch(tSpine, ivec2(i + 1, row + 1), 0).xyz, t));
  u = normalize(mix(texelFetch(tSpine, ivec2(i, row + 2), 0).xyz, texelFetch(tSpine, ivec2(i + 1, row + 2), 0).xyz, t));
  f = normalize(mix(texelFetch(tSpine, ivec2(i, row + 3), 0).xyz, texelFetch(tSpine, ivec2(i + 1, row + 3), 0).xyz, t));
}
`;

// 끊음질: 판을 보로노이로 깨뜨려 자개를 박는다
export const INLAY = /* glsl */`
struct Inlay { vec3 rnd; float gap; vec2 tilt; vec2 at; };
Inlay inlay(vec2 p, float jitter) {
  vec2 n = floor(p), f = fract(p), mg = vec2(0.), mr = vec2(0.); float md = 8.;
  for (int j = -1; j < 2; j++) for (int i = -1; i < 2; i++) { vec2 g = vec2(i, j), r = g + h22(n + g) * jitter - f; float d = dot(r, r); if (d < md) { md = d; mr = r; mg = g; } }
  float e = 8.;
  for (int j = -2; j < 3; j++) for (int i = -2; i < 3; i++) { vec2 g = mg + vec2(i, j), r = g + h22(n + g) * jitter - f, q = r - mr; if (dot(q, q) > 1e-5) e = min(e, dot(.5 * (mr + r), normalize(q))); }
  vec3 k = vec3(h22(n + mg + 17.3), h21(n + mg + 5.1));
  return Inlay(k, e, h22(n + mg + 91.) * 2. - 1., -mr);
}
float grain(Inlay k) {                               // 조각마다 결의 방향이 다르다
  float a = k.rnd.z * 6.28, s = sin(a), c = cos(a); vec2 q = mat2(c, -s, s, c) * k.at;
  float w = vnoise2(q * vec2(3., 9.) + k.rnd.xy * 40.) * 2. - 1.;
  return w * .8 + sin((q.y + w * .05) * 46.) * .35 * smoothstep(.06, .015, length(fwidth(q)));
}
`;
