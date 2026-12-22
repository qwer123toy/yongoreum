// 화면 글: 장면마다 나타나는 이야기, 높이표, 오늘의 용, 귀띔
import { $, $$, svg, count, store } from './dom.js';
import { lunarDate, solarTerm, dragonSeason, moon } from '../almanac.js';

// 하루, 이틀 … 스무아흐레. 서른부터는 '서른 날', 백부터는 '백이십 일'
const DAYS = ['', '하루', '이틀', '사흘', '나흘', '닷새', '엿새', '이레', '여드레', '아흐레'];
const days = n => n < 10 ? DAYS[n] : n === 10 ? '열흘' : n < 20 ? '열' + DAYS[n - 10] : n > 20 && n < 30 ? '스무' + DAYS[n - 20] : `${count(n)} ${n < 100 ? '날' : '일'}`;
const CARP = '<path d="M0-13C5-8 6-1 3 6L8 14 0 10-8 14-3 6C-6-1-5-8 0-13Z"/>';
const DRAGON = '<path d="M-7-9-3-16-2-9H2L3-16 7-9 6-3 11 2 5 3 3 11 0 7-3 11-5 3-11 2-6-3Z"/>';

export class Hud {
  constructor(scroll) {
    this.copies = $$('.copy').map(el => { const [a, b] = el.dataset.on.split(' ').map(Number); return { el, a, b, on: false }; }); this.links = $$('#climb a').map(el => ({ el, p: +el.dataset.p })); this.scroll = scroll;
    this.rail = $('.rail b'); this.mark = $('.mark'); this.markSvg = $('.mark svg'); this.hintEl = $('#hint'); this.said = new Set(); this.queue = this.until = 0; this.current = null; this.beast = null; const box = this.rail.parentElement, size = () => { this.tall = box.offsetHeight; }; size(); new ResizeObserver(size).observe(box);
    for (const a of $$('a[href^="#"]')) a.addEventListener('click', e => { const p = +(a.dataset.p ?? $(`#climb a[href="${a.getAttribute('href')}"]`)?.dataset.p); if (Number.isNaN(p)) return; e.preventDefault(); if (this.leave?.()) a.focus({ preventScroll: true }); this.scroll.go(p, this.calm); history.replaceState(null, '', a.getAttribute('href')); });
    // 글쇠로 옮겨 다닐 때: 보이지 않는 장면의 단추에 닿으면 그 장면으로 간다
    // 창을 떠났다 돌아오면 같은 자리에 초점이 다시 잡힌다. 그것은 옮겨 간 것이 아니므로 장면을 바꾸지 않는다
    let held = null; $('main').addEventListener('focusout', () => { if (document.hasFocus()) held = null; });
    $('main').addEventListener('focusin', e => { const again = held === e.target; held = e.target; if (again) return; const c = this.copies.find(c => c.el.contains(e.target)); if (!c || c.on || this.busy) return; const p = c.el.matches('.bench') ? 7 : Math.max(0, (c.a + c.b) / 2); this.scroll.go(p, this.calm); });
    this.date();
  }
  date(now = new Date()) {
    const l = lunarDate(now), term = solarTerm(now), d = dragonSeason(now), day = t => Math.floor((+t + 324e5) / 864e5), today = day(now) === day(term.start) ? `, 오늘은 ${term.name}` : `, ${term.name} 무렵`, face = moon(now).name;   // 한국 날짜로 견준다
    $('#today').textContent = `${l.text}${today}. 하늘에는 ${face === '삭' ? '달이 없고' : face}, 용은 지금 ${d.place === '못' ? '못에 잠겨 있습니다' : '하늘에 올라 있습니다'}.`;
    $('#season').textContent = d.place === '못' ? `오늘 용은 못에 잠겨 있다. 하늘에 오르는 춘분까지 ${days(d.daysLeft)} 남았다.` : `오늘 용은 하늘에 올라 있다. 못에 드는 추분까지 ${days(d.daysLeft)} 남았다.`;
  }
  // 지금 떠 있는 글이 차지한 자리. 별 이름은 이 자리를 비켜 간다
  room() { if (this.box) return this.box; const el = this.copies.find(c => c.on)?.el.firstElementChild?.parentElement; if (!el || !el.matches('.left, .right')) return this.box = { left: 0, right: 0 }; const r = el.getBoundingClientRect(), k = parseFloat(getComputedStyle(el).paddingLeft) - 14; return this.box = { left: r.left + k, right: r.right - k, top: r.top + k, bottom: r.bottom - k }; }
  // 한 번 한 말은 되풀이하지 않는다. 꼭 알릴 말(once: false)이 떠 있는 동안에는 도움말이 기다린다
  get grave() { return performance.now() < this.until; }
  hint(text, { id = text, once = true, hold = 5200, force = false } = {}) {
    if (!text) { clearTimeout(this.queue); this.until = 0; this.hintEl.classList.remove('on'); return; } if (once && (this.grave || this.said.has(id) || (!force && store.get('hint.' + id)))) return; this.said.add(id); if (once) store.set('hint.' + id, 1); this.until = once ? 0 : performance.now() + hold;
    clearTimeout(this.queue); this.hintEl.textContent = text; this.hintAt = this.p; this.hintEl.classList.toggle('foot', (this.p > .5 && this.p < 4.7) || (this.p > 5.7 && this.p < 6.5)); this.hintEl.classList.add('on'); this.queue = setTimeout(() => this.hintEl.classList.remove('on'), hold);
  }
  // leaving: 먼 장면으로 건너뛰는 중. 장막이 덮이는 동안 앞 글을 먼저 거둔다
  update(p, leaving = false) {
    if (leaving !== this.leaving) { this.leaving = leaving; document.documentElement.classList.toggle('leap', leaving); }
    this.p = p; if (this.hintAt != null && Math.abs(p - this.hintAt) > .45) { this.hintAt = null; this.hint(null); }
    for (const c of this.copies) { const on = !leaving && p >= c.a && p <= c.b; if (on !== c.on) { c.on = on; c.el.classList.toggle('on', on); this.box = null; if (c.el.id === 'bench' || c.el.matches('.bench')) document.documentElement.classList.toggle('in-bench', on); } }
    const n = this.links.length - 1; let i = 0; while (i < n && p > this.scroll.sections[i + 1].a) i++; if (i !== this.current) { this.links[this.current]?.el.removeAttribute('aria-current'); this.links[i].el.setAttribute('aria-current', 'true'); this.current = i; }
    // 높이표 안에서의 자리 (장면 사이 간격은 고르다)
    let j = 0; while (j < n - 1 && p > this.links[j + 1].p) j++; const a = this.links[j].p, b = this.links[j + 1].p, y = Math.min(1, Math.max(0, (j + (p - a) / (b - a)) / n)); this.rail.style.setProperty('--p', y.toFixed(4));
    this.mark.style.transform = `translateY(${(-(y * this.tall) + 1).toFixed(1)}px)`; const beast = p > 3.42 ? DRAGON : CARP; if (beast !== this.beast) { this.beast = beast; this.markSvg.innerHTML = beast; }
  }
}

// 여는 화면: 제목을 금선으로 긋는다. 불러온 만큼 선이 이어진다
export function drawTitle(GLYPHS, EM) {
  const el = $('#intro-title'), NS = 'http://www.w3.org/2000/svg'; let x = 0;
  for (const ch of '용오름') { const g = document.createElementNS(NS, 'path'), [x0, , x1, y1] = GLYPHS[ch].b; g.setAttribute('d', GLYPHS[ch].d); g.setAttribute('pathLength', '1'); g.setAttribute('transform', `translate(${x - x0} ${y1 + 60}) scale(1 -1)`); el.append(g); x += x1 - x0 + 70; }
  el.setAttribute('viewBox', `-10 0 ${x - 50} ${EM + 20}`); return v => el.style.setProperty('--x', v);
}
export const strings = () => svg(Array.from({ length: 6 }, (_, i) => `<path data-i="${i}"/>`).join(''), '0 0 34 24');
