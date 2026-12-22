// 용오름의 천문·역법 계산. DOM도 외부 의존성도 없는 순수 함수만 둔다.
//
//  - 적경·적위는 모두 도(°) 단위, J2000 기준이다. 날짜에 따른 세차는 toHorizon 안에서 처리한다.
//  - '하루'는 한국 달력의 하루다. Intl의 Asia/Seoul을 쓰므로 옛 표준시(1954~61년 UTC+8:30)와
//    서머타임(1948~60년, 1987~88년)이 저절로 반영된다. 생년월일시는 koreaTime으로 Date를 만들어 넣는다.
//  - 1900~2100년에 맞췄다. JPL Horizons와 견준 오차는 황경이 해 1초각, 달 20초각 안쪽이고
//    적경·적위가 해 0.02도, 달 0.04도 안쪽이다. 절기와 합삭의 시각은 1분 안팎으로 맞는다.

const RAD = Math.PI / 180;
const HOUR = 36e5;
const DAY = 864e5;
const CENTURY = 36525 * DAY;
const J2000 = Date.UTC(2000, 0, 1, 12);
const OBLIQUITY = 23.43929;

const sin = deg => Math.sin(deg * RAD);
const cos = deg => Math.cos(deg * RAD);
const asin = x => Math.asin(Math.max(-1, Math.min(1, x))) / RAD;
const atan2 = (y, x) => Math.atan2(y, x) / RAD;
const mod = (a, n) => ((a % n) + n) % n;
const wrap180 = deg => mod(deg + 180, 360) - 180;

// ---------------------------------------------------------------- 한국의 시계

const seoulClock = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Seoul', hourCycle: 'h23',
  year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric',
});

// 그 순간 서울의 벽시계가 가리키는 값을 UTC인 양 읽은 ms
function wallClock(ms) {
  const p = {};
  for (const { type, value } of seoulClock.formatToParts(ms)) p[type] = +value;
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
}

const koreaDay = ms => Math.floor(wallClock(ms) / DAY);

// 한국의 벽시계 시각이 가리키는 순간
export function koreaTime(year, month, day, hour = 0, minute = 0) {
  const wall = Date.UTC(year, month - 1, day, hour, minute);
  const readWith = ms => wall - (wallClock(ms) - ms); // 그 무렵의 시차로 읽은 순간
  const before = readWith(wall - DAY);
  const after = readWith(wall + DAY);
  // 서머타임이 0시에 시작한 날의 0시대는 벽시계에 없었다. 그때는 앞선 시차로 읽어야 그날 안에 남는다
  return new Date(wallClock(before) !== wall && wallClock(after) === wall ? after : before);
}

const midnight = day => {
  const d = new Date(day * DAY);
  return +koreaTime(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
};

// ---------------------------------------------------------------- 해와 달의 자리

// ΔT = 지구시 - 세계시(초). 1900년부터 10년 간격. 2020년까지는 관측값, 그 뒤는 완만한 추정이다
const DELTA_T = [
  -2.8, 10.4, 21.2, 24, 24.3, 29.1, 33.2, 40.2, 50.5, 56.9, 63.8, 66.1, 69.4,
  69.5, 72, 76, 81, 87, 93, 99, 106,
];

// J2000부터 흐른 율리우스세기(지구시)
function centuries(ms) {
  const x = Math.max(0, Math.min(DELTA_T.length - 1.001, (ms - J2000) / CENTURY * 10 + 10));
  const i = Math.floor(x);
  const deltaT = DELTA_T[i] + (DELTA_T[i + 1] - DELTA_T[i]) * (x - i);
  return (ms + deltaT * 1000 - J2000) / CENTURY;
}

// 지구의 태양중심 황경. VSOP87D(Bretagnon & Francou 1988, IMCCE)에서 큰 항만 추렸다.
// [진폭 1e-8 rad, 위상, 각속도(rad/천년)]이고, 세 묶음은 차례로 시간의 0·1·2제곱에 곱한다
const EARTH = [
  [
    [175347046, 0, 0], [3341656, 4.6692568, 6283.07585], [34894, 4.6261, 12566.1517], [3418, 2.8289, 3.5231],
    [3497, 2.7441, 5753.3849], [3136, 3.6277, 77713.7715], [2676, 4.4181, 7860.4194], [2343, 6.1352, 3930.2097],
    [1273, 2.0371, 529.691], [1324, 0.7425, 11506.7698], [902, 2.045, 26.298], [1199, 1.1096, 1577.3435],
    [857, 3.508, 398.149], [780, 1.179, 5223.694], [990, 5.233, 5884.927], [753, 2.533, 5507.553],
    [505, 4.583, 18849.228], [492, 4.205, 775.523], [357, 2.92, 0.067], [284, 1.899, 796.298], [243, 0.345, 5486.778],
    [317, 5.849, 11790.629], [271, 0.315, 10977.079], [206, 4.806, 2544.314], [205, 1.869, 5573.143],
    [202, 2.458, 6069.777], [126, 1.083, 20.775], [156, 0.833, 213.299], [115, 0.645, 0.98], [103, 0.636, 4694.003],
    [102, 4.267, 7.114], [99, 6.21, 2146.17], [132, 3.411, 2942.463], [98, 0.68, 155.42], [85, 1.3, 6275.96],
    [75, 1.76, 5088.63], [102, 0.976, 15720.839], [85, 3.67, 71430.7], [74, 4.68, 801.82], [74, 3.5, 3154.69],
    [79, 3.04, 12036.46], [80, 1.81, 17260.15], [86, 5.98, 161000.69], [57, 2.78, 6286.6], [61, 1.82, 7084.9],
    [70, 0.83, 9437.76], [56, 4.39, 14143.5], [62, 3.98, 8827.39], [51, 0.28, 5856.48], [56, 3.47, 6279.55],
    [41, 5.37, 8429.24], [52, 1.33, 1748.02], [52, 0.19, 12139.55], [49, 0.49, 1194.45], [39, 6.17, 10447.39],
    [36, 1.78, 6812.77], [37, 6.04, 10213.29], [37, 2.57, 1059.38], [33, 0.59, 17789.85], [36, 1.71, 2352.87],
    [41, 2.4, 19651.05], [30, 2.74, 1349.87], [30, 0.44, 83996.85], [25, 3.16, 4690.48],
  ],
  [[628331966747, 0, 0], [206059, 2.67823, 6283.07585], [4303, 2.635, 12566.152], [425, 1.59, 3.52]],
  [[52919, 0, 0], [8720, 1.07, 6283.08]],
];

// 달의 황경·황위 주기항. Meeus, Astronomical Algorithms 47장(ELP-2000/82 축약).
// [D, M, M′, F의 배수, 계수 1e-6도]
const MOON_LON = [
  [0, 0, 1, 0, 6288774], [2, 0, -1, 0, 1274027], [2, 0, 0, 0, 658314], [0, 0, 2, 0, 213618],
  [0, 1, 0, 0, -185116], [0, 0, 0, 2, -114332], [2, 0, -2, 0, 58793], [2, -1, -1, 0, 57066],
  [2, 0, 1, 0, 53322], [2, -1, 0, 0, 45758], [0, 1, -1, 0, -40923], [1, 0, 0, 0, -34720],
  [0, 1, 1, 0, -30383], [2, 0, 0, -2, 15327], [0, 0, 1, 2, -12528], [0, 0, 1, -2, 10980],
  [4, 0, -1, 0, 10675], [0, 0, 3, 0, 10034], [4, 0, -2, 0, 8548], [2, 1, -1, 0, -7888],
  [2, 1, 0, 0, -6766], [1, 0, -1, 0, -5163], [1, 1, 0, 0, 4987], [2, -1, 1, 0, 4036],
  [2, 0, 2, 0, 3994], [4, 0, 0, 0, 3861], [2, 0, -3, 0, 3665], [0, 1, -2, 0, -2689],
  [2, 0, -1, 2, -2602], [2, -1, -2, 0, 2390], [1, 0, 1, 0, -2348], [2, -2, 0, 0, 2236],
  [0, 1, 2, 0, -2120], [0, 2, 0, 0, -2069], [2, -2, -1, 0, 2048], [2, 0, 1, -2, -1773],
  [2, 0, 0, 2, -1595], [4, -1, -1, 0, 1215], [0, 0, 2, 2, -1110], [3, 0, -1, 0, -892],
  [2, 1, 1, 0, -810], [4, -1, -2, 0, 759], [0, 2, -1, 0, -713], [2, 2, -1, 0, -700],
  [2, 1, -2, 0, 691], [2, -1, 0, -2, 596], [4, 0, 1, 0, 549], [0, 0, 4, 0, 537],
  [4, -1, 0, 0, 520], [1, 0, -2, 0, -487], [2, 1, 0, -2, -399], [0, 0, 2, -2, -381],
  [1, 1, 1, 0, 351], [3, 0, -2, 0, -340], [4, 0, -3, 0, 330], [2, -1, 2, 0, 327],
  [0, 2, 1, 0, -323], [1, 1, -1, 0, 299], [2, 0, 3, 0, 294],
];
const MOON_LAT = [
  [0, 0, 0, 1, 5128122], [0, 0, 1, 1, 280602], [0, 0, 1, -1, 277693], [2, 0, 0, -1, 173237],
  [2, 0, -1, 1, 55413], [2, 0, -1, -1, 46271], [2, 0, 0, 1, 32573], [0, 0, 2, 1, 17198],
  [2, 0, 1, -1, 9266], [0, 0, 2, -1, 8822], [2, -1, 0, -1, 8216], [2, 0, -2, -1, 4324],
  [2, 0, 1, 1, 4200], [2, 1, 0, -1, -3359],
];

// 황경의 장동(도)
const nutation = T => (
  -17.2 * sin(125.045 - 1934.136 * T) - 1.319 * sin(200.933 + 72001.54 * T) - 0.227 * sin(76.633 + 962535.763 * T)
  + 0.206 * sin(250.089 - 3868.272 * T) + 0.143 * sin(357.529 + 35999.05 * T) + 0.071 * sin(134.963 + 477198.868 * T)
) / 3600;

// 해의 겉보기 황경(그날의 분점 기준, 도). FK5 보정과 광행차를 포함한다
function sunLon(T) {
  const t = T / 10;
  const series = terms => terms.reduce((sum, [a, b, c]) => sum + a * Math.cos(b + c * t), 0);
  const earth = (series(EARTH[0]) + t * series(EARTH[1]) + t * t * series(EARTH[2])) * 1e-8 / RAD;
  const distance = 1.00014 + 0.016707 * Math.cos(3.0985 + 6283.0758 * t);
  return mod(earth + 180 - 0.000025 - 0.0056916 / distance + nutation(T), 360);
}

// 달의 겉보기 황경과 황위(그날의 분점 기준, 도)
function moonLonLat(T) {
  const L = 218.3164477 + 481267.88123421 * T - 0.0015786 * T * T;
  const D = 297.8501921 + 445267.1114034 * T - 0.0018819 * T * T;
  const M = 357.5291092 + 35999.0502909 * T - 0.0001536 * T * T;
  const Mp = 134.9633964 + 477198.8675055 * T + 0.0087414 * T * T;
  const F = 93.272095 + 483202.0175233 * T - 0.0036539 * T * T;
  const E = 1 - 0.002516 * T; // 지구 궤도 이심률이 줄어드는 만큼 M이 든 항을 줄인다
  const series = terms => terms.reduce((sum, [d, m, mp, f, c]) => (
    sum + c * E ** Math.abs(m) * sin(d * D + m * M + mp * Mp + f * F)
  ), 0);
  const planets = 3958 * sin(119.75 + 131.849 * T) + 1962 * sin(L - F) + 318 * sin(53.09 + 479264.29 * T);
  return [
    mod(L + (series(MOON_LON) + planets) * 1e-6 + nutation(T), 360),
    (series(MOON_LAT) - 2235 * sin(L)) * 1e-6,
  ];
}

// 그날의 분점 기준 황경·황위 → J2000 적경·적위
function toEquator(lon, lat, T) {
  const l = lon - nutation(T) - (5029.0966 * T + 1.1112 * T * T) / 3600;
  const [x, y, z] = [cos(lat) * cos(l), cos(lat) * sin(l), sin(lat)];
  return {
    ra: mod(atan2(y * cos(OBLIQUITY) - z * sin(OBLIQUITY), x), 360),
    dec: asin(z * cos(OBLIQUITY) + y * sin(OBLIQUITY)),
  };
}

export const solarLongitude = date => sunLon(centuries(+date));

export function sun(date) {
  const T = centuries(+date);
  return toEquator(sunLon(T), 0, T);
}

// ---------------------------------------------------------------- 달의 위상

const LUNATION = 29.530588861 * DAY;
const NEW_MOON_0 = Date.UTC(2000, 0, 6, 14, 20); // 평균 합삭의 기준점

const newMoons = new Map();

// k번째 합삭의 순간(ms). k=0은 2000년 1월 6일. 음력 계산이 같은 합삭을 거듭 찾으므로 값을 기억해 둔다
function newMoon(k) {
  let ms = newMoons.get(k);
  if (ms === undefined) {
    ms = NEW_MOON_0 + k * LUNATION;
    for (let i = 0; i < 7; i++) {
      const T = centuries(ms);
      ms -= wrap180(moonLonLat(T)[0] - sunLon(T)) / 360 * LUNATION;
    }
    newMoons.set(k, ms);
  }
  return ms;
}

// 해에서 달까지의 각도 상한과 이름
const MOON_NAMES = [
  [13, '삭'], [80, '초승달'], [100, '상현달'], [165, '차오르는 달'], [195, '보름달'],
  [260, '기우는 달'], [280, '하현달'], [347, '그믐달'], [360, '삭'],
];

export function moon(date) {
  const ms = +date;
  const T = centuries(ms);
  const [lon, lat] = moonLonLat(T);
  const angle = mod(lon - sunLon(T), 360);
  const k = Math.round((ms - NEW_MOON_0) / LUNATION - angle / 360);
  return {
    phase: angle / 360,
    illum: (1 - cos(angle) * cos(lat)) / 2,
    age: Math.max(0, (ms - newMoon(k)) / DAY),
    name: MOON_NAMES.find(([limit]) => angle <= limit)[1],
    waxing: angle < 180,
    ...toEquator(lon, lat, T),
  };
}

// ---------------------------------------------------------------- 절기와 용의 자리

// 황경 0도(춘분)부터 15도마다
const TERMS = [
  ['춘분', '春分'], ['청명', '淸明'], ['곡우', '穀雨'], ['입하', '立夏'], ['소만', '小滿'], ['망종', '芒種'],
  ['하지', '夏至'], ['소서', '小暑'], ['대서', '大暑'], ['입추', '立秋'], ['처서', '處暑'], ['백로', '白露'],
  ['추분', '秋分'], ['한로', '寒露'], ['상강', '霜降'], ['입동', '立冬'], ['소설', '小雪'], ['대설', '大雪'],
  ['동지', '冬至'], ['소한', '小寒'], ['대한', '大寒'], ['입춘', '立春'], ['우수', '雨水'], ['경칩', '驚蟄'],
];

// ms에서 가장 가까운, 해의 황경이 target도가 되는 순간
function sunAt(target, ms) {
  for (let i = 0; i < 6; i++) ms += wrap180(target - sunLon(centuries(ms))) / 360 * 365.2422 * DAY;
  return ms;
}

// 달력의 관례대로 절기가 드는 날은 0시부터 그 절기로 친다(그날 새벽에는 start가 아직 앞일 수 있다).
// index는 0이 춘분, 황경 15도마다 1씩 커진다
export function solarTerm(date) {
  const end = midnight(koreaDay(+date) + 1);
  const index = Math.floor(solarLongitude(end - 1) / 15);
  const term = i => ({ name: TERMS[i % 24][0], hanja: TERMS[i % 24][1], start: new Date(sunAt(i % 24 * 15, end)) });
  return { index, ...term(index), next: term(index + 1) };
}

// 춘분날 하늘에 오르고 추분날 못에 잠긴다(說文解字). since와 until은 그날의 0시(한국)
export function dragonSeason(date) {
  const today = koreaDay(+date);
  const end = midnight(today + 1);
  const inSky = solarLongitude(end - 1) < 180;
  const from = koreaDay(sunAt(inSky ? 0 : 180, end - 91 * DAY));
  const to = koreaDay(sunAt(inSky ? 180 : 0, end + 91 * DAY));
  return {
    place: inSky ? '하늘' : '못',
    since: new Date(midnight(from)),
    until: new Date(midnight(to)),
    daysLeft: to - today,
    next: inSky ? '추분' : '춘분',
  };
}

// ---------------------------------------------------------------- 음력과 간지

const STEMS = ['갑을병정무기경신임계', '甲乙丙丁戊己庚辛壬癸'];
const BRANCHES = ['자축인묘진사오미신유술해', '子丑寅卯辰巳午未申酉戌亥'];
const ANIMALS = ['쥐', '소', '호랑이', '토끼', '용', '뱀', '말', '양', '원숭이', '닭', '개', '돼지'];
const COLORS = ['푸른', '붉은', '황금', '흰', '검은'];

export function zodiacYear(year) {
  const stem = mod(year - 4, 10);
  const branch = mod(year - 4, 12);
  return {
    ganji: STEMS[0][stem] + BRANCHES[0][branch],
    hanja: STEMS[1][stem] + BRANCHES[1][branch],
    animal: ANIMALS[branch],
    color: COLORS[stem >> 1],
  };
}

export function hourBranch(date) {
  const i = mod(Math.floor((wallClock(+date) / HOUR + 1) / 2), 12);
  return { name: BRANCHES[0][i] + '시', hanja: BRANCHES[1][i] + '時', animal: ANIMALS[i] };
}

const MONTHS = ['정월', '이월', '삼월', '사월', '오월', '유월', '칠월', '팔월', '구월', '시월', '동짓달', '섣달'];
const DAYS = [
  '초하룻날', '초이튿날', '초사흗날', '초나흗날', '초닷샛날', '초엿샛날', '초이렛날', '초여드렛날', '초아흐렛날', '초열흘날',
  '열하룻날', '열이튿날', '열사흗날', '열나흗날', '보름날', '열엿샛날', '열이렛날', '열여드렛날', '열아흐렛날', '스무날',
  '스무하룻날', '스무이튿날', '스무사흗날', '스무나흗날', '스무닷샛날', '스무엿샛날', '스무이렛날', '스무여드렛날', '스무아흐렛날',
];

// 역서가 하루를 가르는 자오선: 1911년까지 UTC+8, 1912년부터 UTC+9.
// 1954~61년에 시계는 UTC+8:30이었지만 음력은 계속 UTC+9로 셈했다(한국천문연구원 표와 전수 대조)
const meridian = ms => (ms < Date.UTC(1911, 11, 31, 15) ? 8 : 9) * HOUR;
const almanacDay = ms => Math.floor((ms + meridian(ms)) / DAY);
const firstDay = k => almanacDay(newMoon(k));

// 그 날이 든 음력 달의 합삭 번호
function lunationOf(day) {
  let k = Math.round((day * DAY - NEW_MOON_0) / LUNATION) + 1;
  while (firstDay(k) > day) k--;
  return k;
}

// 초하루 0시에 해가 있는 30도 구간. 다음 달 초하루와 같으면 그 달에는 중기가 없다
const sunSign = k => {
  const start = firstDay(k) * DAY;
  return Math.floor(sunLon(centuries(start - meridian(start))) / 30);
};

// Intl의 dangi 달력은 자정에 바짝 붙은 합삭에서 하루씩 틀린다(2017-02-26~03-27).
// 그래서 합삭과 동지를 직접 셈한다: 동지가 든 달이 동짓달, 동짓달 사이가 13달이면 중기 없는 첫 달이 윤달
export function lunarDate(date) {
  const today = koreaDay(+date);
  const k = lunationOf(today);
  const solsticeMonth = y => lunationOf(almanacDay(sunAt(270, Date.UTC(y, 11, 22))));
  let year = new Date(today * DAY).getUTCFullYear();
  let first = solsticeMonth(year);
  if (k < first) first = solsticeMonth(--year);

  let order = k - first; // 동짓달부터 센 순서
  let leap = false;
  if (solsticeMonth(year + 1) - first === 13) {
    let leapMonth = first + 1;
    while (sunSign(leapMonth) !== sunSign(leapMonth + 1)) leapMonth++;
    leap = k === leapMonth;
    if (k >= leapMonth) order--;
  }
  if (order > 1) year++;

  const month = (order + 10) % 12 + 1;
  const day = today - firstDay(k) + 1;
  const isLast = firstDay(k + 1) === today + 1;
  const { ganji, hanja } = zodiacYear(year);
  return {
    year, yearName: ganji, yearHanja: hanja, month, day, leap,
    text: `${ganji}년 ${leap ? '윤' : ''}${MONTHS[month - 1]} ${isLast ? '그믐날' : DAYS[day - 1]}`,
  };
}

// ---------------------------------------------------------------- 지평좌표

const meanSidereal = ms => 280.46061837 + 360.98564736629 * (ms - J2000) / DAY + 0.000387933 * ((ms - J2000) / CENTURY) ** 2;

export function sidereal(date, lonDeg) {
  return mod(meanSidereal(+date) + nutation(centuries(+date)) * cos(OBLIQUITY) + lonDeg, 360);
}

// 별 수천 개를 같은 순간으로 부르므로 세차각과 항성시는 순간이 바뀔 때만 다시 구한다
let frame = {};

// 고도와 방위각(북 0, 동 90). 대기 굴절은 넣지 않는다
export function toHorizon(raDeg, decDeg, date, latDeg, lonDeg) {
  if (frame.ms !== +date) {
    const T = centuries(+date);
    frame = {
      ms: +date,
      zeta: (2306.2181 * T + 0.30188 * T * T) / 3600,
      theta: (2004.3109 * T - 0.42665 * T * T) / 3600,
      turn: meanSidereal(+date) - (2306.2181 * T + 1.09468 * T * T) / 3600,
    };
  }
  const { zeta, theta, turn } = frame;
  // 그날의 적도좌표로 세차한 뒤, 시간각만큼 돌리고 위도만큼 기울인다
  const y = cos(decDeg) * sin(raDeg + zeta);
  const p = cos(decDeg) * cos(raDeg + zeta);
  const q = sin(decDeg);
  const x = cos(theta) * p - sin(theta) * q;
  const z = sin(theta) * p + cos(theta) * q;
  const c = cos(turn + lonDeg);
  const s = sin(turn + lonDeg);
  const south = x * c + y * s; // 자오선과 적도가 만나는 쪽
  const east = y * c - x * s;
  return {
    alt: asin(sin(latDeg) * z + cos(latDeg) * south),
    az: mod(atan2(east, cos(latDeg) * z - sin(latDeg) * south), 360),
  };
}

// ---------------------------------------------------------------- 보는 사람의 하늘

const CITIES = {
  'Asia/Seoul': ['서울', 37.5665, 126.978],
  'Asia/Pyongyang': ['평양', 39.0392, 125.7625],
  'Asia/Tokyo': ['도쿄', 35.6762, 139.6503],
  'Asia/Shanghai': ['상하이', 31.2304, 121.4737],
  'Asia/Hong_Kong': ['홍콩', 22.3193, 114.1694],
  'Asia/Taipei': ['타이베이', 25.033, 121.5654],
  'Asia/Manila': ['마닐라', 14.5995, 120.9842],
  'Asia/Singapore': ['싱가포르', 1.3521, 103.8198],
  'Asia/Bangkok': ['방콕', 13.7563, 100.5018],
  'Asia/Ho_Chi_Minh': ['호찌민', 10.8231, 106.6297],
  'Asia/Saigon': ['호찌민', 10.8231, 106.6297],
  'Asia/Jakarta': ['자카르타', -6.2088, 106.8456],
  'Asia/Kolkata': ['뉴델리', 28.6139, 77.209],
  'Asia/Calcutta': ['뉴델리', 28.6139, 77.209],
  'Asia/Almaty': ['알마티', 43.222, 76.8512],
  'Asia/Dubai': ['두바이', 25.2048, 55.2708],
  'Europe/Istanbul': ['이스탄불', 41.0082, 28.9784],
  'Europe/Moscow': ['모스크바', 55.7558, 37.6173],
  'Europe/Berlin': ['베를린', 52.52, 13.405],
  'Europe/Rome': ['로마', 41.9028, 12.4964],
  'Europe/Paris': ['파리', 48.8566, 2.3522],
  'Europe/Madrid': ['마드리드', 40.4168, -3.7038],
  'Europe/London': ['런던', 51.5074, -0.1278],
  'America/New_York': ['뉴욕', 40.7128, -74.006],
  'America/Toronto': ['토론토', 43.6532, -79.3832],
  'America/Chicago': ['시카고', 41.8781, -87.6298],
  'America/Denver': ['덴버', 39.7392, -104.9903],
  'America/Los_Angeles': ['로스앤젤레스', 34.0522, -118.2437],
  'America/Vancouver': ['밴쿠버', 49.2827, -123.1207],
  'America/Sao_Paulo': ['상파울루', -23.5505, -46.6333],
  'Pacific/Honolulu': ['호놀룰루', 21.3069, -157.8583],
  'Pacific/Auckland': ['오클랜드', -36.8509, 174.7645],
  'Australia/Sydney': ['시드니', -33.8688, 151.2093],
};

// 위치 권한을 묻지 않고 시간대로 짐작한다. 모르는 시간대는 이름과 하늘이 어긋나지 않게 서울로 둔다
export function homeSky() {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const [name, lat, lon] = CITIES[zone] ?? CITIES['Asia/Seoul'];
  return { lat, lon, name };
}
