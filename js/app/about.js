// 지은 방법: 만든 과정, 숨은 것들, 출처
import { $, h, hangul } from './dom.js';

const link = (href, text) => h('a', { href, target: '_blank', rel: 'noopener' }, text);

export function about(app) {
  const box = $('#about'), n = app?.world.shards.count ?? 262144, close = h('button', { type: 'button', class: 'close', onclick: () => box.close() }, '닫기'), P = (...x) => h('p', {}, ...x), H = x => h('h3', {}, x);
  box.replaceChildren(h('header', {}, h('h2', { id: 'about-name', tabIndex: -1, autofocus: true }, '지은 방법'), close),
    P(`용, 물, 구름, 병풍 그림, 가야금 소리까지 모두 코드로 계산해 만들었습니다. 사진이나 녹음은 한 조각도 쓰지 않았습니다. 지금 화면에는 자개 ${hangul(n)} 조각이 떠 있고, 조각마다 자리와 속도와 기울기를 그래픽 카드가 매 순간 다시 셈합니다.`),
    P('무늬는 자개를 실처럼 가늘게 잘라 이어 붙이는 끊음질을 따랐습니다. 이름판의 넝쿨은 고려 나전칠기의 국화당초문에서, 병풍은 조선의 일월오봉도에서 가져왔습니다.'),
    H('숨은 것들'), h('ul', {}, ...['용의 턱 밑에는 거꾸로 난 비늘이 한 장 있습니다.', '창을 잡고 흔들면 못에 바람이 붑니다.', '한참 가만히 있으면 용이 먼저 다가와 들여다봅니다.', '밤하늘의 별 이름을 누르면 옛이야기가 나옵니다.', '자판으로 용이라고 쓰면 아홉 마리가 모입니다.'].map(x => h('li', {}, x))),
    app && h('div', { class: 'row' }, h('button', { type: 'button', class: 'key', onclick: () => { box.close(); app.nine(); } }, app.director.cast === 'nine' ? '한 마리만 남기기' : '용 아홉 마리 부르기')),
    H('하늘과 달력'), P('음력, 절기, 달의 모양과 별의 자리는 이 페이지가 직접 계산합니다. 1900년부터 2050년까지의 음력은 한국천문연구원의 날짜와 하루씩 견주어 모두 맞는 것을 확인했습니다. 별은 예일 밝은 별 목록 5판에서 6등급까지 고른 5,079개입니다.'),
    H('카메라, 마이크, 생일'), P('카메라 영상과 숨소리, 이름과 생년월일은 이 기기 안에서만 쓰고 어디에도 보내지 않습니다. 말로 새기기만은 브라우저가 말소리를 자기 회사의 서버로 보내 글자로 바꿀 수 있습니다.'),
    H('빌려 온 것'), h('ul', {}, h('li', {}, link('https://threejs.org/', 'three.js'), ' (MIT)'), h('li', {}, link('https://ai.google.dev/edge/mediapipe/', 'MediaPipe'), ' 손 인식 모델 (Apache 2.0)'), h('li', {}, '글꼴 ', link('https://github.com/hyper-type/hahmlet', '함렛'), ', ', link('https://fonts.google.com/specimen/Song+Myung', '송명'), ', ', link('https://fonts.google.com/noto/specimen/Noto+Serif+KR', 'Noto Serif KR'), ' (SIL OFL)'), h('li', {}, '별 자료 ', link('https://cdsarc.cds.unistra.fr/viz-bin/cat/V/50', 'Bright Star Catalogue 5판'), ' (Hoffleit, Warren 1991)')),
    h('p', {}, link('https://github.com/qwer123toy/yongoreum', '코드 보기')));
  box.showModal(); box.scrollTop = 0; box.onclick = e => { if (e.target === box) box.close(); };
}
