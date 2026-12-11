'use strict';
// 알림 창(설계서 9절, 시안 M-home `.notif` · M-wide). 종(.bell-b)을 누르면 단추 아래로 스프링으로 열린다.
// 목록은 logic.js의 notices가 고른다(내가 바꾼 일은 빠진다). 사람 알림은 그 사람 동그라미, 디데이·기한은 틴트 동그라미에 시계.
// 읽음은 기기마다: 창을 닫거나 "모두 읽음"을 누른 때를 yc.noticeSeen에 적고, 그 뒤의 것만 읽지 않음이다.
// "모두 읽음"은 목록도 비운다: 누른 때를 yc.noticeCleared에 적고, 그때까지의 알림은 이 기기에서 다시 보이지 않는다.
// 읽지 않은 것이 있으면 종에 붉은 점. 홈에서 앱을 켰을 때 한 번 종이 떨리고 알림음이 난다(시작 화면이 떠 있으면 끝난 뒤에).

(() => {
  const KEY = 'yc.noticeSeen', CLEARED = 'yc.noticeCleared';
  const $ = id => document.getElementById(id);
  const panel = $('nt'), list = $('nt-list'), allB = $('nt-all'), home = document.querySelector('.home');
  const CLOCK = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>';
  let rung = false; // 이번에 켠 뒤 종을 떨었는가

  const read = d => {
    const n = notices(d.tabs, d.tabs.기록, d.me, Api.store.get(KEY), todayYmd());
    const c = Api.store.get(CLEARED);
    if (c) { const t = new Date(c).getTime(); n.list = n.list.filter(m => new Date(m.at).getTime() > t); }
    return n;
  };
  const seen = () => Api.store.set(KEY, new Date().toISOString());

  // 종마다 붉은 점과 읽어 주는 글
  function badge(n) {
    for (const b of document.querySelectorAll('.bell-b')) {
      b.querySelector('.rdot').classList.toggle('on', n > 0);
      b.setAttribute('aria-label', n ? '알림, 읽지 않은 ' + n + '개' : '알림');
    }
  }

  // snd: 알림음 이름(soundFor가 고른 notice·dday). 종이 떨리기 시작하는 때(.ring의 지연 700ms)에 맞춰 한 번 튼다. 소리 켜기가 꺼져 있으면 Ui.sound가 아무것도 안 한다.
  function ring(snd) {
    if (home.classList.contains('pre')) return setTimeout(ring, 500, snd); // 시작 화면이 걷힌 뒤에
    if (snd) setTimeout(Ui.sound, 700, snd);
    for (const s of document.querySelectorAll('.bell-b .bell-ic')) { s.classList.remove('ring'); void s.getBoundingClientRect(); s.classList.add('ring'); }
  }

  // 목록은 열 때와 "모두 읽음" 때만 그린다(열린 채 자료가 바뀌어도 줄이 흔들리지 않게)
  function draw() {
    const d = Api.data, n = read(d), now = new Date();
    list.textContent = '';
    for (const m of n.list) {
      const li = document.createElement('li');
      li.className = 'nt-i';
      li.innerHTML = '<span class="dot" aria-hidden="true"></span><span class="cv nt-cv" aria-hidden="true"></span><span class="nt-tx"><span class="sr"></span><span class="nt-t"></span><span class="nt-w"></span></span>';
      const cv = li.children[1], tx = li.lastChild.children;
      li.firstChild.classList.toggle('on', m.unread);
      if (m.kind === 'change') { const p = d.tabs.프로필.find(r => r.id === m.who) || {}; Ui.face(cv, p.이름, p.사진); }
      else { cv.classList.add('sys'); cv.innerHTML = CLOCK; }
      tx[0].textContent = m.unread ? '읽지 않음.' : '';
      tx[1].textContent = m.text;
      tx[2].textContent = m.kind === 'change' ? timeAgo(m.at, now) : '오늘 아침';
      list.append(li);
    }
    $('nt-none').hidden = n.list.length > 0;
    allB.hidden = !n.list.length;
    badge(n.count);
  }

  document.addEventListener('click', e => {
    const b = e.target.closest('.bell-b');
    if (!b || !Api.data) return;
    draw();
    Ui.pop(panel, b, () => { seen(); badge(0); });
    if (allB.hidden) panel.focus({ preventScroll: true });
  });
  allB.addEventListener('click', () => {
    seen(); Api.store.set(CLEARED, new Date().toISOString()); draw();
    panel.focus({ preventScroll: true }); // 단추가 숨으니 초점을 창으로
  });

  Ui.watch(d => {
    const n = read(d);
    badge(n.count);
    if (!rung && n.count && Ui.current() === 'home') { rung = true; ring(soundFor(n.unread)); }
  });
})();
