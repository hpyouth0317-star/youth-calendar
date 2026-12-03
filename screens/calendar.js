'use strict';
// 달력 탭(설계서 7절 ④, 시안 M-calendar · 구성 P-calendar). 머리는 행사·회의 탭과 같은 꼴 → [월 | 한 해].
// 월: 달 이름 양옆 단추와 옆으로 밀기로 달을 넘긴다(손가락을 1:1로 따라오고 끝 달에서는 고무줄, 동작 줄이기에서는 페이드).
//   띠(#cl-track)에 이전·이번·다음 달 판 셋을 나란히 두고, 넘긴 뒤에 판을 다시 채운다. 판 높이는 그 달의 주 수만큼.
//   칸은 월요일부터(logic.js monthGrid), 점 셋(행사 강조색 · 회의 테두리 · 안 끝난 마감 작은 회색). 오늘은 테, 고른 날은 채움.
//   처음에는 오늘이 골라져 있고, 달을 넘기면 이번 달은 오늘 · 아니면 점이 있는 첫날 · 없으면 1일(logic.js firstBusy).
//   고른 날의 목록: 행사·회의 줄(누르면 상세), 마감 할 일(행사 상세와 같은 줄: 완료 · 밀어서 수정·지우기), 없으면 "이날은 일정이 없어요".
// 한 해: 지금 보는 달의 임기 해(12월~11월)에 시작하는 행사를 달마다 묶는다(logic.js yearRows). 빈 달은 숨기고 아래 한 줄로만 알린다.
// + 단추: 고른 날짜를 미리 넣은 추가 판(Edit.open({ date })). 넘길 수 있는 달은 logic.js calSpan.

(() => {
  const $ = id => document.getElementById(id);
  const main = document.querySelector('[data-screen="calendar"]');
  const wrap = $('cl-wrap'), track = $('cl-track'), panels = Array.from(track.children), day = $('cl-day'), view = $('cl-view');
  const links = $('cl-links'), tds = $('cl-tds');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const ROW = 52; // 한 주 높이(CSS .day와 같게)
  let today = todayYmd();
  let ym = today.slice(0, 7), sel = today, mode = 0; // mode 0 월 · 1 한 해
  let busy = false, swiped = 0, listT = 0, viewT = 0;

  const put = (el, s) => { if (el.textContent !== s) el.textContent = s; };
  const ymOf = (y, m) => y + '-' + String(m).padStart(2, '0');
  const parts = s => s.split('-').map(Number);
  const span = () => calSpan(Api.data ? Api.data.tabs : { 일정: [], 항목: [] }, today);
  const weeks = m => { const [y, mo] = parts(m); return monthGrid({}, y, mo, today).length; };

  // ── 달 판 ── 판의 달이 바뀔 때만 칸을 새로 만들고, 그 밖에는 이름표와 점만 고쳐 쓴다(누른 칸의 초점이 남게)
  function build(p, m) {
    p.dataset.ym = m;
    p.textContent = '';
    if (!m) return;
    const [y, mo] = parts(m);
    p.setAttribute('aria-label', fmtMonth(m));
    for (const c of monthGrid({}, y, mo, today).flat()) {
      if (!c.inMonth) { const s = document.createElement('span'); s.className = 'cbl'; s.setAttribute('aria-hidden', 'true'); p.append(s); continue; }
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'day';
      b.dataset.d = c.ymd;
      b.innerHTML = '<span class="n"></span><span class="cdots" aria-hidden="true"><span class="cdt cev"></span><span class="cdt cmt"></span><span class="cdt cdl"></span></span>';
      b.firstChild.textContent = c.day;
      p.append(b);
    }
  }
  function paint(p, live) {
    const m = p.dataset.ym;
    p.inert = !live;
    p.setAttribute('aria-hidden', !live);
    if (!m || !Api.data) return;
    const [y, mo] = parts(m);
    for (const c of monthGrid(Api.data.tabs, y, mo, today).flat()) {
      const b = c.inMonth && p.querySelector('[data-d="' + c.ymd + '"]');
      if (!b) continue;
      const on = c.ymd === sel, said = [];
      b.className = 'day' + (c.ymd < today ? ' past' : '') + (c.isToday ? ' today' : '') + (on ? ' sel' : '');
      const [e, t, d] = b.lastChild.children;
      e.hidden = !c.ev; t.hidden = !c.mt; d.hidden = !c.due;
      if (c.ev) said.push('행사 ' + c.n.ev);
      if (c.mt) said.push('회의 ' + c.n.mt);
      if (c.due) said.push('마감 ' + c.n.due);
      b.setAttribute('aria-pressed', on);
      if (c.isToday) b.setAttribute('aria-current', 'date'); else b.removeAttribute('aria-current');
      b.setAttribute('aria-label', fmtLong(c.ymd, c.ymd) + (c.isToday ? ', 오늘' : '') + ', ' + (said.length ? said.join(', ') : '일정 없음'));
    }
  }
  // 띠를 지금 달 자리(가운데 판)에 둔다. 판의 달이 다르면 새로 만든다
  function grid() {
    const s = span();
    [addMonth(ym, -1), ym, addMonth(ym, 1)].forEach((m, i) => {
      const want = m >= s.from && m <= s.to ? m : '';
      if (panels[i].dataset.ym !== want) build(panels[i], want);
      paint(panels[i], i === 1);
    });
    wrap.style.height = weeks(ym) * ROW + 'px';
    put($('cl-t'), fmtMonth(ym));
    $('cl-today').hidden = ym === today.slice(0, 7);
    $('cl-pv').disabled = ym <= s.from;
    $('cl-nx').disabled = ym >= s.to;
  }

  // ── 고른 날의 목록 ──
  function makeLink(x) {
    const li = document.createElement('li');
    li.innerHTML = '<button type="button" class="lrow"><span class="cmk" aria-hidden="true"></span><span class="ltx"><span class="lt"></span><span class="ls"></span></span><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#5C6470" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></button>';
    li.firstChild.addEventListener('click', () => (x.row.종류 === '행사' ? EventPage : MeetingPage).open(x.row.id));
    return li;
  }
  function fillLink(li, x) {
    const r = x.row, ev = r.종류 === '행사', tag = leftTag(r.날짜, ev ? r.끝날 : '', today);
    const bits = (!ev && r.시간 ? [fmtTime(r.시간)] : []).concat(tag);
    li.querySelector('.cmk').className = 'cmk ' + (ev ? 'cev' : 'cmt');
    put(li.querySelector('.lt'), r.이름);
    put(li.querySelector('.ls'), r.종류 + ' · ' + bits.join(' · '));
    li.firstChild.setAttribute('aria-label', r.이름 + ', ' + r.종류 + ', ' + bits.join(', ') + ', 자세히 보기');
  }
  function list(d) {
    const it = dayItems(d.tabs, sel);
    put($('cl-dh'), fmtDay(sel) + (sel === today ? ' · 오늘' : ''));
    Ui.sync(links, it.events.concat(it.meetings).map(row => ({ row })), makeLink, fillLink, n => n.remove());
    Ui.sync(tds, it.todos.map(row => ({ row })), EventPage.todoRow.make, EventPage.todoRow.fill, Ui.fold);
    links.hidden = !links.children.length;
    tds.hidden = !tds.children.length; // 접히는 중인 줄도 셈한다
    $('cl-none').hidden = !links.hidden || !tds.hidden;
  }
  // 날 고르기: 목록이 살짝 사라졌다가(150ms) 그날 것으로 떠오른다
  function pick(ymd) {
    sel = ymd;
    for (const p of panels) paint(p, p === panels[1]);
    Ui.shut();
    day.classList.add('out');
    clearTimeout(listT);
    listT = setTimeout(() => { if (Api.data) list(Api.data); day.classList.remove('out'); }, 150);
  }

  // ── 한 해 ──
  function year(d) {
    const t = termOf(ym + '-01'), box = $('cl-yl'), rows = yearRows(d.tabs, t.year).filter(g => g.events.length);
    box.textContent = '';
    for (const g of rows) {
      const sec = document.createElement('section'), h = document.createElement('h2'), ul = document.createElement('ul');
      h.className = 'sh';
      h.textContent = g.year + '년 ' + g.month + '월';
      ul.className = 'gl cl-lk';
      ul.setAttribute('role', 'list'); // 사파리는 점 없는 목록을 목록으로 읽지 않는다(몇 개인지 알리지 않음)
      for (const r of g.events) {
        const li = document.createElement('li');
        li.innerHTML = '<button type="button" class="lrow"><span class="lt cl-yt" aria-hidden="true"></span><span class="cl-yd" aria-hidden="true"></span><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#5C6470" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></button>';
        const b = li.firstChild;
        b.children[0].textContent = r.이름;
        b.children[1].textContent = fmtDays(r.날짜, r.끝날);
        b.setAttribute('aria-label', fmtRange(r.날짜, r.끝날) + ', ' + r.이름 + ', ' + leftTag(r.날짜, r.끝날, today) + ', 자세히 보기');
        b.addEventListener('click', () => EventPage.open(r.id));
        ul.append(li);
      }
      sec.append(h, ul);
      box.append(sec);
    }
    put($('cl-yn'), !rows.length ? t.year + '년 12월부터 ' + (t.year + 1) + '년 11월까지 행사가 아직 없어요' : rows.length < 12 ? '나머지 달은 아직 비어 있어요' : '');
    $('cl-yn').hidden = rows.length === 12;
  }

  function draw(d) {
    today = todayYmd();
    main.classList.remove('wait');
    if (!busy) grid();
    if (mode) year(d); else list(d);
  }

  // ── 달 넘기기 ──
  const at = dx => { track.style.transform = 'translateX(calc(-100% + ' + dx.toFixed(1) + 'px))'; };
  function fade(m) {
    busy = true;
    wrap.classList.add('out');
    setTimeout(() => { ym = m; busy = false; grid(); wrap.classList.remove('out'); }, 150);
  }
  function go(dir, to) {
    const m = addMonth(ym, dir), s = span();
    if (busy || m < s.from || m > s.to) return;
    Ui.buzz();
    pick(to || firstBusy(Api.data ? Api.data.tabs : {}, m, today));
    if (reduce.matches) return fade(m);
    busy = true;
    track.style.transform = 'translateX(' + (-1 - dir) * 100 + '%)';
    wrap.style.height = weeks(m) * ROW + 'px';
    setTimeout(() => {
      ym = m;
      track.classList.add('drag');
      at(0);
      busy = false;
      grid();
      requestAnimationFrame(() => requestAnimationFrame(() => track.classList.remove('drag')));
    }, 480);
  }
  $('cl-pv').addEventListener('click', () => go(-1));
  $('cl-nx').addEventListener('click', () => go(1));
  // 오늘로: 옆 달이면 밀어서, 더 멀면 페이드로 건너뛴다
  $('cl-today').addEventListener('click', () => {
    const [ty, tm] = parts(today), [y, m] = parts(ym), n = (ty - y) * 12 + tm - m;
    if (busy) return;
    if (Math.abs(n) === 1) return go(n, today);
    Ui.buzz();
    pick(today);
    if (n) fade(today.slice(0, 7));
  });
  track.addEventListener('click', e => {
    const b = e.target.closest('.day');
    if (!b || performance.now() < swiped || b.dataset.d === sel) return;
    Ui.buzz();
    pick(b.dataset.d);
  });

  // 옆으로 밀기: 손가락을 1:1로 따라오고 끝 달에서는 고무줄(Hand 셈). 놓는 속도까지 보아 넘길지 정한다.
  // 동작 줄이기에서는 판이 따라오지 않고, 놓으면 페이드로 넘어간다
  let md = null;
  const stamp = x => ({ at: x, t: performance.now() });
  wrap.addEventListener('pointerdown', e => {
    if (e.button || busy) return;
    md = { x0: e.clientX, y0: e.clientY, dx: 0, on: false, h: [stamp(e.clientX)], id: e.pointerId };
  });
  wrap.addEventListener('pointermove', e => {
    const d = md;
    if (!d || e.pointerId !== d.id) return;
    const raw = e.clientX - d.x0, dy = e.clientY - d.y0;
    if (!d.on) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(raw)) { md = null; return; } // 세로 스크롤이다
      if (Math.abs(raw) < 8) return;
      d.on = true;
      track.classList.add('drag');
      try { wrap.setPointerCapture(d.id); } catch (er) {}
    }
    const s = span();
    let dx = raw;
    if ((dx > 0 && ym <= s.from) || (dx < 0 && ym >= s.to)) dx = Math.sign(dx) * Hand.rubber(Math.abs(dx)) * 0.35;
    d.dx = dx;
    d.h.push(stamp(e.clientX)); if (d.h.length > 6) d.h.shift();
    if (!reduce.matches) at(dx);
  });
  const up = e => {
    const d = md;
    if (!d || e.pointerId !== d.id) return;
    md = null;
    if (!d.on) return;
    swiped = performance.now() + 60; // 끈 뒤에 따라오는 click은 날 고르기가 아니다
    track.classList.remove('drag');
    const p = Hand.lands(d.dx, Hand.speed(d.h)), dir = p < -120 ? 1 : p > 120 ? -1 : 0, m = addMonth(ym, dir), s = span();
    if (dir && m >= s.from && m <= s.to) go(dir);
    else at(0);
  };
  wrap.addEventListener('pointerup', up);
  wrap.addEventListener('pointercancel', up);

  // [월 | 한 해]: 살짝 사라졌다가(150ms) 다른 보기로 떠오른다
  $('cl-seg').addEventListener('click', e => {
    const i = Array.from($('cl-seg').querySelectorAll('button')).indexOf(e.target.closest('button'));
    if (i < 0 || i === mode) return;
    Ui.buzz();
    Ui.shut();
    mode = i;
    view.classList.add('out');
    clearTimeout(viewT);
    viewT = setTimeout(() => {
      $('cl-mo').hidden = mode === 1;
      $('cl-yr').hidden = mode === 0;
      if (Api.data) draw(Api.data);
      view.classList.remove('out');
    }, 150);
  });

  at(0);
  grid(); // 받기 전에도 날짜 칸은 보인다(점 자리는 .wait 동안 비운다)
  Ui.screen('calendar', {
    fab() { Edit.open({ date: sel }); },
    render: draw,
  });
})();
