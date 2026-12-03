'use strict';
// 행사 상세(설계서 7절 ⑦, 시안 M-event · 구성 P-event). 다른 화면은 EventPage.open(id)만 부른다.
// 폰은 오른쪽에서 밀려 들어오는 한 장(#evp, Ui.detail → Ui.open). 뒤로 가기로 닫히게 기록 한 칸을 쌓는다(Ui.stack).
// 640~900은 오른쪽에서 밀려 나오는 판, 900 위는 오른쪽 상세 창(Ui.detail). 큰 화면에도 사안 묶음은 없다(행사에는 할 일만).
// 위 막대: "‹ 행사"(닫기) · 내리면 나타나는 작은 제목 · "수정"(Edit.open({ id })). 큰 디데이, 이름, 날짜, 장소("장소 미정").
// 할 일: 완료 수 / 모두와 진행 막대, 줄(완료 · 기한 · 첫 맡은이 사진, 밀어서 수정·지우기), "할 일 더하기"(이 행사가 골라진 추가 판).
// 관련 회의록(접힘, logic.js relatedMinutes), "행사 지우기" → 확인 판 → 행사 탭으로 돌아가 되돌리기 알림.
// 자료가 바뀌면(저장·다른 분) Ui.watch로 다시 그린다. 목록은 Ui.sync가 id로 고쳐 쓴다.

const EventPage = (() => {
  const $ = id => document.getElementById(id);
  const page = $('evp'), body = $('evp-b'), nav = $('evp-nav'), list = $('evp-l'), toastEl = $('toast'), bar = $('tabbar');
  let evId = '', today = todayYmd();
  const fresh = new Map(); // 막 가져온 할 일 id → 들어오는 늦춤(ms). 줄을 만들 때 한 번 쓰고 지운다

  const put = (el, s) => { if (el.textContent !== s) el.textContent = s; };
  const findEv = () => alive(Api.data.tabs).일정.find(r => r.id === evId && r.종류 === '행사');

  // 끝냄: 화면은 Ui.chk가 이미 바꿨다. 실패하면 api.js가 되돌리고 다시 그릴 때 체크가 풀린다
  function flip(id, on) {
    Api.save({ 항목: [{ id, 끝냄: on ? today : '' }] }).then(r => { if (!r.ok) Ui.failed(() => { Ui.buzz(); flip(id, on); }); });
  }

  function makeRow(x) {
    const id = x.row.id;
    const li = Ui.swRow('', () => Edit.open({ id }), () => {
      const r = Api.data.tabs.항목.find(t => t.id === id);
      if (r) Ui.removed(r.내용, { 항목: [{ id, 지움: '1' }] });
    });
    const f = li.querySelector('.front');
    f.append(Ui.chk('', false, on => flip(id, on)));
    f.insertAdjacentHTML('beforeend', '<span class="tx"><span class="tt"></span><span class="due"></span><span class="sr"></span></span><span class="av1" aria-hidden="true"></span>');
    if (fresh.has(id)) { // 가져온 줄: 판이 내려간 뒤 하나씩 톡 들어온다
      li.classList.add('fresh');
      li.style.animationDelay = f.style.animationDelay = fresh.get(id) + 'ms';
      fresh.delete(id);
    }
    return li;
  }
  function fillRow(li, x) {
    const r = x.row, d = dueLabel(r.기한, today, r.끝냄), av = li.querySelector('.av1');
    const owners = (r.맡은이 || '').split(',').filter(Boolean), p = owners.length && Api.data.tabs.프로필.find(q => q.id === owners[0]);
    put(li.querySelector('.tt'), r.내용);
    const due = li.querySelector('.due');
    put(due, d.text);
    due.className = 'due ' + d.tone;
    put(li.querySelector('.sr'), ', 맡은이 ' + (p ? p.이름 + (owners.length > 1 ? ' 외 ' + (owners.length - 1) + '명' : '') : '함께'));
    av.hidden = !p;
    if (p && av.dataset.who !== p.id + p.사진) { av.dataset.who = p.id + p.사진; Ui.face(av, p.이름, p.사진); }
    Ui.tick(li.querySelector('.chk'), !!r.끝냄);
    li.querySelector('.chk').setAttribute('aria-label', r.내용 + ' 완료');
    li.querySelector('.edit').setAttribute('aria-label', r.내용 + ' 수정');
    li.querySelector('.del').setAttribute('aria-label', r.내용 + ' 지우기');
  }

  function fill(d) {
    today = todayYmd();
    const a = alive(d.tabs), ev = a.일정.find(r => r.id === evId && r.종류 === '행사');
    if (!ev) { Ui.close(page); return; } // 다른 분이 지웠다
    const n = diffDays(today, ev.날짜), gone = diffDays(endOf(ev), today);
    put($('evp-n'), n > 0 ? String(n) : gone > 0 ? String(gone) : '오늘');
    put($('evp-u'), gone > 0 ? '일 지남' : '일 남음');
    $('evp-u').hidden = n <= 0 && gone <= 0;
    put($('evp-t'), ev.이름);
    put($('evp-nt'), ev.이름);
    put($('evp-d'), fmtRangeY(ev.날짜, ev.끝날, today));
    put($('evp-p'), ev.장소 || '장소 미정');
    $('evp-ed').setAttribute('aria-label', ev.이름 + ' 수정');
    const items = a.항목.filter(r => isTodo(r) && r.일정id === ev.id).sort(byDue);
    const done = items.filter(r => r.끝냄).length, b = $('evp-bar');
    put($('evp-dc'), String(done));
    put($('evp-tot'), String(items.length));
    $('evp-cnt').hidden = b.hidden = !items.length;
    b.setAttribute('aria-valuemax', items.length);
    b.setAttribute('aria-valuenow', done);
    b.setAttribute('aria-valuetext', items.length + '개 가운데 ' + done + '개 완료');
    b.firstChild.style.width = (items.length ? Math.round(done / items.length * 100) : 0) + '%';
    Ui.sync(list, items.map(row => ({ row })), makeRow, fillRow, Ui.fold);
    $('evp-none').hidden = list.children.length > 0;
    $('evp-imw').hidden = !Import.has('행사', ev.이름, ev.id); // 지난 행사가 하나도 없으면 단추를 숨긴다
    // 관련 회의록: 없으면 묶음째 숨긴다. 줄을 누르면 그 회의록 페이지(MinutePage)
    const mins = relatedMinutes(d.tabs, ev.이름), ml = $('evp-ml');
    $('evp-mn').hidden = !mins.length;
    put($('evp-mc'), String(mins.length));
    ml.textContent = '';
    for (const m of mins) {
      const li = document.createElement('li'), b = document.createElement('button');
      b.type = 'button';
      b.className = 'mn-b';
      b.innerHTML = '<span class="mn-t"></span><span class="mn-d"></span>';
      b.firstChild.textContent = m.mt.이름;
      b.lastChild.textContent = m.mt.날짜 ? fmtMD(m.mt.날짜) : '날짜 미정';
      b.setAttribute('aria-label', (m.mt.날짜 ? fmtMD(m.mt.날짜) + ' ' : '') + m.mt.이름 + ' 회의록 보기');
      b.addEventListener('click', () => MinutePage.open(m.mt.id));
      li.append(b);
      ml.append(li);
    }
  }

  // 위 막대: 맨 위에서는 투명, 내리면 유리 + 아래 선. 큰 제목이 막대 밑으로 들어가면 작은 제목이 나타난다
  function onScroll() {
    const y = Math.max(body.scrollTop, page.scrollTop);
    nav.classList.toggle('glass', y > 0);
    $('evp-nt').classList.toggle('on', $('evp-t').getBoundingClientRect().bottom < nav.getBoundingClientRect().bottom);
  }
  body.addEventListener('scroll', onScroll, { passive: true });
  page.addEventListener('scroll', onScroll, { passive: true });

  // 닫기. then이 있으면 닫힌 뒤(쌓은 기록 칸이 걷힌 뒤)에 부른다
  function leave(then) {
    if (Ui.pane() === page) { Ui.close(page); if (then) then(); }
    else Ui.close(page, then);
  }

  function open(id) {
    if (!Api.data) return;
    const was = evId, already = page.classList.contains('on');
    evId = id;
    if (!findEv()) { evId = was; Ui.toast('다른 분이 지운 일정이에요.', null, null, 4000); return; }
    fill(Api.data);
    body.scrollTop = page.scrollTop = 0;
    onScroll();
    if (already) { // 이미 떠 있으면 내용만 바꾼다(900 위에서 다른 행사로 바꿀 때는 살짝 떠오른다)
      if (was !== id) { page.classList.remove('swap'); void page.offsetWidth; page.classList.add('swap'); }
      Ui.paneShut(false);
      Ui.into(page);
      return;
    }
    const modal = !Ui.wide();
    Ui.detail(page, v => {
      evId = '';
      fresh.clear();
      toastEl.classList.toggle('low', bar.hidden);
      if (modal) Ui.unstack(typeof v === 'function' ? v : null);
    }, () => open(id));
    if (modal) {
      Ui.stack(() => Ui.close(page));
      toastEl.classList.add('low'); // 탭 바가 가려진 동안 알림은 아래로
    }
    Ui.paneShut(false);
  }

  $('evp-back').addEventListener('click', () => leave());
  $('evp-ed').addEventListener('click', () => Edit.open({ id: evId }));
  $('evp-add').addEventListener('click', () => Edit.open({ link: evId }));
  $('evp-del').addEventListener('click', async () => {
    const ev = findEv();
    if (!ev) return;
    if (!await Ui.confirm(ev.이름 + josa(ev.이름, '을', '를') + ' 지울까요?', '모든 세부사항이 사라져요.', '지우기')) return;
    const id = ev.id, name = ev.이름;
    leave(() => {
      if (Ui.current() !== 'events') Ui.go('events');
      Ui.removed(name, { 일정: [{ id, 지움: '1' }] });
    });
  });

  // 지난 행사정보 가져오기: 고른 할 일(과 체크리스트 줄)을 이 행사의 날짜로 기한을 옮겨 바로 저장한다.
  // 맡은이·끝냄은 비운다. 장소도 가져오기를 켰으면 이 행사의 장소도 함께 바꾼다
  $('evp-im').addEventListener('click', () => {
    const ev = findEv();
    if (!ev) return;
    const have = Api.data.tabs.항목.filter(r => isTodo(r) && !r.지움 && r.일정id === ev.id).map(r => r.내용);
    Import.open({ kind: '행사', name: ev.이름, start: ev.날짜, selfId: ev.id, have, done(rows, src, pl) {
      const items = [], ids = [];
      for (const r of rows) {
        const id = newId();
        ids.push(id);
        items.push({ id, 종류: '할일', 내용: r.내용, 일정id: ev.id, 부모id: '', 기한: moveDue(r.기한, src.날짜, ev.날짜), 맡은이: '', 끝냄: '' });
        for (const c of r.체크리스트) items.push({ id: newId(), 종류: '할일', 내용: c, 일정id: '', 부모id: id, 기한: '', 맡은이: '', 끝냄: '' });
      }
      const tabs = { 항목: items };
      if (pl) tabs.일정 = [{ id: ev.id, 장소: pl }];
      ids.forEach((id, i) => fresh.set(id, 260 + i * 40)); // 판이 내려간 뒤 40ms 간격으로 하나씩 들어온다
      const send = () => Api.save(tabs).then(r => { if (!r.ok) Ui.failed(send); });
      send();
      Ui.toast(rows.length + '개를 가져왔어요', null, null, 2500);
    } });
  });

  Ui.watch(d => { if (evId && page.classList.contains('on')) fill(d); });

  // 할 일 줄은 회의 상세(screens/meeting.js)도 같은 꼴로 쓴다
  return { open, current: () => evId, todoRow: { make: makeRow, fill: fillRow } };
})();
