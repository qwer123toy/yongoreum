// 앱: 스크롤, 손끝, 연출, 소리, 공방을 매 순간 잇는다
import { Vector3, Vector2 } from '../lib/three.min.js';
import { $, $$, h, store, wait } from './dom.js';
import { Scroll } from './scroll.js';
import { Input } from './input.js';
import { Director } from './director.js';
import { Bench } from './bench.js';
import { SoundButton } from './bell.js';
import { Labels } from './labels.js';
import { moon } from '../almanac.js';
import { DRAGON, ANTARES } from '../data/stars.js';
import { starDirection, tale } from '../shapes/stars.js';
import { nineShape, LITTLE } from '../shapes/nine.js';
import { about } from './about.js';
import { radius } from '../shards/anatomy.js';

const v = new Vector3(), q = new Vector3(), root = document.documentElement, Q = new URLSearchParams(location.search);

export class App {
  constructor(world, { Pace, Hud, calm }) {
    this.world = world; this.canvas = world.renderer.domElement; this.skin = 0; this.away = false; this.director = new Director(world); this.scroll = new Scroll(); this.input = new Input(); this.hud = new Hud(this.scroll); this.sound = null; this.fixed = null; this.curtain = null; this.calm = calm; this.running = false; this.paused = false; this.flow = 1; this.hooks = new Set(); this.labels = new Labels(world); this.bench = new Bench(this); this.bell = new SoundButton(this);
    this.pace = new Pace(world.tier, s => this.resize(s), share => { world.share = share; }); world.moon.u.uPhase.value = moon(new Date()).phase;
    this.input.onTap = p => this.tap(p); this.input.onBurst = (p, k) => this.burst(k); this.director.onStrike = () => this.sound?.thunder(.9, .25); this.director.onSurface = under => { this.sound?.splash(under ? .5 : .8); };
    this.input.onKey = e => this.key(e); this.scroll.onLand = () => { this.director.fresh = true; }; $('#about-open').addEventListener('click', () => about(this)); $('.skip').addEventListener('click', () => setTimeout(() => $('#chest button').focus(), 1700)); this.keys = []; this.stars();
    addEventListener('resize', () => { clearTimeout(this.sizing); this.sizing = setTimeout(() => { this.resize(); if (this.running && !this.paused) this.world.draw(); }, 90); }); this.resize();   // 크기를 바꾸면 그림판이 비므로 그 자리에서 다시 그린다
    addEventListener('hashchange', () => { const p = this.named; if (p != null) this.scroll.go(p, this.calm); });
  }
  // 주소에 붙은 장면 이름(#gureum)이 가리키는 자리. 구역의 머리가 아니라 글이 보이는 곳이다
  get named() { const a = location.hash.length > 1 && $$('#climb a').find(a => a.hash === location.hash); return a ? +a.dataset.p : null; }
  arrive() { const p = this.named; if (p && performance.getEntriesByType('navigation')[0]?.type === 'navigate' && Math.abs(this.scroll.read() - p) < .8) scrollTo(0, this.scroll.at(p)); }
  set calm(v) { this._calm = v; this.director.calm = v; this.hud.calm = v; } get calm() { return this._calm; }
  resize(scale) { const w = this.width = this.size?.w ?? innerWidth, h = this.height = this.size?.h ?? innerHeight; scale ??= this.pace.fit(w, h); this.world.resize(w, h, scale); }
  // 첫 장면에 필요한 것만 굽고 시작한다. 나머지는 여는 장면이 흐르는 동안 뒤에서 굽는다
  async prepare(step) {
    this.arrive(); const deep = this.scroll.read() > .35; await this.world.bake(true); step(.7); if (deep) await this.rest(); step(1); if (!deep && !this.guest) this.later = this.rest().catch(e => console.warn('용오름: 뒤 장면을 다 받지 못했습니다.', e));
  }
  async rest() {
    const w = this.world, r = w.renderer, calm = () => new Promise(ok => (window.requestIdleCallback ?? setTimeout)(ok, { timeout: 300 }));
    await w.bake(false); this.deep = true; w.volume.warm?.(); await calm();
    const art = () => w.screen.load(w.tier.art, async m => { for (const k of ['tColor', 'tRelief']) { r.initTexture(m.material.uniforms[k].value); await calm(); } }); await art().catch(() => wait(5000).then(art)); if (w.screen.layers[0]) await r.compileAsync(w.screen.group, w.camera); this.whole = true;
  }
  start({ guest = false } = {}) {
    if (guest) { this.fixed = 7; root.classList.add('guest'); } const w = this.world, d = this.director; this.scroll.measure(); this.arrive(); this.scroll.p = this.scroll.goal = this.scroll.read(); const home = this.scroll.p < .2 && !guest, top = home && !this.calm; d.wet = 0; d.shake = 0; w.time = 0;
    if (top) { d.dawn = 0; w.spine.lead.place(new Vector3(-3, -13, -13), new Vector3(0, 1, .05)); w.goal.set(-3, -1, -13); w.shards.scatter((i, p, vel, o) => { const a = Math.random() * 6.283, r = 3 + 46 * Math.sqrt(Math.random()); p.set([Math.cos(a) * r, -5.5 - Math.random() * 2, Math.sin(a) * r - 12, -Math.random() * .9], o); vel.set([0, 5 + 9 * Math.random(), 0, 0], o); }); }
    $('#intro').classList.add('gone'); setTimeout(() => $('#intro').remove(), 1700);
    // 여는 순서는 그려진 시간을 따른다. 가려진 탭에서 열렸으면 보이기 시작한 때부터 이어진다
    let seen = 0; const cue = dt => { seen += dt; if (root.classList.contains('wait') && (seen > (top ? 3.3 : .3) || this.scroll.p > .3)) root.classList.remove('wait'); if (seen < 7.6 || this.hud.grave) return; this.hooks.delete(cue); if (home && !this.bench.now && this.scroll.p < .3) this.hud.hint(matchMedia('(pointer: coarse)').matches ? '화면을 짚으면 용이 여의주를 쫓아옵니다' : '여의주를 움직여 보세요. 용이 쫓아옵니다', { id: 'pearl' }); }; this.hooks.add(cue);
    this.run(window);
  }
  // 그리는 박자를 win 의 화면에 맞춘다. 작은 창으로 나가면 그 창이 박자를 준다.
  // 아주 빠른 화면(200Hz 이상, 휴대폰은 120Hz)에서는 한 박자씩 걸러 그려 열과 전기를 아낀다
  run(win) {
    this.running = true; this.last = null; const turn = this.turn = {}, least = matchMedia('(pointer: coarse)').matches ? 10.5 : 5.4; const loop = now => { if (this.turn !== turn) return; win.requestAnimationFrame(loop); if (this.last != null && now - this.last < least) return; const ms = this.last == null ? 16 : now - this.last; this.last = now; if (this.paused) return; if (!this.freeze) this.pace.tick(ms); this.frame(Math.min(.05, Math.max(.001, ms / 1000)), performance.now()); }; win.requestAnimationFrame(loop);
  }
  // 지금 장면을 원하는 크기로 한 장 그려 돌려준다
  shoot(W, H) {
    const { world: w, director: d } = this, cv = document.createElement('canvas'), still = { ...this.input, reach: this.input.reach }; cv.width = W; cv.height = H; w.resize(W, H, 1); d.update(this.p, 1e-4, still); w.draw(); cv.getContext('2d').drawImage(this.canvas, 0, 0, W, H); this.resize(); d.update(this.p, 1e-4, still); w.draw(); return cv;
  }
  // 재료 바꾸기: 흩어진 조각이 새 옷을 입고 모인다. 0 자개 1 금 2 청자 3 먹
  dress(i) {
    if (i === this.skin) return; const w = this.world, L = w.light.uSkin, ink = w.post.final.u.uInk, a = L.value, b = i, x = ink.value, y = i === 3 ? 1 : 0; this.skin = i; let t = 0; const s = w.shards.sim.u; s.uBlast.value.set(w.goal.x, w.goal.y, w.goal.z, this.calm ? 0 : .95); s.uBlastR.value = 34; this.sound?.bell([4, 9, 7, 2][i], .8); this.sound?.shimmer(.9); this.hooks.delete(this.dressing);
    const f = this.dressing = dt => { t += dt; const k = Math.min(1, Math.max(0, (t - .25) / .7)), e = k * k * (3 - 2 * k); L.value = a + (b - a) * e; ink.value = x + (y - x) * e; if (k > .5) root.classList.toggle('ink', i === 3); if (k >= 1) this.hooks.delete(f); }; this.hooks.add(f);
  }
  // 청룡 장면의 별 이름
  stars() { const e = this.world.camera.position, m = this.director.sky, at = i => out => starDirection(i, m, out).multiplyScalar(96).add(e); this.labels.set('sky', [...DRAGON.map(f => ({ at: at(f.stars[0]), text: f.name, sub: f.part, tale: tale(f) })), { at: at(ANTARES), text: '용의 심장', cls: 'heart', dx: 'calc(-100% - 16px)', tale: tale(DRAGON[4]) }]); }
  // 자판으로 '용'(ㅇ ㅛ ㅇ)이라고 쓰거나, 오래된 비밀 차례를 누르면 아홉 마리가 모인다
  key(e) {
    if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || e.repeat || this.director.stage) return; this.keys.push(e.code); if (this.keys.length > 10) this.keys.shift(); const s = this.keys.join(' ');
    if (s.endsWith('KeyD KeyY KeyD') || s === 'ArrowUp ArrowUp ArrowDown ArrowDown ArrowLeft ArrowRight ArrowLeft ArrowRight KeyB KeyA') { this.keys.length = 0; this.nine(); }
  }
  nine() {
    const w = this.world, d = this.director, on = d.cast !== 'nine', g = w.dragon.mesh.geometry; if (on) { if (!w.shards.shapes.nine) w.shards.add('nine', nineShape(w.creatures.dragon.shards, w.shards.count)); w.spine.setCount(9); w.dragon.u.uLittle.value = LITTLE; g.instanceCount = 9; d.cast = 'nine'; } else { d.cast = 'dragon'; g.instanceCount = 1; w.spine.setCount(1); }
    this.sound?.roar(); this.sound?.gong(.8); d.shake = Math.max(d.shake, this.calm ? 0 : .9); this.hud.hint(on ? (d.dragon > .5 ? '아홉 마리 용이 모였습니다' : '아홉 마리 용이 구름 위에서 기다립니다') : '다시 한 마리가 되었습니다', { once: false, hold: 4200 });
  }
  // 하늘에서 여의주로 벼락이 내리친다. 손뼉을 아무리 자주 쳐도 번쩍임이 1초에 두 번을 넘지 않는다
  bolt() {
    const now = performance.now(); if (now - (this.struck ?? -1e4) < 1300) return; this.struck = now;
    const w = this.world, s = w.shards.sim.u, g = w.goal; w.storm.strike(new Vector3(g.x + (Math.random() - .5) * 16, g.y + 26, g.z - 5), g.clone(), .10); this.director.bolt = 1; this.director.shake = Math.max(this.director.shake, 1.2); s.uBlast.value.set(w.goal.x, w.goal.y, w.goal.z, 1.2); s.uBlastR.value = 40; this.sound?.thunder(1, .05); }
  frame(dt, now) {
    const { world: w, director: d, scroll, input, sound, hud } = this; input.update(dt, now); let p = scroll.update(dt); if (!this.deep && p > .46) p = .46; if (this.curtain) { const c = this.curtain; c.t += dt; if (!c.done && c.t > .5) { c.done = true; c.fn(); d.fresh = true; } if (c.t > 1.4) this.curtain = null; } d.veil = Math.max(scroll.veil, this.curtain ? Math.min(1, this.curtain.t / .45, (1.35 - this.curtain.t) / .75) : 0) * 1.05; if (this.fixed != null) p = this.fixed;
    // 움직임 줄이기: 손을 대지 않는 동안 세상이 천천히 흐른다
    const busy = !this.calm || this.bench.now || d.stage || scroll.leap || input.idle < .5 || Math.abs(p - this.p) > 1e-4; this.flow += ((busy ? 1 : .22) - this.flow) * Math.min(1, dt * (busy ? 5 : 1.1)); const flow = dt * this.flow;
    const out = scroll.wayOut(dt); if (out != null && this.fixed == null && this.deep && !this.bench.now) scroll.go(out, this.calm);
    this.p = p; for (const f of this.hooks) f(dt, now, p);
    d.update(p, flow, input); const s = w.shards.sim.u; s.uHold.value = input.hold; w.orb.u.uCharge.value = input.hold; s.uGust.value = Math.min(1, input.gust); if (input.gust > .02) { s.uWind.value.x += input.wind.x; s.uWind.value.y += input.wind.y; s.uWind.value.z += input.wind.z ?? 0; }
    this.link?.view(); w.step(flow); w.draw(); this.follow?.(dt, now); hud.update(p, !!scroll.leap && !scroll.leap.done); this.whisper(p); this.labels.update('sky', p > 5.93 && p < 6.42 && this.fixed == null && !scroll.leap, hud.room()); if (!input.touch) this.labels.point(input.goal);
    if (sound) { sound.setProgress(p); sound.setTension(input.hold); sound.update(); } this.bell.update(w.time);
  }
  // 장막을 치고 그 사이에 fn 을 한다. 내려오는 중에 또 부르면 앞에 맡은 일까지 함께 하고, 걷히는 중이면 그 자리에서 다시 내린다
  cut(fn) { if (this.calm) { fn(); this.director.fresh = true; return; } const c = this.curtain; this.curtain = c && !c.done ? { t: c.t, fn: () => { c.fn(); fn(); } } : { t: c ? .45 * Math.min(1, Math.max(0, (1.35 - c.t) / .75)) : 0, fn }; }
  // 화면의 한 점이 물이나 구름 윗면에 닿는 자리
  surface(p) { const c = this.world.camera, y = this.world.cloudTop ?? this.world.water.level; v.set(p.x, p.y, .5).unproject(c).sub(c.position).normalize(); const t = (y - c.position.y) / v.y; return t > 0 && t < 90 ? v.multiplyScalar(t).add(c.position) : null; }
  tap(p) {
    if (this.onTap?.(p)) return; const w = this.world, star = this.labels.pick(p); if (star) { this.hud.hint(star.tale, { once: false, hold: 8000 }); this.sound?.bell(7, .6); return; } if (this.scales(p)) return; const at = this.surface(p); if (at) { w.water.drop(at.x, at.z, 1.5, -.5); this.sound?.splash(.22); }
    w.shards.sim.u.uBlast.value.set(w.goal.x, w.goal.y, w.goal.z, .45); w.shards.sim.u.uBlastR.value = 7; this.sound?.shimmer(.5);
  }
  burst(k) { const w = this.world, s = w.shards.sim.u; if (this.onBurst?.(k)) return; s.uBlast.value.set(w.goal.x, w.goal.y, w.goal.z, .55 + 1.25 * k); s.uBlastR.value = 7 + 16 * k; this.director.shake = Math.max(this.director.shake, .4 + 1.3 * k); w.water.drop(w.goal.x, w.goal.z, 3 + 3 * k, -1.2 * k); this.sound?.burst(.35 + .65 * k); this.input.hold *= .4; if (navigator.vibrate) navigator.vibrate(20 + 50 * k); }
  // 역린: 턱 밑의 거꾸로 난 비늘
  scales(p) {
    const d = this.director, w = this.world; if (d.dragon < .9 || d.star > .1 || d.anger > .05 || d.stage) return false; const c = w.camera, i = Math.round(2.1 / w.spine.gap) * 4, a = w.spine.data; q.set(a[i], a[i + 1], a[i + 2]); const r = radius(2.1) * 1.3, dist = q.distanceTo(c.position); q.project(c);
    const k = r / (dist * Math.tan(c.fov * Math.PI / 360)), dx = (q.x - p.x) * c.aspect, dy = q.y - p.y; if (q.z > 1 || Math.hypot(dx, dy) > Math.max(k, .055)) return false; this.rage(); return true;
  }
  rage() { this.director.enrage(); this.sound?.roar(); this.sound?.thunder(.8, .1); const w = this.world, s = w.shards.sim.u; s.uBlast.value.set(w.goal.x, w.goal.y, w.goal.z, .5); s.uBlastR.value = 40; this.hud.hint('역린을 건드렸습니다', { once: false, hold: 4200 }); if (navigator.vibrate) navigator.vibrate([60, 40, 120]); }
  // 장면마다 한 번, 알아두면 좋은 것을 일러 준다
  whisper(p) {
    if (this.bench.now || this.fixed != null) return;
    const t = this.world.time, fine = !this.input.touch, say = (a, b, text, id) => { if (p > a && p < b && Math.abs(this.scroll.speed) < .2 && !this.director.stage) this.hud.hint(text, { id }); };
    if (t > 22 && this.input.hold < .1) say(-1, .25, fine ? '마우스를 꾹 눌러 기운을 모았다가 놓아 보세요' : '꾹 눌러 기운을 모았다가 놓아 보세요', 'hold'); if (t > 12) say(1.95, 2.3, '여의주로 폭포를 갈라 보세요', 'part'); say(4.2, 4.5, '용을 구름 가까이 몰아 보세요. 지나간 자리가 갈라집니다', 'cloud'); if (fine) say(5.25, 5.45, '마우스를 움직여 그림 속을 둘러보세요', 'art'); say(6.28, 6.4, '별 이름을 누르면 옛이야기를 들려줍니다', 'star');
  }
}
