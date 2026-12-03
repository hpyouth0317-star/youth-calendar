'use strict';
// 행사 탭(설계서 7절 ⑤, 시안 M-events · 구성 P-events). 제목 옆 해 단추(임기 해), [예정 | 종료], 카드.
// 고르기는 logic.js(eventsOf · eventTerms · termOf). 예정에서 가장 가까운 카드는 틴트 유리(.hot).
// 카드를 누르면 행사 상세(900 위는 상세 창에 띄운 카드에 테 .sel), 밀면 수정·지우기(Ui.swRow). 해·예정/종료를 바꾸면 목록이 살짝 사라졌다 떠오른다(.swap.out).

(() => {
  const $ = id => document.getElementById(id);
  const main = document.querySelector('[data-screen="events"]');
  const list = $('ev-list'), box = $('ev-box'), yrB = $('ev-yr'), segEl = $('ev-seg');
  let today = todayYmd();
  let year = termOf(today).year, mode = '예정', swapT = 0;

  const put = (el, s) => { if (el.textContent !== s) el.textContent = s; };

  function makeCard(x) {
    const id = x.row.id;
    const li = Ui.swRow('', () => Edit.open({ id }), () => {
      const r = Api.data.tabs.일정.find(e => e.id === id);
      if (r) Ui.removed(r.이름, { 일정: [{ id, 지움: '1' }] });
    });
    li.classList.add('csw');
    const f = li.querySelector('.front');
    f.classList.add('cfront', 'card');
    f.innerHTML = '<button type="button" class="ci"><span class="dd"><span class="num"></span><span class="sub u">일 남음</span></span><span class="endp">종료</span><span class="nm"></span><span class="sub dt"></span></button>';
    f.firstChild.addEventListener('click', () => EventPage.open(id));
    return li;
  }
  function fillCard(li, x) {
    const r = x.row, up = mode === '예정', soon = x.days > 0, f = li.querySelector('.front');
    const date = fmtRange(r.날짜, r.끝날), left = soon ? x.days + '일 남음' : '오늘';
    f.classList.toggle('hot', !!x.hot);
    li.querySelector('.dd').hidden = !up;
    li.querySelector('.endp').hidden = up;
    put(li.querySelector('.num'), soon ? String(x.days) : '오늘');
    li.querySelector('.u').hidden = !soon;
    put(li.querySelector('.nm'), r.이름);
    put(li.querySelector('.dt'), date);
    f.firstChild.setAttribute('aria-label', r.이름 + ', ' + date + ', ' + (up ? left : '종료') + ', 자세히 보기');
    li.classList.toggle('sel', Ui.pane() === $('evp') && EventPage.current() === r.id); // 900 위 상세 창에 띄운 카드에 테
    li.querySelector('.edit').setAttribute('aria-label', r.이름 + ' 수정');
    li.querySelector('.del').setAttribute('aria-label', r.이름 + ' 지우기');
  }

  function draw(d) {
    today = todayYmd();
    main.classList.remove('wait');
    const t = termOf(year + '-12-01');
    put($('ev-yl'), t.label);
    yrB.setAttribute('aria-label', '해 바꾸기, 지금 ' + t.year + '년 12월부터 ' + (t.year + 1) + '년 11월');
    const items = eventsOf(d.tabs, year, mode, today);
    if (mode === '예정' && items[0]) items[0].hot = true;
    Ui.sync(list, items, makeCard, fillCard, Ui.fold);
    const any = list.children.length > 0; // 접히는 중인 카드도 셈한다
    const cur = termOf(today).year;
    $('ev-none').hidden = any;
    put($('ev-nt'), mode === '종료' ? '종료된 행사가 없어요' : year < cur ? '이 해의 행사는 모두 종료됐어요' : '예정된 행사가 없어요');
    $('ev-ns').hidden = mode === '종료' || year < cur;
    box.setAttribute('aria-label', mode === '예정' ? '예정된 행사' : '종료된 행사');
  }

  // 목록 갈아 끼우기: 살짝 사라졌다가(140ms) 새 목록이 떠오른다
  function swap(change) {
    Ui.buzz();
    Ui.shut();
    box.classList.add('out');
    $('ev-yl').classList.add('out');
    clearTimeout(swapT);
    swapT = setTimeout(() => {
      change();
      list.textContent = '';
      if (Api.data) draw(Api.data);
      box.classList.remove('out');
      $('ev-yl').classList.remove('out');
    }, 150);
  }
  // 해 단추: 자료가 있는 해를 지금 해부터 옛 해 쪽으로 넘기고, 가장 옛 해 다음은 가장 새 해로 돈다
  yrB.addEventListener('click', () => {
    if (!Api.data) return;
    const ys = eventTerms(Api.data.tabs, todayYmd()).sort((a, b) => b - a);
    swap(() => { year = ys[(ys.indexOf(year) + 1) % ys.length]; });
  });
  segEl.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b || b.textContent === mode) return;
    swap(() => { mode = b.textContent; });
  });

  Ui.screen('events', {
    fab() { Edit.open(); },
    render: draw,
  });
})();
