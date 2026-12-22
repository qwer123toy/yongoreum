// 네 가지 재료: 온 세상을 자개, 금박, 청자, 수묵으로 갈아입힌다
import { h, radios } from '../app/dom.js';

const SKINS = [
  ['자개', '전복 껍데기', 'linear-gradient(105deg,#7fe3cf,#e9f3e6 22%,#f6c9d6 40%,#b79bf0 58%,#7fb4f5 78%,#86e6cf)'], ['금', '금박', 'linear-gradient(105deg,#7a4a12,#f7d58a 30%,#c98a2c 52%,#ffe9b0 72%,#8d5a18)'],
  ['청자', '상감청자', 'linear-gradient(105deg,#5f8c7a,#a9ccb8 30%,#7fa893 55%,#d5e8da 75%,#6b9684)'], ['먹', '한지에 먹', 'radial-gradient(circle at 30% 50%,#191614 0 16%,transparent 34%),radial-gradient(circle at 68% 46%,rgba(25,22,20,.55) 0 8%,transparent 30%),#efe6d2'],
];
export default async function material(t) {
  const { app } = t, box = h('div', { class: 'swatches', role: 'radiogroup', 'aria-label': '재료' }); t.note('고른 재료는 서랍을 닫아도 그대로입니다. 첫 장면부터 다시 보세요.');
  box.append(...SKINS.map(([name, , bg]) => h('button', { type: 'button', class: 'swatch', role: 'radio' }, h('i', { style: { background: bg } }), name)));
  radios(box, i => { app.dress(i); t.say(SKINS[i][1]); })(app.skin);
  t.put(box, h('div', { class: 'row' }, h('button', { type: 'button', class: 'key main', onclick: () => { app.bench.close(); app.scroll.go(0, app.calm); } }, '이 재료로 처음부터 보기')));
}
