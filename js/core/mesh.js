// 메시를 짧게 만드는 도구들
import { BufferGeometry, Float32BufferAttribute, BufferAttribute, Mesh, RawShaderMaterial, GLSL3, Matrix4, Vector3 } from '../lib/three.min.js';
import { HEAD } from './glsl.js';

export const U = v => ({ value: v });

export function shaderMesh(geometry, { uniforms, vertex, fragment, ...options }) {
  const m = new Mesh(geometry, new RawShaderMaterial({ glslVersion: GLSL3, uniforms, vertexShader: HEAD + vertex, fragmentShader: HEAD + fragment, ...options }));
  m.frustumCulled = false; return m;
}

// 여러 도형을 하나로 합친다: [{ g, m: Matrix4, part }]. part 는 재질 번호가 된다
export function merge(list) {
  const P = [], N = [], K = [], I = [], v = new Vector3(), nm = new Matrix4(); let base = 0;
  for (const { g, m, part = 0 } of list) {
    const p = g.attributes.position, n = g.attributes.normal, ix = g.index?.array ?? Array.from({ length: p.count }, (_, i) => i); nm.copy(m).invert().transpose();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m); P.push(v.x, v.y, v.z); v.fromBufferAttribute(n, i).transformDirection(nm); N.push(v.x, v.y, v.z); K.push(part); }
    for (const i of ix) I.push(i + base); base += p.count;
  }
  const out = new BufferGeometry(); out.setAttribute('position', new Float32BufferAttribute(P, 3)); out.setAttribute('normal', new Float32BufferAttribute(N, 3)); out.setAttribute('part', new Float32BufferAttribute(K, 1)); out.setIndex(I);
  return out;
}

// u, v 가 0..1 인 격자. 모양은 정점 셰이더가 정한다
export function grid(nu, nv) {
  const uv = new Float32Array((nu + 1) * (nv + 1) * 2), ix = new Uint32Array(nu * nv * 6); let q = 0;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const o = j * (nu + 1) + i; uv[o * 2] = i / nu; uv[o * 2 + 1] = j / nv; if (i < nu && j < nv) { ix.set([o, o + 1, o + nu + 1, o + 1, o + nu + 2, o + nu + 1], q); q += 6; } }
  const g = new BufferGeometry(); g.setAttribute('uv', new BufferAttribute(uv, 2)); g.setIndex(new BufferAttribute(ix, 1)); return g;
}
