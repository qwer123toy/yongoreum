// DOM 을 짧게 다루는 도구와 우리말 수
export const $ = (q, el = document) => el.querySelector(q);
export const $$ = (q, el = document) => [...el.querySelectorAll(q)];

// h('button', { class: 'key', onclick }, '글') 처럼 쓴다. 문자열은 언제나 글로만 들어간다
export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) { if (v == null || v === false) continue; if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else if (k === 'style') Object.entries(v).forEach(([a, b]) => el.style.setProperty(a, b)); else if (k in el && typeof v !== 'string') el[k] = v; else el.setAttribute(k, v === true ? '' : v); }
  el.append(...kids.flat().filter(k => k != null && k !== false)); return el;
}
export function svg(markup, box = '0 0 40 40') { const t = document.createElement('template'); t.innerHTML = `<svg viewBox="${box}" aria-hidden="true">${markup}</svg>`; return t.content.firstChild; }

const D = ['', '일', '이', '삼', '사', '오', '육', '칠', '팔', '구'], S = ['', '십', '백', '천'];
// 262144 → 이십육만 이천백사십사
export function hangul(n) {
  const four = v => [...String(v)].reverse().map((d, i) => +d ? (d === '1' && i ? '' : D[d]) + S[i] : '').reverse().join('');
  const hi = Math.floor(n / 1e4), lo = n % 1e4; return [hi && (hi === 1 ? '' : four(hi)) + '만', lo && four(lo)].filter(Boolean).join(' ') || '영';
}
const ONES = ['', '하나', '둘', '셋', '넷', '다섯', '여섯', '일곱', '여덟', '아홉'], TENS = ['', '열', '스물', '서른', '마흔', '쉰', '예순', '일흔', '여든', '아흔'], MOD = { 하나: '한', 둘: '두', 셋: '세', 넷: '네' };
// 89 → 여든아홉 (세는 말 앞에서는 한, 두, 세, 네, 스무)
export function count(n) { if (n >= 100) return hangul(n); const t = TENS[n / 10 | 0], o = ONES[n % 10]; return !o && t === '스물' ? '스무' : t + (MOD[o] ?? o) || '영'; }
// 받침에 맞춰 조사를 고른다
export const josa = (w, a, b) => { const c = w.charCodeAt(w.length - 1) - 0xAC00; return w + (c >= 0 && c < 11172 && c % 28 ? a : b); };

// 하나만 고르는 단추 묶음(role=radio). 화살표로 옮겨 다니며 고르고, 탭으로는 고른 것 하나에만 선다
export function radios(group, pick) {
  const all = [...group.children], mark = i => all.forEach((b, j) => { b.setAttribute('aria-checked', String(j === i)); b.tabIndex = j === i ? 0 : -1; });
  all.forEach((b, i) => b.addEventListener('click', () => { mark(i); pick(i); }));
  group.addEventListener('keydown', e => { const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!step) return; e.preventDefault(); e.stopPropagation(); const b = all[(all.indexOf(document.activeElement) + step + all.length) % all.length]; b.focus(); b.click(); });
  return mark;
}

// 저장을 막아 둔 브라우저에서는 읽기만 해도 오류가 나므로 늘 이 도구를 거친다
const box = area => ({ get(k) { try { return globalThis[area].getItem('yong.' + k); } catch { return null; } }, set(k, v) { try { globalThis[area].setItem('yong.' + k, v); } catch { /* 저장할 수 없으면 그만둔다 */ } } });
export const store = box('localStorage'), tab = box('sessionStorage');
export const wait = ms => new Promise(r => setTimeout(r, ms));
