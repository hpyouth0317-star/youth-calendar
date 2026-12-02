'use strict';
// 시작 화면(설계서 0절 15·23번, 7절 ①, 시안 M-start). 오늘의 말씀이 낱말마다 120ms씩 먹색으로 스미고,
// 장절이 떠오른 뒤, 화면이 흩어지며 홈이 나타난다. 누르면 건너뛴다.
// 하루 첫 열기에만(yc.splashDay), 받아 둔 말씀이 없으면(처음 들어온 기기) 건너뛴다.
// 언제 부르나: 앱을 열 때(아래 DOMContentLoaded)와 처음 들어온 뒤 "시작하기"(enter.js). 둘 다 Api.start()가
// 받아 둔 자료를 읽은 바로 뒤다. 그래서 홈이 먼저 한 번 그려지지 않는다.

const Splash = (() => {
  const KEY = 'yc.splashDay';
  const $ = id => document.getElementById(id);
  const sp = $('splash'), home = document.querySelector('.home');
  let timer = 0, up = false;

  // 시안의 시각을 그대로: 낱말은 300ms부터 120ms 간격, 장절은 마지막 낱말 500ms 뒤, 마지막 낱말이 다 번진 1.3초 뒤 저절로 끝난다.
  function run() {
    const today = todayYmd();
    if (up || Api.store.get(KEY) === today) return;
    const v = Api.data && verseOf(Api.data.tabs, today);
    if (!v) return;
    Api.store.set(KEY, today); // 보이는 순간 적는다. 도중에 닫아도 오늘은 다시 뜨지 않는다
    const words = v.text.trim().split(/\s+/), q = $('sp-q');
    q.textContent = '';
    words.forEach((w, i) => {
      const s = document.createElement('span');
      s.className = 'w';
      s.textContent = (i ? '' : '“') + w + (i === words.length - 1 ? '”' : '');
      s.style.animationDelay = 300 + i * 120 + 'ms';
      q.append(s, ' ');
    });
    $('sp-r').textContent = v.ref;
    $('sp-r').style.animationDelay = 300 + words.length * 120 + 500 + 'ms';
    up = true;
    sp.classList.remove('out', 'run');
    sp.hidden = false;
    home.classList.add('pre');
    home.inert = true;
    sp.classList.add('run');
    $('sp-skip').focus({ preventScroll: true });
    timer = setTimeout(end, 300 + words.length * 120 + 1100 + 1300);
  }

  function end() {
    if (!up) return;
    up = false;
    clearTimeout(timer);
    home.classList.replace('pre', 'rise');
    home.inert = false;
    sp.classList.add('out');
    setTimeout(() => { sp.hidden = true; home.classList.remove('rise'); }, 2000); // 흩어지는 움직임(1.6초)이 끝난 뒤
  }

  $('sp-skip').addEventListener('click', end);
  addEventListener('DOMContentLoaded', run); // ui.js의 시작(화면 보이기 + Api.start())이 먼저 돈 뒤에 돈다

  return { run };
})();
