'use strict';
// 회의 탭(설계서 7절 ⑥, 시안 M-meetings · 구성 P-meetings). 맨 윗줄 종·찾기·프로필 → 큰 제목 "회의" → [회의 | 회의록] → 두 칸 갈아 끼움.
// 회의 쪽: 날짜 미정(있을 때만. 마지막 줄을 지우면 머리와 판이 함께 접힌다) → 예정된 회의(가장 가까운 것은 틴트 유리 카드: n일 남음·이름·때·사안 n개,
// 더 있으면 그 아래 줄) → 종료된 회의 줄(최근 것이 위). 고르기는 logic.js(meetingGroups). 누르면 회의 상세(MeetingPage.open), 밀면 수정·지우기.
// 회의록 쪽: 찾기 칸(logic.js searchMinutes, 적는 대로 맞지 않는 카드가 접힌다) · 카드(날짜·제목·본문 첫 줄). 누르면 회의록 페이지(MinutePage.open),
// 밀면 수정·지우기. 지우기는 회의록 줄의 지움(4초 되돌리기)이고 회의는 남는다.
// 회의록 없음(2026-12-03 사용자 결정): 끝났는데 회의록이 없는 회의(logic.js awaitingMinutes)는 줄·카드에 꼬리표 "회의록 없음",
// 회의 쪽 맨 위에 "회의록을 기다리는 회의 n개"(누르면 가장 오래된 것부터 회의 상세).
// + 단추: 회의 쪽은 종류 "회의"가 골라진 추가 판, 회의록 쪽은 새 회의록(MinutePage.edit → 회의록 쓰기·수정).

(() => {
  const $ = id => document.getElementById(id);
  const main = document.querySelector('[data-screen="meetings"]');
  const segEl = $('mt-seg'), panes = [$('mt-pm'), $('mt-pr')], tbdL = $('mt-tbd'), nextL = $('mt-next'), upL = $('mt-up'), pastL = $('mt-past');
  const mlist = $('mn-list'), q = $('mn-q');
  let side = 0; // 0 회의 · 1 회의록. 앱을 켠 동안은 기억한다
  let today = todayYmd(), wait = new Set(); // 회의록을 기다리는 회의 id

  const put = (el, s) => { if (el.textContent !== s) el.textContent = s; };
  const when = r => r.날짜 ? fmtRangeY(r.날짜, '', today) : '날짜 미정';
  const at = r => r.날짜 ? when(r) + ' ' + fmtTime(r.시간) : '날짜 미정'; // 예정된 회의는 때까지("시간 미정")
  const del = id => { const r = Api.data.tabs.일정.find(e => e.id === id); if (r) Ui.removed(r.이름, { 일정: [{ id, 지움: '1' }] }); };
  function acts(li, n) {
    li.querySelector('.edit').setAttribute('aria-label', n + ' 수정');
    li.querySelector('.del').setAttribute('aria-label', n + ' 지우기');
  }

  // ── 회의 줄(날짜 미정 · 예정의 둘째부터 · 종료) ──
  function makeRow(x) {
    const id = x.row.id, li = Ui.swRow('', () => Edit.open({ id }), () => del(id));
    li.querySelector('.front').innerHTML = '<button type="button" class="mrow"><span class="mtx"><span class="mtt"></span><span class="mst"></span></span><span class="mtag" hidden><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>회의록 없음</span><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#5C6470" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></button>';
    li.querySelector('.front').firstChild.addEventListener('click', () => MeetingPage.open(id));
    return li;
  }
  const fillRow = full => (li, x) => {
    const r = x.row, w = full ? at(r) : when(r);
    put(li.querySelector('.mtt'), r.이름);
    put(li.querySelector('.mst'), w);
    li.querySelector('.mtag').hidden = !wait.has(r.id);
    li.querySelector('.mrow').setAttribute('aria-label', (r.날짜 ? w + ' ' + r.이름 : r.이름 + ', 날짜 미정, 사안 ' + x.issues + '개') + (wait.has(r.id) ? ', 회의록 없음' : '') + ', 자세히 보기');
    acts(li, r.이름 + ' ' + when(r));
  };

  // ── 가장 가까운 예정 회의: 틴트 유리 카드(행사 탭 카드와 같은 밀기 카드) ──
  function makeCard(x) {
    const id = x.row.id, li = Ui.swRow('', () => Edit.open({ id }), () => del(id));
    li.classList.add('csw');
    const f = li.querySelector('.front');
    f.classList.add('cfront', 'card', 'hot');
    f.innerHTML = '<button type="button" class="ci mci"><span class="dd"><span class="num"></span><span class="sub u">일 남음</span></span><span class="nm"></span><span class="sub dt"></span><span class="meta"></span><span class="mtag" hidden><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>회의록 없음</span></button>';
    f.firstChild.addEventListener('click', () => MeetingPage.open(id));
    return li;
  }
  function fillCard(li, x) {
    const r = x.row, soon = x.days > 0, w = at(r), meta = '사안 ' + x.issues + '개';
    put(li.querySelector('.num'), soon ? String(x.days) : '오늘');
    li.querySelector('.u').hidden = !soon;
    put(li.querySelector('.nm'), r.이름);
    put(li.querySelector('.dt'), w);
    put(li.querySelector('.meta'), meta);
    li.querySelector('.mtag').hidden = !wait.has(r.id); // 오늘 회의는 예정 카드에 있어도 끝난 회의다
    li.querySelector('.ci').setAttribute('aria-label', '예정된 회의 ' + r.이름 + ', ' + w + ', ' + (soon ? x.days + '일 남음' : '오늘') + ', ' + meta + (wait.has(r.id) ? ', 회의록 없음' : '') + ', 자세히 보기');
    acts(li, r.이름 + ' ' + when(r));
    li.classList.toggle('sel', Ui.pane() === $('mtp') && MeetingPage.current() === r.id); // 900 위 상세 창에 띄운 카드에 테
  }

  // ── 회의록 카드 ── sync는 row.id로 짝짓는다. 회의록의 열쇠는 회의id
  function makeMin(x) {
    const id = x.row.id;
    const li = Ui.swRow('', () => MinutePage.edit(id), () => {
      const m = Api.data.tabs.일정.find(r => r.id === id);
      if (m) Ui.removed(m.이름, { 회의록: [{ 회의id: id, 지움: '1' }] }, '"' + m.이름 + '" 회의록을 지웠어요');
    });
    li.classList.add('gl', 'mcw');
    li.querySelector('.front').innerHTML = '<button type="button" class="mcb"><span class="mdt"></span><span class="mtl"></span><span class="mfl"></span></button>';
    li.querySelector('.front').firstChild.addEventListener('click', () => MinutePage.open(id));
    return li;
  }
  function fillMin(li, x) {
    const mt = x.m.mt, first = firstLine(x.m.row.본문), name = when(mt) + ' ' + mt.이름;
    put(li.querySelector('.mdt'), when(mt));
    put(li.querySelector('.mtl'), mt.이름);
    put(li.querySelector('.mfl'), first);
    li.classList.toggle('off', !x.hit); // 찾는 말에 맞지 않으면 접힌다
    li.inert = !x.hit;
    li.querySelector('.mcb').setAttribute('aria-label', name + ', ' + first + ', 회의록 보기');
    acts(li, name + ' 회의록');
    li.classList.toggle('sel', Ui.pane() === $('mnp') && MinutePage.current() === mt.id);
  }
  function drawMinutes(d) {
    const s = q.value.trim(), hits = new Set(searchMinutes(d.tabs, s).map(x => x.row.회의id));
    Ui.sync(mlist, searchMinutes(d.tabs, '').map(m => ({ row: { id: m.row.회의id }, m, hit: hits.has(m.row.회의id) })), makeMin, fillMin, Ui.fold);
    const none = $('mn-none');
    none.hidden = hits.size > 0;
    put(none, s ? '"' + s + '"에 맞는 회의록이 없어요' : '아직 회의록이 없어요');
    put($('mn-live'), s ? '회의록 ' + hits.size + '개' : '');
  }

  function draw(d) {
    today = todayYmd();
    main.classList.remove('wait');
    const g = meetingGroups(d.tabs, today), aw = awaitingMinutes(d.tabs, today);
    wait = new Set(aw.map(r => r.id));
    $('mt-wait').hidden = !aw.length;
    put($('mt-wt'), '회의록을 기다리는 회의 ' + aw.length + '개');
    waitFirst = aw.length ? aw[0].id : '';
    Ui.sync(tbdL, g.tbd, makeRow, fillRow(false), Ui.fold);
    $('mt-tbdf').classList.toggle('shut', !g.tbd.length); // 마지막 줄이 접히는 동안 머리와 판도 함께 접힌다
    Ui.sync(nextL, g.upcoming.slice(0, 1), makeCard, fillCard, Ui.fold);
    Ui.sync(upL, g.upcoming.slice(1), makeRow, fillRow(true), Ui.fold);
    upL.hidden = !upL.children.length;
    $('mt-none').hidden = nextL.children.length > 0; // 접히는 중인 카드도 셈한다
    Ui.sync(pastL, g.past, makeRow, fillRow(false), Ui.fold);
    pastL.hidden = !pastL.children.length;
    $('mt-pnone').hidden = pastL.children.length > 0;
    drawMinutes(d);
  }

  // 두 칸 갈아 끼우기: 나가는 칸은 옆으로 비키며 사라지고(아래 칸은 480ms 뒤 높이를 내준다) 들어오는 칸이 떠오른다
  function showSide() {
    panes.forEach((p, i) => { p.classList.toggle('off', i !== side); p.inert = i !== side; });
  }
  segEl.addEventListener('click', e => {
    const i = Array.from(segEl.querySelectorAll('button')).indexOf(e.target.closest('button'));
    if (i < 0 || i === side) return;
    Ui.buzz();
    Ui.shut();
    side = i;
    showSide();
  });
  let waitFirst = '';
  $('mt-wait').addEventListener('click', () => { if (waitFirst) MeetingPage.open(waitFirst); });
  q.addEventListener('input', () => { Ui.shut(); if (Api.data) drawMinutes(Api.data); });
  showSide();

  Ui.screen('meetings', {
    fab() { if (side) MinutePage.edit(); else Edit.open({ kind: '회의' }); },
    render: draw,
  });
})();
