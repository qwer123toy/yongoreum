// three.js 에서 쓰는 것만 골라 묶는다: npx esbuild tools/three-entry.js --bundle --format=esm --minify --outfile=js/lib/three.min.js
export {
  WebGLRenderer, WebGLRenderTarget, WebGL3DRenderTarget, Scene, PerspectiveCamera, OrthographicCamera, Mesh, Points, Group, Object3D,
  BufferGeometry, InstancedBufferGeometry, BufferAttribute, InstancedBufferAttribute, Float32BufferAttribute,
  PlaneGeometry, SphereGeometry, CylinderGeometry, RawShaderMaterial, ShaderMaterial, DataTexture, Data3DTexture, CanvasTexture, VideoTexture, Texture, DepthTexture,
  Vector2, Vector3, Vector4, Matrix3, Matrix4, Quaternion, Color, Euler, MathUtils, CatmullRomCurve3, Plane, Ray, Raycaster, Sphere, Box3,
  Shape, Path, ShapePath, ExtrudeGeometry, ShapeGeometry, ShapeUtils, DataUtils,
  FloatType, HalfFloatType, UnsignedByteType, UnsignedIntType, RGBAFormat, RedFormat, RGFormat, DepthFormat,
  NearestFilter, LinearFilter, LinearMipmapLinearFilter, ClampToEdgeWrapping, RepeatWrapping, MirroredRepeatWrapping, GLSL3,
  AdditiveBlending, NormalBlending, CustomBlending, NoBlending, AddEquation, OneFactor, ZeroFactor, SrcAlphaFactor, OneMinusSrcAlphaFactor,
  DoubleSide, BackSide, FrontSide, NoToneMapping, LinearSRGBColorSpace, SRGBColorSpace, NoColorSpace, REVISION,
  LessEqualDepth, AlwaysDepth, GreaterEqualDepth, EqualDepth, DynamicDrawUsage, TriangleStripDrawMode,
} from 'three';
