// 청년부 달력의 날짜 셈과 목록 고르기 (설계서 7·9절, 14절).
// 화면도 서버도 모르는 순수 함수만 둔다. 오늘 날짜는 늘 밖에서 넣는다(시험할 수 있게).
// 날짜는 'YYYY-MM-DD' 글자로만 다룬다. 날짜를 UTC 자정으로만 셈하므로
// 브라우저나 node가 어느 시간대에 있든 같은 답이 나온다.

// ── L1. 날짜 기본 셈 ─────────────────────────────────

const DAY_MS = 864e5;
const WEEKDAYS = '일월화수목금토';

function toMs(ymd) {
  const [y, m, d] = ymd.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

function fromMs(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

// 서울의 오늘. 한국은 서머타임이 없어 9시간을 더하면 된다.
function todayYmd(now = new Date()) {
  return fromMs(now.getTime() + 9 * 36e5);
}

// 'YYYY-MM-DD'에 n일을 더한다.
function addDays(ymd, n) {
  return fromMs(toMs(ymd) + n * DAY_MS);
}

// a에서 b까지 며칠인가(b − a). b가 앞서면 음수.
function diffDays(a, b) {
  return Math.round((toMs(b) - toMs(a)) / DAY_MS);
}

// n년 뒤로 옮긴다. 2월 29일이 없는 해에는 28일로 맞춘다.
function shiftYears(ymd, n) {
  const [y, m, d] = ymd.split('-').map(Number);
  const last = new Date(Date.UTC(y + n, m, 0)).getUTCDate();
  return [y + n, String(m).padStart(2, '0'), String(Math.min(d, last)).padStart(2, '0')].join('-');
}

// 0 = 주일, 1 = 월요일 … 6 = 토요일.
function weekdayOf(ymd) {
  return new Date(toMs(ymd)).getUTCDay();
}

// 이번 주: 월요일부터 주일까지(설계서 0절 12번). 주일은 그 주의 끝날이다.
function weekRange(today) {
  const start = addDays(today, -((weekdayOf(today) + 6) % 7));
  return { start, end: addDays(start, 6) };
}

// 임기 해: 12월부터 이듬해 11월까지(설계서 5절). year는 시작하는 해.
function termOf(ymd) {
  const [y, m] = ymd.split('-').map(Number);
  const year = m === 12 ? y : y - 1;
  return { year, start: year + '-12-01', end: (year + 1) + '-11-30', label: year + '–' + (year + 1) };
}

// '12월 17일'
function fmtMD(ymd) {
  const [, m, d] = ymd.split('-').map(Number);
  return m + '월 ' + d + '일';
}

// '12월 6일 (일)'. 비었으면 '날짜 미정'(날짜 없는 회의).
function fmtDay(ymd) {
  if (!ymd) return '날짜 미정';
  return fmtMD(ymd) + ' (' + WEEKDAYS[weekdayOf(ymd)] + ')';
}

// 여러 날 행사: '2월 12일 (금) – 14일 (일)'. 달이 바뀌면 끝에도 달을 적는다.
function fmtRange(start, end) {
  if (!end || end === start) return fmtDay(start);
  const tail = start.slice(0, 7) === end.slice(0, 7)
    ? Number(end.slice(8)) + '일 (' + WEEKDAYS[weekdayOf(end)] + ')'
    : fmtDay(end);
  return fmtDay(start) + ' – ' + tail;
}

// 홈 머리의 '12월 1일 화요일'. 오늘과 해가 다르면 해를 앞에 붙인다(시안 E-calm의 long).
function fmtLong(ymd, today) {
  const year = ymd.slice(0, 4) !== today.slice(0, 4) ? Number(ymd.slice(0, 4)) + '년 ' : '';
  return year + fmtMD(ymd) + ' ' + WEEKDAYS[weekdayOf(ymd)] + '요일';
}

// '13:30' → '오후 1:30'. 비었으면 '시간 미정'.
function fmtTime(hm) {
  if (!hm) return '시간 미정';
  const [h, mm] = hm.split(':').map(Number);
  return (h < 12 ? '오전 ' : '오후 ') + (h % 12 || 12) + ':' + String(mm).padStart(2, '0');
}

// 기한 표시(설계서 7절). tone은 화면이 색과 굵기를 고르는 데 쓴다:
// done 완료 · late 지남(#A3261C) · today 오늘 · near D-n · far 먼 날짜 · none 기한 없음.
function dueLabel(due, today, done) {
  if (done) return { text: '완료', tone: 'done' };
  if (!due) return { text: '기한 없음', tone: 'none' };
  const n = diffDays(today, due);
  if (n < 0) return { text: (-n) + '일 지남', tone: 'late' };
  if (n === 0) return { text: '오늘', tone: 'today' };
  if (n <= 7) return { text: 'D-' + n, tone: 'near' };
  return { text: fmtMD(due), tone: 'far' };
}

// Node 시험에서만 쓰인다. 브라우저에서는 <script>로 읽어 전역 함수가 된다.
if (typeof module !== 'undefined') {
  module.exports = {
    todayYmd, addDays, diffDays, shiftYears, weekdayOf, weekRange, termOf,
    fmtMD, fmtDay, fmtRange, fmtLong, fmtTime, dueLabel,
  };
}
