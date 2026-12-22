// 데려가기: 용이 작은 창으로 나와 다른 일을 하는 동안 곁에 머문다 (Document Picture-in-Picture)
import { h } from '../app/dom.js';

export default async function carry(t) {
  const { app } = t; let win = null; const can = 'documentPictureInPicture' in window;
  t.note('용이 사는 작은 창을 다른 창들보다 앞에 띄웁니다. 다른 일을 하는 동안 곁에 두세요.');
  const home = () => { if (!win) return; const w = win; win = null; document.body.prepend(app.canvas); app.canvas.style.cssText = ''; app.away = false; app.size = null; app.resize(); app.run(window); document.documentElement.classList.remove('away'); go.textContent = '작은 창으로 내보내기'; t.say(''); try { w.close(); } catch { /* 이미 닫힌 창 */ } };
  const go = h('button', { type: 'button', class: 'key main', disabled: !can, onclick: async () => {
    if (win) return home(); try {
      const w = win = await documentPictureInPicture.requestWindow({ width: 400, height: 400 }), d = w.document; d.title = '용오름'; d.body.style.cssText = 'margin:0;background:#0a0807;overflow:hidden;touch-action:none'; app.canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;display:block'; d.body.append(app.canvas); app.away = true; const fit = () => { app.size = { w: Math.max(80, w.innerWidth), h: Math.max(80, w.innerHeight) }; app.resize(); }; fit(); w.addEventListener('resize', fit);
      app.input.lend(w); w.addEventListener('pagehide', home, { once: true }); app.run(w); document.documentElement.classList.add('away'); go.textContent = '용 불러들이기'; t.say('용이 작은 창으로 나갔습니다. 그 창에서도 여의주가 움직입니다.');
    } catch (e) { console.warn(e); win = null; t.say('작은 창을 띄우지 못했습니다. 단추를 다시 눌러 주세요.'); }
  } }, '작은 창으로 내보내기');
  t.put(h('div', { class: 'row' }, go)); if (!can) t.say('이 브라우저에는 작은 창을 띄우는 기능이 없습니다. 컴퓨터의 크롬이나 엣지에서 열면 됩니다.'); return home;
}
