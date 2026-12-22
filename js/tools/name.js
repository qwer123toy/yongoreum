// 이름 새기기: 쓰는 대로 자개 조각이 날아와 글자가 된다
import { h, store } from '../app/dom.js';
import { lunarDate } from '../almanac.js';
import { Voice } from '../features/voice.js';

const FONT = 'Carve, "Nanum Myeongjo", "Apple SD Gothic Neo", "Malgun Gothic", "Noto Serif KR", serif', MAX = 14;
let sheet; const font = () => sheet ??= new Promise(ok => document.head.append(h('link', { rel: 'stylesheet', href: new URL('../../css/name-font.css', import.meta.url).href, onload: () => ok(true), onerror: () => ok(false) })));
const ready = async text => { await font(); await document.fonts.load(`800 100px Carve`, text).catch(() => {}); };

// 한 줄, 두 줄, 세로쓰기 가운데 글자가 가장 커지는 배치를 고른다
function layouts(text, tall) {
  const c = [...text], out = [{ lines: [text], k: 1 }], sp = text.indexOf(' ', 1);
  if (sp > 0) out.push({ lines: [text.slice(0, sp), text.slice(sp + 1)], k: 1 }); else if (c.length > 4) { const m = Math.ceil(c.length / 2); out.push({ lines: [c.slice(0, m).join(''), c.slice(m).join('')], k: .9 }); }
  if (c.length > 1 && c.length < 5 && sp < 0) out.push({ lines: c, k: tall ? 1.15 : .82 }); return out;
}
export function carving(text, date) {
  return (g, W, H) => {
    g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round'; const tall = H > W, mw = W * (tall ? .62 : .58), mh = H * (tall ? .60 : .46); let best = null; g.font = `800 100px ${FONT}`;
    for (const { lines, k } of layouts(text, tall)) { const w = Math.max(...lines.map(l => g.measureText(l).width), 1), size = Math.min(mw / w * 100, mh / (lines.length * 1.04)); if (!best || size * k > best.size * best.k) best = { lines, size, k }; }
    const { lines, size } = best, gap = size * 1.04, cy = H * (date ? .475 : .5); g.font = `800 ${size}px ${FONT}`;
    lines.forEach((l, i) => { const y = cy + (i - (lines.length - 1) / 2) * gap + size * .355; g.lineWidth = Math.max(5, size * .034); g.strokeStyle = '#0f0'; g.strokeText(l, W / 2, y); g.fillStyle = '#f00'; g.fillText(l, W / 2, y); });
    if (date) {                                       // 새긴 날과 붉은 도장
      const s = Math.min(W * .021, H * .038), y = cy + (lines.length / 2) * gap + s * 1.5; g.font = `800 ${s}px ${FONT}`; g.fillStyle = '#0f0'; const w = g.measureText(date).width; g.fillText(date, W / 2 - s * .9, y);
      const q = s * 1.45, x = W / 2 - s * .9 + w / 2 + s * .7; g.fillStyle = '#00f'; g.beginPath(); g.roundRect(x, y - q * .80, q, q, q * .12); g.fill(); g.fillStyle = '#000'; g.font = `800 ${q * .72}px ${FONT}`; g.fillText('용', x + q / 2, y - q * .80 + q * .76);
    }
  };
}
export const oval = (w, h) => h > w ? { rx: w * .41, ry: h * .37, square: 3.2 } : { rx: w * .365, ry: h * .345, square: 2.7 };

export default async function name(t) {
  const { app, plate } = t, date = lunarDate(new Date()).text; let last = null, timer = 0, voice = null; t.note('쓰는 대로 자개 조각이 날아와 박힙니다. 글자는 이 기기 안에서만 쓰입니다.');
  const input = h('input', { type: 'text', maxLength: MAX, placeholder: '이름이나 바라는 말', 'aria-label': '새길 말', autocomplete: 'off', spellcheck: 'false', enterkeyhint: 'done', value: store.get('name') ?? '' });
  const carve = async (text, force) => { text = text.trim().replace(/\s+/g, ' ') || '용오름'; if (text === last && !force) return; last = text; await ready(text + date + '용'); if (t.closed || last !== text) return; plate.carve(carving(text, date), oval); app.sound?.shimmer(.8); app.sound?.bell(6, .5); };
  const redo = plate.redo = () => { if (last) { const v = last; last = null; carve(v, true); } }; t.on(input, 'input', () => { clearTimeout(timer); timer = setTimeout(() => { store.set('name', input.value.trim()); carve(input.value); }, 420); }); t.on(input, 'keydown', e => { if (e.key === 'Enter' && !e.isComposing) { clearTimeout(timer); store.set('name', input.value.trim()); carve(input.value, true); if (app.input.touch) input.blur(); } });
  const mic = Voice.supported && h('button', { type: 'button', class: 'key', onclick: () => {
    if (voice?.on) return voice.stop(); voice = new Voice(); mic.textContent = '듣는 중, 말해 보세요'; mic.setAttribute('aria-pressed', 'true'); t.say('말소리는 글자로 바뀌는 동안 브라우저 회사의 서버를 거칠 수 있습니다.');
    voice.start({ onText: (v, final) => { input.value = v.slice(0, MAX); if (final) { store.set('name', input.value); carve(v.slice(0, MAX)); t.say(''); } }, onError: m => t.say(m), onEnd: () => { mic.textContent = '말로 새기기'; mic.setAttribute('aria-pressed', 'false'); } });
  } }, '말로 새기기');
  t.put(h('div', { class: 'row' }, h('div', { class: 'grow' }, input), mic, h('button', { type: 'button', class: 'key main', onclick: async () => { const { save } = await import('./keep.js'); save(t, `자개 ${last ?? '용오름'}`); } }, '그림으로 저장')));
  t.stage(plate); await carve(input.value); if (matchMedia('(pointer: fine)').matches) input.focus({ preventScroll: true });
  return () => { clearTimeout(timer); voice?.stop(); if (plate.redo === redo) plate.redo = null; };   // 글꼴을 받는 사이에 다른 도구가 판을 넘겨받았을 수 있다
}
