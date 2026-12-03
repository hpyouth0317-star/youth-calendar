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

// 몇째 주: 주(월~일)는 목요일이 든 달에 센다. 그 달의 첫 목요일이 든 주가 첫째 주. 늘 1~5째다.
function weekOfMonth(ymd) {
  const thu = addDays(ymd, 3 - (weekdayOf(ymd) + 6) % 7);
  return { month: Number(thu.slice(5, 7)), n: Math.ceil(Number(thu.slice(8)) / 7) };
}

// '12월 첫째주'
function weekLabel(ymd) {
  const w = weekOfMonth(ymd);
  return w.month + '월 ' + ['첫째', '둘째', '셋째', '넷째', '다섯째'][w.n - 1] + '주';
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

// 홈 행사 카드의 짧은 꼴: '2월 12–14일 (금–일)'. 달이 바뀌면 '1월 30일–2월 1일 (토–월)'.
function fmtSpan(start, end) {
  if (!end || end === start) return fmtDay(start);
  const days = ' (' + WEEKDAYS[weekdayOf(start)] + '–' + WEEKDAYS[weekdayOf(end)] + ')';
  if (start.slice(0, 7) === end.slice(0, 7)) return fmtMD(start).slice(0, -1) + '–' + Number(end.slice(8)) + '일' + days;
  return fmtMD(start) + '–' + fmtMD(end) + days;
}

// 홈 머리의 '12월 1일 화요일'. 오늘과 해가 다르면 해를 앞에 붙인다(시안 E-calm의 long).
function fmtLong(ymd, today) {
  const year = ymd.slice(0, 4) !== today.slice(0, 4) ? Number(ymd.slice(0, 4)) + '년 ' : '';
  return year + fmtMD(ymd) + ' ' + WEEKDAYS[weekdayOf(ymd)] + '요일';
}

// 행사 상세의 날짜 줄: 오늘과 해가 다르면 해를 앞에 붙인다. '2027년 2월 12일 (금) – 14일 (일)'
function fmtRangeY(start, end, today) {
  return (start.slice(0, 4) !== today.slice(0, 4) ? Number(start.slice(0, 4)) + '년 ' : '') + fmtRange(start, end);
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

// 홈 부제 '오늘 할 일 n개'의 n: 안 끝난 할 일 가운데 기한이 오늘이거나 지난 것(체크리스트 줄·지운 것 제외).
function dueTodayCount(data, today) {
  return alive(data).항목.filter(r => isTodo(r) && !r.끝냄 && r.기한 && r.기한 <= today).length;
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
    const due = it.todos.filter(t => !t.끝냄).length;
    weeks[weeks.length - 1].push({
      ymd,
      day: Number(ymd.slice(8)),
      inMonth: ymd.slice(0, 7) === first.slice(0, 7),
      isToday: ymd === today,
      ev: it.events.length > 0,
      mt: it.meetings.length > 0,
      due: due > 0,
      n: { ev: it.events.length, mt: it.meetings.length, due }, // 읽어 주는 글("행사 1, 마감 2")에 쓴다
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

// 달력 탭이 넘길 수 있는 달들 { from, to }('YYYY-MM'). 지금 임기 해(12월~11월)와 자료가 있는 달을 모두 품는다
// (설계서 0절 "자료가 있는 만큼 넘긴다"). 지금 해는 비어 있어도 넘겨 보며 + 로 더할 수 있게 둔다.
function calSpan(data, today) {
  const d = alive(data), t = termOf(today);
  const ds = [t.start, t.end];
  d.일정.forEach(r => { if (r.날짜) ds.push(r.날짜, endOf(r)); });
  d.항목.forEach(r => { if (isTodo(r) && r.기한) ds.push(r.기한); });
  ds.sort();
  return { from: ds[0].slice(0, 7), to: ds[ds.length - 1].slice(0, 7) };
}

// 달을 넘겼을 때 고를 날: 이번 달이면 오늘, 아니면 점(행사·회의·안 끝난 마감)이 있는 첫날, 없으면 1일(시안 P-calendar).
function firstBusy(data, ym, today) {
  if (today.slice(0, 7) === ym) return today;
  const [y, m] = ym.split('-').map(Number);
  const hit = monthGrid(data, y, m, today).flat().find(c => c.inMonth && (c.ev || c.mt || c.due));
  return hit ? hit.ymd : ym + '-01';
}

// 일정(행사·회의)의 남은 날 꼬리: 'n일 남음' · '오늘'(여러 날 행사는 끝날까지) · '종료'.
function leftTag(start, end, today) {
  const n = diffDays(today, start);
  return n > 0 ? n + '일 남음' : (end || start) >= today ? '오늘' : '종료';
}

// 달 머리 아래 줄의 날만: '6일' · '12–14일' · 달을 넘으면 '30일–2월 1일'.
function fmtDays(start, end) {
  const d = Number(start.slice(8));
  if (!end || end === start) return d + '일';
  return start.slice(0, 7) === end.slice(0, 7) ? d + '–' + Number(end.slice(8)) + '일' : d + '일–' + fmtMD(end);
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

// "지난 사안 가져오기" 위쪽 알약의 지난 회의들: 날짜가 오늘이거나 지난 회의, 최근 순. 날짜 미정 회의는 뺀다.
// 오늘 회의도 넣는다(회의를 마치고 바로 다음 회의를 만들 때). selfId는 지금 고치는 회의.
function pastMeetings(data, today, selfId) {
  return alive(data).일정
    .filter(r => r.종류 === '회의' && r.날짜 && r.날짜 <= today && r.id !== selfId)
    .sort(byDate).reverse();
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

// ── L4. 알림, 회의록 찾기, 말씀 ──────────────────────

// 받침이 있으면 a, 없으면 b('을/를', '이/가', '과/와'). 끝의 따옴표는 건너뛴다("반주자 부탁"을).
// 숫자는 읽는 소리로(영·일·삼·육·칠·팔은 받침). 그 밖의 글자(영어 등)는 b.
function josa(word, a, b) {
  const ch = String(word).replace(/"$/, '').slice(-1);
  if (/\d/.test(ch)) return '013678'.includes(ch) ? a : b;
  const c = ch.charCodeAt(0) - 0xAC00;
  return c >= 0 && c <= 11171 && c % 28 ? a : b;
}
const quote = s => '"' + s + '"';

// 알림 목록(설계서 9절). logs는 기록 탭 줄, me는 내 프로필id, seenAt은 알림 창을 마지막으로 연 때.
// 돌려주는 것: { list: [{ kind, who, at, text, unread }], unread: { change, dday }, count }
// kind는 change(사람이 바꾼 일) · dday(행사 7일 안) · late(기한 지남). dday·late의 at은 오늘 0시이고
// 화면에는 "오늘 아침"으로 적는다. change의 때 표시는 timeAgo로.
function notices(data, logs, me, seenAt, today) {
  const seen = seenAt ? new Date(seenAt).getTime() : -Infinity;
  const profs = data.프로필 || [], sched = data.일정 || [], items = data.항목 || [];
  const findS = id => sched.find(r => r.id === id);
  const findI = id => items.find(r => r.id === id);
  const subj = id => {
    const p = profs.find(r => r.id === id);
    if (!p) return '누군가가';
    return /님$/.test(p.이름) ? p.이름 + '이' : p.이름 + ' 님이';
  };
  const out = [];
  const push = (kind, who, at, text) => out.push({ kind, who, at, text, unread: new Date(at).getTime() > seen });

  // 내가 바꾼 일은 뺀다.
  let rows = (logs || []).filter(l => l.누가 && l.누가 !== me);
  // 한 번의 저장(같은 사람·같은 때)에서 회의록이 바뀌었으면 그 회의 일정 줄은 따로 알리지 않는다.
  const saveKey = l => l.누가 + '|' + l.때;
  const minuteOf = new Set(rows.filter(l => l.탭 === '회의록').map(l => saveKey(l) + '|' + l.대상id));
  rows = rows.filter(l => !(l.탭 === '일정' && minuteOf.has(saveKey(l) + '|' + l.대상id)));

  const minuteName = id => {
    const m = findS(id);
    return m ? (m.날짜 ? fmtMD(m.날짜) + ' ' : '') + m.이름 : '';
  };
  const itemKind = it => (it && it.종류 === '사안' ? '사안' : '할 일');

  // 더함: 같은 저장에서 같은 일정에 딸려 더한 줄들을 하나로 묶는다.
  const groups = new Map();
  for (const l of rows.filter(r => r.무엇 === '더함')) {
    const anchor = l.탭 === '항목' ? ((findI(l.대상id) || {}).일정id || '') : l.대상id;
    const k = saveKey(l) + '|' + anchor;
    if (!groups.has(k)) groups.set(k, { l, anchor, minute: null, sched: null, items: [] });
    const g = groups.get(k);
    if (l.탭 === '회의록') g.minute = l;
    else if (l.탭 === '일정') g.sched = l;
    else g.items.push(l);
  }
  for (const g of groups.values()) {
    const who = subj(g.l.누가);
    let text;
    if (g.minute) {
      // 회의록과 함께 더한 회의·사안·할 일은 회의록 알림 하나로 갈음한다.
      text = who + ' ' + (minuteName(g.minute.대상id) || g.minute.이름) + ' 회의록을 올렸어요';
    } else {
      const counts = {};
      g.items.forEach(l => { const k = itemKind(findI(l.대상id)); counts[k] = (counts[k] || 0) + 1; });
      const parts = Object.entries(counts).map(([k, n]) => k + ' ' + n + '개').join(', ');
      if (g.sched) {
        const s = findS(g.sched.대상id);
        const name = quote((s && s.이름) || g.sched.이름);
        const kind = (s && s.종류) || '일정';
        text = who + ' ' + kind + ' ' + name + (parts ? josa(name, '과', '와') + ' ' + parts + '를' : josa(name, '을', '를')) + ' 더했어요';
      } else {
        const ev = findS(g.anchor);
        const pre = ev ? ev.이름 + '에 ' : '';
        if (g.items.length === 1) {
          const it = findI(g.items[0].대상id);
          const name = quote((it && it.내용) || g.items[0].이름);
          text = who + ' ' + pre + itemKind(it) + ' ' + name + josa(name, '을', '를') + ' 더했어요';
        } else {
          text = who + ' ' + pre + parts + '를 더했어요';
        }
      }
    }
    push('change', g.l.누가, g.l.때, text);
  }

  // 고침·끝냄·지움은 줄마다 하나.
  const verb = { 고침: '수정했어요', 끝냄: '완료했어요', 지움: '지웠어요' };
  for (const l of rows.filter(r => verb[r.무엇])) {
    const who = subj(l.누가);
    const changed = (l.바뀐칸 || '').split(',').map(s => s.trim());
    let text;
    if (l.탭 === '회의록') {
      text = who + ' ' + (minuteName(l.대상id) || l.이름) + ' 회의록을 ' + verb[l.무엇];
    } else if (l.탭 === '일정') {
      const s = findS(l.대상id);
      const name = quote((s && s.이름) || l.이름);
      if (l.무엇 === '고침' && changed.includes('날짜') && s && s.날짜) {
        text = who + ' ' + name + ' 날짜를 ' + fmtMD(s.날짜) + '로 바꿨어요';
      } else {
        text = who + ' ' + ((s && s.종류) || '일정') + ' ' + name + josa(name, '을', '를') + ' ' + verb[l.무엇];
      }
    } else {
      const it = findI(l.대상id);
      const name = quote((it && it.내용) || l.이름);
      if (l.무엇 === '고침' && changed.includes('기한') && it && it.기한) {
        text = who + ' ' + name + ' 기한을 ' + fmtMD(it.기한) + '로 바꿨어요';
      } else {
        text = who + ' ' + name + josa(name, '을', '를') + ' ' + verb[l.무엇];
      }
    }
    push('change', l.누가, l.때, text);
  }

  // 디데이·기한 지남은 기록 없이 오늘 셈한다. 때는 "오늘 아침"(오늘 0시).
  const d = alive(data);
  const morning = today + 'T00:00:00+09:00';
  const todos = d.항목.filter(isTodo);
  d.일정.filter(r => r.종류 === '행사' && r.날짜).sort(byDate).forEach(r => {
    const n = diffDays(today, r.날짜);
    if (n < 0 || n > 7) return;
    const left = todos.filter(t => t.일정id === r.id && !t.끝냄).length;
    const head = n === 0 ? r.이름 + josa(r.이름, '이', '가') + ' 오늘이에요' : r.이름 + '까지 ' + n + '일 남았어요';
    push('dday', '', morning, head + (left ? '. 남은 할 일은 ' + left + '개예요' : ''));
  });
  todos.filter(t => !t.끝냄 && t.기한 && t.기한 < today).sort(byDue).forEach(t => {
    const name = quote(t.내용);
    push('late', '', morning, name + josa(name, '이', '가') + ' 기한을 ' + diffDays(t.기한, today) + '일 넘겼어요');
  });

  // 최근 것이 위. 같은 때끼리는 넣은 차례 그대로(정렬은 흔들리지 않는다).
  const list = out.sort((a, b) => new Date(b.at) - new Date(a.at));
  const unread = {
    change: list.filter(n => n.unread && n.kind === 'change').length,
    dday: list.filter(n => n.unread && n.kind !== 'change').length,
  };
  return { list, unread, count: unread.change + unread.dday };
}

// 알림음 고르기(설계서 8절). 디데이·기한이 하나라도 있으면 dday, 바뀐 일만 있으면 notice, 없으면 null.
function soundFor(unread) {
  return unread.dday ? 'dday' : unread.change ? 'notice' : null;
}

// 알림의 때 표시: 방금 · n분 전 · n시간 전 · 어제 · 11월 28일.
function timeAgo(at, now = new Date()) {
  const t = new Date(at).getTime();
  const min = Math.floor((now.getTime() - t) / 6e4);
  if (min < 1) return '방금';
  if (min < 60) return min + '분 전';
  const day = todayYmd(new Date(t)), today = todayYmd(now);
  if (day === today) return Math.floor(min / 60) + '시간 전';
  if (day === addDays(today, -1)) return '어제';
  return fmtMD(day);
}

// 회의록과 그 회의를 짝지어 최근 회의 순으로(old가 참이면 오래된 순). [{ row: 회의록 줄, mt: 회의 줄 }]
function minuteRows(d, old) {
  return d.회의록
    .map(row => ({ row, mt: d.일정.find(s => s.id === row.회의id) }))
    .sort((a, b) => old ? byDate(a.mt, b.mt) : byDate(b.mt, a.mt));
}

// 회의록 페이지의 차례: 회의 날짜순(오래된 것이 1, 최근 것이 끝). 옆으로 밀어 넘기는 순서다(설계서 7절 ⑨).
function minuteSeq(data) {
  return minuteRows(alive(data), true);
}

// 회의 상세의 회의록 줄(설계서 7절 ⑧). 이 회의의 회의록이 있으면 view, 없고 회의 날짜가 오늘이거나 지났으면 write,
// 아직 열리지 않은 회의(날짜가 앞이거나 미정)면 가장 최근 회의록으로 last, 그것도 없으면 null.
// { kind, row?, mt? } — row·mt는 열 회의록과 그 회의.
function minuteLink(data, meetingId, today) {
  const d = alive(data), m = d.일정.find(r => r.id === meetingId);
  if (!m) return null;
  const own = d.회의록.find(r => r.회의id === m.id);
  if (own) return { kind: 'view', row: own, mt: m };
  if (m.날짜 && m.날짜 <= today) return { kind: 'write' };
  const last = minuteRows(d).find(x => x.mt.날짜 && x.mt.날짜 <= today);
  return last ? { kind: 'last', row: last.row, mt: last.mt } : null;
}

// 새 회의록을 붙일 회의(설계서 5절 "맞는 회의가 없으면 회의 한 줄을 함께 만든다"). 날짜가 같고 이름이 같은(앞뒤·겹친 빈칸만 정리) 회의 가운데
// 아직 회의록이 없는 것의 id, 없으면 ''. 회의록이 이미 있는 회의에는 붙이지 않는다(남이 쓴 본문을 덮지 않게).
function minuteMeeting(data, date, name) {
  const d = alive(data), has = new Set(d.회의록.map(r => r.회의id));
  const m = d.일정.find(r => r.종류 === '회의' && r.날짜 === date && textKey(r.이름) === textKey(name) && !has.has(r.id));
  return m ? m.id : '';
}

// 끝난 회의: 날짜가 오늘이거나 지났다(날짜 미정·앞으로의 회의는 아직). 2026-12-03 사용자: 따로 칸을 두지 않고 날짜로 끝남을 나타낸다.
// 회의록을 저장할 때 끝나지 않은 회의면 "끝난 회의로 등록할까요?"를 묻고, 네면 날짜를 오늘로 옮긴다.
const meetingDone = (m, today) => !!m.날짜 && m.날짜 <= today;

// 회의록을 기다리는 회의: 끝났는데 회의록이 없는 회의, 오래된 것부터(회의 탭 맨 위 줄 · 꼬리표 "회의록 없음").
function awaitingMinutes(data, today) {
  const d = alive(data), has = new Set(d.회의록.map(r => r.회의id));
  return d.일정.filter(r => r.종류 === '회의' && meetingDone(r, today) && !has.has(r.id)).sort(byDate);
}

// 회의록 본문을 문단으로: 빈 줄로 나누고 앞뒤 빈칸을 뗀다(문단 안의 줄바꿈은 둔다).
function paras(text) {
  return String(text || '').replace(/\r\n?/g, '\n').split(/\n[ \t]*\n/).map(s => s.trim()).filter(Boolean);
}
// 회의록 카드의 본문 첫 줄
function firstLine(text) {
  return String(text || '').split(/\r?\n/).map(s => s.trim()).find(Boolean) || '';
}
// 회의록 페이지의 날짜: 늘 해를 붙인다. '2026년 11월 29일 (일)'. 비었으면 '날짜 미정'.
function fmtFull(ymd) {
  return ymd ? Number(ymd.slice(0, 4)) + '년 ' + fmtDay(ymd) : '날짜 미정';
}

// 찾는 말 맞추기(회의록 찾기 · 빠른 찾기가 함께 쓴다). 대소문자와 띄어쓰기는 가리지 않고, 낱말이 여럿이면 모두 들어 있어야 한다.
// 날짜는 11/29, 11.29, 11월 29일, 1129, 261129, 2026-11-29를 모두 같은 날로 읽는다.
// 숫자와 날짜 글자만으로 된 말일 때만 숫자끼리 견준다. '수련회 12'가 12월 것을 다 부르지 않게. 빈 말이면 null.
const squash = s => String(s || '').toLowerCase().replace(/\s+/g, '');
function dayWords(ymd) {
  if (!ymd) return { words: '', keys: [] };
  const [y, m, dd] = ymd.split('-'), mn = Number(m), dn = Number(dd);
  return { words: y + '년' + mn + '월' + dn + '일|' + mn + '/' + dn + '|' + mn + '.' + dn + '|' + ymd, keys: [y + m + dd, y.slice(2) + m + dd, m + dd, String(mn) + dn] };
}
function matcher(q) {
  const qs = squash(q);
  if (!qs) return null;
  const qd = /^[\d./\-년월일]+$/.test(qs) ? qs.replace(/\D/g, '') : '';
  const words = qd ? [qs] : String(q).toLowerCase().trim().split(/\s+/);
  return {
    words,
    test(text, ymd) {
      const w = dayWords(ymd), hay = squash(text + '|' + w.words);
      return qd ? hay.includes(qs) || (qd.length >= 2 && w.keys.some(k => k.includes(qd))) : words.every(x => hay.includes(x));
    },
  };
}

// 회의록 찾기(설계서 7절 ⑥). 제목·본문·날짜. 맞추기는 matcher.
function searchMinutes(data, q) {
  const rows = minuteRows(alive(data)), m = matcher(q);
  return m ? rows.filter(({ row, mt }) => m.test(mt.이름 + '|' + row.본문, mt.날짜)) : rows;
}

// 행사 상세의 관련 회의록: 본문에 행사 이름이 나오는 회의록(설계서 18절 짐작 2).
// 띄어쓰기와 숫자는 빼고 견준다. '2027 겨울 수련회'는 본문의 '겨울수련회'와 맞는다.
function relatedMinutes(data, eventName) {
  const key = nameKey(eventName);
  if (!key) return [];
  return minuteRows(alive(data)).filter(({ row }) => nameKey(row.본문).includes(key));
}

// 오늘의 말씀: 날짜로 하나를 고른다(0부터 count−1까지의 차례). 같은 날엔 다섯 명이 같은 구절,
// 다음 날엔 다음 구절이다. 말씀이 없으면 -1.
function pickVerse(today, count) {
  return count > 0 ? diffDays('1970-01-01', today) % count : -1;
}

// 시작 화면과 홈 맨 위가 함께 쓰는 그날의 구절 { text, ref }. data는 load의 tabs 꼴.
// 시트 줄 순서와 상관없이 번호 차례로 놓아, 같은 날엔 어느 기기에서나 같은 구절이다. 말씀이 없으면 null.
function verseOf(data, today) {
  const rows = ((data && data.말씀) || []).filter(r => r.본문).sort((a, b) => Number(a.번호) - Number(b.번호));
  const r = rows[pickVerse(today, rows.length)];
  return r ? { text: r.본문, ref: r.장절 } : null;
}

// ── L5. 추가·수정 화면의 날짜 고르기 (P7) ─────────────
// 펼침 달력은 월요일부터(설계서 0절 12번). 달은 'YYYY-MM' 글자로 다룬다.

// 'YYYY-MM'을 n달 옮긴다.
function addMonth(ym, n) {
  const [y, m] = ym.split('-').map(Number);
  const t = y * 12 + m - 1 + n;
  return Math.floor(t / 12) + '-' + String(t % 12 + 1).padStart(2, '0');
}

// '2026년 12월'
function fmtMonth(ym) {
  return Number(ym.slice(0, 4)) + '년 ' + Number(ym.slice(5, 7)) + '월';
}

// 펼침 달력 한 달의 칸. 월요일 칸부터 앞의 빈칸은 null, 그 뒤로 그달의 날('YYYY-MM-DD')들.
// 날마다 칸 차례 % 7이 달력 탭(monthGrid)의 같은 날 자리와 같다.
function monthCells(ym) {
  const first = ym + '-01';
  const lead = (weekdayOf(first) + 6) % 7;
  const n = diffDays(first, addMonth(ym, 1) + '-01');
  return Array.from({ length: lead }, () => null).concat(Array.from({ length: n }, (_, i) => addDays(first, i)));
}

// 날 누르기(설계서 7절 ⑩). d는 { a: 시작, b: 기간 끝 또는 '' }.
// 여러 날(행사): 첫 누름이 시작, 다른 날을 누르면 기간(순서는 알아서), 셋째 누름은 새로. 같은 날을 다시 누르면 그대로.
// 하루짜리(회의·할 일): 늘 그날 하나.
function pickRange(d, ymd, multi) {
  if (!multi || !d.a || d.b) return { a: ymd, b: '' };
  if (ymd === d.a) return d;
  return ymd < d.a ? { a: ymd, b: d.a } : { a: d.a, b: ymd };
}

// 고른 날 요약. kind는 '행사'·'회의'·'할일'. 고르지 않았으면 ''.
// 행사 '12월 6일 (일) · 하루' · '2월 12일 (금) – 14일 (일) · 3일', 회의 '12월 6일 (일)', 할 일 '12월 3일 (목) · D-2'.
// 할 일의 먼 기한(7일 넘게)은 dueLabel이 날짜를 다시 적으므로 꼬리를 붙이지 않는다(같은 정보를 두 번 보이지 않기).
function pickLabel(kind, a, b, today) {
  if (!a) return '';
  if (kind === '회의') return fmtDay(a);
  if (kind === '할일') { const d = dueLabel(a, today); return fmtDay(a) + (d.tone === 'far' ? '' : ' · ' + d.text); }
  return fmtRange(a, b) + ' · ' + (b && b !== a ? diffDays(a, b) + 1 + '일' : '하루');
}

// ── L6. 시간 바퀴 (P8) ─────────────────────────────
// 바퀴 셋(오전/오후 · 시 1~12 · 분 10분 단위)과 시트의 'HH:MM'(24시간)을 오간다. ap는 0 오전 · 1 오후.
// 화면에 보일 때는 fmtTime('14:30') = '오후 2:30'.
function toHm(ap, h, m) {
  return String(h % 12 + ap * 12).padStart(2, '0') + ':' + String(m).padStart(2, '0');
}
function fromHm(hm) {
  const [H, M] = hm.split(':').map(Number);
  return { ap: H >= 12 ? 1 : 0, h: H % 12 || 12, m: M - M % 10 };
}

// ── L7. 할 일의 "일정" 알약 (P9) ──────────────────────
// 예정된 행사(끝날까지)와 회의(날짜 미정 포함)를 가까운 순으로. 날짜 미정 회의는 끝에.
// 이름표는 행사는 이름, 회의는 '리더회의 12월 6일'. keepId(수정하는 할 일의 지금 일정)는 지났어도 넣는다. [{ id, label }]
function linkOptions(data, today, keepId) {
  const soon = r => r.종류 === '행사' ? !!r.날짜 && endOf(r) >= today : !r.날짜 || r.날짜 >= today;
  const key = r => (r.날짜 || '9999') + (r.시간 || '');
  return alive(data).일정
    .filter(r => soon(r) || r.id === keepId)
    .sort((a, b) => key(a).localeCompare(key(b)))
    .map(r => ({ id: r.id, label: r.종류 === '회의' && r.날짜 ? r.이름 + ' ' + fmtMD(r.날짜) : r.이름 }));
}

// ── L8. 빠른 찾기 (사용자 2026-12-02) ─────────────────

// text에서 words가 나온 자리들 [[시작, 끝)…]. 띄어쓰기를 건너뛰고 견주므로 '겨울수련회'가 '겨울 수련회' 전체를 덮는다.
function hitSpans(text, words) {
  const s = String(text || ''), idx = [];
  let flat = '';
  for (let i = 0; i < s.length; i++) if (!/\s/.test(s[i])) { flat += s[i].toLowerCase(); idx.push(i); }
  const out = [];
  for (const w of words) for (let at = w ? flat.indexOf(w) : -1; at >= 0; at = flat.indexOf(w, at + 1)) out.push([idx[at], idx[at + w.length - 1] + 1]);
  out.sort((a, b) => a[0] - b[0]);
  const merged = [];
  for (const r of out) { const z = merged[merged.length - 1]; if (z && r[0] <= z[1]) z[1] = Math.max(z[1], r[1]); else merged.push(r); }
  return merged;
}

// 굵게 칠할 조각: [{ t: 글, b: 맞은 곳인가 }]. 화면은 조각마다 textContent로만 넣는다.
function markParts(text, words) {
  const s = String(text || ''), parts = [];
  let at = 0;
  for (const [a, b] of hitSpans(s, words)) {
    if (a > at) parts.push({ t: s.slice(at, a), b: false });
    parts.push({ t: s.slice(a, b), b: true });
    at = b;
  }
  if (at < s.length) parts.push({ t: s.slice(at), b: false });
  return parts;
}

// 긴 글(회의록 본문·메모·장소)에서 처음 맞은 곳 조금 앞부터 한 줄. 맞은 곳이 없으면 앞머리.
function excerpt(text, words) {
  const t = String(text || '').replace(/\s+/g, ' ').trim(), h = hitSpans(t, words)[0];
  const at = h ? Math.max(0, h[0] - 12) : 0;
  return (at ? '…' : '') + t.slice(at, at + 80);
}

// 빠른 찾기. 일정(행사·회의: 이름·장소) · 항목(할 일·사안·체크리스트 줄: 내용·메모) · 회의록(회의 이름·본문)을 한 목록으로.
// 지운 것만 빼고 완료·지난 것도 모두 싣는다. 맞추기는 matcher(회의록 찾기와 같다), 날짜 꼴은 저마다의 기준 날짜로 견준다.
// 일정이 맞으면 거기 딸린 할 일(과 그 체크리스트 줄)·사안·회의록도 글이 안 맞아도 함께 나온다(hit 거짓).
// 기준 날짜: 일정은 날짜(여러 날 행사는 시작일), 할 일은 기한 → 없으면 딸린 일정 날짜, 체크리스트 줄은 그 할 일의 것, 사안·회의록은 회의 날짜.
// 차례: 오늘·앞으로(up) → 지난(past) → 날짜 없음(none). 묶음 안은 늘 늦은 날이 위(한 방향으로 주르륵),
// 같은 날은 일정 → 회의록 → 할 일 → 사안. 여러 날 행사는 끝날까지 up에 남는다.
// 한 줄: { key, kind, row, title, tp, sub, np, status: { text, tone }, done, ev, parent, hit, date, when }
//   kind '행사'·'회의'·'할 일'·'사안'·'회의록'(체크리스트 줄은 '할 일', parent가 그 할 일). tp·np는 제목·토막의 markParts.
function searchAll(data, q, today) {
  const m = matcher(q);
  if (!m) return [];
  const d = alive(data), out = [], hitEv = new Set();
  const evOf = id => d.일정.find(r => r.id === id) || null;
  const items = new Map(d.항목.map(r => [r.id, r]));
  const year = today.slice(0, 4);
  const day = ymd => ymd ? (ymd.slice(0, 4) !== year ? Number(ymd.slice(0, 4)) + '년 ' : '') + fmtDay(ymd) : '';
  const soon = s => s.tone === 'far' ? { text: '예정', tone: 'far' } : s; // 먼 날짜는 둘째 줄에 이미 있다
  function put(x) {
    const titleHit = m.test(x.title, x.date);
    const note = x.extra && (x.kind === '회의록' || (x.hit && !titleHit)) ? excerpt(x.extra, m.words) : '';
    out.push(Object.assign(x, {
      tp: markParts(x.title, m.words),
      np: note ? markParts(note, m.words) : [],
      sub: [day(x.date), x.ctx].filter(Boolean).join(' · '),
      when: !x.date ? 'none' : (x.end || x.date) >= today ? 'up' : 'past',
    }));
  }
  for (const r of d.일정) {
    if (!m.test(r.이름 + '|' + r.장소, r.날짜)) continue;
    hitEv.add(r.id);
    const status = !r.날짜 ? { text: '날짜 미정', tone: 'none' } : endOf(r) < today ? { text: '종료', tone: 'done' }
      : r.날짜 <= today ? { text: '오늘', tone: 'today' } : soon(dueLabel(r.날짜, today));
    put({ key: r.id, kind: r.종류, row: r, title: r.이름, extra: r.장소, date: r.날짜, end: endOf(r), ev: null, parent: null, ctx: '', hit: true, done: false, status });
  }
  for (const r of d.항목) {
    const parent = r.부모id ? items.get(r.부모id) : null, ev = evOf((parent || r).일정id);
    const date = r.기한 || (parent && parent.기한) || (ev && ev.날짜) || '';
    const hit = m.test(r.내용 + '|' + r.메모, date);
    if (!hit && !(ev && hitEv.has(ev.id))) continue;
    const issue = r.종류 === '사안';
    const status = issue ? { text: '', tone: '' } : parent ? (r.끝냄 ? dueLabel('', today, true) : { text: '', tone: '' })
      : soon(dueLabel(r.기한, today, r.끝냄));
    put({ key: r.id, kind: issue ? '사안' : '할 일', row: r, title: r.내용, extra: r.메모, date, ev, parent, ctx: parent ? parent.내용 : ev ? ev.이름 : '', hit, done: !issue && !!r.끝냄, status });
  }
  for (const r of d.회의록) {
    const mt = evOf(r.회의id), hit = m.test(mt.이름 + '|' + r.본문, mt.날짜);
    if (!hit && !hitEv.has(mt.id)) continue;
    put({ key: 'mn' + mt.id, kind: '회의록', row: r, title: mt.이름, extra: r.본문, date: mt.날짜, ev: mt, parent: null, ctx: '', hit, done: false, status: { text: '', tone: '' } });
  }
  const W = { up: 0, past: 1, none: 2 }, R = { 행사: 0, 회의: 0, 회의록: 1, '할 일': 2, 사안: 3 };
  return out.sort((a, b) => W[a.when] - W[b.when] || b.date.localeCompare(a.date) || R[a.kind] - R[b.kind]);
}

// 찾기 결과의 종류 칩: 맨 앞 '전체', 그 뒤로 결과에 실제로 있는 종류만 정해진 차례로. [{ kind, n }]
const FIND_KINDS = ['행사', '회의', '할 일', '사안', '회의록'];
function kindCounts(list) {
  return [{ kind: '전체', n: list.length }].concat(FIND_KINDS.map(kind => ({ kind, n: list.filter(x => x.kind === kind).length })).filter(c => c.n));
}

// 칩으로 거르기. 고른 종류가 결과에 없으면(찾는 말이 바뀌어 사라졌으면) '전체'로 돌아간다. { kind, list }
function pickKind(list, kind) {
  const k = list.some(x => x.kind === kind) ? kind : '전체';
  return { kind: k, list: k === '전체' ? list : list.filter(x => x.kind === k) };
}

// Node 시험에서만 쓰인다. 브라우저에서는 <script>로 읽어 전역 함수가 된다.
if (typeof module !== 'undefined') {
  module.exports = {
    todayYmd, addDays, diffDays, shiftYears, weekdayOf, weekRange, weekOfMonth, weekLabel, termOf,
    fmtMD, fmtDay, fmtRange, fmtRangeY, fmtSpan, fmtLong, fmtTime, dueLabel,
    alive, homeSections, dueTodayCount, eventsOf, eventTerms, meetingGroups, dayItems, monthGrid, yearRows, calSpan, firstBusy, leftTag, fmtDays,
    pastEvents, pastMeetings, moveDue, importFromEvent, openIssues, newId,
    notices, soundFor, timeAgo, searchMinutes, relatedMinutes, pickVerse, verseOf,
    addMonth, fmtMonth, monthCells, pickRange, pickLabel, toHm, fromHm, linkOptions,
    markParts, excerpt, searchAll, kindCounts, pickKind, minuteSeq, minuteLink, minuteMeeting, meetingDone, awaitingMinutes, paras, firstLine, fmtFull,
  };
}
