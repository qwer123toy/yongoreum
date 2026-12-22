// 용이 풀려 별이 된 모습: 실제 별 오천 개, 끊음질로 이은 별자리, 은하수, 그리고 칠수를 따라 누운 용의 옅은 몸
import { Vector3, Matrix4, CatmullRomCurve3 } from '../lib/three.min.js';
import { Builder, STRAND, SHARD, SCALE, FREE, RED, rng, smooth } from '../shards/build.js';
import { STARS, DRAGON, FIGURES, ANTARES, radec } from '../data/stars.js';

export const R = 100;
const v = (a = 0, b = 0, c = 0) => new Vector3(a, b, c);
const star = i => v(...radec(STARS.ra[i], STARS.dec[i]));

// 은하 좌표(도) → 적도 단위벡터 (J2000 은하 북극과 은하 중심)
const pole = v(...radec(192.859, 27.128)), centre = v(...radec(266.405, -28.936)), galEast = pole.clone().cross(centre).normalize();
const galactic = (l, b) => { const c = Math.cos(b * Math.PI / 180), s = Math.sin(b * Math.PI / 180), a = l * Math.PI / 180; return centre.clone().multiplyScalar(c * Math.cos(a)).addScaledVector(galEast, c * Math.sin(a)).addScaledVector(pole, s); };

// 용의 몸이 지나가는 길: 각 → 항 → 저 → 방 → 심 → 미 → 기
const PATH = [250, 14, 622, 567, 946, 474, 78, 13, 135, 187, 332, 39, 82, 114, 36, 192];

export function starShape(dragon, capacity, ghostEvery = 3) {
  const B = new Builder(capacity), rand = rng(108), t = v(), n = v(), q = v(), up = v(0, 1, 0);
  const frame = d => { n.copy(d).negate(); t.crossVectors(up, d).normalize(); q.crossVectors(d, t).normalize(); };
  const petal = (d, a, dist, size, type, hue, metal, glow, spin = 0) => { frame(d); const c = Math.cos(a), s = Math.sin(a), e = Math.cos(a + spin), f = Math.sin(a + spin); B.push(d.x * R + (t.x * c + q.x * s) * dist, d.y * R + (t.y * c + q.y * s) * dist, d.z * R + (t.z * c + q.z * s) * dist, FREE, n.x, n.y, n.z, size, t.x * e + q.x * f, t.y * e + q.y * f, t.z * e + q.z * f, type, hue, metal, glow); };
  const inFigure = new Set([...DRAGON, ...FIGURES].flatMap(f => f.stars)), inDragon = new Set(DRAGON.flatMap(f => f.stars));

  for (let i = 0; i < STARS.count; i++) {
    const m = STARS.mag[i], bv = STARS.bv[i], d = star(i), size = Math.max(.20, 1.25 * Math.pow(10, -.135 * m)), hue = bv < .3 ? .92 - bv * .2 : bv < .9 ? .33 : .30, metal = bv > 1.05 ? Math.min(1, (bv - .95) * 1.6) : 0, glow = Math.min(5.5, .75 + 4.2 * Math.pow(10, -.22 * m));
    if (i === ANTARES) {                             // 용의 심장
      for (let k = 0; k < 12; k++) petal(d, k / 12 * 6.283, .95, 1.5, STRAND + .75, .3, RED, .55);
      for (let k = 0; k < 7; k++) petal(d, k / 7 * 6.283 + .2, .42, .9, STRAND + .85, .3, RED, .9);
      petal(d, 0, 0, .62, SHARD, .3, 1, 3.2); continue;
    }
    if (m < 2.4 || inFigure.has(i)) {                 // 밝은 별은 국화 모양으로
      const big = Math.max(size, inDragon.has(i) ? .55 : .36), k = inDragon.has(i) ? 9 : 7;
      for (let j = 0; j < k; j++) petal(d, j / k * 6.283 + i, big * .72, big * 1.1, STRAND + .7, hue + j * .012, metal, glow * .34);
      petal(d, 0, 0, big * .75, SHARD, .33, inDragon.has(i) ? 1 : metal, glow);
    } else petal(d, rand() * 6.283, 0, size * (.8 + rand() * .4), SHARD, hue + (rand() - .5) * .1, metal, glow);
  }
  // 별자리 선: 짧게 끊은 자개 실
  const line = (i, j, gold, w) => {
    const a = star(i), b = star(j), ang = a.angleTo(b), len = ang * R, step = gold ? .95 : 1.25, k = Math.floor((len - 1.7) / step); if (k < 1) return;
    for (let s = 0; s < k; s++) { const u = (.85 + (s + .5) * (len - 1.7) / k) / len, d = a.clone().multiplyScalar(Math.sin((1 - u) * ang)).addScaledVector(b, Math.sin(u * ang)).normalize(); const dir = b.clone().sub(a).normalize(); frame(d); B.push(d.x * R, d.y * R, d.z * R, FREE, n.x, n.y, n.z, step * .80, dir.x, dir.y, dir.z, 4, gold ? .30 : .92 + s * .02, gold ? 1 : 0, w); }
  };
  for (const f of DRAGON) for (const [i, j] of f.lines) line(i, j, true, .75);
  for (let k = 1; k < DRAGON.length; k++) line(DRAGON[k - 1].stars[DRAGON[k - 1].stars.length >> 1], DRAGON[k].stars[0], true, .16);
  for (const f of FIGURES) for (const [i, j] of f.lines) line(i, j, false, .30);

  // 칠수를 따라 누운 용
  const curve = new CatmullRomCurve3(PATH.map(i => star(i)), false, 'centripetal'), len = curve.getLength(), S = dragon.shards, k = len * R / 44, P = v(), D = v(), O = v(), X = v(), Y = v();
  for (let i = 0; i < S.n; i += ghostEvery) {
    const o = i * 4, s = S.a[o + 3], u = Math.min(1, Math.max(0, .125 + .875 * s / 36)); curve.getPointAt(u, P); curve.getTangentAt(u, D).negate(); O.copy(P).normalize();
    D.addScaledVector(O, -D.dot(O)).normalize(); Y.crossVectors(D, O).normalize(); X.crossVectors(Y, D).normalize();        // 등이 북쪽을 향한다
    const lx = S.a[o] * k, ly = S.a[o + 1] * k, lz = S.a[o + 2] * k;
    const px = O.x * R + X.x * lx + Y.x * ly + D.x * lz, py = O.y * R + X.y * lx + Y.y * ly + D.y * lz, pz = O.z * R + X.z * lx + Y.z * ly + D.z * lz;
    const N = a => [X.x * a[0] + Y.x * a[1] + D.x * a[2], X.y * a[0] + Y.y * a[1] + D.y * a[2], X.z * a[0] + Y.z * a[1] + D.z * a[2]], nn = N([S.b[o], S.b[o + 1], S.b[o + 2]]), tt = N([S.c[o], S.c[o + 1], S.c[o + 2]]);
    B.push(px, py, pz, FREE, ...nn, S.b[o + 3] * k * (S.c[o + 3] > 1.5 ? .42 : .60), ...tt, S.c[o + 3], S.d[o] , S.d[o + 1] === RED ? 0 : S.d[o + 1] * .4, .012 + .05 * rand() * rand(), .05);
  }
  // 은하수: 결을 따라 흐르는 자개 가루. 가운데로 어두운 띠가 지난다
  const wave = (l, b) => Math.sin(l * .11 + b * .31) + .6 * Math.sin(l * .27 - b * .52 + 2) + .5 * Math.sin(l * .05 + b * .9 + 4);
  while (B.n < capacity) {
    const l = rand() < .45 ? (rand() + rand() + rand() - 1.5) * 70 : rand() * 360 - 180, w = 5 + 6.5 * Math.exp(-(l * l) / 1400), gauss = Math.sqrt(-2 * Math.log(1 - rand() * .9999)) * Math.cos(6.283 * rand()), b = gauss * w + 1.2 * Math.sin(l * .05), m = wave(l, b);
    const rift = Math.exp(-Math.pow((b - 1.5 - 2.4 * Math.sin(l * .045 + 1) - m * .7) / (1.5 + 1.2 * Math.exp(-l * l / 2600)), 2)) * smooth(110, 40, Math.abs(l - 25));
    if (rand() < rift * .93 || rand() > .62 + .25 * m) { continue; }
    const d = galactic(l, b), dl = galactic(l + .5, b + .16 * (Math.cos(l * .11 + b * .31) + .8 * Math.cos(l * .27 - b * .52 + 2))).sub(d).normalize(), core = Math.exp(-(l * l) / 900 - b * b / 90); frame(d);
    const strip = rand() < .62; B.push(d.x * (R + 6), d.y * (R + 6), d.z * (R + 6), FREE, n.x, n.y, n.z, strip ? .55 + rand() * .75 : .10 + .16 * rand(), dl.x, dl.y, dl.z, strip ? 4 : SHARD, .02 + m * .10 - core * .55 + (rand() - .5) * .08, rand() < .05 + core * .35 ? 1 : 0, (.05 + .16 * rand() * rand() + core * .22) * Math.exp(-(gauss * gauss) * .22));
  }
  return { n: B.n, a: B.a, b: B.b, c: B.c, d: B.d };
}

// 하늘을 돌려 용의 한가운데가 앞(-z)에 오게 한다. roll 로 세로 화면에서는 용을 세운다
const m1 = new Matrix4(), m2 = new Matrix4();
export function faceDragon(out, roll = 0, ra = 233, dec = -20) {
  const d = v(...radec(ra, dec)), x = v().crossVectors(d, v(0, 1, 0)).normalize(), y = v().crossVectors(x, d).normalize();
  m1.makeBasis(x, y, d.clone().negate()).transpose(); m2.makeRotationZ(roll); return out.multiplyMatrices(m2, m1);
}
// 그 시각 그 자리에서 본 하늘: +x 동쪽, +y 천정, -z 북쪽
export function horizonSky(out, siderealDeg, latDeg) { m1.makeRotationX((latDeg - 90) * Math.PI / 180); m2.makeRotationY(-(siderealDeg + 90) * Math.PI / 180); return out.multiplyMatrices(m1, m2); }
// 별자리 하나에 얽힌 이야기
export const tale = f => `${f.name}${f.part ? '수' : ''}(${f.hanja}${f.part ? '宿' : ''}). ${f.note}`;
export const starDirection = (i, matrix, out = v()) => out.copy(star(i)).transformDirection(matrix);
