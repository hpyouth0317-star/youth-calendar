'use strict';
// 화면 바꾸기와 탭 바(설계서 7·8·14절), 여러 화면이 함께 쓰는 부품(P2).
// 화면 파일(screens/*.js)은 이 뒤에 읽히고, Ui.screen(이름, { show, render, fab })으로 제 화면을 건다.

// 손짓 셈(시안 값 그대로). 화면 없이 시험하려고 Ui 밖에 둔다.
const Hand = {
  // 끝에서 고무줄처럼 버틴다: x만큼 끌면 이만큼만 따라온다
  rubber: x => (x * 844 * 0.55) / (844 + 0.55 * x),
  // 놓은 자리와 속도(px/초)로 멈출 자리를 짐작한다(감속 0.99)
  lands: (x, v) => x + (v / 1000) * 0.99 / (1 - 0.99),
  // 최근 몇 점([{ at: 자리, t: 시각 }])으로 잰 속도(px/초)
  speed: h => { const a = h[0], b = h[h.length - 1]; return b.t - a.t > 0 ? (b.at - a.at) / (b.t - a.t) * 1000 : 0; },
};

const Ui = typeof document === 'undefined' ? null : (() => {
  const TABS = ['home', 'calendar', 'events', 'meetings'];
  const $ = id => document.getElementById(id);
  const bar = $('tabbar'), fab = $('fab'), toastEl = $('toast'), home = document.querySelector('.home'), root = home.parentNode;
  // 아이폰·아이패드(-webkit-touch-callout은 그 WebKit만 안다): 글자 칸을 누를 때 확대하지 않게 한다.
  // iOS는 칸 글자가 화면에서 16px보다 작게 보이면 확대하고 저절로 돌아오지 않는다. 0.8배에서는 17px 칸도 13.6px로 보인다.
  // iOS는 maximum-scale이 있어도 손가락 확대는 막지 않는다. 안드로이드 크롬은 막으므로 애플 기기에만 단다.
  if (CSS.supports('-webkit-touch-callout', 'none')) document.querySelector('meta[name="viewport"]').content += ', maximum-scale=0.84';
  const screens = {}; // 이름 → { show(params): 화면에 들어올 때, render(data): 자료가 바뀔 때, fab(): + 단추 }
  let cur = '';       // 지금 보이는 화면 이름

  function screen(name, def) { screens[name] = def; }

  const el = name => document.querySelector('[data-screen="' + name + '"]');

  // 기록 한 칸({ screen, params })대로 화면을 보인다. 기기 열쇠가 없으면 어디서든 처음 들어오기로 돌린다.
  function show(st) {
    const want = st && st.screen;
    const name = !Api.device() ? 'enter' : want && want !== 'enter' && el(want) ? want : 'home';
    layers.length = 0; // 화면이 바뀌며 닫히는 창은 쌓아 둔 기록 칸을 걷지 않는다(옮긴 기록을 되돌리지 않게)
    while (opened.length) close(opened[opened.length - 1]);
    undetail();
    shut(openRow);
    hideToast();
    for (const s of document.querySelectorAll('[data-screen]')) s.hidden = s.dataset.screen !== name;
    bar.hidden = !TABS.includes(name);
    toastEl.classList.toggle('low', bar.hidden);
    cur = name;
    if (!bar.hidden) markTab(name);
    const def = screens[name];
    fab.hidden = !(def && def.fab);
    if (def && def.show) def.show(want === name && st.params || {});
    render();
  }

  // 화면을 옮긴다. 주소는 그대로 두고 기록만 쌓아, 휴대폰의 뒤로 가기가 되게 한다.
  // replace가 참이면 지금 칸을 바꿔 쓴다(들어온 뒤 뒤로 가도 들어오기 화면이 다시 나오지 않게).
  function go(name, params, replace) {
    Api.flush(); // 되돌리기를 기다리던 저장은 화면을 떠날 때 보낸다
    const st = { screen: name, params: params || null };
    history[replace ? 'replaceState' : 'pushState'](st, '');
    show(st);
  }
  // 뒤로 가기로 닫는 창(빠른 찾기·상세). stack(닫기)이 기록 한 칸을 쌓고, 뒤로 가기를 누르면 화면은 그대로 두고 맨 위 닫기만 부른다.
  // 다른 길(Esc·닫기·결과 누름)로 닫으면 unstack(그다음 할 일)이 그 칸을 걷고, 걷힌 뒤에 할 일을 부른다(이어서 go를 불러도 기록이 꼬이지 않게).
  // 상세 위에 상세(행사 상세 → 관련 회의록)가 겹칠 수 있어 칸은 쌓아 둔다
  // 뒤로 가기로 닫는 동안(popping)에는 닫힌 창의 unstack이 아래 창의 칸까지 걷지 않게 한다
  const layers = [];
  let eat = null, popping = false;
  addEventListener('popstate', e => {
    if (eat) { const f = eat; eat = null; return f(); }
    if (layers.length) { const f = layers.pop(); popping = true; try { f(); } finally { popping = false; } return; }
    Api.flush();
    show(e.state);
  });
  function stack(close) { history.pushState(history.state, ''); layers.push(close); }
  function unstack(then) {
    if (popping || !layers.length) return then && then();
    layers.pop();
    eat = then || (() => {});
    history.back();
  }

  // 자료가 바뀔 때: 지금 화면을 그리고, 어느 화면에서나 따라 바뀌어야 하는 것(종의 붉은 점 등, watch로 건다)도 고친다.
  const watchers = [];
  function render() {
    if (!Api.data) return;
    const def = screens[cur];
    if (def && def.render) def.render(Api.data);
    for (const f of watchers) f(Api.data);
  }

  // ── 탭 바 ──
  // 알약의 자리는 CSS가 --i 하나로 셈한다. 왼쪽으로 갈 때는 .l로 앞서 가는 가장자리를 뒤집는다.
  function markTab(name) {
    const i = TABS.indexOf(name);
    bar.classList.toggle('l', i < (+bar.style.getPropertyValue('--i') || 0));
    bar.style.setProperty('--i', i);
    for (const t of bar.querySelectorAll('.tab')) {
      const on = t.dataset.tab === name;
      t.classList.toggle('on', on);
      on ? t.setAttribute('aria-current', 'page') : t.removeAttribute('aria-current');
    }
  }

  // 누르는 순간 알약이 움직이기 시작하고, 손을 떼면(click) 화면이 바뀐다.
  let pressed = false;
  const back = () => { if (pressed) { pressed = false; markTab(cur); } };
  bar.addEventListener('pointerdown', e => {
    const t = e.target.closest('.tab');
    if (!t || e.button) return;
    pressed = true;
    markTab(t.dataset.tab);
  });
  bar.addEventListener('click', e => {
    const t = e.target.closest('.tab');
    if (!t) return;
    pressed = false;
    if (t.dataset.tab !== cur) go(t.dataset.tab);
  });
  // 누른 채 밖으로 끌고 나가 놓았거나 손짓이 끊겼으면 고른 것이 아니다. 알약을 제자리로 돌린다.
  // click은 pointerup 바로 뒤에 오므로, 잠깐 기다려도 오지 않으면 고르지 않은 것으로 본다.
  addEventListener('pointerup', () => { if (pressed) setTimeout(back, 350); });
  bar.addEventListener('pointercancel', back);

  // ── 짧은 진동 ── 모든 진동은 여기로만 부른다. "소리 켜기"와 상관없이 늘 울린다(설계서 7절).
  function buzz(ms) { try { if (navigator.vibrate) navigator.vibrate(ms || 8); } catch (e) {} }

  // ── 효과음 ── notice · dday · delete 셋(sounds/*.mp3). 프로필 창의 "소리 켜기"(yc.sound = '1')가 켜졌을 때만 난다. 처음엔 꺼짐.
  // 브라우저는 첫 누름 뒤에만 소리를 허락한다. 그래서 파일은 첫 누름에서 받기 시작하고(첫 화면을 늦추지 않게),
  // 그 누름 안에서 소리 없이 한 번씩 틀어 길을 열어 둔다(아이폰은 소리마다 따로 열어야 한다). 틀기가 막혀도 오류는 삼킨다.
  const SOUNDS = ['notice', 'dday', 'delete'];
  let clips = null, unlocked = false;
  const soundOn = () => Api.store.get('yc.sound') === '1';
  const clipsLoad = () => clips || (clips = Object.fromEntries(SOUNDS.map(n => { const a = new Audio('sounds/' + n + '.mp3'); a.preload = 'auto'; return [n, a]; })));
  function sound(name) {
    if (!soundOn() || !clips) return; // clips가 없다 = 아직 한 번도 누르지 않았다(받지도 않고 틀지도 않는다)
    try {
      const a = clips[name];
      a.muted = false; a.currentTime = 0;
      const p = a.play();
      if (p && p.catch) p.catch(() => {});
    } catch (e) {}
  }
  // 모두 열리면 귀 기울이기를 그만둔다. 막히면(첫 누름이 허락 대상이 아니면) 다음 누름에서 다시. busy: 한 번의 누름이 낳는 여러 이벤트에서 겹쳐 틀지 않게.
  const UNLOCK = ['pointerdown', 'pointerup', 'keydown', 'click'];
  let busy = false;
  function unlock() {
    if (busy || unlocked) return;
    busy = true;
    try {
      Promise.all(Object.values(clipsLoad()).map(a => { a.muted = true; return a.play().then(() => { if (a.muted) { a.pause(); a.currentTime = 0; a.muted = false; } }); }))
        .then(() => { unlocked = true; for (const t of UNLOCK) removeEventListener(t, unlock, true); }, () => { busy = false; });
    } catch (e) { busy = false; }
  }
  for (const t of UNLOCK) addEventListener(t, unlock, true);

  // ── + 단추 ── 화면 정의에 fab()이 있으면 보인다. 알림이 떠 있거나 밀어서 연 줄이 있으면 숨는다.
  const fabSync = () => fab.classList.toggle('hide', toastEl.classList.contains('on') || !!openRow);
  fab.addEventListener('click', () => { const d = screens[cur]; if (d && d.fab) d.fab(); });

  // ── 알림 ── toast(글, 단추 글, 단추를 누르면 할 일, 보이는 시간 ms). ms가 0이면 닫을 때까지 둔다.
  let toastT = 0, toastAct = null;
  const toastBtn = toastEl.lastElementChild;
  function toast(text, btn, act, ms) {
    toastEl.classList.add('on'); // 보이게 한 뒤에 글을 바꿔야 읽어 주는 기능이 알아챈다
    toastEl.firstElementChild.textContent = text;
    toastBtn.hidden = !btn;
    toastBtn.textContent = btn || '';
    toastAct = act || null;
    fabSync();
    clearTimeout(toastT);
    if (ms !== 0) toastT = setTimeout(hideToast, ms || 4000);
  }
  function hideToast() { clearTimeout(toastT); toastEl.classList.remove('on'); fabSync(); }
  toastBtn.addEventListener('click', () => { const a = toastAct; hideToast(); if (a) a(); });

  // 저장 실패. 바로 바꾼 것은 api.js가 이미 되돌렸다. 알리고 다시 할 길을 준다.
  const failed = retry => toast('저장하지 못했어요', retry && '다시 하기', retry, 6000);
  // 지우기. 화면은 바로 바뀌고, 서버에는 4초 뒤에 간다. 그 안에 "되돌리기"를 누르면 아무것도 가지 않는다.
  // text를 주면 알림 글을 바꾼다(회의록 지우기 · 사안을 할 일로 만들기처럼 4초 되돌리기가 같은 일)
  function removed(name, tabs, text, quiet) {
    buzz();
    if (!quiet) sound('delete'); // 소리 없는 쪽: 사안을 할 일로 만들기(지운 것이 아니다)
    const job = Api.saveLater(tabs);
    toast(text || '"' + name + '" 지웠어요', '되돌리기', job.undo);
    job.done.then(r => { if (!r.ok) failed(() => removed(name, tabs, text, quiet)); });
  }

  // ── 끝냄 동그라미 ── 누르면 바로 켜지고(진동), flip(켜짐)을 부른다. 같은 줄의 제목(.tt)에 줄이 그어진다.
  function chk(label, on, flip) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chk';
    b.innerHTML = '<span class="fill"></span><svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true"><path class="mark" d="M2.5 7.4l3 3 6-6.4" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    b.setAttribute('aria-label', label);
    tick(b, on);
    b.addEventListener('click', () => { const v = b.getAttribute('aria-pressed') !== 'true'; buzz(); tick(b, v); flip(v); });
    return b;
  }
  function tick(b, on) {
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', on);
    const row = b.closest('.front, li');
    const t = row && row.querySelector('.tt');
    if (t) t.classList.toggle('on', on);
  }

  // ── 밀어서 수정·지우기 ── swRow(이름, 수정할 일, 지울 일)는 <li class="sw">를 돌려준다. 앞면은 li.querySelector('.front').
  // 손가락을 1:1로 따라오고, 끝에서 버티고, 놓는 속도까지 보아 열지 닫을지 정한다. 열린 줄은 하나뿐이다.
  // 640 위(마우스·태블릿)는 밀기 대신 줄 끝 "···"(.rmore, 44px)가 같은 단추를 작은 떠 있는 창(#rm)에 띄운다(M-wide). 폰은 "···"를 숨긴다.
  // 단추 폭이 다른 줄(회의 상세의 사안: 할 일로 만들기 104 + 지우기 76)은 li._open에 열린 폭을 적는다
  const OPEN = 152; // 단추 둘(76px씩)
  const width = sw => sw._open || OPEN;
  let openRow = null, rd = null, eatUntil = 0;
  function slide(sw, x) {
    sw._x = x;
    sw.firstElementChild.style.clipPath = x < 0 ? 'inset(0 0 0 calc(100% - ' + (-x).toFixed(1) + 'px))' : '';
  }
  function shut(sw) {
    if (!sw) return;
    slide(sw, 0);
    if (openRow === sw) openRow = null;
    fabSync();
  }
  function swRow(name, edit, del) {
    const li = document.createElement('li');
    li.className = 'sw';
    li.innerHTML = '<div class="acts"><button type="button" class="act edit">수정</button><button type="button" class="act del">지우기</button></div><div class="front"></div>'
      + '<button type="button" class="rmore" aria-haspopup="dialog" aria-expanded="false"><svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5.5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="18.5" cy="12" r="1.7"/></svg></button>';
    const [e, d] = li.firstElementChild.children, m = li.lastChild;
    e.setAttribute('aria-label', name + ' 수정');
    d.setAttribute('aria-label', name + ' 지우기');
    m.setAttribute('aria-label', name + ' 더 보기');
    // 화면은 그린 뒤에 지우기 이름표("… 지우기")를 단다. "···" 이름표("… 더 보기")도 따라 고친다
    new MutationObserver(() => m.setAttribute('aria-label', d.getAttribute('aria-label').replace(/ 지우기$/, '') + ' 더 보기')).observe(d, { attributeFilter: ['aria-label'] });
    m.addEventListener('click', () => menu(li, m));
    // 누른 뒤에는 초점을 풀어 줄이 열린 채 남지 않게 한다
    e.addEventListener('click', () => { e.blur(); shut(li); edit(); });
    d.addEventListener('click', () => { d.blur(); shut(li); del(); });
    return li;
  }

  // ── 판과 확인 창 ── open(판, 닫힐 때 할 일)·close(판, 값). .sheet는 끌어 닫는 아래 판, .as는 확인 창 같은 아래 판,
  // .notif는 종·프로필 단추 아래로 떨어지는 떠 있는 창(pop으로 연다. 덮개는 옅은 #catch).
  // 열면 초점이 안으로 가고(data-first가 있으면 그것), 뒤 화면은 inert로 막는다. 닫으면 연 단추로 초점이 돌아온다.
  const scrim = $('scrim'), scrim2 = $('scrim2'), catchEl = $('catch');
  const cover = p => p.classList.contains('notif') ? catchEl : scrim2; // .sheet가 아닌 판의 덮개
  const opened = []; // 열린 판, 맨 위가 마지막
  // 끌어 내린 거리 y에 따라 뒤 화면을 물린다. null이면 제자리. 물러난 동안 화면 밑(.e-root.sunk)에 --under가 드러난다.
  // 어둡게 하기는 --dim(검은 덮개 .home::after의 opacity = 1 - 밝기)로 한다.
  function pose(y) {
    const s = home.style;
    root.classList.toggle('sunk', y !== null);
    if (y === null) { s.transform = s.borderRadius = scrim.style.opacity = scrim.style.pointerEvents = ''; s.removeProperty('--dim'); return; }
    const p = Math.min(Math.max(y, 0) / 700, 1), k = 0.92 + 0.08 * p;
    s.transform = 'scale(' + k.toFixed(4) + ') translateY(' + (12 * (1 - p)).toFixed(1) + 'px)';
    s.setProperty('--dim', (1 - k).toFixed(3));
    s.borderRadius = '28px';
    scrim.style.opacity = (0.28 * (1 - p)).toFixed(3);
    scrim.style.pointerEvents = 'auto';
  }
  function open(p, onClose) {
    if (opened.includes(p)) return;
    p._back = document.activeElement;
    p._onClose = onClose;
    opened.push(p);
    p.classList.add('on');
    if (p.classList.contains('sheet')) pose(0); else cover(p).classList.add('on');
    lock();
    first(p).focus({ preventScroll: true });
  }
  // 판 안 첫 초점 자리: data-first, 없으면 처음 보이는 단추·칸(너비에 따라 숨는 단추는 건너뛴다)
  const shown = e => e.getClientRects().length > 0;
  const first = p => [...p.querySelectorAll('[data-first]')].find(shown) || [...p.querySelectorAll('button, [href], input, textarea')].find(shown) || p;
  // 판이 떠 있으면 뒤 화면과 900 위 오른쪽 상세 창(.home 밖에 있다)을 막는다. 키보드 초점이 판 밖으로 새지 않게
  const HS = document.querySelectorAll('.hs');
  function lock() {
    const b = opened.length > 0;
    home.inert = b;
    for (const h of HS) h.inert = b && !opened.includes(h);
  }
  function close(p, value) {
    if (p === pane) { undetail(); render(); if (pane) cut(p, pane); return; } // 홈은 render에서 빈 상세 창에 행사 판을 다시 띄운다(900 위는 늘 펼침)
    const i = opened.indexOf(p);
    if (i < 0) return;
    opened.splice(i, 1);
    p.classList.remove('on', 'drag');
    p.style.transform = '';
    if (p.classList.contains('sheet')) pose(null);
    for (const c of [scrim2, catchEl]) if (!opened.some(o => !o.classList.contains('sheet') && cover(o) === c)) c.classList.remove('on');
    lock();
    if (p._back && p._back.focus) p._back.focus({ preventScroll: true });
    if (p._onClose) p._onClose(value);
  }
  const top = () => opened[opened.length - 1];
  // Esc: 맨 위 판을 닫는다. 판이 없고 초점이 900 위 상세 창 안이면 연 상세는 닫고, 홈의 행사 판(늘 펼침)은 두고 초점만 연 곳으로 돌린다
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (opened.length) return close(top());
    if (!pane || !pane.contains(document.activeElement)) return;
    if (pane._again) close(pane);
    else if (pane._back && pane._back.isConnected) pane._back.focus({ preventScroll: true });
  });
  scrim.addEventListener('click', () => close(top()));
  scrim2.addEventListener('click', () => close(top()));
  catchEl.addEventListener('click', () => close(top()));

  // 떠 있는 창을 단추 b 아래(6px)에 연다. 폰은 좌우를 CSS가 정하고, 640 위는 단추 오른쪽 끝에 맞춘다(--x).
  // 스프링으로 커지는 중심은 단추 가운데 바로 위.
  function pop(p, b, onClose) {
    p._from = b;
    place(p);
    b.setAttribute('aria-expanded', 'true');
    open(p, v => { p._from = null; b.setAttribute('aria-expanded', 'false'); if (onClose) onClose(v); });
  }
  // 줄 메뉴(#rm)는 아래로 넘치면 단추 위(6px)로 연다
  function place(p) {
    const r = p._from.getBoundingClientRect(), h = p.offsetHeight, up = p === rm && r.bottom + 6 + h > root.clientHeight - 12;
    p.style.setProperty('--top', (up ? r.top - 6 - h : r.bottom + 6) + 'px');
    p.style.setProperty('--x', root.clientWidth - r.right + 'px');
    p.style.transformOrigin = (r.left + r.width / 2 - p.offsetLeft).toFixed(1) + 'px ' + (up ? h + 12 : -12) + 'px';
  }
  // 줄 끝 "···" 메뉴: 그 줄의 단추(.act: 수정·지우기, 회의 상세 사안은 할 일로 만들기·지우기)를 같은 글·이름표로 옮겨 단다.
  // 고르면 창을 닫고(초점은 "···"로 돌아온다) 그 단추를 누른다. 지워서 줄이 접히면 초점은 이웃 줄의 "···"로
  const rm = $('rm');
  function menu(li, b) {
    const box = rm.firstElementChild;
    box.textContent = '';
    for (const a of li.querySelectorAll('.act')) {
      const x = document.createElement('button');
      x.type = 'button';
      x.className = 'prow' + (a.classList.contains('del') ? ' warn' : '');
      x.textContent = a.textContent;
      x.setAttribute('aria-label', a.getAttribute('aria-label'));
      x.addEventListener('click', () => close(rm, () => {
        a.click();
        const to = [li.nextElementSibling, li.previousElementSibling].find(n => n && !n.classList.contains('gone') && n.querySelector('.rmore'));
        if (li.classList.contains('gone') && to) to.querySelector('.rmore').focus({ preventScroll: true });
      }));
      box.append(x);
    }
    rm.setAttribute('aria-label', b.getAttribute('aria-label'));
    pop(rm, b, v => { if (typeof v === 'function') v(); });
  }
  // 창 너비가 바뀌면 떠 있는 창을 단추 아래로 다시 붙인다. 상세 창이 펼쳐지며 본문이 줄어드는 움직임(560ms)이 끝난 뒤에 한 번 더
  let placeT = 0;
  const replace = () => { for (const p of opened) if (p._from) place(p); };
  addEventListener('resize', () => { replace(); clearTimeout(placeT); placeT = setTimeout(replace, 600); });

  // ── 넓은 화면(설계서 7절 ⑫) ── 640 위는 왼쪽 메뉴, 900 위는 오른쪽 상세 창. 모양은 style.css ⑥-6이 정한다.
  // 여기서는 상세를 어디에 띄울지만 고른다. 화면은 상세(.sheet)를 open 대신 detail로 띄우고, 닫을 때는 그대로 close를 부른다.
  const mqTab = matchMedia('(min-width: 640px)'), mqWide = matchMedia('(min-width: 900px)');
  let pane = null; // 900 위에서 오른쪽 창에 떠 있는 상세
  // 640 아래는 아래 판, 640~900은 오른쪽에서 밀려 나오는 판(둘 다 open: 덮개·초점·Esc가 같고 모양만 다르다),
  // 900 위는 오른쪽 창(덮개 없이 늘 펼침, 뒤 화면을 막지 않는다).
  // again을 주면 너비 구간이 바뀔 때 닫았다가 그 너비의 자리로 다시 연다(아래 mqWide). quiet이면 초점을 옮기지 않는다(홈이 스스로 띄우는 행사 판)
  function detail(p, onClose, again, quiet) {
    p._detail = true;
    p._again = again;
    if (!mqWide.matches) { p.setAttribute('aria-modal', 'true'); return open(p, onClose); }
    const old = pane !== p && pane;
    if (old) undetail();
    pane = p;
    p._onClose = onClose;
    p.removeAttribute('aria-modal');
    p.classList.add('on');
    root.classList.add('pane');
    if (old) cut(old, p);
    lock();
    if (!quiet) into(p);
  }
  // 900 위에서 상세 창에 띄운 상세로 초점을 옮긴다(키보드로 누른 뒤 본문 끝까지 Tab하지 않아도 되게). 닫히면 연 곳으로 돌아온다(undetail)
  function into(p) {
    if (pane !== p || !mqWide.matches) return;
    const a = document.activeElement;
    if (a && a !== document.body && !p.contains(a)) p._back = a;
    first(p).focus({ preventScroll: true });
    render(); // 목록이 상세 창에 띄운 카드에 테(.sel)를 옮겨 단다(닫을 때는 close가 다시 그린다)
  }
  // 상세 창의 내용을 다른 상세로 바꿀 때: 나가는 것은 미끄러지지 않고 바로 사라지고(유리 너머로 겹쳐 비치지 않게),
  // 들어오는 것은 창 자리에 그대로 서서 내용만 살짝 떠오른다(.swap). 한 프레임 뒤에 움직임을 되돌려 둔다
  function cut(old, p) {
    old.classList.add('cut');
    p.classList.add('cut');
    p.classList.remove('swap'); void p.offsetWidth; p.classList.add('swap');
    setTimeout(() => { old.classList.remove('cut'); p.classList.remove('cut'); }, 60);
  }
  function undetail() {
    const p = pane;
    if (!p) return;
    pane = null;
    if (p.contains(document.activeElement) && p._back && p._back.isConnected) p._back.focus({ preventScroll: true });
    p.classList.remove('on');
    root.classList.remove('pane');
    if (p._onClose) p._onClose();
  }
  // 오른쪽 창 접기(900 위). paneShut(참·거짓)으로 접고 펴고, paneShut()은 접혀 있는지 돌려준다.
  function paneShut(v) { return v === undefined ? root.classList.contains('pclosed') : root.classList.toggle('pclosed', v); }
  // 900을 넘나들면(돌리기, 창 크기) 띄운 상세를 그 너비의 자리로 옮긴다: 닫고(쌓은 기록 칸도 걷힌다) 같은 것을 다시 연다.
  // 오른쪽 창 → 판은 그 위에 다른 판(추가 창 등)이 없을 때만 옮기고, 있으면 닫기만 한다. again이 없는 상세(홈의 행사 판)는 닫히고,
  // 900 위에서는 홈이 render에서 가장 가까운 행사를 다시 띄운다. 640만 넘나들면 판은 그대로 두고 모양만 CSS가 바꾼다
  mqWide.addEventListener('change', () => {
    const was = opened.filter(o => o._detail).concat(pane && !opened.length ? [pane] : []);
    const again = was.map(p => p._again).filter(Boolean);
    for (const p of opened.filter(o => o._detail)) close(p);
    undetail();
    for (const f of again) f();
    render();
  });
  mqTab.addEventListener('change', () => { shut(openRow); render(); }); // 640 위는 밀지 않는다(열린 줄은 닫는다)

  // ── 키보드 ── 휴대폰 키보드가 올라오면 보이는 높이(visualViewport)가 준다. onView(f)로 그때마다 f(vv)를 부른다.
  const vv = window.visualViewport, viewFns = [];
  if (vv) { const run = () => { for (const f of viewFns) f(vv); }; vv.addEventListener('resize', run); vv.addEventListener('scroll', run); }
  const onView = f => { if (vv) viewFns.push(f); };
  const typing = a => !!a && a.matches('textarea, input:not([type=checkbox]):not([type=radio]):not([type=file])');
  // 폰의 아래 판 p: 키보드가 떠 있는 동안 판 아래끝을 보이는 곳 아래끝에 맞추고, 초점 간 글 칸을 스크롤 칸 box의
  // 가운데 언저리로 굴린다(긴 글 칸은 칸 전체가 아니라 글자 자리의 줄, scrollIntoView는 .home까지 굴려 밑바탕이 드러나므로 box.scrollTop만 바꾼다). 640 위(가운데 창)는 건드리지 않는다.
  // 돌려주는 fit은 판을 닫은 뒤 불러 인라인 자리를 걷는다.
  function keyboard(p, box) {
    const fit = () => {
      p.style.top = p.style.bottom = '';
      if (!vv || !p.classList.contains('on') || mqTab.matches || vv.height > root.clientHeight - 80) return;
      p.style.top = vv.offsetTop + p.offsetTop + 'px';
      p.style.bottom = Math.max(0, root.clientHeight - vv.offsetTop - vv.height) + 'px';
    };
    const keep = () => {
      const a = document.activeElement;
      if (mqTab.matches || !p.classList.contains('on') || !box.contains(a) || !typing(a)) return;
      const br = box.getBoundingClientRect();
      let r = a.getBoundingClientRect();
      if (a.tagName === 'TEXTAREA' && r.height > br.height / 2) { const c = caret(a); r = { top: r.top + c.top - a.scrollTop, bottom: r.top + c.bottom - a.scrollTop, height: c.bottom - c.top }; } // 긴 글 칸은 적는 줄만 본다
      // 이미 넉넉히 보이면(위 16 · 아래 1/4 띠 밖) 굴리지 않는다. 손가락 밑에서 줄이 괜히 움직이지 않게
      if (r.top >= br.top + 16 && r.bottom <= br.bottom - br.height / 4) return;
      box.scrollTop += r.top - br.top - (br.height - r.height) / 2;
    };
    onView(() => { fit(); keep(); });
    // 새 줄은 자라며 들어오므로(480ms) 다 자란 뒤에 한 번 더 본다. 그사이 다른 칸으로 가면 앞 것은 걷는다
    let t1 = 0, t2 = 0;
    box.addEventListener('focusin', () => { clearTimeout(t1); clearTimeout(t2); t1 = setTimeout(keep, 60); t2 = setTimeout(keep, 520); });
    box.addEventListener('input', () => requestAnimationFrame(keep)); // 적다가 줄이 늘어 키보드 밑으로 내려가면 따라간다(자라는 칸은 자란 뒤에 본다)
    return fit;
  }
  // 글 칸 a 안에서 글자 자리(적는 줄)의 위·아래(칸 위끝에서 잰 px). 같은 꼴의 보이지 않는 거울에 자리까지의 글을 넣어 높이를 잰다
  const MIRROR = ['boxSizing', 'width', 'paddingTop', 'paddingRight', 'paddingLeft', 'borderTopWidth', 'borderLeftWidth', 'borderRightWidth', 'borderStyle', 'fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing', 'wordBreak', 'overflowWrap'];
  function caret(a) {
    const cs = getComputedStyle(a), m = document.createElement('div');
    for (const k of MIRROR) m.style[k] = cs[k];
    Object.assign(m.style, { position: 'absolute', top: '0', left: '-9999px', visibility: 'hidden', whiteSpace: 'pre-wrap', paddingBottom: '0', borderBottomWidth: '0' });
    m.textContent = a.value.slice(0, a.selectionEnd) + '\u200b';
    document.body.append(m);
    const bottom = m.offsetHeight;
    m.remove();
    return { top: bottom - (parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.5), bottom };
  }
  // 아이폰의 "자동 완성 연락처" 막대가 어디서도 뜨지 않게: 모든 글 칸에 자동 완성·고침·대문자를 끈다(나중에 생기는 칸까지).
  // 긴 글(textarea)은 맞춤법 고침을 남긴다
  function quiet(el) {
    el.setAttribute('autocomplete', 'off');
    if (!typing(el)) return;
    el.setAttribute('autocapitalize', 'off');
    if (el.tagName === 'INPUT') el.setAttribute('autocorrect', 'off');
  }
  document.querySelectorAll('input, textarea').forEach(quiet);
  new MutationObserver(ms => {
    for (const m of ms) for (const n of m.addedNodes) {
      if (n.nodeType !== 1) continue;
      if (n.matches('input, textarea')) quiet(n);
      else n.querySelectorAll('input, textarea').forEach(quiet);
    }
  }).observe(document.body, { childList: true, subtree: true });

  // 확인 창. 고르면 true, 취소·Esc·바깥이면 false.
  function confirm(title, desc, ok) {
    $('ask-t').textContent = title;
    $('ask-d').textContent = desc || '';
    $('ask-ok').textContent = ok || '지우기';
    return new Promise(res => open($('ask'), v => res(v === true)));
  }
  // 두 갈래 물음(네·아니오). 같은 확인 창을 단추 둘 가로(아니오 왼쪽 · 네 오른쪽)로 쓴다. 'yes' · 'no', 닫으면(Esc·바깥) null
  function ask(title, desc, yes, no) {
    const a = $('ask');
    $('ask-t').textContent = title;
    $('ask-d').textContent = desc || '';
    $('ask-ok').textContent = yes;
    $('ask-no').textContent = no;
    a.classList.add('two');
    return new Promise(res => open(a, v => { a.classList.remove('two'); $('ask-no').textContent = '취소'; res(v === true ? 'yes' : v === 'no' ? 'no' : null); }));
  }
  $('ask-ok').addEventListener('click', () => close($('ask'), true));
  $('ask-no').addEventListener('click', () => close($('ask'), 'no'));

  // ── 손짓: 줄 밀기와 판 끌기 ──
  let sd = null; // 끌고 있는 판
  const stamp = at => ({ at, t: performance.now() });
  const keep = (h, p) => { h.push(p); if (h.length > 6) h.shift(); };
  document.addEventListener('pointerdown', e => {
    const f = e.target.closest('.sw > .front');
    if (openRow && !openRow.contains(e.target)) shut(openRow);
    if (e.button) return;
    const g = e.target.closest('.sheet.on .grab');
    if (g && !mqTab.matches && !e.target.closest('button, a, input')) { // 끌어 닫기는 폰의 아래 판에만
      sd = { p: g.closest('.sheet'), y0: e.clientY, y: 0, h: [stamp(e.clientY)], id: e.pointerId };
      try { g.setPointerCapture(e.pointerId); } catch (er) {}
      for (const x of [sd.p, home, scrim]) x.classList.add('drag');
    } else if (f && !mqTab.matches) { // 640 위는 "···"
      rd = { sw: f.parentNode, f, x0: e.clientX, y0: e.clientY, base: f.parentNode._x || 0, on: false, h: [stamp(e.clientX)], id: e.pointerId };
    }
  });
  document.addEventListener('pointermove', e => {
    if (sd && e.pointerId === sd.id) {
      let dy = e.clientY - sd.y0;
      if (dy < 0) dy = -Hand.rubber(-dy);
      sd.y = dy;
      keep(sd.h, stamp(e.clientY));
      sd.p.style.transform = 'translateY(' + dy.toFixed(1) + 'px)';
      pose(dy);
      return;
    }
    const d = rd;
    if (!d || e.pointerId !== d.id) return;
    const dx = e.clientX - d.x0, dy = e.clientY - d.y0;
    if (!d.on) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { rd = null; return; } // 세로 스크롤이다
      if (Math.abs(dx) < 8) return;
      d.on = true;
      d.f.classList.add('drag');
      try { d.f.setPointerCapture(d.id); } catch (er) {}
    }
    let x = d.base + dx;
    const w = width(d.sw);
    if (x > 0) x = Hand.rubber(x) * 0.3;
    if (x < -w) x = -w - Hand.rubber(-w - x) * 0.5;
    keep(d.h, stamp(e.clientX));
    slide(d.sw, x);
  });
  const up = e => {
    if (sd && e.pointerId === sd.id) {
      const s = sd;
      sd = null;
      for (const x of [s.p, home, scrim]) x.classList.remove('drag');
      if (Hand.lands(s.y, Hand.speed(s.h)) > 240) close(s.p);
      else { s.p.style.transform = ''; pose(0); }
      return;
    }
    const d = rd;
    rd = null;
    if (!d) return;
    if (!d.on) { if (d.sw === openRow) { shut(d.sw); eatUntil = performance.now() + 60; } return; } // 열린 줄을 톡 누르면 닫기만
    d.f.classList.remove('drag');
    const w = width(d.sw), isOpen = Hand.lands(d.sw._x, Hand.speed(d.h)) < -w / 2;
    if (openRow && openRow !== d.sw) shut(openRow);
    slide(d.sw, isOpen ? -w : 0);
    openRow = isOpen ? d.sw : null;
    fabSync();
    if (isOpen) buzz();
    eatUntil = performance.now() + 60; // 끈 뒤에 따라오는 click은 먹는다(체크가 눌리지 않게)
  };
  document.addEventListener('pointerup', up);
  document.addEventListener('pointercancel', up);
  document.addEventListener('click', e => { if (performance.now() < eatUntil) { e.stopPropagation(); e.preventDefault(); } }, true);

  // ── 목록 고쳐 쓰기 ── Api.save·saveLater는 곧바로 render를 부른다. 줄을 통째로 다시 만들면 체크가 차오르는 모습과
  // 지운 줄이 접히는 모습(.gone)이 끊기므로, sync가 id로 있는 요소를 찾아 고쳐 쓴다.
  // box의 자식을 list({ row }) 차례대로 맞춘다. 있는 요소(data-id)는 fill로 고쳐 쓰고, 없으면 make로 만든다.
  // 목록에서 빠진 요소는 leave에 넘긴다. 접히는 중인 줄(.gone)은 자리 셈에서 건너뛴다.
  function sync(box, list, make, fill, leave) {
    const old = new Map(Array.from(box.children, n => [n.dataset.id, n]));
    let prev = null;
    for (const x of list) {
      let n = old.get(x.row.id);
      old.delete(x.row.id);
      if (!n) { n = make(x); n.dataset.id = x.row.id; }
      n.classList.remove('gone');
      let at = prev ? prev.nextSibling : box.firstChild;
      while (at && at !== n && at.classList.contains('gone')) at = at.nextSibling;
      if (at !== n) box.insertBefore(n, at);
      fill(n, x);
      prev = n;
    }
    old.forEach(leave);
  }
  // 지운 줄은 접힌 뒤에 뺀다(되돌리면 sync가 .gone을 떼어 다시 펼친다)
  function fold(n) {
    if (n.classList.contains('gone')) return;
    n.classList.add('gone');
    setTimeout(() => { if (n.classList.contains('gone')) { n.remove(); render(); } }, 450);
  }

  // ── 프로필 동그라미 ── face(요소, 이름, 사진 칸 값). 사진 칸은 a1~a8(동물), 올린 사진(JPEG 글자), 빈칸(설계서 4절).
  // 동물은 그림 + 바탕색, 올린 사진은 #111 바탕, 없으면 강조색 동그라미에 이름 앞 두 글자.
  const animals = { a1: ['강아지', '#E9D3B8'], a2: ['고양이', '#DCE0E7'], a3: ['오리', '#FFEFA8'], a4: ['너구리', '#E2DAF3'], a5: ['호랑이', '#FFD8BC'], a6: ['사자', '#CFE2FF'], a7: ['토끼', '#FFD7E4'], a8: ['곰', '#D5ECD8'] };
  function face(f, name, photo) {
    const a = /^a[1-8]$/.test(photo) && animals[photo], jpeg = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(photo || '');
    f.textContent = '';
    f.style.background = a ? a[1] : jpeg ? '#111' : '';
    if (a || jpeg) {
      const img = new Image();
      img.alt = '';
      img.src = a ? 'avatars/' + photo + '.png' : photo;
      f.append(img);
    } else f.textContent = Array.from(String(name || '')).slice(0, 2).join('');
  }

  // ── 접기와 나눔 단추 ── 접기는 <button class="fh" aria-expanded aria-controls="칸 id"> + <div class="fold" id><div>…</div></div>.
  // 나눔 단추는 <div class="seg"><span class="thumb"></span><button aria-pressed>…</button>×2</div>. 화면은 click을 따로 듣는다.
  function seg(s, i) {
    s.querySelectorAll('button').forEach((b, j) => b.setAttribute('aria-pressed', i === j));
    s.querySelector('.thumb').classList.toggle('r', i === 1);
  }
  document.addEventListener('click', e => {
    const h = e.target.closest('.fh[aria-controls]');
    if (h) {
      const on = h.getAttribute('aria-expanded') !== 'true';
      h.setAttribute('aria-expanded', on);
      $(h.getAttribute('aria-controls')).classList.toggle('shut', !on);
    }
    const b = e.target.closest('.seg button');
    if (b) seg(b.parentNode, Array.from(b.parentNode.querySelectorAll('button')).indexOf(b));
  });

  // ── 시작 ── 모든 화면 파일이 읽힌 뒤에 돈다.
  addEventListener('DOMContentLoaded', () => {
    Api.onData = render;
    Api.onAuth = () => go('enter', { note: '다시 들어와 주세요. 비밀번호가 바뀌었거나 프로필이 지워졌어요.' }, true);
    if (!history.state) history.replaceState({ screen: 'home', params: null }, '');
    show(history.state);
    pull(Api.start()); // 받아 둔 자료로 먼저 그리고, 새 자료를 받아 바꾼다
  });
  // 탭 화면에서 새 자료를 못 받았으면 알린다(설계서 7절 ⑬). 받아 둔 자료가 있으면 그것으로 그려져 있다.
  function pull(p) {
    Promise.resolve(p).then(r => {
      if (!r || r.error !== 'net' || !TABS.includes(cur)) return;
      if (Api.data) toast('연결이 끊겼어요. 지난번에 받은 내용이에요.', null, null, 6000);
      else toast('연결이 끊겼어요. 인터넷을 확인하고 다시 눌러 주세요.', '다시 하기', () => pull(Api.refresh()), 0);
    });
  }

  return {
    screen, go, render, current: () => cur, watch: f => watchers.push(f),
    buzz, sound, soundOn, toast, failed, removed, chk, tick, swRow, shut: () => shut(openRow), open, close, pop, confirm, ask, seg, face, animals,
    detail, into, paneShut, pane: () => pane, wide: () => mqWide.matches, stack, unstack, sync, fold, onView, keyboard,
  };
})();

// Node 시험에서만 쓰인다(손짓 셈).
if (typeof module !== 'undefined') module.exports = { Hand };
