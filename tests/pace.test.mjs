// js/app/quality.js의 Pace 검증. 프로젝트 루트에서: node --test tests/pace.test.mjs
//
// 그리는 데 드는 시간 = 배수 × (붙박이 + 화소 × 배율² + 흐르는 조각 × 남긴 몫). 세 값은 휴대폰 등급으로 실제 그려 보며 잰 비율이다.
// 화면은 정해진 박자에만 새 그림을 받으므로, 조금만 늦어도 한 박자를 통째로 건너뛴다.
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.devicePixelRatio = 3;
const { Pace, TIERS } = await import('../js/app/quality.js');
const SCENES = { 폭포: [.36, .20, .95], 공방: [.86, .44, .48], 구름: [.59, .29, .30] };

// seconds초 동안 돌리고 마지막 15초의 빠르기를 돌려준다. load(t)는 그 시각에 다른 일이 얹는 배수
function run([fixed, pixel, flow], first, { hz = 60, seconds = 90, load = () => 1 } = {}) {
  let scale = 1, share = 1, t = 0, sum = 0, n = 0, turns = 0;
  const pace = new Pace(TIERS.low, s => { scale = s; turns++; }, k => { share = k; turns++; }); pace.fit(390, 844); scale = pace.scale;
  const beat = 1000 / hz, k = first / (fixed + pixel * scale ** 2 + flow);
  while (t < seconds) { const need = k * load(t) * (fixed + pixel * scale ** 2 + flow * share), ms = Math.max(1, Math.ceil(need / beat - .02)) * beat; pace.tick(ms); t += ms / 1000; if (t > seconds - 15) { sum += ms; n++; } }
  return { fps: 1000 * n / sum, scale, share, turns, max: pace.max };
}

test('넉넉한 기기에서는 아무것도 덜지 않는다', () => { for (const s of Object.values(SCENES)) { const r = run(s, 10); assert.equal(r.share, 1); assert.ok(r.scale > r.max - .01); assert.ok(r.fps > 59); } });
test('30Hz로 묶인 화면은 덜어도 소용없으므로 모두 되돌린다', () => { for (const s of Object.values(SCENES)) { const r = run(s, 5, { hz: 30 }); assert.equal(r.share, 1); assert.ok(r.scale > r.max - .01, `배율 ${r.scale}`); assert.ok(r.turns < 20, `바뀐 횟수 ${r.turns}`); } });
test('조각이 버거운 기기에서는 흐르는 조각을 걷어 빨라진다', () => { const r = run(SCENES.폭포, 45); assert.ok(r.share < 1); assert.ok(r.fps > 45, `${r.fps}장`); });
test('어느 장면에서도 처음보다 느려지지 않는다', () => { for (const [name, s] of Object.entries(SCENES)) for (const first of [18, 24, 30, 38, 45, 60, 90]) { const r = run(s, first), was = 1000 / (Math.ceil(first / (1000 / 60) - .02) * 1000 / 60); assert.ok(r.fps > was * .93, `${name} ${first}ms: ${was.toFixed(0)}장에서 ${r.fps.toFixed(0)}장`); } });
test('잠깐 느려졌다가 풀리면 처음 모습으로 돌아온다', () => { for (const s of Object.values(SCENES)) { const r = run(s, 9, { seconds: 150, load: t => t > 10 && t < 40 ? 6 : 1 }); assert.equal(r.share, 1); assert.ok(r.scale > r.max - .01, `배율 ${r.scale}`); assert.ok(r.fps > 59); } });

if (process.argv.includes('--table')) for (const [name, s] of Object.entries(SCENES)) for (const [first, hz] of [[18, 60], [24, 60], [30, 60], [38, 60], [45, 60], [60, 60], [90, 60], [5, 30], [10, 60], [14, 90], [9, 120]]) { const r = run(s, first, { hz }); console.log(`${name} ${first}ms ${hz}Hz: ${r.fps.toFixed(0)}장, 배율 ${r.scale.toFixed(2)}/${r.max.toFixed(2)}, 흐르는 조각 ${r.share * 100}%, 바뀐 횟수 ${r.turns}`); }
