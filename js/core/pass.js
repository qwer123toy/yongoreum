import { Mesh, OrthographicCamera, BufferGeometry, Float32BufferAttribute, RawShaderMaterial, GLSL3, NoBlending, WebGLRenderTarget, HalfFloatType, RGBAFormat, LinearFilter, ClampToEdgeWrapping } from '../lib/three.min.js';
import { HEAD } from './glsl.js';

// 화면을 덮는 삼각형 하나로 셰이더를 실행하는 도구
const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
const tri = new BufferGeometry();
tri.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));

const VERT = /* glsl */`
in vec3 position; out vec2 vUv;
void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }`;

export class Pass {
  constructor(frag, uniforms = {}, options = {}) {
    this.material = new RawShaderMaterial({
      glslVersion: GLSL3, vertexShader: HEAD + VERT, fragmentShader: HEAD + 'in vec2 vUv;\n' + frag,
      uniforms, depthTest: false, depthWrite: false, blending: NoBlending, ...options,
    });
    this.mesh = new Mesh(tri, this.material);
    this.mesh.frustumCulled = false; this.camera = camera;
    this.u = uniforms;
  }
  render(renderer, target = null) {
    renderer.setRenderTarget(target);
    renderer.render(this.mesh, camera);
  }
  dispose() { this.material.dispose(); }
}

export function target(w, h, options = {}) {
  return new WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), {
    type: HalfFloatType, format: RGBAFormat, minFilter: LinearFilter, magFilter: LinearFilter,
    wrapS: ClampToEdgeWrapping, wrapT: ClampToEdgeWrapping, depthBuffer: false, generateMipmaps: false, ...options,
  });
}
