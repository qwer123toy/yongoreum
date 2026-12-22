// 공방: 자개장 서랍을 열면 도구가 나오고, 닫으면 용이 못으로 돌아온다
import { $, h, svg, wait } from './dom.js';
import { Plate } from './stages.js';

const TOOLS = [
  ['name', '이름 새기기', '<rect x="5" y="8" width="30" height="24" rx="2"/><path d="M12 25c3-11 5-11 7-5s4 6 8-6"/>'],
  ['mirror', '자개 거울', '<circle cx="20" cy="15" r="11"/><path d="M20 26v11M15 37h10M13 14a7 7 0 0 1 6-6"/>'],
  ['hands', '맨손 여의주', '<circle cx="21" cy="10" r="6"/><path d="M4 24c5-1 8 1 11 4h8c4 0 4 4 0 4h-7M25 28l7-5c3-2 5 1 3 4l-9 8H12l-8-3"/>'],
  ['gayageum', '가야금', '<path d="M3 11h34M3 18h34M3 25h34M3 32h34"/><path d="m8 11 2.5-5 2.5 5M15 18l2.5-5 2.5 5M22 25l2.5-5 2.5 5M29 32l2.5-5 2.5 5"/>'],
  ['birth', '태어난 밤', '<path d="M17 7a13 13 0 1 0 15 18A12 12 0 0 1 17 7Z"/><path d="m27 5 1.3 3.7L32 10l-3.7 1.3L27 15l-1.3-3.7L22 10l3.7-1.3Z"/>'],
  ['link', '창 잇기', '<rect x="4" y="6" width="17" height="14" rx="1.5"/><rect x="19" y="20" width="17" height="14" rx="1.5"/><path d="M8 15c4-6 7 1 11 2s5 9 12 10"/>'],
  ['material', '네 가지 재료', '<path d="M20 3c5 5 5 10 0 15-5-5-5-10 0-15ZM20 22c5 5 5 10 0 15-5-5-5-10 0-15ZM3 20c5-5 10-5 15 0-5 5-10 5-15 0ZM22 20c5-5 10-5 15 0-5 5-10 5-15 0Z"/>'],
  ['wind', '바람 불기', '<path d="M4 14h19a5 5 0 1 0-5-5M4 20h27a5 5 0 1 1-5 5M4 26h13a5 5 0 1 1-5 5"/>'],
  ['carry', '데려가기', '<path d="M34 18V8a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2v20a2 2 0 0 0 2 2h9"/><rect x="21" y="22" width="15" height="12" rx="1.5"/><path d="m11 12 6 6m0-5v5h-5"/>'],
  ['keep', '간직하기', '<path d="M5 15h30v19H5ZM20 15c-2-6-11-9-11-4 0 4 6 4 11 4ZM20 15c2-6 11-9 11-4 0 4-6 4-11 4ZM20 15v19"/>'],
];
const root = document.documentElement;

export class Bench {
  constructor(app) {
    this.app = app; this.plate = new Plate(app.world); this.el = $('#tool'); this.now = null; this.shut = -1e3; this.turn = 0; this.buttons = {}; app.hud.leave = () => { const on = !!this.now; this.turn++; if (on) this.close(true); return on; };   // 인장을 누르면 도구를 두고 떠난다
    $('#chest').append(...TOOLS.map(([id, name, icon]) => h('li', {}, this.buttons[id] = h('button', { type: 'button', class: 'drawer', onclick: e => { if (!e.detail || performance.now() - this.shut > 600) this.open(id); } }, svg(icon), h('span', {}, name)))));
    // 여는 화면 뒤에서 미리 그려 볼 견본(main.js 의 warm). 첫 도구를 열면 갈아 끼워진다
    const pose = { type: 'button', tabIndex: -1 }; this.el.append(h('div', { inert: true, 'aria-hidden': 'true' }, h('header', {}, h('h3', {}, '공방'), h('p', {}, '서랍')), h('div', { class: 'row' }, h('div', { class: 'grow' }, h('input', { type: 'text', value: '용오름', tabIndex: -1, 'aria-label': '견본' })), h('button', { ...pose, class: 'key main' }, '새기기'), h('button', { ...pose, class: 'key' }, '처음')), h('p', { class: 'say' }, '용오름')));
    addEventListener('keydown', e => { if (e.key === 'Escape' && this.now && !$('dialog[open]')) { e.preventDefault(); this.close(); } });
    // 뒤로 가기로도 서랍이 닫힌다. backing: 단추로 닫으면서 우리가 부른 뒤로 가기
    addEventListener('popstate', () => { setTimeout(() => { if (!history.state?.tool) history.scrollRestoration = 'auto'; }, 60); if (!this.backing) { if (this.now) this.close(true); return; } this.backing = false; if (this.now) this.#mark(this.now.id); });
    new ResizeObserver(() => this.#floor()).observe(this.el); addEventListener('resize', () => this.#floor());
    for (const k of ['resize', 'scroll']) globalThis.visualViewport?.addEventListener(k, () => { clearTimeout(this.lag); this.lag = setTimeout(() => this.#brow(), 180); });
  }
  // 연 도구를 방문 기록에 한 칸 쌓는다. 돌아올 때 브라우저가 스크롤을 옛 자리로 되돌리지 않게 한다
  #mark(id) { if (history.state?.tool) { history.replaceState({ tool: id }, ''); return; } history.scrollRestoration = 'manual'; history.pushState({ tool: id }, ''); history.scrollRestoration = 'auto'; }
  // 도구판이 가리는 높이. 무대는 그 위쪽에 맞춘다
  #floor() { if (!this.now) return; const f = this.el.offsetHeight + (parseFloat(getComputedStyle(this.el).bottom) || 0) + 6; if (Math.abs(f - this.plate.floor) > 6) { this.plate.floor = f; this.plate.asp = 0; } }
  // 아이폰은 글자판이 올라오면 화면을 줄이지 않고 위로 민다. 밀려 나간 만큼 옻칠판을 내려, 쓰는 대로 새겨지는 것이 보이게 한다
  #brow() { const v = visualViewport, b = v.scale < 1.02 && $('input:focus', this.el) ? v.offsetTop : 0; if (Math.abs(b - this.plate.brow) > 6) { this.plate.brow = b; this.plate.asp = 0; } }
  async open(id) {
    if (this.now?.id === id) return; const name = TOOLS.find(t => t[0] === id)?.[1]; if (!name) return; const turn = ++this.turn;   // 여는 중에 다른 서랍을 누르면 나중 것이 이긴다
    try {
      if (this.now) this.close(true, true); const { app } = this; if (app.scroll.p < 6.8) { app.scroll.go(7, app.calm); for (let i = 0; i < 90 && (app.scroll.p < 6.94 || app.scroll.leap); i++) { await wait(60); if (turn !== this.turn) return; } if (app.scroll.p < 6.8) return; }
      const gone = new AbortController(), body = h('div', { class: 'body' }), say = h('p', { class: 'say', role: 'status' }), note = h('p', {});
      const t = this.now = { id, app, bench: this, world: app.world, director: app.director, plate: this.plate, signal: gone.signal, body, note: v => { note.textContent = v; }, say: v => { say.textContent = v ?? ''; }, closed: false, hooks: [], abort: () => gone.abort(),
        put: (...n) => body.append(...n.filter(Boolean)), on: (el, type, fn, o) => el.addEventListener(type, fn, { ...o, signal: gone.signal }), every: fn => { app.hooks.add(fn); t.hooks.push(fn); }, stage: s => app.director.enter(s), end: null };
      this.el.className = id; this.el.replaceChildren(h('button', { type: 'button', class: 'close', onclick: () => this.close() }, '서랍 닫기'), h('header', {}, h('h3', { id: 'tool-name', tabIndex: -1 }, name), note), body, say);
      this.el.hidden = false; root.classList.add('at-work', 'busy'); $('main').inert = $('#climb').inert = true; app.sound?.bell(4, .4); app.hud.hint(null); if (!this.backing) this.#mark(id); $('#tool-name').focus({ preventScroll: true });
      const tool = await import(`../tools/${id}.js`); if (t.closed) return; const end = await tool.default(t); if (t.closed) end?.(); else t.end = end; this.#floor();
    } catch (e) { console.error(e); if (turn === this.turn) this.now?.say('도구를 꺼내지 못했습니다. 연결을 확인하고 다시 열어 주세요.'); }
  }
  // back: 브라우저의 뒤로 가기로 닫힌 때, swap: 다른 도구로 바꿀 때
  close(back = false, swap = false) {
    const t = this.now; if (!t) return; this.now = null; t.closed = true; t.abort(); t.hooks.forEach(f => this.app.hooks.delete(f)); try { t.end?.(); } catch (e) { console.error(e); }
    this.app.director.exit(); this.app.onTap = this.app.onBurst = null; this.app.input.locked = false; this.el.hidden = true; this.el.replaceChildren(); this.app.hud.hint(null); if (!back && history.state?.tool) { this.backing = true; history.back(); } if (swap) return;
    this.shut = performance.now(); root.classList.remove('at-work', 'busy'); $('main').inert = $('#climb').inert = false; this.app.sound?.shimmer(.3); this.buttons[t.id].focus({ preventScroll: true });
  }
}
