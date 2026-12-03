'use strict';
// 회의 상세(설계서 7절 ⑧, 시안 M-meeting · 구성 P-meeting). 다른 화면은 MeetingPage.open(id, 사안id)만 부른다.
// 판(#mtp)은 행사 상세(#evp)와 같은 틀(.sheet.hs.evp)을 입는다: 폰은 오른쪽에서 밀려 들어오는 한 장(뒤로 가기로 닫힘, Ui.stack),
// 640~900은 오른쪽에서 밀려 나오는 판, 900 위는 오른쪽 상세 창(Ui.detail).
// 위 막대 "‹ 회의" · 작은 제목 · "수정". 이름, 날짜·시간·남은 날("12월 6일 (일) 오후 1:30 · 5일 남음", 비면 "날짜 미정" · "시간 미정").
// 사안(접기): 결론이 있으면 한 줄(누르면 펼침), 없으면 "결론 적기" → 그 자리 글 칸(Enter·바깥 누르면 저장 = 항목의 메모, Esc는 취소).
//   줄을 밀면 [할 일로 만들기 | 지우기]. 만들면 이 회의의 할 일(맡은이·기한 빈칸)이 할 일 목록 맨 위에 톡 나타나고 "할 일로 만들었어요 · 되돌리기"(4초 뒤 저장).
//   사안은 그대로 남고, 같은 내용의 할 일이 이 회의에 있으면 "할 일로 만듦" 표시.
// 회의록(2026-12-03 사용자 결정: 할 일 묶음을 빼고 이 자리에). 없으면 그 자리에서 적는 칸(Ui.keyboard로 키보드 위에) + 저장(적은 글이 있을 때만).
//   저장할 때 끝나지 않은 회의(날짜 미정·앞으로, logic.js meetingDone)면 "회의를 끝난 회의로 등록할까요?" [아니오][네]:
//   네 → 회의록과 함께 날짜를 오늘로(save 한 번), 아니오 → 회의록만. 있으면 첫 몇 줄 미리 보기 + "회의록 보기" · "수정"(회의록 쓰기·수정 판) · "지우기"(MinutePage.remove, 지우면 다시 적는 칸).
//   끝났는데 회의록이 없으면 머리 아래 "회의록을 아직 적지 않았어요"(누르면 적는 칸으로).
// 사안을 밀어 만든 할 일은 홈·찾기에 나온다(이 화면에는 할 일 묶음이 없다).
// "회의 지우기" → 확인 판 → 회의 탭으로 돌아가 되돌리기 알림.

const MeetingPage = (() => {
  const $ = id => document.getElementById(id);
  const page = $('mtp'), body = $('mtp-b'), nav = $('mtp-nav'), iss = $('mtp-il'), ta = $('mtp-mt'), sv = $('mtp-ms'), toastEl = $('toast'), bar = $('tabbar');
  const LIM = 20000; // 회의록 본문 글자 수 한도(설계서 5절)
  let mtId = '', today = todayYmd(), editing = '', peek = '', busy = false;

  const put = (el, s) => { if (el.textContent !== s) el.textContent = s; };
  const findMt = () => alive(Api.data.tabs).일정.find(r => r.id === mtId && r.종류 === '회의');

  // ── 사안 줄 ──
  function makeIssue(x) {
    const id = x.row.id;
    const li = Ui.swRow('', () => make(id), () => {
      const r = Api.data.tabs.항목.find(t => t.id === id);
      if (r) Ui.removed(r.내용, { 항목: [{ id, 지움: '1' }] });
    });
    li.classList.add('isw');
    li._open = 180; // 할 일로 만들기(104) + 지우기(76)
    const mk = li.querySelector('.edit');
    mk.className = 'act mk';
    mk.textContent = '할 일로 만들기';
    li.querySelector('.front').innerHTML = '<span class="itx"><span class="tt h2l"></span><span class="made" hidden><svg width="12" height="12" viewBox="0 0 14 14" fill="none" aria-hidden="true"><path d="M2.5 7.4l3 3 6-6.4" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>할 일로 만듦</span>'
      + '<button type="button" class="mline" aria-expanded="false"><span class="mt"><span class="sr">결론: </span><span class="mv"></span></span></button>'
      + '<button type="button" class="memo"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>결론 적기</button>'
      + '<label class="sr"></label><input class="memo-in" type="text" maxlength="500" placeholder="예: 금토일로 정함" hidden></span>';
    const inp = li.querySelector('.memo-in'), lab = li.querySelector('label');
    inp.id = lab.htmlFor = 'mtp-m-' + id;
    li.querySelector('.mline').addEventListener('click', () => { peek = peek === id ? '' : id; fill(Api.data); });
    li.querySelector('.memo').addEventListener('click', () => { editing = id; fill(Api.data); inp.value = ''; inp.focus(); });
    inp.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); commit(id, inp.value); }
      if (e.key === 'Escape') { e.stopPropagation(); commit(id, ''); li.querySelector('.memo').focus(); }
    });
    inp.addEventListener('blur', () => { if (editing === id) commit(id, inp.value); });
    return li;
  }
  function fillIssue(li, x) {
    const r = x.row, ed = editing === r.id, memo = (r.메모 || '').trim();
    put(li.querySelector('.tt'), r.내용);
    li.querySelector('.made').hidden = !x.made;
    const ml = li.querySelector('.mline');
    ml.hidden = !memo || ed;
    put(li.querySelector('.mv'), memo);
    ml.classList.toggle('on', peek === r.id);
    ml.setAttribute('aria-expanded', peek === r.id);
    li.querySelector('.memo').hidden = !!memo || ed;
    li.querySelector('.memo').setAttribute('aria-label', r.내용 + ' 결론 적기');
    li.querySelector('label').textContent = r.내용 + ' 결론 적기';
    li.querySelector('.memo-in').hidden = !ed;
    li.querySelector('.mk').setAttribute('aria-label', r.내용 + ' 할 일로 만들기');
    li.querySelector('.del').setAttribute('aria-label', r.내용 + ' 지우기');
  }
  // 결론 저장: 빈 글이면 적지 않고 닫는다. 결론은 항목의 메모(500자)
  function commit(id, v) {
    if (editing !== id) return;
    editing = '';
    const t = v.trim();
    if (!t) return fill(Api.data);
    const send = () => Api.save({ 항목: [{ id, 메모: t }] }).then(r => { if (!r.ok) Ui.failed(send); });
    send();
  }
  // 할 일로 만들기: 같은 회의의 할 일, 내용은 사안 제목, 맡은이·기한 빈칸. 4초 안에 되돌리면 아무것도 가지 않는다.
  // 이 화면에는 할 일 묶음이 없으므로 어디서 보는지 알린다
  function make(id) {
    const r = Api.data.tabs.항목.find(t => t.id === id);
    if (!r) return;
    Ui.removed('', { 항목: [{ id: newId(), 종류: '할일', 내용: r.내용, 일정id: mtId, 부모id: '', 기한: '', 맡은이: '', 끝냄: '' }] }, '할 일로 만들었어요 · 홈에서 볼 수 있어요', true);
  }
  function openFold(fid) {
    const h = page.querySelector('[aria-controls="' + fid + '"]');
    h.setAttribute('aria-expanded', 'true');
    $(fid).classList.remove('shut');
  }

  // ── 회의록 칸 ── 적는 칸은 내용만큼 자라고, 글이 있을 때만 저장이 보인다. 80%부터 글자 수
  const grow = () => { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 'px'; };
  function paintSave() {
    const n = ta.value.length, c = $('mtp-mc');
    sv.hidden = !ta.value.trim();
    sv.setAttribute('aria-disabled', busy || n > LIM);
    sv.classList.toggle('busy', busy);
    put(sv, busy ? '저장하고 있어요' : '저장');
    put(c, n.toLocaleString('ko-KR') + '/' + LIM.toLocaleString('ko-KR') + (n > LIM ? ' · 2만 자까지 쓸 수 있어요' : ''));
    c.hidden = n < LIM * 0.8;
    c.classList.toggle('over', n > LIM);
  }
  ta.addEventListener('input', () => { grow(); paintSave(); });
  async function saveMinute() {
    const m = findMt(), text = ta.value.trim();
    if (!m || busy || !text || text.length > LIM) return;
    const tabs = { 회의록: [{ 회의id: m.id, 본문: text, 지움: '' }] }, id = m.id;
    if (!meetingDone(m, today)) {
      const a = await Ui.ask('회의를 끝난 회의로 등록할까요?', '네를 고르면 회의 날짜가 오늘로 바뀌어요.', '네', '아니오');
      if (!a || mtId !== id) return; // 닫았으면 적던 글을 그대로 둔다
      if (a === 'yes') tabs.일정 = [{ id, 날짜: today }];
    }
    send(tabs);
  }
  function send(tabs) {
    Ui.buzz();
    busy = true;
    paintSave();
    Api.save(tabs).then(r => {
      busy = false;
      if (!r.ok) { paintSave(); Ui.failed(() => send(tabs)); return; } // 적던 글은 칸에 남아 있다
      ta.value = '';
      grow();
      paintSave();
      Ui.toast('회의록을 저장했어요', null, null, 2500);
    });
  }
  sv.addEventListener('click', saveMinute);
  const refit = Ui.keyboard(page, body); // 폰: 키보드가 적는 줄을 덮지 않게

  function fill(d) {
    today = todayYmd();
    const a = alive(d.tabs), m = a.일정.find(r => r.id === mtId && r.종류 === '회의');
    if (!m) { Ui.close(page); return; } // 다른 분이 지웠다
    put($('mtp-t'), m.이름);
    put($('mtp-nt'), m.이름);
    $('mtp-ed').setAttribute('aria-label', m.이름 + ' 수정');
    const n = m.날짜 ? diffDays(today, m.날짜) : null;
    put($('mtp-w'), (m.날짜 ? fmtRangeY(m.날짜, '', today) : '날짜 미정') + ' ' + fmtTime(m.시간));
    put($('mtp-dd'), n === null ? '' : n > 0 ? n + '일 남음' : n === 0 ? '오늘' : -n + '일 지남');
    $('mtp-dw').hidden = n === null;
    // 사안
    const todos = a.항목.filter(r => isTodo(r) && r.일정id === m.id);
    const made = new Set(todos.map(t => textKey(t.내용)));
    const issues = a.항목.filter(r => r.종류 === '사안' && r.일정id === m.id);
    Ui.sync(iss, issues.map(row => ({ row, made: made.has(textKey(row.내용)) })), makeIssue, fillIssue, Ui.fold);
    $('mtp-inone').hidden = iss.children.length > 0;
    // 회의록: 있으면 미리 보기, 없으면 적는 칸(적던 글은 다시 그려도 남는다)
    const mn = a.회의록.find(r => r.회의id === m.id);
    $('mtp-mv').hidden = !mn;
    $('mtp-mw').hidden = !!mn;
    $('mtp-wait').hidden = !!mn || !meetingDone(m, today);
    if (mn) {
      put($('mtp-mp'), mn.본문);
      $('mtp-mo').setAttribute('aria-label', m.이름 + ' 회의록 보기');
      $('mtp-me').setAttribute('aria-label', m.이름 + ' 회의록 수정');
      $('mtp-mx').setAttribute('aria-label', m.이름 + ' 회의록 지우기');
    } else paintSave();
  }

  // 위 막대: 맨 위에서는 투명, 내리면 유리 + 아래 선. 큰 제목이 막대 밑으로 들어가면 작은 제목이 나타난다
  function onScroll() {
    const y = Math.max(body.scrollTop, page.scrollTop);
    nav.classList.toggle('glass', y > 0);
    $('mtp-nt').classList.toggle('on', $('mtp-t').getBoundingClientRect().bottom < nav.getBoundingClientRect().bottom);
  }
  body.addEventListener('scroll', onScroll, { passive: true });
  page.addEventListener('scroll', onScroll, { passive: true });

  // 닫기. then이 있으면 닫힌 뒤(쌓은 기록 칸이 걷힌 뒤)에 부른다
  function leave(then) {
    if (Ui.pane() === page) { Ui.close(page); if (then) then(); }
    else Ui.close(page, then);
  }

  // issue를 주면(빠른 찾기의 사안) 사안 묶음을 펴고 그 줄을 펼쳐 보이는 곳으로 굴린다
  function open(id, issue) {
    if (!Api.data) return;
    const was = mtId, already = page.classList.contains('on');
    mtId = id;
    if (!findMt()) { mtId = was; Ui.toast('다른 분이 지운 일정이에요.', null, null, 4000); return; }
    if (was !== id) { editing = ''; ta.value = ''; }
    peek = issue || '';
    fill(Api.data);
    grow();
    body.scrollTop = page.scrollTop = 0;
    onScroll();
    if (already) {
      if (was !== id) { page.classList.remove('swap'); void page.offsetWidth; page.classList.add('swap'); }
      Ui.paneShut(false);
      Ui.into(page);
    } else {
      const modal = !Ui.wide();
      Ui.detail(page, v => {
        mtId = editing = peek = '';
        refit();
        toastEl.classList.toggle('low', bar.hidden);
        if (modal) Ui.unstack(typeof v === 'function' ? v : null);
      }, () => open(id));
      if (modal) { Ui.stack(() => Ui.close(page)); toastEl.classList.add('low'); }
      Ui.paneShut(false);
    }
    const row = issue && iss.querySelector('[data-id="' + issue + '"]');
    if (row) {
      openFold('mtp-if');
      row.classList.add('pick');
      setTimeout(() => {
        const sc = body.scrollHeight > body.clientHeight ? body : page, r = row.getBoundingClientRect(), br = sc.getBoundingClientRect();
        sc.scrollTop += r.top - br.top - (br.height - r.height) / 2;
        row.querySelector('.mline:not([hidden]), .memo:not([hidden])').focus({ preventScroll: true });
      }, 420);
      setTimeout(() => row.classList.remove('pick'), 1800);
    }
  }

  $('mtp-back').addEventListener('click', () => leave());
  $('mtp-ed').addEventListener('click', () => Edit.open({ id: mtId }));
  $('mtp-iadd').addEventListener('click', () => Edit.open({ id: mtId })); // 사안은 회의 수정 판의 "사안 더하기"에서
  $('mtp-mo').addEventListener('click', () => MinutePage.open(mtId));
  $('mtp-me').addEventListener('click', () => MinutePage.edit(mtId));
  $('mtp-mx').addEventListener('click', () => MinutePage.remove(mtId));
  $('mtp-wait').addEventListener('click', () => ta.focus()); // 초점이 가면 Ui.keyboard가 칸을 보이는 곳으로 굴린다
  $('mtp-del').addEventListener('click', async () => {
    const m = findMt();
    if (!m) return;
    if (!await Ui.confirm(m.이름 + josa(m.이름, '을', '를') + ' 지울까요?', '모든 세부사항이 사라져요.', '지우기')) return;
    const id = m.id, name = m.이름;
    leave(() => {
      if (Ui.current() !== 'meetings') Ui.go('meetings');
      Ui.removed(name, { 일정: [{ id, 지움: '1' }] });
    });
  });

  Ui.watch(d => { if (mtId && page.classList.contains('on')) fill(d); });

  return { open, current: () => mtId };
})();
