// 용. 좌표는 척추 기준: s = 머리 관절에서 꼬리 쪽으로 잰 거리, x 오른쪽, y 위, z 앞
import { Builder, rng, lerp, smooth, clamp, SCALE, SHARD, STRAND, TILE, RED, IVORY } from '../../js/shards/build.js';
import { ellipsoid, capsule, smin, smax, sampleSurface, mesh, cone, ball, norm, cross } from './sdf.mjs';
import { radius, LEN } from '../../js/shards/anatomy.js';

const H = 1.62;                 // 머리 크기
const LEG = 1.32;               // 다리 크기
const EYE = [.53, .455, .83, .215];

const brow = (a, y, z) => smin(capsule(a, y, z, .19, .56, 1.14, .60, .77, .66, .075, .165), capsule(a, y, z, .60, .77, .66, 1.04, 1.12, -.34, .165, .02), .1);
const lip = (a, y, z) => smin(smin(capsule(a, y, z, .62, -.2, .3, .56, -.32, 1.0, .1, .12), capsule(a, y, z, .56, -.32, 1.0, .45, -.2, 1.72, .12, .11), .08), capsule(a, y, z, .45, -.2, 1.72, .12, -.02, 2.17, .11, .1), .08); // 말려 올라간 윗입술
const frill = (a, y, z) => Math.min(capsule(a, y, z, .6, .18, -.05, 1.22, .42, -.85, .15, .012), capsule(a, y, z, .66, -.1, 0, 1.36, -.06, -.8, .15, .012), capsule(a, y, z, .6, -.34, .05, 1.18, -.56, -.72, .13, .012));
const skull = (x, y, z) => {
  const a = Math.abs(x);
  let d = ellipsoid(a, y, z, 0, .28, -.06, .72, .62, .86);
  d = smin(d, ellipsoid(a, y, z, 0, .72, .26, .27, .2, .46), .24);                      // 이마 혹(척목)
  d = smin(d, capsule(a, y, z, 0, 0, -1.2, 0, .1, -.2, .4, .56), .34);
  d = smin(d, capsule(a, y, z, 0, .26, .55, 0, .08, 1.5, .45, .35), .26);               // 콧등
  d = smin(d, ellipsoid(a, y, z, .17, -.04, 1.35, .33, .24, .72), .18);
  d = smin(d, ellipsoid(a, y, z, 0, .3, 1.92, .33, .26, .32), .18);                     // 코
  d = smin(d, ellipsoid(a, y, z, .27, .34, 1.92, .2, .18, .25), .1);                    // 콧방울
  d = smax(d, -ellipsoid(a, y, z, .31, .36, 2.16, .085, .075, .15), .05);
  d = smin(d, brow(a, y, z), .12);
  d = smin(d, capsule(a, y, z, .34, .27, 1.02, .70, .27, .66, .05, .06), .12);          // 아래 눈꺼풀
  d = smin(d, ellipsoid(a, y, z, .55, -.02, .2, .29, .38, .55), .2);                    // 볼
  d = smin(d, frill(a, y, z), .1);
  return smin(d, lip(a, y, z), .09);
};
const jaw = (x, y, z) => {
  const a = Math.abs(x);
  let d = capsule(a, y, z, .34, -.46, .0, .2, -1.02, 1.28, .25, .15);
  d = smin(d, ellipsoid(a, y, z, 0, -1.03, 1.42, .23, .16, .3), .16);
  d = smin(d, capsule(a, y, z, .5, -.42, .05, .36, -.82, .9, .14, .1), .12);
  d = smin(d, capsule(a, y, z, .16, -1.1, 1.1, .24, -1.5, .6, .11, .012), .08);
  return smin(d, capsule(a, y, z, .26, -.92, .62, .4, -1.34, .02, .12, .012), .08);
};
const ear = (x, y, z) => { const a = Math.abs(x); return capsule(a, y * 1.8, z, .62, .66 * 1.8, -.42, 1.34, .98 * 1.8, -1.0, .2, .02) * .6; };
const horn = (x, y, z) => {
  const a = Math.abs(x), P = [[.34, .74, -.16, .19], [.56, 1.3, -.78, .165], [.86, 1.72, -1.62, .135], [.82, 2.2, -2.55, .1], [1.04, 2.68, -3.4, .02]];
  let d = 9;
  for (let i = 0; i < 4; i++) d = smin(d, capsule(a, y, z, P[i][0], P[i][1], P[i][2], P[i + 1][0], P[i + 1][1], P[i + 1][2], P[i][3], P[i + 1][3]), .08);
  d = smin(d, capsule(a, y, z, .57, 1.32, -.8, .98, 2.0, -.46, .12, .055), .1);
  d = Math.min(d, capsule(a, y, z, .98, 2.0, -.46, 1.1, 2.44, -.55, .055, .012));
  d = smin(d, capsule(a, y, z, .86, 1.74, -1.64, 1.44, 2.3, -1.4, .1, .045), .1);
  d = Math.min(d, capsule(a, y, z, 1.44, 2.3, -1.4, 1.62, 2.72, -1.52, .045, .01));
  return smin(d, capsule(a, y, z, .83, 2.22, -2.58, 1.34, 2.94, -2.5, .075, .012), .07);
};

// 다리: 어깨 → 팔꿈치 → 손목 → 발톱 넷
function limb(front) {
  const J = (front ? [[.5, -.3, .1], [1.35, -.85, -.8], [1.75, -1.42, .5], [1.86, -1.78, 1.0]] : [[.5, -.25, .2], [1.5, -.5, .85], [1.68, -1.6, -.45], [1.82, -2.0, .1]]).map(p => p.map(v => v * LEG));
  const R = (front ? [.52, .3, .19, .19] : [.62, .36, .2, .19]).map(v => v * LEG);
  const skin = (x, y, z) => { const a = Math.abs(x); let d = 9; for (let i = 0; i < 3; i++) d = smin(d, capsule(a, y, z, ...J[i], ...J[i + 1], R[i], R[i + 1]), .2); return d; };
  const w = J[3], claws = [];
  for (let i = 0; i < 4; i++) {
    const f = (i - 1.05) * .56, back = i === 3, dx = (back ? -.16 : Math.sin(f) * .5) * LEG, dz = (back ? -.44 : Math.cos(f) * .5) * LEG;
    claws.push([w, [w[0] + dx, w[1] + .04, w[2] + dz], [w[0] + dx * 2.35, w[1] - .52 * LEG, w[2] + dz * 2.1]]);
  }
  return { skin, claws, J };
}

export function buildDragon(seed = 7) {
  const rand = rng(seed), b = new Builder(120000), jit = k => (rand() - .5) * k, gauss = () => Math.sqrt(-2 * Math.log(rand() + 1e-6)) * Math.cos(6.283 * rand());

  // 털 다발: 뿌리와 끝은 모이고 가운데는 부푼다. curve(t) → [x, y, z, s0]
  const lock = (curve, o) => {
    for (let k = 0; k < o.strands; k++) {
      const u = gauss() * .5, v = gauss() * .5, full = .72 + .28 * Math.sqrt(rand()), tint = jit(o.vary ?? .1);
      for (let j = 0; j < o.seg; j++) {
        const t = (j + .5) / o.seg * full, p = curve(t), q = curve(t + .015), dir = norm([q[0] - p[0], q[1] - p[1], q[2] - p[2]]);
        const e1 = norm(cross(dir, Math.abs(dir[1]) > .9 ? [1, 0, 0] : [0, 1, 0])), e2 = cross(dir, e1), w = o.width * (Math.sin(Math.PI * Math.pow(Math.min(1, t / full), .5)) + .03);
        const x = p[0] + (e1[0] * u + e2[0] * v) * w, y = p[1] + (e1[1] * u + e2[1] * v) * w, z = p[2] + (e1[2] * u + e2[2] * v) * w;
        const g = rand() * 6.283, seg = o.len / o.seg * 2.15;
        b.push(x, y, Math.max(0, z), (o.s0 || 0) + Math.max(0, -z), e1[0] * Math.cos(g) + e2[0] * Math.sin(g), e1[1] * Math.cos(g) + e2[1] * Math.sin(g), e1[2] * Math.cos(g) + e2[2] * Math.sin(g),
          seg, dir[0], dir[1], dir[2], STRAND + (o.thick ?? .16) * (1 - t * .5), lerp(o.hue, o.tip ?? o.hue, t) + tint, lerp(o.metal || 0, o.metalTip ?? (o.metal || 0), t * t), (o.glow ?? .04) * (.4 + t), (o.sway ?? .5) * t * t + .015);
      }
    }
  };

  // 1. 몸통 비늘: 겹쳐 쌓인 부채꼴. 등줄기는 금빛
  for (let s = .1, row = 0; s < LEN - .35; row++) {
    const r = radius(s), a = .285 * Math.pow(r, .72) + .03, cover = 2.36, m = Math.max(5, Math.round(2 * cover * r / (a * .70)));
    for (let j = 0; j <= m; j++) {
      const f = -cover + 2 * cover * (j + (row & 1) * .5) / m; if (f > cover) continue;
      const sn = Math.sin(f), cs = Math.cos(f), k = .30, band = Math.sin(s * .42 + Math.sin(f * 1.3 + s * .13) * 1.6);
      const hue = .02 + jit(.05) - .09 * Math.abs(f) / cover + (band > .6 ? .5 : band < -.75 ? .25 : 0) * .55, top = Math.abs(f) < .13;
      b.push(sn * r, cs * r, 0, s, sn, cs, k, a * 1.24, sn * k, cs * k, -1, SCALE, hue, top ? .8 : 0, 0, 0);
    }
    s += a * .56;
  }
  // 2. 배: 가로로 긴 판
  for (let s = .2; s < LEN - 1.2;) {
    const r = radius(s);
    for (let j = 0; j < 6; j++) { const f = Math.PI + (j - 2.5) * .27, sn = Math.sin(f), cs = Math.cos(f); b.push(sn * r * .97, cs * r * .97, 0, s, sn, cs, .2, r * .37, sn * .18, cs * .18, -1, TILE, .30 + jit(.05), .35, 0, 0); }
    s += .24 * r + .03;
  }
  // 3. 등지느러미: 뒤로 휘는 불꽃 한 장이 다음 장을 덮는다
  for (let s = .9, i = 0; s < LEN - .9; i++) {
    const r = radius(s), h = r * (i % 2 ? .82 : 1.22) + .14;
    for (let k = 0; k < 6; k++) {
      const u = k / 5, L = h * (1.25 - .75 * u);
      for (let j = 0; j < 4; j++) {
        const t = (j + .5) / 4, bend = .35 + t * 1.15, y = r * .93 + L * Math.sin(Math.min(1.5, t * 1.35)) * .8, z = -u * h * .62 - L * t * t * .72;
        b.push(jit(.03), y, z, s, 1, jit(.5), jit(.5), L * .46, 0, Math.cos(bend), -Math.sin(bend), STRAND + .72 * (1 - t * .45), lerp(.60, .36, t) + jit(.04), lerp(0, .65, t * t), .05 + .08 * t, .05 * t);
      }
    }
    s += r * .40 + .05;
  }
  // 4. 갈기: 머리 뒤에서 솟아 몸을 따라 흐른다
  const mane = (f0, rho, z0, L, flare, flick, strands, hue, tip, metalTip, width = .34) => {
    const tw = jit(.5), ph = rand() * 6.28;
    lock(t => {
      const q = Math.max(0, t - .6), rr = rho + flare * Math.sin(Math.min(1, t * 1.1) * 1.75) + flick * q * q * 5 + .16 * Math.sin(t * 8 + ph) * t, g = f0 + tw * Math.sin(t * 2.2) + .1 * Math.sin(t * 6 + ph) * t;
      return [Math.sin(g) * rr, Math.cos(g) * rr, z0 - L * t * (1 - .12 * t)];
    }, { strands, seg: 15, len: L, width, hue, tip, metalTip, sway: .85, thick: .2 });
  };
  for (let i = 0; i < 15; i++) { const f = lerp(-1.15, 1.15, i / 14); mane(f, .72, -.35 * H + jit(.3), 5.4 + rand() * 1.8, .95 + rand() * .5, .5, 30, .70, .34, .35); }
  for (let i = 0; i < 13; i++) { const f = lerp(-1.5, 1.5, i / 12); mane(f, .62, -.9 * H + jit(.3), 4.2 + rand() * 1.4, .7 + rand() * .4, .35, 24, .80, .42, .15); }
  for (const side of [-1, 1]) for (let i = 0; i < 9; i++) mane(side * lerp(1.15, 2.25, i / 8), 1.0, .02 * H - i * .05 + jit(.2), 3.9 + rand() * 1.3, .95 + rand() * .35, .55, 28, .62, .36, .4, .3);
  for (const side of [-1, 1]) for (let i = 0; i < 6; i++) mane(side * lerp(2.3, 3.05, i / 5), .86, .1 * H, 2.6 + rand() * .8, .6 + rand() * .3, .3, 20, .36, .30, .5, .24);
  // 5. 어깨와 허벅지에서 날리는 불꽃 띠
  for (const s0 of [4.7, 18.7]) for (const side of [-1, 1]) for (let i = 0; i < 8; i++) {
    const f = side * lerp(.75, 2.0, i / 7), L = 3.4 + rand() * 2.4, ph = rand() * 6.28, fl = .9 + rand() * .6;
    lock(t => { const rr = radius(s0) * .9 + fl * Math.sin(Math.min(1, t * 1.05) * 1.9) + .22 * Math.sin(t * 7.5 + ph) * t, g = f + .2 * Math.sin(t * 3 + ph); return [Math.sin(g) * rr, Math.cos(g) * rr, -L * t]; },
      { strands: 17, seg: 12, len: L, width: .28, hue: .52, tip: .34, metalTip: .75, sway: .85, thick: .22, s0, glow: .07 });
  }
  // 6. 꼬리: 세로로 펼친 불꽃
  for (let i = 0; i < 13; i++) {
    const f = lerp(-1, 1, i / 12), L = 2.6 + 4.2 * Math.pow(1 - Math.abs(f), .8) + rand() * .7, ph = rand() * 6.28;
    lock(t => [.1 * Math.sin(ph + t * 4) * t, f * (.1 + 2.0 * Math.sin(t * 1.9) * (1 - .3 * t)) + .16 * Math.sin(t * 7 + ph) * t, -L * t], { strands: 22, seg: 14, len: L, width: .24, hue: .74, tip: .35, metalTip: .55, sway: .75, thick: .26, s0: LEN - 1.5, glow: .06 });
  }
  // 7. 다리
  for (const [s0, front] of [[5.0, true], [19.0, false]]) {
    const { skin, claws, J } = limb(front), k = LEG;
    for (const [x, y, z, nx, ny, nz] of sampleSurface(skin, [-2.4 * k, -2.5 * k, -1.7 * k, 2.4 * k, .5 * k, 1.7 * k], 3000, .092, rand)) {
      if (Math.hypot(x, y) < radius(s0) * .9) continue;
      const low = y < -1.15 * k;
      b.push(x, y, z, s0, nx, ny, nz + .2, .165, nx * .2 + Math.sign(x) * .35, -.75, -.6, SCALE, .02 + jit(.08) + (low ? .28 : 0), low ? .35 : 0, 0, 0);
    }
    for (const side of [-1, 1]) {
      for (const [p, q] of claws) {
        for (let j = 0; j < 10; j++) for (let i = 0; i < 6; i++) { const t = j / 9, g = i / 6 * 6.28 + j, r = .2 * k * (1 - t * .3); b.push(side * lerp(p[0], q[0], t) + Math.cos(g) * r, lerp(p[1], q[1], t) + Math.sin(g) * r + .1 * Math.sin(t * 3.1), lerp(p[2], q[2], t), s0, Math.cos(g), Math.sin(g), .2, .19, side * (q[0] - p[0]), 0, q[2] - p[2], SCALE, .30 + jit(.05), .4, 0, 0); }
      }
      for (let i = 0; i < 4; i++) { const e = J[1], L = 2 + rand() * 1.1, dy = lerp(-.5, .7, i / 3), ph = rand() * 6; lock(t => [side * (e[0] + .1 + .35 * t), e[1] + dy * t * 1.2 + .15 * Math.sin(t * 6 + ph) * t, e[2] - .1 - L * t], { strands: 13, seg: 9, len: L, width: .2, hue: .55, tip: .34, metalTip: .6, sway: .55, thick: .22, s0 }); }
    }
  }
  // 8. 머리
  const put = (pts, size, tone) => {
    for (const [x, y, z, nx, ny, nz] of pts) {
      const t = tone(x, y, z, nx, ny, nz);
      if (t) b.push(x * H, y * H, z * H, 0, nx, ny, nz, size * H * (t.size || 1) * (.88 + .24 * rand()), t.tx ?? 0, t.ty ?? .1, t.tz ?? -1, t.type ?? SCALE, t.hue + jit(.04), t.metal || 0, t.glow || 0, t.sway || 0);
    }
  };
  put(sampleSurface(skull, [-1.5, -.8, -1.1, 1.5, 1.35, 2.5], 7600, .0385, rand), .082, (x, y, z, nx, ny) => {
    const a = Math.abs(x);
    if (z < -.95 && a < .7) return null;
    if (Math.hypot(a - EYE[0], y - EYE[1], z - EYE[2]) < EYE[3] + .015) return null;                             // 눈 자리
    if (Math.hypot(a - .31, y - .36, z - 2.12) < .09) return { hue: .3, metal: RED, glow: .02, size: .8 };       // 콧구멍
    const onLip = lip(a, y, z) < .022;
    if (!onLip && ny < -.45 && z > .3 && a < .5 && y < -.1 && z < 2.1) return { hue: .3, metal: RED, glow: .07, type: SHARD, size: 1.05 };   // 입천장
    if (onLip) return { hue: .31, metal: .78, size: .95 };
    if (brow(a, y, z) < .025) return { hue: .32, metal: .85, size: .95, tx: Math.sign(x) * .5, tz: -.8 };
    if (frill(a, y, z) < .03 && a > .74) return { hue: lerp(.55, .33, clamp((a - .8) * 2)), metal: clamp((a - .85) * 1.5), tx: Math.sign(x), tz: -.8, size: .95 };
    if (z > 1.62 && y > .1) return { hue: .86, size: .85 };
    return { hue: lerp(.0, -.08, clamp(z)) + (y > .6 ? .06 : 0), size: z > 1 ? .95 : 1.2 };
  });
  put(sampleSurface(jaw, [-.9, -1.7, -.4, .9, 0, 1.9], 3200, .0385, rand), .082, (x, y, z, nx, ny) => {
    if (z < -.2) return null;
    if (ny > .45 && Math.abs(x) < .4 && y > -1.02 + (z - 1.3) * .1) return { hue: .3, metal: RED, glow: .07, type: SHARD, size: 1.05 };
    if (y < -1.12 && z < 1.05) return { hue: .34, metal: .5 };
    return { hue: .31, metal: .35, size: .95 };
  });
  put(sampleSurface(horn, [-1.9, .5, -3.6, 1.9, 3.1, .2], 4200, .036, rand), .088, (x, y, z) => ({ hue: .31, metal: lerp(IVORY, .85, smooth(1.55, 2.75, y)), glow: .035 + .10 * smooth(1.4, 2.8, y), tx: Math.sign(x) * .25, ty: .5, tz: -.8, type: SCALE }));
  put(sampleSurface(ear, [-1.6, .4, -1.3, 1.6, 1.2, -.1], 900, .038, rand), .085, (x, y, z, nx, ny, nz) => ({ hue: nz > 0 ? .5 : .02, tx: Math.sign(x), ty: .3, tz: -.7 }));
  for (const side of [-1, 1]) {
    // 눈썹 불꽃, 콧수염
    for (let i = 0; i < 6; i++) { const q = i / 5, L = 1.5 + 1.1 * q, x0 = lerp(.3, .9, q), y0 = lerp(.78, 1.12, q), z0 = lerp(.95, -.15, q); lock(t => [side * (x0 + .32 * t + .1 * q * t) * H, (y0 + .62 * Math.sin(t * 1.9) * (1 - .25 * t)) * H, z0 * H - L * t], { strands: 12, seg: 8, len: L, width: .17, hue: .33, tip: .33, metal: .6, metalTip: .9, sway: .3, thick: .22, glow: .08 }); }
    for (let i = 0; i < 3; i++) { const L = 1.0 + .35 * i; lock(t => [side * (.4 + (.5 + .16 * i) * Math.sin(t * 1.6)) * H, (.1 - .13 * i + (i === 0 ? .4 : i === 1 ? .1 : -.25) * Math.sin(t * 2.6)) * H, (2.0 - .12 * i) * H - L * t * 1.4], { strands: 9, seg: 8, len: L * 1.7, width: .11, hue: .34, metal: .5, metalTip: .9, sway: .35, thick: .16, glow: .08 }); }
    // 긴 수염 두 가닥
    for (let k = 0; k < 2; k++) {
      const L = k ? 7 : 11.5, out = k ? 1.7 : 2.7, z0 = 1.95 * H;
      const at = q => [side * (.36 * H + out * Math.sin(Math.min(1, q * 1.4) * 1.7) * (1 - .3 * q)), (k ? -.05 : .3) * H + (k ? -1 : 1) * 1.35 * Math.sin(q * 3.6) * (1 - q * .35) + .3 * Math.sin(q * 12) * q, z0 - q * L];
      for (let j = 0; j < 170; j++) for (let i = 0; i < 2; i++) {
        const t = (j + i * .5) / 170, p = at(t), q = at(t + .008), w = .05 * (1 - t), dir = norm([q[0] - p[0], q[1] - p[1], q[2] - p[2]]), e1 = norm(cross(dir, [0, 1, 0])), e2 = cross(dir, e1), g = rand() * 6.283;
        b.push(p[0] + jit(w), p[1] + jit(w), Math.max(0, p[2]), Math.max(0, -p[2]), e1[0] * Math.cos(g) + e2[0] * Math.sin(g), e1[1] * Math.cos(g) + e2[1] * Math.sin(g), e1[2] * Math.cos(g) + e2[2] * Math.sin(g), L / 170 * 5.5, ...dir, STRAND + lerp(.42, .1, t), .33, .85, .16, t * t * 1.2);
      }
    }
  }
  // 턱수염
  for (let i = 0; i < 9; i++) { const f = lerp(-1, 1, i / 8), L = 2.4 - Math.abs(f) * .8; lock(t => [(f * .2 + f * .28 * t) * H, (-1.12 - .75 * Math.sin(t * 1.5)) * H, 1.45 * H - Math.abs(f) * .5 - L * t * 1.1], { strands: 14, seg: 9, len: L * 1.2, width: .16, hue: .36, tip: .33, metalTip: .7, sway: .5, thick: .17 }); }
  // 혀
  for (let j = 0; j < 60; j++) { const t = j / 59, w = .2 * (1 - t * .7); for (const q of [-1, 0, 1]) b.push(q * w * .62 * H, (-.52 - .2 * Math.sin(t * 2.6) + .5 * t * t) * H, (.4 + t * 1.75) * H, 0, q * .35, 1, 0, .17 * H * (1 - t * .5), 0, .1, 1, SCALE, .3, RED, .12, t * .1); }
  return b;
}

// 자개 사이로 비치는 검은 몸: 머리와 다리는 껍데기, 몸통은 실행할 때 관으로 만든다
export function buildDragonCore() {
  const at = (m, s, k) => ({ position: m.position.map(v => v * k), normal: m.normal, s: new Float32Array(m.position.length / 3).fill(s), index: m.index }), k = LEG;
  const legs = [[5.0, limb(true).skin], [19.0, limb(false).skin]].map(([s, f]) => at(mesh((x, y, z) => f(x, y, z) + .02, [-2.4 * k, -2.5 * k, -1.6 * k, 2.4 * k, .7 * k, 1.7 * k], .16), s, 1));
  return [
    at(mesh((x, y, z) => Math.min(smin(skull(x, y, z), jaw(x, y, z), .06), ear(x, y, z)) + .012, [-1.6, -1.6, -1.25, 1.6, 1.4, 2.4], .075), 0, H),
    at(mesh((x, y, z) => horn(x, y, z) + .008, [-1.8, .4, -3.55, 1.8, 3.1, .3], .075), 0, H), ...legs, ball(EYE, H, 1), ball(EYE, H, -1), ...teeth(), ...claws(),
  ];
}
const teeth = () => {
  const out = [], add = (x, y, z, l, up, lean, w) => { for (const side of [-1, 1]) out.push(cone(t => [side * x * H, (y + up * l * t) * H, (z + lean * l * t * t) * H], w * H, 0)); };
  add(.27, -.1, 2.0, .60, -1, -.42, .088); add(.43, -.24, 1.5, .36, -1, -.3, .07);
  for (let z = .58; z < 1.95; z += .135) add(lerp(.55, .33, (z - .58) / 1.37), -.36 + .16 * smooth(1.3, 1.95, z), z, .15, -1, 0, .045);
  add(.18, -.95, 1.5, .52, 1, -.4, .08); add(.29, -.9, 1.1, .3, 1, -.3, .062);
  for (let z = .35; z < 1.42; z += .13) add(lerp(.41, .24, (z - .35) / 1.05), lerp(-.60, -.97, (z - .35) / 1.05), z, .14, 1, 0, .042);
  return out;
};
const claws = () => [[5.0, true], [19.0, false]].flatMap(([s0, front]) => limb(front).claws.flatMap(([, q, e]) => [-1, 1].map(side => cone(v => [side * lerp(q[0], e[0], v), q[1] + (e[1] - q[1]) * v * v + .12 * Math.sin(v * 3.1), lerp(q[2], e[2], v)], .15 * LEG, s0))));
