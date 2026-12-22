// 화면 위에 떠 있는 이름표: 별자리, 방위, 가야금의 구음
import { Vector3 } from '../lib/three.min.js';
import { $, h } from './dom.js';

const v = new Vector3();

export class Labels {
  constructor(world) { this.w = world; this.box = $('#labels'); this.sets = new Map(); addEventListener('resize', () => { this.mast = null; }); }
  // 인장과 소리 단추가 앉은 자리. 이름표는 이 자리를 비켜 간다
  get corners() { return this.mast ??= ['.seal', '#sound'].map(s => $(s).getBoundingClientRect()).filter(r => r.width); }
  // items: [{ at: (out: Vector3) => Vector3, text, sub, cls, tale }]. tale 은 이름을 눌렀을 때 들려줄 이야기
  set(key, items) { this.clear(key); this.sets.set(key, { show: 0, items: items.map(o => { const el = h('span', { class: o.cls ?? '' }, o.text, o.sub ? h('small', {}, o.sub) : null); this.box.append(el); return { ...o, el, on: false }; }) }); }
  clear(key) { this.sets.get(key)?.items.forEach(i => i.el.remove()); this.sets.delete(key); }
  update(key, show, room) {
    const s = this.sets.get(key); if (!s) return; if (!show && !s.show) return; s.show = show; const { camera: c } = this.w, W = this.box.clientWidth, H = this.box.clientHeight;
    for (const i of s.items) {
      let on = show; if (on) { i.at(v); if (i.up && !i.up()) on = false; v.project(c); if (v.z > 1 || Math.abs(v.x) > 1.02 || Math.abs(v.y) > 1.02) on = false; else { const x = (v.x * .5 + .5) * W, y = (.5 - v.y * .5) * H; const w = i.w ||= i.el.offsetWidth, l = i.dx?.includes('-100%') ? x - w - 16 : i.dx === '-50%' ? x - w / 2 : x + (parseFloat(i.dx) || 14); i.x = x; i.y = y; i.l = l; if (l < 4 || l + w > W - 4 || y < 18 || y > H - 20) on = false; for (const r of room?.top != null ? [room, ...this.corners] : this.corners) if (l < r.right + 6 && l + w > r.left - 6 && y > r.top - 16 && y < r.bottom + 16) on = false; i.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(${i.dx ?? '14px'}, ${i.dy ?? '-50%'})`; } }
      if (on !== i.on) { i.on = on; i.el.style.opacity = on ? 1 : 0; }
    }
  }
  // 누른 자리에서 가장 가까운, 지금 보이는 이름표. 별이나 이름을 비껴 눌러도 된다
  pick(p) {
    const x = (p.x * .5 + .5) * this.box.clientWidth, y = (.5 - p.y * .5) * this.box.clientHeight; let best = null, near = 40;
    for (const s of this.sets.values()) if (s.show) for (const i of s.items) if (i.on && i.tale) { const dx = Math.max(Math.min(i.l, i.x) - x, 0, x - Math.max(i.l + i.w, i.x)), d = Math.hypot(dx, Math.max(0, Math.abs(y - i.y) - 16)); if (d < near) { near = d; best = i; } } return best;
  }
  // 마우스가 가까이 온 이름표를 밝힌다
  point(p) { const i = this.pick(p); if (i === this.hot) return; this.hot?.el.classList.remove('hot'); i?.el.classList.add('hot'); this.hot = i; }
  // 한 번 피었다 지는 글자
  pop(text, x, y, size = 1) { const el = h('span', { class: 'pop', style: { '--lx': `${x.toFixed(1)}px`, '--ly': `${y.toFixed(1)}px`, '--ls': size } }, text); this.box.append(el); el.addEventListener('animationend', () => el.remove(), { once: true }); }
}
