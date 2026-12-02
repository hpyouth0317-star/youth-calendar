'use strict';
// api.js의 자료 흐름 시험. 브라우저의 것(localStorage, fetch 등)은 흉내로 갈아 끼운다.
const test = require('node:test');
const assert = require('node:assert');

const store = {};
const sent = [];       // 서버로 간 요청 본문
let answer = () => ({ ok: true }); // 서버 답을 정하는 흉내
const stub = (k, v) => Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
stub('localStorage', {
  getItem: k => (k in store ? store[k] : null),
  setItem: (k, v) => { store[k] = String(v); },
  removeItem: k => { delete store[k]; },
});
stub('location', { hash: '#k=' + 'x'.repeat(24) });
stub('addEventListener', () => {});
stub('document', { visibilityState: 'visible', addEventListener() {} });
stub('fetch', async (url, init) => {
  const body = JSON.parse(init.body);
  sent.push(body);
  return { text: async () => JSON.stringify(answer(body)) };
});

const Api = require('./api.js');
const rows = () => ({ 일정: [], 항목: [{ id: 'aaaaaaaaaa', 종류: '할일', 이름: '노을 맞이', 끝냄: '' }], 회의록: [] });
const reset = () => {
  sent.length = 0;
  answer = () => ({ ok: true });
  Api.keep({ id: 'p1', key: 'k1' });
  Api.data = { me: 'p1', tabs: rows() };
};
const item = () => Api.data.tabs.항목.find(r => r.id === 'aaaaaaaaaa');

test('링크의 #k를 적어 두고, 요청마다 기기 열쇠를 싣는다', async () => {
  reset();
  assert.strictEqual(store['yc.deploy'], 'x'.repeat(24));
  await Api.call({ action: 'load' });
  assert.deepStrictEqual(sent[0], { key: 'k1', action: 'load' });
});

test('save: 화면은 바로 바뀌고, 실패하면 되돌아간다', async () => {
  reset();
  answer = () => ({ ok: false, error: 'invalid' });
  const p = Api.save({ 항목: [{ id: 'aaaaaaaaaa', 끝냄: '2026-12-02' }, { id: 'bbbbbbbbbb', 종류: '할일', 이름: '새벽 모임' }] });
  assert.strictEqual(item().끝냄, '2026-12-02');
  assert.strictEqual(Api.data.tabs.항목.length, 2);
  assert.strictEqual((await p).error, 'invalid');
  assert.strictEqual(item().끝냄, '');
  assert.strictEqual(Api.data.tabs.항목.length, 1);
});

test('save: 성공하면 고친 것이 남고 받아 둔 자료에도 적힌다', async () => {
  reset();
  assert.ok((await Api.save({ 항목: [{ id: 'aaaaaaaaaa', 끝냄: '2026-12-02' }] })).ok);
  assert.strictEqual(item().끝냄, '2026-12-02');
  assert.strictEqual(JSON.parse(store['yc.cache']).tabs.항목[0].끝냄, '2026-12-02');
});

test('saveLater: 되돌리면 서버에 아무것도 가지 않는다', async () => {
  reset();
  const job = Api.saveLater({ 항목: [{ id: 'aaaaaaaaaa', 지움: '2026-12-02' }] });
  assert.strictEqual(item().지움, '2026-12-02');
  job.undo();
  assert.strictEqual(item().지움, '');
  assert.ok((await job.done).undone);
  Api.flush();
  assert.strictEqual(sent.length, 0);
});

test('saveLater: 화면을 떠나면(flush) 기다리지 않고 보낸다', async () => {
  reset();
  const job = Api.saveLater({ 항목: [{ id: 'aaaaaaaaaa', 지움: '2026-12-02' }] });
  Api.flush(true);
  assert.ok((await job.done).ok);
  assert.strictEqual(sent[0].action, 'save');
  job.undo(); // 이미 보낸 뒤에는 되돌려지지 않는다
  assert.strictEqual(item().지움, '2026-12-02');
});

test('저장이 걸려 있는 동안 받은 자료는 고친 것을 덮지 않는다', async () => {
  reset();
  answer = b => (b.action === 'load' ? { ok: true, me: 'p1', tabs: rows() } : { ok: true });
  const job = Api.saveLater({ 항목: [{ id: 'aaaaaaaaaa', 끝냄: '2026-12-02' }] });
  await Api.refresh();
  assert.strictEqual(item().끝냄, '2026-12-02');
  assert.strictEqual(sent.length, 0); // 받기는 저장이 끝난 뒤로 미뤄진다
  Api.flush();
  await job.done;
});

test('auth 답이면 기기 기억을 지우고 알린다', async () => {
  reset();
  let told = 0;
  Api.onAuth = () => { told++; };
  answer = () => ({ ok: false, error: 'auth' });
  await Api.call({ action: 'load' });
  assert.strictEqual(Api.device(), null);
  assert.strictEqual(told, 1);
  Api.onAuth = null;
});

test('busy 답이면 한 번만 더 보낸다', async () => {
  reset();
  answer = () => ({ ok: false, error: 'busy' });
  assert.strictEqual((await Api.call({ action: 'load' })).error, 'busy');
  assert.strictEqual(sent.length, 2);
});
