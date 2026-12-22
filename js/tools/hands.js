// 맨손 여의주: 카메라가 읽은 손이 여의주를 쥔다
import { h } from '../app/dom.js';
import { Hands, REACH } from '../features/hands.js';

const BONES = [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [5, 9, 10, 11, 12], [9, 13, 14, 15, 16], [13, 17, 18, 19, 20], [0, 17]], TINT = ['#8ff0dc', '#f7bfd2'];

export default async function handsTool(t) {
  const { app } = t, hands = new Hands(), W = 336, H = 252, view = h('canvas', { width: W, height: H }), g = view.getContext('2d'), peek = h('div', { class: 'peek', hidden: true }, view); let seen = 0, tip = 0;
  t.note('영상은 이 기기 안에서만 읽습니다. 작은 창에는 손의 뼈대만 그립니다.');
  const TIPS = ['손을 들어 천천히 움직여 보세요. 여의주가 손바닥을 따라옵니다', '주먹을 쥐면 기운이 모입니다', '쥔 손을 확 펴면 터집니다', '두 손으로 손뼉을 치면 벼락이 칩니다'], next = i => { if (i === tip) { tip++; t.say(TIPS[tip] ?? ''); } };
  const go = h('button', { type: 'button', class: 'key main', onclick: async () => {
    if (hands.on) { hands.stop(); peek.hidden = true; app.input.hand = null; go.textContent = '카메라 켜기'; t.say(''); return; } go.disabled = true;
    try { await hands.start(v => { if (!t.closed) t.say(v); }); if (t.closed) return hands.stop(); peek.hidden = false; go.textContent = '카메라 끄기'; tip = 0; seen = 0; t.say(TIPS[0]); } catch (e) { t.say(e.message); } finally { go.disabled = false; }
  } }, '카메라 켜기');
  t.every((dt, now) => {
    if (!hands.on) { if (!peek.hidden) { peek.hidden = true; app.input.hand = null; go.textContent = '카메라 켜기'; } return; } hands.update(now); const list = hands.hands, a = list[0]; app.input.hand = a ? { x: a.x, y: a.y, grab: a.grab } : null; if (a) { seen += dt; if (seen > 3) next(0); if (app.input.hold > .55) next(1); }
    const e = hands.takeGesture(); if (e) { if (e.type === 'burst') { app.burst(Math.max(.45, app.input.hold)); next(2); } else if (e.type === 'clap') { app.bolt(); next(3); } else if (e.type === 'pluck') app.sound?.pluck(Math.min(11, e.x * 12 | 0), e.velocity); }
    g.fillStyle = '#0a0706'; g.fillRect(0, 0, W, H); g.lineCap = g.lineJoin = 'round'; list.forEach((k, n) => { const P = k.points, X = i => (REACH.left + P[i * 3] * (REACH.right - REACH.left)) * W, Y = i => (REACH.top + P[i * 3 + 1] * (REACH.bottom - REACH.top)) * H; g.strokeStyle = TINT[n % 2]; g.lineWidth = 3.5; for (const b of BONES) { g.beginPath(); b.forEach((i, j) => j ? g.lineTo(X(i), Y(i)) : g.moveTo(X(i), Y(i))); g.stroke(); } g.fillStyle = '#e6b970'; for (let i = 0; i < 21; i++) { g.beginPath(); g.arc(X(i), Y(i), i % 4 ? 2.6 : 4.4, 0, 6.3); g.fill(); } if (k.grab > .5) { g.beginPath(); g.arc((X(5) + X(17) + X(0)) / 3, (Y(5) + Y(17) + Y(0)) / 3, 12 + 14 * app.input.hold, 0, 6.3); g.fillStyle = 'rgba(255,214,140,.55)'; g.fill(); } });
    if (!list.length) { g.fillStyle = 'rgba(243,235,219,.7)'; g.font = '15px Hahmlet, serif'; g.textAlign = 'center'; g.fillText('손을 보여 주세요', W / 2, H / 2); }
  });
  t.put(h('div', { class: 'row' }, go, h('span', { class: 'fine grow' }, '처음 켤 때 손을 읽는 데 필요한 21.6MB를 내려받습니다.'))); t.body.parentElement.append(peek);
  return () => { hands.stop(); app.input.hand = null; };
}
