'use strict';
// 회의록 쓰기·수정(설계서 7절 ⑪, 시안 M-minute-edit · 구성 P-minute-edit). 다른 화면은 MinutePage.edit(id, meetingId)를 거쳐 이것을 부른다.
//   MinuteEdit.open()               새 회의록(회의 탭 [회의록] 칸의 + 단추)
//   MinuteEdit.open(회의id)          수정(회의록 페이지 "수정" · 회의록 카드 밀기 "수정")
//   MinuteEdit.open(null, 회의id)    그 회의의 날짜·제목이 채워진 새 회의록(회의 상세 "회의록 쓰기"). 그새 회의록이 생겼으면 수정으로 연다
// 판(#me)은 추가·수정과 같은 꼴(.sheet.ad): 폰은 아래에서 올라오는 판(키보드가 뜨면 Ui.keyboard가 판과 적는 줄을 맞춘다),
// 640 위는 가운데 폭 480까지의 창. 날짜(펼침 달력, 하루, 월요일부터 — logic.js monthCells) · 제목(60자) · 본문(2만 자, 내용만큼 자란다).
// 셋이 모두 있어야 저장이 켜진다(꺼져 보여도 누르면 빈 칸을 짚어 준다). 저장은 Api.save 한 번:
//   새 회의록: 날짜·이름이 같고 회의록이 없는 회의(logic.js minuteMeeting)가 있으면 회의록 줄만, 없으면 회의 한 줄과 회의록 한 줄.
//   그 회의에서 열었거나 수정: 바뀐 칸만(날짜·제목은 그 회의의 일정 줄, 본문은 회의록 줄). 바뀐 것이 없으면 보내지 않고 닫는다.
//   회의록 줄을 새로 쓸 때는 지움을 비워 보낸다(지운 회의록 줄이 서버에 남아 있으면 되살려 덮는다, 설계서 5절).
// 서버가 받으면 "저장했어요"가 잠깐 보이고 닫힌다. 실패하면 닫지 않고 적던 글이 남으며 "저장하지 못했어요 · 다시 하기".
// 고칠 때만 맨 아래 "회의록 지우기"(MinutePage.remove): 확인 판에서 고르면 판을 닫고 지운다(4초 되돌리기).

const MinuteEdit = (() => {
  const $ = id => document.getElementById(id);
  const sheet = $('me'), body = $('me-body'), go = $('me-go'), dt = $('me-dt'), grid = $('me-grid'), ti = $('me-ti'), tx = $('me-tx');
  const LIM = { title: 60, text: 20000 }; // 서버 글자 수 한도(설계서 5절). 80%부터 글자 수를 보인다
  let s = null, today = todayYmd(), doneT = 0;

  const put = (el, t) => { if (el.textContent !== t) el.textContent = t; };
  const flag = (el, name, on) => el.classList.toggle(name, !!on);
  const grow = () => { tx.style.height = 'auto'; tx.style.height = tx.scrollHeight + 'px'; }; // 본문 칸은 내용만큼 자란다

  function open(id, meetingId) {
    if (!Api.data) return;
    today = todayYmd();
    const d = alive(Api.data.tabs), find = m => d.일정.find(r => r.id === m && r.종류 === '회의');
    if (!id && meetingId && d.회의록.some(r => r.회의id === meetingId)) id = meetingId;
    s = { mid: '', orig: null, was: null, date: '', title: '', text: '', cal: false, draft: '', ym: today.slice(0, 7), newId: newId(),
      tried: false, touched: false, busy: false, saved: false };
    const m = find(id || meetingId), row = id && d.회의록.find(r => r.회의id === id);
    if ((id && !row) || (meetingId && !m) || (id && !m)) { s = null; Ui.toast(id ? '다른 분이 지운 회의록이에요.' : '다른 분이 지운 일정이에요.', null, null, 4000); return; }
    if (m) Object.assign(s, { mid: m.id, orig: m, date: m.날짜 || '', title: m.이름 });
    if (row) Object.assign(s, { was: row.본문, text: row.본문 });
    ti.value = s.title;
    tx.value = s.text;
    $('me-del').hidden = s.was === null;
    body.scrollTop = 0;
    $('me-done').classList.remove('on');
    $('me-done').setAttribute('aria-hidden', 'true');
    toastOn(false);
    paint();
    Ui.open(sheet, () => { clearTimeout(doneT); s = null; refit(); });
    grow();
  }
  const refit = Ui.keyboard(sheet, body); // 폰: 키보드가 적는 줄을 덮지 않게
  if (document.fonts) document.fonts.ready.then(grow); // 글꼴이 바뀐 뒤에도 다시 맞춘다(마지막 줄이 잘리지 않게)

  // 꼭 있어야 하는 칸과 글자 수. show가 거짓이면 안내는 아직 숨긴다(넘침은 바로 보인다)
  function field(val, max, emptyMsg, show) {
    const n = val.length, over = n > max;
    const err = over ? (max >= 10000 ? max / 10000 + '만 자' : max + '자') + '까지 쓸 수 있어요' : !val.trim() ? emptyMsg : '';
    const vis = !!err && (over || show);
    return { bad: !!err, cnt: n.toLocaleString('ko-KR') + '/' + max.toLocaleString('ko-KR'), cntHide: n < Math.ceil(max * 0.8), over, err: vis ? err : '' };
  }
  const check = () => {
    const title = field(s.title, LIM.title, '제목을 적어 주세요', s.tried || s.touched), text = field(s.text, LIM.text, '회의록을 적어 주세요', s.tried);
    return { title, text, dateBad: !s.date, bad: title.bad || text.bad || !s.date };
  };
  function showField(input, cnt, msg, f) {
    put(cnt, f.cnt); cnt.hidden = f.cntHide; flag(cnt, 'over', f.over);
    put(msg, f.err); msg.hidden = !f.err;
    flag(input, 'bad', f.err);
    input.setAttribute('aria-invalid', !!f.err);
  }

  function paint() {
    const f = check(), v = $('me-dt-v'), dateErr = f.dateBad && s.tried;
    put($('me-t'), s.was === null ? '새 회의록' : '회의록 수정');
    put(v, s.date ? fmtFull(s.date) : '날짜를 골라 주세요');
    v.className = s.date ? '' : 'ph';
    $('me-dt-e').hidden = !dateErr;
    flag(dt, 'bad', dateErr);
    dt.setAttribute('aria-invalid', dateErr);
    dt.setAttribute('aria-expanded', s.cal);
    flag(dt.querySelector('.chev'), 'on', s.cal);
    flag($('me-cal'), 'on', s.cal);
    if (s.cal) mark();
    showField(ti, $('me-ti-c'), $('me-ti-e'), f.title);
    showField(tx, $('me-tx-c'), $('me-tx-e'), f.text);
    go.setAttribute('aria-disabled', f.bad || s.busy || s.saved);
    flag(go, 'busy', s.busy);
    put(go, s.busy ? '저장하고 있어요' : '저장');
  }

  // ── 날짜: 칸을 누르면 그 아래로 달력이 펼쳐진다(하루만) ──
  dt.addEventListener('click', () => {
    if (!s) return;
    if (!s.cal) { s.draft = s.date; s.ym = (s.date || today).slice(0, 7); build(''); }
    s.cal = !s.cal;
    paint();
  });
  function build(anim) {
    const mo = fmtMonth(s.ym);
    put($('me-mo'), mo);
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
  // 고른 날·오늘·지난 날 표시와 요약 줄. 칸은 그대로 두고 이름표만 바꾼다(누른 단추의 초점이 남게)
  function mark() {
    for (const b of grid.querySelectorAll('.dn')) {
      const ymd = b.dataset.d, on = ymd === s.draft;
      flag(b, 'on', on);
      flag(b, 'today', ymd === today);
      flag(b, 'past', ymd < today && !on);
      b.setAttribute('aria-pressed', on);
      b.setAttribute('aria-label', fmtLong(ymd, ymd) + (ymd === today ? ', 오늘' : ''));
    }
    const el = $('me-sum');
    put(el, s.draft ? fmtFull(s.draft) : '날짜를 눌러 주세요');
    el.className = 'calsum' + (s.draft ? '' : ' ph');
    $('me-cd').disabled = !s.draft;
  }
  grid.addEventListener('click', e => {
    const b = e.target.closest('.dn');
    if (!b || !s || b.dataset.d === s.draft) return;
    s.draft = b.dataset.d;
    Ui.buzz();
    mark();
  });
  let flip = 'B';
  const turn = step => {
    s.ym = addMonth(s.ym, step);
    flip = flip === 'A' ? 'B' : 'A';
    build((step > 0 ? 'nx' : 'pv') + flip);
  };
  $('me-pv').addEventListener('click', () => turn(-1));
  $('me-nx').addEventListener('click', () => turn(1));
  $('me-cd').addEventListener('click', () => {
    s.date = s.draft;
    s.cal = false;
    Ui.buzz();
    paint();
    dt.focus();
  });

  // ── 제목 · 본문 ──
  ti.addEventListener('input', () => { if (!s) return; s.title = ti.value; paint(); });
  ti.addEventListener('blur', () => { if (s && (s.title || s.tried)) { s.touched = true; paint(); } });
  tx.addEventListener('input', () => { grow(); if (!s) return; s.text = tx.value; paint(); });

  // ── 저장 ──
  function tabs() {
    const name = s.title.trim(), text = s.text.trim(), out = {};
    if (s.orig) {
      const ch = {};
      if (name !== s.orig.이름) ch.이름 = name;
      if (s.date !== (s.orig.날짜 || '')) ch.날짜 = s.date;
      if (Object.keys(ch).length) out.일정 = [Object.assign({ id: s.mid }, ch)];
      if (s.was === null) out.회의록 = [{ 회의id: s.mid, 본문: text, 지움: '' }];
      else if (text !== s.was) out.회의록 = [{ 회의id: s.mid, 본문: text }];
    } else {
      const hit = minuteMeeting(Api.data.tabs, s.date, name), mid = hit || s.newId; // id는 열 때 정해 둔다. 다시 하기가 회의를 겹쳐 만들지 않게
      if (!hit) out.일정 = [{ id: mid, 종류: '회의', 이름: name, 날짜: s.date, 끝날: '', 시간: '', 장소: '' }];
      out.회의록 = [{ 회의id: mid, 본문: text, 지움: '' }];
    }
    return Object.keys(out).length ? out : null;
  }
  function toastOn(on) { flag($('me-tst'), 'on', on); $('me-tst').setAttribute('aria-hidden', !on); }
  const say = t => { $('me-live').textContent = t; };

  go.addEventListener('click', () => {
    if (!s || s.busy || s.saved) return;
    const f = check();
    if (f.bad) { // 빈 칸 아래 안내를 띄우고 첫 빈 칸으로 초점을 옮긴다
      s.tried = true;
      s.cal = false;
      paint();
      (f.dateBad ? dt : f.title.bad ? ti : tx).focus();
      return;
    }
    send();
  });
  $('me-re').addEventListener('click', () => { if (s && !s.busy) send(); });

  function send() {
    const mine = s, t = tabs();
    if (!t) return finish();
    Ui.buzz();
    s.busy = true;
    s.cal = false;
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
  function finish() {
    s.saved = true;
    $('me-done').classList.add('on');
    $('me-done').setAttribute('aria-hidden', 'false');
    say('저장했어요');
    paint();
    doneT = setTimeout(() => Ui.close(sheet), 1500);
  }

  $('me-x').addEventListener('click', () => Ui.close(sheet));
  $('me-del').addEventListener('click', () => { if (s && s.was !== null) MinutePage.remove(s.mid, () => Ui.close(sheet)); });

  return { open };
})();
