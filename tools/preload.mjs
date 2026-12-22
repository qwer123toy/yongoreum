// 시작에 필요한 모듈을 한꺼번에 받도록 index.html 의 미리 받기 목록을 다시 쓴다
// 모듈을 더하거나 뺀 뒤에 돌린다: node tools/preload.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { posix } from 'node:path';

const page = new URL('../index.html', import.meta.url), read = f => readFileSync(new URL('../js/' + f, import.meta.url), 'utf8');
const found = new Set(), walk = f => { if (found.has(f)) return; found.add(f); for (const [, to] of read(f).matchAll(/^\s*(?:import|export)\s(?:[^'"();]*?\sfrom\s*)?['"](\.[^'"]+)['"]/gm)) walk(posix.join(posix.dirname(f), to)); };
// main.js 가 준비를 마치기 전에 부르는 것들
['main.js', 'world/world.js', 'app/app.js', 'shards/creatures.js'].forEach(walk);
found.delete('main.js');

const list = [...found].sort((a, b) => (b === 'lib/three.min.js') - (a === 'lib/three.min.js') || a.localeCompare(b)), start = '<!-- 미리 받기: tools/preload.mjs 가 쓴다 -->', end = '<!-- 미리 받기 끝 -->', html = readFileSync(page, 'utf8'), a = html.indexOf(start), b = html.indexOf(end);
if (a < 0 || b < a) throw new Error('index.html 에 미리 받기 자리가 없습니다');
writeFileSync(page, html.slice(0, a) + [start, ...list.map(f => `<link rel="modulepreload" href="js/${f}">`)].join('\n') + '\n' + html.slice(b));
console.log(`모듈 ${list.length}개`);
