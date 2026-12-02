'use strict';
// 서버 부르기와 자료 흐름(설계서 4·6·7절). 화면은 이 파일을 거쳐서만 서버와 말한다.
//   받아 둔 자료 먼저 → 새 자료로 바꾸기, 먼저 그리고 뒤따라 저장하기(실패하면 되돌림),
//   되돌리기 4초 뒤에 보내기, 화면을 떠날 때 바로 보내기, auth 답이면 기기 기억 지우기.

const Api = (() => {
  const UNDO_MS = 4000;   // 지운 뒤 "되돌리기"를 기다리는 동안(설계서 7절)
  const STALE_MS = 60000; // 앱으로 돌아왔을 때 이보다 오래됐으면 다시 받는다

  // 기억 저장소. 막힌 브라우저(사생활 보호 창 등)에서는 이번 창에서만 기억한다.
  const mem = {};
  const get = k => { try { return localStorage.getItem(k) ?? mem[k] ?? null; } catch (e) { return mem[k] ?? null; } };
  const set = (k, v) => { mem[k] = v; try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} };
  const read = k => { try { return JSON.parse(get(k)); } catch (e) { return null; } };

  // 링크 끝 #k=<배포 ID>를 읽어 적어 둔다. 주소 줄의 #k는 지우지 않는다(홈 화면에 추가할 때 함께 담기게).
  const m = /(?:^#|&)k=([A-Za-z0-9_-]{20,})/.exec(location.hash);
  if (m) set('yc.deploy', m[1]);

  const api = {
    data: null,      // { me, tabs } — 서버 load의 답. logic.js에는 data.tabs를 넘긴다
    onData: null,    // 자료가 바뀔 때마다 부른다(ui.js가 건다)
    onAuth: null,    // 서버가 기기 열쇠를 거절했을 때 부른다
    hasLink: () => !!get('yc.deploy'),
    device: () => { const d = read('yc.device'); return d && d.key ? d : null; },
    keep: r => set('yc.device', JSON.stringify({ id: r.id, key: r.key })), // enter·addProfile의 답을 적어 둔다
    store: { get, set }, // 화면 파일이 기기에 적어 둘 작은 값(yc.splashDay 등)
    call, start, refresh, save, saveLater, flush,
  };
  const emit = () => { if (api.onData) api.onData(api.data); };

  // 요청 하나. POST에 text/plain이라 브라우저가 미리 묻는 요청(프리플라이트)을 보내지 않는다.
  // 기기 열쇠가 있으면 늘 싣는다. 던지지 않고 { ok:false, error }로 돌려준다.
  // error는 설계서 6절의 이름이거나, 화면 쪽 이름 둘: 'nolink'(링크 없음) · 'net'(끊김·시간 넘김·답이 깨짐).
  async function call(body, opt = {}) {
    const deploy = get('yc.deploy'), dev = api.device();
    if (!deploy) return { ok: false, error: 'nolink' };
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 30000);
    let r;
    try {
      const res = await fetch('https://script.google.com/macros/s/' + deploy + '/exec', {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(dev ? Object.assign({ key: dev.key }, body) : body),
        signal: ctl.signal,
        keepalive: !!opt.keepalive, // 화면이 닫히는 중에도 끝까지 보낸다
      });
      r = JSON.parse(await res.text());
      if (!r || typeof r.ok !== 'boolean') throw new Error('답의 꼴이 아님');
    } catch (e) {
      r = { ok: false, error: 'net' };
    } finally {
      clearTimeout(timer);
    }
    // 서버가 잠금을 못 얻었으면 한 번 더 보낸다(설계서 6절 busy).
    if (r.error === 'busy' && !opt.again) return call(body, Object.assign({}, opt, { again: true }));
    // 열쇠를 실어 보냈는데 거절당했으면 기기 기억을 지우고 처음 들어오기로 보낸다.
    if (r.error === 'auth' && dev) { set('yc.device', null); if (api.onAuth) api.onAuth(); }
    return r;
  }

  // ── 받아 둔 자료 먼저, 새 자료로 바꾸기 ──
  let pending = 0;   // 아직 답을 못 받은 저장(4초 기다리는 것 포함)
  let edits = 0;     // 저장이 시작될 때마다 오른다. 받는 사이에 고친 것이 있는지 가리는 데 쓴다
  let stale = false; // 저장이 끝나면 다시 받아야 한다
  let loadedAt = 0;

  function start() {
    if (!api.device()) return;
    api.data = read('yc.cache');
    if (api.data) emit();
    return refresh();
  }

  async function refresh() {
    if (!api.device()) return;
    // 저장이 걸려 있을 때 받으면 방금 고친 것이 옛 자료로 덮인다. 저장이 끝난 뒤로 미룬다.
    if (pending) { stale = true; return; }
    const at = edits;
    const r = await call({ action: 'load' });
    if (!r.ok) return r;
    if (pending || at !== edits) { stale = true; settle(); return r; }
    api.data = { me: r.me, tabs: r.tabs };
    loadedAt = Date.now();
    set('yc.cache', JSON.stringify(api.data));
    emit();
    return r;
  }

  function settle() {
    if (pending) return;
    if (stale) { stale = false; refresh(); }
    else if (api.data) set('yc.cache', JSON.stringify(api.data));
  }

  // ── 먼저 그리고 뒤따라 저장하기 ──
  // tabs는 save 요청의 꼴 그대로: { 일정: [{ id, …보낼 칸 }], 항목: […], 회의록: [{ 회의id, … }] }.
  // 있는 줄은 보낸 칸만 덮고, 없는 id는 새 줄로 더한다. 돌려주는 함수를 부르면 고치기 전으로 돌아간다.
  function patch(tabs) {
    const undo = [];
    if (!api.data) return () => {};
    for (const tab of Object.keys(tabs)) {
      const idKey = tab === '회의록' ? '회의id' : 'id';
      const list = api.data.tabs[tab] || (api.data.tabs[tab] = []);
      for (const row of tabs[tab]) {
        const old = list.find(r => r[idKey] === row[idKey]);
        if (old) {
          const prev = {};
          for (const k of Object.keys(row)) prev[k] = old[k] ?? '';
          Object.assign(old, row);
          undo.push(() => Object.assign(old, prev));
        } else {
          const fresh = Object.assign({}, row);
          list.push(fresh);
          undo.push(() => { const i = list.indexOf(fresh); if (i >= 0) list.splice(i, 1); });
        }
      }
    }
    return () => { while (undo.length) undo.pop()(); };
  }

  const later = new Set(); // 4초를 기다리는 저장들

  function begin(tabs, delay) {
    const back = patch(tabs);
    let timer = 0, finish;
    const done = new Promise(res => { finish = res; });
    const end = r => { later.delete(job); pending--; settle(); finish(r); };
    const job = {
      async send(keepalive) {
        clearTimeout(timer);
        later.delete(job);
        const r = await call({ action: 'save', tabs }, { keepalive });
        if (!r.ok) { back(); emit(); }
        end(r);
      },
      undo() {
        if (!later.has(job)) return; // 이미 보냈으면 되돌릴 수 없다
        clearTimeout(timer);
        back(); emit();
        end({ ok: true, undone: true });
      },
    };
    edits++; pending++;
    emit();
    if (delay) { later.add(job); timer = setTimeout(() => job.send(), delay); }
    else job.send();
    return { done, undo: job.undo };
  }

  // 바로 보낸다. 답({ ok, error, … })을 약속으로 돌려준다. 실패하면 화면은 이미 되돌려져 있다.
  function save(tabs) { return begin(tabs).done; }
  // 화면은 바로 바꾸고 4초 뒤에 보낸다. { undo, done }: undo()를 부르면 서버에 아무것도 가지 않는다.
  function saveLater(tabs) { return begin(tabs, UNDO_MS); }
  // 기다리던 저장을 지금 보낸다. 화면을 옮기거나 앱을 떠날 때 부른다.
  function flush(keepalive) { for (const job of Array.from(later)) job.send(keepalive); }

  addEventListener('pagehide', () => flush(true));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flush(true);
    else if (Date.now() - loadedAt > STALE_MS) refresh();
  });

  return api;
})();

// Node 시험에서만 쓰인다. 브라우저에서는 <script>로 읽어 전역 Api가 된다.
if (typeof module !== 'undefined') module.exports = Api;
