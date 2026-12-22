// 자개 거울: 카메라나 사진을 십이만 조각의 크기와 빛깔로 옮긴다
import { h } from '../app/dom.js';
import { openCamera } from '../features/hands.js';

// 카메라를 켜기 전에는 용의 눈이 거울 속에서 손끝을 쫓는다
export function dragonEye(app) {
  let x = 0, y = 0, blink = 0, next = 2.2, wide = 1;
  return (g, W, H) => {
    const t = app.world.time, k = Math.min(H / 100, W / 132), top = (H / k - 100) / 2, i = app.input, near = i.idle < 4; x += ((near ? i.point.x : Math.sin(t * .7) * .7) - x) * .12; y += ((near ? i.point.y : Math.sin(t * .43) * .4) - y) * .12; if (t > next) { blink = 1; next = t + 2.5 + Math.random() * 4; } blink *= .86; wide += ((i.holding ? .35 : 1) - wide) * .1;
    g.save(); g.scale(k, k); g.translate(0, top); const w = W / k, rows = Math.ceil(top / 7.6); g.fillStyle = '#12303a'; g.fillRect(0, -top, w, 100 + top * 2);
    for (let r = -rows - (rows & 1), c = 0; r < 15 + rows; r++) for (c = -1; c < w / 11 + 1; c++) { const px = c * 11 + (r & 1) * 5.5, py = r * 7.6, d = Math.hypot((px - w / 2) / w * 1.7, (py - 50) / 100 * 1.7), s = 196 - d * 74; g.beginPath(); g.arc(px, py - 1, 6.2, 0, 6.3); g.fillStyle = `rgb(${s * .16 | 0},${s * .66 | 0},${s * .70 | 0})`; g.fill(); g.lineWidth = 1; g.strokeStyle = '#04090c'; g.stroke(); }
    const open = Math.max(.03, (1 - blink) * (.78 + .22 * wide)), cx = w / 2, almond = q => { g.beginPath(); g.moveTo(cx - 52 * q, 56); g.bezierCurveTo(cx - 30 * q, 56 - 50 * open * q, cx + 24 * q, 56 - 54 * open * q, cx + 54 * q, 44); g.bezierCurveTo(cx + 30 * q, 50 + 42 * open * q, cx - 22 * q, 50 + 44 * open * q, cx - 52 * q, 56); g.closePath(); };
    for (const [q, col] of [[1.22, '#0b2028'], [1.15, '#d9b06a'], [1.08, '#3a2410'], [1.0, '#f4e6c8']]) { almond(q); g.fillStyle = col; g.fill(); }
    almond(1); g.clip(); const ex = cx + x * 17, ey = 50 - y * 11, R = 29, a = g.createRadialGradient(ex, ey, 2, ex, ey, R); a.addColorStop(0, '#ffe9a0'); a.addColorStop(.35, '#ffb22e'); a.addColorStop(.75, '#d9480f'); a.addColorStop(.95, '#5a1204'); a.addColorStop(1, '#1b0502'); g.beginPath(); g.arc(ex, ey, R, 0, 6.3); g.fillStyle = a; g.fill();
    g.lineWidth = .7; g.strokeStyle = 'rgba(70,16,0,.55)'; for (let n = 0; n < 34; n++) { const b = n / 34 * 6.283; g.beginPath(); g.moveTo(ex + Math.cos(b) * 9, ey + Math.sin(b) * 9); g.lineTo(ex + Math.cos(b + .06) * 26, ey + Math.sin(b + .06) * 26); g.stroke(); }
    g.beginPath(); g.ellipse(ex, ey, 2.6 + 6.5 * (1 - wide) + 1.2 * Math.sin(t * .9), 24, 0, 0, 6.3); g.fillStyle = '#050101'; g.fill(); g.beginPath(); g.arc(ex - 9, ey - 11, 4.4, 0, 6.3); g.fillStyle = '#fff'; g.fill(); g.beginPath(); g.arc(ex + 9, ey + 9, 2, 0, 6.3); g.fillStyle = 'rgba(255,255,255,.7)'; g.fill();
    const sh = g.createLinearGradient(0, 8, 0, 46); sh.addColorStop(0, 'rgba(10,4,0,.9)'); sh.addColorStop(1, 'rgba(10,4,0,0)'); g.fillStyle = sh; g.fillRect(0, 0, w, 46); g.restore(); return true;
  };
}
// 그림을 꽉 차게 잘라 넣는다. 세로 사진은 얼굴이 잘리지 않을 만큼만 키우고 양옆은 어둡고 흐리게 번진 같은 그림으로 채운다. 거울이므로 카메라는 좌우를 뒤집는다
const haze = document.createElement('canvas');
const cover = (g, src, sw, sh, W, H, flip) => {
  const fill = Math.max(W / sw, H / sh), k = Math.min(fill, H / sh * 1.25), w = sw * k, hh = sh * k; g.save(); if (flip) { g.translate(W, 0); g.scale(-1, 1); }
  if (w < W - 1) { haze.width = 24; haze.height = Math.max(1, Math.round(24 * H / W)); const q = 24 / W; haze.getContext('2d').drawImage(src, (W - sw * fill) / 2 * q, (H - sh * fill) * .3 * q, sw * fill * q, sh * fill * q); g.imageSmoothingQuality = 'high'; g.drawImage(haze, 0, 0, W, H); g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(0, 0, W, H); }
  g.drawImage(src, (W - w) / 2, (H - hh) * (k < fill ? .2 : .42), w, hh); g.restore();
};

export default async function mirror(t) {
  const { app, plate } = t; let cam = null, pic = null; t.note('비친 모습은 이 기기 안에서만 그립니다. 그림으로 저장을 눌러야만 남습니다.'); const m = app.world.shards.material.uniforms, tiny = document.createElement('canvas'), tg = tiny.getContext('2d', { willReadFrequently: true }); tiny.width = 40; tiny.height = 30; let lo = .06, hi = .85, tick = 0;
  // 어두운 방에서도 얼굴이 보이도록 밝기의 폭을 맞춘다
  const level = (g, auto) => { if (!auto) { m.uImgMap.value.set(0, 1); return; } if (tick++ % 6 === 0) { tg.drawImage(g.canvas, 0, 0, 40, 30); const d = tg.getImageData(0, 0, 40, 30).data, a = []; for (let i = 0; i < d.length; i += 4) a.push((d[i] * .3 + d[i + 1] * .55 + d[i + 2] * .15) / 255); a.sort((p, q) => p - q); lo += (a[60] * .85 - lo) * .15; hi += (Math.max(a[60] + .22, a[1150]) - hi) * .15; } m.uImgMap.value.set(lo, 1 / (hi - lo)); };
  const eye = dragonEye(app), source = (g, W, H) => { if (cam) { const v = cam.video; if (v.readyState < 2) return false; cover(g, v, v.videoWidth, v.videoHeight, W, H, true); level(g, true); return true; } if (pic) { if (pic.done === g.canvas.width + W) return false; pic.done = g.canvas.width + W; g.fillStyle = '#000'; g.fillRect(0, 0, W, H); cover(g, pic, pic.width, pic.height, W, H); level(g, false); return true; } eye(g, W, H); level(g, false); return true; };
  const show = () => { if (pic) pic.done = 0; plate.glass(source); }; plate.redo = show;
  const lens = h('button', { type: 'button', class: 'key main', onclick: async () => {
    if (cam) { cam.release(); cam = null; lens.textContent = '카메라 켜기'; t.say(''); return; } lens.disabled = true; t.say('카메라 허용을 기다립니다');
    try { const c = await openCamera(); if (t.closed) return c.release(); cam = c; pic = null; c.video.srcObject?.getVideoTracks()[0]?.addEventListener('ended', () => { if (cam !== c) return; lens.click(); t.say('카메라 연결이 끊어졌습니다. 카메라 켜기를 다시 눌러 주세요.'); }); lens.textContent = '카메라 끄기'; t.say('가까이 다가오면 표정까지 보입니다'); app.sound?.bell(8, .6); app.world.shards.sim.u.uBlast.value.set(plate.at.x, plate.at.y, 3, .8); app.world.shards.sim.u.uBlastR.value = 12; } catch (e) { t.say(e.message); } finally { lens.disabled = false; }
  } }, '카메라 켜기');
  const file = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async () => { const f = file.files[0]; if (!f) return; try { const b = await createImageBitmap(f, { imageOrientation: 'from-image' }); if (t.closed) return; const k = Math.min(1, 900 / Math.max(b.width, b.height)), c = document.createElement('canvas'); c.width = Math.max(1, b.width * k); c.height = Math.max(1, b.height * k); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); b.close(); if (cam) lens.click(); pic = c; t.say(''); app.sound?.bell(8, .6); } catch { t.say('이 파일은 그림으로 열 수 없습니다. 다른 사진을 골라 주세요.'); } file.value = ''; } });
  t.put(h('div', { class: 'row' }, lens, h('button', { type: 'button', class: 'key', onclick: () => file.click() }, '사진 고르기'), file, h('button', { type: 'button', class: 'key', onclick: async () => { const { save } = await import('./keep.js'); save(t, '자개 거울'); } }, '그림으로 저장')));
  t.stage(plate); show(); return () => { cam?.release(); cam = null; if (plate.redo === show) plate.redo = null; };
}
