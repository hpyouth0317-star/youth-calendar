'use strict';
// 추가·수정(설계서 7절 ⑩, 시안 M-add · 구성 P-add). 폰은 아래에서 올라오는 판(#ad, Ui.open), 640 위는 가운데 폭 480까지의 창.
// 여는 길(다른 화면은 이것만 부른다):
//   Edit.open()                                   새로 추가(행사부터)
//   Edit.open({ kind, date, link })               미리 채움. kind '행사'·'회의'·'할일', date 'YYYY-MM-DD'(세 종류의 날짜·기한 모두),
//                                                 link 일정id(할 일로 열고 그 일정 알약을 골라 둔다)
//   Edit.open({ id })                             수정. 일정(행사·회의) 또는 할 일의 id. 지금 값이 채워지고 종류는 못 바꾸며 바뀐 칸만 보낸다.
//                                                 다른 분이 이미 지웠으면 열지 않고 "다른 분이 지운 일정이에요."
// 저장은 Api.save 한 번. 서버가 받으면 "저장했어요"가 잠깐 보이고 닫힌다. 실패하면 판을 닫지 않고 적던 것을 그대로 둔다.
// 날짜·시간 셈(달 칸, 기간 고르기, 요약 줄, 바퀴 ↔ 'HH:MM')은 logic.js(monthCells · pickRange · pickLabel · toHm · fromHm)에서만 한다.
// "더 적기" 안 "지난 행사정보 가져오기"·"지난 사안 가져오기"는 screens/import.js의 판을 연다. 가져온 할 일은 줄에 담아 두었다가
// 저장할 때의 행사 시작일로 기한을 옮긴다(moveDue, 설계서 0절 22번). 날짜를 고르기 전에는 기한 미리보기를 숨긴다.

const Edit = (() => {
  const $ = id => document.getElementById(id);
  const sheet = $('ad'), body = $('ad-body'), go = $('ad-go'), nm = $('ad-nm'), dt = $('ad-dt'), grid = $('ad-grid');
  const kindSeg = $('ad-kind'), kindBtns = Array.from(kindSeg.querySelectorAll('button'));
  const KINDS = ['행사', '회의', '할일'];
  const HOLD = { 행사: '예) 겨울 수련회', 회의: '예) 리더회의', 할일: '예) 시상식 상품 사기' };
  const LIM = { name: 60, todo: 200, place: 60 }; // 서버 글자 수 한도(설계서 5절). 80%부터 남은 글자 수를 보인다
  const HINT = { 행사: '장소 · 할 일', 회의: '장소 · 사안', 할일: '일정 · 맡은이 · 체크리스트' }; // 접힌 "더 적기" 옆 안내
  // 줄 목록: 상태 칸 이름 → 목록·더하기 단추·낱말·예시
  const LISTS = {
    todos: { ul: $('ad-tds'), add: $('ad-tds-add'), word: '할 일', hold: '예) 답사 날짜 확정' },
    issues: { ul: $('ad-iss'), add: $('ad-iss-add'), word: '사안', hold: '예) 수련회 금토일로 할지' },
    checks: { ul: $('ad-cks'), add: $('ad-cks-add'), word: '항목', hold: '예) 상장 12장 출력하기', chk: true },
  };
  const tm = $('ad-tm'), more = $('ad-more'), pl = $('ad-pl');
  const ROW = 40; // 바퀴 한 줄 높이(px), CSS .wopt와 같게
  const WHEELS = { ap: ['오전', '오후'], hr: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'], mi: ['00', '10', '20', '30', '40', '50'] };
  const wheels = Array.from(document.querySelectorAll('#ad-wh .wh'));
  let s = null;  // 판의 상태. 열 때 새로 만들고 닫으면 버린다
  let today = todayYmd();
  let doneT = 0;

  const none = () => ({ a: '', b: '' });

  function open(o) {
    o = o || {};
    today = todayYmd();
    s = {
      kind: o.kind || '행사', id: newId(), // id는 열 때 정해 둔다. 다시 하기가 같은 줄을 덮어 겹치지 않게
      orig: null, origKids: [], // 수정할 때: 고치기 전 줄과 딸린 줄(바뀐 칸만 보내려고)
      name: '', dates: { 행사: none(), 회의: none(), 할일: none() },
      cal: false, draft: none(), ym: today.slice(0, 7),
      time: { ap: 1, hr: 0, mi: 0 }, timeSet: false, timeOpen: false, // 바퀴 칸 차례. 손대기 전에는 "시간 미정"
      more: false, place: '', todos: [], issues: [], link: '', owners: [], checks: [],
      tried: false, touched: false, busy: false, saved: false,
    };
    if (o.id && !load(o.id)) { s = null; Ui.toast('다른 분이 지운 일정이에요.', null, null, 4000); return; }
    if (!o.id) {
      if (o.date) for (const k of KINDS) s.dates[k] = { a: o.date, b: '' };
      if (o.link) Object.assign(s, { kind: '할일', link: o.link, more: true });
    }
    nm.value = s.name;
    pl.value = s.place;
    for (const key of Object.keys(LISTS)) drawRows(key);
    drawPicks();
    body.scrollTop = 0;
    $('ad-done').classList.remove('on');
    $('ad-done').setAttribute('aria-hidden', 'true');
    toastOn(false);
    paint();
    Ui.open(sheet, () => { clearTimeout(doneT); s = null; refit(); });
  }
  const refit = Ui.keyboard(sheet, body); // 폰: 키보드가 글 칸을 덮지 않게

  // 수정: 받아 둔 자료에서 그 줄과 딸린 줄을 찾아 s를 채운다. 없으면(지워졌으면) 거짓.
  const kid = r => ({ id: r.id, text: r.내용, done: !!r.끝냄 });
  function load(id) {
    const d = alive(Api.data ? Api.data.tabs : {});
    const ev = d.일정.find(r => r.id === id), td = !ev && d.항목.find(r => r.id === id && isTodo(r));
    const row = ev || td;
    if (!row) return false;
    Object.assign(s, { orig: row, id, kind: ev ? row.종류 : '할일', name: ev ? row.이름 : row.내용 });
    if (ev) {
      s.dates[s.kind] = { a: row.날짜 || '', b: row.끝날 && row.끝날 !== row.날짜 ? row.끝날 : '' };
      s.place = row.장소 || '';
      if (row.시간) { const w = fromHm(row.시간); s.time = { ap: w.ap, hr: w.h - 1, mi: w.m / 10 }; s.timeSet = true; }
      s.origKids = d.항목.filter(r => r.일정id === id && (s.kind === '행사' ? isTodo(r) : r.종류 === '사안'));
      s[s.kind === '행사' ? 'todos' : 'issues'] = s.origKids.map(kid);
    } else {
      s.dates.할일 = { a: row.기한 || '', b: '' };
      s.link = row.일정id || '';
      s.owners = row.맡은이 ? row.맡은이.split(',') : [];
      s.origKids = d.항목.filter(r => r.부모id === id);
      s.checks = s.origKids.map(kid);
    }
    s.more = !!(s.place || s.link || s.owners.length || s.origKids.length);
    return true;
  }

  // ── 그리기: 상태 s에서 판 전체를 맞춘다 ──
  const put = (el, t) => { if (el.textContent !== t) el.textContent = t; };
  const flag = (el, name, on) => el.classList.toggle(name, !!on);

  // 꼭 있어야 하는 칸과 글자 수(설계서 7절 ⑬ 입력 검사). show가 거짓이면 안내는 아직 숨긴다.
  function field(val, max, emptyMsg, show) {
    const n = val.length, over = n > max;
    const err = over ? max + '자까지 쓸 수 있어요' : emptyMsg && !val.trim() ? emptyMsg : '';
    const vis = !!err && (over || show);
    return { bad: !!err, cnt: n + '/' + max, cntHide: n < Math.ceil(max * 0.8), over, err: vis ? err : '' };
  }
  function check() {
    const k = s.kind;
    const name = field(s.name, k === '할일' ? LIM.todo : LIM.name, k === '할일' ? '내용을 적어 주세요' : '이름을 적어 주세요', s.tried || s.touched);
    const dateBad = k === '행사' && !s.dates[k].a;
    const place = field(k === '할일' ? '' : s.place, LIM.place, '', false);
    return { name, dateBad, place, bad: name.bad || dateBad || place.bad };
  }
  function showField(input, cnt, msg, f) {
    put(cnt, f.cnt); cnt.hidden = f.cntHide; flag(cnt, 'over', f.over);
    put(msg, f.err); msg.hidden = !f.err;
    flag(input, 'bad', f.err);
    input.setAttribute('aria-invalid', !!f.err);
  }

  function paint() {
    const k = s.kind, isT = k === '할일', isM = k === '회의';
    const f = check();
    // 종류
    put($('ad-t'), s.orig ? '수정' : '새로 추가');
    kindBtns.forEach((b, i) => { b.setAttribute('aria-pressed', KINDS[i] === k); b.disabled = !!s.orig; }); // 수정할 때는 종류를 못 바꾼다
    kindSeg.querySelector('.thumb').style.transform = 'translateX(' + KINDS.indexOf(k) * 100 + '%)';
    // 이름
    put($('ad-nm-l'), isT ? '내용' : '이름');
    nm.placeholder = HOLD[k];
    showField(nm, $('ad-nm-c'), $('ad-nm-e'), f.name);
    // 날짜(할 일은 기한)
    const d = s.dates[k], val = pickLabel(k, d.a, d.b, today), v = $('ad-dt-v');
    put($('ad-dt-l'), isT ? '기한' : '날짜');
    put(v, val || (isT ? '기한 없음' : isM ? '날짜 미정' : '날짜를 골라 주세요'));
    v.className = val ? '' : 'ph';
    const dateErr = f.dateBad && s.tried;
    $('ad-dt-e').hidden = !dateErr;
    flag(dt, 'bad', dateErr);
    dt.setAttribute('aria-invalid', dateErr);
    dt.setAttribute('aria-expanded', s.cal);
    flag(dt.querySelector('.chev'), 'on', s.cal);
    flag($('ad-cal'), 'on', s.cal);
    if (s.cal) mark();
    // 시간(회의만)
    const tOpen = isM && s.timeOpen, tv = $('ad-tm-v');
    flag($('ad-mt'), 'on', isM);
    put(tv, s.timeSet ? fmtTime(hm()) : '시간 미정');
    tv.className = s.timeSet ? '' : 'ph';
    tm.setAttribute('aria-expanded', tOpen);
    flag(tm.querySelector('.chev'), 'on', tOpen);
    flag($('ad-wh'), 'on', tOpen);
    for (const w of wheels) {
      const k = w.dataset.w, cur = s.time[k];
      Array.from(w.children).forEach((o, i) => { flag(o, 'on', i === cur); o.setAttribute('aria-selected', i === cur); });
      w.setAttribute('aria-activedescendant', 'ad-wh-' + k + '-' + cur);
    }
    // 더 적기
    more.setAttribute('aria-expanded', s.more);
    flag(more.querySelector('.chev'), 'on', s.more);
    flag($('ad-mr'), 'on', s.more);
    put($('ad-more-h'), s.more ? '' : HINT[k]);
    flag($('ad-em'), 'on', !isT);
    flag($('ad-ev'), 'on', k === '행사');
    flag($('ad-is'), 'on', isM);
    showField(pl, $('ad-pl-c'), $('ad-pl-e'), f.place);
    // 가져오기 단추: 가져올 지난 행사(회의)가 있을 때만
    $('ad-imw').hidden = isT || !Import.has(k, s.name.trim(), s.orig ? s.id : '');
    put($('ad-im-t'), k === '행사' ? '지난 행사정보 가져오기' : '지난 사안 가져오기');
    // 가져온 할 일의 기한 미리보기: 행사 날짜를 고른 뒤에만, 지금 고른 시작일로 옮긴 값
    for (const r of s.todos) {
      const el = r.src && $('ad-r-' + r.id) && $('ad-r-' + r.id).parentNode.querySelector('.due');
      if (!el) continue;
      const due = s.dates.행사.a && r.src.due ? dueLabel(moveDue(r.src.due, r.src.start, s.dates.행사.a), today) : null;
      put(el, due ? due.text : '');
      el.className = 'due ' + (due ? due.tone : 'none');
      el.hidden = !due;
    }
    // 할 일: 일정 알약 · 맡은이 칩 · 체크리스트 수
    flag($('ad-tl'), 'on', isT);
    flag($('ad-to'), 'on', isT);
    for (const lb of $('ad-lk').children) { const on = lb.firstChild.value === s.link; lb.firstChild.checked = on; flag(lb, 'on', on); }
    for (const b of $('ad-ow').children) { const on = s.owners.includes(b.dataset.id); flag(b, 'on', on); b.setAttribute('aria-pressed', on); }
    flag($('ad-solo'), 'on', isT && !s.owners.length);
    put($('ad-ck-n'), s.orig && s.checks.length ? s.checks.filter(c => c.done).length + '/' + s.checks.length : ''); // 진행 숫자는 수정할 때만
    // 저장 단추: 꺼져 보여도 누를 수 있다(누르면 빈 칸을 짚어 준다)
    go.setAttribute('aria-disabled', f.bad || s.busy || s.saved);
    flag(go, 'busy', s.busy);
    put(go, s.busy ? '저장하고 있어요' : '저장');
  }

  // ── 종류 ──
  kindSeg.addEventListener('click', e => {
    const i = kindBtns.indexOf(e.target.closest('button'));
    if (i < 0 || !s || KINDS[i] === s.kind) return;
    Object.assign(s, { kind: KINDS[i], cal: false, timeOpen: false, tried: false, touched: false });
    paint();
  });

  // ── 이름 ──
  nm.addEventListener('input', () => { if (!s) return; s.name = nm.value; paint(); });
  nm.addEventListener('blur', () => { if (s && (s.name || s.tried)) { s.touched = true; paint(); } });

  // ── 날짜: 칸을 누르면 그 아래로 달력이 펼쳐진다 ──
  dt.addEventListener('click', () => {
    if (!s) return;
    if (!s.cal) {
      const d = s.dates[s.kind];
      s.draft = { a: d.a, b: d.b };
      s.ym = (d.a || today).slice(0, 7);
      build('');
    }
    s.cal = !s.cal;
    s.timeOpen = false;
    paint();
  });
  // 달 한 장을 새로 만든다. anim은 넘길 때 미끄러지는 쪽(nxA/nxB/pvA/pvB, 두 이름을 번갈아 써야 다시 돈다)
  function build(anim) {
    const mo = fmtMonth(s.ym);
    put($('ad-mo'), mo);
    grid.setAttribute('aria-label', mo);
    grid.textContent = '';
    for (const ymd of monthCells(s.ym)) {
      const cd = document.createElement('div');
      cd.className = 'cd';
      if (ymd) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'dn';
        b.dataset.d = ymd;
        b.textContent = Number(ymd.slice(8));
        cd.append(b);
      }
      grid.append(cd);
    }
    grid.className = 'cg';
    if (anim) { void grid.offsetWidth; grid.classList.add(anim); }
    mark();
  }
  // 고른 날·기간 띠·오늘·지난 날 표시와 요약 줄. 칸은 그대로 두고 이름표만 바꾼다(누른 단추의 초점이 남게)
  function mark() {
    const dr = s.draft, rng = !!(dr.a && dr.b);
    for (const b of grid.querySelectorAll('.dn')) {
      const ymd = b.dataset.d, sel = ymd === dr.a || ymd === dr.b, mid = rng && ymd > dr.a && ymd < dr.b;
      const band = !rng ? '' : ymd === dr.a ? 'bs' : ymd === dr.b ? 'be' : mid ? 'mid' : '';
      const cd = b.parentNode;
      if (cd.className !== ('cd ' + band).trim()) {
        cd.className = ('cd ' + band).trim();
        cd.style.animationDelay = band ? Math.min(diffDays(dr.a, ymd) * 40, 400) + 'ms' : '';
      }
      flag(b, 'on', sel);
      flag(b, 'today', ymd === today);
      flag(b, 'past', ymd < today && !sel);
      b.setAttribute('aria-pressed', sel || mid);
      b.setAttribute('aria-label', fmtLong(ymd, ymd) + (ymd === today ? ', 오늘' : '') + (rng && ymd === dr.a ? ', 시작' : '') + (rng && ymd === dr.b ? ', 끝' : '') + (mid ? ', 기간 안' : ''));
    }
    const sum = pickLabel(s.kind, dr.a, dr.b, today), el = $('ad-sum');
    put(el, sum || '날짜를 눌러 주세요');
    el.className = 'calsum' + (sum ? '' : ' ph');
    const hint = s.kind === '행사' && dr.a ? (rng ? '다시 누르면 새로 골라요' : '다른 날을 누르면 기간이 돼요') : '';
    put($('ad-hint'), hint);
    $('ad-hint').hidden = !hint;
    $('ad-cd').disabled = !dr.a;
    // 날짜 지우기: 회의·할 일에서 지울 날짜가 있을 때만
    const x = $('ad-dt-x');
    put(x, s.kind === '할일' ? '기한 지우기' : '날짜 지우기');
    x.parentNode.hidden = s.kind === '행사' || !(dr.a || s.dates[s.kind].a);
  }
  grid.addEventListener('click', e => {
    const b = e.target.closest('.dn');
    if (!b || !s) return;
    const nd = pickRange(s.draft, b.dataset.d, s.kind === '행사');
    if (nd === s.draft) return;
    s.draft = nd;
    Ui.buzz();
    mark();
  });
  let flip = 'B';
  const turn = step => {
    s.ym = addMonth(s.ym, step);
    flip = flip === 'A' ? 'B' : 'A';
    build((step > 0 ? 'nx' : 'pv') + flip);
  };
  $('ad-pv').addEventListener('click', () => turn(-1));
  $('ad-nx').addEventListener('click', () => turn(1));
  $('ad-cd').addEventListener('click', () => {
    s.dates[s.kind] = s.draft;
    s.cal = false;
    Ui.buzz();
    paint();
    dt.focus();
  });
  // 비우면 수정 모드에서는 빈 값이 바뀐 칸으로 간다(tabs의 only)
  $('ad-dt-x').addEventListener('click', () => {
    s.dates[s.kind] = none();
    s.draft = none();
    s.cal = false;
    paint();
    dt.focus();
  });

  // ── 시간 바퀴(회의) ── 굴리거나 누르거나 위·아래·Home·End 키로 돈다. 그래야 값이 들어간다
  const hm = () => toHm(s.time.ap, s.time.hr + 1, s.time.mi * 10);
  for (const w of wheels) {
    WHEELS[w.dataset.w].forEach((t, i) => {
      const o = document.createElement('div');
      o.className = 'wopt';
      o.id = 'ad-wh-' + w.dataset.w + '-' + i;
      o.setAttribute('role', 'option');
      o.textContent = t;
      w.append(o);
    });
    w.addEventListener('click', e => { const o = e.target.closest('.wopt'); if (o && s) turnTo(w, Array.from(w.children).indexOf(o)); });
    w.addEventListener('scroll', () => {
      if (!s) return;
      const k = w.dataset.w, i = Math.max(0, Math.min(WHEELS[k].length - 1, Math.round(w.scrollTop / ROW)));
      if (i !== s.time[k]) { s.time[k] = i; s.timeSet = true; paint(); }
    });
    w.addEventListener('keydown', e => {
      if (!s) return;
      const k = w.dataset.w, cur = s.time[k], to = { ArrowDown: cur + 1, ArrowUp: cur - 1, Home: 0, End: WHEELS[k].length - 1 }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      turnTo(w, to);
    });
  }
  function turnTo(w, i) {
    const k = w.dataset.w;
    s.time[k] = Math.max(0, Math.min(WHEELS[k].length - 1, i));
    s.timeSet = true;
    w.scrollTo({ top: s.time[k] * ROW });
    paint();
  }
  tm.addEventListener('click', () => {
    if (!s) return;
    s.timeOpen = !s.timeOpen;
    s.cal = false;
    // 펼칠 때 바퀴를 지금 값에 바로 맞춘다(미끄러지지 않게 해야 스크롤이 값을 바꾸지 않는다)
    if (s.timeOpen) for (const w of wheels) w.scrollTo({ top: s.time[w.dataset.w] * ROW, behavior: 'instant' });
    paint();
  });
  $('ad-tm-x').addEventListener('click', () => { s.timeSet = false; s.timeOpen = false; paint(); tm.focus(); });

  // ── 더 적기 · 장소 ──
  more.addEventListener('click', () => { if (!s) return; Object.assign(s, { more: !s.more, cal: false, timeOpen: false }); paint(); });
  pl.addEventListener('input', () => { if (!s) return; s.place = pl.value; paint(); });

  // ── 줄 목록(행사의 할 일 · 회의의 사안) ── 줄마다 글 칸과 지우기. 빈 줄은 저장하지 않는다
  function makeRow(key, r) {
    const li = document.createElement('li');
    li.innerHTML = '<label class="sr"></label><input class="in" type="text" autocomplete="off" maxlength="200"><button type="button" class="ib"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#3E4652" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>';
    const [lab, inp, del] = li.children;
    if (key === 'todos') del.insertAdjacentHTML('beforebegin', '<span class="due" hidden></span>'); // 가져온 할 일의 옮겨질 기한
    if (LISTS[key].chk && s.orig) { // 수정할 때의 체크리스트 줄: 앞에 완료 동그라미, 글 칸에 줄이 그어진다(.tt). 새로 만들 때는 완료할 것이 없어 뺀다
      inp.classList.add('tt');
      li.prepend(Ui.chk('', r.done, on => { r.done = on; paint(); }));
    }
    inp.id = 'ad-r-' + r.id;
    lab.htmlFor = inp.id;
    inp.value = r.text;
    inp.placeholder = LISTS[key].hold;
    inp.addEventListener('input', () => { r.text = inp.value; names(key); });
    del.addEventListener('click', () => {
      s[key] = s[key].filter(x => x !== r);
      li.remove();
      names(key);
      paint();
      LISTS[key].add.focus();
    });
    return li;
  }
  // 줄 이름표: "할 일 2", 지우기는 적은 글로("답사" 지우기)
  function names(key) {
    const L = LISTS[key];
    Array.from(L.ul.children).forEach((li, i) => {
      const inp = li.querySelector('input'), t = inp.value.trim(), n = L.word + ' ' + (i + 1);
      li.querySelector('label').textContent = n;
      li.lastChild.setAttribute('aria-label', (t ? '"' + t + '"' : n) + ' 지우기');
      if (L.chk && s.orig) li.firstChild.setAttribute('aria-label', (t || n) + ' 완료');
    });
  }
  function drawRows(key) {
    LISTS[key].ul.textContent = '';
    for (const r of s[key]) {
      const li = makeRow(key, r);
      LISTS[key].ul.append(li);
      if (LISTS[key].chk && s.orig) Ui.tick(li.firstChild, r.done); // 줄에 붙은 뒤라야 글에 줄이 그어진다
    }
    names(key);
  }

  // ── 지난 행사정보 · 지난 사안 가져오기 ── 고른 줄을 목록 끝에 담는다(판이 내려간 뒤 40ms 간격으로 하나씩 들어온다)
  $('ad-im').addEventListener('click', () => {
    if (!s) return;
    const k = s.kind, key = k === '행사' ? 'todos' : 'issues', mine = s;
    Import.open({ kind: k, name: s.name.trim(), start: s.dates.행사.a, selfId: s.orig ? s.id : '', have: s[key].map(r => r.text), done(rows, src, place) {
      if (s !== mine) return;
      rows.forEach((x, i) => {
        const r = { id: newId(), text: x.내용 };
        if (k === '행사') { r.src = { due: x.기한, start: src.날짜 }; r.checks = x.체크리스트.map(t => ({ id: newId(), text: t })); }
        s[key].push(r);
        const li = makeRow(key, r);
        li.style.animationDelay = 260 + i * 40 + 'ms';
        LISTS[key].ul.append(li);
      });
      names(key);
      if (place) { s.place = place; pl.value = place; }
      paint();
      say(rows.length + '개를 가져왔어요');
    } });
  });

  // ── 할 일의 일정 알약과 맡은이 칩 ── 열 때마다 자료에서 새로 만든다. 맡은이는 시트의 프로필에서만 나온다
  function drawPicks() {
    const d = Api.data ? Api.data.tabs : {};
    const lk = $('ad-lk');
    lk.textContent = '';
    for (const o of [{ id: '', label: '없음' }].concat(linkOptions(d, today, s.link))) {
      const lb = document.createElement('label'), r = document.createElement('input');
      lb.className = 'pill';
      r.type = 'radio'; r.name = 'ad-link'; r.className = 'sr'; r.value = o.id;
      lb.append(r, o.label);
      lk.append(lb);
    }
    const ow = $('ad-ow');
    ow.textContent = '';
    for (const p of (d.프로필 || []).filter(p => !p.지움)) {
      const b = document.createElement('button'), av = document.createElement('span');
      b.type = 'button'; b.className = 'chip'; b.dataset.id = p.id;
      av.className = 'av';
      av.setAttribute('aria-hidden', 'true');
      Ui.face(av, p.이름, p.사진);
      b.append(av, p.이름);
      ow.append(b);
    }
  }
  $('ad-lk').addEventListener('change', e => { if (s) { s.link = e.target.value; paint(); } });
  $('ad-ow').addEventListener('click', e => {
    const b = e.target.closest('.chip');
    if (!b || !s) return;
    const id = b.dataset.id;
    s.owners = s.owners.includes(id) ? s.owners.filter(x => x !== id) : s.owners.concat(id);
    paint();
  });
  for (const key of Object.keys(LISTS)) {
    LISTS[key].add.addEventListener('click', () => {
      if (!s) return;
      const r = { id: newId(), text: '' };
      s[key].push(r);
      if (LISTS[key].chk) r.done = false;
      const li = makeRow(key, r);
      LISTS[key].ul.append(li);
      names(key);
      paint();
      li.querySelector('input').focus();
    });
  }

  // ── 저장 ──
  // save 요청의 tabs(설계서 6절). 일정 한 줄과 딸린 줄들이 한 번에 간다.
  // 수정이면 바뀐 칸만 싣는다(서로 다른 칸을 고친 두 사람의 것이 둘 다 남게, 설계서 5절). 바뀐 것이 없으면 null.
  function tabs() {
    const k = s.kind, d = s.dates[k], name = s.name.trim(), o = s.orig;
    const only = now => { // 새 줄은 다 싣고, 있는 줄은 달라진 칸만
      if (!o) return Object.assign({ id: s.id }, now);
      const ch = {};
      for (const c of Object.keys(now)) if (c !== '종류' && (o[c] || '') !== now[c]) ch[c] = now[c];
      return Object.keys(ch).length ? Object.assign({ id: s.id }, ch) : null;
    };
    let main, kids, extra;
    if (k === '할일') {
      // 맡은이는 고른 차례가 아니라 사람으로 견준다(껐다 켜도 바뀐 것이 아니게)
      const same = o && [...new Set(s.owners)].sort().join(',') === (o.맡은이 ? o.맡은이.split(',').sort().join(',') : '');
      main = only({ 종류: '할일', 내용: name, 일정id: s.link, 기한: d.a, 맡은이: same ? o.맡은이 : s.owners.join(',') });
      kids = s.checks;
      extra = { 종류: '할일', 일정id: '', 부모id: s.id };
    } else {
      main = only({ 종류: k, 이름: name, 날짜: d.a, 끝날: k === '행사' ? d.b : o ? o.끝날 || '' : '', 시간: k === '회의' && s.timeSet ? hm() : k === '회의' || !o ? '' : o.시간 || '', 장소: s.place.trim() });
      kids = k === '행사' ? s.todos : s.issues;
      extra = { 종류: k === '행사' ? '할일' : '사안', 일정id: s.id };
    }
    // 딸린 줄(행사의 할 일 · 회의의 사안 · 할 일의 체크리스트). 빈 새 줄은 뺀다.
    // 있던 줄을 지우거나 비우면 지움, 글을 고치면 내용만, 체크리스트 완료를 바꾸면 끝냄만.
    const was = new Map(s.origKids.map(r => [r.id, r]));
    const items = [];
    for (const r of kids) {
      const t = r.text.trim(), before = was.get(r.id);
      was.delete(r.id);
      if (!before) {
        if (!t) continue;
        // 가져온 할 일: 기한은 지금(저장할 때) 행사 시작일로 옮기고, 체크리스트 줄을 함께 만든다
        items.push(Object.assign({ id: r.id, 내용: t }, extra, extra.부모id ? { 끝냄: r.done ? today : '' } : {}, r.src ? { 기한: moveDue(r.src.due, r.src.start, d.a) } : {}));
        for (const c of r.checks || []) items.push({ id: c.id, 종류: '할일', 내용: c.text, 일정id: '', 부모id: r.id });
        continue;
      }
      if (!t) { items.push({ id: r.id, 지움: '1' }); continue; }
      const ch = {};
      if (t !== before.내용) ch.내용 = t;
      if (extra.부모id && r.done !== !!before.끝냄) ch.끝냄 = r.done ? today : '';
      if (Object.keys(ch).length) items.push(Object.assign({ id: r.id }, ch));
    }
    for (const id of was.keys()) items.push({ id, 지움: '1' });
    const out = {};
    if (main && k !== '할일') out.일정 = [main];
    const rows = (main && k === '할일' ? [main] : []).concat(items);
    if (rows.length) out.항목 = rows;
    return Object.keys(out).length ? out : null;
  }
  // 저장 뒤 판에 한 줄 더: 회의는 날짜(없으면 "날짜 미정"), 맡은이 없는 할 일은 "함께 하는 일"
  function doneSub() {
    const d = s.dates[s.kind];
    if (s.kind === '회의') return (pickLabel('회의', d.a, '', today) || '날짜 미정') + (s.timeSet ? ' · ' + fmtTime(hm()) : '');
    if (s.kind === '할일' && !s.owners.length) return '함께 하는 일로 저장했어요';
    return '';
  }
  function toastOn(on) { flag($('ad-tst'), 'on', on); $('ad-tst').setAttribute('aria-hidden', !on); }
  function say(t) { $('ad-live').textContent = t; }

  go.addEventListener('click', () => {
    if (!s || s.busy || s.saved) return;
    const f = check();
    if (f.bad) { // 빈 칸 아래 안내를 띄우고 첫 칸으로 초점을 옮긴다
      s.tried = true;
      s.cal = false;
      s.timeOpen = false;
      if (f.place.bad) s.more = true;
      paint();
      (f.name.bad ? nm : f.dateBad ? dt : pl).focus();
      return;
    }
    send();
  });
  $('ad-re').addEventListener('click', () => { if (s && !s.busy) send(); });

  function send() {
    const mine = s, t = tabs();
    if (!t) return finish(); // 수정에서 바뀐 것이 없으면 보내지 않고 닫는다
    Ui.buzz();
    s.busy = true;
    s.cal = false;
    s.timeOpen = false;
    toastOn(false);
    say('저장하고 있어요');
    paint();
    Api.save(t).then(r => {
      if (s !== mine) { if (!r.ok) Ui.failed(); return; } // 기다리는 사이 판을 닫았다
      s.busy = false;
      if (!r.ok) { toastOn(true); say('저장하지 못했어요'); paint(); return; }
      finish();
    });
  }
  // "저장했어요"를 잠깐 보이고 온 화면으로 돌아간다
  function finish() {
    s.saved = true;
    const sub = doneSub();
    put($('ad-ds'), sub);
    $('ad-ds').hidden = !sub;
    $('ad-done').classList.add('on');
    $('ad-done').setAttribute('aria-hidden', 'false');
    say('저장했어요');
    paint();
    doneT = setTimeout(() => Ui.close(sheet), 1500);
  }

  $('ad-x').addEventListener('click', () => Ui.close(sheet));

  return { open };
})();
