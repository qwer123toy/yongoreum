// 미리 그려 두는 소리 목록. 이름 -> 표본율을 받아 채널 배열을 돌려주는 함수.
import { bodyIR } from './body.js';
import * as P from './percussion.js';
import * as N from './nature.js';

const JOBS = {
  body: bodyIR,
  jingSoft: (r) => P.jing(r, false), jingHard: (r) => P.jing(r, true),
  bak: P.bak, heart: P.heart, roar: N.roar,
  falls: N.falls, rain: N.rain, gale: (r) => N.wind(r, true), breeze: (r) => N.wind(r, false),
};
const DARK = { drone: N.drone, stream: N.stream, under: N.under, spout: N.spout, cloud: N.cloud, stars: N.stars };
for (let i = 0; i < 12; i += 2) { // 편경과 편종은 한 줄 걸러 그리고 사이 음은 빠르기로 옮긴다
  JOBS['stone' + i] = (r) => P.stone(r, i);
  JOBS['bronze' + i] = (r) => P.bronze(r, i);
}
const many = (name, count, fn) => { for (let i = 0; i < count; i++) JOBS[name + i] = (r) => fn(r, i); };
many('kung', 3, P.kung); many('deok', 3, P.deok); many('tta', 2, (r, i) => P.deok(r, 7 + i, true)); many('buk', 2, P.buk);
many('crack', 2, N.crack); many('rumble', 2, N.rumble); many('splash', 2, N.splash); many('burst', 2, N.burst);
many('shimmer', 3, N.shimmer); many('bubbles', 4, N.bubbles); many('drop', 3, N.drop);

export const NAMES = [...Object.keys(JOBS), ...Object.keys(DARK)];

// 5kHz 위가 비어 있는 소리는 절반 표본율로 그려 시간과 메모리를 아낀다.
export function render(name, rate) {
  const at = name in DARK ? rate / 2 : rate;
  return { name, rate: at, channels: (JOBS[name] || DARK[name])(at) };
}
