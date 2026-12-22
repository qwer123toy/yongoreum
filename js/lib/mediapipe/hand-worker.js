// 손 읽기 작업자. 추론을 화면 그리는 스레드에서 떼어 놓는다.
//   받는 것: { delegate: 'CPU'|'GPU', urls: [wasm, 모델] } 한 번, 그다음부터 { frame, t }
//   보내는 것: { ready }, { result, t, ms, aspect }, { error }
import { HandLandmarker } from './vision_bundle.mjs';

// GPU 추론이 화면 그리기와 부딪히지 않게 WebGL 호출 몇 개를 감싼다.
//  1) 출력 텐서를 하나씩 읽으면 그때마다 화면을 그리는 명령 뒤에 줄을 선다. 한 장에 모아 한 번에 읽는다.
//  2) 셰이더를 준비하는 동안 GPU 프로세스를 오래 붙잡으면 페이지 전체가 멈춘다. 하나씩 끊어서 기다린다.
function gpuCanvas() {
  const canvas = new OffscreenCanvas(1, 1), open = canvas.getContext.bind(canvas);
  let gl = null;
  canvas.getContext = (type, options) => gl ??= gather(open(type, options));
  canvas.addEventListener('webglcontextlost', () => postMessage({ error: 'GPU 연결이 끊김' }));
  return canvas;
}

function gather(gl) {
  if (!gl) return gl;
  const raw = {};
  for (const name of ['createTexture', 'texStorage2D', 'texImage2D', 'deleteTexture', 'bindFramebuffer', 'framebufferTexture2D', 'readPixels', 'linkProgram', 'useProgram', 'drawArrays']) raw[name] = gl[name].bind(gl);

  const outputs = new Map();      // 이번 장면에서 새로 만든 출력 텐서: 텍스처 → { width, data }
  let building = false, latest = null, attached = null, bound = null, sheet = null, source = null, room = 0;
  gl.texImage2D = (...args) => { building = false; outputs.clear(); raw.texImage2D(...args); };   // 새 장면이 들어왔다
  gl.linkProgram = program => { building = true; outputs.clear(); raw.linkProgram(program); };    // 가중치 텍스처와 헷갈리지 않게, 짓는 동안은 모으지 않는다
  gl.createTexture = () => latest = raw.createTexture();
  gl.deleteTexture = texture => { outputs.delete(texture); raw.deleteTexture(texture); };
  gl.texStorage2D = (target, levels, format, width, height) => {
    raw.texStorage2D(target, levels, format, width, height);
    if (!building && height === 1 && target === gl.TEXTURE_2D && format === gl.RGBA32F) outputs.set(latest, { width, data: null });
  };
  gl.bindFramebuffer = (target, buffer) => { bound = buffer; raw.bindFramebuffer(target, buffer); };
  gl.framebufferTexture2D = (target, slot, kind, texture, level) => { attached = texture; raw.framebufferTexture2D(target, slot, kind, texture, level); };

  const collect = () => {
    const list = [...outputs], width = Math.max(...list.map(([, o]) => o.width));
    if (width > room || !sheet) {
      const texture = raw.createTexture(), before = gl.getParameter(gl.TEXTURE_BINDING_2D);
      room = width;
      gl.bindTexture(gl.TEXTURE_2D, texture);
      raw.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, room, 8);
      gl.bindTexture(gl.TEXTURE_2D, before);
      sheet ??= gl.createFramebuffer();
      source ??= gl.createFramebuffer();
      raw.bindFramebuffer(gl.DRAW_FRAMEBUFFER, sheet);
      raw.framebufferTexture2D(gl.DRAW_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    }
    raw.bindFramebuffer(gl.DRAW_FRAMEBUFFER, sheet);
    raw.bindFramebuffer(gl.READ_FRAMEBUFFER, source);
    list.forEach(([texture, o], row) => {
      raw.framebufferTexture2D(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
      gl.blitFramebuffer(0, 0, o.width, 1, 0, row, o.width, row + 1, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    });
    const data = new Float32Array(width * list.length * 4);
    raw.bindFramebuffer(gl.READ_FRAMEBUFFER, sheet);
    raw.readPixels(0, 0, width, list.length, gl.RGBA, gl.FLOAT, data);
    raw.bindFramebuffer(gl.FRAMEBUFFER, bound);
    list.forEach(([, o], row) => { o.data = data.subarray(row * width * 4, (row * width + o.width) * 4); });
  };
  gl.readPixels = (x, y, width, height, format, type, target, offset) => {
    const output = outputs.get(attached);
    if (!output || outputs.size > 8 || output.width !== width || type !== gl.FLOAT) { raw.readPixels(x, y, width, height, format, type, target, offset); return; }
    if (!output.data) collect();
    target.set(output.data, offset);
  };

  const parallel = gl.getExtension('KHR_parallel_shader_compile'), linked = new Set(), drawn = new Set();
  let program = null;
  gl.useProgram = next => {
    program = next;
    if (next && parallel && !linked.has(next)) {
      linked.add(next);
      gl.flush();
      while (!gl.getProgramParameter(next, parallel.COMPLETION_STATUS_KHR) && !gl.isContextLost()) rest(3);
    }
    raw.useProgram(next);
  };
  gl.drawArrays = (...args) => {
    raw.drawArrays(...args);
    if (drawn.has(program)) return;
    drawn.add(program);
    gl.getError();                // 윈도우에서는 처음 그릴 때 셰이더를 한 번 더 짓는다. 여기까지 끝나기를 기다렸다가 다음으로 간다
  };
  return gl;
}

function rest(ms) {
  const until = performance.now() + ms;
  while (performance.now() < until);
}

// CPU 추론도 원래는 그림을 GPU에 올렸다가 도로 읽어 온다. 2D 캔버스로 바로 풀어 GPU를 기다리지 않게 한다
function cpuCanvas() {
  const canvas = new OffscreenCanvas(1, 1), open = canvas.getContext.bind(canvas);
  let gl = null, flat = null;
  canvas.getContext = (type, options) => {
    if (gl) return gl;
    gl = open(type, options);
    if (!gl) return gl;
    const upload = gl.texImage2D.bind(gl), read = gl.readPixels.bind(gl);
    gl.texImage2D = (...args) => {
      if (args.length !== 6) { upload(...args); return; }
      const picture = args[5], [width, height] = sizeOf(picture);
      if (flat?.canvas.width !== width || flat.canvas.height !== height) flat = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true, alpha: false });
      flat.drawImage(picture, 0, 0, width, height);
    };
    gl.readPixels = (x, y, width, height, format, kind, target, offset) => {
      if (kind === gl.UNSIGNED_BYTE) target.set(flat.getImageData(x, y, width, height).data, offset);
      else read(x, y, width, height, format, kind, target, offset);
    };
    return gl;
  };
  return canvas;
}

const sizeOf = picture => [picture.displayWidth ?? picture.width, picture.displayHeight ?? picture.height];

// 예열에 쓰는 손 그림. 손이 보여야 손가락 모델까지 미리 준비된다
function paintedHand() {
  const canvas = new OffscreenCanvas(640, 480), g = canvas.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, 640, 480);
  g.translate(320, 288);
  g.lineCap = g.lineJoin = 'round';
  g.fillStyle = g.strokeStyle = '#c98d6a';
  g.shadowColor = 'rgba(60, 20, 10, .55)';
  g.shadowBlur = 10;
  g.shadowOffsetX = 3;
  const stroke = (width, path) => { g.lineWidth = width; g.stroke(new Path2D(path)); };
  stroke(58, 'M0 60V200');                                                                            // 손목
  g.fill(new Path2D('M-46-34Q0-58 46-34Q52 40 28 74H-28Q-54 40-46-34'));                             // 손바닥
  stroke(20, 'M-37-30Q-46-80-56-112');
  stroke(22, 'M-13-42Q-17-100-20-146M12-44Q14-104 15-158M36-34Q44-90 50-138');
  stroke(25, 'M34 40Q78 14 96-26');                                                                   // 엄지
  return canvas;
}

let reader = null;

async function prepare({ delegate, urls: [wasmBinaryPath, modelAssetPath] }) {
  const canvas = delegate === 'GPU' ? gpuCanvas() : cpuCanvas();
  const wasmLoaderPath = new URL('vision_wasm_module_internal.js', import.meta.url).href;
  const made = await HandLandmarker.createFromOptions({ wasmLoaderPath, wasmBinaryPath }, {
    canvas, runningMode: 'VIDEO', numHands: 2, minHandDetectionConfidence: 0.55, minHandPresenceConfidence: 0.5, minTrackingConfidence: 0.5,
    baseOptions: { modelAssetPath, delegate },
  });
  const hand = paintedHand();
  if (!made.detectForVideo(hand, 1).landmarks.length) throw new Error(`${delegate} 추론이 예열용 손을 읽지 못함`);
  made.detectForVideo(hand, 2);
  reader = made;
  postMessage({ ready: true });
}

function look({ frame, t }) {
  try {
    const from = performance.now(), { landmarks, worldLandmarks, handedness } = reader.detectForVideo(frame, t), [width, height] = sizeOf(frame);
    postMessage({ result: { landmarks, worldLandmarks, handedness }, t, ms: performance.now() - from, aspect: width / height });
  } finally {
    frame.close();
  }
}

onmessage = async ({ data }) => {
  try {
    if (data.frame) look(data);
    else await prepare(data);
  } catch (error) {
    postMessage({ error: String(error?.message ?? error) });
  }
};
