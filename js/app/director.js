// 연출: 스크롤 진행도 p (0..7) 하나로 카메라, 빛, 물, 구름, 조각의 모양을 정한다
import { Vector3, Matrix4 } from '../lib/three.min.js';
import { track, ramp, window01 } from '../core/track.js';
import { faceDragon } from '../shapes/stars.js';
import { swellAt } from '../world/water.js';
import { MISTS } from './scroll.js';

// 카메라: 자리, 바라보는 곳, 화각. 못 바닥에서 별까지 줄곧 올라간다
const EYE = track([[0, [0, .5, 27.5]], [.30, [0, -1.0, 25.5]], [.50, [0, -4.3, 22]], [.64, [0, -8.5, 20]], [1, [0, -15.2, 20]], [1.32, [3, -15.4, 18]], [1.55, [0, -14.2, 21]], [1.57, [-.6, -8.9, 23.4]], [1.72, [-1, -8.0, 24]], [2, [-4, -5.8, 25]], [2.35, [3, 4, 25]], [2.62, [3.5, 15, 25]], [2.84, [0, 24, 25]], [2.99, [0, 29, 20]], [3.01, [-3, 21, 37]], [3.3, [-17, 23, 33]], [3.62, [4, 31, 38]], [3.86, [12, 44, 32]], [3.98, [8, 57, 33]], [4.12, [0, 65.5, 34]], [4.5, [-9, 67, 31]], [4.8, [-3, 76, 34]], [5, [0, 78, 41.5]], [5.18, [0, 78.3, 40.5]], [5.36, [0, 80, 32]], [5.62, [0, 81, 9]], [5.8, [0, 100, 0]], [6.45, [0, 100, 0]], [6.78, [0, 3, 30]], [7, [0, .8, 28]]]);
const AIM = track([[0, [0, -.5, 0]], [.30, [0, -.6, 0]], [.50, [0, -3.6, 0]], [.64, [0, -7.2, 0]], [1, [0, -11.4, -4]], [1.32, [0, -11.6, -5]], [1.55, [0, -11, -7]], [1.57, [0, -5, -7]], [1.72, [0, -4, -7]], [2, [0, 1.6, -7]], [2.35, [0, 9, -7]], [2.62, [0, 20, -7]], [2.84, [0, 31, -7]], [2.99, [0, 37, -9]], [3.01, [0, 30, -4]], [3.3, [0, 31, -4]], [3.62, [0, 37, -4]], [3.86, [0, 49, -4]], [3.98, [0, 60, -6]], [4.12, [0, 64, -10]], [4.5, [3, 66, -10]], [4.8, [0, 78, -6]], [5, [0, 76.6, -6]], [5.18, [0, 77, -6]], [5.36, [0, 80, -6]], [5.62, [0, 81, -20]], [5.8, [0, 100, -30]], [6.45, [0, 100, -30]], [6.78, [0, 5, 0]], [7, [0, 1.4, 0]]]);
const FOV = track([[0, 36], [.6, 42], [1, 44], [1.6, 42], [2, 40], [2.8, 46], [3, 44], [3.5, 46], [4, 42], [5, 38], [5.6, 52], [5.8, 58], [6.45, 58], [6.8, 38], [7, 36]]);

const MOON = track([[0, 1], [.7, 1], [1, 1.1], [2, 1], [2.9, 1], [3.05, .38], [3.8, .42], [4.05, 1.15], [4.7, 1], [5, .75], [5.7, .3], [6.4, .3], [6.8, 1], [7, 1]]);
const MOONCOL = track([[0, [1, .96, .88]], [.7, [.55, .95, .92]], [1.5, [.55, .95, .92]], [1.75, [.86, .94, 1]], [2.9, [.86, .94, 1]], [3.1, [.75, .90, 1]], [3.9, [.75, .90, 1]], [4.1, [1, .97, .90]], [5, [1, .90, .74]], [6, [.8, .9, 1]], [6.8, [1, .96, .88]], [7, [1, .96, .88]]]);
const TOP = track([[0, [.10, .125, .16]], [.5, [.10, .125, .16]], [.75, [.04, .20, .22]], [1.5, [.04, .20, .22]], [1.8, [.10, .13, .17]], [2.9, [.10, .13, .17]], [3.1, [.085, .115, .13]], [3.9, [.085, .115, .13]], [4.1, [.09, .12, .22]], [5, [.16, .13, .10]], [6, [.05, .07, .13]], [6.8, [.10, .125, .16]], [7, [.10, .125, .16]]]);
const LOW = track([[0, [.02, .017, .018]], [.75, [.004, .030, .040]], [1.5, [.004, .030, .040]], [1.8, [.018, .022, .026]], [3, [.018, .026, .028]], [3.9, [.018, .026, .028]], [4.1, [.06, .07, .11]], [5, [.03, .02, .016]], [6, [.01, .012, .022]], [6.8, [.02, .017, .018]], [7, [.02, .017, .018]]]);
const KEY = track([[0, [.62, .66, .72]], [.75, [.20, .38, .40]], [1.5, [.20, .38, .40]], [1.8, [.52, .60, .70]], [2.9, [.52, .60, .70]], [3.1, [.34, .42, .48]], [3.9, [.40, .46, .52]], [4.1, [.62, .66, .78]], [5, [.95, .84, .66]], [5.8, [.20, .23, .32]], [6.4, [.20, .23, .32]], [7, [.62, .66, .72]]]);
const RIM = track([[0, [.75, .86, 1]], [.75, [.22, .80, .78]], [1.5, [.22, .80, .78]], [1.8, [.70, .85, 1]], [3, [.45, .62, .75]], [3.9, [.45, .62, .75]], [4.1, [.80, .86, 1.1]], [5, [1, .80, .55]], [5.8, [.16, .22, .42]], [6.4, [.16, .22, .42]], [7, [.75, .86, 1]]]);
const FOG = track([[0, [.0055, .0055, .0070]], [1.56, [.0055, .0055, .0070]], [1.7, [.012, .017, .022]], [2.9, [.012, .017, .022]], [3.05, [.013, .020, .023]], [3.9, [.013, .020, .023]], [4.05, [.016, .022, .042]], [4.8, [.016, .020, .036]], [5, [.010, .008, .008]], [6, [.002, .003, .006]], [6.7, [.0055, .0055, .0070]], [7, [.0055, .0055, .0070]]]);
const DEN = track([[0, .0055], [1.56, .0055], [1.75, .010], [2.9, .009], [3.05, .0085], [3.9, .0085], [4.05, .0035], [5, .002], [5.7, .0004], [6.45, .0004], [6.75, .0055], [7, .0055]]);
const SKYT = track([[0, [.0045, .0050, .0075]], [1.6, [.0045, .0050, .0075]], [1.8, [.008, .012, .020]], [2.9, [.008, .012, .020]], [3.9, [.010, .014, .017]], [4.1, [.006, .009, .024]], [5, [.004, .003, .003]], [5.7, [.0016, .0022, .0050]], [6.45, [.0016, .0022, .0050]], [6.8, [.0045, .0050, .0075]], [7, [.0045, .0050, .0075]]]);
const SKYM = track([[0, [.014, .0135, .017]], [1.6, [.014, .0135, .017]], [1.8, [.022, .032, .044]], [2.9, [.022, .032, .044]], [3.9, [.02, .03, .034]], [4.1, [.030, .036, .075]], [5, [.006, .005, .005]], [5.7, [.0022, .0030, .0070]], [6.45, [.0022, .0030, .0070]], [6.8, [.014, .0135, .017]], [7, [.014, .0135, .017]]]);

// 물속의 안개 (카메라가 수면 아래일 때 통째로 바뀐다)
const UNDER = { fog: [.0007, .0085, .0125], den: .033 };

// 조각이 어떤 모양에서 어떤 모양으로 가는가: 시작, 끝, 모양 A와 배경, 모양 B와 배경
const ACTS = [
  [.40, .78, 'dragon', 0, 'carp', 1], [1.46, 1.72, 'carp', 1, 'carp', 2], [2.86, 3.06, 'carp', 2, 'carp', 3], [3.26, 3.60, 'carp', 3, 'dragon', 3],
  [3.88, 4.12, 'dragon', 3, 'dragon', 4], [4.62, 4.92, 'dragon', 4, 'dragon', 6], [5.52, 5.92, 'dragon', 6, 'stars', 6], [6.48, 6.84, 'stars', 6, 'dragon', 0],
];
// 여는 장면에서 여의주가 지나는 길과 카메라
const DAWN = track([[0, [-3, -1, -13]], [1.1, [-8, 11, -12]], [2.3, [5, 12, -7]], [3.3, [8, 4, 1]], [4.5, [1.5, 2, 7]], [6, [-8, 3, 1]], [7.4, [-4, 5, -3]]]);
const DAWN_EYE = track([[0, [0, -4.1, 13]], [2.2, [1.2, -3.3, 16]], [6.2, [0, .5, 27.5]]]), DAWN_AIM = track([[0, [0, 2.2, 0]], [6.2, [0, -.5, 0]]]), DAWN_FOV = track([[0, 58], [6.2, 36]]);
export const WAG = { dragon: [.10, .55, 2, 1], carp: [.42, .52, 5.2, 1], still: [0, 1, 1, 1] };
const DRAGON = { orbit: 5.2, spin: 1, wave: 1.7, swim: .42, turn: 1.9, min: 6, max: 17 }, CARP = { orbit: 2.8, spin: 1, wave: 2.4, swim: .16, turn: 3.2, min: 3.4, max: 13 };

const eye = new Vector3(), aim = new Vector3(), home = new Vector3(), moonAt = new Vector3(), tmp = new Vector3(), up = new Vector3(0, 1, 0);

export class Director {
  constructor(world) {
    this.w = world; this.p = 0; this.shake = 0; this.under = false; this.wet = 0; this.sky = new Matrix4(); this.reach = 0; this.pointer = new Vector3(); this.calm = false;
    this.angle = 0; this.dawn = 1e3; this.near = 0; this.anger = 0; this.veil = 0; this.stage = null; this.cast = 'dragon'; this.look = null;
  }
  // 손을 대지 않을 때 여의주가 노니는 길. 세로 화면에서는 폭을 좁히고 글 아래로 내려온다
  home(p, t) { const g = this.#roam(p, t), k = this.slim; if (k < 1 && !(p > 2.98 && p < 3.9)) { g.x *= k; if (p > .72 && p < 6.55) g.y -= (1 - k) * 3.4; } return g; }
  #roam(p, t) {
    if (p < .52 || p > 6.55) return home.set(Math.sin(t * .42) * 11, 2 + Math.sin(t * .61) * 4, -1 + Math.sin(t * .83) * 5);
    if (p < 1.58) return home.set(Math.sin(t * .47) * 5.6 + 1.4, Math.max(-12.9, aim.y - 2.6) + Math.sin(t * .71) * 1.7, 2.6 + Math.cos(t * .47) * 4);
    if (p < 2.98) return home.set(Math.sin(t * .55) * 3.4, eye.y * .45 + aim.y * .55 + 2.2 + Math.sin(t * .8) * .8, -.2 + Math.sin(t * .4) * .5);
    // 물기둥을 감아 오른다. 세로 화면에서는 위로 갈수록 기둥이 화면을 다 가리므로 앞쪽에서만 굽이친다
    if (p < 3.9) { const h = ramp(p, 3.04, 3.8), n = (1 - this.slim) / .6 * ramp(h, .2, .6), r = 8.5 + 7.5 * h * h, a = this.angle * .8, b = a + .62 * Math.cos(a); return home.set(Math.cos(b) * r * 1.15 * (1 - .72 * n), 21 + h * 25 + Math.sin(a * .41) * 2.2, (1 + Math.sin(b) * r * .8) * (1 - n) + (8.5 + Math.sin(b) * 3) * n); }
    // 구름 위에서는 달이 있는 왼쪽에서 논다. 오른쪽은 글의 자리다
    if (p < 4.75) return home.set(Math.sin(t * .33) * 10 - 4.5, 64.4 + Math.sin(t * .66 + 1) * 4.2, -11 + Math.cos(t * .33) * 9);
    // 카메라가 병풍 속으로 들어갈 때는 오른쪽으로 비켜서 길을 내준다
    if (p < 5.55) { const k = ramp(p, 5.10, 5.34); return home.set(Math.sin(t * .4) * (12 - 8 * k) + 11 * k, 80 + Math.sin(t * .63) * 4 + 3 * k, 3 + Math.sin(t * .8) * 4 - 6 * k); }
    return home.set(Math.sin(t * .4) * 9, 100 + Math.sin(t * .6) * 5, -26 + Math.sin(t * .5) * 4);
  }
  // 장면을 건너뛴 직후: 지난 몇 초를 미리 헤엄치게 해서 온몸이 화면 안에 있도록 한다
  settle(p, t) {
    const { spine, goal } = this.w, n = 260, a = this.angle, o = { ...(this.carp > .5 ? CARP : DRAGON), min: 9 }; goal.copy(this.home(p, t - n / 60)); this.angle = a - n / 60 * 1.55; const from = goal.clone(); this.home(p, t - n / 60 + .3); spine.trails.forEach((l, i) => l.place(from, tmp.copy(home).sub(from).lengthSq() > 1e-4 ? tmp : tmp.set(1, 0, 0)));
    for (let i = n; i > 0; i--) { this.angle = a - i / 60 * 1.55; goal.lerp(this.home(p, t - i / 60), .11); spine.update(1 / 60, goal, o, true); } this.angle = a; spine.sync(); if (!this.stage) this.w.shards.sim.u.uWarp.value = 1;
  }
  // 공방의 도구가 무대를 빌리고 돌려준다. stage: { enter?, frame(aspect), update(dt, t), leave? }
  enter(stage) { this.stage?.leave?.(); this.stage = stage; stage.t = 0; stage.k = 0; stage.leaving = false; stage.enter?.(); }
  exit() { if (this.stage) this.stage.leaving = true; }
  // 역린을 건드렸다
  enrage() { this.anger = 1; this.shake = 2.2; }
  update(p, dt, input = {}) {
    const w = this.w, L = w.light, s = w.shards.sim.u, t = w.time, asp = w.camera.aspect, S = v => v; this.p = p;
    // 카메라: 세로 화면에서는 뒤로 물러난다
    const back = asp < 1.2 ? 1 + (1.2 - asp) * .62 : 1, tall = asp < .92; this.slim = Math.min(1, Math.max(.4, asp * back / 1.35));
    eye.fromArray(EYE(p)); aim.fromArray(AIM(p)); const star = window01(p, 5.62, 6.62, .16);
    if (back > 1 && star < .5) { const far = p > 5.35 && p < 5.7 ? 1 : back; eye.sub(aim).multiplyScalar(far).add(aim); }
    if (tall && (p < .5 || p > 6.7)) { aim.y += p < 1 ? 1.7 : 5.5; eye.y += .8; }
    if (this.dawn < 1e3 && p > .1) this.dawn = this.fresh && p > .5 ? 1e3 : this.dawn + dt * 9 * Math.min(1, (p - .1) / .3);   // 여는 연출이 끝나기 전에 내려가면 빨리 감는다
    if (this.dawn < 6.2) { this.dawn += dt; const d = this.dawn; tmp.fromArray(DAWN_EYE(d)); if (back > 1) tmp.multiplyScalar(1 + (back - 1) * ramp(d, 0, 6.2)); eye.lerp(tmp, 1 - ramp(d, 4.2, 6.2)); tmp.fromArray(DAWN_AIM(d)); if (tall) tmp.y += 1.7 * ramp(d, 0, 6); aim.lerp(tmp, 1 - ramp(d, 4.2, 6.2)); } else if (this.dawn < 1e3) { this.dawn += dt; }
    const stage = this.stage; if (stage) { stage.t += dt; stage.k = Math.min(1, Math.max(0, stage.k + (stage.leaving ? -dt / 1.2 : dt / 1.5))); const f = stage.frame(asp), e = stage.k * stage.k * (3 - 2 * stage.k); eye.lerp(f.eye, e); aim.lerp(f.aim, e); this.zoom = [f.fov, e]; if (stage.leaving && stage.k <= 0) { stage.leave?.(); this.stage = null; } } else this.zoom = null;
    const sway = this.calm ? 0 : 1; eye.x += (input.nx || 0) * 1.3 * sway * (1 - star); eye.y += (input.ny || 0) * .5 * sway * (1 - star); if (star) { aim.x += (input.nx || 0) * 5 * star; aim.y += (input.ny || 0) * 3 * star; if (tall) aim.y += .23 * Math.abs(eye.z - aim.z) * star; }
    this.shake *= Math.exp(-dt * 3.2);
    if (this.shake > .002 && !this.calm) { eye.x += Math.sin(t * 61) * .16 * this.shake; eye.y += Math.sin(t * 53 + 1) * .16 * this.shake; }
    // 폭풍 바다에서는 배처럼 물마루를 탄다. 세로 화면은 뒤로 물러서느라 눈이 너울보다 낮아진다
    const sea = window01(p, 2.995, 3.9, .02);
    if (sea > 0) { tmp.copy(aim).sub(eye).setY(0).normalize(); const top = Math.max(...[0, 3, 7].map(d => swellAt(eye.x + tmp.x * d, eye.z + tmp.z * d, t) * 2.1 - d * .12)), lift = 17.5 + top - eye.y; eye.y += .5 * (lift + Math.sqrt(lift * lift + 1)) * sea; }
    const c = w.camera; c.position.copy(eye); c.up.copy(up); c.lookAt(aim); let fov = FOV(p) * (tall && star > .5 ? 1.42 : 1); if (this.dawn < 6.2) fov = DAWN_FOV(this.dawn); if (this.zoom) fov += (this.zoom[0] - fov) * this.zoom[1]; if (Math.abs(c.fov - fov) > .001) { c.fov = fov; c.updateProjectionMatrix(); }

    // 물 높이: 못 -5, 폭포 밑 소 -10, 폭풍 바다 16
    w.water.level = p < 1.56 ? -5 : p < 2.985 ? -10 : 16; w.water.mesh.visible = p < 3.93 || p > 6.52; if (p > 6) w.water.level = -5;
    const under = w.water.mesh.visible && eye.y < w.water.level; if (this.fresh) { this.under = under; this.wet = 0; } else if (under !== this.under) { this.under = under; this.wet = under ? .25 : 1; this.onSurface?.(under); }   // 건너뛴 때는 물을 지나온 것이 아니다
    this.wet *= Math.exp(-dt * 1.1); const deep = under ? Math.min(1, (w.water.level - eye.y) / 4) : 0;
    const storm = window01(p, 2.985, 3.95, .06);
    w.water.u.uWave.value = storm * 2.1; w.water.u.uVortex.value.z = storm; w.water.u.uCalm.value = 1 + storm * 1.5; w.reflect = p > 1.6 && p < 3.95 ? .5 : 1;
    w.cloudTop = p > 3.93 && p < 4.95 ? 61 : null;

    // 빛
    L.uMoonCol.value.fromArray(MOONCOL(p)).multiplyScalar(MOON(p)); L.uSkyTop.value.fromArray(TOP(p)); L.uSkyLow.value.fromArray(LOW(p)); L.uKey.value.fromArray(KEY(p)); L.uRim.value.fromArray(RIM(p));
    if (under) { L.uFogCol.value.fromArray(UNDER.fog); L.uFogDen.value = UNDER.den; } else { L.uFogCol.value.fromArray(FOG(p)); L.uFogDen.value = DEN(p); }
    L.uHaze.value = under ? -1 : p < 1 || p > 6.5 ? 1 : p < 3 ? .6 : p < 3.95 ? .1 : p < 4.9 ? 1.5 : .1;
    w.backdrop.u.uTop.value.fromArray(SKYT(p)); w.backdrop.u.uMid.value.fromArray(SKYM(p)); w.backdrop.u.uLow.value.fromArray(p > 3.95 && p < 4.9 ? [.03, .035, .07] : p > 5.5 && p < 6.5 ? SKYT(p) : [.008, .008, .009]);
    w.backdrop.u.uStars.value = Math.max(window01(p, 1.7, 3, .1) * .7, window01(p, 3.98, 5.0, .15)); w.backdrop.u.uClouds.value = 0; w.backdrop.u.uGlow.value = p > 5.5 && p < 6.5 ? 0 : 1; w.backdrop.u.uStorm.value = storm;

    // 달: 못 위, 홍살문 뒤, 구름바다 위
    const m = w.moon; let mr = 0;
    if (p < 1.4 || p > 6.55) { moonAt.set(0, tall ? 17 : 9.5, -70); mr = 15.5; } else if (p > 1.58 && p < 2.985) { moonAt.set(0, 58, -118); mr = 17; } else if (p > 3.95 && p < 5.2) { moonAt.set(-17, 84, -120); mr = 21; }
    m.mesh.visible = m.halo.visible = mr > 0 && !under; if (mr) { m.place(moonAt, mr); m.u.uShow.value = p > 4.7 && p < 5.2 ? 1 - ramp(p, 4.75, 5.05) : 1; }
    if (under) L.uMoonDir.value.set(.16, 1, -.30).normalize(); else if (mr) L.uMoonDir.value.copy(moonAt).sub(p > 6 || p < 1.5 ? tmp.set(0, 0, 0) : eye).normalize(); else L.uMoonDir.value.set(-.35, .62, -.55).normalize();

    // 소품
    w.title.group.visible = p < .66 && !under; w.title.u.uShow.value = this.dawn < 1e3 ? ramp(this.dawn, .5, 3.6) : 1;
    w.pond.group.visible = p > .32 && p < 1.62; w.pond.u.uShow.value = ramp(p, .36, .74);
    w.falls.group.visible = p > 1.56 && p < 2.99; w.storm.group.visible = p > 2.985 && p < 3.99; w.storm.u.uShow.value = ramp(p, 2.99, 3.1) * (1 - ramp(p, 3.9, 3.99));
    s.uSpout.value.w = 1;
    const sc = w.screen; sc.group.visible = p > 4.62 && p < 5.86; if (sc.group.visible) { const u = sc.shared; u.uOpen.value = ramp(p, 4.68, 4.98); u.uPart.value = ramp(p, 5.10, 5.42); u.uShow.value = ramp(p, 4.62, 4.78) * (1 - ramp(p, 5.58, 5.84)); sc.update(t); }
    const v = w.volume; v.shafts = under ? deep * (p < 1.6 || p > 6 ? 1 : .8) : 0; v.clouds = window01(p, 3.93, 4.98, .10);
    if (v.shafts) { v.shaftLevel = w.water.level; }

    // 조각의 모양과 몸
    let act = ACTS[0]; for (const a of ACTS) if (p >= a[0] - .08) act = a; const i = ACTS.indexOf(act), k = Math.min(1, Math.max(0, (p - act[0]) / (act[1] - act[0])));
    const cast = n => n === 'dragon' ? this.cast : n; let shape = { a: cast(act[2]), b: cast(act[4]), k, x: act[3], y: act[5], wa: act[2], wb: act[4] }; if (this.stage) shape = this.stage.update(dt, shape) ?? shape;
    w.shards.between(shape.a, shape.b, shape.k, shape.x, shape.y); s.uWagA.value.fromArray(WAG[shape.wa] ?? WAG.still); s.uWagB.value.fromArray(WAG[shape.wb] ?? WAG.still);
    const has = name => (shape.wa === name ? 1 - shape.k : 0) + (shape.wb === name ? shape.k : 0), dragon = has('dragon'), carp = has('carp');
    this.dragon = dragon; this.carp = carp;
    w.dragon.mesh.visible = dragon > .03; w.dragon.u.uShow.value = ramp(dragon, .15, .95); w.dragon.u.uWag.value.fromArray(WAG.dragon);
    w.carp.mesh.visible = carp > .03; w.carp.u.uShow.value = ramp(carp, .15, .95); w.carp.u.uWag.value.fromArray(WAG.carp);
    s.uSwirl.value = storm ? 2.2 : 1; s.uGrav.value.y = under ? -.2 : -2; s.uWind.value.set(storm * 14, storm * 2, 0); s.uStill.value.set(0, eye.y, eye.z - 26); s.uView.value.copy(eye);
    if (star > 0) { if (this.look) this.look(this.sky); else if (tall) faceDragon(this.sky, 1.2, 241, -25); else faceDragon(this.sky, -.10); this.sky.setPosition(eye); } s.uMatA.value.copy(shape.ma ?? this.sky); s.uMatB.value.copy(shape.mb ?? this.sky);

    // 여의주와 헤엄
    this.angle += dt * 1.55; const g = this.home(p, t); if (this.dawn < 7.4) g.fromArray(DAWN(this.dawn)); else if (this.dawn < 9.4) { tmp.fromArray(DAWN(7.4)); g.lerp(tmp, 1 - ramp(this.dawn, 7.4, 9.4)); }
    // 한참 가만히 있으면 용이 다가와 들여다본다
    const come = !this.stage && !this.calm && (input.idle || 0) > 20 && (p < .3 || p > 6.8) ? 1 : 0; this.near += (come - this.near) * Math.min(1, dt * .8); if (this.near > .01) { c.updateMatrixWorld(); tmp.set(Math.sin(t * .31) * 1.9, -.5 + Math.sin(t * .47) * .8, -10.5).applyMatrix4(c.matrixWorld); g.lerp(tmp, this.near); }
    this.reach += ((input.reach || 0) - this.reach) * Math.min(1, dt * 5);
    const hold = p > 3 && p < 3.9 ? .35 : 1; if (this.reach > .001 && input.point) { c.updateMatrixWorld(); const D = p < .72 || p > 6.55 ? 27 : p < 1.58 ? 19 : p < 2.98 ? 26 : p < 3.9 ? 36 : p < 4.75 ? 36 : 32; tmp.set(input.point.x, input.point.y, .5).unproject(c).sub(c.position).normalize(); if (this.stage?.plane != null) tmp.multiplyScalar((this.stage.plane - c.position.z) / Math.min(-.05, tmp.z)).add(c.position); else tmp.multiplyScalar(D).add(c.position); if (p > 1.58 && p < 2.98) tmp.z = Math.max(-.6, tmp.z); if (under) tmp.y = Math.min(tmp.y, w.water.level - 1); g.lerp(tmp, this.reach * hold); }
    this.stage?.lead?.(g, input, dt); if (this.fresh) { this.fresh = false; this.settle(p, t); this.home(p, t); }
    w.goal.lerp(g, 1 - Math.exp(-dt * 7)); if (w.goal.distanceToSquared(g) > 900) w.goal.copy(g);
    const o = carp > .5 ? CARP : DRAGON; w.swim = { ...o, flow: p > 1.6 && p < 2.98 ? [0, -5.5, 0] : p > 3.95 && p < 4.75 ? [0, 0, 2.5] : null };
    if (p > 1.6 && p < 2.98) { w.swim.min = 5.5; w.swim.orbit = 1.2; } if (storm) { w.swim.orbit = 3; w.swim.max = 22; w.swim.turn = 2.6; }
    // 장면이 멀리 옮겨 가면 몸도 데려온다
    const head = w.spine.lead.head; if (head.distanceToSquared(w.goal) > 60 * 60) { const d = tmp.copy(w.goal).sub(head).multiplyScalar(1 - 24 / head.distanceTo(w.goal)); w.spine.trails.forEach(l => l.drift(d.x, d.y, d.z)); }

    if (this.near > .05) { w.swim.orbit = 5.2 - 3.4 * this.near; w.swim.min = 6 - 3.4 * this.near; w.swim.wave = 1.2; }
    // 번개
    this.flash = w.storm.update(dt, { active: storm > .6 && p < 3.9, calm: this.calm, onStrike: a => { this.shake = Math.max(this.shake, .6); this.onStrike?.(a); } }); this.bolt = Math.max(0, (this.bolt || 0) - dt * 2.4); this.flash = Math.max(this.flash, this.bolt * this.bolt * (this.calm ? .15 : 1)); L.uFlash.value = this.flash;
    // 노여움: 하늘이 주칠처럼 붉어진다
    this.anger = Math.max(0, this.anger - dt / 7.5); const rage = Math.min(1, this.anger * 2.2) * (this.calm ? .5 : 1); w.dragon.u.uAnger.value = rage; if (rage > 0) { L.uMoonCol.value.lerp(tmp.set(1.5, .16, .05), rage); L.uSkyTop.value.lerp(tmp.set(.22, .03, .015), rage); L.uKey.value.lerp(tmp.set(1.1, .22, .12), rage * .8); L.uRim.value.lerp(tmp.set(1.5, .25, .10), rage); }

    // 후처리
    const f = w.post.final.u, mist = MISTS.map(([c, b]) => Math.exp(-(((p - c) / b) ** 2)));
    f.uWet.value = this.wet; f.uSwim.value = this.calm ? 0 : deep; f.uVeil.value = Math.max(this.veil, ...mist);
    f.uVeilCol.value.set(...(p < 1.8 ? [.10, .20, .22] : p < 3.5 ? [.20, .25, .29] : [.12, .15, .24]));
    f.uExposure.value = p < .7 || p > 6.6 ? 1 : p < 1.6 ? 1.05 : p < 3 ? 1.1 : p < 3.95 ? 1.15 : 1; w.orbShow = 1 - star; w.orbLight = under ? 1.5 : p > 3 && p < 3.9 ? 1.5 : star > .5 ? .2 : 1;
    this.star = star; this.stage?.after?.(w, L); return this;
  }
}
