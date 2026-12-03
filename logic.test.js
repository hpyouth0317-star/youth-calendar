// node --test 로 돌린다. 시험 자료의 이름은 시안의 예시 이름만 쓴다.
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('./logic.js');

// ── L1 ──

test('addDays: 달·해·윤년을 넘는다', () => {
  assert.equal(L.addDays('2026-11-30', 1), '2026-12-01');
  assert.equal(L.addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(L.addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(L.addDays('2028-02-29', 1), '2028-03-01');
  assert.equal(L.addDays('2027-02-28', 1), '2027-03-01');
  assert.equal(L.addDays('2027-01-01', -1), '2026-12-31');
  assert.equal(L.addDays('2026-12-01', 0), '2026-12-01');
});

test('diffDays: b − a, 윤년 포함', () => {
  assert.equal(L.diffDays('2026-02-13', '2027-02-12'), 364);
  assert.equal(L.diffDays('2027-02-12', '2028-02-12'), 365);
  assert.equal(L.diffDays('2028-02-12', '2029-02-12'), 366);
  assert.equal(L.diffDays('2026-12-01', '2026-11-30'), -1);
  assert.equal(L.diffDays('2026-12-01', '2026-12-01'), 0);
});

test('shiftYears: 2월 29일은 없는 해에 28일', () => {
  assert.equal(L.shiftYears('2028-02-29', 1), '2029-02-28');
  assert.equal(L.shiftYears('2028-02-29', 4), '2032-02-29');
  assert.equal(L.shiftYears('2026-12-14', 1), '2027-12-14');
});

test('todayYmd: 서울 기준 날짜', () => {
  assert.equal(L.todayYmd(new Date('2026-11-30T15:00:00Z')), '2026-12-01');
  assert.equal(L.todayYmd(new Date('2026-11-30T14:59:59Z')), '2026-11-30');
  assert.equal(L.todayYmd(new Date('2026-12-31T15:30:00Z')), '2027-01-01');
});

test('weekRange: 월요일~주일, 주일 당일은 그 주의 끝', () => {
  // 2026-12-01은 화요일, 2026-12-06은 주일, 2026-12-07은 월요일.
  assert.deepEqual(L.weekRange('2026-12-01'), { start: '2026-11-30', end: '2026-12-06' });
  assert.deepEqual(L.weekRange('2026-12-06'), { start: '2026-11-30', end: '2026-12-06' });
  assert.deepEqual(L.weekRange('2026-12-07'), { start: '2026-12-07', end: '2026-12-13' });
  assert.deepEqual(L.weekRange('2026-11-30'), { start: '2026-11-30', end: '2026-12-06' });
  // 해를 넘는 주, 윤일이 든 주.
  assert.deepEqual(L.weekRange('2027-01-01'), { start: '2026-12-28', end: '2027-01-03' });
  assert.deepEqual(L.weekRange('2028-02-29'), { start: '2028-02-28', end: '2028-03-05' });
});

test('termOf: 12월부터 이듬해 11월', () => {
  assert.equal(L.termOf('2026-11-30').label, '2025–2026');
  assert.equal(L.termOf('2026-12-01').label, '2026–2027');
  assert.deepEqual(L.termOf('2027-11-30'), { year: 2026, start: '2026-12-01', end: '2027-11-30', label: '2026–2027' });
  assert.equal(L.termOf('2027-01-01').year, 2026);
  assert.equal(L.termOf('2028-02-29').label, '2027–2028');
});

test('글로 바꾸기: 날짜·기간·시간', () => {
  assert.equal(L.fmtDay('2026-12-06'), '12월 6일 (일)');
  assert.equal(L.fmtDay(''), '날짜 미정');
  assert.equal(L.fmtDay('2028-02-29'), '2월 29일 (화)');
  assert.equal(L.fmtMD('2026-12-17'), '12월 17일');
  assert.equal(L.fmtRange('2027-02-12', '2027-02-14'), '2월 12일 (금) – 14일 (일)');
  assert.equal(L.fmtRange('2027-01-30', '2027-02-01'), '1월 30일 (토) – 2월 1일 (월)');
  assert.equal(L.fmtRange('2026-12-31', '2027-01-01'), '12월 31일 (목) – 1월 1일 (금)');
  assert.equal(L.fmtRange('2026-12-06', ''), '12월 6일 (일)');
  assert.equal(L.fmtRange('2026-12-06', '2026-12-06'), '12월 6일 (일)');
  assert.equal(L.fmtSpan('2027-02-12', '2027-02-14'), '2월 12–14일 (금–일)');
  assert.equal(L.fmtSpan('2027-01-30', '2027-02-01'), '1월 30일–2월 1일 (토–월)');
  assert.equal(L.fmtSpan('2026-12-31', '2027-01-01'), '12월 31일–1월 1일 (목–금)');
  assert.equal(L.fmtSpan('2026-12-06', ''), '12월 6일 (일)');
  assert.equal(L.fmtSpan('2026-12-06', '2026-12-06'), '12월 6일 (일)');
  assert.equal(L.fmtLong('2026-12-01', '2026-12-01'), '12월 1일 화요일');
  assert.equal(L.fmtLong('2027-01-01', '2026-12-01'), '2027년 1월 1일 금요일');
  assert.equal(L.fmtTime('13:30'), '오후 1:30');
  assert.equal(L.fmtTime('09:00'), '오전 9:00');
  assert.equal(L.fmtTime('00:10'), '오전 12:10');
  assert.equal(L.fmtTime('12:00'), '오후 12:00');
  assert.equal(L.fmtTime(''), '시간 미정');
});

test('dueLabel: 지남·오늘·D-n·날짜·완료', () => {
  const t = '2026-12-01';
  assert.deepEqual(L.dueLabel('2026-11-29', t), { text: '2일 지남', tone: 'late' });
  assert.deepEqual(L.dueLabel('2026-11-30', t), { text: '1일 지남', tone: 'late' });
  assert.deepEqual(L.dueLabel(t, t), { text: '오늘', tone: 'today' });
  assert.deepEqual(L.dueLabel('2026-12-02', t), { text: 'D-1', tone: 'near' });
  assert.deepEqual(L.dueLabel('2026-12-08', t), { text: 'D-7', tone: 'near' });
  assert.deepEqual(L.dueLabel('2026-12-09', t), { text: '12월 9일', tone: 'far' });
  assert.deepEqual(L.dueLabel('2026-12-17', t, true), { text: '완료', tone: 'done' });
  assert.deepEqual(L.dueLabel('', t), { text: '기한 없음', tone: 'none' });
  // 해를 넘는 D-n, 윤일을 지나는 D-n.
  assert.equal(L.dueLabel('2027-01-03', '2026-12-28').text, 'D-6');
  assert.equal(L.dueLabel('2028-03-01', '2028-02-28').text, 'D-2');
});

// ── L2 ──

// 시험 자료 만들기. 빈칸은 ''로 채워 시트에서 온 줄과 같은 꼴로 둔다.
const ev = (id, 이름, 날짜, more = {}) => Object.assign({ id, 종류: '행사', 이름, 날짜, 끝날: '', 시간: '', 장소: '', 지움: '' }, more);
const mt = (id, 이름, 날짜, more = {}) => Object.assign({ id, 종류: '회의', 이름, 날짜, 끝날: '', 시간: '', 장소: '', 지움: '' }, more);
const todo = (id, 내용, 기한, more = {}) => Object.assign({ id, 종류: '할일', 내용, 일정id: '', 부모id: '', 기한, 맡은이: '', 끝냄: '', 메모: '', 지움: '' }, more);
const issue = (id, 내용, 일정id, 메모 = '') => ({ id, 종류: '사안', 내용, 일정id, 부모id: '', 기한: '', 맡은이: '', 끝냄: '', 메모, 지움: '' });

test('alive: 지운 줄과 딸린 줄을 거른다', () => {
  const data = {
    일정: [ev('e1', '겨울 수련회', '2027-02-12'), ev('e2', '성탄 합창', '2026-12-20', { 지움: '2026-12-01T10:00:00+09:00' })],
    항목: [
      todo('t1', '답사', '2026-12-03', { 일정id: 'e1' }),
      todo('t2', '반주자 부탁', '2026-12-05', { 일정id: 'e2' }),
      todo('c1', '체크 하나', '', { 부모id: 't2' }),
      todo('c2', '체크 둘', '', { 부모id: 't1' }),
      todo('t3', '지운 할 일', '', { 지움: 'x' }),
      todo('t4', '없는 일정에 딸림', '', { 일정id: 'gone000000' }),
    ],
    회의록: [{ 회의id: 'e2', 본문: '가', 지움: '' }],
    프로필: [{ id: 'p1', 이름: '하늘' }],
  };
  const a = L.alive(data);
  assert.deepEqual(a.일정.map(r => r.id), ['e1']);
  assert.deepEqual(a.항목.map(r => r.id), ['t1', 'c2']);
  assert.deepEqual(a.회의록, []);
  assert.equal(a.프로필.length, 1);
  assert.equal(data.일정.length, 2, '받은 자료는 건드리지 않는다');
});

test('homeSections: 행사 다섯 개, 가장 가까운 것이 첫째, 남은 할 일 수', () => {
  const data = {
    일정: [
      ev('e6', '여섯째', '2027-05-01'), ev('e3', '셋째', '2026-12-24'), ev('e1', '첫째', '2026-12-06'),
      ev('e5', '다섯째', '2027-02-12'), ev('e2', '둘째', '2026-12-20'), ev('e4', '넷째', '2027-01-01'),
      ev('e0', '지난 행사', '2026-11-29'),
    ],
    항목: [todo('t1', '가', '2026-12-30', { 일정id: 'e1' }), todo('t2', '나', '2026-12-30', { 일정id: 'e1', 끝냄: '2026-11-30' })],
  };
  const h = L.homeSections(data, '2026-12-01');
  assert.deepEqual(h.events.map(e => e.row.id), ['e1', 'e2', 'e3', 'e4', 'e5']);
  assert.equal(h.events[0].days, 5);
  assert.equal(h.events[0].left, 1);
  assert.equal(h.events[1].left, 0);
});

test('homeSections: 진행 중인 여러 날 행사는 끝날까지 남는다', () => {
  const data = { 일정: [ev('e1', '겨울 수련회', '2027-02-12', { 끝날: '2027-02-14' })], 항목: [] };
  assert.equal(L.homeSections(data, '2027-02-14').events.length, 1);
  assert.equal(L.homeSections(data, '2027-02-15').events.length, 0);
});

test('homeSections: 할 일 목록이 주일 밤과 월요일 아침에 바뀐다', () => {
  const data = {
    일정: [ev('e1', '겨울 수련회', '2027-02-12')],
    항목: [
      todo('late', '지난 것', '2026-11-29', { 일정id: 'e1' }),
      todo('sun', '주일 마감', '2026-12-06', { 일정id: 'e1' }),
      todo('mon', '다음 월요일', '2026-12-07', { 일정id: 'e1' }),
      todo('w2', '다음 주 수요일', '2026-12-09', { 일정id: 'e1' }),
      todo('w3a', '셋째 주 가', '2026-12-14', { 일정id: 'e1' }),
      todo('w3b', '셋째 주 나', '2026-12-15', { 일정id: 'e1' }),
      todo('w3c', '셋째 주 다', '2026-12-16', { 일정id: 'e1' }),
      todo('w3d', '셋째 주 라', '2026-12-17', { 일정id: 'e1' }),
      todo('w3e', '셋째 주 마', '2026-12-18', { 일정id: 'e1' }),
      todo('free', '일정 없는 일', ''),
      todo('done', '끝낸 일', '2026-12-02', { 일정id: 'e1', 끝냄: '2026-11-30' }),
      todo('c1', '체크 줄', '2026-12-02', { 부모id: 'sun' }),
    ],
  };
  // 주일(12/6): 지난 것·주일 마감·일정 없는 일이 기본, 모자란 두 줄을 가까운 기한으로 채운다.
  const sun = L.homeSections(data, '2026-12-06');
  assert.deepEqual(sun.todos.map(x => x.row.id), ['late', 'sun', 'mon', 'w2', 'free']);
  assert.equal(sun.left, 5);
  assert.equal(sun.todos[0].ev.이름, '겨울 수련회');
  assert.equal(sun.todos[4].ev, null);
  // 월요일(12/7): 새 주. 지난 것 둘(late·sun)과 이번 주 둘, 일정 없는 일 하나.
  const mon = L.homeSections(data, '2026-12-07');
  assert.deepEqual(mon.todos.map(x => x.row.id), ['late', 'sun', 'mon', 'w2', 'free']);
  // 일요일 마감과 월요일 마감을 끝내면, 월요일엔 다음 주 줄로 채워진다.
  data.항목.find(t => t.id === 'sun').끝냄 = '2026-12-06';
  data.항목.find(t => t.id === 'mon').끝냄 = '2026-12-06';
  const mon2 = L.homeSections(data, '2026-12-07');
  assert.deepEqual(mon2.todos.map(x => x.row.id), ['late', 'w2', 'w3a', 'w3b', 'free']);
  // 이번 주 마감이 많으면 다섯 줄을 넘어서도 모두 싣는다(채우기만 다섯 줄까지).
  const wed3 = L.homeSections(data, '2026-12-16');
  assert.deepEqual(wed3.todos.map(x => x.row.id), ['late', 'w2', 'w3a', 'w3b', 'w3c', 'w3d', 'w3e', 'free']);
});

test('weekOfMonth: 목요일이 든 달로 센다(달 걸친 주, 1일 월·일요일인 달)', () => {
  const w = ymd => L.weekLabel(ymd);
  assert.equal(w('2026-11-30'), '12월 첫째주'); // 월 — 목요일 12/3
  assert.equal(w('2026-12-06'), '12월 첫째주'); // 주일은 그 주의 끝
  assert.equal(w('2026-12-07'), '12월 둘째주');
  assert.equal(w('2026-12-02'), '12월 첫째주');
  assert.equal(w('2026-12-28'), '12월 다섯째주'); // 목요일 12/31
  assert.equal(w('2027-01-03'), '12월 다섯째주');
  assert.equal(w('2027-01-04'), '1월 첫째주');
  assert.equal(w('2026-06-01'), '6월 첫째주'); // 1일이 월요일
  assert.equal(w('2026-06-29'), '7월 첫째주'); // 목요일 7/2
  assert.equal(w('2026-02-01'), '1월 다섯째주'); // 1일이 주일: 그 주 목요일은 1/29
  assert.equal(w('2026-02-02'), '2월 첫째주');
  assert.deepEqual(L.weekOfMonth('2026-12-02'), { month: 12, n: 1 });
  // 어느 날이든 1~5째(여섯째는 없다)이고, 한 주 안에서는 모두 같다
  for (let ymd = '2020-01-01'; ymd < '2032-01-01'; ymd = L.addDays(ymd, 1)) {
    const x = L.weekOfMonth(ymd);
    assert.ok(x.n >= 1 && x.n <= 5, ymd);
    assert.deepEqual(x, L.weekOfMonth(L.weekRange(ymd).start), ymd);
  }
});

test('dueTodayCount: 기한이 오늘이거나 지난, 안 끝난 할 일만', () => {
  const data = {
    일정: [ev('e1', '성탄 합창', '2026-12-20'), ev('e2', '지운 행사', '2026-12-20', { 지움: '1' })],
    항목: [
      todo('t1', '오늘', '2026-12-02'),
      todo('t2', '지남', '2026-11-20', { 일정id: 'e1' }),
      todo('t3', '내일', '2026-12-03'),
      todo('t4', '기한 없음', ''),
      todo('t5', '끝냄', '2026-12-01', { 끝냄: '2026-12-02' }),
      todo('t6', '지움', '2026-12-01', { 지움: '1' }),
      todo('t7', '딸린 일정이 지워짐', '2026-12-01', { 일정id: 'e2' }),
      todo('c1', '체크 줄', '2026-12-01', { 부모id: 't3' }),
    ],
  };
  assert.equal(L.dueTodayCount(data, '2026-12-02'), 2);
  assert.equal(L.dueTodayCount(data, '2026-12-03'), 3);
  assert.equal(L.dueTodayCount({ 일정: [], 항목: [] }, '2026-12-02'), 0);
});

test('homeSections: 오늘 끝낸 줄은 남되 남은 일 수에서 빠진다', () => {
  const data = { 일정: [], 항목: [todo('t1', '가', '2026-12-02'), todo('t2', '나', '2026-12-03', { 끝냄: '2026-12-01' })] };
  const h = L.homeSections(data, '2026-12-01');
  assert.equal(h.todos.length, 2);
  assert.equal(h.left, 1);
  assert.equal(L.homeSections(data, '2026-12-02').todos.length, 1);
});

test('homeSections: 일정을 지우면 딸린 할 일이 홈에서도 빠진다', () => {
  const data = { 일정: [ev('e1', '성탄 합창', '2026-12-20')], 항목: [todo('t1', '반주자 부탁', '2026-12-02', { 일정id: 'e1' })] };
  assert.equal(L.homeSections(data, '2026-12-01').todos.length, 1);
  data.일정[0].지움 = '2026-12-01T10:00:00+09:00';
  const h = L.homeSections(data, '2026-12-01');
  assert.equal(h.todos.length, 0);
  assert.equal(h.events.length, 0);
});

test('homeSections: 다음 회의 하나와 사안 수. 날짜 미정 회의는 아니다', () => {
  const data = {
    일정: [mt('m0', '지난 회의', '2026-11-29'), mt('m9', '미정 회의', ''), mt('m2', '나중 회의', '2026-12-13'), mt('m1', '리더회의', '2026-12-06', { 시간: '13:30' })],
    항목: [issue('i1', '수련회 날짜', 'm1'), issue('i2', '예산', 'm1', '금토일로 정함'), issue('i3', '다른', 'm2')],
  };
  const h = L.homeSections(data, '2026-12-01');
  assert.equal(h.meeting.row.id, 'm1');
  assert.equal(h.meeting.issues, 2);
  assert.equal(L.homeSections(data, '2026-12-06').meeting.row.id, 'm1', '회의 당일은 아직 다음 회의');
  assert.equal(L.homeSections({ 일정: [mt('m9', '미정', '')], 항목: [] }, '2026-12-01').meeting, null);
});

test('eventsOf: 임기 해, 예정/종료, 11/30·12/1 경계', () => {
  const data = {
    일정: [
      ev('a', '11월 30일 행사', '2026-11-30'), ev('b', '12월 1일 행사', '2026-12-01'),
      ev('c', '겨울 수련회', '2027-02-12', { 끝날: '2027-02-14' }), ev('d', '임기 끝 행사', '2027-11-30'),
      ev('e', '다음 임기', '2027-12-01'), ev('f', '12월 행사', '2026-12-20'),
    ],
  };
  const ids = (y, m, t) => L.eventsOf(data, y, m, t).map(x => x.row.id);
  assert.deepEqual(ids(2026, '예정', '2026-12-01'), ['b', 'f', 'c', 'd']);
  assert.deepEqual(ids(2026, '종료', '2026-12-01'), []);
  assert.deepEqual(ids(2025, '종료', '2026-12-01'), ['a']);
  // 진행 중(수련회 둘째 날)은 예정, 끝난 것은 최근 순.
  assert.deepEqual(ids(2026, '예정', '2027-02-13'), ['c', 'd']);
  assert.deepEqual(ids(2026, '종료', '2027-02-15'), ['c', 'f', 'b']);
  assert.equal(L.eventsOf(data, 2026, '예정', '2026-12-01')[0].days, 0);
  assert.deepEqual(L.eventTerms(data, '2026-12-01'), [2025, 2026, 2027]);
  assert.deepEqual(L.eventTerms({ 일정: [] }, '2026-11-30'), [2025]);
});

test('meetingGroups: 미정·다가오는·지난, 미정 회의는 달력에 없다', () => {
  const data = {
    일정: [mt('m1', '지난 회의 가', '2026-11-22'), mt('m2', '지난 회의 나', '2026-11-29'), mt('m3', '미정', ''),
      mt('m4', '오늘 회의', '2026-12-01', { 시간: '19:00' }), mt('m5', '다음 회의', '2026-12-06')],
    항목: [issue('i1', '가', 'm3')],
  };
  const g = L.meetingGroups(data, '2026-12-01');
  assert.deepEqual(g.tbd.map(x => x.row.id), ['m3']);
  assert.equal(g.tbd[0].days, null);
  assert.equal(g.tbd[0].issues, 1);
  assert.deepEqual(g.upcoming.map(x => x.row.id), ['m4', 'm5']);
  assert.deepEqual(g.past.map(x => x.row.id), ['m2', 'm1']);
  const cells = L.monthGrid(data, 2026, 12, '2026-12-01').flat();
  assert.equal(cells.filter(c => c.mt).length, 2);
  const nov = L.monthGrid(data, 2026, 11, '2026-12-01').flat();
  // 11월 칸의 끝 주에는 12월 첫 주가 함께 든다.
  assert.deepEqual(nov.filter(c => c.mt && c.inMonth).map(c => c.ymd), ['2026-11-22', '2026-11-29']);
});

test('monthGrid: 월요일 시작, 앞뒤 달 채움, 점 셋', () => {
  const data = {
    일정: [ev('e1', '겨울 수련회', '2027-01-30', { 끝날: '2027-02-01' })],
    항목: [todo('t1', '가', '2027-01-04'), todo('t2', '나', '2027-01-05', { 끝냄: '2027-01-01' })],
  };
  const weeks = L.monthGrid(data, 2027, 1, '2027-01-04');
  // 2027-01-01은 금요일 → 첫 칸은 2026-12-28(월). 1월 31일이 주일이라 끝 칸이다.
  assert.equal(weeks[0][0].ymd, '2026-12-28');
  assert.equal(weeks[0][0].inMonth, false);
  assert.equal(weeks[0][4].ymd, '2027-01-01');
  assert.equal(weeks.at(-1)[6].ymd, '2027-01-31');
  assert.ok(weeks.every(w => w.length === 7));
  const cell = ymd => weeks.flat().find(c => c.ymd === ymd);
  assert.equal(cell('2027-01-04').isToday, true);
  assert.equal(cell('2027-01-04').due, true);
  assert.equal(cell('2027-01-05').due, false, '끝낸 마감은 점이 없다');
  // 여러 날 행사는 달을 넘어 기간 내내.
  assert.deepEqual(weeks.flat().filter(c => c.ev).map(c => c.ymd), ['2027-01-30', '2027-01-31']);
  const feb27 = L.monthGrid(data, 2027, 2, '2027-01-04').flat();
  assert.deepEqual(feb27.filter(c => c.ev).map(c => c.ymd), ['2027-02-01']);
  // 윤년 2월: 2028-02-29(화)가 있고, 2월 1일(화) 앞은 1월 31일(월)부터.
  const feb = L.monthGrid({ 일정: [], 항목: [] }, 2028, 2, '2028-02-29').flat();
  assert.equal(feb[0].ymd, '2028-01-31');
  assert.ok(feb.some(c => c.ymd === '2028-02-29' && c.inMonth && c.isToday));
  assert.equal(feb.at(-1).ymd, '2028-03-05');
});

test('dayItems: 그날 행사·회의·마감(끝낸 것 포함)', () => {
  const data = {
    일정: [ev('e1', '겨울 수련회', '2027-02-12', { 끝날: '2027-02-14' }), mt('m1', '리더회의', '2027-02-13'), mt('m2', '미정', '')],
    항목: [todo('t1', '가', '2027-02-13'), todo('t2', '나', '2027-02-13', { 끝냄: '2027-02-10' }), todo('c1', '체크', '2027-02-13', { 부모id: 't1' })],
  };
  const it = L.dayItems(data, '2027-02-13');
  assert.deepEqual(it.events.map(r => r.id), ['e1']);
  assert.deepEqual(it.meetings.map(r => r.id), ['m1']);
  assert.deepEqual(it.todos.map(r => r.id), ['t1', 't2']);
  const empty = L.dayItems(data, '2027-02-15');
  assert.equal(empty.events.length + empty.meetings.length + empty.todos.length, 0);
});

test('yearRows: 12월부터 11월까지 열두 달', () => {
  const data = { 일정: [ev('a', '11월 30일', '2026-11-30'), ev('b', '성탄', '2026-12-24'), ev('c', '수련회', '2027-02-12'), ev('d', '임기 끝', '2027-11-30'), mt('m', '회의', '2027-02-01')] };
  const rows = L.yearRows(data, 2026);
  assert.equal(rows.length, 12);
  assert.deepEqual([rows[0].year, rows[0].month], [2026, 12]);
  assert.deepEqual([rows[11].year, rows[11].month], [2027, 11]);
  assert.deepEqual(rows.flatMap(r => r.events.map(e => e.id)), ['b', 'c', 'd']);
  assert.deepEqual(rows[2].events.map(e => e.id), ['c']);
});

test('monthGrid: 2027년 2월 12~14일 행사는 사흘 모두 점, 칸마다 수', () => {
  const data = { 일정: [ev('e1', '겨울 수련회', '2027-02-12', { 끝날: '2027-02-14' }), mt('m1', '리더회의', '2027-02-13')],
    항목: [todo('t1', '가', '2027-02-13'), todo('t2', '나', '2027-02-13'), todo('t3', '다', '2027-02-13', { 끝냄: '2027-02-10' })] };
  const cells = L.monthGrid(data, 2027, 2, '2027-01-04').flat();
  assert.deepEqual(cells.filter(c => c.ev).map(c => c.ymd), ['2027-02-12', '2027-02-13', '2027-02-14']);
  assert.deepEqual(cells.find(c => c.ymd === '2027-02-13').n, { ev: 1, mt: 1, due: 2 });
  // 실제 달력과 요일이 맞는다: 2027-02-01은 월요일(첫 칸), 2026-12-01은 화요일(둘째 칸)
  assert.equal(cells[0].ymd, '2027-02-01');
  assert.equal(L.monthGrid(data, 2026, 12, '2026-12-01')[0][1].ymd, '2026-12-01');
});

test('calSpan · firstBusy · leftTag · fmtDays: 달력 탭', () => {
  const data = { 일정: [ev('e1', '수련회', '2028-01-30', { 끝날: '2028-02-01' }), mt('m1', '회의', '2026-03-08'), mt('m2', '미정', '')],
    항목: [todo('t1', '가', '2026-12-17'), todo('t2', '지움', '2030-01-01', { 지움: 'x' })] };
  assert.deepEqual(L.calSpan(data, '2026-12-02'), { from: '2026-03', to: '2028-02' });
  assert.deepEqual(L.calSpan({ 일정: [], 항목: [] }, '2026-12-02'), { from: '2026-12', to: '2027-11' });
  assert.deepEqual(L.calSpan({ 일정: [], 항목: [] }, '2026-11-30'), { from: '2025-12', to: '2026-11' });
  assert.equal(L.firstBusy(data, '2026-12', '2026-12-02'), '2026-12-02', '이번 달은 오늘');
  assert.equal(L.firstBusy(data, '2028-02', '2026-12-02'), '2028-02-01', '여러 날 행사가 이어진 첫날');
  assert.equal(L.firstBusy(data, '2027-05', '2026-12-02'), '2027-05-01', '빈 달은 1일');
  assert.equal(L.leftTag('2026-12-06', '', '2026-12-02'), '4일 남음');
  assert.equal(L.leftTag('2026-12-01', '2026-12-03', '2026-12-02'), '오늘');
  assert.equal(L.leftTag('2026-12-02', '', '2026-12-02'), '오늘');
  assert.equal(L.leftTag('2026-11-29', '', '2026-12-02'), '종료');
  assert.equal(L.fmtDays('2026-12-06', ''), '6일');
  assert.equal(L.fmtDays('2027-02-12', '2027-02-14'), '12–14일');
  assert.equal(L.fmtDays('2028-01-30', '2028-02-01'), '30일–2월 1일');
});

// ── L3 ──

test('pastEvents: 같은 이름, 닮은 이름, 나머지 순, 같은 무리는 최근 순', () => {
  const data = {
    일정: [
      ev('a', '2025 겨울 수련회', '2025-02-14'), ev('b', '겨울 수련회', '2026-02-13'), ev('c', '성탄 합창', '2025-12-21'),
      ev('d', '겨울 수련회 답사', '2026-01-10'), ev('e', '연말 시상식', '2026-11-29'), ev('f', '겨울 수련회', '2027-02-12'),
      mt('m', '겨울 수련회 회의', '2026-01-03'),
    ],
  };
  assert.deepEqual(L.pastEvents(data, '겨울 수련회', '2026-12-01').map(r => r.id), ['b', 'a', 'd', 'e', 'c']);
  assert.deepEqual(L.pastEvents(data, '', '2026-12-01').map(r => r.id), ['e', 'b', 'd', 'c', 'a']);
  // 행사 상세에서 열면 저 자신은 빠진다.
  assert.deepEqual(L.pastEvents(data, '연말 시상식', '2026-12-01', 'e').map(r => r.id), ['b', 'd', 'c', 'a']);
});

test('importFromEvent: 행사 날짜가 달라진 만큼 기한을 옮긴다(설계서 기준 3)', () => {
  const data = {
    일정: [ev('old', '겨울 수련회', '2026-02-13', { 끝날: '2026-02-15', 장소: '수련원' })],
    항목: [
      todo('t1', '장소 후보 정리', '2025-12-15', { 일정id: 'old', 맡은이: 'p1', 끝냄: '2025-12-10' }),
      todo('t2', '돌아보기 모임', '', { 일정id: 'old' }),
      todo('t3', '답사 날짜 확정', '2026-02-28', { 일정id: 'old' }),
      todo('c1', '숙소', '', { 부모id: 't1' }), todo('c2', '교통', '', { 부모id: 't1' }),
      todo('x', '다른 행사 일', '2025-12-01', { 일정id: 'zz' }),
    ],
  };
  const past = data.일정[0];
  const rows = L.importFromEvent(data, past, '2027-02-12', ['  답사   날짜 확정 ']);
  assert.deepEqual(rows, [
    { from: 't1', 내용: '장소 후보 정리', 기한: '2026-12-14', 체크리스트: ['숙소', '교통'], had: false },
    { from: 't3', 내용: '답사 날짜 확정', 기한: '2027-02-27', 체크리스트: [], had: true },
    { from: 't2', 내용: '돌아보기 모임', 기한: '', 체크리스트: [], had: false },
  ]);
  // 같은 날이면 그대로, 더 이르면 그만큼 앞당긴다.
  assert.equal(L.importFromEvent(data, past, '2026-02-13')[0].기한, '2025-12-15');
  assert.equal(L.importFromEvent(data, past, '2027-01-30')[0].기한, '2026-12-01');
  // 날짜를 아직 안 골랐으면 기한을 비워 둔다.
  assert.deepEqual(L.importFromEvent(data, past, '').map(r => r.기한), ['', '', '']);
});

test('moveDue: 윤년을 지나도 날수 그대로', () => {
  // 2027-02-12 → 2028-02-12 는 365일(2028-02-29를 지난다).
  assert.equal(L.moveDue('2027-02-01', '2027-02-12', '2028-02-12'), '2028-02-01');
  assert.equal(L.moveDue('2027-03-01', '2027-02-12', '2028-02-12'), '2028-02-29');
  assert.equal(L.moveDue('2027-12-31', '2027-02-12', '2028-02-12'), '2028-12-30');
  assert.equal(L.moveDue('', '2027-02-12', '2028-02-12'), '');
});

test('openIssues: 결론 없는 사안만, 이미 있음 표시', () => {
  const data = {
    일정: [mt('m1', '신리더회의', '2026-11-29')],
    항목: [issue('i1', '수련회 날짜', 'm1', '금토일로 정함'), issue('i2', '예산', 'm1'), issue('i3', '광고', 'm1', '  '),
      issue('i4', '다른 회의', 'm2'), todo('t1', '할 일', '', { 일정id: 'm1' })],
  };
  assert.deepEqual(L.openIssues(data, 'm1', ['광고']), [
    { from: 'i2', 내용: '예산', had: false },
    { from: 'i3', 내용: '광고', had: true },
  ]);
});

test('newId: 영어 소문자·숫자 10자, 겹치지 않음', () => {
  const ids = new Set(Array.from({ length: 2000 }, L.newId));
  assert.equal(ids.size, 2000);
  for (const id of ids) assert.match(id, /^[a-z0-9]{10}$/);
});

// ── L4 ──

const profiles = [{ id: 'me', 이름: '하늘' }, { id: 'p2', 이름: '바다' }, { id: 'p3', 이름: '목사님' }, { id: 'p4', 이름: '노을' }];
const log = (때, 누가, 무엇, 탭, 대상id, 이름 = '', 바뀐칸 = '') => ({ 때, 누가, 무엇, 탭, 대상id, 이름, 바뀐칸 });
const T = s => '2026-12-01T' + s + '+09:00';

test('notices: 내 것은 빼고, 마지막으로 연 때 뒤만 읽지 않음', () => {
  const data = {
    프로필: profiles,
    일정: [ev('e1', '성탄 합창', '2026-12-24')],
    항목: [todo('t1', '반주자 부탁', '2026-12-20', { 일정id: 'e1' }), todo('t2', '장소 후보 정리', '2026-12-10', { 일정id: 'e1', 끝냄: '2026-12-01' }),
      todo('t3', '수련회 답사 날짜 확정', '2026-12-03', { 일정id: 'e1' })],
  };
  const logs = [
    log(T('09:00:00'), 'p3', '더함', '항목', 't1', '반주자 부탁'),
    log(T('10:00:00'), 'p4', '끝냄', '항목', 't2', '장소 후보 정리'),
    log(T('11:00:00'), 'p2', '고침', '항목', 't3', '수련회 답사 날짜 확정', '기한'),
    log(T('11:30:00'), 'me', '더함', '항목', 't1', '반주자 부탁'),
  ];
  const n = L.notices(data, logs, 'me', T('09:30:00'), '2026-12-01');
  assert.deepEqual(n.list.map(x => [x.text, x.unread]), [
    ['바다 님이 "수련회 답사 날짜 확정" 기한을 12월 3일로 바꿨어요', true],
    ['노을 님이 "장소 후보 정리"를 완료했어요', true],
    ['목사님이 성탄 합창에 할 일 "반주자 부탁"을 더했어요', false],
  ]);
  assert.deepEqual(n.unread, { change: 2, dday: 0 });
  assert.equal(n.count, 2);
  assert.equal(n.list[0].who, 'p2');
  // 알림 창을 한 번도 안 열었으면 모두 읽지 않음.
  assert.equal(L.notices(data, logs, 'me', '', '2026-12-01').count, 3);
});

test('notices: 한 번에 더한 할 일 다섯 줄은 알림 하나', () => {
  const ids = ['a1', 'a2', 'a3', 'a4', 'a5'];
  const data = {
    프로필: profiles,
    일정: [ev('e1', '겨울 수련회', '2027-02-12')],
    항목: ids.map(id => todo(id, '할 일 ' + id, '', { 일정id: 'e1' })).concat([todo('c1', '체크', '', { 부모id: 'a1' })]),
  };
  const logs = ids.map(id => log(T('10:00:00'), 'p2', '더함', '항목', id));
  // 다른 때에 하나 더(따로 묶인다).
  logs.push(log(T('10:05:00'), 'p2', '더함', '항목', 'a1'));
  const n = L.notices(data, logs, 'me', '', '2026-12-01');
  assert.deepEqual(n.list.map(x => x.text), [
    '바다 님이 겨울 수련회에 할 일 "할 일 a1"을 더했어요',
    '바다 님이 겨울 수련회에 할 일 5개를 더했어요',
  ]);
});

test('notices: 행사와 할 일을 함께 더하면 하나, 일정 없는 할 일, 사안 섞임', () => {
  const data = {
    프로필: profiles,
    일정: [ev('e1', '겨울 수련회', '2027-02-12'), mt('m1', '리더회의', '2026-12-06')],
    항목: [todo('a1', '가', '', { 일정id: 'e1' }), todo('a2', '나', '', { 일정id: 'e1' }), todo('f1', '혼자 하는 일', ''),
      issue('i1', '예산', 'm1'), issue('i2', '장소', 'm1'), todo('a3', '다', '', { 일정id: 'm1' })],
  };
  const logs = [
    log(T('10:00:00'), 'p2', '더함', '일정', 'e1'), log(T('10:00:00'), 'p2', '더함', '항목', 'a1'), log(T('10:00:00'), 'p2', '더함', '항목', 'a2'),
    log(T('11:00:00'), 'p4', '더함', '항목', 'f1'),
    log(T('12:00:00'), 'p3', '더함', '항목', 'i1'), log(T('12:00:00'), 'p3', '더함', '항목', 'i2'), log(T('12:00:00'), 'p3', '더함', '항목', 'a3'),
    log(T('13:00:00'), 'p2', '더함', '일정', 'm1'),
  ];
  assert.deepEqual(L.notices(data, logs, 'me', '', '2026-12-01').list.map(x => x.text), [
    '바다 님이 회의 "리더회의"를 더했어요',
    '목사님이 리더회의에 사안 2개, 할 일 1개를 더했어요',
    '노을 님이 할 일 "혼자 하는 일"을 더했어요',
    '바다 님이 행사 "겨울 수련회"와 할 일 2개를 더했어요',
  ]);
});

test('notices: 회의록 더함·고침·지움, 회의와 회의록을 함께 더하면 하나', () => {
  const data = {
    프로필: profiles,
    일정: [mt('m1', '신리더회의', '2026-11-29'), mt('m2', '리더회의', '2026-11-22')],
    항목: [issue('i1', '예산', 'm1')],
    회의록: [{ 회의id: 'm1', 본문: '가', 지움: '' }],
  };
  const logs = [
    // 새 회의록을 쓰며 회의도 함께 만든 저장(사안도 함께 넣음).
    log(T('09:00:00'), 'me', '더함', '일정', 'm1'),
    log(T('10:00:00'), 'p2', '더함', '일정', 'm1', '신리더회의'),
    log(T('10:00:00'), 'p2', '더함', '회의록', 'm1', '신리더회의'),
    log(T('10:00:00'), 'p2', '더함', '항목', 'i1', '예산'),
    // 제목과 본문을 함께 고친 저장.
    log(T('11:00:00'), 'p4', '고침', '일정', 'm1', '신리더회의', '이름'),
    log(T('11:00:00'), 'p4', '고침', '회의록', 'm1', '신리더회의', '본문'),
    // 지운 회의록(회의는 남음).
    log(T('12:00:00'), 'p3', '지움', '회의록', 'm2', '리더회의'),
    // 회의만 고친 저장은 회의 알림.
    log(T('13:00:00'), 'p3', '고침', '일정', 'm2', '리더회의', '날짜'),
  ];
  assert.deepEqual(L.notices(data, logs, 'me', '', '2026-12-01').list.map(x => x.text), [
    '목사님이 "리더회의" 날짜를 11월 22일로 바꿨어요',
    '목사님이 11월 22일 리더회의 회의록을 지웠어요',
    '노을 님이 11월 29일 신리더회의 회의록을 수정했어요',
    '바다 님이 11월 29일 신리더회의 회의록을 올렸어요',
  ]);
});

test('notices: 지워진 줄은 기록의 이름으로, 일정 고침·지움', () => {
  const data = { 프로필: profiles, 일정: [ev('e1', '연말 시상식', '2026-12-27')], 항목: [] };
  const logs = [
    log(T('10:00:00'), 'p2', '지움', '항목', 'gone000001', '시상식 상품 사기'),
    log(T('11:00:00'), 'p2', '고침', '일정', 'e1', '연말 시상식', '장소'),
    log(T('12:00:00'), 'p2', '지움', '일정', 'gone000002', '성탄 합창'),
    log(T('13:00:00'), 'zz', '끝냄', '항목', 'gone000003', '답사'),
  ];
  assert.deepEqual(L.notices(data, logs, 'me', '', '2026-12-01').list.map(x => x.text), [
    '누군가가 "답사"를 완료했어요',
    '바다 님이 일정 "성탄 합창"을 지웠어요',
    '바다 님이 행사 "연말 시상식"을 수정했어요',
    '바다 님이 "시상식 상품 사기"를 지웠어요',
  ]);
});

test('notices: 디데이(7일 안)와 기한 지남은 기록 없이 오늘 셈한다', () => {
  const data = {
    프로필: profiles,
    일정: [ev('e1', '리더 인수인계', '2026-12-06'), ev('e2', '성탄 합창', '2026-12-09'), ev('e3', '연말 시상식', '2026-12-08'),
      ev('e4', '오늘 행사', '2026-12-01'), ev('e5', '지난 행사', '2026-11-29')],
    항목: [todo('t1', '1년 세부 일정 받아 오기', '2026-12-06', { 일정id: 'e1' }), todo('t2', '장부·물품 넘겨받기', '2026-12-06', { 일정id: 'e1' }),
      todo('t3', '행크크 남은 물건 정리', '2026-11-29'), todo('t4', '끝낸 지난 일', '2026-11-20', { 끝냄: '2026-11-21' })],
  };
  const n = L.notices(data, [], 'me', '', '2026-12-01');
  assert.deepEqual(n.list.map(x => [x.kind, x.text]), [
    ['dday', '오늘 행사가 오늘이에요'],
    ['dday', '리더 인수인계까지 5일 남았어요. 남은 할 일은 2개예요'],
    ['dday', '연말 시상식까지 7일 남았어요'],
    ['late', '"행크크 남은 물건 정리"가 기한을 2일 넘겼어요'],
  ]);
  assert.deepEqual(n.unread, { change: 0, dday: 4 });
  // 오늘 알림 창을 열었으면 읽음. 다음 날이면 다시 읽지 않음(날마다 하나).
  assert.equal(L.notices(data, [], 'me', T('08:00:00'), '2026-12-01').count, 0);
  assert.equal(L.notices(data, [], 'me', T('08:00:00'), '2026-12-02').unread.dday, 4);
});

test('soundFor: 바뀐 일만 notice, 디데이만 dday, 둘 다 dday, 없으면 null', () => {
  assert.equal(L.soundFor({ change: 2, dday: 0 }), 'notice');
  assert.equal(L.soundFor({ change: 0, dday: 1 }), 'dday');
  assert.equal(L.soundFor({ change: 3, dday: 1 }), 'dday');
  assert.equal(L.soundFor({ change: 0, dday: 0 }), null);
  // notices와 이어서.
  const data = { 프로필: profiles, 일정: [ev('e1', '리더 인수인계', '2026-12-06')], 항목: [todo('t1', '가', '', { 일정id: 'e1' })] };
  const logs = [log(T('10:00:00'), 'p2', '더함', '항목', 't1')];
  assert.equal(L.soundFor(L.notices(data, logs, 'me', T('11:00:00'), '2026-12-02').unread), 'dday');
  assert.equal(L.soundFor(L.notices({ ...data, 일정: [] }, logs, 'me', T('09:00:00'), '2026-12-01').unread), 'notice');
  assert.equal(L.soundFor(L.notices({ ...data, 일정: [] }, logs, 'me', T('11:00:00'), '2026-12-01').unread), null);
});

test('timeAgo: 방금·분·시간·어제·날짜', () => {
  const now = new Date(T('12:00:00'));
  assert.equal(L.timeAgo(T('11:59:30'), now), '방금');
  assert.equal(L.timeAgo(T('11:15:00'), now), '45분 전');
  assert.equal(L.timeAgo(T('09:00:00'), now), '3시간 전');
  assert.equal(L.timeAgo('2026-11-30T23:00:00+09:00', now), '어제');
  assert.equal(L.timeAgo('2026-11-28T10:00:00+09:00', now), '11월 28일');
  // 자정을 막 넘긴 때: 20분 전이 어제보다 먼저.
  assert.equal(L.timeAgo('2026-11-30T23:50:00+09:00', new Date(T('00:10:00'))), '20분 전');
  assert.equal(L.timeAgo('2026-11-30T21:00:00+09:00', new Date(T('00:10:00'))), '어제');
});

test('searchMinutes: 다섯 가지 날짜 꼴이 모두 같은 회의록을 찾는다', () => {
  const data = {
    일정: [mt('m1', '신리더회의', '2026-11-29'), mt('m2', '리더회의', '2026-12-06'), mt('m3', '수련회 회의', '2025-11-29'), mt('m4', '지운 회의', '2026-11-29', { 지움: 'x' })],
    회의록: [
      { 회의id: 'm1', 본문: '겨울 수련회 장소를 정했다.\n\n예산은 다음에.', 지움: '' },
      { 회의id: 'm2', 본문: '성탄 합창 파트 나누기', 지움: '' },
      { 회의id: 'm3', 본문: '작년 회의', 지움: '' },
      { 회의id: 'm4', 본문: '보이면 안 됨', 지움: '' },
    ],
  };
  const ids = q => L.searchMinutes(data, q).map(x => x.mt.id);
  for (const q of ['11/29', '11.29', '11월 29일', '1129', '261129']) assert.deepEqual(ids(q), ['m1', 'm3'].filter(id => q !== '261129' || id === 'm1'), q);
  assert.deepEqual(ids('261129'), ['m1']);
  assert.deepEqual(ids('2026-11-29'), ['m1']);
  assert.deepEqual(ids('12/06'), ['m2']);
  assert.deepEqual(ids(''), ['m2', 'm1', 'm3'], '찾는 말이 없으면 모두, 최근 순');
  assert.deepEqual(ids('겨울수련회'), ['m1'], '띄어쓰기를 가리지 않는다');
  assert.deepEqual(ids('리더 회의'), ['m2', 'm1']);
  assert.deepEqual(ids('수련회 12'), [], '글자 섞인 말은 숫자끼리 견주지 않는다');
  assert.deepEqual(ids('없는말'), []);
});

test('relatedMinutes: 본문에 행사 이름이 나오는 회의록', () => {
  const data = {
    일정: [mt('m1', '신리더회의', '2026-11-29'), mt('m2', '리더회의', '2026-12-06')],
    회의록: [{ 회의id: 'm1', 본문: '겨울수련회 장소', 지움: '' }, { 회의id: 'm2', 본문: '겨울 수련회 답사, 성탄 합창', 지움: '' }],
  };
  assert.deepEqual(L.relatedMinutes(data, '2027 겨울 수련회').map(x => x.mt.id), ['m2', 'm1']);
  assert.deepEqual(L.relatedMinutes(data, '성탄 합창').map(x => x.mt.id), ['m2']);
  assert.deepEqual(L.relatedMinutes(data, ''), []);
});

test('pickVerse: 같은 날 같은 값, 다음 날 다른 값, 해·윤일 넘어도', () => {
  assert.equal(L.pickVerse('2026-12-01', 32), L.pickVerse('2026-12-01', 32));
  for (const [a, b] of [['2026-12-01', '2026-12-02'], ['2026-12-31', '2027-01-01'], ['2028-02-28', '2028-02-29'], ['2028-02-29', '2028-03-01']]) {
    assert.notEqual(L.pickVerse(a, 32), L.pickVerse(b, 32), a);
  }
  for (let i = 0; i < 100; i++) {
    const v = L.pickVerse(L.addDays('2026-12-01', i), 32);
    assert.ok(v >= 0 && v < 32);
  }
  assert.equal(L.pickVerse('2026-12-01', 0), -1);
});

test('verseOf: 시트 줄 순서와 상관없이 번호 차례로 고르고, 없으면 null', () => {
  const rows = [3, 1, 2, 10].map(n => ({ 번호: String(n), 본문: '시험 구절 ' + n, 장절: '시험 ' + n + ':1' }));
  const a = L.verseOf({ 말씀: rows }, '2026-12-01'), b = L.verseOf({ 말씀: rows.slice().reverse() }, '2026-12-01');
  assert.deepEqual(a, b); // 줄 순서가 달라도 같은 구절
  assert.deepEqual(L.verseOf({ 말씀: rows }, '2026-12-01'), L.verseOf({ 말씀: rows }, '2026-12-01'));
  assert.notDeepEqual(L.verseOf({ 말씀: rows }, '2026-12-02'), a); // 다음 날은 다른 구절
  const seen = new Set(rows.map((_, i) => L.verseOf({ 말씀: rows }, L.addDays('2026-12-01', i)).text));
  assert.equal(seen.size, 4); // 4일에 4구절이 다 돈다(10은 2 뒤에 온다: 숫자 차례)
  assert.deepEqual(L.verseOf({ 말씀: [{ 번호: '1', 본문: '', 장절: 'x' }] }, '2026-12-01'), null); // 본문 빈 줄은 뺀다
  assert.equal(L.verseOf({ 말씀: [] }, '2026-12-01'), null);
  assert.equal(L.verseOf({}, '2026-12-01'), null);
  assert.equal(L.verseOf(null, '2026-12-01'), null);
});

// ── L5 (P7 추가·수정의 날짜 고르기) ──

test('addMonth·fmtMonth: 해를 넘는다', () => {
  assert.equal(L.addMonth('2026-12', 1), '2027-01');
  assert.equal(L.addMonth('2027-01', -1), '2026-12');
  assert.equal(L.addMonth('2026-12', 14), '2028-02');
  assert.equal(L.addMonth('2026-03', -15), '2024-12');
  assert.equal(L.fmtMonth('2027-02'), '2027년 2월');
});

test('monthCells: 월요일부터, 앞 빈칸은 null, 그달 날수만큼', () => {
  const dec = L.monthCells('2026-12'); // 2026-12-01은 화요일
  assert.equal(dec[0], null);
  assert.equal(dec[1], '2026-12-01');
  assert.equal(dec.length, 1 + 31);
  assert.equal(L.monthCells('2027-02')[0], '2027-02-01'); // 월요일로 시작하는 달은 빈칸 없음
  assert.equal(L.monthCells('2027-02').length, 28);
  assert.equal(L.monthCells('2028-02').length, 1 + 29); // 2028-02-01은 화요일, 윤년
  assert.equal(L.monthCells('2026-11').filter(x => x === null).length, 6); // 2026-11-01은 주일 → 맨 끝 칸
  // 칸 자리 % 7: 0 = 월요일 … 6 = 주일
  for (const ym of ['2026-11', '2026-12', '2027-01', '2027-02', '2027-08']) {
    L.monthCells(ym).forEach((d, i) => { if (d) assert.equal((L.weekdayOf(d) + 6) % 7, i % 7, d); });
  }
});

test('monthCells: 달력 탭(monthGrid)과 같은 날이 같은 자리', () => {
  for (const ym of ['2026-11', '2026-12', '2027-02', '2027-05']) {
    const [y, m] = ym.split('-').map(Number);
    const col = {};
    L.monthGrid({}, y, m, '2026-12-01').forEach(w => w.forEach((c, i) => { if (c.inMonth) col[c.ymd] = i; }));
    L.monthCells(ym).forEach((d, i) => { if (d) assert.equal(col[d], i % 7, d); });
  }
});

test('pickRange: 행사는 시작 → 기간(순서 알아서) → 새로, 하루짜리는 늘 새로', () => {
  const none = { a: '', b: '' };
  let d = L.pickRange(none, '2027-02-12', true);
  assert.deepEqual(d, { a: '2027-02-12', b: '' });
  assert.deepEqual(L.pickRange(d, '2027-02-12', true), d); // 같은 날 다시: 그대로
  d = L.pickRange(d, '2027-02-14', true);
  assert.deepEqual(d, { a: '2027-02-12', b: '2027-02-14' });
  assert.deepEqual(L.pickRange({ a: '2027-02-14', b: '' }, '2027-02-12', true), { a: '2027-02-12', b: '2027-02-14' }); // 앞날을 눌러도
  assert.deepEqual(L.pickRange(d, '2027-03-01', true), { a: '2027-03-01', b: '' }); // 셋째 누름은 새로
  assert.deepEqual(L.pickRange({ a: '2026-12-06', b: '' }, '2026-12-07', false), { a: '2026-12-07', b: '' });
});

test('pickLabel: 종류마다 요약 한 줄', () => {
  const T = '2026-12-01';
  assert.equal(L.pickLabel('행사', '2027-02-12', '2027-02-14', T), '2월 12일 (금) – 14일 (일) · 3일');
  assert.equal(L.pickLabel('행사', '2026-12-06', '', T), '12월 6일 (일) · 하루');
  assert.equal(L.pickLabel('행사', '2027-01-30', '2027-02-01', T), '1월 30일 (토) – 2월 1일 (월) · 3일');
  assert.equal(L.pickLabel('회의', '2026-12-06', '', T), '12월 6일 (일)');
  assert.equal(L.pickLabel('할일', '2026-12-03', '', T), '12월 3일 (목) · D-2');
  assert.equal(L.pickLabel('할일', '2026-11-29', '', T), '11월 29일 (일) · 2일 지남');
  assert.equal(L.pickLabel('할일', '2026-12-25', '', T), '12월 25일 (금)'); // 먼 기한은 날짜를 두 번 적지 않는다
  assert.equal(L.pickLabel('할일', '2026-12-01', '', T), '12월 1일 (화) · 오늘');
  assert.equal(L.pickLabel('회의', '', '', T), '');
});

// ── L6 (P8 시간 바퀴) ──

test('toHm·fromHm: 오전/오후·12시·10분 단위', () => {
  assert.equal(L.toHm(1, 2, 30), '14:30');
  assert.equal(L.toHm(0, 12, 0), '00:00'); // 오전 12시는 자정
  assert.equal(L.toHm(1, 12, 0), '12:00'); // 오후 12시는 낮 12시
  assert.equal(L.toHm(0, 9, 50), '09:50');
  assert.equal(L.toHm(1, 11, 50), '23:50');
  assert.deepEqual(L.fromHm('14:30'), { ap: 1, h: 2, m: 30 });
  assert.deepEqual(L.fromHm('00:00'), { ap: 0, h: 12, m: 0 });
  assert.deepEqual(L.fromHm('12:10'), { ap: 1, h: 12, m: 10 });
  assert.deepEqual(L.fromHm('09:45'), { ap: 0, h: 9, m: 40 }); // 시트에서 손으로 고친 값은 10분 단위로 내린다
  for (let H = 0; H < 24; H++) for (let M = 0; M < 60; M += 10) {
    const hm = String(H).padStart(2, '0') + ':' + String(M).padStart(2, '0'), w = L.fromHm(hm);
    assert.equal(L.toHm(w.ap, w.h, w.m), hm);
  }
  assert.equal(L.fmtTime(L.toHm(1, 2, 30)), '오후 2:30');
});

// ── L7 (P9 할 일의 일정 알약) ──

test('linkOptions: 예정된 행사·회의 가까운 순, 날짜 미정 회의는 끝, 지난 것은 지금 일정만', () => {
  const T = '2026-12-01';
  const s = (id, 종류, 이름, 날짜, 끝날 = '', 시간 = '', 지움 = '') => ({ id, 종류, 이름, 날짜, 끝날, 시간, 지움 });
  const data = { 일정: [
    s('e1', '행사', '겨울 수련회', '2027-02-12', '2027-02-14'), s('e2', '행사', '리더 인수인계', '2026-12-05'),
    s('e3', '행사', '지난 플리마켓', '2026-11-20'), s('e4', '행사', '이어지는 수련회', '2026-11-30', '2026-12-02'),
    s('m1', '회의', '리더회의', '2026-12-06', '', '13:30'), s('m2', '회의', '새가족 모임', ''), s('m3', '회의', '지난 회의', '2026-11-29'),
    s('e5', '행사', '지운 행사', '2026-12-10', '', '', '2026-12-01'),
  ], 항목: [] };
  assert.deepEqual(L.linkOptions(data, T).map(x => x.label), ['이어지는 수련회', '리더 인수인계', '리더회의 12월 6일', '겨울 수련회', '새가족 모임']);
  assert.deepEqual(L.linkOptions(data, T, 'e3').map(x => x.id), ['e3', 'e4', 'e2', 'm1', 'e1', 'm2']);
  assert.deepEqual(L.linkOptions(data, T, 'e5').map(x => x.id).includes('e5'), false); // 지운 일정은 넣지 않는다
});

// ── L8. 빠른 찾기 ──

test('searchAll: 띄어쓰기·대소문자 무시, 딸린 것 함께, 지운 것 빠짐, 완료·지난 것 포함, 날짜순', () => {
  const T = '2026-12-02';
  const s = (id, 종류, 이름, 날짜, x = {}) => Object.assign({ id, 종류, 이름, 날짜, 끝날: '', 시간: '', 장소: '', 지움: '' }, x);
  const it = (id, 종류, 내용, 일정id, 기한, x = {}) => Object.assign({ id, 종류, 내용, 일정id, 부모id: '', 기한, 맡은이: '', 끝냄: '', 메모: '', 지움: '' }, x);
  const data = {
    일정: [s('e1', '행사', '겨울 수련회', '2027-01-15', { 끝날: '2027-01-17' }), s('e0', '행사', '2025 겨울 수련회', '2025-01-10'),
      s('e2', '행사', '성탄 예배', '2026-12-25'), s('m1', '회의', '리더회의', '2026-11-29'), s('m2', '회의', '새가족 모임', ''),
      s('e9', '행사', '지운 겨울 수련회', '2027-01-01', { 지움: 'x' })],
    항목: [it('t1', '할일', '답사 날짜 확정', 'e1', '2026-12-10'), it('t2', '할일', '버스 예약', 'e1', '2026-11-20', { 끝냄: '2026-11-19' }),
      it('t3', '할일', '현수막', 'e1', ''), it('c1', '할일', '시안 고르기', '', '', { 부모id: 't3', 끝냄: '2026-11-30' }),
      it('t4', '할일', '작년 정산', 'e0', '2025-01-20'), it('t5', '할일', 'BBQ 고기 사기', '', ''),
      it('i1', '사안', '수련회 장소', 'm1', ''), it('t6', '할일', '지운 할 일', 'e1', '', { 지움: 'x' }), it('t9', '할일', '지운 행사의 일', 'e9', '')],
    회의록: [{ 회의id: 'm1', 본문: '겨울수련회 장소를 정했다. 버스는 두 대.', 지움: '' }],
  };
  const keys = q => L.searchAll(data, q, T).map(x => x.key);
  // 앞으로(늦은 날이 위: 행사 1/15 → 현수막 1/15 → 체크리스트 1/15 → 답사 12/10) → 지난(최근이 위) 묶음
  assert.deepEqual(keys('겨울수련회'), ['e1', 't3', 'c1', 't1', 'mnm1', 't2', 't4', 'e0']);
  assert.deepEqual(keys('  겨울 수련회 '), keys('겨울수련회'), '앞뒤·가운데 빈칸 무시');
  assert.deepEqual(keys('bbq'), ['t5'], '대소문자 무시');
  const r = L.searchAll(data, '겨울수련회', T);
  assert.equal(r.find(x => x.key === 't2').status.text, '완료', '완료한 할 일도 나온다');
  assert.equal(r.find(x => x.key === 'e0').status.text, '종료', '지난 행사도 나온다');
  assert.equal(r.find(x => x.key === 't1').hit, false, '딸린 할 일은 글이 안 맞아도 나온다');
  assert.equal(r.find(x => x.key === 'c1').kind, '할 일', '체크리스트 줄은 할 일로 묶는다');
  assert.equal(r.find(x => x.key === 'c1').sub, '2027년 1월 15일 (금) · 현수막', '체크리스트 줄의 날짜는 그 할 일의 일정 날짜');
  assert.ok(!keys('지운').length, '지운 일정·할 일과 지운 일정에 딸린 것은 빠진다');
  assert.deepEqual(r.map(x => x.when), ['up', 'up', 'up', 'up', 'past', 'past', 'past', 'past']);
  // 낱말 여럿은 모두 들어간 것(AND)
  assert.deepEqual(keys('버스 대'), ['mnm1']);
  assert.deepEqual(keys('버스 예약'), ['t2']);
  // 날짜 찾기: 회의 11/29와 그 회의록·사안
  assert.deepEqual(keys('11/29'), ['m1', 'mnm1', 'i1']);
  assert.deepEqual(keys('수련회 12'), [], '글자 섞인 말은 숫자끼리 견주지 않는다');
  // 날짜 없는 것은 맨 끝 묶음
  const n = L.searchAll(data, '모임', T);
  assert.deepEqual(n.map(x => [x.key, x.when]), [['m2', 'none']]);
  const mix = L.searchAll(data, '예', T).map(x => x.when);
  assert.deepEqual(mix, mix.slice().sort((a, b) => ['up', 'past', 'none'].indexOf(a) - ['up', 'past', 'none'].indexOf(b)));
  assert.deepEqual(L.searchAll(data, '   ', T), [], '빈 말은 빈 목록');
  // 진행 중인 여러 날 행사는 앞으로 묶음, "오늘"
  const on = L.searchAll(data, '겨울 수련회', '2027-01-16').find(x => x.key === 'e1');
  assert.deepEqual([on.when, on.status.text], ['up', '오늘']);
});

test('markParts · excerpt: 띄어쓰기 건너 굵게, 맞은 곳 토막', () => {
  assert.deepEqual(L.markParts('2027 겨울 수련회', ['겨울수련회']), [{ t: '2027 ', b: false }, { t: '겨울 수련회', b: true }]);
  assert.deepEqual(L.markParts('BBQ 고기', ['bbq']), [{ t: 'BBQ', b: true }, { t: ' 고기', b: false }]);
  assert.deepEqual(L.markParts('아무것', ['없음']), [{ t: '아무것', b: false }]);
  assert.equal(L.excerpt('가나다라마바사아자차카타파하 겨울수련회 장소', ['겨울수련회']), '…라마바사아자차카타파하 겨울수련회 장소');
  assert.equal(L.excerpt('짧은\n글', ['없음']), '짧은 글');
});

test('kindCounts · pickKind: 있는 종류만 칩, 고른 종류가 사라지면 전체', () => {
  const list = [{ kind: '행사' }, { kind: '할 일' }, { kind: '할 일' }, { kind: '회의록' }];
  assert.deepEqual(L.kindCounts(list), [{ kind: '전체', n: 4 }, { kind: '행사', n: 1 }, { kind: '할 일', n: 2 }, { kind: '회의록', n: 1 }]);
  assert.deepEqual(L.kindCounts([]), [{ kind: '전체', n: 0 }]);
  assert.deepEqual(L.pickKind(list, '할 일'), { kind: '할 일', list: [list[1], list[2]] });
  assert.deepEqual(L.pickKind(list, '전체'), { kind: '전체', list });
  assert.deepEqual(L.pickKind(list, '사안'), { kind: '전체', list }, '결과에 없는 종류는 전체로');
});

test('fmtRangeY: 오늘과 해가 다르면 해를 붙인다', () => {
  assert.equal(L.fmtRangeY('2027-02-12', '2027-02-14', '2026-12-02'), '2027년 2월 12일 (금) – 14일 (일)');
  assert.equal(L.fmtRangeY('2026-12-06', '', '2026-12-02'), '12월 6일 (일)');
  assert.equal(L.fmtRangeY('2026-12-30', '2027-01-01', '2026-12-02'), '12월 30일 (수) – 1월 1일 (금)');
});

test('pastMeetings: 오늘·지난 회의만 최근 순, 날짜 미정·지운 것·자기 자신 빼기', () => {
  const m = (id, 날짜, 시간 = '', 지움 = '') => ({ id, 종류: '회의', 이름: id, 날짜, 시간, 지움 });
  const data = { 일정: [m('a', '2026-11-15'), m('b', '2026-11-29', '10:00'), m('c', '2026-11-29', '13:30'), m('d', '2026-12-02'), m('e', '2026-12-06'), m('f', ''), m('g', '2026-11-01', '', 'x'),
    { id: 'h', 종류: '행사', 이름: '행사', 날짜: '2026-11-20' }] };
  assert.deepEqual(L.pastMeetings(data, '2026-12-02').map(r => r.id), ['d', 'c', 'b', 'a']);
  assert.deepEqual(L.pastMeetings(data, '2026-12-02', 'd').map(r => r.id), ['c', 'b', 'a']);
});

test('minuteSeq · minuteLink: 회의 날짜순 차례, 회의록 줄의 세 갈래', () => {
  const m = (id, 날짜, 시간 = '') => ({ id, 종류: '회의', 이름: id, 날짜, 시간, 지움: '' });
  const data = { 일정: [m('a', '2026-10-25'), m('b', '2026-11-29', '13:30'), m('c', '2026-11-29', '10:00'), m('d', '2026-12-02'), m('e', '2026-12-06'), m('f', ''), m('g', '2026-11-01')],
    항목: [], 회의록: [{ 회의id: 'b', 본문: 'ㄴ' }, { 회의id: 'a', 본문: 'ㄱ' }, { 회의id: 'c', 본문: 'ㄷ' }, { 회의id: 'g', 본문: '지운 것', 지움: 'x' }] };
  assert.deepEqual(L.minuteSeq(data).map(x => x.mt.id), ['a', 'c', 'b']);
  const k = id => { const r = L.minuteLink(data, id, '2026-12-02'); return r && r.kind + (r.mt ? ':' + r.mt.id : ''); };
  assert.equal(k('b'), 'view:b');
  assert.equal(k('d'), 'write', '오늘 회의, 회의록 없음');
  assert.equal(k('g'), 'write', '지운 회의록은 없는 것');
  assert.equal(k('e'), 'last:b', '아직 열리지 않은 회의는 가장 최근 회의록');
  assert.equal(k('f'), 'last:b', '날짜 미정도 아직 열리지 않은 회의');
  assert.equal(k('zz'), null);
  assert.equal(L.minuteLink({ 일정: [m('e', '2026-12-06')], 항목: [], 회의록: [] }, 'e', '2026-12-02'), null);
});

test('paras · firstLine · fmtFull: 회의록 본문과 날짜', () => {
  assert.deepEqual(L.paras('첫 문단\n둘째 줄\n\n  \n둘째 문단  \r\n\r\n셋째'), ['첫 문단\n둘째 줄', '둘째 문단', '셋째']);
  assert.deepEqual(L.paras(''), []);
  assert.equal(L.firstLine('\n  첫 줄이에요 \n둘째'), '첫 줄이에요');
  assert.equal(L.fmtFull('2026-11-29'), '2026년 11월 29일 (일)');
  assert.equal(L.fmtFull(''), '날짜 미정');
});

test('minuteMeeting: 같은 날·같은 이름이고 회의록이 없는 회의에만 붙인다', () => {
  const data = { 일정: [mt('a', '신리더회의', '2026-11-29'), mt('b', '리더회의', '2026-11-29'), mt('c', '리더회의', '2026-12-06'), mt('d', '기도 모임', '2026-12-06', { 지움: 'x' }), ev('e', '리더회의', '2026-12-13')],
    항목: [], 회의록: [{ 회의id: 'b', 본문: '있음', 지움: '' }, { 회의id: 'c', 본문: '지운 것', 지움: 'x' }] };
  assert.equal(L.minuteMeeting(data, '2026-11-29', '  신리더회의 '), 'a');
  assert.equal(L.minuteMeeting(data, '2026-11-29', '리더회의'), '', '회의록이 이미 있는 회의');
  assert.equal(L.minuteMeeting(data, '2026-12-06', '리더회의'), 'c', '지운 회의록은 없는 것');
  assert.equal(L.minuteMeeting(data, '2026-12-06', '기도 모임'), '', '지운 회의');
  assert.equal(L.minuteMeeting(data, '2026-12-13', '리더회의'), '', '행사는 아님');
  assert.equal(L.minuteMeeting(data, '2026-11-30', '신리더회의'), '', '날짜가 다름');
});

test('meetingDone · awaitingMinutes: 끝난 회의와 회의록을 기다리는 회의', () => {
  const data = { 일정: [mt('a', '오늘 회의', '2026-12-03'), mt('b', '지난 회의', '2026-11-29', { 시간: '13:30' }), mt('c', '더 지난 회의', '2026-11-15'), mt('d', '앞으로', '2026-12-06'), mt('e', '미정', ''),
    mt('f', '지운 회의', '2026-11-01', { 지움: 'x' }), ev('g', '행사', '2026-11-20'), mt('h', '회의록 지움', '2026-11-22')],
    항목: [], 회의록: [{ 회의id: 'b', 본문: '있음', 지움: '' }, { 회의id: 'h', 본문: '지운 것', 지움: 'x' }] };
  const t = '2026-12-03';
  assert.equal(L.meetingDone(data.일정[0], t), true, '오늘 회의는 끝난 회의');
  assert.equal(L.meetingDone(data.일정[3], t), false);
  assert.equal(L.meetingDone(data.일정[4], t), false, '날짜 미정은 아직');
  assert.deepEqual(L.awaitingMinutes(data, t).map(r => r.id), ['c', 'h', 'a']);
});
