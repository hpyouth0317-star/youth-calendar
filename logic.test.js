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
