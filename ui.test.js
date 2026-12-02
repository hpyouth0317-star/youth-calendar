'use strict';
// ui.js의 손짓 셈 시험(시안 E-calm·M-home의 값).
const test = require('node:test');
const assert = require('node:assert');
const { Hand } = require('./ui.js');

test('고무줄: 처음엔 거의 따라오고, 멀리 끌수록 덜 따라온다', () => {
  assert.strictEqual(Hand.rubber(0), 0);
  assert.ok(Hand.rubber(10) > 5.4 && Hand.rubber(10) < 5.5);
  assert.ok(Hand.rubber(400) < 400 * 0.55 && Hand.rubber(400) > Hand.rubber(200));
  assert.ok(Hand.rubber(1e6) < 844); // 끝없이 끌어도 화면 높이를 넘지 않는다
});

test('속도: 최근 점들로 px/초를 잰다', () => {
  assert.strictEqual(Hand.speed([{ at: 100, t: 0 }, { at: 70, t: 100 }]), -300);
  assert.strictEqual(Hand.speed([{ at: 100, t: 5 }]), 0);
});

test('줄 밀기: 절반(-76) 넘게 갈 것 같으면 연다', () => {
  const opens = (x, v) => Hand.lands(x, v) < -76;
  assert.ok(!opens(-50, 0));    // 천천히 50px만 밀고 놓으면 닫힌다
  assert.ok(opens(-80, 0));     // 절반을 넘겨 놓으면 열린다
  assert.ok(opens(-30, -600));  // 짧아도 빠르게 튕기면 열린다
  assert.ok(!opens(-100, 600)); // 넘겼어도 오른쪽으로 튕기면 닫힌다
});

test('판 끌기: 240px 넘게 갈 것 같으면 닫는다', () => {
  const closes = (y, v) => Hand.lands(y, v) > 240;
  assert.ok(closes(250, 0));
  assert.ok(!closes(200, 0));
  assert.ok(closes(80, 2000)); // 빠르게 튕기면 짧아도 닫힌다
});
