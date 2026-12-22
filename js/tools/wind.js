// 바람 불기: 마이크에 입김을 불면 용이 흩어졌다가 다시 모인다
import { h } from '../app/dom.js';
import { Breath } from '../features/breath.js';

export default async function wind(t) {
  const { app } = t, breath = new Breath(), bar = h('i'); let press = 0, said = 0, lit = false; const ask = '마이크를 켜고 불거나, 단추를 꾹 눌러 보세요'; t.note('숨의 세기만 재고, 소리를 녹음하거나 보내지 않습니다.');
  const mic = h('button', { type: 'button', class: 'key main', onclick: async () => { if (breath.on) { breath.stop(); lit = false; mic.textContent = '마이크 켜기'; t.say(ask); return; } mic.disabled = true; t.say('마이크 허용을 기다립니다'); try { await breath.start(); if (t.closed) return breath.stop(); lit = true; mic.textContent = '마이크 끄기'; t.say('마이크에 대고 촛불을 끄듯 불어 보세요'); } catch (e) { t.say(e.message); } finally { mic.disabled = false; } } }, '마이크 켜기');
  const hand = h('button', { type: 'button', class: 'key hold' }, '꾹 눌러 바람 일으키기'), hold = v => () => { press = v; hand.setAttribute('aria-pressed', String(!!v)); };
  // 안내 글이 떠서 판이 늘어나면 단추가 손끝에서 비켜난다. 누른 손을 붙잡아 두어 뗄 때까지 바람이 이어진다
  t.on(hand, 'pointerdown', e => { try { hand.setPointerCapture(e.pointerId); } catch {} hold(1)(); }); for (const e of ['pointerup', 'pointercancel', 'lostpointercapture', 'blur']) t.on(hand, e, hold(0)); t.on(hand, 'contextmenu', e => e.preventDefault()); t.on(hand, 'keydown', e => { if (e.key === ' ' || e.key === 'Enter') hold(1)(); }); t.on(hand, 'keyup', hold(0));
  t.every((dt, now) => {
    if (lit && !breath.on) { lit = false; mic.textContent = '마이크 켜기'; t.say('마이크 연결이 끊어졌습니다. 마이크 켜기를 다시 눌러 주세요.'); }
    if (breath.on) breath.update(); const lv = Math.max(breath.on ? breath.level : 0, press * .9), i = app.input; bar.style.setProperty('--v', lv.toFixed(3)); i.gust = Math.max(i.gust, lv); if (lv > .02) { i.idle = 0; i.wind.x = Math.sin(now / 700) * 9 * lv; i.wind.y = 9 * lv; i.wind.z = -30 * lv; }
    if (lv > .8 && now - said > 9000) { said = now; app.sound?.burst(.5); t.say(`용이 자개 가루로 흩어졌습니다. ${press ? '손을 떼면' : '숨을 멈추면'} 돌아옵니다`); }
  });
  t.say(ask); t.put(h('div', { class: 'row' }, mic, hand, h('div', { class: 'meter' }, bar))); return () => { breath.stop(); Object.assign(app.input.wind, { x: 0, y: 0, z: 0 }); };
}
