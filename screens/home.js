'use strict';
// 홈(설계서 7절 ③). P4는 맨 위 첫 줄만 채운다: 오늘의 말씀 한 줄(누르면 펼침)과 오른쪽 종·프로필 자리.
// 아래 날짜·행사 카드·할 일·다음 회의는 P5가 이 파일에 이어서 채운다(임시 안내 한 줄은 그때 지운다).
// 종과 프로필 동그라미는 자리만이다. 누르면 열리는 창은 P6이 #h-bell · #h-me-b에 건다.

(() => {
  const $ = id => document.getElementById(id);
  const verse = $('h-verse');
  let me = ''; // 동그라미를 마지막으로 그린 이름·사진. 같으면 다시 그리지 않는다(그림이 깜박이지 않게)

  verse.addEventListener('click', () => verse.setAttribute('aria-expanded', verse.getAttribute('aria-expanded') !== 'true'));

  Ui.screen('home', {
    render(d) {
      // 말씀: 시작 화면과 같은 함수(verseOf)로 고른 그날의 구절. 서버에서 받은 글이니 textContent로만 넣는다.
      const v = verseOf(d.tabs, todayYmd());
      verse.hidden = !v;
      if (v) {
        $('h-vt').textContent = '“' + v.text + '”';
        $('h-vr').textContent = v.ref;
      }
      // 프로필 동그라미
      const p = d.tabs.프로필.find(r => r.id === d.me) || {};
      if (me !== p.이름 + '|' + p.사진) {
        me = p.이름 + '|' + p.사진;
        Ui.face($('h-me'), p.이름, p.사진);
        $('h-me-b').setAttribute('aria-label', '프로필: ' + (p.이름 || '') + ', 설정 열기');
      }
      $('home-note').textContent = '받아 둔 자료: 일정 ' + d.tabs.일정.length + '개 · 항목 ' + d.tabs.항목.length + '개';
    },
  });
})();
