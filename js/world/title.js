// 물 위에 선 거대한 글자 「용오름」: 검은 옻칠에 자개를 깨뜨려 박고 금선을 둘렀다
import { Shape, Path, ExtrudeGeometry, Mesh, Group, RawShaderMaterial, GLSL3, DoubleSide, ShapeUtils, Vector2 } from '../lib/three.min.js';
import { HEAD, HASH, NOISE, LIGHT, INLAY } from '../core/glsl.js';
import { GLYPHS, EM } from '../data/title.js';

function outlines(d) {
  const t = d.match(/[MLHVQCZ]|-?\d+(?:\.\d+)?/g), rings = []; let i = 0, c, x = 0, y = 0, r;
  const n = () => +t[i++];
  while (i < t.length) {
    if (/[A-Z]/.test(t[i])) c = t[i++];
    if (c === 'M') { r = []; rings.push(r); x = n(); y = n(); r.push(['M', x, y]); c = 'L'; }
    else if (c === 'L') { x = n(); y = n(); r.push(['L', x, y]); }
    else if (c === 'H') { x = n(); r.push(['L', x, y]); }
    else if (c === 'V') { y = n(); r.push(['L', x, y]); }
    else if (c === 'Q') { const a = n(), b = n(); x = n(); y = n(); r.push(['Q', a, b, x, y]); }
    else if (c === 'C') { const a = [n(), n(), n(), n()]; x = n(); y = n(); r.push(['C', ...a, x, y]); }
  }
  return rings;
}
const trace = (path, ring, k) => { for (const [c, ...v] of ring) { const p = v.map(q => q * k); c === 'M' ? path.moveTo(...p) : c === 'L' ? path.lineTo(...p) : c === 'Q' ? path.quadraticCurveTo(...p) : path.bezierCurveTo(...p); } return path; };

export function glyphShapes(ch, size) {
  const k = size / EM, rings = outlines(GLYPHS[ch].d).map(r => { const p = trace(new Path(), r, k); return { r, pts: p.getPoints(8), area: ShapeUtils.area(p.getPoints(8)) }; });
  // 가장 큰 고리의 방향이 바깥선, 반대 방향은 구멍
  const sign = Math.sign(rings.reduce((a, b) => Math.abs(b.area) > Math.abs(a.area) ? b : a).area);
  const solids = rings.filter(o => Math.sign(o.area) === sign).map(o => ({ ...o, shape: trace(new Shape(), o.r, k) }));
  for (const h of rings.filter(o => Math.sign(o.area) !== sign)) {
    const p = h.pts[0], inside = solids.filter(s => { let c = false; for (let i = 0, j = s.pts.length - 1; i < s.pts.length; j = i++) { const a = s.pts[i], b = s.pts[j]; if ((a.y > p.y) !== (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) c = !c; } return c; }).sort((a, b) => Math.abs(a.area) - Math.abs(b.area))[0];
    inside?.shape.holes.push(trace(new Path(), h.r, k));
  }
  return solids.map(s => s.shape);
}

export class Title {
  constructor(light) {
    this.group = new Group();
    this.u = { ...light, uTime: { value: 0 }, uShow: { value: 1 } };
    const material = new RawShaderMaterial({
      glslVersion: GLSL3, uniforms: this.u, side: DoubleSide,
      vertexShader: HEAD + /* glsl */`
in vec3 position, normal; uniform mat4 modelMatrix, viewMatrix, projectionMatrix; out vec3 vP, vN, vL, vO;
void main() { vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; vL = position; vO = normal; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: HEAD + HASH + NOISE + LIGHT + INLAY + /* glsl */`
in vec3 vP, vN, vL, vO; uniform float uTime, uShow; layout(location = 0) out vec4 o;
void main() {
  cut(vP);
  float rise = vnoise(vec3(vL.xy * 14., 3.)) * 3.2 + vL.y * 2.4; if (rise > uShow * 7.) discard;
  float edge = smoothstep(.5, 0., uShow * 7. - rise) * step(uShow, .999);
  vec3 V = normalize(uEye - vP), N = normalize(vN); if (dot(N, V) < 0.) N = -N;
  vec3 c;
  if (vO.z > .92) {
    vec2 q = vL.xy * 10.; Inlay k = inlay(q * 2.3 + vnoise2(q * .8) * .5, .92);
    vec3 n = normalize(N + vec3(k.tilt * .42, 0.));
    float g = grain(k), wave = vnoise2(q * .30 + 7.);
    Shell m = Shell(.17 + mix(-.11, .11, k.rnd.x) - wave * .66 + (k.rnd.z > .86 ? .22 : 0.), k.rnd.y > .975 ? 1. : 0., .02, .30, 1.12);
    c = shadeShell(vP, n, V, m, g, k.rnd.z) * mix(.12, 1., smoothstep(.012, .05, k.gap));
  } else if (vO.z > .12) c = shadeShell(vP, N, V, Shell(.3, 1., .03, .22, 1.25), vnoise(vL * 50.) - .5, .5);   // 비스듬한 모서리: 금
  else {
    float f = .04 + .96 * pow(1. - sat(dot(N, V)), 5.); vec3 Lo = uOrb.xyz - vP; float d2 = dot(Lo, Lo);
    c = envLight(reflect(-V, N), .12) * f * .8 + vec3(.010, .008, .008) + uOrbCol * uOrb.w / (1. + d2 * .06) * .05 * sat(dot(N, normalize(Lo)));
  }
  c += edge * vec3(2.6, 1.5, .6);
  o = vec4(applyFog(c, vP), 1.);
}`,
    });
    this.letters = [...'용오름'].map(ch => {
      const g = new ExtrudeGeometry(glyphShapes(ch, 1), { depth: .115, bevelEnabled: true, bevelThickness: .016, bevelSize: .014, bevelSegments: 3, curveSegments: 14 });
      const [x0, y0, x1, y1] = GLYPHS[ch].b.map(v => v / EM);
      g.translate(-(x0 + x1) / 2, -y0, -.065);
      const m = new Mesh(g, material); m.userData = { w: x1 - x0, h: y1 - y0 }; this.group.add(m); return m;
    });
    this.material = material;
  }
  // 가로 화면은 나란히, 세로 화면은 위에서 아래로 세운다. 정사각형에 가까우면 양 끝이 잘리지 않게 줄인다
  layout(aspect, water) {
    const wide = aspect > .92, s = wide ? 8.1 * Math.min(1, aspect * (1 + Math.max(0, 1.2 - aspect) * .62) / 1.4) : 5.9;
    this.letters.forEach((m, i) => {
      m.scale.set(s, s, s);
      if (wide) m.position.set((i - 1) * s * 1.05, water - .45, [-.5, -3.2, -1.2][i]);
      else m.position.set([-.5, .6, -.2][i], water - .4 + (2 - i) * s * 1.0, [-1.5, -3.5, -2][i]);
      m.rotation.y = wide ? [.16, 0, -.18][i] : [.12, -.1, .1][i];
    });
  }
}
