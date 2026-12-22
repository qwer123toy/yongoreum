// 용오름: 불러오기와 매 순간의 진행
import { $, hangul, store, tab, wait } from './app/dom.js';
import { GLYPHS, EM } from './data/title.js';
import { Hud, drawTitle } from './app/hud.js';
import { pick, canPaint, Pace } from './app/quality.js';

const Q = new URLSearchParams(location.search), root = document.documentElement, canvas = $('#stage'), calmQuery = matchMedia('(prefers-reduced-motion: reduce)');
const paint = () => new Promise(r => document.hidden ? setTimeout(r) : requestAnimationFrame(() => setTimeout(r)));
const draw = drawTitle(GLYPHS, EM), label = $('#intro-count');
document.body.insertAdjacentHTML('afterbegin', '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs><linearGradient id="nacre" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="40" y2="40"><stop offset="0" stop-color="#8ff0dc"/><stop offset=".3" stop-color="#f7f1e4"/><stop offset=".5" stop-color="#f7bfd2"/><stop offset=".72" stop-color="#b3a1f6"/><stop offset="1" stop-color="#83c3f7"/></linearGradient></defs></svg>');

// 그림을 그릴 수 없는 기기에서는 이야기만 보여 준다
function flat(reason) {
  console.warn('용오름:', reason); root.classList.remove('wait', 'warm'); root.classList.add('flat'); $('#intro').classList.add('gone'); setTimeout(() => $('#intro').remove(), 1600);
  for (const el of [$('#gongbang'), $('#climb li:last-child'), $('#sound'), $('.skip')]) el.remove(); const still = $('#still'); still.hidden = false; still.textContent = '이 기기에서는 움직이는 용을 그릴 수 없어 멈춘 그림과 이야기만 보여 드립니다. 최신 브라우저나 다른 기기에서 열면 용이 움직입니다.';
  import('./app/scroll.js').then(({ Scroll }) => { const s = new Scroll(), hud = new Hud(s); hud.calm = true; const run = () => { s.p = s.goal = s.read(); hud.update(s.p); still.classList.toggle('off', s.p > .45); }; s.go = p => { scrollTo(0, s.at(p)); }; addEventListener('scroll', run, { passive: true }); run(); });
}

// 불러오는 동안 화면의 박자를 미리 잰다. 30Hz 로 묶인 휴대폰에서 해상도를 헛되이 낮추지 않는다
let beat = 99, last = 0, got = false; requestAnimationFrame(function f(t) { if (last) beat = Math.min(beat, t - last); last = t; if (!window.yong && !root.classList.contains('flat')) requestAnimationFrame(f); });

async function boot() {
  draw(.12); await paint();
  const ask = () => document.createElement('canvas').getContext('webgl2', { powerPreference: 'high-performance' }); let probe = Q.has('flat') ? null : ask(); if (!probe && !Q.has('flat')) { await wait(1200); probe = ask(); } if (!probe) return flat('WebGL2 없음');   // 그래픽을 되살리는 중일 수 있어 한 번 더 청한다
  if (!canPaint(probe) || !window.DecompressionStream) return flat('필요한 기능이 없는 브라우저');
  const guest = Q.has('link'), lost = +(tab.get('lost') || 0), tier = pick(probe, Q.get('q') ?? (lost > 1 ? 'low' : guest ? 'mid' : null)); probe.getExtension('WEBGL_lose_context')?.loseContext();
  if (!guest) root.classList.add('warm');   // 여는 화면 뒤에서 이야기 글과 서랍장을 미리 한 번 그려 둔다. 처음 나타날 때 멈칫하지 않는다
  const creatures = import('./shards/creatures.js').then(m => m.loadCreatures(new URL('../assets/creatures.bin', import.meta.url), v => { if (!got) draw(.14 + .3 * v); }));   // 가장 큰 파일이라 받은 만큼 선을 잇는다
  const [{ World }, { App }, beasts] = await Promise.all([import('./world/world.js'), import('./app/app.js'), creatures]); got = true; draw(.45); label.textContent = '자개를 깎는 중'; await paint();
  const world = new World(canvas, beasts, tier), app = new App(world, { Pace, Hud, calm: calmQuery.matches }); draw(.62); label.textContent = `자개 ${hangul(world.shards.count)} 조각을 펴는 중`; await paint();
  app.guest = guest; await app.prepare(v => draw(.62 + .38 * v)); draw(1); await wait(guest ? 0 : store.get('seen') ? 250 : 650);
  calmQuery.addEventListener('change', e => { app.calm = e.matches; });
  // 그래픽 연결이 끊기면(절전, 드라이버 재시작) 다시 연다. 거듭 끊기면 가볍게 그린다
  const again = () => document.hidden ? document.addEventListener('visibilitychange', again, { once: true }) : location.reload();
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); tab.set('lost', lost + 1); canvas.style.visibility = 'hidden'; app.hud.hint('그래픽 연결이 끊겨 다시 여는 중입니다', { once: false, hold: 60000 }); setTimeout(again, 5000); }); canvas.addEventListener('webglcontextrestored', again);
  root.classList.replace('warm', 'cool'); void document.body.offsetHeight; root.classList.remove('cool'); window.yong = app;   // 미리 그려 둔 글이 서서히 사라지며 비치지 않게 곧바로 거둔다
  if (beat > 25 && beat < 45) app.pace.beat = beat; app.start({ guest }); store.set('seen', 1); if (guest) { const { Link } = await import('./app/link.js'); app.link = new Link(app, { guest: true }); app.link.e = 1; document.title = '용오름, 이어진 창'; } else whimsy();
}
// 다른 탭을 보는 동안
function whimsy() { const title = document.title; document.addEventListener('visibilitychange', () => { document.title = document.hidden ? '용이 못에서 기다립니다' : title; }); }
// 파일을 받지 못한 것이면 다시 열게 하고, 그리다 막힌 것이면 이야기만 보여 준다
boot().catch(e => { console.error(e); if (got) flat(e.message); else stuck(); });
