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

// ── L2. 목록 고르기 ──────────────────────────────────
// data는 서버 load의 tabs 꼴: { 일정: [...], 항목: [...], 회의록: [...], 기록, 프로필, 말씀 }.
// 칸은 시트 머리글 그대로 한글이고 값은 모두 글자다(빈칸은 '').
// 목록 함수는 저마다 alive를 먼저 거친다. 화면이 거르기를 잊을 수 없게.

const isTodo = r => r.종류 === '할일' && !r.부모id;
const endOf = ev => ev.끝날 || ev.날짜;
const byDate = (a, b) => (a.날짜 + (a.시간 || '')).localeCompare(b.날짜 + (b.시간 || ''));
const byDue = (a, b) => (a.기한 || '9999').localeCompare(b.기한 || '9999');

// 지운 줄과, 지운 일정에 딸린 줄을 거른다(설계서 5절 "딸린 것은 따라서 숨는다").
// 서버는 지운 줄을 보내지 않으므로 "딸린 일정이 목록에 없음"으로도 가린다.
function alive(data) {
  const sched = (data.일정 || []).filter(r => !r.지움);
  const ids = new Set(sched.map(r => r.id));
  const own = (data.항목 || []).filter(r => !r.지움 && (!r.일정id || ids.has(r.일정id)));
  // 체크리스트 줄은 부모 할 일이 살아 있어야 보인다.
  const todoIds = new Set(own.filter(isTodo).map(r => r.id));
  const items = own.filter(r => !r.부모id || todoIds.has(r.부모id));
  const minutes = (data.회의록 || []).filter(r => !r.지움 && ids.has(r.회의id));
  return Object.assign({}, data, { 일정: sched, 항목: items, 회의록: minutes });
}

const issuesOf = (d, id) => d.항목.filter(r => r.종류 === '사안' && r.일정id === id).length;

// 홈의 세 묶음(설계서 7절 ③).
// events: 다가오는 행사 다섯 개 { row, days, left }. 여러 날 행사는 끝날까지 '다가오는' 쪽에 남는다.
// todos: 할 일 목록 { row, ev }. left: "남은 일 n개". meeting: 다음 회의 { row, issues } 또는 null.
function homeSections(data, today) {
  const d = alive(data);
  const todos = d.항목.filter(isTodo);
  const events = d.일정
    .filter(r => r.종류 === '행사' && r.날짜 && endOf(r) >= today)
    .sort(byDate).slice(0, 5)
    .map(row => ({ row, days: diffDays(today, row.날짜), left: todos.filter(t => t.일정id === row.id && !t.끝냄).length }));

  // 오늘 끝낸 줄은 남긴다. 끝냄을 누르자마자 사라지지 않고 줄이 그어진 채 보이게(설계서 7절 끝냄 동그라미).
  const weekEnd = weekRange(today).end;
  const cand = todos.filter(t => !t.끝냄 || t.끝냄 === today);
  // 지난 것 + 이번 주 마감 + 일정에 딸리지 않은 할 일(보일 곳이 홈뿐이다).
  const base = cand.filter(t => (t.기한 && t.기한 <= weekEnd) || !t.일정id);
  // 다섯 줄이 안 되면 그다음 가까운 기한으로 채운다.
  const fill = cand.filter(t => t.일정id && t.기한 > weekEnd).sort(byDue).slice(0, Math.max(0, 5 - base.length));
  const list = base.concat(fill).sort(byDue)
    .map(row => ({ row, ev: d.일정.find(s => s.id === row.일정id) || null }));

  const mt = d.일정.filter(r => r.종류 === '회의' && r.날짜 && r.날짜 >= today).sort(byDate)[0];
  return {
    events,
    todos: list,
    left: list.filter(x => !x.row.끝냄).length,
    meeting: mt ? { row: mt, issues: issuesOf(d, mt.id) } : null,
  };
}

// 행사 탭: 임기 해(year = 시작하는 해)의 예정 또는 종료 행사 { row, days }.
// 예정은 가까운 순, 종료는 최근 순. 진행 중인 여러 날 행사는 예정에 둔다.
function eventsOf(data, year, mode, today) {
  const t = termOf(year + '-12-01');
  const up = mode === '예정';
  const list = alive(data).일정
    .filter(r => r.종류 === '행사' && r.날짜 >= t.start && r.날짜 <= t.end && (endOf(r) >= today) === up)
    .sort(byDate);
  if (!up) list.reverse();
  return list.map(row => ({ row, days: diffDays(today, row.날짜) }));
}

// 행사 탭 해 단추가 넘길 임기 해들. 자료가 있는 해와 지금 해, 오래된 순.
function eventTerms(data, today) {
  const years = new Set([termOf(today).year]);
  alive(data).일정.forEach(r => { if (r.종류 === '행사' && r.날짜) years.add(termOf(r.날짜).year); });
  return [...years].sort((a, b) => a - b);
}

// 회의 탭: 날짜 미정 · 다가오는(가까운 순) · 지난(최근 순). 저마다 { row, days, issues }.
function meetingGroups(data, today) {
  const d = alive(data);
  const wrap = row => ({ row, days: row.날짜 ? diffDays(today, row.날짜) : null, issues: issuesOf(d, row.id) });
  const mts = d.일정.filter(r => r.종류 === '회의');
  return {
    tbd: mts.filter(r => !r.날짜).map(wrap),
    upcoming: mts.filter(r => r.날짜 && r.날짜 >= today).sort(byDate).map(wrap),
    past: mts.filter(r => r.날짜 && r.날짜 < today).sort(byDate).reverse().map(wrap),
  };
}

// 이미 거른 자료에서 그날 것을 고른다. 여러 날 행사는 기간 내내 잡힌다.
function itemsOn(d, ymd) {
  return {
    events: d.일정.filter(r => r.종류 === '행사' && r.날짜 && r.날짜 <= ymd && ymd <= endOf(r)).sort(byDate),
    meetings: d.일정.filter(r => r.종류 === '회의' && r.날짜 === ymd).sort(byDate),
    todos: d.항목.filter(r => isTodo(r) && r.기한 === ymd),
  };
}

// 달력에서 날짜를 눌렀을 때의 그날 목록. 마감 할 일은 끝낸 것도 싣는다(줄이 그어진 채 보인다).
function dayItems(data, ymd) {
  return itemsOn(alive(data), ymd);
}

// 달력 한 달(month는 1~12). 월요일로 시작하는 주들의 배열.
// 칸마다 점 셋: ev 행사, mt 회의, due 안 끝난 마감(시안 P-calendar). 날짜 미정 회의는 나오지 않는다.
function monthGrid(data, year, month, today) {
  const d = alive(data);
  const first = year + '-' + String(month).padStart(2, '0') + '-01';
  const start = weekRange(first).start;
  const end = weekRange(fromMs(Date.UTC(year, month, 0))).end;
  const weeks = [];
  for (let ymd = start; ymd <= end; ymd = addDays(ymd, 1)) {
    if (weekdayOf(ymd) === 1) weeks.push([]);
    const it = itemsOn(d, ymd);
    weeks[weeks.length - 1].push({
      ymd,
      day: Number(ymd.slice(8)),
      inMonth: ymd.slice(0, 7) === first.slice(0, 7),
      isToday: ymd === today,
      ev: it.events.length > 0,
      mt: it.meetings.length > 0,
      due: it.todos.some(t => !t.끝냄),
    });
  }
  return weeks;
}

// 달력 "한 해": 임기 해의 열두 달(12월부터)에 시작하는 행사들. [{ year, month, events }]
function yearRows(data, year) {
  const evs = alive(data).일정.filter(r => r.종류 === '행사' && r.날짜).sort(byDate);
  const rows = [];
  for (let i = 0; i < 12; i++) {
    const y = i === 0 ? year : year + 1, m = i === 0 ? 12 : i;
    const ym = y + '-' + String(m).padStart(2, '0');
    rows.push({ year: y, month: m, events: evs.filter(r => r.날짜.slice(0, 7) === ym) });
  }
  return rows;
}

// ── L3. 가져오기 셈 ──────────────────────────────────

// 이름 견주기: 띄어쓰기와 숫자(해·회차)를 뺀다. '2025 겨울 수련회'와 '겨울수련회'는 같다.
const nameKey = s => String(s || '').replace(/[\s\d]+/g, '').toLowerCase();
// "이미 있음" 견주기: 앞뒤 빈칸과 겹친 빈칸만 정리한다.
const textKey = s => String(s || '').trim().replace(/\s+/g, ' ');

// 가져오기 판 위쪽 알약의 지난 행사들. 이름이 같은 것, 닮은 것(한쪽이 다른 쪽을 품음), 나머지 순이고
// 같은 무리 안에서는 최근 순이다. selfId는 지금 보는 행사(행사 상세에서 열 때 저 자신을 빼려고).
function pastEvents(data, name, today, selfId) {
  const key = nameKey(name);
  const score = r => {
    const k = nameKey(r.이름);
    if (!key || !k) return 0;
    return k === key ? 2 : (k.includes(key) || key.includes(k)) ? 1 : 0;
  };
  return alive(data).일정
    .filter(r => r.종류 === '행사' && r.날짜 && r.날짜 < today && r.id !== selfId)
    .map(row => ({ row, s: score(row) }))
    .sort((a, b) => b.s - a.s || byDate(b.row, a.row))
    .map(x => x.row);
}

// 지난 기한을 행사 날짜가 달라진 만큼 옮긴다(설계서 0절 22번, 7절).
// 옮길 날수 = 새 시작일 − 지난 시작일. 끝날은 쓰지 않는다. 기한이 없으면 그대로 비운다.
function moveDue(due, fromStart, toStart) {
  return due ? addDays(due, diffDays(fromStart, toStart)) : '';
}

// 지난 행사의 할 일을 가져올 줄로 바꾼다. [{ from, 내용, 기한, 체크리스트, had }]
// from은 지난 할 일의 id(고른 것을 가리키는 열쇠), had는 "이미 있음"(고를 수 없음).
// newStart가 비었으면(새 행사 날짜를 아직 안 골랐으면) 기한을 비워 둔다. 화면은 저장할 때
// 새 시작일로 다시 불러 셈한다. 맡은이와 끝냄은 싣지 않는다.
function importFromEvent(data, past, newStart, have = []) {
  const d = alive(data);
  const haveSet = new Set(have.map(textKey));
  return d.항목
    .filter(r => isTodo(r) && r.일정id === past.id)
    .sort(byDue)
    .map(r => ({
      from: r.id,
      내용: r.내용,
      기한: newStart ? moveDue(r.기한, past.날짜, newStart) : '',
      체크리스트: d.항목.filter(c => c.부모id === r.id).map(c => c.내용),
      had: haveSet.has(textKey(r.내용)),
    }));
}

// 지난 사안 가져오기: 그 회의의 사안 가운데 결론이 없는 것만. [{ from, 내용, had }]
function openIssues(data, meetingId, have = []) {
  const haveSet = new Set(have.map(textKey));
  return alive(data).항목
    .filter(r => r.종류 === '사안' && r.일정id === meetingId && !textKey(r.메모))
    .map(r => ({ from: r.id, 내용: r.내용, had: haveSet.has(textKey(r.내용)) }));
}

// 새 줄의 id. 서버가 받는 꼴 ^[a-z0-9]{10}$ (설계서 5절). 브라우저와 node 18+ 모두 crypto가 있다.
function newId() {
  const abc = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const buf = crypto.getRandomValues(new Uint8Array(10));
  // 256은 36으로 나누어떨어지지 않아 앞 글자가 아주 조금 더 나온다. 겹침만 피하면 되니 괜찮다.
  return Array.from(buf, b => abc[b % 36]).join('');
}

// Node 시험에서만 쓰인다. 브라우저에서는 <script>로 읽어 전역 함수가 된다.
if (typeof module !== 'undefined') {
  module.exports = {
    todayYmd, addDays, diffDays, shiftYears, weekdayOf, weekRange, termOf,
    fmtMD, fmtDay, fmtRange, fmtLong, fmtTime, dueLabel,
    alive, homeSections, eventsOf, eventTerms, meetingGroups, dayItems, monthGrid, yearRows,
    pastEvents, moveDue, importFromEvent, openIssues, newId,
  };
}
