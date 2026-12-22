// 소리 단추: 여섯 가닥 줄이 지금 울리는 소리만큼 떤다
import { $, store } from './dom.js';

export class SoundButton {
  constructor(app) {
    this.app = app; this.el = $('#sound'); this.text = $('span', this.el); this.lines = Array.from({ length: 6 }, (_, i) => { const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', `M0 ${2 + i * 4}H34`); $('svg', this.el).append(p); return p; });
    this.el.addEventListener('click', () => this.toggle()); this.still = true;
    // 사파리는 손짓을 다루는 그 자리에서 만든 소리만 허락한다. 그래서 누르기 전에 미리 받아 둔다
    setTimeout(() => this.#load().catch(() => {}), 2500);
    // 지난번에 소리를 켜 두었으면 첫 손짓에 맞춰 다시 켠다. 창 잇기로 뜬 창은 첫 창이 이미 울리고 있으므로 조용히 둔다
    if (store.get('sound') === '1' && !new URLSearchParams(location.search).has('link')) { const again = e => { if (e.target.closest?.('#sound')) return off(); off(); this.toggle(true); }, off = () => ['pointerup', 'keydown'].forEach(k => removeEventListener(k, again)); ['pointerup', 'keydown'].forEach(k => addEventListener(k, again)); }
    document.addEventListener('visibilitychange', () => { const s = app.sound; if (!s) return; if (document.hidden && s.on && !app.away) { s.stop(); this.paused = true; } else if (!document.hidden && this.paused) { this.paused = false; Promise.resolve(this.busy).then(() => this.toggle(true)); } });
  }
  async #load() { return this.Sound ??= (await import('../audio.js')).Sound; }
  // 켜고 끄는 일은 한 번에 하나만 한다. 하는 중에 또 부르면 그 일이 끝나기를 함께 기다린다
  toggle(on = !this.app.sound?.on) { return this.busy ??= this.#flip(on).finally(() => { this.busy = null; }); }
  async #flip(on) {
    const { app } = this, back = this.text.textContent === '소리 끄기'; this.el.setAttribute('aria-pressed', String(on)); this.text.textContent = on ? (back ? '소리 끄기' : '소리 준비 중') : '소리 켜기'; store.set('sound', on ? 1 : 0); if (this.failed) { this.failed = false; app.hud.hint(null); }
    const sorry = text => { this.failed = true; this.text.textContent = '소리 켜기'; this.el.setAttribute('aria-pressed', 'false'); app.hud.hint(text, { once: false }); };
    try { if (on) { if (!this.Sound) await this.#load(); app.sound ??= new this.Sound(); app.sound.away = () => app.away; if (await app.sound.start()) this.text.textContent = '소리 끄기'; else sorry(app.sound.status); } else app.sound?.stop(); }
    catch (e) { console.warn(e); sorry('소리를 불러오지 못했습니다. 연결을 확인하고 다시 눌러 주세요.'); }
  }
  // 도구가 소리를 써야 할 때: 켜져 있지 않으면 켠다
  async need() { if (this.busy) await this.busy; if (!this.app.sound?.on) await this.toggle(true); return !!this.app.sound?.on; }
  update(t) {
    const s = this.app.sound, on = s?.on; if (!on && this.still) return; this.still = !on; const l = on ? s.levels : { low: 0, mid: 0, high: 0 };
    this.lines.forEach((p, i) => { const y = 2 + i * 4, v = i < 2 ? l.low : i < 4 ? l.mid : l.high, a = Math.min(5, v * 11) * Math.sin(t * (17 + i * 5.3) + i * 2), k = 9 + ((i * 7) % 16); p.setAttribute('d', `M0 ${y}Q${k} ${(y + a).toFixed(2)} 34 ${y}`); });
  }
}
