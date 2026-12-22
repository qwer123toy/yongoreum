// 일월오봉도(日月五峯圖)를 자개 상감용 층 그림으로 그린다.
const W = 2400, H = 1200, HALF = W / 2;

const INK = '#07080d', GOLD = '#e8bf70';

const rgb = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));

const AZURE = [46, 104, 200], AZURE_DEEP = [30, 68, 160];
const TEAL = [30, 122, 132];
const MALACHITE = [58, 160, 108], MALACHITE_PALE = [124, 200, 146];
const JADE = mix(MALACHITE, MALACHITE_PALE, 0.2), OCHRE = [214, 170, 92];

// ── 도구 ────────────────────────────────────────────────────────────

function seeded(seed) {
  let a = seed | 0;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const range = (lo, hi) => lo + (hi - lo) * next();
  return { next, range, sway: (m) => range(-m, m), pick: (list) => list[Math.floor(next() * list.length)] };
}

function newCanvas(w, h) {
  if (typeof document === 'undefined') return new OffscreenCanvas(w, h);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas;
}

// GPU 캔버스는 가는 붓끝이 점점이 끊기고 첫 그림이 늦다. CPU 로 그리면 어느 기기에서나 같은 그림이 나온다
const context = (canvas) => canvas.getContext('2d', { willReadFrequently: true });

// 그림 한 장: 가상 좌표 그대로 그리도록 변환을 걸어 둔 캔버스
function sheet(scale, [x, y, w, h]) {
  const canvas = newCanvas(Math.round(w * scale), Math.round(h * scale)), g = context(canvas);
  const kx = canvas.width / w, ky = canvas.height / h;
  g.setTransform(kx, 0, 0, ky, -x * kx, -y * ky);
  return { canvas, g, x, y, w, h };
}

// 화면 밖으로 이어지는 땅은 잘린 자국 대신 어둠으로 스민다. from 은 완전히 사라지는 x, to 는 온전해지는 x
function feather(s, from, to) {
  const { g } = s, fade = g.createLinearGradient(from, 0, to, 0);
  fade.addColorStop(0, 'rgba(0,0,0,0)');
  fade.addColorStop(1, '#000');
  g.globalCompositeOperation = 'destination-in';
  g.fillStyle = fade;
  g.fillRect(s.x, s.y, s.w, s.h);
  g.globalCompositeOperation = 'source-over';
}

function flip(canvas) {
  const twin = newCanvas(canvas.width, canvas.height), g = context(twin);
  g.imageSmoothingEnabled = false;
  g.setTransform(-1, 0, 0, 1, canvas.width, 0);
  g.drawImage(canvas, 0, 0);
  return twin;
}

// 왼쪽 절반을 축에 대고 펼친다
function unfold(canvas) {
  const full = newCanvas(canvas.width * 2, canvas.height), g = context(full);
  g.imageSmoothingEnabled = false;
  g.drawImage(canvas, 0, 0);
  g.setTransform(-1, 0, 0, 1, full.width, 0);
  g.drawImage(canvas, 0, 0);
  return full;
}

// Math.hypot 은 넘침까지 살피느라 느리다
const dist = (dx, dy) => Math.sqrt(dx * dx + dy * dy);

function trace(g, P) {
  g.beginPath();
  g.moveTo(P[0][0], P[0][1]);
  for (let i = 1; i < P.length; i++) g.lineTo(P[i][0], P[i][1]);
}

// 꺾인 선의 모서리만 살짝 굴린다
function soften(V, cut, closed = false) {
  const n = V.length, out = closed ? [] : [V[0]];
  for (let i = closed ? 0 : 1; i < (closed ? n : n - 1); i++) {
    const [ax, ay] = V[(i + n - 1) % n], [bx, by] = V[i], [cx, cy] = V[(i + 1) % n];
    const ka = Math.min(cut / (dist(ax - bx, ay - by) || 1), 0.5);
    const kc = Math.min(cut / (dist(cx - bx, cy - by) || 1), 0.5);
    const px = bx + (ax - bx) * ka, py = by + (ay - by) * ka;
    const qx = bx + (cx - bx) * kc, qy = by + (cy - by) * kc;
    for (const t of [0, 0.35, 0.65, 1]) {
      const m = 1 - t;
      out.push([m * m * px + 2 * m * t * bx + t * t * qx, m * m * py + 2 * m * t * by + t * t * qy]);
    }
  }
  out.push(closed ? out[0] : V[n - 1]);
  return out;
}

function lengths(P) {
  const L = new Float32Array(P.length);
  for (let i = 1; i < P.length; i++) L[i] = L[i - 1] + dist(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
  return L;
}

// 점열을 진행 방향의 오른쪽으로 d 만큼 옮긴다
function shift(P, d) {
  const n = P.length;
  return P.map((p, i) => {
    const a = P[Math.max(i - 1, 0)], b = P[Math.min(i + 1, n - 1)];
    const dx = b[0] - a[0], dy = b[1] - a[1], l = dist(dx, dy) || 1;
    return [p[0] - (dy / l) * d, p[1] + (dx / l) * d];
  });
}

function part(P, t0, t1) {
  const L = lengths(P), end = L[L.length - 1], a = t0 * end, b = t1 * end, out = [];
  const at = (s) => {
    let i = 1;
    while (i < P.length - 1 && L[i] < s) i++;
    const k = (s - L[i - 1]) / (L[i] - L[i - 1] || 1);
    return [P[i - 1][0] + (P[i][0] - P[i - 1][0]) * k, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * k];
  };
  out.push(at(a));
  for (let i = 0; i < P.length; i++) if (L[i] > a && L[i] < b) out.push(P[i]);
  out.push(at(b));
  return out;
}

// 붓 획: 두 끝이 가늘어지는 띠를 현재 경로에 더한다
function stroke(g, P, w, head = 0.2, tail = 0.2, fade = 0.3) {
  const n = P.length, L = lengths(P), end = L[n - 1] || 1, back = [];
  for (let i = 0; i < n; i++) {
    const a = P[Math.max(i - 1, 0)], b = P[Math.min(i + 1, n - 1)];
    const dx = b[0] - a[0], dy = b[1] - a[1], l = dist(dx, dy) || 1, t = L[i] / end;
    const k = Math.min(1, head + (1 - head) * t / fade, tail + (1 - tail) * (1 - t) / fade) * w * 0.5;
    const nx = (-dy / l) * k, ny = (dx / l) * k;
    if (i) g.lineTo(P[i][0] + nx, P[i][1] + ny); else g.moveTo(P[i][0] + nx, P[i][1] + ny);
    back.push(P[i][0] - nx, P[i][1] - ny);
  }
  for (let i = back.length - 2; i >= 0; i -= 2) g.lineTo(back[i], back[i + 1]);
  g.closePath();
}

function strokes(g, color, list) {
  g.beginPath();
  for (const [P, w, head, tail, fade] of list) stroke(g, P, w, head, tail, fade);
  g.fillStyle = color;
  g.fill();
}

// 점열을 호의 길이로 읽는 축. 바위는 이 축을 따라 휘어 내려간다
function track(P) {
  const L = lengths(P), step = 6, A = [];
  for (let s = 0, i = 1; s <= L[L.length - 1]; s += step) {
    while (i < P.length - 1 && L[i] < s) i++;
    const k = (s - L[i - 1]) / (L[i] - L[i - 1] || 1), dx = P[i][0] - P[i - 1][0], dy = P[i][1] - P[i - 1][1], l = dist(dx, dy) || 1;
    A.push([P[i - 1][0] + dx * k, P[i - 1][1] + dy * k, dx / l, dy / l]);
  }
  return (u, v) => {
    const s = v / step, i = Math.max(0, Math.min(A.length - 1, Math.floor(s))), a = A[i], b = A[Math.min(i + 1, A.length - 1)];
    const f = i === A.length - 1 || s < 0 ? 0 : s - i, over = (s - i - f) * step;
    const tx = a[2] + (b[2] - a[2]) * f, ty = a[3] + (b[3] - a[3]) * f;
    return [a[0] + (b[0] - a[0]) * f + tx * over + ty * u, a[1] + (b[1] - a[1]) * f + ty * over - tx * u];
  };
}

// ── 바위 ────────────────────────────────────────────────────────────

// 어깨-정수리-어깨로 꺾이는 선. u 는 반폭, v 는 정수리에서 내려온 깊이(반폭 단위)
const CROWNS = [
  [[-1, 0.92], [-0.7, 0.42], [-0.14, 0], [0.34, 0.1], [0.94, 0.66]],
  [[-1, 0.66], [-0.84, 0.2], [-0.12, 0], [0.62, 0.16], [1, 0.8]],
  [[-1, 0.8], [-0.86, 0.3], [-0.34, 0], [0.26, 0.05], [0.7, 0.42], [1, 0.72]],
  [[-1, 1.04], [-0.74, 0.56], [-0.08, 0], [0.3, 0.12], [0.6, 0.52], [1, 0.9]],
  [[-1, 0.62], [-0.6, 0.12], [0.2, 0], [0.86, 0.2], [1, 0.6]],
];

// 바위 하나의 꺾인 아치를 그어 준다. k: 반폭 비율, top: 내려앉은 깊이, jog: 꺾여 안으로 들어서는 정도
// turn: 몸을 튼 정도(안쪽 아치가 쏠리는 쪽), waist: 어깨가 불거졌다가 목에서 잘록해지는 정도
function archer(r, { at, w, len, turn, splayL = 0.1, splayR = 0.1, waist = 0 }) {
  const face = r.next() < 0.5 ? -1 : 1;
  const crown = r.pick(CROWNS).map(([u, v]) => [u * face + r.sway(0.08), v + r.sway(0.07)]);
  if (face < 0) crown.reverse();
  const last = crown.length - 1;
  const hump = (d) => Math.exp(-d * d);
  const girth = [0, 1].map(() => {
    const out = waist * r.range(0.02, 0.18), pinch = waist * r.range(0.04, 0.3), neck = w * r.range(1.7, 2.6);
    return (v) => 1 + out * hump((v - w * 0.9) / (w * 0.5)) - pinch * hump((v - neck) / (w * 0.7));
  });
  return (k, top, rough = 1.2, jog = 0) => {
    const cut = 1 + Math.floor(r.next() * (last - 1));
    const leg = (side, splay, from) => {
      const kk = side > 0 ? k - jog : k, P = [], wide = girth[side > 0 ? 1 : 0];
      const add = (v) => P.push(at(side * (w * kk * wide(v) + splay * v * (0.5 + 0.5 * kk)) + turn * w * (1 - k) + r.sway(1.5) * rough, v));
      for (let v = from + r.range(18, 34); v < len; v += r.range(30, 46)) add(v);
      add(len);
      return P;
    };
    const left = leg(-1, splayL, top + crown[0][1] * w * k).reverse();
    const cap = crown.map(([u, v], i) => {
      const q = i > cut ? k - jog : k;
      return at((u * q + turn * (1 - k)) * w + r.sway(1.2) * rough, top + v * w * q + (i > cut ? jog * w : 0));
    });
    return soften([...left, ...cap, ...leg(1, splayR, top + crown[last][1] * w * k)], 2 + w * 0.03);
  };
}

// 먹선과 그 안쪽을 따라가는 금선을 모았다가 한 번에 긋는다
function contour(rim) {
  const ink = [[rim, 2.8, 0.3, 0.3, 0.3]], gold = [[shift(part(rim, 0.08, 0.92), 2.1), 1.3, 0.5, 0.5, 0.12]];
  return {
    mark(P, wide = 1.9) {
      ink.push([P, wide, 0.3, 0.3, 0.4]);
      gold.push([shift(P, wide * 0.8), 1.1, 0.5, 0.5, 0.2]);
    },
    draw(g) {
      strokes(g, INK, ink);
      strokes(g, GOLD, gold);
    },
  };
}

// 두건 안의 층 자국 [반폭 비율, 정수리 아래로 내려온 길이, 정수리를 넘어간 길이] (길이는 반폭 단위)
const STRATA = [[0.72, 2.5, 0.6], [0.86, 1.85, -0.2], [0.6, 2.3, -0.55]];

// 바위 한 덩이: 석청 두건이 아래로 석록에 풀리고, 안쪽에 평평한 석록 면이 있다. bare 면 두건만 있는 뒷바위
function rock(g, r, o) {
  const { at, w, len, ground, steps = 2, bare = false, turn = r.sway(0.36) } = o;
  const arch = archer(r, { ...o, turn }), rim = arch(1, 0, 0.6), unit = w / lengths(rim)[rim.length - 1], lines = contour(rim);
  trace(g, rim);
  g.fillStyle = ground;
  g.fill();

  const deep = Math.min(len * 0.82, w * 2.2 + 26), m = (0.5 - unit) * (1 - (deep * 1.06) / len);
  const hood = g.createLinearGradient(...at(0, 0), ...at(0, deep));
  hood.addColorStop(0, rgb(AZURE));
  hood.addColorStop(0.4, rgb(mix(AZURE, AZURE_DEEP, 0.6)));
  hood.addColorStop(0.68, rgb(TEAL, 0.9));
  hood.addColorStop(1, rgb(TEAL, 0));
  trace(g, part(rim, m, 1 - m));
  g.fillStyle = hood;
  g.fill();
  // 윤곽에서 안으로 번지는 바림
  for (const d of bare ? [0.34] : [0.46, 0.22]) strokes(g, rgb(AZURE_DEEP, 0.42), [[shift(rim, d * w * 0.5), d * w, 0, 0, 0.3]]);

  if (!bare) {
    const face = arch(r.range(0.36, 0.52), w * r.range(0.5, 0.72), 1);
    trace(g, face);
    g.fillStyle = ground;
    g.fill();
    lines.mark(part(face, 0.03, 0.97), 1.9);
    // 석록 면에 내리그은 주름
    if (w > 26 && r.next() < 0.34) {
      const side = r.next() < 0.5 ? -1 : 1, u = side * w * 0.16, v = w * r.range(0.86, 1.1);
      lines.mark(soften([at(u - side * 5, v), at(u + side * 3, v + w * 0.3), at(u + side * 5, v + w * r.range(1, 1.7))], 6), 2);
    }
  }
  // 층 자국은 몸을 튼 반대편, 켜가 두꺼운 쪽에 몰린다
  const thick = turn > 0 ? -1 : 1;
  STRATA.slice(0, steps).forEach(([k, below, over], i) => {
    const from = 0.5 + thick * below * r.range(0.72, 1.28) * unit, to = 0.5 - thick * (over + r.sway(0.3)) * unit;
    const arc = arch(k, w * (1 - k) * 0.9, 1.2, i ? 0 : 0.13);
    lines.mark(part(arc, Math.max(0.03, Math.min(from, to)), Math.min(0.97, Math.max(from, to))));
  });
  lines.draw(g);
}

// 비탈 켜: 하늘 쪽 모서리(sky, -1 왼쪽 · 1 오른쪽)에서 안으로 석청이 번지고, 모서리와 나란한 켜가 흐르다 끊긴다
function ledge(g, r, o) {
  const { w, ground, sky } = o;
  const arch = archer(r, { ...o, turn: r.sway(0.36), splayL: 0, splayR: 0 }), rim = arch(1, 0, 0.6), lines = contour(rim);
  trace(g, rim);
  g.fillStyle = ground;
  g.fill();
  // 석청은 끝머리를 감싸고 아래 모서리로 가늘게 빠진다
  const lit = (P, t) => (sky < 0 ? part(P, 0, t) : part(P, 1 - t, 1));
  for (const [k, c] of [[0.2, TEAL], [0.42, TEAL], [0.6, AZURE_DEEP], [0.74, AZURE]]) {
    trace(g, [...lit(rim, 0.6 + k * 0.2), ...lit(arch(k, w * (1 - k) * 0.62, 0.4), 0.54).reverse()]);
    g.fillStyle = rgb(c, 0.6);
    g.fill();
  }
  for (const [k, a, b] of [[0.72, 0.06, 0.62], [0.42, 0.02, 0.44], [0.06, 0.1, 0.4]]) {
    const line = arch(k, w * (1 - k) * 0.8), t0 = a * r.range(0.5, 2), t1 = b * r.range(0.8, 1.1);
    lines.mark(sky < 0 ? part(line, t0, t1) : part(line, 1 - t1, 1 - t0), k > 0.5 ? 2.2 : 1.7);
  }
  lines.draw(g);
}

// 큰 바위 뒤로 한두 켜 물러선 동생 바위까지 한 무리로 그린다
function cluster(g, r, o) {
  const dir = o.kinSide ?? (r.next() < 0.5 ? -1 : 1);
  for (let i = o.kin ?? 0; i > 0; i--) {
    const du = dir * o.w * (0.5 + 0.42 * i), dv = o.w * (0.34 + 0.3 * i) * r.range(0.8, 1.2);
    rock(g, r, { ...o, at: (u, v) => o.at(u + du, v + dv), w: o.w * 0.72, len: Math.max(40, (o.len - dv) * 0.8), steps: 1, bare: true });
  }
  rock(g, r, o);
}

// ── 봉우리 ──────────────────────────────────────────────────────────

// 능선: 정수리에서 dy 내려온 곳의 반폭. 정수리 가까이는 포물선, 멀리서는 k · dy^p
const reach = (e, dy) => e.k * Math.sqrt(dy * (dy + 60) ** (2 * e.p - 1));

function silhouette(d) {
  const P = [], n = 40;
  for (let i = -n; i <= n; i++) {
    const t = Math.abs(i) / n, dy = d.h * t * t;
    P.push([d.x + Math.sign(i) * reach(i < 0 ? d.left : d.right, dy), d.y + dy]);
  }
  return P;
}

// 정수리에서 갈라져 내려오는 경선(s = -1..1)
function meridian(d, s, dy0, len) {
  const e = s < 0 ? d.left : d.right, P = [];
  for (let dy = dy0, i = 0; i * 10 < len + 40; i++) {
    P.push([d.x + s * reach(e, dy), d.y + dy]);
    dy += 10 / dist(Math.abs(s) * (reach(e, dy + 1) - reach(e, dy)), 1);
  }
  return track(P);
}

function peak(g, r, d) {
  const edge = silhouette(d), tone = (y) => mix(mix(MALACHITE, MALACHITE_PALE, 0.42), MALACHITE, Math.min(1, (y - d.y) / 420));
  const skin = rgb(tone(d.y));
  trace(g, edge);
  g.fillStyle = skin;
  g.fill();
  for (const k of [34, 25, 16]) strokes(g, rgb(TEAL, 0.17), [[shift(edge, 44 - k / 2), k, 1, 1]]);

  const rocks = [];
  const add = (at, o) => {
    const y = at(0, 0)[1];
    rocks.push({ at, y: y - (o.behind ?? 0), ground: rgb(mix(tone(y), MALACHITE_PALE, r.range(0, 0.16))), ...o });
  };

  // 능선과 나란히 층층이 꺾여 내려가는 바깥 바위 두 줄. 안쪽 절반은 다음 바위에 가려 계단처럼 보인다
  for (const side of [-1, 1]) {
    const line = edge.filter((p) => side * (p[0] - d.x) >= 0);
    if (side < 0) line.reverse();
    const L = lengths(line), total = L[L.length - 1];
    for (const [inset, from, gap, behind] of [[23, 36, 54, 60], [58, 150, 92, 24]]) {
      for (let q = from * r.range(0.9, 1.15); q < total - 50; q += gap * r.range(0.7, 1.3)) {
        const w = r.range(16, 23), inner = shift(line, side * (inset + r.range(0, 8) + w)), t = q / total;
        add(track(part(inner, t, Math.min(1, t + 270 / total))), { w, len: r.range(150, 240), steps: 1, splayL: 0, splayR: 0, behind });
      }
    }
  }
  // 등뼈: 정중앙에 겹겹이 솟은 삿갓 바위. 둘에 하나씩은 자락이 길고 넓어 옆 바위까지 덮고, 다음 삿갓이 그 품에 들어앉는다
  for (let dy = 27, i = 0, order = 0; dy < d.h - 30; i++) {
    const broad = i % 3 === 2, wide = broad ? r.range(0.58, 0.72) : r.range(0.16, 0.32);
    order = Math.max(order + 1, dy + (broad ? 84 : 0));
    add(meridian(d, 0, dy, 40), {
      w: Math.min(38, 18 + dy * 0.1) * r.range(0.92, 1.1), len: broad ? 200 + dy * 0.24 : r.range(130, 170), splayL: wide, splayR: wide * r.range(0.88, 1.1), steps: 3, behind: dy - order,
    });
    dy += broad ? r.range(27, 33) : r.range(33, 45) + Math.min(24, dy * 0.06);
  }
  // 양 옆구리: 경선을 따라 선 기둥들. 높이가 서로 어긋나야 비늘무늬로 보이지 않는다
  for (const side of [-1, 1]) {
    for (const [s, from, gap] of [[0.32, 88, 88], [0.56, 196, 104]]) {
      for (let dy = from * r.range(0.9, 1.1); dy < d.h - 30; dy += gap * r.range(0.75, 1.3)) {
        const w = r.range(20, 34) * Math.min(1, 0.66 + dy / 600), out = r.range(0.1, 0.34), inn = r.range(0, 0.1);
        add(meridian(d, side * (s + r.sway(0.06)), dy, 200), {
          w, len: r.range(130, 190), kin: r.next() < 0.6 ? 1 : 0, kinSide: side,
          splayL: side < 0 ? out : inn, splayR: side < 0 ? inn : out,
        });
      }
    }
  }
  rocks.sort((a, b) => a.y - b.y);
  for (const o of rocks) cluster(g, r, o);

  // 능선의 석록 띠로 바깥을 덮고, 봉우리 밖은 한 번에 도려낸다(clip 은 CPU 래스터에서 몹시 느리다)
  trace(g, [...edge, ...shift(edge, 13).reverse()]);
  g.fillStyle = skin;
  g.fill();
  g.globalCompositeOperation = 'destination-in';
  trace(g, edge);
  g.fill();
  g.globalCompositeOperation = 'source-over';
  strokes(g, INK, [[edge, 5, 1, 1]]);
  strokes(g, GOLD, [[shift(edge, 3.4), 2, 1, 1]]);
}

// ── 앞산 ────────────────────────────────────────────────────────────

const column = (x, y, lean, len) => track([[x, y], [x + lean * 0.4, y + len * 0.5], [x + lean, y + len]]);
const slab = (x, y, deg, len) => {
  const a = (deg * Math.PI) / 180;
  return track([[x, y], [x + Math.sin(a) * len, y + Math.cos(a) * len]]);
};

// 산발치로 갈수록 황토가 비치는 석록
function earth(g) {
  const paint = g.createLinearGradient(0, 700, 0, 900);
  paint.addColorStop(0, rgb(JADE));
  paint.addColorStop(1, rgb(mix(JADE, OCHRE, 0.62)));
  return paint;
}

// 기둥 위에 얹힌 바위 네 가지. face 는 석록 면, shown 은 면의 윤곽을 긋는 구간, marks 는 층 자국과 주름
const BOULDERS = [
  // 기운 바위
  {
    rim: [
      [-0.98, -0.1], [-0.88, -0.6], [-0.52, -0.96], [-0.1, -0.92], [0.24, -0.62], [0.62, -0.2],
      [0.98, 0.26], [0.9, 0.66], [0.52, 0.98], [0.06, 0.8], [-0.42, 0.5], [-0.8, 0.26],
    ],
    face: [
      [-0.04, 0.66], [-0.34, 0.34], [-0.54, -0.04], [-0.56, -0.42], [-0.32, -0.6],
      [-0.06, -0.46], [0.2, -0.06], [0.52, 0.3], [0.64, 0.6], [0.44, 0.86],
    ],
    shown: [0.08, 0.78],
    marks: [
      [[-0.78, 0.02], [-0.76, -0.44], [-0.48, -0.78], [-0.2, -0.76]], [[-0.72, 0.18], [-0.54, 0.16], [-0.5, 0.3], [-0.26, 0.42]],
      [[0.24, -0.4], [0.5, -0.08], [0.74, 0.22], [0.72, 0.4]], [[0.12, 0.6], [-0.06, 0.36], [-0.2, 0.02]], [[0.36, 0.64], [0.2, 0.36]],
    ],
  },
  // 고리 바위
  {
    rim: [
      [-0.9, 0.22], [-0.96, -0.3], [-0.62, -0.82], [-0.04, -1], [0.52, -0.84], [0.92, -0.36],
      [0.94, 0.2], [0.68, 0.68], [0.18, 1], [-0.36, 0.92], [-0.72, 0.62],
    ],
    face: [[-0.42, 0.42], [-0.56, 0.04], [-0.42, -0.4], [-0.04, -0.62], [0.32, -0.42], [0.46, 0.02], [0.24, 0.44], [-0.12, 0.6]],
    shown: [0.04, 0.84],
    marks: [
      [[-0.74, 0.14], [-0.78, -0.26], [-0.5, -0.66], [-0.16, -0.8]], [[0.3, -0.72], [0.6, -0.46], [0.72, -0.12], [0.6, 0]],
      [[0.62, 0.22], [0.5, 0.54], [0.1, 0.8], [-0.3, 0.74], [-0.56, 0.5]], [[0.26, -0.12], [0.1, 0.14], [0.14, 0.34]],
    ],
  },
  // 갓바위
  {
    rim: [
      [-1, 0.36], [-0.88, -0.1], [-0.52, -0.6], [0.02, -0.9], [0.5, -0.72], [0.86, -0.3],
      [1, 0.22], [0.84, 0.58], [0.42, 0.84], [-0.06, 0.92], [-0.56, 0.96], [-0.9, 0.76],
    ],
    face: [
      [-0.62, 0.86], [-0.8, 0.5], [-0.56, 0], [-0.1, -0.38], [0.36, -0.36],
      [0.74, 0.02], [0.78, 0.26], [0.34, 0.2], [-0.06, 0.4], [-0.34, 0.78],
    ],
    shown: [0.06, 0.94],
    marks: [
      [[-0.74, -0.04], [-0.42, -0.46], [0.02, -0.68], [0.24, -0.62]], [[0.5, -0.5], [0.76, -0.22], [0.88, 0.1]],
      [[0.7, 0.42], [0.36, 0.4], [0.08, 0.56], [-0.1, 0.8]], [[0.56, 0.62], [0.3, 0.62], [0.16, 0.76]],
    ],
  },
  // 모난 바위
  {
    rim: [[-0.94, 0.06], [-0.7, -0.58], [-0.08, -0.96], [0.58, -0.8], [0.98, -0.18], [0.8, 0.42], [0.46, 0.92], [-0.24, 0.96], [-0.68, 0.6]],
    face: [[-0.1, 0.7], [-0.52, 0.34], [-0.5, -0.12], [-0.08, -0.48], [0.34, -0.38], [0.58, 0.04], [0.34, 0.5], [0.12, 0.86]],
    shown: [0.06, 0.76],
    marks: [
      [[-0.74, 0], [-0.54, -0.46], [-0.04, -0.74], [0.26, -0.7]], [[0.5, -0.56], [0.78, -0.18], [0.66, 0.16]],
      [[-0.56, 0.46], [-0.28, 0.72], [-0.06, 0.78]], [[0.3, -0.04], [0.1, 0.22], [0.16, 0.46]],
    ],
  },
];

// dir 이 -1 이면 좌우를 뒤집는다. 뒤집은 점열은 거꾸로 이어야 안쪽이 오른쪽에 남는다
function boulder(g, r, { form, x, y, rx, ry, tilt, dir }) {
  const c = Math.cos(tilt), s = Math.sin(tilt), at = (u, v) => [x + dir * (u * rx * c - v * ry * s), y + u * rx * s + v * ry * c];
  const place = (V, cut, closed) => {
    const P = soften(V.map(([u, v]) => at(u + r.sway(0.03), v + r.sway(0.03))), cut, closed);
    return dir < 0 ? P.reverse() : P;
  };
  const span = (P, a, b) => (dir < 0 ? part(P, 1 - b, 1 - a) : part(P, a, b));
  const { shown, marks, ...shape } = BOULDERS[form];
  const rim = place(shape.rim, 6, true), face = place(shape.face, 6, true), lines = contour(rim);
  const body = g.createLinearGradient(...at(-0.1, -1), ...at(0.1, 1));
  body.addColorStop(0, rgb(AZURE));
  body.addColorStop(0.34, rgb(AZURE_DEEP));
  body.addColorStop(0.58, rgb(TEAL));
  body.addColorStop(0.8, rgb(JADE));
  trace(g, rim);
  g.fillStyle = body;
  g.fill();
  for (const d of [16, 8]) strokes(g, rgb(AZURE_DEEP, 0.42), [[shift(span(rim, 0, 0.62), d / 2), d, 0, 0, 0.3]]);
  strokes(g, rgb(TEAL, 0.5), [[shift(span(rim, 0.56, 1), 4), 8, 0, 0, 0.3]]);
  trace(g, face);
  g.fillStyle = rgb(mix(JADE, MALACHITE_PALE, 0.16));
  g.fill();
  lines.mark(span(face, ...shown));
  for (const m of marks) lines.mark(place(m, 5, false));
  strokes(g, INK, [[rim, 3, 1, 1]]);
  lines.draw(g);
}

function ridge(g, r, list, ground = rgb(JADE)) {
  for (const o of list.map((o) => ({ order: o.y, ground, ...o })).sort((a, b) => a.order - b.order)) {
    if (o.rx) boulder(g, r, o);
    else if (o.sky) ledge(g, r, o);
    else cluster(g, r, { ...o, at: column(o.x, o.y, o.lean, o.len) });
  }
}

// 좌우로 짝지어 선 돌기둥. [중심에서의 거리, 정수리 높이, 반폭, 동생 바위 수, 발치 높이]. loose 만큼 짝을 흩뜨린다
function pillars(r, rows, sides, foot, loose = 1) {
  return rows.flatMap(([dx, y, w, kin, end = foot]) => (dx ? sides : [1]).map((side) => ({
    x: HALF + side * dx + r.sway(6 * loose), y: y + r.sway(9 * loose), w: w * r.range(0.86, 1.12), len: end - y,
    lean: side * r.range(-26, 34), splayL: r.range(-0.03, 0.14), splayR: r.range(-0.03, 0.14), waist: 1,
    // 축 위의 바위는 접었다 펴도 온전하도록 몸을 틀지 않는다
    turn: dx ? r.pick([-1, 1]) * r.range(0.26, 0.66) : 0.1,
    kin, kinSide: r.next() < 0.7 ? side : -side, steps: w > 30 ? 3 : 2,
  })));
}

// 뒤쪽 앞산의 왼쪽 절반: 폭포 양 기슭의 비탈 켜와 가운데 돌기둥 무리
function backRidge(g, r) {
  const ground = earth(g);
  g.fillStyle = ground;
  g.fillRect(-180, 790, HALF + 180, 170);
  // 시차로 밀려도 화면 끝이 비지 않도록 산줄기를 바깥으로 더 잇는다
  const far = seeded(82);
  ridge(g, far, pillars(far, [[1312, 566, 48, 1], [1248, 610, 46, 1], [1368, 648, 46, 1]], [-1], 960), ground);
  const list = pillars(r, [
    [0, 556, 46, 1], [64, 506, 30, 0], [118, 552, 40, 1], [178, 474, 34, 1], [234, 528, 28, 0], [280, 466, 44, 2], [346, 520, 32, 1], [398, 482, 38, 1],
    [34, 648, 30, 1], [94, 622, 44, 1], [162, 654, 31, 0], [208, 600, 41, 2], [286, 642, 30, 1], [334, 604, 42, 1], [402, 640, 34, 1], [456, 588, 36, 1],
    [816, 700, 46, 1, 960], [866, 806, 38, 1, 960], [930, 556, 40, 1, 960], [1002, 612, 44, 1, 960], [900, 676, 34, 1, 960], [1080, 654, 38, 1, 960], [966, 742, 40, 1, 960],
    [1160, 600, 44, 0, 960], [1140, 750, 42, 1, 960], [1236, 690, 44, 0, 960], [1300, 770, 44, 1, 960],
  ], [-1], 830);
  for (let i = 0; i < 7; i++) {
    list.push({ at: slab(330 + i * 18 + r.sway(16), 452 + i * 64 + r.sway(9), r.range(49, 53), 330), y: 472 + i * 64, w: r.range(33, 41), len: 320, sky: 1 });
  }
  for (let i = 0; i < 6; i++) {
    list.push({ at: slab(868 - i * 8 + r.sway(16), 474 + i * 68 + r.sway(9), -r.range(44, 49), 290), y: 488 + i * 68, w: r.range(33, 42), len: 280, sky: -1 });
  }
  ridge(g, r, list, ground);
}

// 가장 앞의 낮은 산: 기둥 무리와 얹힌 바위 여섯
function frontRidge(g, r) {
  const list = pillars(r, [
    [0, 612, 44, 1], [26, 744, 34, 1], [94, 716, 27, 0], [142, 750, 42, 2], [208, 706, 30, 1], [264, 740, 38, 1],
    [330, 700, 28, 0], [374, 744, 44, 2], [446, 714, 30, 1], [498, 756, 36, 1], [548, 790, 27, 0],
    [62, 814, 28, 1], [114, 796, 36, 1], [178, 824, 26, 0], [230, 790, 34, 1], [294, 820, 30, 1],
    [346, 794, 38, 1], [412, 822, 26, 0], [462, 796, 34, 1], [520, 832, 28, 1],
  ], [-1, 1], 950, 2);
  for (const [form, dir, dx, y, rx, ry, tilt, order] of [
    [0, 1, -250, 642, 84, 62, 0.16, 676], [0, -1, 268, 652, 78, 60, 0.02, 684], [1, 1, -92, 688, 50, 62, 0.2, 724],
    [3, -1, 124, 676, 60, 50, 0.1, 716], [2, 1, -430, 698, 82, 50, -0.1, 712], [2, -1, 424, 706, 78, 52, -0.16, 718],
  ]) list.push({ form, dir, x: HALF + dx, y, rx, ry, tilt, order });
  ridge(g, r, list, earth(g));
}

// ── 폭포 ────────────────────────────────────────────────────────────

const bezier = ([a, b, c, d], n) => Array.from({ length: n + 1 }, (_, i) => {
  const t = i / n, m = 1 - t;
  return [0, 1].map((k) => m * m * m * a[k] + 3 * m * m * t * b[k] + 3 * m * t * t * c[k] + t * t * t * d[k]);
});

// 두 번 꺾여 내린 뒤 길게 떨어진다. 토막마다 [왼쪽 물가, 오른쪽 물가]
const FALL = [
  [[[618, 458], [604, 460], [596, 480], [594, 528]], [[676, 440], [656, 444], [640, 470], [634, 534]]],
  [[[588, 526], [616, 526], [638, 552], [646, 602]], [[650, 514], [676, 520], [690, 548], [694, 598]]],
  [[[638, 592], [600, 598], [580, 644], [576, 716]], [[702, 578], [684, 606], [672, 652], [668, 720]]],
  [[[576, 716], [574, 780], [572, 840], [570, 910]], [[668, 720], [668, 780], [670, 840], [672, 910]]],
];
const STRIPES = [[0, 0.25, 0], [0.25, 0.37, 1], [0.37, 0.54, 0], [0.54, 0.66, 1], [0.66, 1, 0]];

function fall(g, r) {
  const runs = [[FALL[0]], [FALL[1]], [FALL[2], FALL[3]]];
  for (const run of runs) {
    const L = run.flatMap((s, i) => bezier(s[0], 14).slice(i ? 1 : 0)), R = run.flatMap((s, i) => bezier(s[1], 14).slice(i ? 1 : 0));
    const roll = (i) => 9 * Math.max(0, 1 - i / 7) ** 2;
    const line = (u) => L.map((p, i) => [p[0] + (R[i][0] - p[0]) * u, p[1] + (R[i][1] - p[1]) * u - roll(i) * 4 * u * (1 - u)]);
    const lip = Array.from({ length: 9 }, (_, i) => line(i / 8)[0]);
    trace(g, [...L.slice().reverse(), ...lip, ...R]);
    g.fillStyle = INK;
    g.fill();
    for (const [a, b, blue] of STRIPES) {
      const A = line(a), B = line(b).reverse();
      trace(g, [...A, ...B, line((a + b) / 2)[0]]);
      g.fillStyle = blue ? rgb(AZURE) : '#efeadb';
      g.fill();
    }
    const thin = [];
    for (const [a, b, blue] of STRIPES) {
      if (blue) continue;
      for (let u = a + 0.05; u < b - 0.03; u += r.range(0.035, 0.06)) thin.push([part(line(u), r.range(0, 0.35), r.range(0.6, 1)), 0.9, 0, 0]);
    }
    strokes(g, 'rgba(120,150,170,0.55)', thin);
    strokes(g, INK, [...STRIPES.slice(1).map(([a]) => [line(a), 1.5, 0.4, 1]), [L, 2.6, 1, 1], [R, 2.6, 1, 1], [lip, 2.4, 1, 1]]);
  }
}

// 흐름 좌표: 세로줄마다 물줄기를 따라 내려가며 첫 물마루에서 흘러온 길이를 적는다. 아래 토막의 물마루가 위 토막의 발치를 덮는다
function fallFlow({ canvas, g, x: left, y: top, w: wide, h: high }) {
  const { width: w, height: h } = canvas, image = new ImageData(w, h), out = new Uint32Array(image.data.buffer).fill(0xff000000);
  const n = 24, LIP = 12;
  let total = LIP;
  const runs = FALL.map((banks, i) => {
    const [L, R] = banks.map((b) => bezier(b, n)), S = lengths(L.map(([x, y], j) => [(x + R[j][0]) / 2, (y + R[j][1]) / 2]));
    const run = { L, R, S, base: total, lip: i < 3 ? LIP : 0 };
    total += S[n];
    return run;
  });
  for (let px = 0; px < w; px++) {
    const x = left + ((px + 0.5) * wide) / w;
    let row = 0;
    for (const { L, R, S, base, lip } of runs) {
      let y0 = 0, v0 = 0;
      for (let i = -1; i <= n; i++) {
        const [ax, ay] = L[Math.max(i, 0)], [bx, by] = R[Math.max(i, 0)], up = i < 0 ? lip : 0;
        const u = Math.max(-0.2, Math.min(1.2, (x - ax) / (bx - ax)));
        const y1 = ((ay + (by - ay) * u - up - top) * h) / high, v1 = base + S[Math.max(i, 0)] - up;
        if (i < 0) row = Math.max(0, Math.round(y1));
        for (; row < Math.min(h, y1); row++) out[row * w + px] = 0xff000000 | (Math.round((255 * (v0 + ((v1 - v0) * (row - y0)) / (y1 - y0))) / total) * 0x010101);
        y0 = y1;
        v0 = v1;
      }
    }
    for (; row < h; row++) out[row * w + px] = 0xffffffff;
  }
  g.putImageData(image, 0, 0);
}

// ── 물결 ────────────────────────────────────────────────────────────

const SEA_PALE = [122, 204, 178], SEA = [66, 160, 152], SEA_DEEP = [40, 126, 132];
const FOAM = '#f4eee0';

const swellAt = (y, amp, u) => y + (amp * (1 - Math.cos(Math.PI * u))) / 2;

// 물결 산 하나: 굵은 띠와 실선 다발이 번갈아, 안으로 갈수록 좁아지는 호로 겹친다
function swell(g, r, { x, y, half, amp, floor, covered }) {
  const twist = (r.next() < 0.5 ? -1 : 1) * r.range(0.16, 0.32), deepest = amp * 1.9;
  // 다음 줄이 덮는 물결은 깊은 호일수록 짧게 그어도 된다
  const curve = (d) => {
    const P = [], k = 1 + 0.42 * (d / deepest), span = covered ? Math.min(1, 1.1 - 0.95 * (d / deepest)) : 1, n = Math.ceil(14 * span);
    for (let i = -n; i <= n; i++) {
      const u = (i / n) * span;
      P.push([x + u * half, y + d * (1 + twist * u) + (amp * (1 - Math.cos(Math.PI * Math.min(1, Math.abs(u) * k)))) / 2]);
    }
    return P;
  };
  const top = curve(0);
  trace(g, [...top, [x + half, floor], [x - half, floor]]);
  g.fillStyle = rgb(SEA_DEEP);
  g.fill();

  const ink = [], bands = [];
  for (let d = 0, j = 0; d < deepest; j++) {
    const band = (j ? 7.6 : 12) * r.range(0.9, 1.15), lines = j ? r.pick([3, 4]) : 4, pitch = 3.7;
    bands.push([curve(d), curve(d + band), j]);
    for (let i = 0; i < lines; i++) ink.push([curve(d + band + i * pitch), 1.35, 0.8, 0.8]);
    d += band + lines * pitch;
    ink.push([curve(d), 2.8, 0.7, 0.7]);
  }
  for (const [a, b, j] of bands) {
    trace(g, [...a, ...b.reverse()]);
    g.fillStyle = rgb(j === 0 ? SEA_PALE : mix(SEA_PALE, SEA, Math.min(1, 0.15 + 0.22 * j)));
    g.fill();
  }
  strokes(g, INK, [...ink, [top, 4.4, 1, 1]]);
  strokes(g, GOLD, [[shift(top, 3), 1.3, 0.6, 0.6]]);
}

// 포말 손가락: [끝 방울, …, 뿌리] (키 = 1, 왼쪽으로 말린다)
const FINGERS = [
  [[-0.48, -0.93], [-0.38, -1], [-0.21, -0.96], [-0.08, -0.84], [0.03, -0.66], [0.07, -0.46], [0.05, -0.26], [0, 0]],
  [[-0.35, -0.72], [-0.25, -0.77], [-0.12, -0.7], [-0.035, -0.55], [-0.02, -0.4], [-0.04, -0.12]],
  [[-0.27, -0.6], [-0.17, -0.63], [-0.09, -0.53], [-0.07, -0.36], [-0.08, -0.1]],
  [[-0.31, -0.47], [-0.22, -0.5], [-0.14, -0.41], [-0.12, -0.26], [-0.14, -0.08]],
  [[-0.37, -0.34], [-0.28, -0.38], [-0.2, -0.3], [-0.18, -0.18], [-0.22, -0.05]],
];
const BUMPS = [[-0.01, -0.79, 0.085], [0.085, -0.61, 0.105], [0.1, -0.42, 0.095], [0.07, -0.22, 0.1], [0.02, -0.05, 0.15]];

function plume(g, r, x, y, size, dir) {
  const at = ([u, v]) => [x - u * size * dir, y + v * size];
  const curl = FINGERS.map((F) => {
    const k = r.range(0.93, 1.07), dx = r.sway(0.02), dy = r.sway(0.02);
    return soften(F.map(([u, v], i) => at(i < 3 ? [u * k + dx, v + dy] : [u, v])), size * 0.09);
  });
  const bumps = BUMPS.map(([u, v, q]) => [...at([u + r.sway(0.012), v + r.sway(0.012)]), q * size * r.range(0.92, 1.1)]);
  const drops = [[-0.58, -0.82], [-0.5, -0.64], [-0.46, -0.5], [-0.3, -1.1], [0.14, -0.92]].filter(() => r.next() < 0.72)
    .map(([u, v]) => [...at([u + r.sway(0.05), v + r.sway(0.06)]), size * r.range(0.026, 0.036)]);
  const thick = size * 0.072;

  const discs = (list, grow) => {
    g.beginPath();
    for (const [cx, cy, q] of list) {
      g.moveTo(cx + q + grow, cy);
      g.arc(cx, cy, q + grow, 0, 7);
    }
    g.fill();
  };
  const finger = (P, i, grow) => {
    g.beginPath();
    stroke(g, P, thick * (i ? 1.05 : 1.2) + grow * 2, 0.95, i ? 0.5 : 1, 0.4);
    g.fill();
    discs([[...P[0], thick * 0.58]], grow);
  };

  g.fillStyle = INK;
  discs(bumps, 1.5);
  discs(drops, 1.1);
  curl.forEach((P, i) => finger(P, i, 1.5));

  // 소용돌이: 조개껍데기처럼 겹친 호
  const [wx, wy] = at([-0.31, -0.17]), R = size * 0.2;
  discs([[wx, wy, R]], 1.5);
  g.fillStyle = '#9fcdc4';
  discs([[wx, wy, R]], 0);
  g.lineCap = 'round';
  for (const [color, width] of [[INK, 0.045], [FOAM, 0.026]]) {
    g.beginPath();
    for (let i = 0; i < 5; i++) {
      const cy = wy + R * (0.08 * i - 0.5), q = R * (0.28 + 0.18 * i);
      g.moveTo(wx + Math.cos(0.4) * q, cy + Math.sin(0.4) * q);
      g.arc(wx, cy, q, 0.4, Math.PI - 0.4);
    }
    g.strokeStyle = color;
    g.lineWidth = size * width;
    g.stroke();
  }

  g.fillStyle = FOAM;
  discs(bumps, 0);
  discs(drops, 0);
  for (let i = curl.length - 1; i >= 0; i--) {
    g.fillStyle = INK;
    finger(curl[i], i, 1.2);
    g.fillStyle = FOAM;
    finger(curl[i], i, 0);
  }
  g.fillStyle = FOAM;
  discs(bumps, 0);
}

// 물마루를 타고 앉은 포말 무더기: 가운데가 높고 양 끝이 잦아든다
function spray(g, r, x, y, amp, half, dir) {
  const crest = (dx) => swellAt(y, amp, dx / half) + 6;
  for (const [dx, size] of [[-78, 40], [80, 42], [-52, 58], [54, 60], [-20, 78], [24, 72], [2, 50]]) plume(g, r, x + dx, crest(dx), size, dir);
}

// 한 주기(1200)만 그려 두 번 이어 붙인다. rows: 뒤에서 앞으로 놓이는 물결 산의 줄
const PERIOD = 1200;

function sea(g, r, { rows, half, amp, floor, crest, eyes }) {
  const n = Math.round(PERIOD / (half * 2));
  const wrapped = (x, pad, draw) => {
    for (const dx of [-PERIOD, 0, PERIOD]) if (x + dx > -pad - 30 && x + dx < PERIOD + pad + 30) draw(x + dx);
  };
  rows.forEach((y, row) => {
    const off = row % 2 ? half : 0;
    if (row === 0 && crest) {
      const m = 27;
      for (let i = 0; i < m; i++) {
        const x = ((i + 0.5 + r.sway(0.14)) / m) * PERIOD, u = ((((x - off) / half + 1) % 2) + 2) % 2 - 1;
        const base = swellAt(y, amp, u) + 5, size = r.range(62, 88), dir = x < 620 ? -1 : 1, seed = r.next() * 1e9;
        wrapped(x, 80, (px) => plume(g, seeded(seed), px, base, size, dir));
      }
    }
    for (let i = 0; i < n; i++) {
      const seed = r.next() * 1e9;
      wrapped(off + i * half * 2, half, (px) => swell(g, seeded(seed), { x: px, y, half, amp, floor, covered: row < rows.length - 1 }));
    }
    // 다음 줄 물마루 뒤에서 솟는 포말 무더기
    if (eyes && row === 0) {
      for (let i = 0; i < n; i += 2) {
        const x = half + i * half * 2, seed = r.next() * 1e9;
        wrapped(x, 110, (px) => spray(g, seeded(seed), px, rows[1], amp, half, x < 620 ? -1 : 1));
      }
    }
  });
}

// ── 소나무 ──────────────────────────────────────────────────────────

const VERMILION = [226, 72, 48], RUST = [74, 16, 18];
const PINE = [40, 116, 80], PINE_DEEP = [16, 62, 52], PINE_PALE = [104, 178, 124];

// 줄기: 용비늘 껍질을 두른 붉은 몸
function trunk(g, r, V, w0, w1) {
  const P = soften(V, 60), L = lengths(P), end = L[L.length - 1], phase = r.range(0, 6);
  const wide = (t) => (w0 + (w1 - w0) * t ** 0.8) * (1 + 0.05 * Math.sin(t * 17 + phase) + 0.035 * Math.sin(t * 41 + phase)) + w0 * 0.36 * Math.max(0, 1 - t / 0.12);
  const side = (k) => P.map((p, i) => {
    const a = P[Math.max(i - 1, 0)], b = P[Math.min(i + 1, P.length - 1)], l = dist(b[0] - a[0], b[1] - a[1]) || 1;
    const q = (wide(L[i] / end) / 2) * k;
    return [p[0] - ((b[1] - a[1]) / l) * q, p[1] + ((b[0] - a[0]) / l) * q];
  });
  const strip = (a, b, color) => {
    trace(g, [...side(a), ...side(b).reverse()]);
    g.fillStyle = color;
    g.fill();
  };
  trace(g, [...side(-1), ...side(1).reverse()]);
  g.lineJoin = 'round';
  g.lineWidth = 5;
  g.strokeStyle = INK;
  g.stroke();
  strip(-1, 1, rgb(VERMILION));
  strip(-1, -0.45, 'rgba(255,170,96,0.26)');
  strip(0.4, 1, 'rgba(122,16,24,0.3)');

  const at = track(P);
  g.beginPath();
  for (let s = 12, row = 0; s < end - 8; s += r.range(9, 12.5), row++) {
    const w = wide(s / end) / 2, n = Math.max(1, Math.round(w / 7));
    for (let i = 0; i < n; i++) {
      const u = ((i + (row % 2 ? 0.75 : 0.25)) / n * 2 - 1) * w * 0.86 + r.sway(1.4), q = (w / n) * r.range(0.62, 0.86), v = s + r.sway(1.6);
      const [ax, ay] = at(u - q, v), [bx, by] = at(u, v + r.range(7, 10)), [cx, cy] = at(u + q, v);
      g.moveTo(ax, ay);
      g.quadraticCurveTo(bx, by, cx, cy);
    }
  }
  g.lineWidth = 1.5;
  g.strokeStyle = rgb(RUST);
  g.stroke();
  // 겹겹이 패인 옹이
  for (const t of [0.2, 0.36, 0.52]) {
    const s = end * (t + r.sway(0.04)), w = wide(s / end) / 2, u = r.sway(w * 0.4), long = w * r.range(0.66, 1.04);
    const hollow = (k) => soften([[-1, 0], [-0.5, 0.46], [0.4, 0.42], [1, 0.04], [0.5, -0.4], [-0.46, -0.44]].map(([a, b]) => at(u + b * w * k * 0.8, s + a * long * k)), 9, true);
    for (const [k, color] of [[1, rgb(RUST, 0.62)], [0.76, rgb(mix(VERMILION, RUST, 0.22))], [0.5, rgb(RUST, 0.5)], [0.26, rgb(RUST, 0.8)]]) {
      trace(g, hollow(k));
      g.fillStyle = color;
      g.fill();
    }
  }
  for (let s = 24; s < end - 20; s += r.range(24, 50)) {
    const w = wide(s / end) / 2, u = (r.next() < 0.5 ? -1 : 1) * w;
    moss(g, r, at(u, s), r.range(4.8, 7.4));
    if (r.next() < 0.4) moss(g, r, at(u * 1.02, s + 13), r.range(3.6, 4.6));
  }
}

// 태점: 흰 점을 두른 옥빛 이끼
function moss(g, r, [x, y], q) {
  const a = r.range(0, 3), b = r.range(0.8, 1);
  const disc = (k, color) => {
    g.beginPath();
    g.ellipse(x, y, q * k, q * k * b, a, 0, 7);
    g.fillStyle = color;
    g.fill();
  };
  disc(1.3, INK);
  disc(1.06, '#a4d6b2');
  disc(0.56, '#6c9c6a');
  g.beginPath();
  for (let i = 0; i < 13; i++) {
    const t = (i / 13) * Math.PI * 2, c = Math.cos(t) * q * 1.04, s = Math.sin(t) * q * 1.04 * b;
    const px = x + c * Math.cos(a) - s * Math.sin(a), py = y + c * Math.sin(a) + s * Math.cos(a);
    g.moveTo(px + q * 0.1, py);
    g.arc(px, py, q * 0.1, 0, 7);
  }
  g.fillStyle = '#f4f1e4';
  g.fill();
}

function drawLimbs(g, limbs) {
  strokes(g, INK, limbs.map(([P, w, head, tail, fade]) => [P, w + 2.8, head, tail, fade]));
  strokes(g, rgb(VERMILION), limbs);
}

// 산호처럼 갈라지며 위로 휘는 가지
function antler(r, x, y, a, len, w, depth, limbs, tips, head = 1) {
  const e = Math.atan2(Math.sin(a) - 0.4, Math.cos(a)) + r.sway(0.3), b = a + r.sway(0.2);
  const mx = x + Math.cos(b) * len * 0.52, my = y + Math.sin(b) * len * 0.52, ex = mx + Math.cos(e) * len * 0.52, ey = my + Math.sin(e) * len * 0.52;
  limbs.push([soften([[x, y], [mx, my], [ex, ey]], len * 0.3), w, head, 0.66, 0.5]);
  if (!depth) {
    tips.push([ex, ey, e]);
    return;
  }
  const fork = r.range(0.5, 0.85), swing = r.sway(0.2);
  antler(r, ex, ey, a - fork + swing, len * r.range(0.5, 0.74), w * 0.68, depth - 1, limbs, tips);
  antler(r, ex, ey, a + fork + swing, len * r.range(0.5, 0.74), w * 0.68, depth - 1, limbs, tips);
  if (depth > 1) {
    const turn = r.next() < 0.5 ? -1 : 1;
    antler(r, mx, my, a + turn * r.range(0.9, 1.2), len * r.range(0.56, 0.76), w * 0.6, 1, limbs, tips);
  }
}

// 가지가 솔잎 뭉치로 들어서는 자리
const rootOf = ([x, y, q, a]) => [x - Math.cos(a) * q * 1.24, y - Math.sin(a) * q * 0.92];

// 솔잎 뭉치: 둥근 구름꼴 안에 잔가지가 뿌리에서 부챗살로 퍼지고, a 방향에서 들어온 가지가 그 위로 갈라진다
function needles(g, r, [x, y, q, a]) {
  const rx = q * 1.26, ry = q * 0.88, n = 9, lobes = [[x, y, rx * 0.7, ry * 0.68]];
  for (let i = 0; i < n; i++) {
    const t = ((i + r.sway(0.24)) / n) * Math.PI * 2, k = r.range(0.32, 0.46);
    lobes.push([x + Math.cos(t) * rx * 0.62, y + Math.sin(t) * ry * 0.58, q * k, q * k * 0.9]);
  }
  const blob = (grow, color) => {
    g.beginPath();
    for (const [cx, cy, a, b] of lobes) {
      g.moveTo(cx + a + grow, cy);
      g.ellipse(cx, cy, a + grow, b + grow, 0, 0, 7);
    }
    g.fillStyle = color;
    g.fill();
  };
  // 뒤 뭉치 위에 드리우는 그늘
  g.globalCompositeOperation = 'source-atop';
  blob(12, 'rgba(4,20,18,0.26)');
  blob(6, 'rgba(4,20,18,0.34)');
  g.globalCompositeOperation = 'source-over';
  const [bx, by] = rootOf([x, y, q, a]);
  const shade = g.createRadialGradient(x, y - ry * 0.3, q * 0.1, x, y, q * 1.2);
  shade.addColorStop(0, rgb(mix(PINE, PINE_PALE, 0.2)));
  shade.addColorStop(0.6, rgb(PINE));
  shade.addColorStop(1, rgb(mix(PINE, PINE_DEEP, 0.7)));
  blob(1.7, INK);
  blob(0, shade);

  const dark = [], pale = [];
  for (let py = y - ry, row = 0; py < y + ry; py += 11.5, row++) {
    for (let px = x - rx + (row % 2 ? 6.5 : 0); px < x + rx; px += 13) {
      const sx = px + r.sway(4), sy = py + r.sway(4), t = Math.atan2(sy - by + 10, sx - bx) * 0.7 + a * 0.3 + r.sway(0.4), k = r.range(0.8, 1.2);
      if (!lobes.some(([cx, cy, a, b]) => ((sx - cx) / (a - 5)) ** 2 + ((sy - cy) / (b - 5)) ** 2 < 1)) continue;
      dark.push([sx, sy, Math.cos(t) * k, Math.sin(t) * k]);
      if (sy < y + ry * 0.2 && r.next() < 0.6) pale.push([sx - 1.2, sy - 1.4, Math.cos(t) * k, Math.sin(t) * k]);
    }
  }
  for (const [list, width, color] of [[dark, 1.3, 'rgb(8,38,32)'], [pale, 0.8, rgb(PINE_PALE, 0.6)]]) {
    g.beginPath();
    for (const [sx, sy, c, s] of list) {
      g.moveTo(sx - c * 7, sy - s * 7);
      g.lineTo(sx + c * 8, sy + s * 8);
      for (const [t, l] of [[-6, 6], [-2, 6.4], [2, 5.4]]) {
        const bx = sx + c * t, by = sy + s * t;
        g.moveTo(bx + (c * 0.8 - s * 0.62) * l, by + (s * 0.8 + c * 0.62) * l);
        g.lineTo(bx, by);
        g.lineTo(bx + (c * 0.8 + s * 0.62) * l, by + (s * 0.8 - c * 0.62) * l);
      }
    }
    g.lineWidth = width;
    g.strokeStyle = color;
    g.stroke();
  }

  const limbs = [], tips = [];
  antler(r, bx, by, a + r.sway(0.1), q * 0.66, q * 0.25, 2, limbs, tips);
  drawLimbs(g, limbs);
  // 곁가지와 만나는 이음매
  g.beginPath();
  g.arc(bx, by, q * 0.118, 0, 7);
  g.fillStyle = rgb(VERMILION);
  g.fill();
  g.fillStyle = '#a9dcb8';
  g.beginPath();
  for (const [tx, ty, ta] of tips) {
    for (const k of [-0.75, 0.75]) {
      const lx = tx + Math.cos(ta + k) * 5.6, ly = ty + Math.sin(ta + k) * 5.6;
      g.moveTo(lx, ly);
      g.ellipse(lx, ly, 3.8, 2, ta + k, 0, 7);
    }
  }
  g.fill();
  for (const [k, u, size] of [[0.42, 0.13, 4.8], [0.58, -0.13, 3.9]]) {
    moss(g, r, [bx + (Math.cos(a) * k - Math.sin(a) * u) * q, by + (Math.sin(a) * k + Math.cos(a) * u) * q], size);
  }
}

const TRUNKS = [
  { V: [[204, 1130], [198, 1040], [168, 920], [178, 800], [152, 690], [112, 580], [122, 470], [156, 370], [136, 260], [126, 180]], w0: 52, w1: 25 },
  { V: [[250, 1130], [276, 1040], [330, 920], [352, 800], [320, 690], [306, 570], [346, 460], [332, 360], [300, 270], [298, 190]], w0: 56, w1: 25 },
];
// 줄기에서 뻗은 굵은 가지 [점열, 굵기]
const LIMBS = [
  [[[338, 474], [380, 432], [430, 416], [474, 430], [520, 396], [556, 350]], 22],
  [[[314, 640], [362, 604], [408, 566], [458, 548], [516, 516], [570, 508], [606, 478], [634, 430]], 23],
  [[[146, 404], [116, 412], [88, 388], [64, 340]], 19],
  [[[116, 590], [78, 606], [46, 584], [14, 536]], 19],
  [[[122, 484], [166, 490], [200, 462], [226, 424], [246, 340]], 17],
  [[[318, 694], [272, 678], [240, 640], [214, 606]], 18],
];
// 솔잎 뭉치 [x, y, 크기, 가지가 뻗는 방향]. 아래 뭉치가 위 뭉치를 기왓장처럼 덮는다
const BACK_CLUSTERS = [
  [206, 200, 62, -1.2], [28, 256, 64, -2.2], [212, 266, 64, -1.7], [398, 262, 62, -0.9], [140, 336, 66, -2], [-34, 372, 66, -2.4], [262, 394, 66, -1.4], [410, 398, 62, -0.7],
  [618, 360, 54, -0.9], [82, 420, 62, -2.1], [30, 466, 66, -2.3], [196, 480, 68, -1.6], [456, 472, 60, -0.6], [330, 544, 66, -1], [160, 556, 62, -1.5], [44, 596, 68, -2.2], [178, 622, 64, -1.8], [392, 616, 56, -0.6],
];
const FRONT_CLUSTERS = [
  [116, 154, 70, -1.7], [298, 184, 76, -1.5], [56, 326, 72, -2], [250, 316, 66, -1.7], [376, 336, 70, -1.1], [484, 308, 65, -1.4], [574, 334, 62, -1.2], [138, 422, 70, -1.8], [322, 446, 68, -1.3],
  [6, 528, 70, -2.3], [538, 420, 66, -1.1], [244, 550, 70, -1.5], [632, 440, 56, -0.8], [112, 636, 72, -1.9], [284, 648, 70, -1.95], [402, 526, 64, -0.8],
];

// 점열을 gap 간격의 점으로 늘어놓는다
function beads(P, gap) {
  const at = track(P), end = lengths(P)[P.length - 1];
  return Array.from({ length: Math.floor(end / gap) }, (_, i) => at(0, (i + 0.5) * gap));
}

// 뭉치마다 가장 가까운 줄기나 굵은 가지에서 곁가지를 끌어온다. 위로 뻗는 쪽을 먼저 고른다
function twig(r, cluster, bones) {
  const [bx, by] = rootOf(cluster), far = ([x, y]) => dist(x - bx, (y - by) * (y < by ? 2.4 : 1));
  const [sx, sy] = bones.reduce((a, b) => (far(b) < far(a) ? b : a)), dx = bx - sx, dy = by - sy, l = dist(dx, dy) || 1;
  const bend = Math.min(12, l * 0.16) * (r.next() < 0.5 ? -1 : 1);
  const V = [[sx, sy], ...[0.34, 0.7].map((t, i) => [sx + dx * t - (dy / l) * (i ? -bend : bend), sy + dy * t + (dx / l) * (i ? -bend : bend)]), [bx, by]];
  return [soften(V, 14), cluster[2] * 0.27, 1, 0.9, 0.8];
}

function pineBack(g, r) {
  const boughs = LIMBS.map(([V, w]) => [soften(V.map(([x, y]) => [x + r.sway(4), y + r.sway(4)]), 14), w, 1, 0.62, 0.9]);
  const bones = [...boughs.map(([P]) => P), ...TRUNKS.map(({ V }) => V)].flatMap((P) => beads(P, 12));
  drawLimbs(g, BACK_CLUSTERS.map((c) => twig(r, c, bones)));
  for (const c of BACK_CLUSTERS) needles(g, r, c);
  drawLimbs(g, [...FRONT_CLUSTERS.map((c) => twig(r, c, bones)), ...boughs]);
  for (const [P, w] of boughs) for (const [x, y] of beads(P, 34)) moss(g, r, [x + r.sway(4), y + (r.next() < 0.5 ? -1 : 1) * w * 0.44], r.range(4, 6));
  for (const t of TRUNKS) trunk(g, r, t.V, t.w0, t.w1);
  // 밑동을 붙드는 앞바위
  ridge(g, r, [[92, 1066, 36], [178, 1078, 40], [262, 1068, 46], [344, 1092, 40], [46, 1112, 34], [132, 1122, 38], [222, 1128, 40], [308, 1136, 36], [402, 1142, 36]].map(([x, y, w]) => (
    { x, y, w, lean: (x - 220) * 0.12, len: 1280 - y, kin: 1, kinSide: x < 200 ? -1 : 1 })));
}

function pineFront(g, r) {
  for (const c of FRONT_CLUSTERS) needles(g, r, c);
}

// ── 양 기슭의 바위 ──────────────────────────────────────────────────

function shore(g, r) {
  const list = [];
  for (let i = 0; i < 9; i++) {
    for (const [dx, dy] of [[-150, -34], [0, 0]]) {
      const x = 36 + i * 50 + dx + r.sway(14), y = 832 + i * 50 + dy + r.sway(8), len = (x + 280) / 0.84;
      list.push({ at: slab(x, y, 180 + r.range(57, 63), len + 10), y: y + (dx ? 0 : 8), w: r.range(30, 40), len, sky: -1 });
    }
  }
  for (const [x, y, w] of [[372, 1000, 50], [440, 1078, 46], [330, 1090, 40], [500, 1160, 44], [410, 1170, 42]]) {
    list.push({ x, y, w, lean: r.range(-40, 0), len: 1350 - y, kin: 1, kinSide: 1, steps: 3 });
  }
  ridge(g, r, list);
}

// ── 해, 달, 구름 ────────────────────────────────────────────────────

function orb(g, { x, y, q, inner, outer, ring }) {
  const disc = (k, color) => {
    g.beginPath();
    g.arc(x, y, k, 0, 7);
    g.fillStyle = color;
    g.fill();
  };
  const fill = g.createRadialGradient(x - q * 0.25, y - q * 0.3, 0, x, y, q);
  fill.addColorStop(0, inner);
  fill.addColorStop(1, outer);
  disc(q, fill);
  // 조개 속껍질의 성장선
  g.globalCompositeOperation = 'source-atop';
  g.lineWidth = 2.4;
  for (let i = 1; i < 14; i++) {
    g.beginPath();
    g.ellipse(x - q * 0.7, y + q * 0.9, i * q * 0.16, i * q * 0.13, -0.5, 0, 7);
    g.strokeStyle = i % 2 ? 'rgba(255,255,255,0.09)' : 'rgba(110,100,140,0.05)';
    g.stroke();
  }
  g.globalCompositeOperation = 'destination-over';
  if (ring) {
    disc(q + 2, INK);
    disc(q + 5, GOLD);
  }
}

// 꼬리구름 한 가닥: 안에서 감겨 나온 소용돌이가 긴 꼬리로 풀린다
function comma(x, y, q, tail, dir) {
  const P = [];
  for (let i = 0; i <= 26; i++) {
    const t = i / 26, a = Math.PI * (0.5 + 2.5 * (1 - t)), k = q * (0.16 + 0.84 * t);
    P.push([x + dir * Math.cos(a) * k * 1.12, y + Math.sin(a) * k]);
  }
  for (let i = 1; i <= 14; i++) {
    const t = i / 14;
    P.push([x + dir * tail * t, y + q * (1 - 0.5 * t) + Math.sin(t * 5.2) * q * 0.16]);
  }
  return P;
}

// 구름문: 마주 말린 여의두 머리 셋과 길게 끌리는 꼬리, 그 아래 끊음질 실선
function cloud(g, x, y, k, dir) {
  const at = ([u, v]) => [x + u * k * dir, y + v * k];
  const curls = [
    [-34, 9, 10, 150, -1, '#ead3cf'], [0, 0, 17, 216, -1, '#f1ede0'], [40, 2, 15, 96, 1, '#f1ede0'], [19, -21, 13, 62, 1, '#cfe4e6'], [74, 9, 9, 84, 1, '#ead3cf'],
  ].map(([u, v, q, tail, side, color]) => [comma(...at([u, v]), q * k, tail * k, side * dir), q * k * 0.42, color]);
  const line = (w, grow) => [w + grow, 0.35, 0.02, 0.34];
  strokes(g, INK, curls.map(([P, w]) => [P, ...line(w, 4 * k)]));
  for (const [P, w, color] of curls) {
    strokes(g, GOLD, [[P, ...line(w, 1.8 * k)]]);
    strokes(g, color, [[P, ...line(w, -0.4 * k)]]);
  }
  const threads = [[[-196, 25], [-90, 27], [10, 24], [96, 26]], [[-120, 33], [-30, 34], [60, 32]]].map((V) => soften(V.map(at), 30 * k));
  strokes(g, INK, threads.map((P) => [P, 5 * k, 0.4, 0.4]));
  strokes(g, '#e6dfc8', threads.map((P) => [P, 2.2 * k, 0, 0]));
}

// ── 부조 ────────────────────────────────────────────────────────────

// 검은 틈과 투명한 바깥에서 멀어질수록 높아진다(모따기 거리 변환)
function reliefOf(canvas, bevel) {
  const { width: w, height: h } = canvas, ONE = 16, DIAG = 23, cap = Math.max(ONE, Math.round(bevel * ONE));
  const src = new Int32Array(context(canvas).getImageData(0, 0, w, h).data.buffer);
  // 안료는 셋 중 가장 밝은 채널이 118 을 넘는다. 먹이 화소를 절반만 채워도 거의 다 파야 가는 금이 점점이 끊기지 않는다
  const pit = Uint16Array.from({ length: 256 }, (_, top) => cap * Math.min(1, Math.max(0, (top - 14) / 104)) ** 3);
  // 둘레에 한 칸 여유를 두어 화면 끝에서는 깎이지 않게 한다
  const s = w + 2, D = new Uint16Array(s * (h + 2)).fill(cap);
  for (let y = 0, p = 0; y < h; y++) {
    let i = (y + 1) * s + 1, left = cap, q = D[i - s - 1], u = D[i - s];
    for (const end = i + w; i < end; i++, p++) {
      const c = src[p], r = D[i - s + 1];
      let d = 0;
      if (c) {
        const a = c >>> 24;
        d = pit[Math.max((c >> 8) & 255, (c >> 16) & 255, c & 255)];
        if (a < 255) d = (d * a / 255) | 0;
        d = Math.min(d, left + ONE, u + ONE, q + DIAG, r + DIAG);
      }
      D[i] = left = d;
      q = u;
      u = r;
    }
  }
  const lut = new Uint32Array(cap + 1);
  for (let i = 0; i <= cap; i++) lut[i] = 0xff000000 | (Math.round(255 * (1 - (1 - i / cap) ** 2)) * 0x010101);
  const image = new ImageData(w, h), out = new Uint32Array(image.data.buffer);
  // 되짚어 올라올 때는 끝줄을 바깥으로 늘려, 섞은 값이 가장자리에서 솟지 않게 한다
  D.copyWithin((h + 1) * s, h * s, (h + 1) * s);
  for (let y = h - 1, p = w * h - 1; y >= 0; y--) {
    let i = (y + 1) * s + w, right = D[i], q = D[i + s], u = q;
    for (const end = i - w; i > end; i--, p--) {
      const l = D[i + s - 1];
      let d = D[i];
      if (d) {
        d = Math.min(d, right + ONE, u + ONE, q + DIAG, l + DIAG);
        D[i] = d;
        // 네 칸을 고르게 섞어 모따기의 계단을 지운다
        out[p] = lut[(d + right + u + q) >> 2];
      } else {
        out[p] = lut[0];
      }
      right = d;
      q = u;
      u = l;
    }
  }
  const relief = newCanvas(w, h);
  context(relief).putImageData(image, 0, 0);
  return relief;
}

// ── 조립 ────────────────────────────────────────────────────────────

// 오래된 브라우저의 워커에는 2D 캔버스가 없다
function canPaint() {
  try {
    return Boolean(context(newCanvas(1, 1)));
  } catch {
    return false;
  }
}

// 층은 뒤에서 앞으로 놓인다. 그릴 수 없는 환경이면 layers 가 비고 error 에 까닭이 담긴다
export function paintIrworo({ scale = 1 } = {}) {
  const layers = [];
  if (!canPaint()) return { width: W, height: H, layers, error: '이 환경에서는 2D 캔버스를 쓸 수 없어 일월오봉도를 그리지 못했습니다.' };
  const put = (name, kind, z, [x, y, w, h], color, relief, extra) => layers.push({ name, kind, z, x, y, w, h, color, relief, ...extra });
  const draw = (box, bevel, seed, paint) => {
    const s = sheet(scale, box);
    paint(s.g, seeded(seed), s);
    return [s.canvas, reliefOf(s.canvas, bevel * scale)];
  };
  const one = (name, kind, z, box, bevel, seed, paint) => put(name, kind, z, box, ...draw(box, bevel, seed, paint));
  // 오른쪽은 왼쪽 그림을 그대로 뒤집는다
  const pair = (name, kind, z, box, bevel, seed, paint) => {
    const [x, y, w, h] = box, left = draw(box, bevel, seed, paint);
    put(`${name}-left`, kind, z, box, ...left);
    put(`${name}-right`, kind, z, [W - x - w, y, w, h], ...left.map(flip));
  };
  const tide = (name, z, y, h, seed, o) => {
    const px = Math.round(PERIOD * scale), k = px / PERIOD, pad = 24;
    const tile = newCanvas(px + pad * 2, Math.round(h * scale)), g = context(tile);
    g.setTransform(k, 0, 0, tile.height / h, pad, (-y * tile.height) / h);
    sea(g, seeded(seed), o);
    const twice = [tile, reliefOf(tile, 6 * scale)].map((t) => {
      const c = newCanvas(px * 2, t.height), q = context(c);
      for (const dx of [0, px]) q.drawImage(t, pad, 0, px, t.height, dx, 0, px, t.height);
      return c;
    });
    put(name, 'wave', z, [0, y, PERIOD * 2, h], ...twice, { period: PERIOD });
  };

  one('moon', 'moon', 0, [575, 62, 180, 180], 22, 1, (g) => orb(g, { x: 665, y: 152, q: 72, inner: '#fffdf4', outer: '#e2e4dc' }));
  one('sun', 'sun', 0, [1645, 62, 180, 180], 22, 2, (g) => orb(g, { x: 1735, y: 152, q: 72, inner: '#f0603c', outer: '#cf3222', ring: true }));
  pair('cloud-low', 'cloud', 0.05, [330, 256, 540, 100], 3, 3, (g) => cloud(g, 660, 310, 1.1, 1));
  pair('cloud-high', 'cloud', 0.08, [740, 112, 400, 90], 3, 4, (g) => cloud(g, 1000, 162, 1, 1));
  one('peak-center', 'peak', 0.16, [830, 84, 740, 640], 7, 51, (g, r) => peak(g, r, { x: 1200, y: 100, h: 610, left: { k: 9.7, p: 0.54 }, right: { k: 9.7, p: 0.54 } }));
  pair('peak-inner', 'peak', 0.26, [380, 176, 720, 560], 7, 61, (g, r) => peak(g, r, { x: 850, y: 192, h: 530, left: { k: 4.9, p: 0.69 }, right: { k: 8.6, p: 0.52 } }));
  pair('peak-outer', 'peak', 0.34, [-20, 172, 900, 600], 7, 71, (g, r) => peak(g, r, { x: 462, y: 188, h: 570, left: { k: 7.4, p: 0.62 }, right: { k: 5.2, p: 0.69 } }));

  // 뒤 산줄기는 왼쪽 절반만 그려 축에 대고 펼친다
  const half = draw([-180, 420, HALF + 180, 540], 7, 81, (g, r, s) => {
    backRidge(g, r);
    feather(s, -180, -40);
  });
  put('ridge-back', 'peak', 0.44, [-180, 420, W + 360, 540], ...half.map(unfold));

  const fallBox = [548, 424, 180, 500], left = [sheet(scale, fallBox), sheet(scale, fallBox)];
  fall(left[0].g, seeded(91));
  fallFlow(left[1]);
  put('fall-left', 'fall', 0.5, fallBox, ...left.map((s) => s.canvas));
  put('fall-right', 'fall', 0.5, [W - 548 - 180, 424, 180, 500], ...left.map((s) => flip(s.canvas)));

  one('ridge-front', 'peak', 0.56, [560, 540, 1280, 420], 7, 101, frontRidge);
  tide('wave-back', 0.66, 770, 330, 111, { rows: [884, 942, 1000], half: 100, amp: 58, floor: 1110, crest: true });
  tide('wave-mid', 0.76, 960, 270, 121, { rows: [990, 1054, 1118], half: 120, amp: 64, floor: 1240, eyes: true });
  pair('rock', 'rock', 0.84, [-260, 620, 880, 720], 8, 131, (g, r, s) => {
    shore(g, r);
    feather(s, -260, -110);
  });
  pair('pine-back', 'pine', 0.87, [-140, 84, 840, 1196], 5, 141, pineBack);
  pair('pine-front', 'pine', 0.92, [-140, 84, 840, 640], 5, 151, pineFront);
  tide('wave-front', 1, 1096, 250, 161, { rows: [1120, 1192, 1264], half: 150, amp: 72, floor: 1360 });
  return { width: W, height: H, layers };
}
