// 공방의 무대들: 옻칠판(이름과 거울), 별밤
import { Vector3, Matrix4, CanvasTexture, LinearFilter, NoColorSpace } from '../lib/three.min.js';
import { panelShape } from '../shapes/panel.js';
import { ramp } from '../core/track.js';

const eye = new Vector3(), aim = new Vector3();

// 옻칠판. 용을 이루던 조각이 내려앉아 무늬와 글자가 된다
export class Plate {
  constructor(world) {
    this.w = world; this.plane = 3.2; this.at = new Vector3(0, 7.6, 0); this.m = new Matrix4(); this.f = { eye, aim, fov: 34 }; this.side = 0; this.shape = null; this.asp = 0; this.job = null; this.floor = this.brow = 0;
    this.lens = document.createElement('canvas'); this.lens.width = this.lens.height = 2;
  }
  // 아래쪽 도구판이 차지하는 높이(floor)와 위로 밀려 나간 높이(brow)를 빼고 남은 자리에 판을 놓는다
  measure(asp) {
    const H = 2 * 31 * Math.tan(17 * Math.PI / 180), W = H * asp, u = Math.min(.42, (this.floor || 210) / innerHeight), v = Math.min(.45, this.brow / innerHeight), h0 = H * (1 - u - v - .115 * (1 - v)); let w = Math.min(h0 * 1.95, W * .93), h = Math.min(h0, w * (asp < .92 ? 1.3 : .62));
    this.width = w; this.height = h; this.at.set(0, 7.6 + H * (u - v - .01) / 2 + (h0 - h) / 2 * .4, 0); this.asp = asp; this.m.makeTranslation(this.at.x, this.at.y, this.at.z);
  }
  frame(asp) { if (Math.abs(asp - this.asp) > .01) { this.measure(asp); if (this.redo) this.redo(); } eye.set(0, 8.3, 31); aim.set(0, 7.6, 0); return this.f; }
  enter() { this.from = this.now = null; this.settled = this.fromRest = false; this.clock = 0; this.w.panel.u.uSet.value = 0; }
  leave() { this.w.panel.mesh.visible = false; this.w.panel.u.uShow.value = 0; this.w.shards.material.uniforms.uImgOn.value = 0; }
  // draw 의 색은 Panel.write 를 따른다. box 는 무늬를 비워 둘 타원의 반지름
  carve(draw, box) {
    this.measure(this.asp || this.w.camera.aspect); const { panel, shards } = this.w, mask = panel.write(draw, this.width, this.height); panel.place(this.at); panel.mesh.visible = true;
    const name = 'plate' + (this.side ^= 1), cap = shards.count, s = panelShape({ w: this.width, h: this.height, mask, capacity: cap, budget: Math.min(26000, cap * .14), box: box(this.width, this.height) });
    shards.add(name, { ...s, family: 'plate', keep: s.keep }); shards.add(name + 'rest', { ...s, n: s.keep, family: 'plate', keep: s.keep });
    this.from = this.now; this.fromRest = this.settled; this.now = name; this.clock = 0; this.settled = false; panel.u.uSet.value = 0; this.kind = 'carve';
  }
  // 거울: 판 안쪽을 고운 조각으로 채우고 source() 가 주는 그림을 비춘다
  glass(source) {
    this.measure(this.asp || this.w.camera.aspect); const ratio = Math.min(1.95, Math.max(.62, (this.width - 3.2) / (this.height - 3.2))); const { panel, shards } = this.w; panel.write(() => {}, this.width, this.height); panel.place(this.at); panel.mesh.visible = true;
    let h = this.height - 3.2, w = h * ratio; if (w > this.width - 3.2) { w = this.width - 3.2; h = w / ratio; } const name = 'plate' + (this.side ^= 1), cap = shards.count;
    const s = panelShape({ w: this.width, h: this.height, capacity: cap, glass: { w, h, n: Math.min(120000, cap * .5) }, box: { rx: w / 2 + .35, ry: h / 2 + .35, square: 9 } });
    shards.add(name, { ...s, family: 'plate', keep: s.keep }); const m = shards.material.uniforms; m.uImg.value.set(this.at.x, this.at.y, w, h); m.uImgOn.value = 1; this.source = source;
    const W = ratio > 1 ? 512 : 400, H = Math.round(W / ratio), c = this.lens; c.width = W; c.height = H; this.tex?.dispose(); this.tex = new CanvasTexture(c); this.tex.colorSpace = NoColorSpace; this.tex.flipY = false; this.tex.generateMipmaps = false; this.tex.minFilter = this.tex.magFilter = LinearFilter; m.tImg.value = this.tex;
    this.from = this.now; this.fromRest = this.settled; this.now = name; this.clock = 0; this.settled = false; panel.u.uSet.value = 0; this.kind = 'glass';
  }
  update(dt, base) {
    const p = this.w.panel, leaving = this.leaving; this.clock += dt; p.u.uShow.value = leaving ? Math.min(p.u.uShow.value, ramp(this.k, .1, .8)) : Math.max(p.u.uShow.value, ramp(this.t, .15, 1.5));
    if (!this.now) return base;
    if (this.kind === 'glass' && this.source && !leaving) { const g = this.lens.getContext('2d'); if (this.source(g, this.lens.width, this.lens.height)) this.tex.needsUpdate = true; }
    if (leaving) { p.u.uSet.value = Math.min(p.u.uSet.value, this.k); return { ...base, a: this.now + (this.settled ? 'rest' : ''), b: base.b, k: 1 - ramp(this.k, .15, 1), x: 0, y: 0, wa: 'still', wb: base.wb, ma: this.m, mb: this.m }; }
    const k = ramp(this.clock, .1, 1.7), carve = this.kind === 'carve'; this.settled = carve && this.clock > 3.4;
    if (carve) p.u.uSet.value = ramp(this.clock, 2.7, 4.6);
    const s = { x: 0, y: 0, wb: 'still', ma: this.m, mb: this.m };
    if (this.settled) return { ...s, a: this.now, b: this.now + 'rest', k: ramp(this.clock, 3.4, 5.2), wa: 'still' };
    if (this.from) return { ...s, a: this.from + (this.fromRest ? 'rest' : ''), b: this.now, k, wa: 'still' };
    return { ...s, a: base.b, b: this.now, k, wa: base.wb, ma: base.ma };
  }
}
