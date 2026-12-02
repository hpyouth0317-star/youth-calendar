'use strict';
// 화면 바꾸기와 탭 바(설계서 7·8·14절). 함께 쓰는 부품(밀기 줄, 아래 판, 알림…)은 P2에서 여기에 더한다.
// 화면 파일(screens/*.js)은 이 뒤에 읽히고, Ui.screen(이름, { show, render })으로 제 화면을 건다.

const Ui = (() => {
  const TABS = ['home', 'calendar', 'events', 'meetings'];
  const $ = id => document.getElementById(id);
  const bar = $('tabbar');
  const screens = {}; // 이름 → { show(params): 화면에 들어올 때, render(data): 자료가 바뀔 때 }
  let cur = '';       // 지금 보이는 화면 이름

  function screen(name, def) { screens[name] = def; }

  const el = name => document.querySelector('[data-screen="' + name + '"]');

  // 기록 한 칸({ screen, params })대로 화면을 보인다. 기기 열쇠가 없으면 어디서든 처음 들어오기로 돌린다.
  function show(st) {
    const want = st && st.screen;
    const name = !Api.device() ? 'enter' : want && want !== 'enter' && el(want) ? want : 'home';
    for (const s of document.querySelectorAll('[data-screen]')) s.hidden = s.dataset.screen !== name;
    bar.hidden = !TABS.includes(name);
    cur = name;
    if (!bar.hidden) markTab(name);
    const def = screens[name];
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
  addEventListener('popstate', e => { Api.flush(); show(e.state); });

  function render() {
    const def = screens[cur];
    if (def && def.render && Api.data) def.render(Api.data);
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

  // ── P1 임시 화면 ── 화면 파일이 같은 이름으로 걸면 덮인다(홈은 P5, 처음 들어오기는 P3).
  screen('home', {
    render(d) {
      $('home-note').textContent = '받아 둔 자료: 일정 ' + d.tabs.일정.length + '개 · 항목 ' + d.tabs.항목.length + '개';
    },
  });
  screen('enter', {
    show(p) {
      $('enter-title').textContent = Api.hasLink() ? '누가 쓰시나요?' : '카톡에 올린 링크로 다시 열어 주세요';
      $('enter-note').textContent = p.note || '';
      $('enter-note').hidden = !p.note;
    },
  });

  // ── 시작 ── 모든 화면 파일이 읽힌 뒤에 돈다.
  addEventListener('DOMContentLoaded', () => {
    Api.onData = render;
    Api.onAuth = () => go('enter', { note: '다시 들어와 주세요. 비밀번호가 바뀌었거나 프로필이 지워졌어요.' }, true);
    if (!history.state) history.replaceState({ screen: 'home', params: null }, '');
    show(history.state);
    Api.start(); // 받아 둔 자료로 먼저 그리고, 새 자료를 받아 바꾼다
  });

  return { screen, go, render, current: () => cur };
})();
