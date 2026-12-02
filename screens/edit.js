'use strict';
// 추가·수정(설계서 7절 ⑩, 시안 M-add · 구성 P-add). 폰은 아래에서 올라오는 판(#ad, Ui.open), 640 위는 가운데 폭 480까지의 창.
// 여는 길: Edit.open() 새로 추가.
// 저장은 Api.save 한 번. 서버가 받으면 "저장했어요"가 잠깐 보이고 닫힌다. 실패하면 판을 닫지 않고 적던 것을 그대로 둔다.
// 날짜 셈(달 칸, 기간 고르기, 요약 줄)은 logic.js(monthCells · pickRange · pickLabel)에서만 한다.

const Edit = (() => {
  const $ = id => document.getElementById(id);
  const sheet = $('ad'), body = $('ad-body'), go = $('ad-go'), nm = $('ad-nm'), dt = $('ad-dt'), grid = $('ad-grid');
  const kindSeg = $('ad-kind'), kindBtns = Array.from(kindSeg.querySelectorAll('button'));
  const KINDS = ['행사', '회의', '할일'];
  const HOLD = { 행사: '예) 겨울 수련회', 회의: '예) 리더회의', 할일: '예) 시상식 상품 사기' };
  const LIM = { name: 60, todo: 200 }; // 서버 글자 수 한도(설계서 5절). 80%부터 남은 글자 수를 보인다
  let s = null;  // 판의 상태. 열 때 새로 만들고 닫으면 버린다
  let today = todayYmd();
  let doneT = 0;

  const none = () => ({ a: '', b: '' });

  function open(o) {
    o = o || {};
    today = todayYmd();
    s = {
      kind: o.kind || '행사', id: newId(), // id는 열 때 정해 둔다. 다시 하기가 같은 줄을 덮어 겹치지 않게
      name: '', dates: { 행사: none(), 회의: none(), 할일: none() },
      cal: false, draft: none(), ym: today.slice(0, 7),
      tried: false, touched: false, busy: false, saved: false,
    };
    if (o.date) for (const k of KINDS) s.dates[k] = { a: o.date, b: '' };
    nm.value = '';
    body.scrollTop = 0;
    $('ad-done').classList.remove('on');
    toastOn(false);
    paint();
    Ui.open(sheet, () => { clearTimeout(doneT); s = null; });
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
    return { name, dateBad, bad: name.bad || dateBad };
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
    kindBtns.forEach((b, i) => b.setAttribute('aria-pressed', KINDS[i] === k));
    kindSeg.querySelector('.thumb').style.transform = 'translateX(' + KINDS.indexOf(k) * 100 + '%)';
    // 이름
    put($('ad-nm-l'), isT ? '내용' : '이름');
    nm.placeholder = HOLD[k];
    showField(nm, $('ad-nm-c'), $('ad-nm-e'), f.name);
    // 날짜(할 일은 기한)
    const d = s.dates[k], val = pickLabel(k, d.a, d.b, today), v = $('ad-dt-v');
    put($('ad-dt-l'), isT ? '기한' : '날짜');
    put(v, val || (isT ? '기한을 골라 주세요' : isM ? '날짜 미정' : '날짜를 골라 주세요'));
    v.className = val ? '' : 'ph';
    const dateErr = f.dateBad && s.tried;
    $('ad-dt-e').hidden = !dateErr;
    flag(dt, 'bad', dateErr);
    dt.setAttribute('aria-invalid', dateErr);
    dt.setAttribute('aria-expanded', s.cal);
    flag(dt.querySelector('.chev'), 'on', s.cal);
    flag($('ad-cal'), 'on', s.cal);
    if (s.cal) mark();
    // 저장 단추: 꺼져 보여도 누를 수 있다(누르면 빈 칸을 짚어 준다)
    go.setAttribute('aria-disabled', f.bad || s.busy || s.saved);
    flag(go, 'busy', s.busy);
    put(go, s.busy ? '저장하고 있어요' : '저장');
  }

  // ── 종류 ──
  kindSeg.addEventListener('click', e => {
    const i = kindBtns.indexOf(e.target.closest('button'));
    if (i < 0 || !s || KINDS[i] === s.kind) return;
    Object.assign(s, { kind: KINDS[i], cal: false, tried: false, touched: false });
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

  // ── 저장 ──
  // save 요청의 tabs(설계서 6절). 일정 한 줄과 딸린 줄들이 한 번에 간다.
  function tabs() {
    const k = s.kind, d = s.dates[k], name = s.name.trim();
    if (k === '할일') return { 항목: [{ id: s.id, 종류: '할일', 내용: name, 일정id: '', 기한: d.a }] };
    return { 일정: [{ id: s.id, 종류: k, 이름: name, 날짜: d.a, 끝날: k === '행사' ? d.b : '', 시간: '', 장소: '' }] };
  }
  // 저장 뒤 판에 한 줄 더: 회의는 날짜(없으면 "날짜 미정"), 맡은이 없는 할 일은 "함께 하는 일"
  function doneSub() {
    const d = s.dates[s.kind];
    if (s.kind === '회의') return pickLabel('회의', d.a, '', today) || '날짜 미정';
    if (s.kind === '할일') return '함께 하는 일로 저장했어요';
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
      paint();
      (f.name.bad ? nm : dt).focus();
      return;
    }
    send();
  });
  $('ad-re').addEventListener('click', () => { if (s && !s.busy) send(); });

  function send() {
    const mine = s;
    Ui.buzz();
    s.busy = true;
    s.cal = false;
    toastOn(false);
    say('저장하고 있어요');
    paint();
    Api.save(tabs()).then(r => {
      if (s !== mine) { if (!r.ok) Ui.failed(); return; } // 기다리는 사이 판을 닫았다
      s.busy = false;
      if (!r.ok) { toastOn(true); say('저장하지 못했어요'); paint(); return; }
      s.saved = true;
      const sub = doneSub();
      put($('ad-ds'), sub);
      $('ad-ds').hidden = !sub;
      $('ad-done').classList.add('on');
      say('저장했어요');
      paint();
      doneT = setTimeout(() => Ui.close(sheet), 1500);
    });
  }

  $('ad-x').addEventListener('click', () => Ui.close(sheet));

  return { open };
})();
