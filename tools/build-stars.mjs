// 예일 밝은 별 목록에서 js/data/stars.js를 만든다. 프로젝트 루트에서 실행한다.
//
//   node tools/build-stars.mjs                 원본을 내려받아 만든다(약 0.6MB)
//   node tools/build-stars.mjs bsc5.dat.gz     받아 둔 원본으로 만든다
//
// 하는 일: 원본 확인(SHA-256) → V 6.0등급까지 추리기 → 밝기순 정렬 → 별 하나를 6바이트로 압축 →
//          별자리 구성별을 바이어 이름으로 찾아 번호로 바꾸기 → stars.js 쓰기

import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

const SOURCE = 'http://tdc-www.harvard.edu/catalogs/bsc5.dat.gz';
const SHA256 = '0471ced07fc241e625613baa689b2fa5f4b59fd733f731003e57d2d436036cdb';
const OUTPUT = new URL('../js/data/stars.js', import.meta.url);
const FAINTEST = 6;

// HR 5958 = 북쪽왕관자리 T. 목록의 2.0등급은 1946년 신성 폭발 때 값이고 평소에는 10등급 안팎이라 뺀다
const EXCLUDED = new Set([5958]);

// ---------------------------------------------------------------- 별자리

// chains는 이어 그릴 별의 차례. 바이어 이름은 목록의 표기(Alp Vir, Zet2Sco), 이름 없는 별은 플램스티드 번호(17 Tau)로 적는다.
// 모양은 『보천가』의 묘사를 따랐다. 용은 머리에서 꼬리 쪽으로 적는다
const DRAGON = [
  {
    name: '각', hanja: '角', part: '뿔', modern: '처녀자리',
    chains: ['Zet Vir, Alp Vir'],
    note: '『설문해자』가 쓰인 2세기 초에는 춘분날 해 질 무렵 으뜸별 스피카가 동쪽 지평선에 떠올랐다.',
  },
  {
    name: '항', hanja: '亢', part: '목', modern: '처녀자리',
    chains: ['Lam Vir, Kap Vir, Iot Vir, Phi Vir'],
    note: '별 노래 『보천가』는 이 네 별의 모양을 굽은 활에 빗댔다.',
  },
  {
    name: '저', hanja: '氐', part: '가슴', modern: '천칭자리',
    chains: ['Alp2Lib, Iot1Lib, Gam Lib, Bet Lib'],
    note: '『보천가』는 이 네 별을 비스듬히 기울여 쌀을 되는 말(斗)에 빗댔다.',
  },
  {
    name: '방', hanja: '房', part: '배', modern: '전갈자리',
    chains: ['Bet1Sco, Del Sco, Pi Sco, Rho Sco'],
    note: '곧게 늘어선 네 별로, 황도가 이 사이를 지나 해와 달과 행성이 드나든다.',
  },
  {
    name: '심', hanja: '心', part: '심장', modern: '전갈자리',
    chains: ['Sig Sco, Alp Sco, Tau Sco'],
    note: '가운데 붉은 별 안타레스가 용의 심장이며, 옛 이름은 큰 불이라는 뜻의 대화(大火)이다.',
  },
  {
    name: '미', hanja: '尾', part: '꼬리', modern: '전갈자리',
    chains: ['Eps Sco, Mu 1Sco, Zet2Sco, Eta Sco, The Sco, Iot1Sco, Kap Sco, Lam Sco, Ups Sco'],
    note: '『보천가』는 갈고리처럼 굽은 이 아홉 별을 푸른 용의 꼬리라고 노래했다.',
  },
  {
    name: '기', hanja: '箕', part: '꼬리 끝', modern: '궁수자리',
    chains: ['Gam2Sgr, Del Sgr, Eps Sgr, Eta Sgr'],
    note: '곡식을 까부르는 키 모양이며, 옛사람들은 바람을 좋아하는 별로 여겼다.',
  },
];

const FIGURES = [
  {
    name: '북두칠성', hanja: '北斗七星', modern: '큰곰자리',
    chains: ['Alp UMa, Bet UMa, Gam UMa, Del UMa, Eps UMa, Zet UMa, Eta UMa'],
    note: '사람의 수명을 맡은 신으로 믿어 왔으며, 지금도 많은 절에 칠성각이 남아 있다.',
  },
  {
    name: '삼태성', hanja: '三台星', modern: '큰곰자리',
    chains: ['Iot UMa, Kap UMa', 'Lam UMa, Mu UMa', 'Nu UMa, Xi UMa'],
    note: '해를 삼킨 흑룡과 싸워 이긴 세쌍둥이가 별이 되었다는 이야기가 전한다.',
  },
  {
    name: '대각', hanja: '大角', modern: '목동자리',
    chains: ['Alp Boo', 'Eta Boo, Tau Boo, Ups Boo', 'Omi Boo, Pi 1Boo, Zet Boo'],
    note: '하늘 임금의 자리로 여긴 밝은 별이며, 양옆에 세 개씩 선 별은 섭제(攝提)라 부른다.',
  },
  {
    name: '남두육성', hanja: '南斗六星', modern: '궁수자리',
    chains: ['Zet Sgr, Tau Sgr, Sig Sgr, Phi Sgr, Lam Sgr, Mu Sgr'],
    note: '옛 이야기책 『수신기』에는 남두가 삶을, 북두가 죽음을 맡는다고 적혀 있다.',
  },
  {
    name: '견우', hanja: '牽牛', modern: '독수리자리',
    chains: ['Gam Aql, Alp Aql, Bet Aql'],
    note: '설화 속 견우별 알타이르이며, 옛 천문서에서는 염소자리의 다비흐를 견우라 했다.',
  },
  {
    name: '직녀', hanja: '織女', modern: '거문고자리',
    chains: ['Eps1Lyr, Alp Lyr, Zet1Lyr'],
    note: '으뜸별 베가가 직녀이며, 칠월 칠석에 은하수를 건너 견우를 만난다고 한다.',
  },
  {
    name: '삼수', hanja: '參宿', modern: '오리온자리',
    chains: ['Gam Ori, Del Ori, Bet Ori', 'Alp Ori, Zet Ori, Kap Ori', 'Del Ori, Eps Ori, Zet Ori'],
    note: '용의 심장인 심수가 뜰 무렵 서쪽으로 지는 별자리라, 둘은 한 하늘에서 거의 만나지 못한다.',
  },
  {
    name: '묘수', hanja: '昴宿', modern: '황소자리',
    chains: ['27 Tau, Eta Tau, 23 Tau, 17 Tau, 19 Tau, 20 Tau, Eta Tau', '20 Tau, 21 Tau'],
    note: '우리말로는 좀생이별이라 하며, 음력 이월 엿샛날 달과의 거리를 보고 한 해 농사를 점쳤다.',
  },
];

// ---------------------------------------------------------------- 목록 읽기

const file = process.argv[2]
  ? readFileSync(process.argv[2])
  : Buffer.from(await (await fetch(SOURCE)).arrayBuffer());
const digest = createHash('sha256').update(file).digest('hex');
if (digest !== SHA256) throw new Error(`원본이 다릅니다. SHA-256 ${digest}`);

// 색지수가 빈 별은 분광형으로 어림한다: 각 분광형의 0과 9.9에 해당하는 대략의 B-V
const COLOR_BY_TYPE = { O: [-0.33, -0.3], B: [-0.3, 0], A: [0, 0.3], F: [0.3, 0.58], G: [0.58, 0.9], K: [0.9, 1.5], M: [1.5, 1.65] };
function colorFromType(type) {
  const [, letter, step] = type.match(/([OBAFGKM])(\d?)/);
  const [from, to] = COLOR_BY_TYPE[letter];
  return from + (to - from) * (step || 5) / 10;
}

// 열 위치는 CDS V/50 ReadMe의 바이트 번호(1부터)
function parse(line) {
  const text = (from, to) => line.slice(from - 1, to).trim();
  const number = (from, to) => Number(text(from, to));
  if (!text(76, 77)) return null; // 신성·성단 등 별이 아닌 14개는 좌표가 비어 있다
  return {
    hr: number(1, 4),
    flamsteed: text(5, 7),
    bayer: line.slice(7, 14).replace(/\s+/g, ''), // 'Alp Vir' → 'AlpVir'
    constellation: text(12, 14),
    ra: 15 * (number(76, 77) + number(78, 79) / 60 + number(80, 83) / 3600),
    dec: (text(84, 84) === '-' ? -1 : 1) * (number(85, 86) + number(87, 88) / 60 + number(89, 90) / 3600),
    mag: number(103, 107),
    bv: text(110, 114) ? number(110, 114) : colorFromType(text(128, 147)),
  };
}

const stars = gunzipSync(file).toString('latin1').split('\n').filter(Boolean).map(parse)
  .filter(star => star && star.mag <= FAINTEST && !EXCLUDED.has(star.hr))
  .sort((a, b) => a.mag - b.mag || a.hr - b.hr);

// ---------------------------------------------------------------- 압축

// 별 하나에 6바이트. 적경 Uint16(20초각), 적위 Int16(10초각), 앞별과의 등급 차 Uint8(0.01), B-V Uint8(0.02)
const count = stars.length;
const packed = Buffer.alloc(count * 6);
let magnitude = -146;
stars.forEach((star, i) => {
  packed.writeUInt16LE(Math.round(star.ra / 360 * 65536) % 65536, i * 2);
  packed.writeInt16LE(Math.round(star.dec / 180 * 65536), count * 2 + i * 2);
  const hundredths = Math.round(star.mag * 100);
  packed.writeUInt8(hundredths - magnitude, count * 4 + i);
  magnitude = hundredths;
  packed.writeUInt8(Math.round((star.bv + 0.4) / 0.02), count * 5 + i);
});

// ---------------------------------------------------------------- 별자리를 번호로

function find(name) {
  const key = name.replace(/\s+/g, '');
  const [, flamsteed, constellation] = key.match(/^(\d*)\D*\d*([A-Z]\w\w)$/);
  // 밝기순이므로 이름이 같은 쌍성은 밝은 쪽이 걸린다
  const index = stars.findIndex(star => (
    flamsteed ? star.flamsteed === flamsteed && star.constellation === constellation : star.bayer === key
  ));
  if (index < 0) throw new Error(`목록에서 찾지 못했습니다: ${name}`);
  return index;
}

function toFigure({ chains, note, ...rest }) {
  const paths = chains.map(chain => chain.split(',').map(find));
  return {
    ...rest,
    stars: [...new Set(paths.flat())],
    lines: paths.flatMap(path => path.slice(1).map((to, i) => [path[i], to])),
    note,
  };
}

const print = list => list.map(toFigure).map(figure => {
  const fields = Object.entries(figure).map(([key, value]) => (
    `${key}: ${typeof value === 'string' ? `'${value}'` : JSON.stringify(value).replaceAll(',', ', ')}`
  ));
  return `  {\n    ${fields.slice(0, -3).join(', ')},\n    ${fields.slice(-3).join(',\n    ')},\n  },`;
}).join('\n');

// ---------------------------------------------------------------- 쓰기

writeFileSync(OUTPUT, `// 실제 밤하늘의 별 ${count}개(V 6.0등급까지)와 우리 옛 별자리.
// tools/build-stars.mjs가 만든 파일이니 직접 고치지 말고 스크립트를 고쳐 다시 만든다.
//
// 자료: D. Hoffleit & W. H. Warren Jr., The Bright Star Catalogue, 5th Revised Ed. (Preliminary Version), 1991.
//       NASA 천문자료센터(ADC) 배포, CDS 목록 번호 V/50. 하버드-스미스소니언 천체물리센터 사본에서 뽑았다.
//       ${SOURCE}
// 이용 조건: 원본에 라이선스 문구가 없고, 퍼블릭 도메인이라는 공식 선언은 찾지 못했다. ADC는 출처와 저자를 밝히면
//       자유롭게 배포해도 된다고 답한 바 있으나 그 답을 실은 데비안 yale 패키지 문서는 원본을 고친 판은 예외로 보았고,
//       NASA HEASARC는 저작권이 예일대 천문대나 저자에게 남아 있을 수 있다고 적었다. 그래서 여기에는 별의
//       위치·밝기·색이라는 관측값만 뽑아 새 형식으로 담고 출처를 밝힌다.
// 별자리는 『보천가』의 묘사대로 직접 적고, 천상열차분야지도를 옮긴 Stellarium의 한국 별자리와 구성별을 대조했다.
//       다른 것은 묘수의 한 별뿐이다(여기는 21 Tau, 그쪽은 16 Tau).

const PACKED = '${packed.toString('base64')}';

const bytes = Uint8Array.from(atob(PACKED), char => char.charCodeAt(0));
const count = bytes.length / 6;

// 밝은 별부터. ra·dec는 J2000 적경·적위(도), mag는 V등급, bv는 색지수 B-V(작을수록 푸르고 클수록 붉다)
export const STARS = {
  count,
  ra: Float32Array.from(new Uint16Array(bytes.buffer, 0, count), n => n / 65536 * 360),
  dec: Float32Array.from(new Int16Array(bytes.buffer, count * 2, count), n => n / 65536 * 180),
  mag: new Float32Array(count),
  bv: Float32Array.from(bytes.subarray(count * 5), n => n * 0.02 - 0.4),
};
let hundredths = -146; // 등급은 앞별과의 차이로 적혀 있다
for (let i = 0; i < count; i++) {
  hundredths += bytes[count * 4 + i];
  STARS.mag[i] = hundredths / 100;
}

// 용의 심장, 안타레스의 STARS 번호
export const ANTARES = ${find('Alp Sco')};

// 동방청룡 칠수. stars와 lines의 숫자는 STARS 번호이고, stars는 용의 머리에서 꼬리 쪽 차례다
export const DRAGON = [
${print(DRAGON)}
];

// 함께 그릴 옛 별자리. 형식은 DRAGON과 같다(part 없음)
export const FIGURES = [
${print(FIGURES)}
];

// 적경·적위(도) → 단위벡터. +y가 하늘의 북극이고, 안에서 올려다볼 때 좌우가 뒤집히지 않는 오른손 좌표다.
// 이 벡터들을 rotation.set((위도 - 90)°, -(sidereal(date, 경도) + 90)°, 0)으로 돌리면
// +x가 동쪽, +y가 천정, -z가 북쪽인 보는 사람의 하늘이 된다
export function radec(raDeg, decDeg) {
  const ra = raDeg * Math.PI / 180;
  const dec = decDeg * Math.PI / 180;
  return [Math.cos(dec) * Math.cos(ra), Math.sin(dec), -Math.cos(dec) * Math.sin(ra)];
}
`);

console.log(`별 ${count}개, stars.js ${(readFileSync(OUTPUT).length / 1024).toFixed(1)}KB`);
for (const { name, stars: members } of [...DRAGON, ...FIGURES].map(toFigure)) {
  console.log(name, members.map(i => `HR${stars[i].hr} ${stars[i].bayer || stars[i].flamsteed} V${stars[i].mag}`).join(', '));
}
