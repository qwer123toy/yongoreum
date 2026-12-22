// 창 잇기: 열려 있는 창들이 바탕 화면 뒤의 못 하나를 함께 들여다본다.
// 여의주를 쥔 창(마지막으로 마우스가 지나간 창)이 용의 자리와 시각을 매 순간 알려 준다
const ME = Math.random().toString(36).slice(2), GLIDE = 1.5;

export class Link {
  constructor(app, { guest = false } = {}) {
    this.app = app; this.guest = guest; this.peers = new Map(); this.e = 0; this.want = 1; this.lead = !guest; this.born = this.lastSeen = performance.now(); this.onChange = () => {}; if (app.link) { this.e = app.link.e; app.link.yield(); }   // 닫히는 중이던 것이 있으면 이어받는다
    this.wire = new BroadcastChannel('yongoreum'); this.wire.onmessage = e => this.#hear(e.data); this.hook = (dt, now) => this.#tick(dt, now); app.hooks.add(this.hook); app.follow = () => this.#after();
    this.gone = new AbortController(); addEventListener('pointermove', () => this.#take(), { passive: true, signal: this.gone.signal }); addEventListener('pagehide', () => this.wire.postMessage({ k: 'bye', id: ME }), { signal: this.gone.signal }); this.#hello(); this.timer = setInterval(() => this.#hello(), 600);
  }
  get count() { return this.peers.size + 1; }
  #hello() { const now = performance.now(); let gone = false; for (const [id, p] of this.peers) if (now - p.at > 2600) { this.peers.delete(id); gone = true; } if (gone) this.onChange(this.count); this.wire.postMessage({ k: 'hi', id: ME, guest: this.guest }); if (this.want && !this.lead && now - this.lastSeen > 1500) this.#take(); }
  // 갓 뜬 손님 창은 주인 창의 소식을 들을 때까지 여의주를 쥐지 않는다
  #take() { if (this.lead || !this.want || (this.guest && !this.frame && performance.now() - this.born < 1500)) return; this.lead = true; this.app.world.spine.lead.adopt(this.app.world.spine.data, this.app.world.spine.gap); this.wire.postMessage({ k: 'lead', id: ME }); }
  #hear(m) {
    if (m.id === ME) return; const fresh = !this.peers.has(m.id); if (m.k === 'bye') { this.peers.delete(m.id); this.onChange(this.count); return; } if (m.k === 'end') { if (this.guest) window.close(); return; } this.peers.set(m.id, { at: performance.now(), guest: m.guest ?? this.peers.get(m.id)?.guest }); if (fresh) { this.onChange(this.count); this.#hello(); }
    if (m.k === 'lead') this.lead = false; else if (m.k === 'f') { if (this.lead && m.id > ME) return; this.lead = false; this.lastSeen = performance.now(); this.frame = m; }
  }
  #tick(dt) {
    const { app } = this, w = app.world; this.e = Math.min(1, Math.max(0, this.e + (this.want ? dt : -dt) / GLIDE)); if (!this.want && this.e <= 0) { this.#drop(); return; }
    if (!this.lead && this.frame) { const f = this.frame; if (f.skin !== app.skin) app.dress(f.skin); if (f.nine !== (app.director.cast === 'nine')) app.nine(); w.remote = f.s; w.remoteGoal = f.g; w.time += (f.t - w.time) * (Math.abs(f.t - w.time) > .5 ? 1 : .25); app.input.hold = f.h; app.input.reach = 0; app.input.idle = 0; } else w.remote = null;
  }
  // 연출이 카메라를 놓은 뒤: 창이 놓인 자리만큼 화면을 옮긴다
  view() {
    const c = this.app.world.camera, W = innerWidth, H = innerHeight, sw = screen.width, sh = screen.height, ox = screen.availLeft ?? 0, oy = screen.availTop ?? 0, k = this.e * this.e * (3 - 2 * this.e), x = screenX - ox + (outerWidth - W) / 2, y = screenY - oy + (outerHeight - H) - (outerWidth - W) / 2, m = (a, b) => a + (b - a) * k;
    c.setViewOffset(m(W, sw), m(H, sh), m(0, x), m(0, y), W, H); this.app.world.zoom = m(H, sh) / H;
  }
  #after() { const { app } = this, w = app.world; if (this.lead && this.want && this.peers.size) this.wire.postMessage({ k: 'f', id: ME, t: w.time, h: app.input.hold, g: w.goal.toArray(), s: w.spine.data.slice(0, 4096), skin: app.skin, nine: app.director.cast === 'nine' }); }
  close() { this.want = 0; this.wire.postMessage({ k: 'end', id: ME }); }
  yield() { clearInterval(this.timer); this.gone.abort(); this.wire.close(); this.app.hooks.delete(this.hook); }
  #drop() { const { app } = this, c = app.world.camera; this.yield(); app.follow = null; app.link = null; app.world.remote = null; app.world.zoom = 1; c.clearViewOffset(); c.aspect = app.width / app.height; c.updateProjectionMatrix(); if (!this.lead) app.world.spine.lead.adopt(app.world.spine.data, app.world.spine.gap); }
}
