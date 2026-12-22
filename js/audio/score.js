// 악보. 스크롤 위치에 맞는 장단을 골라 조금 앞서서 한 토막씩 적어 준다.
// 가락은 산조의 어법(계면조의 떠는음·본청·꺾는음, 기경결해)을 따라 새로 쓴 것이다.
import { clamp, mix } from './dsp.js';
import { MIDI } from './strings.js';

const AHEAD = 0.5; // 몇 초 앞까지 적어 둘지

// 음이름 -> [줄, 왼손으로 눌러 올리는 반음]
const PLACE = {
  Bb2: [0, 0], C3: [0, 2], Eb3: [1, 0], F3: [2, 0], G3: [2, 2], Bb3: [3, 0], C4: [4, 0], Eb4: [5, 0], F4: [6, 0],
  G4: [7, 0], Bb4: [8, 0], C5: [9, 0], Eb5: [10, 0], F5: [11, 0], G5: [11, 2],
};
// 한 옥타브 아래의 자리
const LOWER = { 3: [0, 0], 4: [0, 2], 5: [1, 0], 6: [2, 0], 7: [2, 2], 8: [3, 0], 9: [4, 0], 10: [5, 0], 11: [6, 0] };
// 줄을 눌러 닿는 음계의 바로 윗음
const UP = [2, 2, 2, 2, 3, 2, 2, 3, 2, 3, 2, 2];
const midi = (name) => ({ C: 0, Eb: 3, F: 5, G: 7, Bb: 10 })[name.slice(0, -1)] + 12 * (+name.slice(-1) + 1);

const spread = (list, size) => list.map((n, i) => ({ ...n, len: (i + 1 < list.length ? list[i + 1].at : size) - n.at }));

// 가락 표기: 자리 + 음이름 + 손놀림 + 세기(1~9). 예) '9G3*8' = 9번째 칸, 솔, 굵게 떨며, 세게
//   - 여음  . 짧게  ~ 농현  * 떠는음  > 꺾는음  / 추성  \ 퇴성  ' 튕김  : 싸랭(아래 옥타브와 함께)  ^ 하모닉스
const line = (size, text) => spread(text.split(' ').map((w) => {
  const [, at, name, orn, v] = w.match(/^([\d.]+)([A-G]b?\d)(\W*)(\d)$/);
  return { at: +at, s: PLACE[name][0], lift: PLACE[name][1], orn, v: v / 10 };
}), size);

// 장단 표기: D 덩  K 쿵  k 여린 쿵  T 덕  t 따  g 기덕  r 더러러러  B 북  b 여린 북
const drum = (size, text) => spread(text.split(' ').map((w) => {
  const [, at, hit, v] = w.match(/^([\d.]+)(\w)(\d)$/);
  return { at: +at, hit, v: v / 10 };
}), size);

const lines = (size, parts) => parts.map((p) => p.map((t) => line(size, t)));
const drums = (size, parts) => parts.map((p) => p.map((t) => drum(size, t)));

// 진양조. 한 각 6박을 셋씩 나눠 18칸.
const JINYANG = lines(18, [
  ['0C4-7 4C4>5 7C4.4 9G3*8 15C4-5', '0G4*7 6F4.4 7C4>6 11C4-5 13G3*6 17Bb3.3', '0C4-6 3C5^4 6G4*6 11F4.4 12C4>6 15C4-5'],
  ['0G4*7 5Bb4.5 6C5-7 10C5>6 14Bb4.4 15G4*6', '0C5-7 4C5>6 8Bb4.5 9G4*8 15F4.4 16G4-5', '0C5-6 2G4.4 3C5-7 7C5>6 11Bb4.5 12G4*7'],
  ['0G5*8 6F5.5 7C5>7 11C5-6 14Bb4.5 15G4*7', '0C5-8 2C5>6 5C5.6 6C5>7 9G5*8 15F5.4 16C5>6', '0G4.6 1C5-8 5C5>7 8G5*8 13F5.5 14C5>6 17Bb4.4'],
  ['0G4*6 5F4.4 6C4>6 9G3*6 15C4-4', '0Bb4.5 1G4*6 7F4.4 8C4>5 11C4-5 13G3*5 16C4:4', '0C4-6 3C4>5 6Bb3\\4 8G3*7 13C3-5 15C4-4'],
]);

// 중모리 12박
const JUNGMORI = lines(12, [
  ['0C4-7 1.5C4>5 3G3*6 5Bb3.5 6C4-7 7Eb4.5 7.5F4.5 8G4*8 10F4.5 10.5C4>5',
    '0G4*7 1.5F4.4 2G4.5 2.5Bb4.5 3C5-7 4.5Bb4.5 5G4.5 5.5F4.5 6G4*6 7.5F4.4 8C4>6 9.5Bb3.4 10G3*6 11.5Bb3.4',
    '0C4:7 .5G4.4 1C5-6 2Bb4.5 2.5G4.5 3F4/5 4G4*6 5.5F4.4 6C4>6 7.5Bb3.4 8C4:7 10G3.4 10.5Bb3.4 11C4.5'],
  ['0C5-7 1C5>6 2Bb4.5 2.5G4.5 3Bb4/6 4.5C5.6 5C5>6 6.5Bb4.5 7G4.6 7.5Bb4.5 8C5-8 9.5Bb4.4 10G4*6',
    '0G4.6 .5Bb4.5 1C5-7 2.5Eb5.5 3F5~7 4.5Eb5.5 5C5>6 6.5Bb4.5 7C5.5 7.5Bb4.4 8G4*8 10F4.4 10.5G4.5 11Bb4.5',
    '0C5-7 1G4.5 1.5Bb4.5 2C5>6 3.5Bb4.4 4G4*6 5.5F4.5 6G4.5 6.5Bb4.5 7C5.6 7.5Eb5.6 8F5~8 9.5Eb5.5 10C5>6'],
  ['0G5*8 1.5F5.6 2C5>7 3.5Bb4.5 4C5.6 4.5G4.5 5Bb4.6 5.5C5.6 6C5>7 7G4.6 7.5Bb4.6 8C5:9 10G4*6',
    "0C5.7 .5C5'6 1C5'6 1.5Bb4.5 2C5>6 3G4.6 3.5Bb4.5 4C5.6 4.5G4.5 5F4.5 5.5G4.5 6C4:7 6.5C4'5 7Eb4.5 7.5F4.5 8G4*9 10.5F4.4 11C4>6",
    '0F5.7 .5Eb5.6 1C5>6 2Bb4.5 2.5C5.5 3Eb5.6 3.5F5.6 4G5*8 5.5F5.5 6C5>6 7Bb4.5 7.5G4.5 8C5:9 9.5Bb4.4 10G4.5 10.5F4.4 11G4.4'],
  ['0C4:6 1C4>5 2Bb3.4 2.5G3.4 3G3*6 5Bb3.4 5.5C4.4 6C4-6 7.5Bb3.4 8G3*7 10Bb3.3 11C4:4',
    '0G4*6 1.5F4.4 2C4>5 3.5Bb3.4 4G3*6 5.5Bb3.4 6C4.5 6.5Eb4.4 7F4.4 7.5C4>4 8.5Bb3.4 9G3*5 11C4-4',
    '0Bb4.6 .5G4.5 1F4.5 1.5G4.5 2C4>6 3.5Bb3.4 4C4-5 5G3.4 5.5Bb3.4 6G3*6 8C4:6 9F3.3 9.5G3.4 10Bb3.3 10.5G3.3 11C4-4'],
]);
const JUNGMORI_BEAT = drums(12, [
  ['0D6 1K4 2T4 3K4 4T4 4.5t3 5T4 6K5 7K4 9K4 10.5k3 11K4', '0D6 1K4 2g4 3K4 5T4 6K5 7K4 8t4 9K4 11K4'],
  ['0D6 1K4 2g4 3K4 4T4 5T4 6K5 7K4 8T5 9K4 11K4', '0D6 1K4 2T4 3K4 4T4 4.5t3 5T4 6K5 8T5 9K4 10k3 11K4'],
  ['0D7 1K5 2T5 3K5 4g5 5T5 6K6 7K5 8T8 9K5 10k4 10.5k4 11K5'],
  ['0K5 2t3 3K4 4T3 5t3 6K4 7k3 8T6 9k4 10k3 11r4', '0D5 1k3 2T4 3K4 5t3 6K4 8T6 9K4 10r4 11k4'],
]);

// 자진모리 네 박을 셋씩 나눠 12칸
const JAJIN = lines(12, [
  ['0C4:8 2C4.5 3G4.6 5F4.5 6C4>7 9G3.7 11Bb3.5',
    "0C4:8 1C4'5 2Eb4.5 3C4'6 4G3.5 5C4'5 6G4.7 7F4'5 8G4.6 9F4.5 10C4>6",
    "0C4:8 1G3.5 2C4'5 3Eb4.6 4C4'5 5G3.5 6F4.6 7C4'5 8G3.5 9Eb4.6 10C4'5 11G3.5"],
  ["0C5-8 2C5'5 3C5>7 5Bb4.5 6C5.7 7G4'5 8Bb4.6 9G4*7 11Bb4.5",
    "0C5'7 2G4'6 4Bb4'6 6C5'7 8F4'6 10G4'6",
    "0G4.7 1G4'5 2Bb4.6 3C5.7 4C5'5 5Bb4.5 6G4.7 7F4'5 8G4.6 9Bb4.7 11G4.5"],
  ["0G5*8 2F5.6 3C5>7 5Bb4.5 6C5.7 7Eb5'6 8F5.6 9C5>7 11Bb4.5",
    "0G5'8 1F5'6 2Eb5'6 3F5'7 4Eb5'6 5C5'6 6Eb5'7 7C5'6 8Bb4'6 9C5'7 10Bb4'6 11G4'6",
    "0C5:8 3F5.7 4Eb5'5 5C5.5 6G5*9 9F5.6 10Eb5.5 11C5.6"],
  ['0G4*8 3F4.6 5C4>6 7Bb3.5 8G3.5 9C4:8',
    '0C5.7 1Bb4.5 2G4.6 3Bb4.6 4G4.5 5F4.5 6G4.6 7F4.5 8Eb4.5 9C4:8',
    '0C4>7 3G3.6 5Bb3.5 6C4:8 9G3.5 10Bb3.5 11C4.5'],
]);
const JAJIN_BEAT = drums(12, [
  ['0D8 3K6 6K6 8T8 9K6', '0D8 2t4 3K6 5t4 6K6 8T8 9K6 11t4'],
  ['0D8 2t4 3K6 5t4 6K6 7t4 8T8 9K6 11t4', '0D8 2T5 3K6 5T5 6K6 7T7 9K6 11T5'],
  ['0D9 2K5 4T6 6D8 8K5 10T6', '0D8 2T5 3K6 5T5 6K6 7T8 9K6 11T5'],
  ['0D8 3K6 6T6 7t5 8T8 9r7', '0D8 2t4 3K6 6K6 8T8 9K6 10r5'],
]);
const JAJIN_LOW = drums(12, [['0B7 9b5'], ['0B7 6b4 9b5'], ['0B8 6B6'], ['0B7 9B6']]);

// 휘모리 네 박을 둘씩 나눠 8칸
const HWI = lines(8, [
  ["0C4:8 1C4'5 2C5'6 3C4'5 4G4'7 5C4'5 6F4'6 7Eb4'5", "0C4:8 1C4'5 2Eb4.6 3C4'5 4G3.7 5C4'5 6Bb3.6 7G3'5", "0C4:8 2G4.6 3C4'5 4F4.7 5C4'5 6Eb4.6 7C4'5"],
  ["0C5'8 1C5'6 2Eb5.7 3C5'6 4Bb4'7 5G4'6 6Bb4'6 7C5'6", "0G4.8 1G4'6 2Bb4'6 3G4'6 4C5.8 5C5'6 6Bb4'6 7G4'6", "0C5:8 2C5'6 3C5'6 4G4.7 5Bb4'6 6C5.7 7Eb5'6"],
  ["0G5.9 1F5'6 2Eb5.7 3C5'6 4F5.8 5Eb5'6 6C5.7 7Bb4'6", "0G5*9 3F5.6 4G5.8 5F5'6 6Eb5.7 7C5'6", "0C5'8 1Eb5'6 2F5'7 3G5'7 4F5'8 5Eb5'6 6C5'7 7Bb4'6"],
  ["0G4.8 1F4'6 2Eb4.7 3C4'6 4G3.7 5Bb3'6 6C4:8", '0C4>8 2G3.6 3Bb3.6 4C4:8 6C4.6 7G3.5', "0C5'7 1Bb4'6 2G4'6 3F4'6 4Eb4'7 5C4'6 6Bb3.6 7G3.6"],
]);
const HWI_BEAT = drums(8, [
  ['0D8 2T6 3T7 4K7 5T6 6K6'],
  ['0D8 1t4 2T6 3T7 4K7 5T6 6K6 7t4', '0D8 2T6 3T7 4K7 5T6 6K6'],
  ['0D9 1T6 2K6 3T6 4K7 5T8 6K6 7T6', '0D9 2T7 3K5 4T7 5K5 6D8'],
  ['0D8 2T6 4K7 5t5 6r7', '0D8 2T6 3T7 4K7 5T6 6K6'],
]);
const HWI_LOW = drums(8, [['0B8 6b4'], ['0B8 4b5'], ['0B8 4B6 6b5'], ['0B8 4b5']]);

// 대금 표기: (+ 이어서) 음이름 + 손놀림 + 길이.  ^ 아래에서 밀어 올림  , 윗음을 스침  \ 흘러내림  * 굵은 떨림
const breath = (text) => text.split(' ').map((w) => {
  const [, slur, name, orn, len] = w.match(/^(\+?)([A-G]b?\d)(\W)([\d.]+)$/);
  return { slur: !!slur, m: midi(name), orn, len: +len };
});
const CLOUDS = [
  ['Bb4^3.4 +C5-.35 +Eb5*4.6 +C5-.4 +Bb4\\2.4', 'Eb4^3.4 +F4-.45 +G4-.5 +Bb4*4.6'],
  ['Eb5,1.2 +F5-.5 +G5*4.6 +F5-.4 +Eb5~2.6', 'G4^2.4 +Bb4-.5 +C5*4 +Eb5-.4 +F5~2.8'],
  ['Bb5*4.8 +G5-.45 +F5~1.6 +Eb5\\3', 'C6*3.2 +Bb5-.4 +G5~1.5 +Bb5*4.2 +G5-.35 +F5\\2.4'],
  ['F5,1.4 +Eb5-.4 +C5*3.6 +Bb4-.4 +G4\\3', 'C5^2.6 +Bb4-.4 +G4*3 +F4-.4 +Eb4~3.4'],
].map((p) => p.map(breath));
// 휘모리 위로 네 장단에 걸쳐 우는 소리. 길이는 장단 수.
const WAIL = ['G5^1 +Bb5*3', 'C6*2 +Bb5-.5 +G5*1.5', 'Bb5*2.5 +C6*1.5', 'Eb5^1 +G5*2 +F5\\1'].map(breath);

// 평조 뼈대 가락. 대금·가야금·편경이 같은 가락을 저마다의 결로 함께 간다.
const COURT = [
  '0Bb4-5 3C5.4 4Eb5-5', '0F5~6 3Eb5.4 4C5-5', '0Bb4-5 2G4.4 3Bb4~5', '0C5-5 2Bb4.4 3G4.4 4F4-5',
  '0F4-5 2G4.4 3Bb4~5', '0C5-5 2Eb5.5 3F5~6', '0G5~6 2F5.5 3Eb5.4 4C5-5', '0Bb4~5',
].map((t) => line(6, t));
const DODEURI = drum(6, '0D5 2g4 3K4 4r3 5t3');
const DODEURI_LOW = drum(6, '0B6 3b4');

// 본조 아리랑. 도=내림마로 두면 열린 줄에 모두 놓인다. 세마치 9칸.
const A1 = '0Bb3~:7 5C4.5 6Bb3.5 7C4-6', A2 = '0Eb4~:7 5F4.5 6Eb4.5 7F4-6', A3 = '0G4~7 3F4-6 5G4.5 6Eb4.6 7C4-5';
const A4 = '0G4~7 2F4.5 3Eb4-6 5C4.5 6Bb3.5 7C4-6', A5 = '0Eb4~:7 5F4.5 6Eb4-6';
const ARIRANG = [A1, A2, A3, A1, A2, A4, A5, '0Eb4~:6 4Bb3.3 6Eb3.3', '0Bb4~:8 6Bb4~7', '0Bb4~7 3G4~7 6F4-6', A3, A1, A2, A4, A5, '0Eb4~:5'].map((t) => line(9, t));
const SEMACHI = drum(9, '0D4 3D3 5t2 6K3 7T3');

export function arirang() {
  const notes = [], beats = [];
  let t = 0;
  ARIRANG.forEach((bar, k) => {
    const unit = 60 / 84 / 3 * [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.03, 1.1, 1.18][k];
    for (const n of bar) notes.push({ ...n, t: t + n.at * unit, dur: n.len * unit });
    if (k < 15) for (const b of SEMACHI) beats.push({ ...b, t: t + b.at * unit, dur: b.len * unit });
    else beats.push({ hit: 'K', v: 0.3, t, dur: 1 });
    t += 9 * unit;
  });
  return { notes, beats, length: t };
}

// 왼손이 하는 일. 계면조의 맛은 대부분 여기서 난다. d는 음이 머무는 시간(초).
export function hand(orn, s, lift, d, rand) {
  const note = { nail: orn.includes("'") ? 1 : 0, harm: orn.includes('^') ? 2 : 1 };
  const own = 0.9 + 0.2 * rand();
  if (orn.includes('*')) note.vib = { rate: 4.1 * own, depth: Math.min(1.75, 1 + d) * own, delay: Math.min(0.12, d * 0.2), rise: Math.min(0.3, d * 0.4), until: d * 0.88 };
  else if (orn.includes('~')) note.vib = { rate: 3.2 * own, depth: 0.95 * own, delay: Math.min(0.35, d * 0.25), rise: 0.4, until: d * 0.88 };
  else if (orn.includes('-') && d > 0.8) note.vib = { rate: 3 * own, depth: 0.4 * own, delay: Math.min(0.7, d * 0.35), rise: 0.6, until: d * 0.88 };
  if (orn.includes('>')) { // 위에서 눌러 뜯어 꺾고 본청으로 흘러내린다
    const a = clamp(d * 0.26, 0.05, 0.4), b = a + clamp(d * 0.06, 0.03, 0.09), c = b + clamp(d * 0.16, 0.03, 0.26);
    note.curve = [0, 3, a, 3, b, 2, c, 1.9, c + clamp(d * 0.14, 0.04, 0.2), 0];
  } else if (orn.includes('/')) note.curve = [0, lift, d * 0.45, lift, d * 0.75, lift + UP[s]];
  else if (orn.includes('\\')) note.curve = [0, UP[s], d * 0.3, UP[s], d * 0.55, 0];
  else if (lift) note.curve = [0, lift];
  return note;
}

const sceneAt = (p) => (p < 0.5 ? 'quiet' : p < 1.5 ? 'jinyang' : p < 2.5 ? 'jungmori' : p < 2.9 ? 'jajin'
  : p < 3.5 ? 'hwi' : p < 4.5 ? 'clouds' : p < 5.5 ? 'court' : p < 6.5 ? 'stars' : 'studio');

export class Score {
  // out: { pluck(at, 줄, 음, 손님?), flute(음), hit(이름, 시각, 크기, { rate, pan, song }), bell(이름, 줄, 시각, 크기) }
  constructor(out, rand = Math.random) {
    this.out = out;
    this.rand = rand;
    this.p = 0;
    this.t = 0;
    this.scene = null;
    this.song = null;    // 아리랑을 타는 동안의 악보
    this.guest = -99;    // 손님이 마지막으로 줄을 뜯은 시각
    this.last = new Map();
  }

  // 화면이 멈칫해 뒤처졌으면 지난 음은 버리고 지금부터 잇는다.
  advance(now) {
    if (this.t < now + 0.02) this.t = now + 0.06;
    while (this.t < now + AHEAD) {
      const scene = this.song ? 'arirang' : sceneAt(this.p);
      if (scene !== this.scene) { this.scene = scene; this.run = this[scene](); }
      this.t += this.run.next().value;
    }
  }

  // 바로 앞에서 쓴 것은 피해 고른다.
  pick(list) {
    if (list.length === 1) return list[0];
    let k = Math.floor(this.rand() * list.length);
    if (k === this.last.get(list)) k = (k + 1) % list.length;
    this.last.set(list, k);
    return list[k];
  }

  between(a, b) { return mix(a, b, this.rand()); }

  touch({ s, lift, orn, v }, at, d, gain = 1, guest = false) {
    const { out, rand } = this;
    const force = clamp(v * gain * (0.93 + 0.14 * rand()), 0.05, 1);
    let when = at + 0.008 * (rand() - 0.5);
    if (orn.includes(':')) {
      const [low, press] = LOWER[s];
      out.pluck(when, low, { v: force * 0.8, curve: press ? [0, press] : null }, guest);
      when += Math.min(0.045, d * 0.12);
    }
    out.pluck(when, s, { v: force, ...hand(orn, s, lift, d, rand) }, guest);
  }

  // 한 마디의 [from, to) 칸을 지금 시각에 얹는다.
  sing(bar, from, to, unit, gain = 1) {
    for (const n of bar) if (n.at >= from && n.at < to) this.touch(n, this.t + (n.at - from) * unit, n.len * unit, gain);
  }

  beat(bar, from, to, unit, gain = 1) {
    for (const b of bar) if (b.at >= from && b.at < to) this.strike(b.hit, this.t + (b.at - from) * unit, b.v * gain, b.len * unit);
  }

  strike(hit, at, v, d, song = false) {
    const { out } = this;
    const g = v ** 1.35;
    const one = (name, count, t, k, rate = 1) => out.hit(name + Math.floor(this.rand() * count), t + 0.006 * (this.rand() - 0.5), k * (0.92 + 0.16 * this.rand()), { rate: rate * (0.99 + 0.02 * this.rand()), pan: name === 'buk' ? -0.18 : name === 'kung' ? 0.16 : 0.3, song });
    if (hit === 'D') { one('kung', 3, at, g); one('deok', 3, at + 0.004, g * 0.75); }
    else if (hit === 'K') one('kung', 3, at, g * 0.9);
    else if (hit === 'k') one('kung', 3, at, g * 0.75, 1.05);
    else if (hit === 'T') one('deok', 3, at, g * 1.1);
    else if (hit === 't') one('tta', 2, at, g);
    else if (hit === 'g') { one('tta', 2, at - Math.min(0.06, d * 0.2), g * 0.65); one('deok', 3, at, g * 1.1); }
    else if (hit === 'r') [0, 0.36, 0.6, 0.8].forEach((x, i) => one('tta', 2, at + x * d, g * [1.1, 0.65, 0.75, 0.95][i], 1 + 0.02 * i));
    else if (hit === 'B') one('buk', 2, at, g);
    else if (hit === 'b') one('buk', 2, at, g * 0.7, 1.04);
  }

  // 대금 한 음. 숨은 천천히 부풀었다 잦아들고 떨림은 늦게 시작해 점점 굵어진다.
  blow({ slur, m, orn }, at, d, force, end) {
    const { rand } = this;
    const start = orn === '^' ? [0, -1.7, 0.17, 0] : orn === ',' ? [0, 2, 0.09, 2, 0.13, 0] : [0, 0];
    const curve = orn === '\\' ? [...start, d * 0.62, 0, d, -2.4] : start;
    const f = force * (0.94 + 0.12 * rand());
    this.out.flute({
      at, m, slur, curve,
      buzz: clamp(0.35 + (m - 62) * 0.028, 0.35, 0.9),
      vib: d > 0.8 ? { rate: this.between(3.7, 4.3), depth: orn === '*' ? 1.9 : 1.1, delay: Math.min(0.9, d * 0.28), rise: d * 0.42, until: d * 0.94 } : null,
      breath: [0, slur ? 0.75 * f : 0, 0.09, 0.62 * f, d * 0.3, 0.66 * f, d * 0.68, f, d * 0.9, 0.8 * f, d, end ? 0.2 * f : 0.7 * f, d + (end ? 0.4 : 0.14), 0],
    });
  }

  // 쉬는 동안에도 자주 고개를 들어 장면이 바뀌었는지 살핀다.
  *rest(sec) { for (let left = sec; left > 0; left -= 0.5) yield Math.min(0.5, left); }

  *quiet() {
    yield 1.2;
    for (let k = 0; ; k++) {
      if (k % 4 === 0) this.out.hit('jingSoft', this.t, 0.3, { pan: 0.2, far: true, bloom: 1.8 });
      yield* this.rest(this.between(4.5, 7.5));
      const [s, orn] = this.pick([[4, '^'], [7, '^'], [2, '^'], [8, '^'], [5, '^']]);
      this.touch({ s, lift: 0, orn, v: 0.5 }, this.t, 5);
      if (this.rand() < 0.45) this.touch({ s: 0, lift: 2, orn: '-', v: 0.3 }, this.t + this.between(0.9, 1.6), 6);
      yield* this.rest(this.between(1.5, 3));
      this.out.hit('drop' + Math.floor(this.rand() * 3), this.t, 0.07, { pan: this.between(-0.6, 0.6), far: true });
    }
  }

  *jinyang() {
    for (;;) for (let k = 0; k < 4; k++) {
      const bar = this.pick(JINYANG[k]);
      for (let i = 0; i < 18; i += 3) {
        const unit = 0.57 * (k === 3 && i > 11 ? 1.08 : 1);
        this.sing(bar, i, i + 3, unit, 0.88);
        if (this.rand() < 0.16) this.out.hit('bubbles' + Math.floor(this.rand() * 4), this.t + this.rand(), this.between(0.05, 0.13), { pan: this.between(-0.7, 0.7), rate: this.between(0.8, 1.15) });
        yield unit * 3;
      }
    }
  }

  *jungmori() {
    for (;;) for (let k = 0; k < 4; k++) {
      const bar = this.pick(JUNGMORI[k]), beat = this.pick(JUNGMORI_BEAT[k]);
      const unit = 60 / mix(84, 100, clamp(this.p - 1.5));
      for (let i = 0; i < 12; i += 3) {
        this.sing(bar, i, i + 3, unit, 1.12);
        this.beat(beat, i, i + 3, unit, 1.35);
        yield unit * 3;
      }
    }
  }

  // 북과 징이 붙어 몰아가는 네 장단
  *drive(size, song, beats, low, unit, jing) {
    for (let k = 0; k < 4; k++) {
      const bar = this.pick(song[k]), beat = this.pick(beats[k]), deep = this.pick(low[k]);
      if (k === 0 && jing) this.out.hit('jingHard', this.t, jing, { pan: 0.25 });
      for (let i = 0; i < size; i += size / 2) {
        this.sing(bar, i, i + size / 2, unit());
        this.beat(beat, i, i + size / 2, unit());
        this.beat(deep, i, i + size / 2, unit());
        yield (unit() * size) / 2;
      }
    }
  }

  *jajin() {
    const unit = () => 20 / mix(104, 138, clamp((this.p - 2.5) / 0.4));
    for (let n = 0; ; n++) yield* this.drive(12, JAJIN, JAJIN_BEAT, JAJIN_LOW, unit, n % 2 ? 0 : 0.34);
  }

  *hwi() {
    const unit = () => 30 / mix(208, 228, clamp((this.p - 2.9) / 0.4));
    for (let n = 0; ; n++) {
      if (n % 6 === 5) { // 숨을 고르는 자진모리 네 장단
        yield* this.drive(12, JAJIN, JAJIN_BEAT, JAJIN_LOW, () => 20 / 138, 0.38);
        continue;
      }
      if (n % 2) {
        let at = this.t;
        const cry = this.pick(WAIL);
        cry.forEach((w, i) => { const d = w.len * 8 * unit(); this.blow(w, at, d, 0.85, i === cry.length - 1); at += d; });
      }
      yield* this.drive(8, HWI, HWI_BEAT, HWI_LOW, unit, n % 2 ? 0 : 0.42);
    }
  }

  *clouds() {
    yield 1.4;
    for (let k = 0; ; k = (k + 1) % 4) {
      const phrase = this.pick(CLOUDS[k]);
      for (let i = 0; i < phrase.length; i++) {
        const d = phrase[i].len * this.between(0.95, 1.08);
        this.blow(phrase[i], this.t, d, k === 2 ? 0.95 : 0.82, i === phrase.length - 1);
        yield* this.rest(d);
      }
      if (this.rand() < 0.6) this.touch({ s: this.pick([1, 0, 2]), lift: 0, orn: '-', v: 0.4 }, this.t + 0.3, 5);
      yield* this.rest(this.between(1.9, 3.1));
    }
  }

  *court() {
    this.out.hit('bak', this.t, 0.4, { pan: 0.35 });
    yield 1.5;
    const unit = 60 / 54;
    for (;;) for (let k = 0; k < COURT.length; k++) {
      const bar = COURT[k];
      for (let i = 0; i < 6; i++) {
        for (const n of bar) {
          if (n.at !== i) continue;
          const d = n.len * unit;
          const [low, press] = LOWER[n.s];
          this.touch({ ...n, orn: i ? n.orn : n.orn + ':', v: n.v * 0.9 }, this.t + 0.03, d);
          this.blow({ slur: i > 0 || k % 2 === 1, m: MIDI[n.s] + n.lift, orn: n.len > 2 ? '*' : '-' }, this.t + 0.05, d, 0.72, k % 2 === 1 && n === bar[bar.length - 1]);
          if (n.len > 1) this.out.bell('stone', n.lift ? 7 : n.s, this.t, 0.23);
          if (i === 0) this.out.bell('bronze', press ? low + 1 : low, this.t, 0.3);
        }
        this.beat(DODEURI, i, i + 1, unit, 0.8);
        this.beat(DODEURI_LOW, i, i + 1, unit);
        yield unit;
      }
    }
  }

  // 띄엄띄엄 돋는 별과, 그 아래 고르게 뛰는 심장 하나
  *stars() {
    yield 0.8;
    let pulse = this.t;
    for (let k = 0; ; k++) {
      if (k % 9 === 4) this.out.hit('jingSoft', this.t, 0.2, { pan: -0.3, far: true, bloom: 3 });
      const i = this.pick([4, 5, 6, 7, 8, 9, 10, 11]);
      this.out.bell('stone', i, this.t, this.between(0.05, 0.13), true);
      if (this.rand() < 0.35) this.out.bell('stone', Math.min(11, i + 2), this.t + this.between(0.16, 0.5), 0.045, true);
      for (const step of this.rest(this.between(1.1, 3))) {
        if (this.t + step > pulse) { this.out.hit('heart', Math.max(pulse, this.t), 0.2); pulse += 3.6; }
        yield step;
      }
    }
  }

  // 손님이 타는 동안에는 자리를 비켜 준다.
  *studio() {
    yield 1;
    for (;;) {
      if (this.t - this.guest > 6) {
        const n = this.pick([[0, 2, '-'], [2, 2, '~'], [4, 0, '-'], [7, 0, '~'], [3, 0, '/'], [4, 0, '^'], [1, 0, '-']]);
        this.touch({ s: n[0], lift: n[1], orn: n[2], v: 0.52 }, this.t, 4);
        if (this.rand() < 0.5) this.touch({ s: 4, lift: 0, orn: '-', v: 0.42 }, this.t + this.between(1.1, 1.8), 4);
      }
      yield* this.rest(this.between(3.4, 6));
    }
  }

  *arirang() {
    const { notes, beats, length } = this.song;
    const start = this.t;
    for (let x = 0; x < length; x += 0.4) {
      for (const n of notes) if (n.t >= x && n.t < x + 0.4) this.touch(n, start + n.t, n.dur, 1, true);
      for (const b of beats) if (b.t >= x && b.t < x + 0.4) this.strike(b.hit, start + b.t, b.v, b.dur, true);
      yield 0.4;
    }
    this.song = null;
    yield 2.5;
  }
}
