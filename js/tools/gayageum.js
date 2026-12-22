// 가야금: 못 위에 열두 줄을 걸고 손끝으로 뜯는다
import { h } from '../app/dom.js';
import { Vector3 } from '../lib/three.min.js';
import { Strings, GUEUM } from '../world/strings.js';

const KEYS = ['KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyY', 'KeyU', 'KeyI', 'KeyO', 'KeyP', 'BracketLeft', 'BracketRight'], v = new Vector3();

export default async function gayageum(t) {
  const { app, world: w } = t, fine = matchMedia('(pointer: fine)').matches, s = new Strings(w.light, w.camera); s.u.uPixel = w.shards.material.uniforms.uPixel; s.wires.material.uniforms.uPixel = s.u.uPixel;
  await w.renderer.compileAsync(s.group, w.camera, w.scene); if (t.closed) return s.dispose(); w.clocks.push(s.u); w.scene.add(s.group); t.note(fine ? '줄 위로 마우스를 스쳐 보세요. 자판 Q부터 ]까지가 열두 줄입니다.' : '줄 위를 손가락으로 쓸어 보세요.');
  const eye = s.eye, aim = new Vector3(), last = { x: 0, y: 5, z: -14, k: 0 }; let shape = 0, song = null;
  t.stage({
    frame(asp) { const fov = asp < .92 ? 58 : 40; if (Math.abs(asp - shape) > .004) { shape = asp; s.layout(asp, fov); } 
      // 눕힌 휴대폰처럼 낮은 화면에서는 도구판이 가리는 만큼 더 내려다보아 맨 아랫줄까지 손이 닿게 한다
      const deg = Math.PI / 180, free = 1 - 2 * Math.min(.45, t.plate.floor / innerHeight), low = (asp < .92 ? 27 : 21.5) + 1.8 - Math.atan(free * Math.tan(fov * deg / 2)) / deg;
      aim.set(0, eye.y - Math.tan(Math.max(asp < .92 ? 13 : 10.5, low) * deg) * 27, 0); return { eye, aim, fov };
    },
    update(dt, base) { s.update(dt, Math.min(1, this.t / 1.6) * (this.leaving ? this.k : 1)); return base; },
    lead(g, input, dt) { const n = w.time; last.k *= Math.exp(-dt * .55); g.set(Math.sin(n * .37) * 12, 3.6 + Math.sin(n * .53) * 2.2, -17 + Math.sin(n * .29) * 4); v.set(last.x, last.y, last.z); g.lerp(v, Math.min(1, last.k)); },
    leave() { const i = w.clocks.indexOf(s.u); if (i >= 0) w.clocks.splice(i, 1); s.dispose(); },
  });
  // 줄 하나를 뜯는다. 기러기발 왼쪽을 건드리면 음이 꺾인다
  const pluck = (i, vel, x, quiet) => { const r = s.rows[i]; if (r.z === undefined) return; x ??= r.x + (r.len - r.x) * (.22 + .2 * Math.random()); const left = x < r.x; s.pluck(i, vel, left ? r.x + (r.len - r.x) * .3 : x); if (!quiet) app.sound?.pluck(i, vel, left ? 1.2 : 0); w.water.drop(x, r.z, 1.1 + r.amp, -.20 - .25 * vel);
    v.set(r.x, s.level + r.h, r.z).project(w.camera); app.labels.pop(GUEUM[i], (v.x * .5 + .5) * innerWidth, (.5 - v.y * .5) * innerHeight - 8, .8 + .5 * vel + i * .02); last.x = Math.max(-17, Math.min(17, x * .75)); last.y = .5 + (i / 11) * 6.5; last.z = -15; last.k = 1.15; app.input.idle = 0; };
  const hands = new Map(), ui = e => e.target.closest?.('#tool, #mast, dialog'), at = e => ({ x: e.clientX / innerWidth * 2 - 1, y: 1 - e.clientY / innerHeight * 2, t: performance.now() });
  const sweep = e => { const q = at(e), p = hands.get(e.pointerId); hands.set(e.pointerId, q); if (!p || ui(e) || (e.pointerType !== 'mouse' && !e.buttons)) return; const d = Math.hypot((q.x - p.x) * w.camera.aspect, q.y - p.y), vel = Math.min(1, .28 + d / Math.max(.008, (q.t - p.t) / 1000) * .11), hit = []; for (let i = 0; i < 12; i++) { const m = s.at(i, p.x), n = s.at(i, q.x), f = p.y - m.y, g = q.y - n.y; if (f * g < 0) { const k = f / (f - g); hit.push([k, i, m.x + (n.x - m.x) * k]); } } hit.sort((a, b) => a[0] - b[0]).forEach(([, i, x]) => pluck(i, vel, x)); };
  t.on(window, 'pointermove', sweep); t.on(window, 'pointerdown', e => { const q = at(e); hands.set(e.pointerId, q); if (ui(e)) return; let best = null; for (let i = 0; i < 12; i++) { const m = s.at(i, q.x), d = Math.abs(m.y - q.y); if (d < (e.pointerType === 'mouse' ? .022 : .04) && (!best || d < best.d)) best = { d, i, x: m.x }; } if (best) pluck(best.i, .78, best.x); }); for (const k of ['pointerup', 'pointercancel']) t.on(window, k, e => { if (e.pointerType !== 'mouse') hands.delete(e.pointerId); });
  t.on(window, 'keydown', e => { const i = KEYS.indexOf(e.code); if (i < 0 || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return; e.preventDefault(); pluck(i, e.shiftKey ? 1 : .72); });
  app.input.locked = true; app.onTap = () => true;
  const play = h('button', { type: 'button', class: 'key main', onclick: async () => { if (song) { app.sound?.stopArirang(); return drop(); } play.disabled = true; const on = await app.bell.need(); play.disabled = false; if (t.closed) return; const list = on ? app.sound.playArirang() : []; if (!list.length) return t.say('소리를 켤 수 없어 들려주지 못했습니다'); song = { list, i: 0, t0: performance.now(), end: Math.max(...list.map(n => n.t + n.dur)) * 1000 + 600 }; play.textContent = '아리랑 멈추기'; } }, '아리랑 들려주기');
  // 소리를 끄거나 다른 탭으로 가면 노래도 거기서 끝난다
  const drop = () => { song = null; play.textContent = '아리랑 들려주기'; }; t.on(document, 'visibilitychange', () => { if (document.hidden && song && !app.away) drop(); });
  t.every((dt, now) => { if (!song) return; if (!app.sound?.on && !app.bell.busy) return drop(); while (song.i < song.list.length && now - song.t0 >= song.list[song.i].t * 1000) { const n = song.list[song.i++]; pluck(n.string, .55 + .3 * Math.random(), undefined, true); } if (now - song.t0 > song.end) drop(); });
  t.put(h('div', { class: 'row' }, play, h('p', { class: 'fine grow' }, '줄마다 떠오르는 글자는 가야금 소리를 입으로 흉내 낸 구음입니다. 기러기발 왼쪽을 건드리면 음이 꺾입니다.')));
  app.bell.need(); setTimeout(() => { if (!t.closed) [0, 3, 4, 6, 7, 9, 11].forEach((i, k) => setTimeout(() => !t.closed && pluck(i, .5), k * 95)); }, 1700);
  return () => { if (song) app.sound?.stopArirang(); };
}
