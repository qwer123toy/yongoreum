// 스크롤 자리를 이야기의 진행도 p 로 바꾼다. 멀리 건너뛸 때는 장막을 치고 옮긴다
import { $$ } from './dom.js';

// 물안개를 피워 장면을 바꿔 끼우는 자리와 안개의 너비
export const MISTS = [[1.56, .052], [3, .045], [3.95, .045]];

export class Scroll {
  constructor() {
    this.sections = $$('main section[data-p]').map(el => { const [a, b] = el.dataset.p.split(' ').map(Number); return { el, a, b }; });
    this.p = this.goal = 0; this.veil = 0; this.speed = 0; this.leap = null; this.keys = []; this.way = 1; this.lost = 0; this.held = false;
    this.measure(); const page = document.documentElement; addEventListener('scroll', () => { if (!this.settling && innerWidth === this.wide && page.scrollHeight === this.tall) { const g = this.read(); if (g !== this.goal) this.way = g > this.goal ? 1 : -1; this.goal = g; } }, { passive: true });
    for (const kind of ['touchstart', 'touchend', 'touchcancel']) addEventListener(kind, e => { this.held = e.touches.length > 0; }, { passive: true });
    for (const kind of ['wheel', 'touchstart', 'keydown', 'pointerdown']) addEventListener(kind, () => { this.tween = null; clearTimeout(this.settling); this.settling = 0; }, { passive: true });
    // 글자판이 올라오거나 기기를 돌려 장면의 높이가 달라져도 보던 장면에 머문다. 브라우저가 뒤늦게 자리를 옮기므로 잠시 붙들어 둔다
    const land = () => { this.measure(); scrollTo(0, this.at(this.kept)); this.goal = this.kept; }; let first = true;
    new ResizeObserver(() => {
      if (first) { first = false; this.measure(); this.goal = this.read(); return; }
      if (!this.settling) this.kept = this.goal; clearTimeout(this.settling); this.settling = setTimeout(() => { land(); this.settling = 0; }, 320); land();
    }).observe(page);
    // 휴대폰의 주소창이 접히고 펴질 때는 문서 높이가 그대로라 위에서 알아채지 못한다. 끝자리만 다시 잰다
    addEventListener('resize', () => { if (innerWidth === this.wide && page.scrollHeight === this.tall) { this.measure(); if (!this.settling) this.goal = this.read(); } });
  }
  measure() {
    this.wide = innerWidth; this.tall = document.documentElement.scrollHeight; const end = Math.max(1, this.tall - innerHeight);
    this.keys = this.sections.map(s => [Math.min(s.el.offsetTop, end), s.a]); this.keys.push([end, this.sections.at(-1).b]);
  }
  read(y = scrollY) {
    const k = this.keys; let i = 0; while (i < k.length - 2 && y >= k[i + 1][0]) i++;
    const [y0, p0] = k[i], [y1, p1] = k[i + 1]; return p0 + (p1 - p0) * Math.min(1, Math.max(0, (y - y0) / Math.max(1, y1 - y0)));
  }
  // 진행도 p 가 되는 스크롤 자리
  at(p) { const k = this.keys; let i = 0; while (i < k.length - 2 && p > k[i + 1][1]) i++; const [y0, p0] = k[i], [y1, p1] = k[i + 1]; return y0 + (y1 - y0) * (p - p0) / (p1 - p0); }
  go(p, calm) {
    this.tween = null; if (!this.leap && Math.abs(p - this.p) < .01 && Math.abs(p - this.goal) < .01) return;
    if (Math.abs(p - this.p) > 1.15 || calm) { this.leap = { p, t: 0 }; return; }
    const from = scrollY, ms = 1100 + Math.abs(p - this.p) * 1500, t0 = performance.now(), run = this.tween = now => { if (this.tween !== run) return; const t = Math.min(1, (now - t0) / ms), e = t < .5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2; scrollTo(0, from + (this.at(p) - from) * e); if (t < 1) requestAnimationFrame(run); else this.tween = null; };
    requestAnimationFrame(run);
  }
  // 안개 한가운데에 멈춰 서면 아무것도 보이지 않는다. 잠시 기다렸다가 가던 쪽의 맑은 자리를 알려 준다
  wayOut(dt) {
    const m = MISTS.find(([c, w]) => Math.abs(this.p - c) < w * .8), rest = m && !this.held && !this.tween && !this.leap && !this.settling && Math.abs(this.goal - this.p) < .002;
    this.lost = rest ? this.lost + dt : 0; if (this.lost < .7) return null; this.lost = 0; return m[0] + this.way * m[1] * 2.1;
  }
  update(dt) {
    // 막대를 끌거나 End 키를 눌러 멀리 뛴 때
    if (!this.leap && Math.abs(this.goal - this.p) > 1.5) this.leap = { p: this.goal, t: 0, native: true };
    if (this.leap) {
      const l = this.leap; l.t += dt; if (l.native) l.p = this.goal;
      if (l.t < .55) this.veil = Math.min(1, l.t / .5);
      else { if (!l.done) { l.done = true; if (!l.native) scrollTo(0, this.at(l.p)); this.goal = l.native ? this.goal : l.p; this.p = this.goal; this.onLand?.(); } this.veil = Math.max(0, 1 - (l.t - .7) / .8); if (l.t > 1.5) { this.leap = null; this.veil = 0; } }
      if (!l.done) return this.p;
    }
    const old = this.p; this.p += (this.goal - this.p) * (1 - Math.exp(-dt * 4.6)); if (Math.abs(this.goal - this.p) < 1e-4) this.p = this.goal;
    this.speed = (this.p - old) / Math.max(dt, 1e-3); return this.p;
  }
}
