// 옻칠판의 도안: 국화 넝쿨을 두르고 가운데를 비워 글자나 얼굴을 박을 자리를 둔다.
// 고려 나전칠기의 국화당초문: 둥글게 말린 금속선 넝쿨, 여덟 잎 국화, 쉼표 같은 잎
import { Builder, STRAND, SCALE, SHARD, FREE, rng } from '../shards/build.js';

const STRIP = 4;

// w, h 판의 크기. inside(x, y) 가 0보다 크면 비워 두는 자리
export function ornament(B, w, h, inside, seed = 11) {
  const rand = rng(seed), wire = (x, y, a, len, wd = 0) => B.push(x, y, .04, FREE, (rand() - .5) * .3, (rand() - .5) * .3, 1, len, Math.cos(a), Math.sin(a), 0, STRIP, .3 + wd, 1, .01);
  const cell = 1.62, X = w / 2 - 1.55, Y = h / 2 - 1.55, cols = Math.max(2, Math.round(X * 2 / cell)), rows = Math.max(2, Math.round(Y * 2 / (cell * .88))), dx = X * 2 / cols, dy = Y * 2 / rows, R = Math.min(dx, dy) * .5;
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    const x = -X + (i + (j & 1 ? .5 : 0)) * dx, y = -Y + j * dy; if (x > X + .01) continue; const keep = inside(x, y); if (keep > 0) continue;
    const dir = (i + j) & 1 ? 1 : -1, turn = rand() * 6.283, k = Math.min(1, -keep * 1.6 + .55), hue = .12 * Math.sin(x * .32 + y * .21) + .10 * Math.sin(y * .5 - x * .13 + 2) - .05;
    for (let p = 0; p < 8; p++) { const a = turn + p / 8 * 6.283; B.push(x + Math.cos(a) * R * .30 * k, y + Math.sin(a) * R * .30 * k, .05, FREE, Math.cos(a) * .25, Math.sin(a) * .25, 1, R * .52 * k, Math.cos(a), Math.sin(a), 0, STRAND + .92, hue + p * .012, 0, .03); }
    B.push(x, y, .10, FREE, 0, 0, 1, R * .30 * k, 0, 1, 0, SHARD, .3, 1, .05);
    const n = 15; for (let p = 0; p < n; p++) { const t = p / n, a = turn + dir * t * 5.4, q = R * (.62 + .36 * t) * k; wire(x + Math.cos(a) * q, y + Math.sin(a) * q, a + dir * 1.571 - dir * .10, R * .40 * k); }      // 넝쿨
    for (let p = 0; p < 6; p++) { const t = (p + .6) / 6.4, a = turn + dir * t * 5.4, q = R * (.62 + .36 * t) * k, side = p & 1 ? 1 : -1, b = a + (side > 0 ? .5 : 2.6) * dir; B.push(x + Math.cos(a) * q + Math.cos(b) * R * .13 * side, y + Math.sin(a) * q + Math.sin(b) * R * .13 * side, .05, FREE, (rand() - .5) * .5, (rand() - .5) * .5, 1, R * .30 * k, Math.cos(b), Math.sin(b), 0, STRAND + .72, hue + .16 + rand() * .06, 0, .02); }
  }
  // 테두리: 금선 두 줄 사이에 구슬을 꿴 듯한 연주문
  const edge = (m, step, put) => { const a = w / 2 - m, b = h / 2 - m, side = (L, f) => { const n = Math.max(1, Math.round(L / step)); for (let i = 0; i < n; i++) f((i + .5) / n * 2 - 1, L / n); }; side(a * 2, (t, s) => { put(t * a, b, 0, s); put(t * a, -b, 0, s); }); side(b * 2, (t, s) => { put(a, t * b, 1.571, s); put(-a, t * b, 1.571, s); }); };
  edge(.34, .42, (x, y, a, s) => wire(x, y, a, s * 1.02)); edge(1.04, .42, (x, y, a, s) => wire(x, y, a, s * 1.02));
  edge(.69, .50, (x, y) => { B.push(x, y, .06, FREE, (rand() - .5) * .3, (rand() - .5) * .3, 1, .40, 1, 0, 0, SCALE, .18 * Math.sin((x + y) * .35) + .02, 0, .03); });
  edge(.69, .25, (x, y, a) => { const s = Math.abs(((x + y) * 4) % 2) > 1; if (s) B.push(x, y, .05, FREE, 0, 0, 1, .10, 1, 0, 0, SHARD, .3, 1, .04); });
}

// 글자 그림(alpha)을 조각으로 채운다. mask: { data, w, h } 는 판 전체에 맞춘 알파 값
export function fillMask(B, mask, w, h, budget, seed = 3) {
  const rand = rng(seed); let area = 0; for (let i = 0; i < mask.data.length; i += 7) if (mask.data[i] > 127) area++; area = area * 7 / (mask.w * mask.h) * w * h; if (!area) return;
  const s = Math.max(.085, Math.sqrt(area / budget)), at = (x, y) => { const i = Math.round((x / w + .5) * mask.w), j = Math.round((.5 - y / h) * mask.h); return i < 0 || j < 0 || i >= mask.w || j >= mask.h ? 0 : mask.data[j * mask.w + i]; };
  for (let y = -h / 2; y < h / 2; y += s * .87) for (let x = -w / 2 + ((Math.round(y / s) & 1) * s) / 2; x < w / 2; x += s) {
    const px = x + (rand() - .5) * s * .5, py = y + (rand() - .5) * s * .5; if (at(px, py) < 128) continue; const a = rand() * 6.283, wave = Math.sin(px * .42 + 1) * .5 + Math.sin(py * .7 - px * .23) * .5;
    B.push(px, py, .02, FREE, (rand() - .5) * .55, (rand() - .5) * .55, 1, s * 1.42, Math.cos(a), Math.sin(a), 0, SHARD, .10 - wave * .30 + (rand() - .5) * .14, rand() > .975 ? 1 : 0, .03);
  }
}

// 거울: 얼굴이 비칠 만큼 고운 조각. 흔들림 자리에 -1 을 적어 비친 그림을 읽게 한다
function fillGlass(B, { w, h, n }, seed = 5) {
  const rand = rng(seed), s = Math.sqrt(w * h / n * 1.12);
  for (let y = -h / 2, j = 0; y < h / 2; y += s * .87, j++) for (let x = -w / 2 + (j & 1) * s / 2; x < w / 2; x += s) { const a = rand() * 6.283; B.push(x + (rand() - .5) * s * .34, y + (rand() - .5) * s * .34, .03 + rand() * .03, FREE, (rand() - .5) * .34, (rand() - .5) * .34, 1, s * 1.5, Math.cos(a), Math.sin(a), 0, SHARD, 0, 0, .02, -1); }
}

// box: 가운데를 비워 둘 자리. square 가 클수록 네모에 가깝다
export function panelShape({ w, h, mask, glass, capacity, budget = 15000, box }) {
  const B = new Builder(capacity), { x = 0, y = 0, rx, ry, square = 4 } = box;
  ornament(B, w, h, (a, b) => 1 - Math.abs((a - x) / rx) ** square - Math.abs((b - y) / ry) ** square); const keep = B.n;
  if (mask) fillMask(B, mask, w, h, Math.min(budget, capacity - B.n)); if (glass) fillGlass(B, { ...glass, n: Math.min(glass.n, capacity - B.n - 200) });
  return { n: B.n, keep, a: B.a, b: B.b, c: B.c, d: B.d };
}
