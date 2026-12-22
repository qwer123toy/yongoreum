// 공방의 옻칠판: 조각이 내려앉은 자리를 매끈한 자개 상감으로 굳힌다
import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, PlaneGeometry, Vector2, Vector3, Matrix4 } from '../lib/three.min.js';
import { HASH, NOISE, LIGHT, INLAY } from '../core/glsl.js';
import { U, shaderMesh } from '../core/mesh.js';

export class Panel {
  constructor(light) {
    this.canvas = document.createElement('canvas'); this.canvas.width = this.canvas.height = 4;
    this.u = { ...light, uTime: U(0), uSize: U(new Vector2(32, 18)), uAt: U(new Vector3()), uShow: U(0), uSet: U(0), tMask: U(null), uCell: U(3.1) };
    this.matrix = new Matrix4();
    this.mesh = shaderMesh(new PlaneGeometry(1, 1), {
      uniforms: this.u,
      vertex: /* glsl */`
in vec3 position; in vec2 uv; uniform mat4 viewMatrix, projectionMatrix; uniform vec2 uSize; uniform vec3 uAt; out vec3 vP; out vec2 vUv, vQ;
void main() { vUv = uv; vQ = position.xy * uSize; vP = uAt + vec3(vQ, 0.); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`,
      fragment: HASH + NOISE + LIGHT + INLAY + /* glsl */`
in vec3 vP; in vec2 vUv, vQ; uniform sampler2D tMask; uniform vec2 uSize; uniform float uTime, uShow, uSet, uCell; layout(location = 0) out vec4 o;
void main() {
  if (vnoise2(vQ * .9) * .8 + .2 * vnoise2(vQ * 4.) > uShow * 1.1) discard;
  vec3 V = normalize(uEye - vP), N = vec3(0., 0., 1.); vec2 e = uSize * .5 - abs(vQ);
  float n = fbm2(vQ * .35), deep = vnoise2(vQ * vec2(.6, 6.) + 9.);
  vec3 nl = normalize(N + vec3(vnoise2(vQ * .7) - .5, vnoise2(vQ * .7 + 7.) - .5, 0.) * .035); float fr = .045 + .955 * pow(1. - sat(dot(nl, V)), 5.);
  vec3 c = vec3(.0052, .0046, .0046) * (.6 + .6 * n) + vec3(.010, .0022, .0014) * smoothstep(.62, .9, deep) * .5 + envLight(reflect(-V, nl), .16) * fr * .8;       // 깊은 옻칠
  vec3 Lo = uOrb.xyz - vP; float d2 = dot(Lo, Lo); c += uOrbCol * uOrb.w * (.020 / (1. + d2 * .05) + pow(sat(dot(reflect(-V, nl), normalize(Lo))), 70.) * .35);
  vec3 m = texture(tMask, vUv).rgb; float set = smoothstep(.0, .25, uSet * 1.35 - vUv.x * .9 - .2 * vnoise2(vQ * 2.));
  if (m.r > .02 && set > .001) {
    Inlay k = inlay(vQ * uCell + vnoise2(vQ * 1.4) * .5, .92); float g = grain(k), wave = sin(vQ.x * .42 + 1.) * .5 + sin(vQ.y * .7 - vQ.x * .23) * .5;
    vec3 p = shadeShell(vP, normalize(N + vec3(k.tilt * .42, 0.)), V, Shell(.10 - wave * .30 + (k.rnd.x - .5) * .16, k.rnd.y > .975 ? 1. : 0., .03, .28, 1.18), g, k.rnd.z) * mix(.14, 1., smoothstep(.012, .055, k.gap));
    c = mix(c, p, smoothstep(.42, .58, m.r) * set);
  }
  float line = smoothstep(.35, .65, m.g) * set; if (line > .01) c = mix(c, shadeShell(vP, N, V, Shell(.3, 1., .04, .2, 1.2), n - .5, .5), line);
  float seal = smoothstep(.4, .6, m.b) * set; if (seal > .01) c = mix(c, vec3(.46, .030, .012) * (.7 + .5 * n) + envLight(reflect(-V, nl), .3) * fr * .7, seal);         // 주칠 도장
  float rim = min(e.x, e.y); c = mix(shadeShell(vP, normalize(N + vec3(sign(vQ.x) * step(e.x, e.y), sign(vQ.y) * step(e.y, e.x), 0.) * .7), V, Shell(.3, 1., .02, .24, 1.), n - .5, .5) * .8, c, smoothstep(.06, .10, rim));
  o = vec4(applyFog(c, vP), 1.);
}`,
    });
    this.mesh.visible = false;
  }
  // draw(g, W, H) 가 빨강으로 그린 모양은 자개 상감, 초록은 금선, 파랑은 주칠 도장이 된다
  write(draw, w, h) {
    const W = 2048, H = Math.round(W * h / w), c = this.canvas; c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true });
    g.globalCompositeOperation = 'source-over'; g.fillStyle = '#000'; g.fillRect(0, 0, W, H); draw(g, W, H);
    this.tex?.dispose(); const t = this.tex = new CanvasTexture(c); t.colorSpace = NoColorSpace; t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; this.u.tMask.value = t; this.u.uSize.value.set(w, h);
    const px = g.getImageData(0, 0, W, H).data, k = 2, mw = W / k, mh = H / k | 0, data = new Uint8Array(mw * mh); for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) data[y * mw + x] = px[(y * k * W + x * k) * 4];
    return { data, w: mw, h: mh };
  }
  place(at) { this.u.uAt.value.copy(at); this.matrix.makeTranslation(at.x, at.y, at.z); }
}
