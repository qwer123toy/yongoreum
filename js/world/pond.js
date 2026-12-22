// 못: 물속에서 올려다본 연잎들. 달빛이 잎맥을 비춘다
import { Group, InstancedBufferGeometry, InstancedBufferAttribute, Float32BufferAttribute, DoubleSide } from '../lib/three.min.js';
import { HASH, NOISE, LIGHT } from '../core/glsl.js';
import { U, shaderMesh, grid } from '../core/mesh.js';
import { rng } from '../shards/build.js';

export class Pond {
  constructor(light) {
    this.group = new Group(); this.u = { ...light, uTime: U(0), uShow: U(1), uLevel: U(-5) };
    const rand = rng(77), leaves = [];
    for (let k = 0; k < 400 && leaves.length < 34; k++) {
      const a = rand() * 6.283, d = 9 + 34 * Math.sqrt(rand()), x = Math.cos(a) * d, z = Math.sin(a) * d - 6, r = 1.6 + 2.5 * rand() * rand() + d * .02;
      if (leaves.every(l => Math.hypot(l[0] - x, l[1] - z) > (l[2] + r) * .94)) leaves.push([x, z, r, rand()]);
    }
    const data = new InstancedBufferAttribute(new Float32Array(leaves.flat()), 4);
    const leaf = new InstancedBufferGeometry(), src = grid(56, 7); leaf.setAttribute('uv', src.attributes.uv); leaf.setIndex(src.index); leaf.setAttribute('leaf', data); leaf.instanceCount = leaves.length;
    const COMMON = /* glsl */`
in vec2 uv; in vec4 leaf; uniform mat4 viewMatrix, projectionMatrix; uniform float uTime, uShow, uLevel; out vec3 vP; out vec2 vQ; flat out float vR;`;
    const leaves3 = shaderMesh(leaf, {
      uniforms: this.u, side: DoubleSide,
      vertex: COMMON + /* glsl */`
void main() {
  float a = uv.x * TAU, r = uv.y, cut = smoothstep(.0, .30, abs(a - PI) + .02) ;                       // 한쪽이 갈라진 둥근 잎
  float edge = 1. + .035 * sin(a * 9. + leaf.w * 20.) + .02 * sin(a * 23.);
  vec2 q = vec2(cos(a + leaf.w * TAU), sin(a + leaf.w * TAU)) * r * edge * mix(1., cut, smoothstep(.12, 1., r));
  float R = leaf.z * smoothstep(leaf.w * .5, .5 + leaf.w * .5, uShow);
  vec3 p = vec3(leaf.x + .25 * sin(uTime * .3 + leaf.w * 30.), uLevel + .05 + .10 * sin(uTime * .8 + leaf.w * 40. + q.x * 2.) * r + .16 * r * r * (.5 + .5 * sin(a * 5. + leaf.w * 9.)), leaf.y + .2 * cos(uTime * .27 + leaf.w * 17.)); p.xz += q * R;
  vP = p; vQ = vec2(a, r); vR = leaf.w; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`,
      fragment: HASH + NOISE + LIGHT + /* glsl */`
in vec3 vP; in vec2 vQ; flat in float vR; layout(location = 0) out vec4 o;
void main() {
  cut(vP); vec3 V = normalize(uEye - vP); float r = vQ.y, a = vQ.x;
  float k = a / TAU * 21., f = abs(fract(k) - .5), fan = smoothstep(.055, .02, (.5 - f) * r) * smoothstep(.02, .12, r);   // 잎맥
  float br = abs(fract(k * 2. + .5) - .5); fan = max(fan, .6 * smoothstep(.06, .02, (.5 - br) * r * .5) * smoothstep(.55, .75, r));
  float n = fbm2(vec2(cos(a), sin(a)) * r * 5. + vR * 30.);
  bool under = V.y < 0.;
  vec3 through = mix(vec3(.004, .055, .035), vec3(.03, .22, .11), n * n * 1.6) * (.35 + 1.1 * uMoonCol) * (.5 + .5 * r);  // 달빛이 잎을 뚫고 내려온다
  vec3 vein = nacreRamp(a * .3 + vR + r * .3) * .34;
  vec3 c = under ? through + vein * fan * .8 : vec3(.010, .020, .016) + envLight(reflect(-V, vec3(0., 1., 0.)), .5) * .12 + vein * fan * 1.4;
  c += vec3(1., .72, .36) * smoothstep(.972, .99, r) * (under ? .5 : .35);
  o = vec4(under ? mix(hazeCol(-V), c, exp(-length(uEye - vP) * uFogDen * .8)) : applyFog(c, vP), 1.);
}`,
    });
    // 물 밑으로 늘어진 줄기
    const stem = new InstancedBufferGeometry(), s2 = grid(6, 26); stem.setAttribute('uv', s2.attributes.uv); stem.setIndex(s2.index); stem.setAttribute('leaf', data); stem.instanceCount = leaves.length;
    const stems = shaderMesh(stem, {
      uniforms: this.u, side: DoubleSide,
      vertex: COMMON + /* glsl */`
void main() {
  float a = uv.x * TAU, h = uv.y, d = h * 30.; vec2 bend = vec2(sin(h * 3.1 + leaf.w * 20. + uTime * .35), cos(h * 2.6 + leaf.w * 33. + uTime * .3)) * h * 2.6;
  vec3 p = vec3(leaf.x + bend.x, uLevel - d, leaf.y + bend.y); p.xz += vec2(cos(a), sin(a)) * (.055 + .05 * h) * smoothstep(leaf.w * .5, .5 + leaf.w * .5, uShow);
  vP = p; vQ = vec2(a, h); vR = leaf.w; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`,
      fragment: HASH + LIGHT + /* glsl */`
in vec3 vP; in vec2 vQ; flat in float vR; layout(location = 0) out vec4 o;
void main() { if (vP.y > uEye.y + 400.) discard; cut(vP); vec3 N = vec3(cos(vQ.x), 0., sin(vQ.x)), V = normalize(uEye - vP); float f = pow(1. - abs(dot(N, V)), 3.);
  o = vec4(applyFog(vec3(.004, .018, .014) + envLight(reflect(-V, N), .5) * (.05 + .3 * f) + nacreRamp(vP.y * .1 + vR) * .12 * f, vP), 1.); }`,
    });
    this.group.add(leaves3, stems);
  }
}
