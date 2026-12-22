// js/almanac.js와 js/data/stars.js 검증. 프로젝트 루트에서: node --test tests/almanac.test.mjs
//
// 기준값은 검증할 코드와 따로 얻은 것들이다.
//  - KASI: 한국천문연구원 천문우주지식정보 '달력자료' 2021~2028년(24절기 시각)
//  - 음력 표: korean_lunar_calendar 0.4.0에 실린 한국천문연구원 음양력 표 1899~2050년
//    (MIT, Copyright (c) 2018-2026 Jinil Lee, https://github.com/usingsky/korean_lunar_calendar_py)
//  - USNO: 미국 해군성천문대 API(춘추분·하지·동지, 월상, 항성시, 별의 고도와 방위각)
//  - JPL Horizons(DE441): 해와 달의 위치
//  - 히파르코스 목록(ESA 1997, CDS I/239): 칠수 구성별의 자리와 등급

import test from 'node:test';
import assert from 'node:assert/strict';
import { statSync } from 'node:fs';
import {
  koreaTime, solarLongitude, solarTerm, lunarDate, hourBranch, moon, sun, sidereal, toHorizon,
  dragonSeason, zodiacYear, homeSky,
} from '../js/almanac.js';
import { STARS, DRAGON, FIGURES, ANTARES, radec } from '../js/data/stars.js';

const DAY = 864e5;
const RAD = Math.PI / 180;
const MINUTE = 6e4;
const wrap180 = deg => ((deg + 540) % 360 + 360) % 360 - 180;
const near = (actual, expected, tolerance, label) => assert.ok(
  Math.abs(actual - expected) <= tolerance, `${label}: ${actual} (기준 ${expected}, 허용 ${tolerance})`,
);
// 두 방향 사이의 각(도)
function separation(lon1, lat1, lon2, lat2) {
  const h = Math.sin((lat1 - lat2) * RAD / 2) ** 2
    + Math.cos(lat1 * RAD) * Math.cos(lat2 * RAD) * Math.sin((lon1 - lon2) * RAD / 2) ** 2;
  return 2 * Math.asin(Math.sqrt(h)) / RAD;
}
// 'MMDDhhmm' → UT 기준 ms
const utc = (year, s) => Date.UTC(year, s.slice(0, 2) - 1, s.slice(2, 4), s.slice(4, 6), s.slice(6, 8));
const lunar = (...ymdhm) => lunarDate(koreaTime(...ymdhm));

// ---------------------------------------------------------------- 해와 절기

const KASI_TERMS = {
  2021: '01051223 01200540 02032359 02181944 03051754 03201837 04042235 04200533 05051547 05210437 06051952 06211232 07070605 07222326 08071554 08230635 09071853 09230421 10081039 10231351 11071359 11221134 12070657 12220059',
  2022: '01051814 01201139 02040551 02190143 03052344 03210033 04050420 04201124 05052126 05211023 06060126 06211814 07071138 07230507 08072129 08231216 09080032 09231004 10081622 10231936 11071945 11221720 12071246 12220648',
  2023: '01060005 01201730 02041143 02190734 03060536 03210624 04051013 04201714 05060319 05211609 06060718 06212358 07071731 07231050 08080323 08231801 09080627 09231550 10082216 10240121 11080136 11222303 12071833 12221227',
  2024: '01060549 01202307 02041727 02191313 03051123 03201206 04041602 04192300 05050910 05202200 06051310 06210551 07062320 07221644 08070909 08222355 09071211 09222144 10080400 10230715 11070720 11220456 12070017 12211821',
  2025: '01051133 01200500 02032310 02181907 03051707 03201801 04042149 04200456 05051457 05210355 06051857 06211142 07070505 07222229 08071452 08230534 09071752 09230319 10080941 10231251 11071304 11221036 12070605 12220003',
  2026: '01051723 01201045 02040502 02190052 03052259 03202346 04050340 04201039 05052049 05210937 06060048 06211725 07071057 07230413 08072043 08231119 09072341 09230905 10081529 10231838 11071852 11221623 12071153 12220550',
  2027: '01052310 01201630 02041046 02190633 03060440 03210525 04050917 04201618 05060225 05211518 06060626 06212311 07071637 07231005 08080227 08231714 09080528 09231502 10082117 10240033 11080039 11222216 12071738 12221142',
  2028: '01060455 01202222 02041631 02191226 03051025 03201117 04041503 04192209 05050812 05202110 06051216 06210502 07062230 07221554 08070821 08222301 09071122 09222045 10080309 10230613 11070627 11220354 12062325 12211720',
};
const TERM_NAMES = '소한 대한 입춘 우수 경칩 춘분 청명 곡우 입하 소만 망종 하지 소서 대서 입추 처서 백로 추분 한로 상강 입동 소설 대설 동지'.split(' ');

test('24절기: KASI 2021~2028년 192개와 1분 안에서 맞는다', () => {
  for (const [year, row] of Object.entries(KASI_TERMS)) {
    row.split(' ').forEach((stamp, i) => {
      const at = utc(year, stamp) - 9 * 60 * MINUTE;
      const term = solarTerm(new Date(at));
      assert.equal(term.name, TERM_NAMES[i], `${year} ${stamp}`);
      near((term.start - at) / MINUTE, 0, 1, `${year} ${term.name} 시각(분)`);
      // 절기가 드는 날은 0시부터 밤 12시까지 그 절기, 하루 전은 앞 절기
      const [month, day] = [+stamp.slice(0, 2), +stamp.slice(2, 4)];
      assert.equal(solarTerm(koreaTime(+year, month, day, 0, 0)).name, TERM_NAMES[i]);
      assert.equal(solarTerm(koreaTime(+year, month, day, 23, 59)).name, TERM_NAMES[i]);
      const before = solarTerm(new Date(koreaTime(+year, month, day) - 1));
      assert.equal(before.name, TERM_NAMES[(i + 23) % 24]);
      assert.equal(before.next.name, TERM_NAMES[i]);
      near((before.next.start - at) / MINUTE, 0, 1, `${year} 앞 절기에서 본 ${TERM_NAMES[i]} 시각(분)`);
    });
  }
});

test('춘분·하지·추분·동지: USNO 1900~2100년과 1분 안에서 맞는다', () => {
  const USNO = {
    1900: '03210139 06212140 09231220 12220641', 1912: '03202329 06211917 09231008 12220445',
    1925: '03210312 06212250 09231343 12220837', 1935: '03211318 06220838 09232338 12221837',
    1948: '03201657 06211211 09230322 12212233', 1955: '03210935 06220431 09231941 12221511',
    1960: '03201443 06210942 09230059 12212026', 1968: '03201322 06210813 09222326 12211900',
    1976: '03201150 06210624 09222148 12211735', 1988: '03200939 06210357 09221929 12211528',
    1995: '03210214 06212034 09231213 12220817', 2004: '03200649 06210057 09221630 12211242',
    2012: '03200514 06202309 09221449 12211112', 2019: '03202158 06211554 09230750 12220419',
    2033: '03200722 06210101 09221651 12211346', 2045: '03200507 06202234 09221433 12211135',
    2060: '03192038 06201346 09220548 12210301', 2075: '03201147 06210441 09222059 12211827',
    2088: '03191518 06200757 09220019 12202157', 2100: '03201305 06210533 09222202 12211952',
  };
  for (const [year, row] of Object.entries(USNO)) {
    row.split(' ').forEach((stamp, i) => {
      const lon = solarLongitude(new Date(utc(year, stamp)));
      near(wrap180(lon - i * 90) / 360 * 365.2422 * 1440, 0, 1, `${year} ${stamp} (분)`);
    });
  }
});

// UT 시각, 해(적경·적위 J2000, 겉보기 황경), 달(적경·적위, 밝은 면 %)
const HORIZONS = [
  ['1900-01-15T03:00Z', 297.940386750, -20.969100572, 294.5490566, 109.578015803, 19.850998980, 99.52682],
  ['1921-08-08T21:00Z', 139.283214186, 15.798375014, 135.7302874, 203.979611162, -9.583373746, 32.10243],
  ['1945-08-15T03:00Z', 145.037150068, 13.956525446, 141.9168088, 221.786733005, -11.636673486, 41.67342],
  ['1958-03-01T15:00Z', 342.577352722, -7.398057791, 340.5295696, 105.194488412, 17.830415468, 77.50707],
  ['1969-07-20T20:17Z', 120.450979297, 20.496521106, 117.9107302, 187.084302969, -4.545205822, 32.98831],
  ['1988-09-17T01:00Z', 174.973233140, 2.175308880, 174.3617574, 235.993333573, -25.010547106, 28.97646],
  ['2002-06-04T11:30Z', 72.268371008, 22.438003378, 73.6735568, 1.872305426, -4.819136175, 36.27085],
  ['2017-02-26T14:58Z', 339.632133896, -8.580417766, 338.2015517, 339.796357470, -8.992708257, 0.00150],
  ['2026-12-22T12:00Z', 270.293634855, -23.435286174, 270.6431653, 65.432532535, 26.482377658, 96.14422],
  ['2040-10-10T00:00Z', 195.429448611, -6.577627111, 197.3012521, 241.061588024, -21.578984462, 15.66501],
  ['2071-05-05T09:00Z', 41.554612277, 16.037185222, 45.0026878, 116.241660693, 16.289141942, 34.05860],
  ['2099-12-31T15:00Z', 279.608783913, -23.132500619, 280.2221156, 153.370574232, 12.639570392, 80.89446],
];

test('해와 달의 자리: JPL Horizons 1900~2099년과 맞는다', () => {
  for (const [iso, sunRa, sunDec, sunLon, moonRa, moonDec, lit] of HORIZONS) {
    const date = new Date(iso);
    const s = sun(date);
    const m = moon(date);
    near(wrap180(solarLongitude(date) - sunLon), 0, 0.001, `${iso} 해의 황경`);
    near(separation(s.ra, s.dec, sunRa, sunDec), 0, 0.02, `${iso} 해의 적경·적위`);
    near(separation(m.ra, m.dec, moonRa, moonDec), 0, 0.05, `${iso} 달의 적경·적위`);
    near(m.illum, lit / 100, 0.002, `${iso} 달의 밝은 면`);
  }
});

// ---------------------------------------------------------------- 달

test('삭과 망: USNO 2026년과 자정에 바짝 붙은 합삭들', () => {
  const newMoons = '01181952 02171201 03190123 04171152 05162001 06150254 07140943 08121737 09110327 10101550 11090702 12090052';
  const fullMoons = '01031003 02012209 03031138 04020212 05011723 05310845 06292356 07291436 08280418 09261649 10260412 11241453 12240128';
  const check = (at, angle, name) => {
    const m = moon(new Date(at));
    near(wrap180(m.phase * 360 - angle) / 12.19 * 1440, 0, 1.5, `${new Date(at).toISOString()} ${name} (분)`);
    assert.equal(m.name, name);
  };
  for (const stamp of newMoons.split(' ')) check(utc(2026, stamp), 0, '삭');
  for (const stamp of fullMoons.split(' ')) check(utc(2026, stamp), 180, '보름달');
  for (const iso of ['2017-02-26T14:58Z', '2051-08-06T15:05Z', '2051-11-03T14:59Z', '2074-08-22T15:00Z']) check(+new Date(iso), 0, '삭');

  const tonight = moon(new Date('2026-12-22T12:00Z'));
  near(tonight.age, (new Date('2026-12-22T12:00Z') - utc(2026, '12090052')) / DAY, 0.002, '월령');
  assert.equal(tonight.waxing, true);
  assert.equal(moon(new Date('2026-12-28T12:00Z')).waxing, false);
});

test('달 이름은 차고 기우는 차례대로 나온다', () => {
  const names = [];
  for (let at = +new Date('2026-12-09T01:00Z'); at < +new Date('2027-01-07T20:00Z'); at += 3 * 36e5) {
    const { name } = moon(new Date(at));
    if (names.at(-1) !== name) names.push(name);
  }
  assert.deepEqual(names, ['삭', '초승달', '상현달', '차오르는 달', '보름달', '기우는 달', '하현달', '그믐달', '삭']);
});

// ---------------------------------------------------------------- 음력

// 한 해가 32비트 하나: 비트 0~11은 섣달~정월이 큰달(30일)인지, 12~15는 윤달 번호, 16은 윤달이 큰달인지
const KASI_LUNAR_YEARS = `
82c60ab5 830084bd 82c404ae 82c60a57 82fe554d c2c40d26 82c60d95 83014655 82c4056a c2c609ad 8300255d 82c404ae
83006a5b c2c40a4d 82c40d25 83005da9 82c60b55 c2c4056a 83002ada 82c6095d 830074bb c2c4049b 82c40a4b 83005b4b
82c406a9 c2c40ad4 83024bb5 82c402b6 82c6095b c3002537 82c40497 82fe6656 82c40e4a c2c60ea5 830156a9 82c605b5
82c402b6 c30138ae 82c4092e 83017c8d 82c40c95 c2c40d4a 83016d8a 82c60b69 82c6056d c301425b 82c4025d 82c4092d
83002d2b c2c40a95 83007d55 82c40b4a 82c60b55 c3015555 82c604db 82c4025b 83013857 c2c4052b 83008a9b 82c40695
82c406aa c3006aea 82c60ab5 82c404b6 83004aae c2c60a57 82c40527 82fe3726 82c60d95 c30076b5 82c4056a 82c609ad
830054dd c2c404ae 82c40a4e 83004d4d 82c40d25 c3008d59 82c40b54 82c60d6a 8301695a c2c6095b 82c4049b 83004a9b
82c40a4b c300ab27 82c406a5 82c406d4 83026b75 c2c402b6 82c6095b 830054b7 82c40497 c2c4064b 82fe374a 82c60ea5
830086d9 c2c605ad 82c402b6 8300596e 82c4092e c2c40c96 83004e95 82c40d4a 82c60da5 c3002755 82c4056c 83027abb
82c4025d c2c4092d 83005cab 82c40a95 82c40b4a c3013b4a 82c60b55 8300955d 82c404ba c2c60a5b 83005557 82c4052b
82c40a95 c3004b95 82c406aa 82c60ad5 830026b5 c2c404b6 83006a6e 82c60a57 82c40527 c2fe56a6 82c60d93 82c405aa
83003b6a c2c6096d 8300b4af 82c404ae 82c40a4d c3016d0d 82c40d25 82c40d52 83005dd4 c2c60b6a 82c6096d 8300255b
82c4049b c3007a57 82c40a4b 82c40b25 83015b25 c2c406d4 82c60ada 830138b6`.trim().split(/\s+/).map(hex => parseInt(hex, 16));

test('음력: KASI 표의 1900~2050년 모든 달이 첫날과 끝날까지 맞는다', () => {
  let start = Date.UTC(1899, 1, 10) / DAY; // 음력 1899년 정월 초하루
  let months = 0;
  KASI_LUNAR_YEARS.forEach((bits, i) => {
    const year = 1899 + i;
    const leapMonth = bits >>> 12 & 15;
    const check = (month, leap, isLong) => {
      const length = isLong ? 30 : 29;
      for (const day of [1, length]) {
        const solar = new Date((start + day - 1) * DAY);
        const [y, m, d] = [solar.getUTCFullYear(), solar.getUTCMonth() + 1, solar.getUTCDate()];
        if (y < 1900 || y > 2050) continue;
        // 하루의 처음과 끝이 모두 같은 날이어야 한다(옛 표준시와 서머타임 기간 포함)
        for (const [hour, minute] of [[0, 0], [12, 0], [23, 59]]) {
          const got = lunar(y, m, d, hour, minute);
          assert.deepEqual(
            [got.year, got.month, got.leap, got.day, got.text.endsWith('그믐날')],
            [year, month, leap, day, day === length],
            `양력 ${y}-${m}-${d} ${hour}:${minute}`,
          );
        }
      }
      start += length;
      months++;
    };
    for (let month = 1; month <= 12; month++) {
      check(month, false, bits >>> (12 - month) & 1);
      if (month === leapMonth) check(month, true, bits >>> 16 & 1);
    }
  });
  assert.equal(months, 1880);
});

test('설날과 추석: 널리 알려진 날짜(중국과 하루 다른 해 포함)', () => {
  const SEOLLAL = `1985-02-20 1986-02-09 1987-01-29 1988-02-18 1989-02-06 1990-01-27 1995-01-31 1997-02-08 2000-02-05
    2002-02-12 2010-02-14 2015-02-19 2017-01-28 2018-02-16 2019-02-05 2020-01-25 2021-02-12 2022-02-01 2023-01-22
    2024-02-10 2025-01-29 2026-02-17 2027-02-07 2028-01-27`.split(/\s+/);
  const CHUSEOK = `1994-09-20 2000-09-12 2005-09-18 2010-09-22 2014-09-08 2017-10-04 2018-09-24 2019-09-13 2020-10-01
    2021-09-21 2022-09-10 2023-09-29 2024-09-17 2025-10-06 2026-09-25 2027-09-15 2028-10-03`.split(/\s+/);
  const at = iso => lunar(...iso.split('-').map(Number), 12);
  for (const iso of SEOLLAL) {
    const { year, month, day, leap } = at(iso);
    assert.deepEqual([year, month, day, leap], [+iso.slice(0, 4), 1, 1, false], `설날 ${iso}`);
  }
  for (const iso of CHUSEOK) {
    const { month, day, leap } = at(iso);
    assert.deepEqual([month, day, leap], [8, 15, false], `추석 ${iso}`);
  }
  // 중국 춘절은 1988-02-17, 1997-02-07, 2027-02-06, 2028-01-26. 이날 한국은 아직 섣달 그믐이다
  for (const iso of ['1988-02-17', '1997-02-07', '2027-02-06', '2028-01-26']) assert.match(at(iso).text, /섣달 그믐날$/);
});

test('음력 표기', () => {
  assert.equal(lunar(2026, 12, 22, 12).text, '병오년 동짓달 열나흗날');
  assert.equal(lunar(2027, 2, 6, 12).text, '병오년 섣달 그믐날');
  assert.equal(lunar(2027, 2, 7, 12).text, '정미년 정월 초하룻날');
  assert.equal(lunar(2026, 9, 25, 12).text, '병오년 팔월 보름날');
  assert.equal(lunar(2025, 8, 10, 12).text, '을사년 윤유월 열이렛날');
  assert.equal(lunar(2023, 3, 22, 12).text, '계묘년 윤이월 초하룻날');
  assert.equal(lunar(2033, 12, 22, 12).text, '계축년 윤동짓달 초하룻날');
  assert.equal(lunar(2026, 5, 5, 12).yearHanja, '丙午');
  // Intl의 dangi 달력이 하루 틀리는 달. 합삭이 2017-02-26 23:58(KST)이므로 이날이 초하루다
  assert.equal(lunar(2017, 2, 26, 12).text, '정유년 이월 초하룻날');
  // 2050년 뒤로는 공식 표가 없다. 합삭이 자정에서 5분 안쪽인 세 곳은 USNO 시각으로 따졌다
  assert.equal(lunar(2051, 8, 7, 12).day, 1);
  assert.equal(lunar(2051, 11, 3, 12).day, 1);
  assert.equal(lunar(2074, 8, 23, 12).day, 1);
});

// ---------------------------------------------------------------- 한국의 옛 시계

test('옛 표준시와 서머타임: 한국의 벽시계 시각이 올바른 순간이 된다', () => {
  const cases = [
    [[2026, 12, 22, 9, 0], '2026-12-22T00:00:00.000Z'],
    [[1945, 8, 15, 12, 0], '1945-08-15T03:00:00.000Z'],
    [[1955, 1, 1, 0, 0], '1954-12-31T15:30:00.000Z'], // UTC+8:30
    [[1958, 7, 1, 12, 0], '1958-07-01T02:30:00.000Z'], // UTC+8:30에 서머타임
    [[1961, 8, 9, 12, 0], '1961-08-09T03:30:00.000Z'], // UTC+8:30의 마지막 날
    [[1961, 8, 10, 12, 0], '1961-08-10T03:00:00.000Z'],
    [[1987, 7, 1, 12, 0], '1987-07-01T02:00:00.000Z'], // 서머타임 UTC+10
    [[1988, 9, 17, 10, 30], '1988-09-17T00:30:00.000Z'],
    [[1988, 12, 1, 12, 0], '1988-12-01T03:00:00.000Z'],
  ];
  for (const [wall, iso] of cases) assert.equal(koreaTime(...wall).toISOString(), iso, wall.join('-'));

  // 시계가 0시에 앞으로 건너뛰어 0시대가 없던 날. 0시대를 넣어도 그날로 남고, 0시는 그날의 첫 순간이 된다
  const JUMPS = `1948-06-01 1949-04-03 1950-04-01 1951-05-06 1955-05-05 1956-05-20 1957-05-05 1958-05-04 1959-05-03
    1960-05-01 1961-08-10`.split(/\s+/).map(iso => iso.split('-').map(Number));
  const seoulDate = ms => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(ms);
  for (const [y, m, d] of JUMPS) {
    const today = seoulDate(koreaTime(y, m, d, 12));
    for (const minute of [0, 29, 30, 59]) assert.equal(seoulDate(koreaTime(y, m, d, 0, minute)), today, `${today} 0시 ${minute}분`);
    assert.notEqual(seoulDate(koreaTime(y, m, d) - 1), today);
  }
  // 시계를 되돌려 밤 11시대가 두 번 있던 날의 이튿날 0시도 그날의 첫 순간이다
  for (const [y, m, d] of [[1948, 9, 13], [1954, 3, 21], [1960, 9, 18]]) {
    assert.equal(seoulDate(koreaTime(y, m, d)), seoulDate(koreaTime(y, m, d, 12)));
    assert.notEqual(seoulDate(koreaTime(y, m, d) - 1), seoulDate(koreaTime(y, m, d)));
  }
  // 서머타임 중 0시 30분에 태어난 사람: 표준시로는 전날이지만 그날의 달력을 따른다
  assert.equal(lunar(1988, 6, 14, 0, 30).text, '무진년 오월 초하룻날');
  assert.equal(lunar(1988, 6, 13, 23, 30).text, '무진년 사월 그믐날');
});

test('십이지 시각은 한국 시계로 센다', () => {
  const at = (hour, minute = 0) => hourBranch(koreaTime(2026, 12, 22, hour, minute)).name;
  assert.deepEqual([at(22, 59), at(23), at(0), at(0, 59), at(1), at(11), at(12, 59), at(13)],
    ['해시', '자시', '자시', '자시', '축시', '오시', '오시', '미시']);
  assert.deepEqual(hourBranch(koreaTime(2026, 12, 22, 23, 30)), { name: '자시', hanja: '子時', animal: '쥐' });
  assert.equal(hourBranch(koreaTime(1988, 7, 1, 23, 10)).name, '자시');
  assert.equal(hourBranch(koreaTime(1958, 7, 1, 3, 0)).name, '인시');
});

test('간지와 띠', () => {
  assert.deepEqual(zodiacYear(2026), { ganji: '병오', hanja: '丙午', animal: '말', color: '붉은' });
  assert.deepEqual(zodiacYear(2024), { ganji: '갑진', hanja: '甲辰', animal: '용', color: '푸른' });
  assert.deepEqual(zodiacYear(1988), { ganji: '무진', hanja: '戊辰', animal: '용', color: '황금' });
  assert.deepEqual(zodiacYear(1900), { ganji: '경자', hanja: '庚子', animal: '쥐', color: '흰' });
  assert.deepEqual(zodiacYear(1983), { ganji: '계해', hanja: '癸亥', animal: '돼지', color: '검은' });
  assert.equal(new Set(Array.from({ length: 60 }, (_, i) => zodiacYear(1984 + i).ganji)).size, 60);
  // 띠는 음력 해로 따진다: 1990년 1월생은 아직 기사년 뱀띠
  assert.equal(zodiacYear(lunar(1990, 1, 10, 12).year).animal, '뱀');
});

// ---------------------------------------------------------------- 용의 자리

test('용은 춘분날 하늘에 오르고 추분날 못에 잠긴다', () => {
  const at = (...wall) => {
    const { place, daysLeft, next, since, until } = dragonSeason(koreaTime(...wall));
    return [place, daysLeft, next, +since, +until];
  };
  assert.deepEqual(at(2026, 12, 22, 12), ['못', 89, '춘분', +koreaTime(2026, 9, 23), +koreaTime(2027, 3, 21)]);
  assert.deepEqual(at(2026, 3, 19, 23, 59), ['못', 1, '춘분', +koreaTime(2025, 9, 23), +koreaTime(2026, 3, 20)]);
  assert.deepEqual(at(2026, 3, 20, 0, 0), ['하늘', 187, '추분', +koreaTime(2026, 3, 20), +koreaTime(2026, 9, 23)]);
  assert.deepEqual(at(2026, 9, 22, 23, 59), ['하늘', 1, '추분', +koreaTime(2026, 3, 20), +koreaTime(2026, 9, 23)]);
  assert.deepEqual(at(2026, 9, 23, 0, 0), ['못', 179, '춘분', +koreaTime(2026, 9, 23), +koreaTime(2027, 3, 21)]);

  // 몇 해를 하루씩 걸으며: 언제나 since <= 지금 < until이고 남은 날이 하루씩 준다
  for (const year of [1900, 1957, 1988, 2026, 2100]) {
    let previous;
    for (let day = 1; day <= 365; day++) {
      const now = koreaTime(year, 1, day, 15, 30);
      const season = dragonSeason(now);
      assert.ok(season.since <= now && now < season.until);
      if (previous?.place === season.place) assert.equal(season.daysLeft, previous.daysLeft - 1);
      else if (previous) assert.equal(previous.daysLeft, 1);
      previous = season;
    }
  }
});

// ---------------------------------------------------------------- 항성시와 지평좌표

test('항성시: Meeus 예제 12와 USNO', () => {
  const hms = (h, m, s) => (h + m / 60 + s / 3600) * 15;
  near(sidereal(new Date('1987-04-10T00:00Z'), 0), hms(13, 10, 46.1351), 0.0002, 'Meeus 1987-04-10 0시');
  near(sidereal(new Date('1958-07-01T13:00Z'), 126.978), hms(16, 4, 12.8617), 0.0002, 'USNO 1958 서울');
  near(sidereal(new Date('2026-12-22T12:00Z'), 126.978), hms(2, 32, 9.3582), 0.0002, 'USNO 2026 서울');
});

const indexOf = (ra, dec) => {
  let best = 0;
  let least = 360;
  for (let i = 0; i < STARS.count; i++) {
    const d = separation(STARS.ra[i], STARS.dec[i], ra, dec);
    if (d < least) [best, least] = [i, d];
  }
  return best;
};
const SEOUL = [37.5665, 126.978];
const BRIGHT = {
  Arcturus: [213.915, 19.183], Spica: [201.298, -11.161], Sirius: [101.287, -16.716], Vega: [279.235, 38.784],
  Dubhe: [165.932, 61.751], Antares: [247.352, -26.432], Shaula: [263.402, -37.104], 'Kaus Australis': [276.043, -34.385],
  Altair: [297.696, 8.868], Betelgeuse: [88.793, 7.407], Acrux: [186.65, -63.099], Polaris: [37.955, 89.264],
};

test('별의 고도와 방위각: USNO 1905~2026년, 서울과 시드니', () => {
  const USNO = [
    ['1905-03-10T16:00Z', SEOUL, { Spica: [36.2061, 148.4822], Betelgeuse: [6.7655, 274.1329], Vega: [13.5097, 51.2211] }],
    ['1958-07-01T13:00Z', SEOUL, { Antares: [25.8713, 174.3531], Shaula: [12.7236, 162.4333], Vega: [60.4361, 75.8545] }],
    ['2026-06-15T13:00Z', SEOUL, {
      Antares: [22.7051, 158.7272], Spica: [36.1388, 209.7931], Shaula: [7.4524, 150.2854],
      'Kaus Australis': [4.033, 140.1954], Altair: [19.5026, 93.6971], Arcturus: [68.8988, 211.8162],
    }],
    ['2026-12-22T20:00Z', SEOUL, {
      Arcturus: [38.2763, 94.7429], Spica: [26.5075, 131.2932], Sirius: [13.8945, 235.6053],
      Vega: [3.621, 41.9625], Dubhe: [65.458, 9.1519], Polaris: [37.3409, 359.2743],
    }],
    ['2026-06-15T13:00Z', [-33.8688, 151.2093], { Antares: [82.3666, 344.5122], Acrux: [41.8538, 212.5789] }],
  ];
  for (const [iso, [lat, lon], stars] of USNO) {
    for (const [name, [alt, az]] of Object.entries(stars)) {
      const i = indexOf(...BRIGHT[name]);
      const got = toHorizon(STARS.ra[i], STARS.dec[i], new Date(iso), lat, lon);
      near(separation(got.az, got.alt, az, alt), 0, 0.03, `${iso} ${name}`);
    }
  }
  // 지구 중심에서 본 달. USNO 값도 같은 기준이다
  const at = new Date('2026-12-22T20:00Z');
  const m = moon(at);
  const got = toHorizon(m.ra, m.dec, at, ...SEOUL);
  near(separation(got.az, got.alt, 290.5033, 18.4176), 0, 0.05, '달');
});

test('radec을 주석의 방법대로 돌리면 toHorizon과 같은 하늘이 된다', () => {
  [0, 1, 0].forEach((n, i) => near(radec(123, 90)[i], n, 1e-12, '하늘의 북극'));
  // three.js의 rotation.set(x, y, 0)과 같은 순서(XYZ): y축으로 먼저 돌리고 x축으로 기울인다
  const rotate = ([x, y, z], tilt, turn) => {
    const [ct, st, cy, sy] = [Math.cos(tilt), Math.sin(tilt), Math.cos(turn), Math.sin(turn)];
    const [x1, z1] = [cy * x + sy * z, cy * z - sy * x];
    return [x1, ct * y - st * z1, st * y + ct * z1];
  };
  const date = new Date('2026-06-15T13:00Z');
  for (const [lat, lon] of [SEOUL, [-33.8688, 151.2093]]) {
    for (let i = 0; i < 200; i++) {
      const [ra, dec] = [STARS.ra[i], STARS.dec[i]];
      const [east, up, south] = rotate(radec(ra, dec), (lat - 90) * RAD, -(sidereal(date, lon) + 90) * RAD);
      const { alt, az } = toHorizon(ra, dec, date, lat, lon);
      const d = separation(Math.atan2(east, -south) / RAD, Math.asin(Math.min(1, up)) / RAD, az, alt);
      assert.ok(d < 0.4, `별 ${i}: ${d}도`); // J2000부터의 세차 0.37도까지는 다를 수 있다
    }
  }
});

test('보는 사람의 하늘은 시간대로 짐작하고, 모르면 서울이다', () => {
  const before = process.env.TZ;
  const at = zone => {
    process.env.TZ = zone;
    return homeSky();
  };
  assert.deepEqual(at('Asia/Seoul'), { lat: 37.5665, lon: 126.978, name: '서울' });
  assert.equal(at('America/New_York').name, '뉴욕');
  assert.equal(at('Asia/Kolkata').name, '뉴델리');
  assert.equal(at('Asia/Ho_Chi_Minh').name, '호찌민');
  assert.equal(at('Antarctica/Troll').name, '서울');
  assert.equal(at('UTC').name, '서울');
  if (before === undefined) delete process.env.TZ;
  else process.env.TZ = before;
});

// ---------------------------------------------------------------- 별 자료

test('별 목록: 개수, 밝기순, 범위, 크기', () => {
  assert.equal(STARS.count, 5079);
  for (const key of ['ra', 'dec', 'mag', 'bv']) {
    assert.ok(STARS[key] instanceof Float32Array);
    assert.equal(STARS[key].length, STARS.count);
    assert.ok(STARS[key].every(Number.isFinite), key);
  }
  for (let i = 1; i < STARS.count; i++) assert.ok(STARS.mag[i] >= STARS.mag[i - 1]);
  assert.ok(STARS.ra.every(ra => ra >= 0 && ra < 360) && STARS.dec.every(dec => Math.abs(dec) <= 90));
  near(STARS.mag[STARS.count - 1], 6, 1e-6, '가장 어두운 별');
  // 밝은 차례: 시리우스, 카노푸스, 아르크투루스, 센타우루스 알파, 베가, 카펠라, 리겔, 프로키온
  const brightest = [[101.287, -16.716, -1.46], [95.988, -52.696, -0.72], [213.915, 19.182, -0.04], [219.9, -60.835, -0.01],
    [279.235, 38.784, 0.03], [79.172, 45.998, 0.08], [78.634, -8.202, 0.12], [114.825, 5.225, 0.38]];
  brightest.forEach(([ra, dec, mag], i) => {
    near(separation(STARS.ra[i], STARS.dec[i], ra, dec), 0, 0.01, `밝기 ${i + 1}위 자리`);
    near(STARS.mag[i], mag, 1e-6, `밝기 ${i + 1}위 등급`);
  });
  // 1946년 폭발 때의 2.0등급으로 적힌 북쪽왕관자리 T는 들어 있지 않다
  assert.ok(!STARS.ra.some((ra, i) => separation(ra, STARS.dec[i], 239.876, 25.92) < 0.02));
  assert.ok(statSync(new URL('../js/data/stars.js', import.meta.url)).size < 80 * 1024);
});

test('동방청룡 칠수: 구성별의 자리와 밝기가 히파르코스 목록과 같다', () => {
  // [적경, 적위, V등급] J2000. 용의 머리에서 꼬리 쪽 차례대로
  const EXPECTED = {
    각: [[203.673, -0.596, 3.38], [201.298, -11.161, 0.98]],
    항: [[214.777, -13.371, 4.52], [213.224, -10.274, 4.18], [214.004, -6.001, 4.07], [217.051, -2.228, 4.81]],
    저: [[222.72, -16.042, 2.75], [228.055, -19.792, 4.54], [233.882, -14.79, 3.91], [229.252, -9.383, 2.61]],
    방: [[241.359, -19.805, 2.56], [240.083, -22.622, 2.29], [239.713, -26.114, 2.89], [239.221, -29.214, 3.87]],
    심: [[245.297, -25.593, 2.9], [247.352, -26.432, 1.06], [248.971, -28.216, 2.82]],
    미: [[252.541, -34.293, 2.29], [252.968, -38.047, 3], [253.646, -42.361, 3.62], [258.038, -43.239, 3.32],
      [264.33, -42.998, 1.86], [266.896, -40.127, 2.99], [265.622, -39.03, 2.39], [263.402, -37.104, 1.62], [262.691, -37.296, 2.7]],
    기: [[271.452, -30.424, 2.98], [275.249, -29.828, 2.72], [276.043, -34.385, 1.79], [274.407, -36.762, 3.1]],
  };
  assert.deepEqual(DRAGON.map(mansion => mansion.name), Object.keys(EXPECTED));
  assert.deepEqual(DRAGON.map(mansion => mansion.hanja).join(''), '角亢氐房心尾箕');
  for (const { name, stars, lines, part, modern, note } of DRAGON) {
    assert.equal(stars.length, EXPECTED[name].length);
    stars.forEach((star, i) => {
      const [ra, dec, mag] = EXPECTED[name][i];
      near(separation(STARS.ra[star], STARS.dec[star], ra, dec), 0, 0.01, `${name} ${i + 1}번째 별의 자리`);
      near(STARS.mag[star], mag, 0.11, `${name} ${i + 1}번째 별의 등급`);
      assert.ok(STARS.ra[star] > 200 && STARS.ra[star] < 277 && STARS.dec[star] > -44 && STARS.dec[star] < 0);
    });
    assert.deepEqual(lines, stars.slice(1).map((star, i) => [stars[i], star]));
    assert.ok(part && modern && note.endsWith('.'));
  }
  // 용의 심장은 안타레스이고 심수의 한가운데에 있다
  assert.equal(DRAGON[4].stars[1], ANTARES);
  assert.ok(STARS.bv[ANTARES] > 1.8);
});

test('다른 옛 별자리: 번호가 옳고 별들이 가까이 모여 있다', () => {
  assert.deepEqual(FIGURES.map(figure => figure.name), ['북두칠성', '삼태성', '대각', '남두육성', '견우', '직녀', '삼수', '묘수']);
  const star = name => indexOf(...BRIGHT[name]);
  const has = (figure, name) => FIGURES.find(f => f.name === figure).stars.includes(star(name));
  assert.ok(has('북두칠성', 'Dubhe') && has('대각', 'Arcturus') && has('견우', 'Altair') && has('직녀', 'Vega') && has('삼수', 'Betelgeuse'));
  for (const { name, hanja, modern, stars, lines, note } of FIGURES) {
    assert.ok(hanja && modern && note.endsWith('.'));
    assert.equal(new Set(stars).size, stars.length);
    assert.ok(stars.every(i => Number.isInteger(i) && i >= 0 && i < STARS.count));
    for (const [a, b] of lines) {
      assert.ok(stars.includes(a) && stars.includes(b) && a !== b);
      assert.ok(separation(STARS.ra[a], STARS.dec[a], STARS.ra[b], STARS.dec[b]) < 13, name);
    }
  }
});
