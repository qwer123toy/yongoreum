// 일월오봉병: 여덟 폭 자개 병풍이 펼쳐지고, 납작하던 그림이 앞뒤로 벌어져 그 안으로 날아 들어간다
import { Group, BufferGeometry, Float32BufferAttribute, Texture, RedFormat, RGBAFormat, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, ClampToEdgeWrapping, NoColorSpace, DoubleSide, CustomBlending, OneFactor, OneMinusSrcAlphaFactor, Vector2, Vector3, Vector4 } from '../lib/three.min.js';
import { HASH, NOISE, LIGHT, INLAY } from '../core/glsl.js';
import { U, shaderMesh } from '../core/mesh.js';

const KIND = { peak: 0, fall: 1, wave: 2, sun: 3, moon: 4, pine: 5, rock: 5, cloud: 6 };
const W = 2400, H = 1200, PANEL = 300;

// 병풍 폭의 경계마다 세로줄을 넣은 판
function plate(x, y, w, h, skirt = 0) {
  const cut = [x]; for (let k = 0; k <= 8; k++) if (k * PANEL > x + 1 && k * PANEL < x + w - 1) cut.push(k * PANEL); cut.push(x + w);
  const at = [], uv = [], ix = [];
  cut.forEach((c, i) => { for (const v of [0, 1]) { at.push(c, y + v * (h + skirt)); uv.push((c - x) / w, v * (1 + skirt / h)); } if (i) { const o = i * 2; ix.push(o - 2, o - 1, o, o - 1, o + 1, o); } });
  const g = new BufferGeometry(); g.setAttribute('at', new Float32BufferAttribute(at, 2)); g.setAttribute('uv', new Float32BufferAttribute(uv, 2)); g.setIndex(ix); return g;
}
const tex = (image, format, repeat) => { const t = new Texture(image); t.format = format; t.flipY = false; t.premultiplyAlpha = !(image instanceof ImageBitmap); t.colorSpace = NoColorSpace; t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; t.wrapS = repeat ? RepeatWrapping : ClampToEdgeWrapping; t.wrapT = ClampToEdgeWrapping; t.anisotropy = 8; t.needsUpdate = true; return t; };

const VERTEX = /* glsl */`
in vec2 at, uv; uniform mat4 viewMatrix, projectionMatrix; uniform vec3 uAt; uniform float uOpen, uPart, uDepth, uReach; uniform vec2 uPull; out vec3 vP, vT; out vec2 vUv, vA;
void main() {
  vec2 q = at + uPull; float k = q.x / 300., i = floor(clamp(k, 0., 7.999)), f = k - i, th = (1. - uOpen) * 1.42, s = sin(th), c = cos(th); bool odd = mod(i, 2.) > .5;
  vec3 p = vec3((k - 4.) * 6. * c, (600. - q.y) * .02, (odd ? 1. - f : f) * 6. * s - 3. * s);        // 지그재그로 접힌 여덟 폭
  float dz = mix(uDepth * .10, (uDepth - .45) * 34., uPart), far = (uReach - dz) / uReach; p.xy *= mix(1., far, uPart); p.z += dz;    // 멀어진 만큼 키워서 첫눈에는 그대로 보인다
  vP = uAt + p; vT = vec3(c, 0., odd ? -s : s); vUv = uv; vA = q; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
}`;

export class Screen {
  constructor(light) {
    this.group = new Group(); this.light = light; this.ready = false; this.pull = 0;
    this.shared = { ...light, uTime: U(0), uAt: U(new Vector3(0, 80, -6)), uOpen: U(1), uPart: U(0), uReach: U(44), uShow: U(1) };
    // 옻칠한 바탕과 금속 장석을 단 테두리
    this.board = shaderMesh(plate(-34, -34, W + 68, H + 68), {
      uniforms: { ...this.shared, uDepth: U(-.6), uPull: U(new Vector2()) }, side: DoubleSide, transparent: true, vertex: VERTEX,
      fragment: HASH + NOISE + LIGHT + /* glsl */`
in vec3 vP, vT; in vec2 vUv, vA; uniform float uShow, uPart; layout(location = 0) out vec4 o;
void main() {
  vec3 V = normalize(uEye - vP), N = normalize(cross(vT, vec3(0., 1., 0.))); if (dot(N, V) < 0.) N = -N;
  vec2 q = vA, e = min(q, vec2(2400., 1200.) - q); float rim = min(e.x, e.y), k = abs(fract(q.x / 300. + .5) - .5) * 300.;     // 폭 사이의 이음매
  float n = fbm2(q * .012), fr = .04 + .96 * pow(1. - sat(dot(N, V)), 5.);
  vec3 c = vec3(.0050, .0056, .0095) * (.6 + n) + envLight(reflect(-V, normalize(N + vec3(vnoise2(q * .02) - .5, vnoise2(q * .02 + 9.) - .5, 0.) * .03)), .18) * fr * .7;
  float dust = step(.9965, h21(floor(q * .42))) * smoothstep(.9, .2, length(fract(q * .42) - .5)); c += shadeShell(vP, N, V, Shell(.3, 1., 0., .3, 1.), 0., h21(floor(q * .42) + 3.)) * dust * .8;       // 뿌린 금가루
  bool frame = rim < 0.; float seam = smoothstep(5., 2., k) * step(0., rim);
  if (frame) c = envLight(reflect(-V, N), .1) * (.05 + fr) + vec3(.006, .004, .004);
  float gold = max(smoothstep(3.2, 1.6, abs(rim + 4.)), smoothstep(1.7, .8, abs(rim + 13.)));
  vec2 cr = vec2(min(abs(q.x + 20.), abs(q.x - 2420.)), min(abs(q.y + 20.), abs(q.y - 1220.))); float plateG = step(max(cr.x, cr.y), 62.) * step(min(cr.x, cr.y), 15.);
  float hinge = step(k, 15.) * step(abs(abs(q.y - 600.) - 430.), 26.);
  if (max(gold, max(plateG, hinge)) > .01) c = mix(c, shadeShell(vP, normalize(N + (vnoise(vec3(q * .3, 1.)) - .5) * .2), V, Shell(.3, 1., .02, .2, 1.1), n - .5, .5) * (1. - .35 * smoothstep(3., 0., min(abs(k - 15.), 30.)) * hinge), max(gold, max(plateG, hinge)));
  c *= 1. - .85 * seam; float a = uShow * (1. - smoothstep(.0, .55, uPart)); o = vec4(applyFog(c, vP), a);
}`,
    });
    this.board.renderOrder = -2; this.group.add(this.board); this.layers = [];
  }
  // 그림은 일꾼(worker) 스레드에서 그려 온다
  async load(scale = 1, warm = () => {}) {
    let art; const url = new URL('./irworo-worker.js', import.meta.url);
    try {
      art = await new Promise((ok, no) => { const w = new Worker(url, { type: 'module' }); w.onmessage = e => { ok(e.data); w.terminate(); }; w.onerror = e => { no(e); w.terminate(); }; w.postMessage({ scale }); });
    } catch { art = (await import('./irworo-art.js')).paintIrworo({ scale }); }
    for (const l of art.layers) {
      const kind = KIND[l.kind], m = shaderMesh(plate(l.x, l.y, l.w, l.h, kind === 2 ? 420 : 0), {
        uniforms: { ...this.shared, uDepth: U(l.z), uPull: U(new Vector2()), tColor: U(tex(l.color, RGBAFormat, kind === 2)), tRelief: U(tex(l.relief, RedFormat, kind === 2)), uSize: U(new Vector4(l.w, l.h, l.color.width, l.color.height)), uSlide: U(0) },
        side: DoubleSide, transparent: true, depthWrite: true, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, defines: { KIND: kind }, vertex: VERTEX,
        fragment: HASH + NOISE + LIGHT + INLAY + /* glsl */`
in vec3 vP, vT; in vec2 vUv, vA; uniform sampler2D tColor, tRelief; uniform vec4 uSize; uniform float uShow, uPart, uTime, uSlide; layout(location = 0) out vec4 o;
void main() {
  vec2 uv = vec2(vUv.x + uSlide, min(vUv.y, .985)); float below = exp(-max(vUv.y - .985, 0.) * 5.);          // 물결 아래로는 깊은 물이 이어진다
  vec2 lim = vec2(500., 260.) * uPart; if (vA.x < -lim.x || vA.x > 2400. + lim.x || vA.y < -lim.y || vA.y > 1200. + lim.y) discard;       // 병풍일 때는 틀 안쪽만
  vec4 t = texture(tColor, uv); if (t.a < .02) discard; vec3 base = pow(t.rgb / t.a, vec3(2.2));
  float eat = vnoise2(vA * .012) * .7 + vnoise2(vA * .05) * .3; float alive = smoothstep(eat * .8, eat * .8 + .2, uShow); if (alive < .004) discard;
  vec3 V = normalize(uEye - vP), N = normalize(cross(vT, vec3(0., 1., 0.))); if (dot(N, V) < 0.) N = -N; vec3 T = vT;
  vec2 px = 1. / uSize.zw; float h = texture(tRelief, uv).r; vec2 g = vec2(texture(tRelief, uv + vec2(px.x, 0.)).r - texture(tRelief, uv - vec2(px.x, 0.)).r, texture(tRelief, uv + vec2(0., px.y)).r - texture(tRelief, uv - vec2(0., px.y)).r);
  Inlay k = inlay(vA * .040, .9); float gr = grain(k), lum = dot(base, vec3(.3, .55, .15)), seed = k.rnd.z; vec3 c;
#if KIND == 1
  float v = h, s = vA.x * .11; float w = vnoise2(vec2(s * 2., v * 13. - uTime * 1.5)) * .6 + vnoise2(vec2(s * 6., v * 26. - uTime * 2.7)) * .4; g = vec2(0.); base = mix(base * .35, vec3(.80, .90, 1.), smoothstep(.30, .78, w));
#endif
  vec3 n = normalize(N - T * g.x * 2.4 + vec3(0., 1., 0.) * g.y * 2.4 + vec3(k.tilt * .11, 0.));
  float hue = atan(base.g - base.r, base.b - base.r + 1e-4) * .10 + k.rnd.x * .12 + vA.y * .00016;
  vec3 R = reflect(-V, n), key = normalize(vec3(sin(uTime * .33) * .9, .55, .75)); float nv = sat(dot(n, V));
  vec3 film = nacreRamp(.05 + hue - (1. - nv) * .5 + gr * .04);
  vec3 lit = envLight(n, 1.) * .55 + vec3(1., .95, .86) * (.16 + .55 * sat(dot(n, key))); vec3 Lo = uOrb.xyz - vP; float d2 = dot(Lo, Lo); Lo *= inversesqrt(d2); vec3 orb = uOrbCol * uOrb.w / (1. + d2 * .018);
  c = base * (lit * .74 + orb * (.12 + 1.1 * sat(dot(n, Lo))));
  float spec = pow(sat(dot(R, key)), 26.) * .9 + pow(sat(dot(R, uMoonDir)), 40.) * .5; c += mix(film, vec3(1.), .25) * (envLight(R, .3) * .22 + spec * .32 + orb * pow(sat(dot(R, Lo)), 18.) * 1.3) * (.25 + 1.2 * lum) * (.7 + .5 * gr);
  c = mix(c, c * (.35 + film * 1.5), .50) * below;                                                             // 물감 아래로 비치는 자개 빛
#if KIND == 3
  c = base * (.62 + .30 * h) * vec3(1.3, .7, .6) + vec3(.20, .012, .004) * h; c += film * spec * .30 + vec3(1., .5, .3) * .10 * gr;
#elif KIND == 4
  c = mix(vec3(1., .97, .90), nacreRamp(.3 + k.rnd.x * .3 + gr * .05 - (1. - nv) * .3), .26) * (.46 + .26 * h) * mix(.7, 1., smoothstep(0., .05, k.gap));
#endif
  float near = smoothstep(.6, 5., length(uEye - vP)), a = t.a * alive * near;
  c += vec3(1.8, 1.0, .4) * smoothstep(.5, .0, abs(alive - .5)) * step(uShow, .995) * .5; o = vec4(applyFog(c, vP) * a, a);
}`,
      });
      m.renderOrder = -1 + l.z; m.userData = { ...l, color: null, relief: null, kind: l.kind }; this.layers.push(m); this.group.add(m); await warm(m);
    }
    this.layout(this.aspect ?? 1.7); this.ready = true;
  }
  // 세로 화면에서는 가운데만 보이므로 해와 달, 소나무를 안쪽으로 당긴다
  layout(aspect) {
    this.aspect = aspect; const k = Math.min(1, Math.max(0, (1.35 - aspect) / .85));
    for (const m of this.layers) { const { kind, x, w } = m.userData, s = x + w / 2 < W / 2 ? 1 : -1; m.material.uniforms.uPull.value.set(kind === 'sun' || kind === 'moon' ? s * 290 * k : kind === 'pine' || kind === 'rock' ? s * 420 * k : 0, kind === 'sun' || kind === 'moon' ? -60 * k : 0); }
  }
  update(t) {
    for (const m of this.layers) if (m.userData.kind === 'wave') { const z = m.userData.z; m.material.uniforms.uSlide.value = ((z < .7 ? 1 : z < .9 ? -1 : 1) * t * (4 + z * 14) / W) % 1; }
  }
}
