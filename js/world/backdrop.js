// 하늘과 달. 하늘은 옻칠한 판에 자개 구름을 박은 모습에서 폭풍, 새벽, 별밤으로 바뀐다
import { Mesh, BufferGeometry, Float32BufferAttribute, PlaneGeometry, RawShaderMaterial, GLSL3, CanvasTexture, RepeatWrapping, ClampToEdgeWrapping, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, AdditiveBlending, DoubleSide, Vector3 } from '../lib/three.min.js';
import { HEAD, HASH, NOISE, LIGHT, INLAY } from '../core/glsl.js';
import { rng } from '../shards/build.js';

const U = v => ({ value: v });

// 구름문: 소용돌이 머리 몇 개와 길게 끌리는 꼬리. R 선, G 면
function cloudPattern() {
  const W = 2048, H = 768, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), rand = rng(23); g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.lineCap = g.lineJoin = 'round';
  const curl = (x, y, r, dir, a0, turns) => { g.beginPath(); for (let i = 0; i <= 60; i++) { const t = i / 60, a = a0 + dir * t * turns * 6.283, q = r * (1 - t * .86); g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.stroke(); };
  const cloud = (x, y, s, dir) => {
    const lobes = [[0, 0, 1], [-.95, .28, .72], [.98, .22, .78], [-1.72, .50, .46], [1.78, .46, .5]];
    g.strokeStyle = '#f00';
    for (const [lx, ly, r] of lobes) { g.lineWidth = s * .085; curl(x + lx * s * dir, y + ly * s, r * s * .62, lx <= 0 ? dir : -dir, lx <= 0 ? Math.PI * .95 : Math.PI * .05, 1.45); }
    for (let k = 0; k < 4; k++) {                    // 꼬리
      const len = s * (7.5 - k * 1.3) * (.8 + rand() * .5), y0 = y + s * (.52 + k * .20), side = k % 2 ? -1 : 1;
      g.lineWidth = s * (.075 - k * .010); g.beginPath();
      for (let i = 0; i <= 50; i++) { const t = i / 50; g.lineTo(x + dir * side * (t * len - s * .6), y0 + Math.sin(t * 5.2 + k) * s * .13 * (1 - t) + t * s * .12); }
      g.stroke();
    }
  };
  const spots = [[180, 210, 44], [520, 120, 30], [860, 260, 52], [1240, 150, 34], [1560, 300, 48], [1880, 130, 30], [360, 430, 36], [1080, 470, 40], [1740, 520, 38], [700, 560, 28], [1400, 600, 26], [90, 600, 30]];
  for (const [x, y, s] of spots) for (const o of [-W, 0, W]) cloud(x + o, y, s, x % 3 ? 1 : -1);
  const t = new CanvasTexture(c); t.wrapS = RepeatWrapping; t.wrapT = ClampToEdgeWrapping; t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.colorSpace = NoColorSpace;
  return t;
}

export class Backdrop {
  constructor(light) {
    this.u = {
      ...light, uTime: U(0), tCloud: U(cloudPattern()), uTop: U(new Vector3(.0045, .0050, .0075)), uMid: U(new Vector3(.014, .0135, .017)), uLow: U(new Vector3(.008, .008, .009)),
      uGlow: U(1), uClouds: U(1), uStars: U(0), uStorm: U(0), uPoint: U(new Vector3(0, 0, -1)),
    };
    const g = new BufferGeometry(); g.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.mesh = new Mesh(g, new RawShaderMaterial({
      glslVersion: GLSL3, uniforms: this.u, depthWrite: false,
      vertexShader: HEAD + /* glsl */`
in vec3 position; uniform mat4 viewMatrix, projectionMatrix; out vec3 vD;
void main() { vD = transpose(mat3(viewMatrix)) * (inverse(projectionMatrix) * vec4(position.xy, 1., 1.)).xyz; gl_Position = vec4(position.xy, .99999, 1.); }`,
      fragmentShader: HEAD + HASH + NOISE + LIGHT + /* glsl */`
in vec3 vD; uniform sampler2D tCloud; uniform vec3 uTop, uMid, uLow, uPoint; uniform float uTime, uGlow, uClouds, uStars, uStorm; layout(location = 0) out vec4 o;
void main() {
  vec3 d = normalize(vD); float y = d.y, m = sat(dot(d, uMoonDir));
  vec3 c = mix(uMid, uTop, smoothstep(-.02, .55, y)); c = mix(c, uLow, smoothstep(.0, -.35, y));
  c = mix(c, hazeCol(d), exp(-max(y, 0.) * 9.)) + uMoonCol * uGlow * (.030 * pow(m, 30.) + .010 * pow(m, 5.)) * smoothstep(0., .1, y);
  if (uClouds > .001) {                               // 여의주와 달이 가까울 때만 빛나는 자개 구름
    vec2 q = vec2(atan(d.x, -d.z) / TAU * 3.2 + uTime * .0006, 1. - (y + .02) * 1.35);
    float w = texture(tCloud, vec2(q.x, 1. - q.y)).r * smoothstep(-.01, .06, y) * smoothstep(.80, .55, y);
    float h = vnoise2(q * vec2(60., 24.)), k = dot(d, normalize(uPoint));
    vec3 n = nacreRamp(h * .5 + d.x * 1.3 + k * .8 + .1);
    float lit = .05 + .55 * pow(sat(k), 26.) * uOrb.w + .30 * pow(m, 7.) + .12 * step(.93, h21(floor(q * vec2(420., 150.)))) ;
    c += n * w * lit * uClouds * .62;
  }
  if (uStars > .001) {
    vec3 p = d * 190.; vec3 i = floor(p); vec3 r = h33(i); float s = step(.985, r.x) * smoothstep(.55, .0, length(fract(p) - .5 - (r - .5) * .4));
    c += s * uStars * (.4 + .9 * r.z) * (.7 + .3 * sin(uTime * (2. + 5. * r.y) + r.z * 50.)) * mix(vec3(.75, .85, 1.2), vec3(1.2, 1., .8), r.y) * smoothstep(-.02, .2, y);
  }
  if (uStorm > .001) {                                // 폭풍 구름: 번개가 안쪽에서 비춘다
    vec2 q = d.xz / (abs(y) + .16); float a = uTime * .06, r = length(q); q = mat2(cos(a + 2. / (1. + r)), -sin(a + 2. / (1. + r)), sin(a + 2. / (1. + r)), cos(a + 2. / (1. + r))) * q;
    float n = fbm2(q * .9 + uTime * .02), n2 = fbm2(q * 2.1 - uTime * .035 + n * 2.);
    vec3 s = mix(vec3(.006, .010, .013), vec3(.030, .046, .052), smoothstep(.35, .85, n * .65 + n2 * .45)) + vec3(.050, .072, .066) * exp(-abs(y - .015) * 26.);
    s += uFlash * vec3(.55, .68, .95) * pow(n2, 2.) * 1.6 + uMoonCol * .02 * n2;
    c = mix(c, s, uStorm * smoothstep(-.12, .10, y));
  }
  o = vec4(c, 1.);
}`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = -10;
  }
}

// 자개를 박아 만든 달. 위상은 실제 오늘 밤의 달을 따른다
export class Moon {
  constructor(light) {
    this.u = { ...light, uTime: U(0), uPhase: U(.5), uTilt: U(-.35), uShow: U(1) };
    const vertexShader = HEAD + /* glsl */`
in vec3 position; uniform mat4 modelMatrix, viewMatrix, projectionMatrix; out vec2 vQ; out vec3 vP;
void main() { vQ = position.xy * 2.; vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
    this.mesh = new Mesh(new PlaneGeometry(1, 1), new RawShaderMaterial({
      glslVersion: GLSL3, uniforms: this.u, transparent: true, side: DoubleSide, depthWrite: false, vertexShader,
      fragmentShader: HEAD + HASH + NOISE + LIGHT + INLAY + /* glsl */`
in vec2 vQ; in vec3 vP; uniform float uTime, uPhase, uTilt, uShow; layout(location = 0) out vec4 o;
void main() {
  cut(vP);
  float r = length(vQ), aa = fwidth(r); float disc = smoothstep(1., 1. - aa * 1.5, r); if (disc < .003) discard;
  float c = cos(uTilt), s = sin(uTilt); vec2 q = mat2(c, s, -s, c) * vQ;
  vec3 n = vec3(q, sqrt(max(0., 1. - r * r)));
  float a = uPhase * TAU; vec3 sun = vec3(sin(a), 0., -cos(a));
  float lit = smoothstep(-.06, .16, dot(n, sun));
  vec2 g = vQ * (1. + .22 * r * r);                    // 가장자리로 갈수록 조각이 눕는다
  Inlay k = inlay(g * 13. + 40., .9);
  float mare = smoothstep(.42, .66, fbm2(vQ * 1.75 + 3.2)) * .62 + smoothstep(.5, .7, fbm2(vQ * 4.2 + 9.)) * .2, gr = grain(k);
  vec3 V = normalize(uEye - vP); float shift = dot(k.tilt, V.xy) * .5;
  vec3 pearl = mix(vec3(1., .955, .87), nacreRamp(.30 + k.rnd.x * .40 - .16 + shift + gr * .04), .12 + .14 * k.rnd.y);
  float shine = .80 + .34 * dot(k.tilt, normalize(uOrb.xy - vP.xy) ) * .6 + gr * .08;
  vec3 col = pearl * shine * mix(vec3(1.), vec3(.40, .43, .50), mare) * mix(.42, 1., smoothstep(.0, .06, k.gap)) * (.70 + .30 * n.z);
  col = col * lit * .92 + pearl * .022 * (1. - lit) + vec3(1., .70, .34) * smoothstep(.024, .012, abs(r - .984)) * (.16 + .42 * lit);
  o = vec4(col * uShow, disc * uShow);
}`,
    }));
    this.halo = new Mesh(new PlaneGeometry(1, 1), new RawShaderMaterial({
      glslVersion: GLSL3, uniforms: this.u, transparent: true, blending: AdditiveBlending, depthWrite: false, side: DoubleSide, vertexShader,
      fragmentShader: HEAD + HASH + NOISE + LIGHT + /* glsl */`
in vec2 vQ; in vec3 vP; uniform float uTime, uShow, uPhase; layout(location = 0) out vec4 o;
void main() {
  cut(vP);
  float r = length(vQ), d = max(0., r - .33);
  float g = .050 * exp(-d * 11.) + .012 * exp(-d * 4.), ring = .006 * exp(-pow((r - .62) * 20., 2.));
  vec3 rb = mix(vec3(1., .80, .62), vec3(.62, .78, 1.), smoothstep(.58, .66, r));
  float full = .35 + .65 * (.5 - .5 * cos(uPhase * TAU));
  o = vec4((uMoonCol * g * vec3(1., .94, .85) + rb * ring) * smoothstep(1., .55, r) * uShow * full, 1.);
}`,
    }));
    this.halo.renderOrder = -9; this.mesh.renderOrder = -8;
    this.halo.frustumCulled = this.mesh.frustumCulled = false;
  }
  place(pos, radius) { this.mesh.position.copy(pos); this.halo.position.copy(pos); this.halo.position.z -= .5; this.mesh.scale.setScalar(radius * 2); this.halo.scale.setScalar(radius * 6); }
}
