// js/features의 hands.js, breath.js, voice.js 검증. 프로젝트 루트에서: node --test tests/senses.test.mjs
// 카메라와 마이크 없이 판단하는 부분만 본다. 손은 뼈대 모형으로, 소리는 계산해서, 음성 인식기는 흉내로 만든다.

import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { HandReader, Hands, REACH, openCamera, readPose } from '../js/features/hands.js';
import { Breath, BreathMeter } from '../js/features/breath.js';

const ROOT = new URL('../', import.meta.url);
const text = path => readFileSync(new URL(path, ROOT), 'utf8');

function random(seed) {                 // 돌릴 때마다 같은 값이 나오는 난수
  let s = seed;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
}
function normal(rand) { return () => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand()); }

// ───────── 손 모형 ─────────

const BONES = [[0.042, 0.026, 0.02], [0.046, 0.03, 0.021], [0.043, 0.028, 0.021], [0.034, 0.02, 0.018]];
const KNUCKLES = [[0.026, -0.088], [0.006, -0.092], [-0.012, -0.087], [-0.028, -0.076]];
const mix = (a, b, k) => a + (b - a) * k;

// 손가락마다 얼마나 말았는지(0..1)와 엄지 끝 자리로 21개 점을 만든다. 단위 m, y는 아래가 +
function skeleton(curls, thumb) {
  const fingers = BONES.map((bones, f) => {
    let [x, y] = KNUCKLES[f], z = 0, turn = 0;
    const bend = [70, 110, 80].map(deg => deg * Math.PI / 180 * curls[f]);
    return [{ x, y, z }, ...bones.map((len, i) => {
      turn += bend[i];
      y -= len * Math.cos(turn);
      z -= len * Math.sin(turn);
      return { x, y, z };
    })];
  });
  const base = { x: 0.045, y: -0.045, z: 0 }, tip = thumb(fingers[0][3]);
  const middle = { x: (base.x + tip.x) / 2 + 0.006, y: (base.y + tip.y) / 2, z: (base.z + tip.z) / 2 };
  return [{ x: 0, y: 0, z: 0 }, { x: 0.025, y: -0.025, z: 0 }, base, middle, tip, ...fingers.flat()];
}
const apart = () => ({ x: 0.085, y: -0.085, z: 0 });
const POSES = {
  open: skeleton([0, 0, 0, 0], apart),
  fist: skeleton([1, 1, 1, 1], tip => ({ x: tip.x - 0.005, y: tip.y + 0.01, z: tip.z - 0.024 })),
  point: skeleton([0, 1, 1, 1], () => ({ x: 0.01, y: -0.07, z: -0.045 })),
  pinch: skeleton([0.45, 0.25, 0.2, 0.15], tip => ({ x: tip.x + 0.008, y: tip.y + 0.012, z: tip.z })),
};
const between = (a, b, k) => POSES[a].map((p, i) => ({ x: mix(p.x, POSES[b][i].x, k), y: mix(p.y, POSES[b][i].y, k), z: mix(p.z, POSES[b][i].z, k) }));

// 화면 위의 손바닥 자리(x, y: 거울처럼 본 0..1)와 크기로 추론 결과를 흉내 낸다
const PALM = { x: -0.002, y: -0.069 };
function result(hands, noise = () => 0) {
  const aspect = 4 / 3;
  return {
    worldLandmarks: hands.map(({ world }) => world),
    landmarks: hands.map(({ world, x, y, size = 2.2 }) => world.map(p => ({
      x: 1 - (REACH.left + x * (REACH.right - REACH.left)) + (p.x - PALM.x) * size / aspect + noise() / 640,
      y: REACH.top + y * (REACH.bottom - REACH.top) + (p.y - PALM.y) * size + noise() / 480,
      z: p.z * size / aspect,
    }))),
    handedness: hands.map(({ side = 'Right' }) => [{ categoryName: side, score: 0.97 }]),
  };
}

// scene(초)이 돌려준 손들을 30장/초로 찍고 delay만큼 늦게 읽으면서 60번/초로 그린다
function play(seconds, scene, { delay = 25, noise, fps = 30 } = {}) {
  const reader = new HandReader(), log = [], events = [];
  let shot = 0;
  for (let frame = 0; frame < seconds * 60; frame++) {
    const now = frame * 1000 / 60;
    while (shot * 1000 / fps + delay <= now) reader.read(result(scene(shot / fps), noise), shot++ * 1000 / fps);
    reader.advance(now);
    log.push({ t: now / 1000, hands: reader.hands.map(h => ({ ...h, points: undefined })) });
    const gesture = reader.takeGesture();
    if (gesture) events.push(gesture);
  }
  return { log, events, types: events.map(e => e.type) };
}
const step = (t, at, took) => Math.min(1, Math.max(0, (t - at) / took));

test('손 모양: 보자기, 주먹, 가리키기, 집기를 가른다', () => {
  const [open, fist, point, pinch] = ['open', 'fist', 'point', 'pinch'].map(name => readPose(POSES[name]));
  assert.ok(open.open > 0.95 && open.grab < 0.05 && open.pinch < 0.05, `보자기 ${JSON.stringify(open)}`);
  assert.ok(fist.grab > 0.95 && fist.open < 0.05 && fist.pinch < 0.1, `주먹 ${JSON.stringify(fist)}`);
  assert.ok(point.grab < 0.55 && point.open < 0.3 && point.pinch < 0.1, `가리키기 ${JSON.stringify(point)}`);
  assert.ok(pinch.pinch > 0.9 && pinch.grab < 0.1, `집기 ${JSON.stringify(pinch)}`);
});

test('자리: 거울처럼 뒤집고, 카메라 화면 끝까지 가지 않아도 모니터 끝에 닿는다', () => {
  const at = (x, y) => play(0.5, () => [{ world: POSES.open, x, y }]).log.at(-1).hands[0];
  const middle = at(0.5, 0.5), right = at(0.8, 0.5), corner = at(1.05, 1.1);
  assert.ok(Math.abs(middle.x - 0.5) < 0.01 && Math.abs(middle.y - 0.5) < 0.01, '손바닥 가운데가 기준이다');
  assert.ok(Math.abs(right.x - 0.8) < 0.01, '오른쪽으로 옮기면 화면에서도 오른쪽으로 간다');
  assert.equal(corner.x, 1);
  assert.equal(corner.y, 1);
  const seen = result([{ world: POSES.open, x: 1, y: 1 }]).landmarks[0];
  assert.ok(seen.every(p => p.x > 0 && p.x < 1 && p.y > 0 && p.y < 1), '그때도 손 전체가 카메라 안에 있다');
});

test('왼손과 오른손을 방문자가 보는 대로 부르고, 가까울수록 z가 커진다', () => {
  const { hands } = play(1, () => [{ world: POSES.open, x: 0.25, y: 0.5, side: 'Left', size: 1.2 }, { world: POSES.open, x: 0.75, y: 0.5, side: 'Right', size: 3 }]).log.at(-1);
  const [left, right] = [...hands].sort((a, b) => a.x - b.x);
  assert.deepEqual([left.side, right.side], ['왼손', '오른손']);
  assert.ok(left.z < 0.2 && right.z > 0.65, `z ${left.z} ${right.z}`);
  // 모델이 두 손을 모두 오른손이라고 해도 하나씩 나눠 부른다
  const twins = play(1, () => [{ world: POSES.open, x: 0.25, y: 0.5 }, { world: POSES.open, x: 0.75, y: 0.5 }]).log.at(-1).hands.map(h => h.side);
  assert.deepEqual([...twins].sort(), ['오른손', '왼손'].sort());
});

test('가만히 있으면 떨지 않고, 움직이면 뒤처지지 않는다', () => {
  const noise = normal(random(3));
  const still = play(3, () => [{ world: POSES.open, x: 0.5, y: 0.5 }], { noise: () => noise() * 0.6 }).log.filter(f => f.t > 1).map(f => f.hands[0].x * 1920);
  const mean = still.reduce((a, b) => a + b) / still.length, spread = Math.sqrt(still.reduce((a, b) => a + (b - mean) ** 2, 0) / still.length);
  assert.ok(spread < 1, `가만히 있을 때 떨림 ${spread.toFixed(2)}px (1920px 화면)`);

  const speed = 0.6;
  const moving = play(2, t => [{ world: POSES.open, x: 0.1 + speed * Math.max(0, t - 0.5), y: 0.5 }], { noise: () => noise() * 0.6 }).log.filter(f => f.t > 1 && f.t < 1.6);
  const lag = moving.reduce((sum, f) => sum + (0.1 + speed * (f.t - 0.5) - f.hands[0].x) / speed, 0) / moving.length * 1000;
  assert.ok(Math.abs(lag) < 35, `찍은 뒤 25ms 걸려 읽었을 때 보이는 지연 ${lag.toFixed(0)}ms`);
});

test('손짓: 쥐면 grab, 확 펴면 burst가 한 번씩 난다', () => {
  const { types, events } = play(3, t => [{ x: 0.6, y: 0.4, world: t < 1.5 ? between('open', 'fist', step(t, 0.7, 0.2)) : between('fist', 'open', step(t, 1.5, 0.12)) }]);
  assert.deepEqual(types, ['grab', 'burst']);
  assert.ok(events[1].velocity > 0.5 && Math.abs(events[1].t - 1600) < 150, JSON.stringify(events[1]));
});

test('손짓: 천천히 펴는 손은 burst가 아니다', () => {
  assert.deepEqual(play(4, t => [{ x: 0.6, y: 0.4, world: between('fist', 'open', step(t, 1, 1.6)) }]).types, ['grab']);
});

test('손짓: 검지를 튕기면 겨누던 자리에서 pluck이 난다', () => {
  // 검지만 0.1초 동안 구부렸다가 0.2초에 걸쳐 편다
  const flick = t => { const k = t < 1.1 ? step(t, 1, 0.1) : 1 - step(t, 1.1, 0.2); return skeleton([0.75 * k, 1, 1, 1], () => ({ x: 0.01, y: -0.07, z: -0.045 })); };
  const { events, types } = play(2, t => [{ x: 0.5, y: 0.6, world: flick(t) }]);
  assert.deepEqual(types, ['pluck']);
  const tip = result([{ x: 0.5, y: 0.6, world: POSES.point }]).landmarks[0][8];
  const aim = { x: (1 - tip.x - REACH.left) / (REACH.right - REACH.left), y: (tip.y - REACH.top) / (REACH.bottom - REACH.top) };
  assert.ok(Math.abs(events[0].x - aim.x) < 0.03 && Math.abs(events[0].y - Math.max(0, aim.y)) < 0.06, `${events[0].x},${events[0].y} 겨눈 곳 ${aim.x},${aim.y}`);
  assert.ok(events[0].velocity > 0.25 && events[0].velocity <= 1);
});

test('손짓: 빠르게 다가와 맞닿으면 clap 한 번, 천천히 모으면 없다', () => {
  const pair = gap => [{ world: POSES.open, x: 0.5 - gap / 2, y: 0.5, side: 'Left' }, { world: POSES.open, x: 0.5 + gap / 2, y: 0.5, side: 'Right' }];
  const clap = play(3, t => pair(0.65 - 0.5 * step(t, 1, 0.2) + 0.5 * step(t, 1.5, 0.3)));
  assert.deepEqual(clap.types, ['clap']);
  assert.ok(Math.abs(clap.events[0].x - 0.5) < 0.06);
  assert.deepEqual(play(5, t => pair(0.65 - 0.5 * step(t, 1, 2.5))).types, []);
});

test('손짓: 편 손을 흔들거나 옮기는 것만으로는 아무 일도 없다', () => {
  const noise = normal(random(9));
  assert.deepEqual(play(6, t => [{ world: POSES.open, x: 0.5 + 0.35 * Math.sin(t * 7), y: 0.5 + 0.2 * Math.sin(t * 4.1) }], { noise: () => noise() * 0.6 }).types, []);
});

test('손짓은 가져가면 비고, 오래 두면 버린다', () => {
  const reader = new HandReader(), feed = (from, to) => { for (let i = from; i < to; i++) { reader.read(result([{ x: 0.5, y: 0.5, world: POSES[i < 10 ? 'open' : 'fist'] }]), i * 33); reader.advance(i * 33 + 5); } };
  feed(0, 16);
  assert.equal(reader.gesture.type, 'grab');
  assert.equal(reader.takeGesture().type, 'grab');
  assert.equal(reader.takeGesture(), null);
  const late = new HandReader();
  for (let i = 0; i < 40; i++) { late.read(result([{ x: 0.5, y: 0.5, world: POSES[i < 10 ? 'open' : 'fist'] }]), i * 33); late.advance(i * 33 + 5); }
  assert.equal(late.takeGesture(), null);
});

test('잠깐 놓친 손은 이어 가고, 오래 놓치면 새 손으로 본다', () => {
  const lose = gap => play(3, t => t > 1.5 && t < 1.5 + gap ? [] : [{ world: POSES.open, x: 0.2 + 0.2 * t, y: 0.5 }]).log.filter(f => f.t > 0.3);
  const short = lose(0.2), long = lose(0.5);
  assert.ok(short.every(f => f.hands.length === 1) && new Set(short.map(f => f.hands[0].id)).size === 1, '0.2초 놓쳐도 같은 손');
  assert.ok(short.some(f => f.hands[0].confidence < 0.6), '놓친 동안에는 confidence가 내려간다');
  assert.ok(long.some(f => !f.hands.length), '0.5초 놓치면 사라진다');
  assert.equal(new Set(long.flatMap(f => f.hands.map(h => h.id))).size, 2);
  // 초당 여섯 번밖에 읽지 못하는 기기에서 두 장을 연달아 놓쳐도 같은 손
  const slow = play(4, t => t > 2 && t < 2.3 ? [] : [{ world: POSES.open, x: 0.2 + 0.15 * t, y: 0.5 }], { fps: 6, delay: 120 }).log.filter(f => f.t > 0.6);
  assert.ok(slow.every(f => f.hands.length === 1 && f.hands[0].id === 1));
});

test('두 손이 바삐 움직여도 번호가 바뀌지 않는다', () => {
  const { log } = play(5, t => [{ world: POSES.open, x: 0.3 + 0.15 * Math.sin(t * 6), y: 0.5, side: 'Left' }, { world: POSES.open, x: 0.7 + 0.15 * Math.cos(t * 5), y: 0.5, side: 'Right' }].sort(() => (Math.floor(t * 30) % 2 ? 1 : -1)));
  const sides = new Map();
  for (const { hands } of log.filter(f => f.t > 0.3)) for (const h of hands) sides.set(h.id, new Set([...(sides.get(h.id) ?? []), h.side]));
  assert.equal(sides.size, 2);
  assert.ok([...sides.values()].every(s => s.size === 1));
});

// ───────── 함께 실은 파일 ─────────

test('함께 실은 MediaPipe: 크기가 맞고, 바깥으로 나가는 주소가 없다', () => {
  const lib = 'js/lib/mediapipe/', files = [...text('js/features/hands.js').matchAll(/name: '([^']+)'.*?bytes: (\d+)/g)];
  assert.equal(files.length, 2);
  for (const [, name, bytes] of files) assert.equal(statSync(new URL(lib + name, ROOT)).size, Number(bytes), name);
  const bundle = text(lib + 'vision_bundle.mjs');
  assert.doesNotMatch(bundle, /https?:\/\//);
  assert.doesNotMatch(bundle, /sourceMappingURL/);
  assert.ok(['LICENSE', 'NOTICE', 'VENDOR.txt'].every(name => readdirSync(new URL(lib, ROOT)).includes(name)));
});

// ───────── 숨 ─────────

const RATE = 48000, SIZE = 4096, HALF = SIZE / 2;
const turns = Array.from({ length: SIZE }, (_, i) => 2 * Math.PI * i / SIZE);
const COS = turns.map(Math.cos), SIN = turns.map(Math.sin);
const ORDER = Array.from({ length: SIZE }, (_, i) => parseInt(i.toString(2).padStart(12, '0').split('').reverse().join(''), 2));

// AnalyserNode가 하는 계산: 블랙맨 창을 씌운 푸리에 변환의 크기를 dB로
function spectrum(signal, end) {
  const re = new Float64Array(SIZE), im = new Float64Array(SIZE);
  for (let i = 0; i < SIZE; i++) re[ORDER[i]] = (signal[end - SIZE + i] ?? 0) * (0.42 - 0.5 * COS[i] + 0.08 * COS[2 * i % SIZE]);
  for (let n = 2; n <= SIZE; n *= 2) {
    for (let a = 0; a < SIZE; a += n) {
      for (let j = 0; j < n / 2; j++) {
        const at = a + j, b = at + n / 2, c = COS[j * SIZE / n], s = -SIN[j * SIZE / n], x = re[b] * c - im[b] * s, y = re[b] * s + im[b] * c;
        re[b] = re[at] - x; im[b] = im[at] - y; re[at] += x; im[at] += y;
      }
    }
  }
  return Float32Array.from({ length: HALF }, (_, i) => 10 * Math.log10((re[i] ** 2 + im[i] ** 2) / SIZE ** 2 + 1e-20));
}

// 소리(초 → 표본값)를 60번/초로 들려주고 세기를 적는다. 방 안의 작은 소음을 늘 깐다
function hear(seconds, sound) {
  const hiss = normal(random(5)), signal = Float32Array.from({ length: seconds * RATE }, (_, i) => sound(i / RATE) + hiss() * 3e-4);
  const meter = new BreathMeter(), log = [];
  for (let end = RATE / 60; end < signal.length; end += RATE / 60) log.push({ t: end / RATE, level: meter.read(spectrum(signal, end), RATE, 1 / 60) });
  return log;
}
// 바람: 낮은 쪽에 몰린 잡음. 입으로 부는 바람은 출렁이고(sway) 선풍기는 고르다
function wind(level, { seed = 1, sway = 1 } = {}) {
  const next = normal(random(seed)), k = 1 - Math.exp(-2 * Math.PI * 90 / RATE);
  let slow = 0, slower = 0;
  return t => { slow += (next() - slow) * k; slower += (slow - slower) * 0.25; return slower * level * 17 * (1 + sway * (0.35 * Math.sin(t * 23) + 0.25 * Math.sin(t * 37 + 1))); };
}
const during = (t, a, b) => Math.min(1, Math.max(0, (t - a) / 0.08)) * Math.min(1, Math.max(0, (b - t) / 0.12));
const loudest = log => Math.max(...log.map(f => f.level));

test('숨: 불면 0.25초 안에 올라오고, 세게 불수록 크고, 멈추면 곧 가라앉는다', () => {
  const blow = level => { const gust = wind(level); return hear(4, t => gust(t) * during(t, 1.5, 3)); };
  const mean = log => { const part = log.filter(f => f.t > 1.9 && f.t < 2.9); return part.reduce((sum, f) => sum + f.level, 0) / part.length; };
  const soft = blow(0.02), hard = blow(0.2);
  assert.ok(loudest(hard.filter(f => f.t < 1.5)) === 0, '불기 전에는 0');
  assert.ok(hard.find(f => f.level > 0.2).t - 1.5 < 0.25, '반응 시간');
  assert.ok(mean(soft) > 0.1 && mean(hard) > mean(soft) + 0.3, `약하게 ${mean(soft).toFixed(2)} 세게 ${mean(hard).toFixed(2)}`);
  assert.ok(loudest(hard.filter(f => f.t > 3.7)) < 0.02, '멈춘 뒤');
});

test('숨: 말소리, 음악, 쉭 소리, 두드리는 소리에는 속지 않는다', () => {
  const hiss = normal(random(8)), tone = (f, t) => Math.sin(2 * Math.PI * f * t);
  // 높낮이가 오르내리는 낮은 목소리: 배음이 줄지어 선다
  const voice = t => { const pitch = 120 * t - 20 * Math.cos(t * 5) / 5; let sum = 0; for (let h = 1; h < 24; h++) sum += Math.sin(2 * Math.PI * h * pitch) / h; return sum * 0.12 * (0.6 + 0.4 * Math.sin(t * 19)); };
  const chord = t => [110, 164.8, 220, 277.2, 329.6].reduce((sum, f) => sum + tone(f, t) + tone(2 * f, t) / 2 + tone(3 * f, t) / 3, 0) * 0.05 * Math.exp(-(t % 0.6) * 2);
  const knock = t => { const u = t % 0.7; return Math.sin(2 * Math.PI * 70 * u) * Math.exp(-u / 0.04) * 0.4; };
  for (const [name, sound] of Object.entries({ 말소리: voice, 화음: chord, '쉭 소리': () => hiss() * 0.05, 두드림: knock })) {
    const level = loudest(hear(4, t => t < 1 ? 0 : sound(t)));
    assert.ok(level < 0.2, `${name}에 ${level.toFixed(2)}까지 올랐다`);
  }
});

test('숨: 켤 때부터 돌던 선풍기는 듣지 않고, 나중에 켠 선풍기는 얼마 뒤 잊는다', () => {
  const steady = wind(0.008, { seed: 4, sway: 0 }), later = wind(0.008, { seed: 6, sway: 0 });
  assert.ok(loudest(hear(4, steady)) < 0.05);
  const log = hear(16, t => t < 1 ? 0 : later(t));
  assert.ok(loudest(log) > 0.05 && loudest(log.filter(f => f.t > 12)) < 0.05, `켠 직후 ${loudest(log).toFixed(2)}, 11초 뒤 ${loudest(log.filter(f => f.t > 12)).toFixed(2)}`);
});

test('숨과 손: 카메라와 마이크가 없으면 한국어로 알리고, 켜지 않은 채 꺼도 탈이 없다', async () => {
  for (const [make, word] of [[() => new Hands().start(), '카메라'], [() => new Breath().start(), '마이크'], [() => openCamera(), '카메라']]) {
    await assert.rejects(make, error => error.message.includes(word) && /다\.$/.test(error.message));
  }
  const hands = new Hands(), breath = new Breath();
  hands.update(16); hands.stop(); breath.update(); breath.stop();
  assert.deepEqual([hands.on, hands.hands, hands.takeGesture(), hands.video, breath.on, breath.level], [false, [], null, null, false, 0]);
});

// ───────── 목소리 ─────────

class FakeRecognition {
  static last;
  calls = [];
  constructor() { FakeRecognition.last = this; }
  start() { this.calls.push('start'); }
  stop() { this.calls.push('stop'); this.onstop?.(); }
  abort() { this.calls.push('abort'); }
  say(...parts) { this.onresult({ results: parts.map(transcript => [{ transcript }]) }); }
}

async function listening(run) {
  globalThis.SpeechRecognition = FakeRecognition;
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const { Voice } = await import('../js/features/voice.js?fake'), voice = new Voice(), log = [];
    assert.equal(Voice.supported, true);
    voice.start({ onText: (said, final) => log.push(`${final ? '확정' : '중간'} ${said}`), onError: message => log.push(`오류 ${message}`), onEnd: () => log.push(`끝 ${voice.on}`) });
    run(FakeRecognition.last, voice, log);
    return log;
  } finally {
    mock.timers.reset();
    delete globalThis.SpeechRecognition;
  }
}

test('목소리: 중간 글을 이어 붙여 알리고, 확정과 끝은 한 번만 알린다', async () => {
  const log = await listening((ear, voice) => {
    assert.deepEqual([ear.lang, ear.interimResults, voice.on], ['ko-KR', true, true]);
    ear.onaudiostart();
    ear.say('푸른');
    ear.say('푸른', ' 용이 하늘로 ');
    ear.onend();
    ear.onend();
  });
  assert.deepEqual(log, ['중간 푸른', '중간 푸른 용이 하늘로', '확정 푸른 용이 하늘로', '끝 false']);
});

test('목소리: 말이 끊기면 스스로 멈추고, 브라우저가 대답하지 않아도 끝난다', async () => {
  const log = await listening(ear => {
    ear.onaudiostart();
    ear.say('용');
    mock.timers.tick(1900);
    ear.say('용오름');
    mock.timers.tick(1900);
    assert.deepEqual(ear.calls, ['start']);
    mock.timers.tick(200);
    assert.deepEqual(ear.calls, ['start', 'stop']);
    mock.timers.tick(2000);
    assert.deepEqual(ear.calls, ['start', 'stop', 'abort']);
  });
  assert.deepEqual(log, ['중간 용', '중간 용오름', '확정 용오름', '끝 false']);
});

test('목소리: stop()은 들은 데까지 돌려주고, 말이 없었으면 조용히 끝난다', async () => {
  const said = await listening((ear, voice) => { ear.onstop = () => { ear.say('여의주'); ear.onend(); }; ear.onaudiostart(); ear.say('여의'); voice.stop(); mock.timers.tick(1); });
  assert.deepEqual(said, ['중간 여의', '중간 여의주', '확정 여의주', '끝 false']);
  const silent = await listening((ear, voice) => { ear.onstop = () => ear.onend(); ear.onaudiostart(); voice.stop(); mock.timers.tick(1); });
  assert.deepEqual(silent, ['끝 false']);
});

test('목소리: 오류는 한국어로 한 번 알리고, 다른 듣기에 밀려난 것은 알리지 않는다', async () => {
  for (const [code, word] of [['not-allowed', '허용'], ['no-speech', '들리지'], ['network', '인터넷'], ['audio-capture', '찾지 못'], ['service-not-allowed', '꺼져'], ['처음 보는 오류', '문제가']]) {
    const log = await listening(ear => { ear.onerror({ error: code }); ear.onerror({ error: code }); ear.onend(); });
    assert.equal(log.length, 2, code);
    assert.ok(log[0].includes(word) && log[1] === '끝 false', log.join(' / '));
  }
  assert.deepEqual(await listening(ear => { ear.onaudiostart(); ear.onerror({ error: 'aborted' }); ear.onend(); }), ['끝 false']);
});

test('목소리: 음성 인식이 없는 브라우저에서도 던지지 않는다', async () => {
  const { Voice } = await import('../js/features/voice.js?none'), log = [], voice = new Voice();
  assert.equal(Voice.supported, false);
  voice.start({ onError: message => log.push(message), onEnd: () => log.push('끝') });
  voice.stop();
  assert.ok(log.length === 2 && log[0].includes('음성 인식이 없습니다') && log[1] === '끝');
});
