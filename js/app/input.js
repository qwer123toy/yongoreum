// 손끝: 마우스, 터치, 기울기, 창 흔들기, 그리고 맨손(카메라). 모두 여의주 하나로 모인다
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const UI = 'a, button, input, select, dialog, #tool, #chest';

export class Input {
  constructor() {
    this.nx = this.ny = 0; this.point = { x: 0, y: 0 }; this.reach = 0; this.hold = 0; this.holding = false; this.idle = 0; this.gust = 0; this.wind = { x: 0, y: 0 };
    this.hand = null; this.touch = matchMedia('(pointer: coarse)').matches; this.locked = false; this.onTap = this.onBurst = this.onKey = () => {}; this.onStroke = null;
    this.goal = { x: 0, y: 0 }; this.last = -1e9; this.press = null; this.tilt = null;
    const at = e => { this.goal.x = e.clientX / innerWidth * 2 - 1; this.goal.y = 1 - e.clientY / innerHeight * 2; };
    // 도구판 위에서 단추를 고르는 동안에는 여의주를 그대로 둔다. 용이 판 뒤로 숨지 않는다
    addEventListener('pointermove', e => { this.wake(); if (!this.press && e.target.closest?.('#tool')) return; const px = this.goal.x, py = this.goal.y; at(e); this.last = performance.now(); if (e.pointerType !== 'touch' || this.press) this.onStroke?.(px, py, this.goal.x, this.goal.y, e); if (this.press && !this.holding && Math.hypot(e.clientX - this.press.x, e.clientY - this.press.y) > 14 && e.pointerType === 'touch') this.press.moved = true; }, { passive: true });
    addEventListener('pointerdown', e => {
      this.wake(); this.touch = e.pointerType === 'touch'; if (e.button > 0 || e.target.closest?.(UI)) return;
      at(e); if (this.touch) { this.point.x = this.goal.x; this.point.y = this.goal.y; } this.last = performance.now(); this.press = { t: performance.now(), x: e.clientX, y: e.clientY, id: e.pointerId, moved: false }; this.onStroke?.(this.goal.x, this.goal.y, this.goal.x, this.goal.y, e);
    }, { passive: true });
    const up = (e, cancel) => { const d = this.press; if (!d || e.pointerId !== d.id) return; this.press = null; if (cancel) { this.holding = false; return; } if (this.holding) { this.holding = false; this.onBurst({ ...this.goal }, this.hold); } else if (!d.moved && performance.now() - d.t < 450) this.onTap({ ...this.goal }); };
    addEventListener('pointerup', e => up(e)); addEventListener('pointercancel', e => up(e, true)); addEventListener('blur', () => { this.press = null; this.holding = false; });
    document.addEventListener('mouseleave', () => { this.last = Math.min(this.last, performance.now() - 2500); });
    // 기운을 모으는 동안에는 화면이 밀리지 않게 붙잡는다
    addEventListener('touchmove', e => { if ((this.holding || this.locked) && e.cancelable && !e.target.closest?.('#tool, dialog')) e.preventDefault(); }, { passive: false });
    addEventListener('contextmenu', e => { if (this.touch && !e.target.closest?.(UI)) e.preventDefault(); });
    addEventListener('keydown', e => { this.wake(); this.onKey(e); });
    addEventListener('deviceorientation', e => { if (e.gamma == null) return; const side = screen.orientation?.angle ?? 0, a = side === 90 ? e.beta : side === 270 ? -e.beta : e.gamma, b = side === 90 ? -e.gamma : side === 270 ? e.gamma : e.beta; this.tilt ??= { a, b }; this.tilt.a += (a - this.tilt.a) * .004; this.tilt.b += (b - this.tilt.b) * .004; this.tilt.x = clamp((a - this.tilt.a) / 24, -1, 1); this.tilt.y = clamp((b - this.tilt.b) / 24, -1, 1); });
    this.win = { x: screenX, y: screenY, vx: 0, vy: 0 };
  }
  wake() { this.idle = 0; }
  // 작은 창에서 움직이는 손끝도 받는다
  lend(win) { const at = e => { this.wake(); this.goal.x = e.clientX / win.innerWidth * 2 - 1; this.goal.y = 1 - e.clientY / win.innerHeight * 2; this.last = performance.now(); }; win.addEventListener('pointermove', at); win.addEventListener('pointerdown', e => { at(e); this.press = { t: performance.now(), x: e.clientX, y: e.clientY, id: e.pointerId, moved: false }; }); win.addEventListener('pointerup', e => { const d = this.press; this.press = null; if (this.holding) { this.holding = false; this.onBurst({ ...this.goal }, this.hold); } else if (d) this.onTap({ ...this.goal }); }); }
  update(dt, now) {
    this.idle += dt;
    // 꾹 누르기: 0.3초가 지나면 기운이 모이기 시작한다
    if (this.press && !this.press.moved && !this.locked && now - this.press.t > 300) this.holding = true;
    const h = this.hand, held = this.holding || h?.grab > .6; if (held) this.idle = 0; this.hold = clamp(this.hold + (held ? dt / 1.7 : -dt * 2.6), 0, 1);
    let want = 0;
    if (h) { this.goal.x = h.x * 2 - 1; this.goal.y = 1 - h.y * 2; want = 1; this.idle = 0; } else { const age = (now - this.last) / 1000; want = this.touch ? (this.press ? 1 : age < .8 ? 1 : 0) : age < 3.5 ? 1 : 0; }
    const k = 1 - Math.exp(-dt * (h ? 16 : 11)); this.point.x += (this.goal.x - this.point.x) * k; this.point.y += (this.goal.y - this.point.y) * k; this.reach = want;
    const t = this.tilt?.x != null && this.touch ? this.tilt : null, q = 1 - Math.exp(-dt * 3.2); this.nx += ((t ? t.x : this.goal.x) - this.nx) * q; this.ny += ((t ? -t.y : this.goal.y) - this.ny) * q;
    // 창을 잡고 흔들면 그 속도가 바람이 된다
    const w = this.win, dx = screenX - w.x, dy = screenY - w.y; w.x = screenX; w.y = screenY;
    if (dx || dy) { if (Math.hypot(dx, dy) < 600) { w.vx += dx; w.vy += dy; } } w.vx *= Math.exp(-dt * 5); w.vy *= Math.exp(-dt * 5);
    const blow = clamp(Math.hypot(w.vx, w.vy) / 160 - .15, 0, 1); this.gust = Math.max(blow, this.gust * Math.exp(-dt * 1.6)); if (blow > 0) { this.wind.x = -w.vx * .5; this.wind.y = w.vy * .5; this.shaken = true; }
  }
}
