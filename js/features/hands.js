// 웹캠에 비친 맨손을 읽는다.
// 영상은 이 기기 안에서만 다루고 저장하거나 보내지 않는다. 모델과 실행 파일도 이 사이트에서만 받는다.
//
//   const hands = new Hands();
//   await hands.start(text => { status.textContent = text; });
//   매 프레임: hands.update(now);  hands.hands.forEach(h => 여의주(h.x, h.y, h.z, h.grab));
//             const g = hands.takeGesture();  if (g?.type === 'burst') 흩뿌리기(g.x, g.y);
//
// 좌표는 모두 거울처럼 뒤집은 화면 기준(왼쪽 위 0,0 / 오른쪽 아래 1,1)이다.

const LIB = new URL('../lib/mediapipe/', import.meta.url);
const FILES = [
  { name: 'vision_wasm_module_internal.wasm', type: 'application/wasm', bytes: 13793942 },
  { name: 'hand_landmarker.task', type: 'application/octet-stream', bytes: 7819105 },
];

// 카메라 화면에서 이 네모 안만 움직여도 모니터 끝에서 끝까지 닿는다. 손가락이 위로 뻗으므로 위쪽을 더 남긴다.
// 영상 위에 points를 겹쳐 그리려면 이 값으로 되돌린다: 영상x = left + x * (right - left)
export const REACH = { left: 0.155, right: 0.845, top: 0.3, bottom: 0.82 };

const PALM = [0, 5, 9, 13, 17];
const FINGERS = [[5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20]];

const COAST = 250;          // ms, 손을 놓쳐도 이만큼은 가던 길로 흘려보낸다
const STEADY = 1.3;         // Hz, 가만히 있을 때 떨림을 거르는 세기
const NIMBLE = 16;          // 빨라질수록 거르기를 푸는 정도
const STILL = 0.15;         // 화면/초, 이보다 느린 움직임은 떨림으로 본다
const LEAD = 0.05;          // 초, 찍고 읽는 동안 지나간 시간을 앞질러 그리는 한도
const SETTLE = 0.015;       // 초, 새로 읽은 자리로 옮겨 가는 시간
const GESTURE_LIFE = 600;   // ms, 아무도 가져가지 않은 손짓은 버린다

const clamp = v => Math.min(1, Math.max(0, v));
const ramp = (a, b, v) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };
const ease = (dt, tau) => 1 - Math.exp(-dt / tau);
const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const mean = list => list.reduce((sum, v) => sum + v, 0) / list.length;

// ───────── 손 하나의 모양 읽기 (21개 점, world는 미터 단위) ─────────

// 고른 것들이 '모두' 그럴 때만 1에 가까워진다. 검지만 편 손을 주먹이나 보자기로 보지 않으려는 것
const together = list => (mean(list) + Math.min(...list)) / 2;

export function readPose(world) {
  // 곧게 편 손가락은 1, 말아 쥔 손가락은 0.3쯤. 손의 크기와 방향에 상관없다
  const straight = FINGERS.map(([m, p, d, t]) => gap(world[m], world[t]) / (gap(world[m], world[p]) + gap(world[p], world[d]) + gap(world[d], world[t])));
  return {
    grab: together(straight.map(s => 1 - ramp(0.45, 0.85, s))),
    open: together(straight.map(s => ramp(0.6, 0.92, s))),
    // 주먹을 쥐어도 엄지와 검지 끝은 가깝다. 검지 끝이 손바닥에서 떨어져 있을 때만 집은 것으로 본다
    pinch: (1 - ramp(0.02, 0.05, gap(world[4], world[8]))) * ramp(0.03, 0.045, gap(world[8], world[5])),
  };
}

// 영상 높이를 1로 볼 때 1m가 얼마나 크게 보이는지. 손을 돌리거나 쥐어도 흔들리지 않는다
function sizeOf(image, world, aspect) {
  const spread = (list, sx) => {
    const cx = mean(list.map(p => p.x)), cy = mean(list.map(p => p.y));
    return list.reduce((sum, p) => sum + ((p.x - cx) * sx) ** 2 + (p.y - cy) ** 2, 0);
  };
  return Math.sqrt(spread(image, aspect) / Math.max(1e-9, spread(world, 1)));
}

// ───────── 여러 프레임에 걸쳐 손을 이어 보기 ─────────

class Track {
  constructor(id, seen, t) {
    this.id = id;
    this.seen = t;
    this.hits = 0;
    this.missed = 0;                          // 마지막으로 본 뒤 헛걸음한 시간(ms)
    this.fresh = 0;                           // 끊기지 않고 이어 본 장수
    this.leaning = 0;                         // 오른손이면 +, 왼손이면 -
    this.raw = seen.points.slice();
    this.pos = seen.points.slice();
    this.vel = new Float32Array(63);
    this.pose = seen.pose;
    this.fist = false;
    this.closedFrom = this.closedAt = -1e9;
    this.trail = [];                          // 검지 튕김을 보려고 남겨 두는 최근 몇 장
    this.flick = { armed: true, at: -1e9, way: [0, 0, 0] };
    this.hand = { id, side: '오른손', x: 0, y: 0, z: seen.z, grab: seen.pose.grab, pinch: seen.pose.pinch, open: seen.pose.open, vx: 0, vy: 0, points: seen.points.slice(), confidence: 0 };
    this.take(seen, t);
  }

  // One Euro 필터: 느리면 세게 거르고, 빠르면 거의 거르지 않는다
  take(seen, t) {
    const dt = Math.max(0.001, (t - this.seen) / 1000), { raw, pos, vel } = this;
    if (t > this.seen) {
      for (let i = 0; i < 63; i += 3) {
        for (let k = i; k < i + 3; k++) {
          const v = (seen.points[k] - raw[k]) / dt, slowing = v * vel[k] < vel[k] * vel[k];
          vel[k] += (v - vel[k]) * ease(dt, slowing ? 0.006 : 0.02);   // 멈추는 것은 더 빨리 알아채야 지나치지 않는다
        }
        const k = ease(dt, 1 / (2 * Math.PI * (STEADY + NIMBLE * Math.max(0, Math.hypot(vel[i], vel[i + 1]) - STILL))));
        for (let j = i; j < i + 3; j++) pos[j] += (seen.points[j] - pos[j]) * k;
      }
      const k = ease(dt, 0.036), old = this.pose;
      this.pose = { grab: old.grab + (seen.pose.grab - old.grab) * k, pinch: old.pinch + (seen.pose.pinch - old.pinch) * k, open: old.open + (seen.pose.open - old.open) * k };
    }
    if (this.missed) this.fresh = 0;
    this.fresh++;
    this.missed = 0;
    raw.set(seen.points);
    this.last = seen;
    this.z = seen.z;
    this.leaning += (seen.leaning - this.leaning) * (this.hits ? 0.25 : 1);
    this.seen = t;
    this.hits++;
  }

  // 마지막으로 읽은 자리에서 지금까지 흘러왔을 자리로 옮긴다
  advance(now, dt) {
    const { hand, pos, vel } = this, { points } = hand;
    const fade = Math.exp(-Math.max(0, now - this.seen) / 1000 / LEAD), k = ease(dt, SETTLE);
    for (let i = 0; i < 63; i += 3) {
      const trust = ramp(STILL, 0.5, Math.hypot(vel[i], vel[i + 1]));   // 가만히 있는 손의 잔떨림까지 앞지르지는 않는다
      for (let j = i; j < i + 3; j++) {
        points[j] += vel[j] * trust * fade * dt;
        points[j] += (pos[j] + vel[j] * trust * LEAD * (1 - fade) - points[j]) * k;
      }
    }
    const palm = at => mean(PALM.map(i => at[i * 3])), palmY = at => mean(PALM.map(i => at[i * 3 + 1]));
    hand.x = clamp(palm(points));
    hand.y = clamp(palmY(points));
    hand.vx = palm(vel) * fade;
    hand.vy = palmY(vel) * fade;
    const s = ease(dt, 0.045);
    for (const key of ['grab', 'pinch', 'open']) hand[key] += (this.pose[key] - hand[key]) * s;
    hand.z += (this.z - hand.z) * ease(dt, 0.09);
    hand.confidence += (Math.abs(this.leaning) * (1 - ramp(60, COAST, this.missed)) - hand.confidence) * s;
  }
}

/** 추론 결과를 시간 순서대로 넣으면 손의 자리·모양·손짓으로 바꿔 준다. 브라우저가 없어도 돌아간다. */
export class HandReader {
  hands = [];
  gesture = null;
  #tracks = [];
  #ids = 0;
  #now = 0;
  #readAt = 0;
  #beat = 0;          // 읽는 간격(ms). 느려지면 바로, 빨라지면 천천히 따라간다
  #clap = { ready: false, dist: 1, speed: 0, at: -1e9, seen: -1e9, x: 0, y: 0 };

  // result: MediaPipe HandLandmarkerResult, t: 그 장면이 찍힌 시각(ms), aspect: 영상의 가로/세로
  read({ landmarks, worldLandmarks, handedness }, t, aspect = 4 / 3) {
    const seen = landmarks.map((image, i) => {
      const world = worldLandmarks[i], points = new Float32Array(63), size = sizeOf(image, world, aspect);
      image.forEach((p, j) => {
        points[j * 3] = (1 - p.x - REACH.left) / (REACH.right - REACH.left);
        points[j * 3 + 1] = (p.y - REACH.top) / (REACH.bottom - REACH.top);
        points[j * 3 + 2] = p.z / (REACH.right - REACH.left);
      });
      const { categoryName, score } = handedness[i][0];
      return {
        points, world, size, pose: readPose(world),
        x: mean(PALM.map(j => points[j * 3])), y: mean(PALM.map(j => points[j * 3 + 1])),
        atX: mean(PALM.map(j => image[j].x)) * aspect, atY: mean(PALM.map(j => image[j].y)),
        z: clamp(Math.log(size) / Math.log(4.5)),      // 1.2m쯤 떨어지면 0, 30cm 앞이면 1
        leaning: categoryName === 'Right' ? score : -score,
      };
    });
    this.#join(seen, t);
    this.#beat = Math.min(180, Math.max(t - this.#readAt, this.#beat * 0.8));
    this.#readAt = t;
    const patience = Math.max(COAST, this.#beat * 3.5);    // 띄엄띄엄 읽는 동안에는 한두 장 놓친 것으로 손을 버리지 않는다
    for (const track of this.#tracks) track.missed = t - track.seen;
    this.#tracks = this.#tracks.filter(track => track.missed <= patience);
    this.#sides();
    this.#gestures(t);
  }

  /** 그리는 프레임마다 부른다. 읽은 값 사이를 매끄럽게 잇는다. */
  advance(now) {
    const dt = Math.min(0.1, Math.max(0, (now - this.#now) / 1000));
    this.#now = now;
    this.#tracks = this.#tracks.filter(track => now - track.seen < COAST * 3);   // 새 장면이 아예 오지 않을 때
    this.#tracks.forEach(track => track.advance(now, dt));
    this.hands = this.#tracks.filter(track => track.hits > 1).map(track => track.hand);
  }

  takeGesture() {
    const taken = this.gesture;
    this.gesture = null;
    return taken && this.#now - taken.t < GESTURE_LIFE ? taken : null;
  }

  // 새로 본 손을 가장 가까운 손에 잇는다. 이을 데가 없으면 새 손이다
  #join(seen, t) {
    const pairs = [];
    for (const track of this.#tracks) {
      const dt = (t - track.seen) / 1000, lead = Math.min(dt, LEAD);
      for (const s of seen) {
        const far = Math.hypot(s.x - track.last.x - track.hand.vx * lead, s.y - track.last.y - track.hand.vy * lead);
        if (far < 0.35 + 2 * dt) pairs.push({ track, s, cost: far + (s.leaning * track.leaning < 0 ? 0.15 : 0) });
      }
    }
    const taken = new Set();
    for (const { track, s } of pairs.sort((a, b) => a.cost - b.cost)) {
      if (taken.has(track) || taken.has(s)) continue;
      track.take(s, t);
      taken.add(track).add(s);
    }
    for (const s of seen) if (!taken.has(s)) this.#tracks.push(new Track(++this.#ids, s, t));
  }

  // 두 손이 같은 쪽으로 읽히면 덜 확실한 쪽을 뒤집는다
  #sides() {
    const [a, b] = this.#tracks;
    for (const track of this.#tracks) track.hand.side = track.leaning >= 0 ? '오른손' : '왼손';
    if (b && a.hand.side === b.hand.side) {
      const weak = Math.abs(a.leaning) < Math.abs(b.leaning) ? a : b;
      weak.hand.side = weak.hand.side === '오른손' ? '왼손' : '오른손';
    }
  }

  #emit(type, t, x, y, velocity, id) {
    this.gesture = { type, x: clamp(x), y: clamp(y), velocity: clamp(velocity), id, t };
  }

  #gestures(t) {
    if (this.#clapped(t) || t - this.#clap.at < 300) return;    // 맞닿은 손은 모양이 엉키므로 잠깐 다른 손짓을 보지 않는다
    for (const track of this.#tracks) {
      if (track.seen !== t || track.hits < 2) continue;
      if (!this.#fisted(track, t)) this.#plucked(track, t);
    }
  }

  // 쥐면 grab, 쥔 손을 확 펴면 burst
  #fisted(track, t) {
    if (t - track.flick.at < 350) return false;     // 검지를 튕기는 손은 잠깐 주먹처럼 보인다
    const now = track.last.pose, { x, y } = track.last;
    if (track.pose.grab > 0.55 && now.grab > 0.75) {
      track.closedAt = t;
      if (track.fist) return false;
      track.fist = true;
      track.closedFrom = t;
      this.#emit('grab', t, x, y, 1, track.id);
      return true;
    }
    if (!track.fist || track.pose.grab > 0.45 || now.grab > 0.25) return false;
    track.fist = false;
    const took = t - track.closedAt;
    if (took > 380 || track.closedAt - track.closedFrom < 60 || now.open < 0.6) return false;
    this.#emit('burst', t, x, y, 1.1 - took / 450, track.id);
    return true;
  }

  // 손은 가만히 있는데 검지 끝만 빠르게 움직이면 pluck. 자리는 튕기기 직전에 겨누던 곳이다
  #plucked(track, t) {
    const { world, points } = track.last, { trail, flick } = track;
    if (track.fresh < 3) { trail.length = 0; return; }        // 막 찾은 손은 한두 장 동안 손가락이 덜 맞는다
    const tips = FINGERS.map(([m, , , tip]) => ['x', 'y', 'z'].map(k => world[tip][k] - world[m][k]));
    trail.push({ t, tips, x: points[24], y: points[25] });
    while (t - trail[0].t > 140) trail.shift();
    if (trail.length < 2) return;
    const from = trail[0], before = trail.at(-2), dt = (t - before.t) / 1000;
    const moved = (a, b, i) => Math.hypot(...a.tips[i].map((v, k) => v - b.tips[i][k]));
    const speed = moved(trail.at(-1), before, 0) / dt, reach = moved(trail.at(-1), from, 0);
    if (speed < 0.15) flick.armed = true;
    const others = mean([1, 2, 3].map(i => moved(trail.at(-1), from, i)));
    const way = tips[0].map((v, k) => (v - from.tips[0][k]) / (reach || 1));
    const back = t - flick.at < 380 && way.reduce((sum, v, k) => sum + v * flick.way[k], 0) < -0.3;   // 튕긴 손가락이 돌아오는 길
    const waving = Math.hypot(track.hand.vx, track.hand.vy) > 1.2;
    if (!flick.armed || back || waving || speed < 0.35 || reach < 0.02 || others > reach * 0.55) return;
    Object.assign(flick, { armed: false, at: t, way });
    this.#emit('pluck', t, from.x, from.y, 0.25 + (speed - 0.35) * 0.75, track.id);
  }

  // 벌어져 있던 두 손이 빠르게 만나면 clap. 맞닿는 순간 한쪽을 놓치는 일이 잦아 직전의 속도로 짐작한다
  #clapped(t) {
    const c = this.#clap, [a, b] = this.#tracks.filter(track => track.seen === t && track.hits > 1);
    if (b) {
      const size = (a.last.size + b.last.size) / 2, dist = Math.hypot(a.last.atX - b.last.atX, a.last.atY - b.last.atY) / size;
      const dt = (t - c.seen) / 1000;
      if (dt < 0.2) c.speed += ((c.dist - dist) / dt - c.speed) * ease(dt, 0.03);
      else c.speed = 0;
      Object.assign(c, { dist, seen: t, x: (a.last.x + b.last.x) / 2, y: (a.last.y + b.last.y) / 2 });
      if (dist > 0.115) { c.ready = true; return false; }
    }
    const meets = c.dist - c.speed * (b ? 0.04 : 0.12) < 0.07;
    if (!c.ready || c.speed < 0.35 || !meets || t - c.seen > 150) return false;
    Object.assign(c, { ready: false, at: t });
    this.#emit('clap', t, c.x, c.y, 0.3 + c.speed * 0.45, null);
    return true;
  }
}

// ───────── 카메라 ─────────

function cameraTrouble({ name }) {
  if (name === 'NotAllowedError' || name === 'SecurityError') return '카메라를 쓸 수 없습니다. 주소창의 카메라 표시를 눌러 허용한 뒤 다시 켜 주세요.';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return '연결된 카메라를 찾지 못했습니다. 카메라를 꽂거나 켠 뒤 다시 시도해 주세요.';
  if (name === 'NotReadableError' || name === 'AbortError') return '카메라를 열지 못했습니다. 다른 프로그램이 쓰고 있다면 닫은 뒤 다시 시도해 주세요.';
  return '카메라를 여는 중에 문제가 생겼습니다. 잠시 뒤 다시 시도해 주세요.';
}

let shared = null;   // 여러 기능이 함께 쓰는 카메라. 한 번만 묻고, 마지막 사람이 놓을 때 끈다

async function openShared() {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false, video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } },
  });
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.srcObject = stream;
  try {
    await video.play();
  } catch (error) {
    stream.getTracks().forEach(track => track.stop());
    throw error;
  }
  return { video, stream, users: 0 };
}

/** 카메라를 빌린다. 다 쓰면 반드시 release()를 부른다. 실패하면 한국어 문장이 담긴 Error를 던진다. */
export async function openCamera() {
  if (!globalThis.navigator?.mediaDevices?.getUserMedia) {
    throw new Error(globalThis.isSecureContext === false ? '카메라는 https로 시작하는 안전한 주소에서만 열 수 있습니다.' : '이 브라우저에서는 카메라를 쓸 수 없습니다.');
  }
  const opening = shared ??= openShared();
  const close = () => { if (shared === opening) shared = null; };
  let camera;
  try {
    camera = await opening;
  } catch (error) {
    close();
    throw new Error(cameraTrouble(error), { cause: error });
  }
  camera.users++;
  camera.stream.getVideoTracks()[0].addEventListener('ended', close, { once: true });   // 카메라가 뽑히면 다음 사람은 새로 연다
  let held = true;
  return {
    video: camera.video,
    release() {
      if (!held) return;
      held = false;
      if (--camera.users) return;
      camera.stream.getTracks().forEach(track => track.stop());
      camera.video.srcObject = null;
      close();
    },
  };
}

// ───────── 추론 엔진 (작업자 하나에 모델 하나) ─────────

class Engine {
  busy = true;
  pace = 0;          // 한 장 읽는 데 걸리는 시간(ms)
  count = 0;

  // onResult(engine, { result, t, ms, aspect }), onDead(engine)
  constructor(delegate, urls, onResult, onDead) {
    this.worker = new Worker(new URL('hand-worker.js', LIB), { type: 'module' });
    this.ready = new Promise((resolve, reject) => {
      this.dismiss = resolve;
      const fail = message => { reject(new Error(message)); this.close(); onDead(this); };
      this.worker.onerror = event => { event.preventDefault(); fail(event.message); };
      this.worker.onmessage = ({ data }) => {
        if (data.error) { fail(data.error); return; }
        this.busy = false;
        if (data.ready) { resolve(); return; }
        this.pace += (data.ms - this.pace) * (this.count++ ? 0.3 : 1);
        onResult(this, data);
      };
    });
    this.ready.catch(() => {});
    this.worker.postMessage({ delegate, urls });
  }

  async look(video, t) {
    this.busy = true;
    try {
      const frame = globalThis.VideoFrame ? new VideoFrame(video, { timestamp: Math.round(t * 1000) }) : await createImageBitmap(video);
      this.worker.postMessage({ frame, t }, [frame]);
    } catch {
      this.busy = false;             // 카메라가 막 꺼지는 순간에는 장면을 뜨지 못한다. 다음 장면에서 다시 해 본다
    }
  }

  close() {
    this.worker.terminate();
    this.dismiss();                  // 준비를 기다리던 쪽이 영영 멈춰 있지 않게 한다
  }
}

// 큰 파일 두 개를 받으며 얼마나 받았는지 알린다. 두 엔진이 같은 사본을 나눠 쓴다
async function download(signal, onPercent) {
  const total = FILES.reduce((sum, file) => sum + file.bytes, 0);
  let got = 0;
  return Promise.all(FILES.map(async ({ name, type }) => {
    const response = await fetch(new URL(name, LIB), { signal });
    if (!response.ok) throw new Error(`${response.status} ${name}`);
    const parts = [], reader = response.body.getReader();
    for (let step = await reader.read(); !step.done; step = await reader.read()) {
      parts.push(step.value);
      got += step.value.length;
      onPercent(Math.min(100, Math.floor(got / total * 100)));
    }
    return new Blob(parts, { type });
  }));
}

const because = (message, promise) => promise.catch(cause => { throw new Error(message, { cause }); });

// ───────── 바깥에서 쓰는 손 ─────────

export class Hands {
  #reader = new HandReader();
  #run = null;        // 켜져 있는 동안의 모든 것. stop()은 이것만 정리하면 된다

  get on() { return Boolean(this.#run?.engine); }
  get hands() { return this.#reader.hands; }
  get gesture() { return this.#reader.gesture; }
  get video() { return this.#run?.camera?.video ?? null; }
  takeGesture() { return this.#reader.takeGesture(); }

  /** 카메라를 켜고 손을 읽기 시작한다. 도중에 stop()을 부르면 조용히 끝나고 on은 false로 남는다. */
  start(onStatus = () => {}) {
    if (!this.#run) {
      const run = this.#run = { onStatus, off: new AbortController(), camera: null, urls: [], engine: null, rival: null, fresh: false };
      run.started = this.#begin(run).catch(error => {
        if (this.#run !== run) return;
        this.stop();
        throw error;
      });
    }
    return this.#run.started;
  }

  stop() {
    const run = this.#run;
    this.#run = null;
    this.#reader = new HandReader();
    run?.off.abort();
    run?.camera?.release();
    run?.urls.forEach(url => URL.revokeObjectURL(url));
  }

  /** 화면을 그릴 때마다 부른다. now는 requestAnimationFrame이 준 시각(ms). */
  update(now) {
    const run = this.#run;
    if (!run?.engine) return;
    const { video } = run.camera;
    if (run.fresh && video.readyState > 1) {
      run.fresh = !video.requestVideoFrameCallback;     // 새 장면을 알려 주지 않는 브라우저에서는 읽는 대로 계속 본다
      for (const engine of [run.engine, run.rival]) if (engine && !engine.busy) engine.look(video, now);
    }
    this.#reader.advance(now);
  }

  async #begin(run) {
    const { onStatus, off: { signal } } = run;
    let percent = 0;
    const loading = () => { if (run.camera && !signal.aborted) onStatus(`손 읽는 법을 내려받는 중입니다 ${percent}%`); };
    onStatus('카메라를 여는 중입니다');
    const files = because('손 읽는 법을 내려받지 못했습니다. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.', download(signal, now => { if (now > percent) { percent = now; loading(); } }));
    files.catch(() => {});                                  // 카메라 허락을 기다리는 동안 미리 받아 둔다
    const camera = await openCamera();
    if (signal.aborted) { camera.release(); return; }
    run.camera = camera;
    camera.video.srcObject.getVideoTracks()[0].addEventListener('ended', () => this.#lose(run, '카메라 연결이 끊어졌습니다. 카메라 켜기를 다시 눌러 주세요.'), { signal });
    loading();
    const blobs = await files;
    if (signal.aborted) return;
    run.urls = blobs.map(blob => URL.createObjectURL(blob));
    onStatus('손을 알아볼 준비를 하는 중입니다');
    const engine = this.#hire(run, 'CPU');
    await because('이 브라우저에서는 손을 읽을 수 없습니다. 최신 크롬, 엣지, 사파리, 파이어폭스에서 다시 시도해 주세요.', engine.ready);
    if (signal.aborted) return;
    run.engine = engine;
    const next = () => { run.fresh = true; if (!signal.aborted) camera.video.requestVideoFrameCallback?.(next); };
    next();
    onStatus('카메라 앞에 손을 들어 보세요');
    // GPU는 훨씬 빠르지만 첫 방문에는 준비가 10초 가까이 걸린다. CPU로 먼저 시작하고 뒤에서 준비시킨다
    const rival = this.#hire(run, 'GPU');
    rival.ready.then(() => { run.rival = rival; }, () => {});
  }

  #hire(run, delegate) {
    const { signal } = run.off;
    const engine = new Engine(delegate, run.urls, (from, { result, t, aspect }) => {
      if (signal.aborted) return;
      if (from === run.engine) this.#reader.read(result, t, aspect);
      else if (from.count > 5) this.#judge(run);
    }, dead => {
      if (dead === run.rival) run.rival = null;
      if (dead === run.engine) this.#lose(run, '손 읽기가 멈췄습니다. 카메라 켜기를 다시 눌러 주세요.');
    });
    signal.addEventListener('abort', () => engine.close());
    return engine;
  }

  // 준비를 마친 GPU를 같은 장면으로 겨뤄 보고 빠른 쪽만 남긴다. 그림 그리기로 GPU가 꽉 찬 기기에서는 CPU가 이기기도 한다
  #judge(run) {
    const [winner, loser] = run.rival.pace < run.engine.pace ? [run.rival, run.engine] : [run.engine, run.rival];
    loser.close();
    run.engine = winner;
    run.rival = null;
  }

  #lose(run, text) {
    if (this.#run !== run) return;
    this.stop();
    run.onStatus(text);
  }
}
