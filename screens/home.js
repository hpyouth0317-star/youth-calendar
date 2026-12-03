'use strict';
// 홈(설계서 7절 ③, 시안 M-home). 위에서부터: 말씀 줄·종·프로필(P4) → "12월 첫째주"·날짜·"오늘 할 일 n개"
// → 예정된 행사 카드(옆으로 넘김, 가장 가까운 것은 틴트 유리) → 할 일 → 다음 회의 카드.
// 행사 카드를 누르면 아래 판(#h-sheet)이 올라온다. 세 묶음은 logic.js의 homeSections가 고른다.
// 넓은 화면에서는 같은 판이 오른쪽에서 밀려 나오거나(640~900) 오른쪽 상세 창에 뜬다(900 위, Ui.detail).
// Api.save·saveLater는 곧바로 render를 부른다. 목록은 Ui.sync가 id로 있는 요소를 찾아 고쳐 쓴다.
// 종(.bell-b)과 프로필 동그라미(.me-b)를 누르면 열리는 창은 screens/notice.js · profile.js가 맡는다.
// 판의 "행사 상세 보기"는 행사 상세(screens/event.js, EventPage.open)로 간다(900 위 상세 창에서도 보인다).

(() => {
  const $ = id => document.getElementById(id);
  const main = document.querySelector('[data-screen="home"]');
  const verse = $('h-verse'), cards = $('h-cards'), todos = $('h-todos'), sheet = $('h-sheet'), sList = $('hs-list');
  let me = '';    // 동그라미를 마지막으로 그린 이름·사진. 같으면 다시 그리지 않는다(그림이 깜박이지 않게)
  let evId = '';  // 판에 띄운 행사 id. 닫혀 있으면 빈칸
  let today = todayYmd();

  $('h-day').textContent = weekLabel(today); // 받는 동안에도 날짜는 보인다
  $('h-ttl').textContent = fmtLong(today, today);
  verse.addEventListener('click', () => verse.setAttribute('aria-expanded', verse.getAttribute('aria-expanded') !== 'true'));

  // 같은 글이면 건드리지 않는다
  const put = (el, s) => { if (el.textContent !== s) el.textContent = s; };

  const sync = Ui.sync, fold = Ui.fold;

  // 기한 표시. tone이 곧 클래스다(late는 앞에 느낌표 동그라미가 붙는다)
  function due(el, row) {
    const d = dueLabel(row.기한, today, row.끝냄);
    put(el, d.text);
    el.className = 'due ' + d.tone;
  }

  // 끝냄: 화면은 Ui.chk가 이미 바꿨다. 실패하면 api.js가 되돌리고 render가 체크를 푼다.
  function flip(id, on) {
    Api.save({ 항목: [{ id, 끝냄: on ? today : '' }] }).then(r => {
      if (!r.ok) Ui.failed(() => { Ui.buzz(); flip(id, on); });
    });
  }
  const findItem = id => Api.data.tabs.항목.find(r => r.id === id);

  // ── 행사 카드 ──
  function makeCard() {
    const li = document.createElement('li');
    li.innerHTML = '<button type="button" class="press card rel ev"><span class="dd"><span class="num"></span><span class="sub u">일 남음</span></span><span class="nm"></span><span class="sub dt"></span><span class="mt"></span></button>';
    li.firstChild.addEventListener('click', () => { openSheet(li.dataset.id); Ui.paneShut(false); paneLabel(); }); // 접힌 상세 창은 펼친다
    return li;
  }
  function fillCard(li, x) {
    const b = li.firstChild, r = x.row, soon = x.days > 0;
    const meta = x.left ? '할 일 ' + x.left + '개 남음' : '할 일 모두 완료';
    b.classList.toggle('hot', x.hot);
    put(b.querySelector('.num'), soon ? String(x.days) : '오늘');
    b.querySelector('.u').hidden = !soon;
    put(b.querySelector('.nm'), r.이름);
    put(b.querySelector('.dt'), fmtSpan(r.날짜, r.끝날));
    put(b.querySelector('.mt'), meta);
    b.setAttribute('aria-label', r.이름 + ', ' + (soon ? x.days + '일 남음' : '오늘') + ', ' + meta + ', 자세히 보기');
  }

  // ── 할 일 줄(밀어서 수정·지우기) ──
  function makeTodo(x) {
    const id = x.row.id;
    const li = Ui.swRow('', () => Edit.open({ id }), () => {
      const r = findItem(id);
      if (r) Ui.removed(r.내용, { 항목: [{ id, 지움: '1' }] });
    });
    const f = li.querySelector('.front');
    f.append(Ui.chk('', false, on => flip(id, on)));
    f.insertAdjacentHTML('beforeend', '<span class="tx"><span class="tt"></span><span class="st"></span></span><span class="due"></span>');
    return li;
  }
  function fillTodo(li, x) {
    const r = x.row, chk = li.querySelector('.chk'), st = li.querySelector('.st');
    put(li.querySelector('.tt'), r.내용);
    put(st, x.ev ? x.ev.이름 : '');
    st.hidden = !x.ev;
    due(li.querySelector('.due'), r);
    Ui.tick(chk, !!r.끝냄);
    chk.setAttribute('aria-label', r.내용 + ' 완료');
    li.querySelector('.edit').setAttribute('aria-label', r.내용 + ' 수정');
    li.querySelector('.del').setAttribute('aria-label', r.내용 + ' 지우기');
  }

  // ── 행사 판 ──
  function makeItem(x) {
    const li = document.createElement('li');
    li.append(Ui.chk('', false, on => flip(x.row.id, on)));
    li.insertAdjacentHTML('beforeend', '<span class="tt"></span><span class="due"></span>');
    return li;
  }
  function fillItem(li, x) {
    put(li.querySelector('.tt'), x.row.내용);
    due(li.querySelector('.due'), x.row);
    Ui.tick(li.firstChild, !!x.row.끝냄);
    li.firstChild.setAttribute('aria-label', x.row.내용 + ' 완료');
  }
  function fillSheet(d) {
    const a = alive(d.tabs), ev = a.일정.find(r => r.id === evId);
    if (!ev) { Ui.close(sheet); return; } // 다른 분이 지웠다
    const n = diffDays(today, ev.날짜), list = a.항목.filter(r => isTodo(r) && r.일정id === ev.id).sort(byDue);
    const gone = diffDays(endOf(ev), today); // 끝난 지 며칠(찾기에서 지난 행사를 띄울 때)
    const done = list.filter(r => r.끝냄).length, bar = $('hs-bar');
    put($('hs-n'), n > 0 ? String(n) : gone > 0 ? String(gone) : '오늘');
    put($('hs-u'), gone > 0 ? '일 지남' : '일 남음');
    $('hs-u').hidden = n <= 0 && gone <= 0;
    put($('hs-t'), ev.이름);
    put($('hs-d'), ev.끝날 && ev.끝날 !== ev.날짜 ? fmtRange(ev.날짜, ev.끝날) : fmtLong(ev.날짜, today));
    put($('hs-dc'), String(done));
    put($('hs-tot'), String(list.length));
    bar.setAttribute('aria-valuemax', list.length);
    bar.setAttribute('aria-valuenow', done);
    bar.firstChild.style.width = (list.length ? Math.round(done / list.length * 100) : 0) + '%';
    $('hs-none').hidden = list.length > 0;
    $('hs-pg').hidden = sList.hidden = !list.length;
    sync(sList, list.map(row => ({ row })), makeItem, fillItem, n => n.remove());
  }
  // 상세 창에 띄운 카드에 테(.sel, 900 위에서만 보인다)
  const mark = () => { for (const c of cards.children) c.firstChild.classList.toggle('sel', c.dataset.id === evId); };
  function openSheet(id, quiet) {
    const swap = evId && evId !== id; // 900 위에서 다른 행사로 바꿀 때만 내용이 살짝 떠오른다
    evId = id;
    fillSheet(Api.data);
    Ui.detail(sheet, () => { evId = ''; mark(); }, null, quiet);
    mark();
    $('hs-body').scrollTop = sheet.scrollTop = 0;
    if (swap) { sheet.classList.remove('swap'); void sheet.offsetWidth; sheet.classList.add('swap'); }
  }
  // 상세 창 단추: 900 위는 접고 펴기, 640~900은 가장 가까운 행사를 밀어 내보인다
  const paneB = $('h-pane');
  function paneLabel() {
    const on = Ui.wide() && !Ui.paneShut();
    paneB.setAttribute('aria-pressed', on);
    paneB.setAttribute('aria-label', on ? '상세 창 숨기기' : '상세 창 보이기');
  }
  paneB.addEventListener('click', () => {
    if (Ui.wide()) Ui.paneShut(!Ui.paneShut());
    else if (cards.firstChild) openSheet(cards.firstChild.dataset.id);
    paneLabel();
  });
  $('hs-x').addEventListener('click', () => Ui.close(sheet));
  // 행사 상세 보기: 판을 닫고 행사 상세로(폰은 판이 내려간 뒤 상세가 밀려 들어온다).
  // 900 위는 상세 창 내용만 바꾼다. 상세를 닫으면 초점이 그 행사 카드로 돌아오게 먼저 카드에 둔다
  $('hs-all').addEventListener('click', () => {
    const id = evId, c = cards.querySelector('[data-id="' + id + '"] .ev');
    if (!Ui.wide()) Ui.close(sheet);
    else if (c) c.focus({ preventScroll: true });
    EventPage.open(id);
  });
  $('h-meet-b').addEventListener('click', e => MeetingPage.open(e.currentTarget.dataset.id)); // 다음 회의 → 회의 상세

  // 프로필 동그라미: 탭 화면마다 맨 윗줄에 있다(.me-b). 어느 화면이 보이든 자료가 바뀌면 함께 고친다
  Ui.watch(d => {
    const p = d.tabs.프로필.find(r => r.id === d.me) || {};
    if (me === p.이름 + '|' + p.사진) return;
    me = p.이름 + '|' + p.사진;
    for (const b of document.querySelectorAll('.me-b')) {
      Ui.face(b.querySelector('.cv'), p.이름, p.사진);
      b.setAttribute('aria-label', '프로필: ' + (p.이름 || '') + ', 설정 열기');
    }
  });

  Ui.screen('home', {
    fab() { Edit.open(); },
    render(d) {
      today = todayYmd();
      main.classList.remove('wait');
      // 말씀: 시작 화면과 같은 함수(verseOf)로 고른 그날의 구절. 서버에서 받은 글이니 textContent로만 넣는다.
      const v = verseOf(d.tabs, today);
      verse.hidden = !v;
      if (v) {
        $('h-vt').textContent = '“' + v.text + '”';
        $('h-vr').textContent = v.ref;
      }
      const s = homeSections(d.tabs, today);
      put($('h-day'), weekLabel(today));
      put($('h-ttl'), fmtLong(today, today));
      const nd = dueTodayCount(d.tabs, today); // 끝냄을 누르면 Api.save가 곧바로 render를 불러 숫자가 바뀐다
      put($('h-n'), nd ? String(nd) : '없음');
      $('h-u').hidden = !nd;

      s.events.forEach((x, i) => { x.hot = i === 0; });
      sync(cards, s.events, makeCard, fillCard, n => n.remove());
      cards.hidden = !s.events.length;
      $('h-ev-none').hidden = s.events.length > 0;
      paneB.hidden = !s.events.length;
      mark();

      sync(todos, s.todos, makeTodo, fillTodo, fold);
      const any = todos.children.length > 0; // 접히는 중인 줄도 셈한다
      todos.hidden = !any;
      $('h-td-none').hidden = any;
      $('h-alldone').hidden = !(s.todos.length && !s.left);

      const m = s.meeting;
      $('h-meet').hidden = !m;
      if (m) {
        $('h-meet-b').dataset.id = m.row.id;
        put($('hm-a'), '다음 회의 · ' + fmtMD(m.row.날짜) + (m.row.시간 ? ' ' + fmtTime(m.row.시간) : ''));
        put($('hm-b'), m.row.이름 + ' · 사안 ' + m.issues + '개');
      }
      if (evId) fillSheet(d);
      else if (Ui.wide() && s.events.length && !Ui.pane()) openSheet(s.events[0].row.id, true); // 900 위: 상세 창은 늘 펼친다. 처음엔 가장 가까운 행사(행사 상세가 떠 있으면 그대로)
      paneLabel();
    },
  });
})();
