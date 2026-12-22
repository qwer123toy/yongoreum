// 간직하기: 장면을 골라 사진, 배경화면, 짧은 영상으로 남긴다
import { h, radios, svg, wait } from '../app/dom.js';
import { lunarDate } from '../almanac.js';

const SCENES = [['물가', 0], ['못', 1.12], ['용문', 2.72], ['용오름', 3.62], ['구름', 4.32], ['일월', 5.0], ['청룡', 6.1]];
const stamp = () => { const d = new Date(), z = v => String(v).padStart(2, '0'); return `${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}${z(d.getSeconds())}`; };

// 카카오톡 같은 앱 안의 브라우저는 내려받기를 아무 말 없이 흘려버린다. 나누기 창도 없으면 사진을 펼쳐 두고 길게 눌러 저장하게 한다
const INSIDE = /; wv\)|KAKAOTALK|NAVER\(inapp|DaumApps|Instagram|FBA[NV]|\bLine\/|iP(hone|ad|od)(?!.*Safari\/)/i.test(navigator.userAgent);
const caged = () => INSIDE && !navigator.canShare?.({ files: [new File(['.'], 'a.png', { type: 'image/png' })] });
// 손전화에서는 나누기 창으로, 컴퓨터에서는 파일로 내보낸다
async function give(blob, title, ext) {
  const name = `용오름-${title.replace(/\s+/g, '-')}-${stamp()}.${ext}`, file = new File([blob], name, { type: blob.type });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: '용오름' }); return '나누었습니다'; } catch (e) { if (e.name === 'AbortError') return '나누지 않고 창을 닫았습니다'; } }
  const url = URL.createObjectURL(blob), a = h('a', { href: url, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 20000); return '내려받기 폴더에 저장했습니다';
}
// 왼쪽 아래에 도장과 날짜를 남긴다
function sign(g, W, H) {
  const s = Math.min(W, H) * .030, x = s * 1.5, y = H - s * 5.1, b = s * 1.15; g.save(); g.shadowColor = 'rgba(0,0,0,.75)'; g.shadowBlur = s * .7; g.fillStyle = '#d8402f'; g.beginPath(); g.roundRect(x, y, b, s * 3.55, s * .16); g.fill(); g.fillStyle = '#fff3e2'; g.textAlign = 'center'; g.shadowBlur = 0; g.font = `700 ${s * .86}px Hahmlet, serif`;
  [...'용오름'].forEach((c, i) => g.fillText(c, x + b / 2, y + s * (1.0 + i * 1.06))); g.textAlign = 'left'; g.shadowBlur = s * .7; g.fillStyle = '#f3ebdb'; g.font = `400 ${s * .72}px "Song Myung", serif`; g.fillText(lunarDate(new Date()).text, x + b + s * .62, y + s * 3.35); g.restore();
}
const hang = (t, cls, pic) => { t.body.parentElement.querySelector('.photo')?.remove(); const el = h('figure', { class: cls }, pic); t.body.parentElement.append(el); return el; };
const polaroid = (t, cv) => { const w = 176, k = w / Math.max(cv.width, cv.height * 1.1), c = h('canvas', { width: cv.width * k | 0, height: cv.height * k | 0 }); c.getContext('2d').drawImage(cv, 0, 0, c.width, c.height); const el = hang(t, 'photo', c); setTimeout(() => el.remove(), 5200); };
const spread = (t, cv) => { const room = t.body.parentElement.getBoundingClientRect().top - 46, k = Math.min(1, innerWidth * .78 / cv.width, Math.max(130, room) / cv.height); const el = hang(t, 'photo whole', h('img', { onclick: () => { el.remove(); t.say(''); }, src: cv.toDataURL('image/jpeg', .93), alt: '찍은 사진', width: Math.round(cv.width * k), height: Math.round(cv.height * k) })); };

// 장면을 바꾸는 장막이 걷힌 뒤에 찍는다
const clear = async app => { while (app.curtain) await wait(40); };

// 연달아 눌러도 한 번에 한 장만 만든다. 나누기 창이 끝났다고 알리지 않는 기기가 있어 20초가 지나면 다시 받는다
let busy = 0;
export async function save(t, title, how) { if (performance.now() < busy) return; busy = performance.now() + 20000; try { await take(t, title, how); } finally { busy = 0; } }
async function take(t, title, { portrait = false } = {}) {
  const { app } = t; await clear(app); if (t.closed) return; const low = app.world.tier.name === 'low', asp = app.width / app.height; await document.fonts.load('400 20px "Song Myung"', '용').catch(() => {}); let W, H; if (portrait) { W = low ? 900 : 1290; H = low ? 1950 : 2796; } else { W = low ? 1600 : 2560; H = Math.round(W / asp); if (H > W) { H = low ? 1700 : 2560; W = Math.round(H * asp); } }
  const cv = app.shoot(W, H); sign(cv.getContext('2d'), W, H); app.sound?.bell(10, .7); if (caged()) { t.say('사진을 길게 눌러 저장하세요. 가볍게 누르면 닫힙니다. 저장할 수 없으면 크롬이나 사파리에서 이 주소를 열어 주세요.'); return spread(t, cv); } t.say('사진을 만드는 중입니다'); polaroid(t, cv); const blob = await new Promise(ok => cv.toBlob(ok, 'image/png')); if (!blob) return t.say('사진을 만들지 못했습니다. 창을 조금 줄이고 다시 찍어 보세요.'); const said = await give(blob, title, 'png'); if (!t.closed) t.say(`${W}×${H} 사진을 ${said}`);
}

export default async function keep(t) {
  const { app } = t; t.note('장면을 고르고 여의주로 용의 자세를 잡은 뒤, 화면을 누르면 그대로 찍힙니다.'); let rec = null, now = null; const chips = h('div', { class: 'row chips', role: 'radiogroup', 'aria-label': '장면' });
  const pick = i => { if (now === i) return; now = i; mark(i); app.cut(() => { if (!t.closed) app.fixed = SCENES[i][1]; }); };
  chips.append(...SCENES.map(([name]) => h('button', { type: 'button', class: 'key', role: 'radio' }, name))); const mark = radios(chips, pick);
  const bar = h('i'), meter = h('div', { class: 'meter', hidden: true }, bar), type = ['video/mp4;codecs=avc1.640033,mp4a.40.2', 'video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find(m => globalThis.MediaRecorder?.isTypeSupported(m));
  const film = type && app.canvas.captureStream && !caged() && h('button', { type: 'button', class: 'key', onclick: async () => {
    if (rec) { rec.stop(); return; } film.disabled = true; await clear(app); film.disabled = false; if (t.closed || rec) return; const s = app.canvas.captureStream(60), sound = app.sound?.on ? app.sound.stream : null; sound?.getAudioTracks().forEach(a => s.addTrack(a.clone())); const parts = [], r = rec = new MediaRecorder(s, { mimeType: type, videoBitsPerSecond: 16e6 }); r.ondataavailable = e => e.data.size && parts.push(e.data);
    const over = new Promise(ok => { r.onstop = ok; }), halt = () => { if (r.state !== 'inactive') r.stop(); };
    // 찍는 동안 그림 크기가 바뀌면 영상이 깨진다. 해상도를 붙들고, 창 크기가 바뀌면 거기서 마친다
    app.freeze = true; shots.forEach(b => { b.disabled = true; }); addEventListener('resize', halt); r.start(500); meter.hidden = false; film.textContent = '그만 찍기'; t.say('찍는 중입니다. 여의주를 움직여 용을 이끌어 보세요.'); const t0 = performance.now(); while (rec && r.state === 'recording' && performance.now() - t0 < 8000 && !t.closed) { bar.style.setProperty('--v', (performance.now() - t0) / 8000); await wait(60); } halt(); await over; rec = null; app.freeze = false; shots.forEach(b => { b.disabled = false; }); removeEventListener('resize', halt); s.getTracks().forEach(k => k.stop()); meter.hidden = true; film.textContent = '8초 영상'; if (t.closed) return;
    const blob = new Blob(parts, { type: type.split(';')[0] }); t.say(blob.size ? `영상을 ${await give(blob, SCENES[now]?.[0] ?? '공방', type.includes('mp4') ? 'mp4' : 'webm')}` : '영상을 만들지 못했습니다'); } }, '8초 영상');
  const title = () => SCENES[now]?.[0] ?? '공방', snap = async (...a) => { await clear(app); if (!rec && !t.closed) await save(t, ...a); };
  const shots = [h('button', { type: 'button', class: 'key main', onclick: () => snap(title()) }, '사진 찍기'), h('button', { type: 'button', class: 'key', onclick: () => snap(title() + ' 배경화면', { portrait: true }) }, '세로 배경화면')];
  t.put(chips, h('div', { class: 'row' }, ...shots, film, meter)); pick(4); app.onTap = () => { snap(title()); return true; };
  return () => { rec = null; app.cut(() => { app.fixed = null; }); };
}
