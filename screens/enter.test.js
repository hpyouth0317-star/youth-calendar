'use strict';
// 처음 들어오기의 문구 셈 시험(설계서 7절 ⑬).
const test = require('node:test');
const assert = require('node:assert');
const { leftText, lockText, nameError } = require('./enter.js');

test('남은 횟수 둘째 줄', () => {
  assert.strictEqual(leftText(4), '');
  assert.strictEqual(leftText(3), '3번 더 틀리면 잠시 잠겨요');
  assert.strictEqual(leftText(2), '2번 더 틀리면 잠시 잠겨요');
  assert.strictEqual(leftText(1), '한 번 더 틀리면 잠겨요');
  assert.strictEqual(leftText(undefined), ''); // 없는 프로필: 남은 횟수 없음
});

test('잠김 문구: 남은 시간으로 단계를 가린다', () => {
  const now = new Date(2026, 11, 2, 15, 20).getTime(), M = 60000;
  assert.deepStrictEqual(lockText(now + 5 * M, now), ['5번 틀려서 잠겼어요', '5분 뒤에 다시 눌러 주세요']);
  assert.deepStrictEqual(lockText(now + 3 * M - 1000, now), ['5번 틀려서 잠겼어요', '3분 뒤에 다시 눌러 주세요']);
  assert.deepStrictEqual(lockText(now + 30 * 1000, now), ['5번 틀려서 잠겼어요', '곧 풀려요']);
  assert.deepStrictEqual(lockText(now + 30 * M, now), ['또 5번 틀려서 잠겼어요', '30분 뒤에 다시 눌러 주세요']);
  assert.deepStrictEqual(lockText(now + 120 * M, now), ['또 5번 틀려서 잠겼어요', '2시간 뒤에 다시 눌러 주세요']);
  assert.deepStrictEqual(lockText(now + 90 * M, now), ['또 5번 틀려서 잠겼어요', '1시간 30분 뒤에 다시 눌러 주세요']);
  assert.deepStrictEqual(lockText(now + 24 * 60 * M, now), ['여러 번 틀려서 하루 동안 잠겼어요', '내일 오후 3:20부터 누를 수 있어요. 급하면 관리자에게 알려 주세요']);
  const am = new Date(2026, 11, 2, 0, 5).getTime();
  assert.strictEqual(lockText(am + 10 * 60 * M, am)[1].slice(0, 11), '오늘 오전 10:05');
  assert.strictEqual(lockText(new Date(2026, 11, 3, 0, 5).getTime(), new Date(2026, 11, 2, 9, 0).getTime())[1].slice(0, 11), '내일 오전 12:05');
});

test('이름 검사: 보이지 않는 글자, 겹침', () => {
  assert.strictEqual(nameError('구름', ['하늘', '바다']), '');
  assert.strictEqual(nameError('하늘', ['하늘', '바다']), '같은 이름이 이미 있어요');
  assert.strictEqual(nameError('하​늘', []), '쓸 수 없는 글자가 들어 있어요');
  assert.strictEqual(nameError('ㅤ', []), '쓸 수 없는 글자가 들어 있어요');
});
