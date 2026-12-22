// 용문: 끊음질로 결을 새긴 검은 벼랑과 폭포, 그 위에 선 홍살문
import { Group, CylinderGeometry, SphereGeometry, Matrix4, Vector3, Quaternion, DoubleSide, Vector4, CustomBlending, OneFactor, OneMinusSrcAlphaFactor, InstancedBufferGeometry, InstancedBufferAttribute, BufferAttribute, DataTexture, RedFormat, RepeatWrapping, LinearFilter, LinearMipmapLinearFilter } from '../lib/three.min.js';
import { HASH, NOISE, LIGHT } from '../core/glsl.js';
import { U, shaderMesh, grid, merge } from '../core/mesh.js';
import { rng } from '../shards/build.js';
import { noise2, noise3, tile2, smoothstep } from '../core/noise.js';

const mat = (x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) => new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), rz).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), ry)).multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), rx)), new Vector3(sx, sy, sz));

// 홍살문: 두 기둥, 두 살대, 화살촉처럼 솟은 살, 가운데 태극과 삼지창
function gateGeometry() {
  const L = [], post = new CylinderGeometry(.34, .42, 13, 28), bar = new CylinderGeometry(.20, .20, 1, 20), rod = new CylinderGeometry(.075, .075, 1, 12), tip = new CylinderGeometry(0, .17, .62, 12), ring = new CylinderGeometry(1, 1, 1, 48), ball = new SphereGeometry(1, 20, 14);
  for (const s of [-1, 1]) {
    L.push({ g: post, m: mat(s * 7.1, 6.5, 0) }, { g: ring, m: mat(s * 7.1, .35, 0, .62, .7, .62), part: 3 }, { g: ring, m: mat(s * 7.1, 12.6, 0, .43, .18, .43), part: 1 }, { g: ball, m: mat(s * 7.1, 13.1, 0, .30, .42, .30), part: 1 });
    for (const y of [9.1, 11.3]) L.push({ g: ring, m: mat(s * 7.1, y, 0, .46, .5, .46), part: 1 });
  }
  for (const y of [9.1, 11.3]) L.push({ g: bar, m: mat(0, y, 0, 1, 16.4, 1, 0, 0, Math.PI / 2) }, { g: ball, m: mat(-8.2, y, 0, .22, .22, .22), part: 1 }, { g: ball, m: mat(8.2, y, 0, .22, .22, .22), part: 1 });
  for (let i = 0; i < 17; i++) {
    const x = (i - 8) * .78, mid = Math.abs(i - 8), h = mid === 0 ? 7.0 : mid === 1 ? 5.9 : 4.7, y = 8.2 + h / 2;
    L.push({ g: rod, m: mat(x, y, 0, 1, h, 1) }, { g: tip, m: mat(x, 8.2 + h + .28, 0), part: 1 });
  }
  L.push({ g: ring, m: mat(0, 10.2, .1, 1.28, .30, 1.28, Math.PI / 2), part: 2 }, { g: ring, m: mat(0, 10.2, .05, 1.42, .26, 1.42, Math.PI / 2), part: 1 });
  return merge(L);
}

// 벼랑: 능선 노이즈로 깎은 바위. 셰이더에서 깎으면 처음 굽는 데 몇 초가 걸려 여기서 미리 깎아 둔다
function cliffGeometry(top, low, zf, half, nu = 230, nv = 170) {
  const g = grid(nu, nv), W = nu + 1, H = nv + 1, P = new Float32Array(W * H * 3), N = new Float32Array(W * H * 3);
  const ridge = (x, y, z) => { let s = 0, a = .5; for (let i = 0; i < 4; i++) { const n = 1 - Math.abs(noise3(x, y, z) * 2 - 1); s += a * n * n; x = x * 2.07 + 11.3; y = y * 2.07 + 11.3; z = z * 2.07 + 11.3; a *= .5; } return s; };
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const qx = i / nu, qy = j / nv, x = (qx * 2 - 1) * 58, a = Math.abs(x), side = smoothstep(half - .6, half + 4.5, a), rise = top + 1 + side * (6 + 15 * noise2(x * .10 + 3, 1) + a * .22), y = low - 5 + (rise - low + 5) * qy;
    let px = x, py = y, pz = zf - 2.2 + 27 * smoothstep(half, 44, a) + side * (y - low) * -.10;
    const n = ridge(px * .085, py * .060, pz * .085), m = ridge(px * .23 + 4, py * .23 + 4, pz * .23 + 4);
    pz += side * ((n - .45) * 11 + (m - .5) * 2.6) + (1 - side) * (m - .5) * 1.4; px += side * (noise3(px * .15 + 9, py * .15 + 9, pz * .15 + 9) - .5) * 5 * Math.sign(x);
    const over = smoothstep(top - 1.2, top + .3, y) * (1 - side); py += (top - .5 - py) * over; pz -= over * (qy - (top - low + 4) / (rise - low + 5)) * 1500;                       // 폭포 위로는 강이 멀리 물러난다
    P.set([px, py, pz], (j * W + i) * 3);
  }
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const l = (j * W + Math.max(0, i - 1)) * 3, r = (j * W + Math.min(nu, i + 1)) * 3, d = (Math.max(0, j - 1) * W + i) * 3, u = (Math.min(nv, j + 1) * W + i) * 3;
    const ax = P[r] - P[l], ay = P[r + 1] - P[l + 1], az = P[r + 2] - P[l + 2], bx = P[u] - P[d], by = P[u + 1] - P[d + 1], bz = P[u + 2] - P[d + 2]; N.set([ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx], (j * W + i) * 3);
  }
  g.setAttribute('position', new BufferAttribute(P, 3)); g.setAttribute('normal', new BufferAttribute(N, 3)); return g;
}

// 물안개의 결. 겹겹이 겹치는 안개마다 셈하면 무거우므로 한 장 구워 두고 읽는다
function vapour(n = 128, per = 8) {
  const px = new Uint8Array(n * n); for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++) { let s = 0; for (let k = 1, a = .5; k < 16; k *= 2, a *= .5) s += a * tile2(x / n * per * k, y / n * per * k, per * k, k * 37); px[i++] = s * 255; }
  const t = new DataTexture(px, n, n, RedFormat); t.wrapS = t.wrapT = RepeatWrapping; t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}

export class Falls {
  constructor(light) {
    this.group = new Group(); this.top = 26; this.low = -10; this.z = -7; this.half = 9.5;
    const F = this.u = { ...light, uTime: U(0), uShow: U(1), uFall: U(new Vector4(this.top, this.low, this.z, this.half)), uPearl: light.uOrb };
    const cliff = shaderMesh(cliffGeometry(this.top, this.low, this.z, this.half), {
      uniforms: F, side: DoubleSide,
      vertex: /* glsl */`
in vec3 position, normal; uniform mat4 viewMatrix, projectionMatrix; out vec3 vP, vN;
void main() { vP = position; vN = normalize(normal); gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`,
      fragment: HASH + NOISE + LIGHT + /* glsl */`
in vec3 vP, vN; uniform vec4 uFall; layout(location = 0) out vec4 o;
void main() {
  cut(vP); vec3 V = normalize(uEye - vP), N = normalize(vN); if (dot(N, V) < 0.) N = -N;
  float w = fbm(vP * vec3(.075, .05, .075)), h = vP.y * 1.05 + w * 13. + vP.x * .16 * sign(vP.x), k = floor(h), f = fract(h) - .5, fw = fwidth(h);
  float u = (abs(vP.x) + vP.z * .85) * .95 + h11(k) * 17., g = floor(u), s = fract(u); vec2 id = vec2(g, k);
  float on = step(h21(id), .30 + .55 * smoothstep(.35, .62, vnoise(vP * .11 + 5.))) * smoothstep(0., .05, s) * smoothstep(1., .95, s);
  float lw = mix(.05, .16, h21(id + 7.)), line = smoothstep(lw + fw, lw - fw * .5, abs(f + .10 * sin(u * 2.1 + k))) * on * smoothstep(1.2, .5, fw);
  float n = fbm(vP * .9), wet = smoothstep(uFall.w + 7., uFall.w - 1., abs(vP.x));
  vec3 n2 = normalize(N + (vec3(vnoise(vP * 1.7), vnoise(vP * 1.7 + 9.), vnoise(vP * 1.7 + 21.)) - .5) * .7);
  float fr = .05 + .95 * pow(1. - sat(dot(n2, V)), 5.);
  vec3 c = vec3(.0045, .0048, .0060) * (.4 + n) + envLight(reflect(-V, n2), .42 - .3 * wet) * (.018 + .34 * fr) * (.3 + n) + uMoonCol * .020 * sat(dot(n2, uMoonDir)) * n;
  vec3 Lo = uOrb.xyz - vP; float d2 = dot(Lo, Lo); c += uOrbCol * uOrb.w * sat(dot(n2, normalize(Lo))) * .22 / (1. + d2 * .035) * (.3 + n);
  if (line > .003) {
    vec3 tn = normalize(N + (h33(vec3(id, 3.)) - .5) * .8); float gr = vnoise2(vec2(u * 9., f * 30.)) * 2. - 1.;
    c = mix(c, shadeShell(vP, tn, V, Shell(h21(id + 3.) * .34 - .18 + w * .5, h21(id + 11.) > .93 ? 1. : 0., .035, .3, 1.35), gr, h21(id + 1.)), line);
  }
  float mist = exp(-max(0., vP.y - uFall.y) * .16) * smoothstep(34., 8., abs(vP.x)); c = mix(c, uFogCol * 2. + uMoonCol * .012, mist * .5);
  o = vec4(applyFog(c, vP), 1.);
}`,
    });
    // 조각 사이를 채우는 물의 몸통
    const curtain = shaderMesh(grid(80, 90), {
      uniforms: F, transparent: true, depthWrite: false, side: DoubleSide, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
      vertex: /* glsl */`
in vec2 uv; uniform mat4 viewMatrix, projectionMatrix; uniform vec4 uFall; out vec3 vP; out vec2 vQ;
void main() { float x = (uv.x * 2. - 1.) * uFall.w, H = uFall.x - uFall.y, v = uv.y, T = sqrt(2. * H / 15.), tau = v * T; vec3 p = vec3(x * (1. + .10 * v), uFall.x + .15 - 7.5 * tau * tau, uFall.z + tau * 2.2 - .15); if (v < .001) p.z -= 6.; vQ = vec2(x, tau); vP = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
      fragment: HASH + NOISE + LIGHT + /* glsl */`
in vec3 vP; in vec2 vQ; uniform vec4 uFall; uniform float uTime; layout(location = 0) out vec4 o;
void main() {
  float s = vQ.y - uTime, x = vQ.x + .25 * sin(vQ.y * 3. + vQ.x), a = vnoise2(vec2(x * 2.3, s * 2.2)), b = vnoise2(vec2(x * 6.1 + 7., s * 3.4 + 3.)), c = vnoise2(vec2(x * 15. + 2., s * 5. + 9.));
  float w = sat(a * .55 + b * .5 + c * .35 - .34), edge = smoothstep(uFall.w * 1.04, uFall.w * .82, abs(vQ.x) + a * 1.4);
  vec2 d = vP.xy - uOrb.xy; float part = 1. - .92 * exp(-dot(d * vec2(1., .55), d * vec2(1., .55)) * .11) * smoothstep(16., 4., abs(uOrb.z - vP.z));     // 여의주가 물을 가른다
  float al = (.24 + .66 * w) * edge * part * smoothstep(0., .12, vQ.y);
  float down = sat((uFall.x - vP.y) / (uFall.x - uFall.y));
  vec3 lit = vec3(.016, .026, .036) + uMoonCol * (.018 + .11 * w * w) * mix(1., .6, down) + uFlash * .2; vec3 Lo = uOrb.xyz - vP; lit += uOrbCol * uOrb.w * (.08 + .5 * w) / (1. + dot(Lo, Lo) * .08);
  lit += vec3(.045, .06, .07) * smoothstep(.80, 1., down) * (1. + w);
  float fg = exp(-length(vP - uEye) * uFogDen); o = vec4(lit * al * fg + uFogCol * al * (1. - fg), al);
}`,
    });
    curtain.renderOrder = 4;
    const gate = this.gate = shaderMesh(gateGeometry(), {
      uniforms: F,
      vertex: /* glsl */`
in vec3 position, normal; in float part; uniform mat4 modelMatrix, viewMatrix, projectionMatrix; out vec3 vP, vN, vL; flat out float vK;
void main() { vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; vL = position; vN = mat3(modelMatrix) * normal; vK = part; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragment: HASH + NOISE + LIGHT + /* glsl */`
in vec3 vP, vN, vL; flat in float vK; layout(location = 0) out vec4 o;
void main() {
  cut(vP); vec3 V = normalize(uEye - vP), N = normalize(vN); float g = vnoise(vL * vec3(14., 1.6, 14.)) * 2. - 1.; vec3 c;
  if (vK > 2.5) c = shadeShell(vP, N, V, Shell(.3, 0., 0., .5, .22), g, .5);
  else if (vK > 1.5 && abs(vN.z) > .7) {                                                        // 태극
    vec2 q = (vL.xy - vec2(0., 10.2)) / 1.28; q = mat2(.86, .5, -.5, .86) * q; float up = step(0., q.y - 0.); vec2 a = q - vec2(-.5, 0.), b = q - vec2(.5, 0.); if (dot(a, a) < .25) up = 1.; if (dot(b, b) < .25) up = 0.;
    vec3 k = shadeShell(vP, N, V, Shell(mix(.92, .55, up), 0., .10, .3, 1.), g, .5); c = up > .5 ? dot(k, vec3(.45)) * vec3(1.5, .13, .06) + vec3(.10, .006, .003) : k * vec3(.25, .55, 1.4);
  } else if (vK > .5) c = shadeShell(vP, N, V, Shell(.3, 1., .04, .22, 1.2), g * .5, .5);
  else { vec3 k = shadeShell(vP, N, V, Shell(.3, 1., 0., .22, 1.), g, .5); c = dot(k, vec3(.42)) * vec3(1.15, .115, .045) + vec3(.060, .0045, .002); }
  o = vec4(applyFog(c, vP), 1.);
}`,
    });
    gate.position.set(0, this.top - 1.6, this.z + .6);
    // 물안개
    const puff = new InstancedBufferGeometry(), q = grid(1, 1), rand = rng(5), N = 46, data = new Float32Array(N * 4); puff.setAttribute('uv', q.attributes.uv); puff.setIndex(q.index);
    for (let i = 0; i < N; i++) data.set([(rand() * 2 - 1) * 17, rand(), rand(), 6 + rand() * 8], i * 4);
    puff.setAttribute('puff', new InstancedBufferAttribute(data, 4)); puff.instanceCount = N;
    const mist = shaderMesh(puff, {
      uniforms: { ...F, tPuff: U(vapour()) }, transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
      vertex: /* glsl */`
in vec2 uv; in vec4 puff; uniform mat4 viewMatrix, projectionMatrix; uniform vec4 uFall; uniform float uTime; out vec2 vQ; out float vA, vR; out vec3 vP;
void main() { float t = fract(puff.y + uTime * (.05 + .04 * puff.z)); vec3 p = vec3(puff.x * (1. + t * .5), uFall.y + 1. + t * (5. + 5. * puff.z), uFall.z + 4. + puff.z * 9. + t * 5.); vQ = uv * 2. - 1.; vA = smoothstep(0., .25, t) * smoothstep(1., .45, t); vR = puff.z * 40.; vP = p; vec4 v = viewMatrix * vec4(p, 1.); v.xy += vQ * puff.w * (.6 + .7 * t); gl_Position = projectionMatrix * v; }`,
      fragment: LIGHT + /* glsl */`
in vec2 vQ; in float vA, vR; in vec3 vP; uniform sampler2D tPuff; uniform float uTime; layout(location = 0) out vec4 o;
void main() { float r = length(vQ); if (r > 1.) discard; float n = texture(tPuff, (vQ * 1.6 + vR + uTime * .1) * .125).r; float a = smoothstep(1., .1, r) * smoothstep(.25, .8, n) * vA * .10; vec3 Lo = uOrb.xyz - vP; vec3 c = vec3(.045, .062, .080) + uMoonCol * .05 + uOrbCol * uOrb.w * .5 / (1. + dot(Lo, Lo) * .05) + uFlash * .3; o = vec4(c * a, a); }`,
    });
    mist.renderOrder = 6;
    this.group.add(cliff, curtain, gate, mist);
  }
}
