// 후처리: 번지는 빛, 색 보정, 옻칠 비네팅, 먹 모드
import { Vector2, Vector3 } from '../lib/three.min.js';
import { Pass, target } from './pass.js';
import { HASH, NOISE } from './glsl.js';

const LEVELS = 6;

export class Post {
  constructor() {
    const U = v => ({ value: v });
    // 밝은 부분을 걸러 13점으로 줄인다 (Jimenez 방식): 작은 반짝임이 깜박이지 않는다
    this.down = new Pass(/* glsl */`
uniform sampler2D tMap; uniform vec2 uPx; uniform float uFirst; out vec4 o;
vec3 s(vec2 d) { vec3 c = min(texture(tMap, vUv + d * uPx).rgb, vec3(40.)); return uFirst > .5 ? c / (1. + max(c.r, max(c.g, c.b)) * .22) : c; }
void main() {
  vec3 c = (s(vec2(-1, -1)) + s(vec2(1, -1)) + s(vec2(-1, 1)) + s(vec2(1, 1))) * .125 + s(vec2(0)) * .125;
  c += (s(vec2(-2, -2)) + s(vec2(2, -2)) + s(vec2(-2, 2)) + s(vec2(2, 2))) * .03125 + (s(vec2(-2, 0)) + s(vec2(2, 0)) + s(vec2(0, -2)) + s(vec2(0, 2))) * .0625;
  if (uFirst > .5) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(.55, 1.6, l) * .92 + .08; }
  o = vec4(c, 1.);
}`, { tMap: U(null), uPx: U(new Vector2()), uFirst: U(0) });
    this.up = new Pass(/* glsl */`
uniform sampler2D tMap, tAdd; uniform vec2 uPx; uniform float uMix; out vec4 o;
vec3 s(vec2 d) { return texture(tMap, vUv + d * uPx).rgb; }
void main() {
  vec3 c = s(vec2(0)) * 4. + (s(vec2(-1, 0)) + s(vec2(1, 0)) + s(vec2(0, -1)) + s(vec2(0, 1))) * 2. + s(vec2(-1, -1)) + s(vec2(1, -1)) + s(vec2(-1, 1)) + s(vec2(1, 1));
  o = vec4(texture(tAdd, vUv).rgb + c / 16. * uMix, 1.);
}`, { tMap: U(null), tAdd: U(null), uPx: U(new Vector2()), uMix: U(1) });
    this.final = new Pass(HASH + NOISE + /* glsl */`
uniform sampler2D tMap, tBloom; uniform vec2 uRes; uniform float uTime, uBloom, uExposure, uInk, uVignette, uSplit, uFade, uSat; uniform vec3 uGrade, uLift, uVeilCol; uniform float uVeil, uWet, uSwim, uAspect; out vec4 o;
// 색조를 지키는 톤매핑 (Khronos PBR Neutral)
vec3 tone(vec3 c) {
  float x = min(c.r, min(c.g, c.b)), off = x < .08 ? x - 6.25 * x * x : .04; c -= off;
  float pk = max(c.r, max(c.g, c.b)); if (pk < .76) return c;
  float np = 1. - .0576 / (pk + .24 - .76); c *= np / pk;
  return mix(c, vec3(np), 1. - 1. / (.15 * (pk - np) + 1.));
}
void main() {
  vec2 q = vUv - .5, at = vUv; float r2 = dot(q, q);
  if (uSwim > .001) at += uSwim * .0035 * vec2(sin(vUv.y * 17. + uTime * 1.7), cos(vUv.x * 21. + uTime * 1.3)) * (1. - 2. * abs(q));
  if (uWet > .002) {                                  // 수면을 뚫고 나온 뒤 렌즈를 타고 흐르는 물
    vec2 w = vec2(vUv.x * uAspect, vUv.y) * vec2(3.2, 1.5) + vec2(0., uTime * .55); float e = .02, h = fbm2(w * 1.6), hx = fbm2((w + vec2(e, 0.)) * 1.6), hy = fbm2((w + vec2(0., e)) * 1.6);
    at += vec2(hx - h, hy - h) / e * .030 * uWet * smoothstep(.30, .62, h + uWet * .35);
  }
  at = clamp(at, .001, .999); vec2 d = q * r2 * uSplit;
  vec3 c = vec3(texture(tMap, at - d).r, texture(tMap, at).g, texture(tMap, at + d).b);
  vec3 b = vec3(texture(tBloom, at - d).r, texture(tBloom, at).g, texture(tBloom, at + d).b);
  c = (c + b * uBloom) * uExposure;
  if (uVeil > .001) { vec2 w = vec2(vUv.x * uAspect, vUv.y) * 1.6; float n = fbm2(w + vec2(uTime * .10, -uTime * .25)) * .65 + fbm2(w * 2.7 - uTime * .2) * .35; c = mix(c, uVeilCol * (.65 + .7 * n), smoothstep(n * .75, n * .75 + .42, uVeil * 1.18)); }
  c = c * uGrade + uLift;
  float l = dot(c, vec3(.2126, .7152, .0722)); c = max(mix(vec3(l), c, uSat), 0.);
  c *= mix(1., smoothstep(.62, .06, r2), uVignette);
  c = tone(c);
  c = mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1. / 2.4)) - .055, step(.0031308, c));
  if (uInk > .001) {                                  // 먹: 한지 위에 뒤집어 앉힌다
    vec2 px = vUv * uRes; float a = dot(c, vec3(.3, .55, .15)), red = sat((c.r - max(c.g, c.b)) * 2.4 - .12);
    float fib = fbm2(px * vec2(.012, .05)) * .5 + fbm2(px * vec2(.06, .013) + 40.) * .5, grainy = vnoise2(px * .9);
    vec3 paper = vec3(.945, .915, .845) * (.93 + .11 * fib) - .018 * grainy;
    float ink = pow(sat(a * 1.18), .72); ink = sat(ink + (fib - .5) * .22 * smoothstep(0., .3, ink) * (1. - ink));
    vec3 k = mix(paper, vec3(.085, .075, .075), ink); k = mix(k, vec3(.72, .13, .08), red * .9);
    c = mix(c, k, uInk);
  }
  c += (h21(gl_FragCoord.xy + fract(uTime) * 91.7) - .5) / 255. * 3.2;
  o = vec4(c * uFade, 1.);
}`, { tMap: U(null), tBloom: U(null), uRes: U(new Vector2()), uTime: U(0), uBloom: U(.9), uExposure: U(1), uInk: U(0), uVignette: U(.85), uSplit: U(.004), uFade: U(1), uSat: U(1.06), uGrade: U(new Vector3(1, 1, 1)), uLift: U(new Vector3()), uVeil: U(0), uVeilCol: U(new Vector3(.2, .25, .28)), uWet: U(0), uSwim: U(0), uAspect: U(1) });
  }
  resize(w, h) {
    this.mips?.forEach(t => t.dispose()); this.ups?.forEach(t => t.dispose());
    this.mips = []; this.ups = [];
    for (let i = 0; i < LEVELS; i++) { w = Math.max(2, w >> 1); h = Math.max(2, h >> 1); this.mips.push(target(w, h)); if (i < LEVELS - 1) this.ups.push(target(w, h)); }
  }
  render(renderer, scene, out = null) {
    let src = scene;
    this.mips.forEach((t, i) => {
      this.down.u.tMap.value = src.texture; this.down.u.uPx.value.set(1 / src.width, 1 / src.height); this.down.u.uFirst.value = i ? 0 : 1;
      this.down.render(renderer, t); src = t;
    });
    for (let i = LEVELS - 2; i >= 0; i--) {
      this.up.u.tMap.value = src.texture; this.up.u.tAdd.value = this.mips[i].texture; this.up.u.uPx.value.set(1 / src.width, 1 / src.height); this.up.u.uMix.value = 1.02;
      this.up.render(renderer, this.ups[i]); src = this.ups[i];
    }
    this.final.u.tMap.value = scene.texture; this.final.u.tBloom.value = src.texture; this.final.u.uRes.value.set(scene.width, scene.height); this.final.u.uAspect.value = scene.width / scene.height;
    this.final.render(renderer, out);
  }
}
