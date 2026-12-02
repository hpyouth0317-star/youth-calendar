'use strict';
// 빠른 찾기(사용자 2026-12-02). 맨 위 줄의 돋보기(.find-b — 어느 화면이든 이 클래스만 달면 된다)를 누르면
// 단추 아래로 찾기 창(#fd)이 열리고 글 칸에 곧바로 초점이 간다. 아이폰은 누름 안에서 focus를 불러야 키보드가 뜬다:
// 누름 처리 안에서 Ui.pop → Ui.open이 그 자리에서 글 칸(data-first)에 focus를 부른다.
// 폰은 좌우 12를 띄우고 위에서 내려오는 판, 640 위는 단추 오른쪽 끝에 맞춘 폭 480 창. 알림·프로필 창과 같은 재료·움직임.
// 고르기·정렬·종류 셈·거르기는 logic.js(searchAll · kindCounts · pickKind). 여기서는 그리기와 누름만.
// 닫기: 닫기 단추 · Esc · 창 밖 · 뒤로 가기(열 때 기록 한 칸을 쌓는다, Ui.stack).

(() => {
  const $ = id => document.getElementById(id);
  const panel = $('fd'), inp = $('fd-in'), clr = $('fd-x'), chips = $('fd-k'), list = $('fd-list'), msg = $('fd-msg'), live = $('fd-live'), body = $('fd-b');
  const WHEN = { up: '오늘과 앞으로', past: '지난', none: '날짜 없음' };
  let kind = '전체', wait = 0;

  // 결과를 누르면 갈 곳. 이 함수 한 곳에서만 고른다. 할 일을 돌려주면 창을 닫은 뒤에 부르고, null이면 아무 일 없다.
  function target(x) {
    switch (x.kind) {
      case '행사': return () => Home.event(x.row.id);                // P11: 행사 상세로
      case '회의': return () => Edit.open({ id: x.row.id });         // P14: 회의 상세로
      case '사안': return () => Edit.open({ id: x.row.일정id });     // 사안은 그 회의의 수정 판에서 고친다. P14: 회의 상세로
      case '할 일': return () => Edit.open({ id: (x.parent || x.row).id }); // 체크리스트 줄은 그 할 일
      default: return null;                                          // 회의록: P15에서 회의록 페이지로
    }
  }

  // 맞은 곳은 <b>로. 글은 조각마다 textContent(문자열 append)로만 넣는다
  function marks(el, parts) {
    el.textContent = '';
    for (const p of parts) {
      if (!p.b) { el.append(p.t); continue; }
      const b = document.createElement('b');
      b.textContent = p.t;
      el.append(b);
    }
  }

  function row(x) {
    const li = document.createElement('li'), b = document.createElement('button');
    b.type = 'button';
    b.className = 'prow fd-r';
    b.innerHTML = '<span class="fd-a"><span class="fd-tag"></span><span class="tt"></span></span><span class="fd-s"></span><span class="fd-n"></span><span class="due"></span>';
    const [a, s, n, due] = b.children;
    a.firstChild.textContent = x.kind;
    marks(a.lastChild, x.tp);
    a.lastChild.classList.toggle('on', x.done);
    s.textContent = x.sub;
    s.hidden = !x.sub;
    marks(n, x.np);
    n.hidden = !x.np.length;
    due.textContent = x.status.text;
    due.className = 'due ' + x.status.tone;
    due.hidden = !x.status.text;
    b.addEventListener('click', () => { const f = target(x); if (f) Ui.close(panel, f); });
    li.append(b);
    return li;
  }

  function draw() {
    const q = inp.value.trim(), all = searchAll(Api.data.tabs, q, todayYmd()), p = pickKind(all, kind);
    kind = p.kind;
    clr.hidden = !inp.value;
    // 종류 칩: 결과에 있는 종류만. 다시 그려도 밀어 둔 자리와 초점은 지킨다
    const x0 = chips.scrollLeft, had = chips.contains(document.activeElement) && document.activeElement.dataset.k;
    chips.textContent = '';
    for (const c of all.length ? kindCounts(all) : []) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'pill press';
      b.dataset.k = c.kind;
      b.textContent = c.kind + ' ' + c.n;
      b.classList.toggle('on', c.kind === kind);
      b.setAttribute('aria-pressed', c.kind === kind);
      chips.append(b);
    }
    chips.hidden = !all.length;
    chips.scrollLeft = x0;
    if (had) (chips.querySelector('[data-k="' + had + '"]') || chips.firstChild).focus({ preventScroll: true });
    // 결과: 오늘과 앞으로 → 지난 → 날짜 없음, 묶음이 바뀔 때 머리
    list.textContent = '';
    let when = '';
    for (const x of p.list) {
      if (x.when !== when) {
        when = x.when;
        const li = document.createElement('li');
        li.innerHTML = '<h3 class="sh"></h3>';
        li.firstChild.textContent = WHEN[when];
        list.append(li);
      }
      list.append(row(x));
    }
    msg.hidden = all.length > 0;
    msg.textContent = q ? '맞는 기록이 없어요' : '완료한 것, 지난 것까지 날짜순으로 찾아요';
    live.textContent = !q ? '' : all.length ? (kind === '전체' ? '' : kind + ' ') + p.list.length + '개' : '맞는 기록이 없어요';
  }

  // 키보드가 올라오면(보이는 높이가 줄면) 창 아래끝을 보이는 곳 안으로. 넘친 결과도 끝까지 스크롤된다
  const vv = window.visualViewport;
  function fit() {
    if (!vv || !panel.classList.contains('on')) return;
    panel.style.maxHeight = Math.max(160, vv.offsetTop + vv.height - parseFloat(panel.style.getPropertyValue('--top')) - 24) + 'px';
  }
  if (vv) vv.addEventListener('resize', fit);

  document.addEventListener('click', e => {
    const b = e.target.closest('.find-b');
    if (!b || !Api.data) return;
    inp.value = '';
    kind = '전체';
    draw();
    Ui.pop(panel, b, v => Ui.unstack(typeof v === 'function' ? v : null)); // 글 칸에 초점(키보드)
    Ui.stack(() => Ui.close(panel));
    fit();
  });
  inp.addEventListener('input', () => {
    clearTimeout(wait);
    wait = setTimeout(() => { body.scrollTop = 0; draw(); }, 100);
  });
  // 폰에서 검색 키를 누르면 키보드를 내려 결과를 넓게 본다
  inp.addEventListener('keydown', e => { if (e.key === 'Enter' && matchMedia('(pointer: coarse)').matches) inp.blur(); });
  clr.addEventListener('click', () => { inp.value = ''; draw(); inp.focus(); });
  $('fd-c').addEventListener('click', () => Ui.close(panel));
  chips.addEventListener('click', e => {
    const b = e.target.closest('[data-k]');
    if (!b) return;
    kind = b.dataset.k === kind ? '전체' : b.dataset.k; // 고른 칩을 다시 누르면 전체
    body.scrollTop = 0;
    draw();
  });
  // 열린 채 자료가 바뀌면(다른 분의 저장) 다시 고른다
  Ui.watch(() => { if (panel.classList.contains('on')) draw(); });
})();
