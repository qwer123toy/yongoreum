// 태어난 밤: 그날 그 시각 한국의 하늘을 실제 별 자리 그대로 펼친다
import { h, store } from '../app/dom.js';
import { Vector3 } from '../lib/three.min.js';
import { koreaTime, lunarDate, zodiacYear, hourBranch, moon, sun, solarTerm, sidereal, toHorizon } from '../almanac.js';
import { DRAGON, FIGURES, ANTARES, STARS } from '../data/stars.js';
import { horizonSky, starDirection, tale } from '../shapes/stars.js';
import { HASH, NOISE, LIGHT } from '../core/glsl.js';
import { U, shaderMesh, grid } from '../core/mesh.js';
import { noise3 } from '../core/noise.js';

const LAT = 37.57, LON = 126.98, RAD = Math.PI / 180, WAYS = ['북', '북동', '동', '남동', '남', '남서', '서', '북서'], way = az => WAYS[Math.round(az / 45) % 8], v = new Vector3(), q = new Vector3();
const toward = (alt, az, out) => out.set(Math.sin(az * RAD) * Math.cos(alt * RAD), Math.sin(alt * RAD), -Math.cos(az * RAD) * Math.cos(alt * RAD));

// 지평선을 두르는 산줄기. 능선마다 금선 한 가닥이 지난다
function mountains(light, seed, radius, lift, dim) {
  const m = shaderMesh(grid(1100, 5), {
    uniforms: { ...light, uTime: U(0), uShow: U(0), uRing: U(new Vector3(seed, radius, lift)), uDim: U(dim) }, depthWrite: true,
    vertex: HASH + NOISE + /* glsl */`
in vec2 uv; uniform mat4 viewMatrix, projectionMatrix; uniform vec3 uRing, uEye; uniform float uShow; out float vD, vA; out vec3 vP;
void main() { float a = uv.x * TAU; vec2 c = vec2(cos(a), sin(a)); float n = fbm(vec3(c * 3.1, uRing.x)) * .8 + .35 * pow(1. - abs(vnoise(vec3(c * 6.3, uRing.x + 4.)) * 2. - 1.), 2.) + .09 * vnoise(vec3(c * 34., uRing.x)) + .035 * vnoise(vec3(c * 110., uRing.x)); float top = (uRing.z + 9.5 * (n - .45)) * smoothstep(0., 1., uShow), y = mix(-75., top, uv.y * uv.y * (3. - 2. * uv.y)); vA = a; vD = top - y; vP = uEye + vec3(sin(a) * uRing.y, uRing.y * tan(clamp(y, -72., 40.) * PI / 180.), -cos(a) * uRing.y); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`,
    fragment: HASH + NOISE + LIGHT + /* glsl */`
in float vD, vA; in vec3 vP; uniform float uDim, uTime; uniform vec3 uRing; layout(location = 0) out vec4 o;
void main() { float fw = fwidth(vD), line = smoothstep(fw * 1.3, fw * .3, abs(vD - fw)), k = floor(vD * 1.7 + vnoise2(vec2(vA * 30., uRing.x)) * 2.2), f = fract(vD * 1.7 + vnoise2(vec2(vA * 30., uRing.x)) * 2.2) - .5, u = vA * 90. + h11(k + uRing.x) * 9.; float dash = step(h21(vec2(floor(u), k + uRing.x)), .34) * smoothstep(.09, .03, abs(f)) * smoothstep(9., 1., vD); vec3 c = vec3(.0016, .0019, .0030) + vec3(.9, .62, .30) * line * .30 + nacreRamp(vA * 1.2 + k * .04) * dash * .075; o = vec4(c * uDim, 1.); }`,
  }); m.renderOrder = 2; return m;
}

// 셰이더와 같은 식으로 구한 산줄기의 높이(도). 산에 가린 달과 별에는 이름표를 달지 않는다
const RANGES = [[3.7, 64, 5.4, .6], [9.2, 46, 2.4, 1]], fbm = (x, y, z) => { let s = 0, a = .5; for (let i = 0; i < 4; i++) { s += a * noise3(x, y, z); x = x * 2.03 + 17.1; y = y * 2.03 + 17.1; z = z * 2.03 + 17.1; a *= .5; } return s; };
const RIDGE = Float32Array.from({ length: 720 }, (_, i) => { const x = Math.cos(i * RAD / 2), y = Math.sin(i * RAD / 2); return Math.max(...RANGES.map(([seed, , lift]) => lift + 9.5 * (fbm(x * 3.1, y * 3.1, seed) * .8 + .35 * (1 - Math.abs(noise3(x * 6.3, y * 6.3, seed + 4) * 2 - 1)) ** 2 + .09 * noise3(x * 34, y * 34, seed) + .035 * noise3(x * 110, y * 110, seed) - .45))); });
const clear = (alt, az) => alt > RIDGE[Math.round(((az % 360 + 360) % 360) * 2) % 720], seen = u => clear(Math.asin(u.y) / RAD, Math.atan2(u.x, -u.z) / RAD);

export default async function birth(t) {
  const { app, world: w, director: d } = t, eye = new Vector3(0, 100, 0), aim = new Vector3(), rings = RANGES.map(r => mountains(w.light, ...r)); let now = new Date(), st = 0, az = 180, pitch = 24, yaw = 180, tilt = 24, spin = 0, moonAt = null, vis = 0; t.note('한국에서 태어난 날과 시각을 넣어 주세요. 이 기기 안에서만 계산합니다.');
  const sky = m => horizonSky(m, st, LAT); await Promise.all(rings.map(r => w.renderer.compileAsync(r, w.camera, w.scene))); const drop = () => { app.labels.clear('night'); for (const r of rings) { r.geometry.dispose(); r.material.dispose(); } }; if (t.closed) return drop();
  const point = { alt: 0, az: 0 }, sunAt = new Vector3(), moonDir = new Vector3();
  // 달의 밝은 쪽은 늘 해를 향한다
  const placeMoon = () => { const m = w.moon, c = w.camera; m.mesh.visible = m.halo.visible = moonAt.alt > -4; if (!m.mesh.visible) return; toward(moonAt.alt, moonAt.az, moonDir); v.copy(moonDir).multiplyScalar(88).add(eye); m.place(v, 3.4); m.mesh.quaternion.copy(c.quaternion); m.halo.quaternion.copy(c.quaternion); m.u.uShow.value = vis * .8; q.copy(sunAt).addScaledVector(moonDir, -sunAt.dot(moonDir)); const x = q.dot(v.set(1, 0, 0).applyQuaternion(c.quaternion)), y = q.dot(v.set(0, 1, 0).applyQuaternion(c.quaternion)), a = Math.atan2(y, x); m.u.uPhase.value = moonAt.phase; m.u.uTilt.value = moonAt.phase < .5 ? -a : Math.PI - a; };
  const set = when => { now = when; st = sidereal(when, LON); const M = moon(when), S = sun(when), a = toHorizon(M.ra, M.dec, when, LAT, LON), s = toHorizon(S.ra, S.dec, when, LAT, LON), hart = toHorizon(STARS.ra[ANTARES], STARS.dec[ANTARES], when, LAT, LON); moonAt = { ...a, phase: M.phase, name: M.name, illum: M.illum }; toward(s.alt, s.az, sunAt); point.alt = hart.alt; point.az = hart.az; return { moon: moonAt, sun: s, hart }; };
  const turn = (a, b) => { yaw = az + ((a - az + 540) % 360) - 180; tilt = b; };
  const stage = {
    frame(asp) { const fov = asp < .92 ? 78 : 60; toward(pitch - fov * Math.min(.24, t.plate.floor / innerHeight / 2), az, aim).multiplyScalar(30).add(eye); return { eye, aim, fov }; },
    update(dt, shape) { spin *= Math.exp(-dt * 2.4); yaw += spin * dt; const e = 1 - Math.exp(-dt * 2.6); az += (yaw - az) * e; pitch += (tilt - pitch) * e; const show = this.leaving ? this.k : Math.min(1, this.t / 1.8); vis = show; for (const r of rings) r.material.uniforms.uShow.value = show; return shape; },
    after() { placeMoon(); }, leave() { for (const r of rings) { r.removeFromParent(); r.geometry.dispose(); r.material.dispose(); } for (const m of [w.moon.mesh, w.moon.halo]) m.quaternion.identity(); w.moon.u.uPhase.value = moon(new Date()).phase; w.moon.u.uTilt.value = -.35; d.look = null; },
  };
  const first = set(new Date()); if (first.hart.alt > -12) turn(first.hart.az, 24); else if (first.moon.alt > 5) turn(first.moon.az, Math.min(48, Math.max(20, first.moon.alt))); az = yaw; pitch = tilt;
  const label = f => ({ at: out => starDirection(f.stars[0], d.sky, out).multiplyScalar(96).add(eye), up: () => seen(starDirection(f.stars[0], d.sky, q)), text: f.name, sub: f.part ?? f.modern, tale: tale(f) });
  app.labels.set('night', [...DRAGON.map(label), ...FIGURES.map(label), { at: out => starDirection(ANTARES, d.sky, out).multiplyScalar(96).add(eye), up: () => seen(starDirection(ANTARES, d.sky, q)), text: '용의 심장', cls: 'heart', dx: 'calc(-100% - 16px)', tale: tale(DRAGON[4]) }, { at: out => toward(moonAt.alt, moonAt.az, out).multiplyScalar(88).add(eye), up: () => clear(moonAt.alt, moonAt.az), text: '달', dx: '40px' }, ...WAYS.map((n, i) => ({ at: out => toward(8.5, i * 45, out).multiplyScalar(44).add(eye), text: n, cls: i % 2 ? 'compass sub' : 'compass', dx: '-50%' }))]);
  await new Promise(ok => app.cut(() => { if (!t.closed) { app.fixed = 6.1; d.look = sky; w.scene.add(...rings); d.enter(stage); stage.k = 1; } ok(); })); if (t.closed) return drop();
  // 도구판에 반쯤 가리는 이름은 내지 않는다
  t.every(() => { const half = Math.min(760, innerWidth) / 2, mid = innerWidth / 2; app.labels.update('night', vis > .85, { left: mid - half, right: mid + half, top: innerHeight - t.plate.floor - 6, bottom: innerHeight }); });
  // 끌어서 하늘을 둘러본다
  let grab = null; t.on(window, 'pointerdown', e => { if (e.target.closest('#tool, #mast, dialog')) return; grab = { x: e.clientX, y: e.clientY, t: performance.now() }; spin = 0; }); t.on(window, 'pointermove', e => { if (!grab) return; const k = w.camera.fov / innerHeight, dx = (e.clientX - grab.x) * k, dy = (e.clientY - grab.y) * k, dt = Math.max(.008, (performance.now() - grab.t) / 1000); yaw -= dx * 1.15; tilt = Math.min(78, Math.max(4, tilt + dy * 1.1)); spin = -dx / dt * .5; grab = { x: e.clientX, y: e.clientY, t: performance.now() }; }); for (const k of ['pointerup', 'pointercancel']) t.on(window, k, () => { grab = null; }); t.on(window, 'keydown', e => { if (/INPUT|SELECT/.test(e.target.tagName)) return; const k = { ArrowLeft: [-14, 0], ArrowRight: [14, 0], ArrowUp: [0, 8], ArrowDown: [0, -8] }[e.key]; if (k) { e.preventDefault(); yaw += k[0]; tilt = Math.min(78, Math.max(4, tilt + k[1])); } });
  app.input.locked = true; app.onTap = p => { const star = app.labels.pick(p); if (star) { t.say(star.tale); app.sound?.bell(7, .6); } return true; };

  const today = new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10), day = h('input', { type: 'date', min: '1900-01-01', max: today, required: true, value: store.get('birth.day') ?? '' }), time = h('input', { type: 'time', value: store.get('birth.time') ?? '' }), facts = h('dl', { class: 'facts', hidden: true });
  const see = e => {
    e?.preventDefault(); const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(day.value); if (!m || day.value < '1900-01-01' || day.value > today) return t.say('1900년부터 오늘까지의 날짜를 넣어 주세요.'); const c = /^(\d\d):(\d\d)/.exec(time.value), [Y, Mo, D] = m.slice(1).map(Number), when = koreaTime(Y, Mo, D, c ? +c[1] : 21, c ? +c[2] : 0); store.set('birth.day', day.value); store.set('birth.time', time.value);
    app.cut(() => { if (t.closed) return; const r = set(when), L = lunarDate(when), z = zodiacYear(L.year), b = hourBranch(when), up = r.hart.alt > 0; turn(up ? r.hart.az : r.moon.alt > 4 ? r.moon.az : 180, up ? Math.min(46, Math.max(20, r.hart.alt + 4)) : r.moon.alt > 4 ? Math.min(52, Math.max(20, r.moon.alt)) : 26); az = yaw; pitch = tilt;
      facts.hidden = false; facts.replaceChildren(...[['음력', L.text], ['띠', `${z.color} ${z.animal}띠`], c && ['태어난 때', `${b.name}, ${b.animal}의 시간`], ['달', `${r.moon.name}, ${Math.round(r.moon.illum * 100)}%`], ['절기', solarTerm(when).name + ' 무렵'], ['용의 심장', up ? `${way(r.hart.az)}쪽 하늘 ${Math.round(r.hart.alt)}도` : '땅 아래']].filter(Boolean).map(([k, x]) => h('div', {}, h('dt', {}, k), h('dd', {}, x))));
      t.say((z.animal === '용' ? '용띠시군요. 이 하늘의 주인입니다. ' : '') + (up ? '그때 청룡의 심장이 하늘에 떠 있었습니다.' : '그때 청룡은 땅 아래에서 몸을 감추고 있었습니다.') + (c ? r.sun.alt > -6 ? ' 낮이라 보이지 않던 별까지 드러내 보였습니다.' : '' : ' 시각을 비워 두셔서 그날 밤 아홉 시의 하늘입니다.')); if (z.animal === '용') app.sound?.roar(); else app.sound?.gong(.6); });
  };
  t.put(h('form', { class: 'row', onsubmit: see }, h('label', { class: 'field grow' }, '태어난 날 (양력)', day), h('label', { class: 'field grow' }, '태어난 시각 (몰라도 됩니다)', time), h('button', { type: 'submit', class: 'key main' }, '그 하늘 보기'), h('button', { type: 'button', class: 'key', onclick: async () => { const { save } = await import('./keep.js'); save(t, '태어난 밤'); } }, '그림으로 저장')), facts); t.say('지금 서울 하늘입니다. 끌어서 둘러보고, 별 이름을 눌러 보세요.');
  return () => { app.labels.clear('night'); app.cut(() => { app.fixed = null; d.look = null; if (d.stage === stage) { stage.leave(); d.stage = null; } }); };
}
