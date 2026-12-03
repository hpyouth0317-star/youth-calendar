'use strict';
// 회의록 페이지(설계서 7절 ⑨, 시안 M-minute · 구성 P-minute). 다른 화면은 MinutePage.open(회의id)만 부른다.
// 판(#mnp)은 행사 상세와 같은 틀(.sheet.hs.evp)을 입는다: 폰은 오른쪽에서 밀려 들어오는 한 장(뒤로 가기로 닫힘), 640~900은 밀려 나오는 판, 900 위는 오른쪽 상세 창.
// 회의록마다 한 장(.mpg: 날짜 · 제목 · 본문 문단)을 띠(.mnp-strip)에 나란히 두고, 옆으로 밀어 이전·다음으로 넘긴다(끝에서는 고무줄, Hand 셈).
// 차례는 회의 날짜순(logic.js minuteSeq). 아래 "이전 회의록"·"다음 회의록" 단추(넘어갈 회의 이름), 위 막대에 위치(3 / 4).
// 넘어가면 읽어 주는 글로 알린다. 본문은 문단(logic.js paras)마다 textContent로만 넣는다.
// 위 막대 "수정"과 MinutePage.edit(새 회의록·수정)는 회의록 쓰기·수정(screens/minute-edit.js, MinuteEdit.open)을 연다.
// 장 맨 아래 "회의록 지우기"와 MinutePage.remove(회의 상세 · 회의록 수정 판도 부른다): 확인 판 → 4초 되돌리기. 회의는 남고, 보던 회의록이 지워지면 페이지는 닫힌다.

const MinutePage = (() => {
  const $ = id => document.getElementById(id);
  const page = $('mnp'), strip = $('mnp-strip'), nav = $('mnp-nav'), pv = $('mnp-pv'), nx = $('mnp-nx'), live = $('mnp-live'), toastEl = $('toast'), bar = $('tabbar');
  let seq = [], idx = 0, key = '', mtId = '';
  const put = (el, s) => { if (el.textContent !== s) el.textContent = s; };
  const label = x => x ? (x.mt.날짜 ? Number(x.mt.날짜.slice(5, 7)) + '/' + Number(x.mt.날짜.slice(8)) + ' ' : '') + x.mt.이름 : '없어요';
  const full = x => fmtFull(x.mt.날짜) + ' ' + x.mt.이름;
  const cur = () => strip.children[idx];

  // 회의록이 바뀌었을 때만 장을 다시 만든다(다른 분의 저장이 와도 읽던 자리가 튀지 않게)
  function build() {
    seq = minuteSeq(Api.data.tabs);
    const k = JSON.stringify(seq.map(x => [x.mt.id, x.mt.이름, x.mt.날짜, x.row.본문]));
    if (k === key) return;
    key = k;
    strip.textContent = '';
    seq.forEach((x, i) => {
      const a = document.createElement('article');
      a.className = 'mpg';
      a.style.left = i * 100 + '%';
      a.setAttribute('aria-labelledby', 'mnp-h' + i);
      a.innerHTML = '<p class="mpg-d"></p><h2 class="mpg-t h2l"></h2><div class="mpg-b"></div><button type="button" class="press evp-del mpg-x">회의록 지우기</button>';
      a.firstChild.textContent = fmtFull(x.mt.날짜);
      a.children[1].id = 'mnp-h' + i;
      a.children[1].textContent = x.mt.이름;
      for (const t of paras(x.row.본문)) { const p = document.createElement('p'); p.textContent = t; a.children[2].append(p); }
      a.lastChild.addEventListener('click', () => remove(x.mt.id));
      a.addEventListener('scroll', onScroll, { passive: true });
      strip.append(a);
    });
  }

  // 지금 장을 보인다. say가 참이면 넘어간 것을 읽어 준다
  function show(say) {
    const x = seq[idx], p = seq[idx - 1], n = seq[idx + 1];
    mtId = x.mt.id;
    Array.from(strip.children).forEach((a, i) => { a.classList.toggle('off', i !== idx); a.inert = i !== idx; });
    strip.style.transform = 'translateX(' + (-idx * 100) + '%)';
    page.setAttribute('aria-labelledby', 'mnp-h' + idx);
    put($('mnp-nt'), x.mt.이름);
    put($('mnp-pos'), idx + 1 + ' / ' + seq.length);
    $('mnp-ed').setAttribute('aria-label', full(x) + ' 회의록 수정');
    pv.disabled = !p;
    nx.disabled = !n;
    put($('mnp-pvn'), label(p));
    put($('mnp-nxn'), label(n));
    pv.setAttribute('aria-label', p ? '이전 회의록, ' + full(p) : '이전 회의록 없음');
    nx.setAttribute('aria-label', n ? '다음 회의록, ' + full(n) : '다음 회의록 없음');
    if (say) live.textContent = full(x) + ' 회의록';
    onScroll();
  }
  function go(i) {
    if (i < 0 || i >= seq.length || i === idx) return;
    Ui.buzz();
    idx = i;
    show(true);
  }

  // 위 막대: 지금 장이 맨 위면 투명, 내리면 유리 + 아래 선. 제목이 막대 밑으로 들어가면 작은 제목
  function onScroll() {
    const a = cur();
    if (!a) return;
    nav.classList.toggle('glass', a.scrollTop > 2);
    $('mnp-nt').classList.toggle('on', a.children[1].getBoundingClientRect().bottom < nav.getBoundingClientRect().bottom);
  }

  // ── 옆으로 밀기: 손가락을 1:1로 따라오고, 끝에서는 고무줄. 놓는 속도까지 보아 넘길지 정한다 ──
  let drag = null;
  const stamp = at => ({ at, t: performance.now() });
  strip.addEventListener('pointerdown', e => {
    if (e.button || seq.length < 1) return;
    drag = { x0: e.clientX, y0: e.clientY, x: 0, on: false, h: [stamp(e.clientX)], id: e.pointerId };
  });
  strip.addEventListener('pointermove', e => {
    const d = drag;
    if (!d || e.pointerId !== d.id) return;
    const dx = e.clientX - d.x0, dy = e.clientY - d.y0;
    if (!d.on) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { drag = null; return; } // 세로 스크롤이다
      if (Math.abs(dx) < 8) return;
      d.on = true;
      strip.classList.add('drag');
      try { strip.setPointerCapture(d.id); } catch (er) {}
    }
    let x = dx;
    if ((idx === 0 && x > 0) || (idx === seq.length - 1 && x < 0)) x = Math.sign(x) * Hand.rubber(Math.abs(x)) * 0.5;
    d.x = x;
    d.h.push(stamp(e.clientX)); if (d.h.length > 6) d.h.shift();
    strip.style.transform = 'translateX(calc(' + (-idx * 100) + '% + ' + x.toFixed(1) + 'px))';
  });
  const up = e => {
    const d = drag;
    if (!d || e.pointerId !== d.id) return;
    drag = null;
    if (!d.on) return;
    strip.classList.remove('drag');
    const p = Hand.lands(d.x, Hand.speed(d.h));
    const i = p < -110 ? idx + 1 : p > 110 ? idx - 1 : idx;
    if (i >= 0 && i < seq.length && i !== idx) go(i); else show(false);
  };
  strip.addEventListener('pointerup', up);
  strip.addEventListener('pointercancel', up);
  pv.addEventListener('click', () => go(idx - 1));
  nx.addEventListener('click', () => go(idx + 1));

  function open(id) {
    if (!Api.data) return;
    build();
    const i = seq.findIndex(x => x.mt.id === id);
    if (i < 0) { Ui.toast('다른 분이 지운 회의록이에요.', null, null, 4000); return; }
    const already = page.classList.contains('on'), was = mtId;
    idx = i;
    live.textContent = '';
    show(false);
    cur().scrollTop = 0;
    onScroll();
    if (already) {
      if (was !== id) { page.classList.remove('swap'); void page.offsetWidth; page.classList.add('swap'); }
      Ui.paneShut(false);
      Ui.into(page);
      return;
    }
    const modal = !Ui.wide();
    Ui.detail(page, v => {
      mtId = '';
      toastEl.classList.toggle('low', bar.hidden);
      if (modal) Ui.unstack(typeof v === 'function' ? v : null);
    }, () => open(id));
    if (modal) { Ui.stack(() => Ui.close(page)); toastEl.classList.add('low'); }
    Ui.paneShut(false);
  }

  // 회의록 지우기: 확인 판에서 "지우기"를 고르면 before(수정 판 닫기 등)를 부르고 회의록 줄만 지운다(4초 되돌리기, 회의는 남는다)
  async function remove(id, before) {
    const m = Api.data && alive(Api.data.tabs).일정.find(r => r.id === id);
    if (!m || !await Ui.confirm(m.이름 + ' 회의록을 지울까요?', '회의는 그대로 남아요.', '지우기')) return;
    if (before) before();
    Ui.removed(m.이름, { 회의록: [{ 회의id: id, 지움: '1' }] }, '"' + m.이름 + '" 회의록을 지웠어요');
  }

  // 회의록 쓰기·수정(screens/minute-edit.js). id 회의록(회의id)을 고치기, 없으면 새 회의록. meetingId는 회의 상세에서 그 회의의 날짜·제목을 채워 열 때
  const edit = (id, meetingId) => MinuteEdit.open(id, meetingId);

  $('mnp-back').addEventListener('click', () => Ui.close(page));
  $('mnp-ed').addEventListener('click', () => edit(mtId));

  // 자료가 바뀌면(지움·다른 분의 저장) 장을 다시 맞춘다. 보던 회의록이 지워졌으면(여기서든 다른 곳에서든) 닫는다
  Ui.watch(() => {
    if (!mtId || !page.classList.contains('on')) return;
    const id = mtId;
    build();
    idx = seq.findIndex(x => x.mt.id === id);
    if (idx < 0) { idx = 0; Ui.close(page); return; }
    show(false);
  });

  return { open, edit, remove, current: () => mtId };
})();
