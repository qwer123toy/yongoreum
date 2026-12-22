// 창 잇기: 창을 하나 더 열면 용이 두 창을 넘나든다
import { h, count } from '../app/dom.js';
import { Link } from '../app/link.js';

export default async function linkTool(t) {
  const { app } = t, can = 'BroadcastChannel' in window && matchMedia('(pointer: fine)').matches && innerWidth > 700; t.note('모든 창에 바탕 화면 뒤의 못 하나가 함께 비칩니다. 창을 옮기면 비치는 자리도 바뀝니다.');
  if (!can) { t.say('창을 여러 개 띄울 수 있는 컴퓨터에서 열리는 서랍입니다. 컴퓨터로 다시 들러 주세요.'); return; }
  const link = app.link = new Link(app); let opened = 0;
  const tell = n => t.say(n > 1 ? `창 ${count(n)} 개가 이어졌습니다. 여의주를 다른 창으로 옮겨 보세요.` : '이 창을 옮기거나 줄여 보세요. 못은 제자리에 있고 창만 움직입니다.'); link.onChange = tell; tell(1);
  t.put(h('div', { class: 'row' }, h('button', { type: 'button', class: 'key main', onclick: () => { const w = 460, H = 560, x = Math.max(0, screenX + (opened % 2 ? outerWidth - w * .55 : -w * .45)), y = Math.max(0, screenY + 90 + opened * 60);
    // noopener 로 떼어 열면 크롬이 셰이더를 처음부터 다시 짓느라 열 배 넘게 걸린다
    if (window.open(`${location.pathname}?link`, '_blank', `popup,width=${w},height=${H},left=${Math.round(x)},top=${Math.round(y)}`)) { opened++; t.say('새 창에 못을 펴는 중입니다.'); } else t.say('새 창이 막혔습니다. 주소창에서 팝업을 허용한 뒤 다시 눌러 주세요.'); } }, '창 하나 더 열기'), h('span', { class: 'fine grow' }, '창을 겹치지 않게 나란히 놓으면 용이 건너가는 모습이 잘 보입니다.')));
  return () => link.close();
}
