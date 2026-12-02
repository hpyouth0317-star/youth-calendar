'use strict';
// 지난 행사정보 가져오기 · 지난 사안 가져오기(설계서 7절, 시안 M-add · M-event의 아래 판 #im). 판 하나를 두 쓰임으로 쓴다.
//   Import.has(kind, name, selfId)  가져올 지난 것이 있는가(없으면 여는 단추를 숨긴다)
//   Import.open({ kind, name, start, selfId, have, done })
//     kind '행사'·'회의', name 지금 이름(같거나 닮은 지난 행사를 먼저 골라 둔다), start 새 행사 시작일(비면 기한 미리보기 숨김),
//     selfId 지금 행사·회의(알약에서 뺀다), have 이미 있는 줄 글들("이미 있음"), done(고른 줄들, 고른 지난 것, 장소 또는 '')
// 고른 줄의 기한은 지난 기한 그대로 넘긴다. 행사 날짜가 달라진 만큼 옮기는 셈(moveDue)은 부른 쪽이 저장할 때의 시작일로 한다.
// 고르기·기한 셈은 logic.js(pastEvents · pastMeetings · importFromEvent · openIssues · moveDue · dueLabel).

const Import = (() => {
  const $ = id => document.getElementById(id);
  const sheet = $('im'), pills = $('im-pills'), list = $('im-l'), all = $('im-all'), place = $('im-place'), go = $('im-go');
  let o = null, srcs = [], at = 0, rows = [], pick = new Set();

  const sources = (kind, name, selfId) => {
    const d = Api.data ? Api.data.tabs : {}, today = todayYmd();
    return kind === '행사' ? pastEvents(d, name, today, selfId) : pastMeetings(d, today, selfId);
  };
  const has = (kind, name, selfId) => sources(kind, name, selfId).length > 0;

  function choose(i) {
    at = i;
    pick = new Set();
    place.checked = false;
    const src = srcs[at], d = Api.data.tabs;
    rows = o.kind === '행사' ? importFromEvent(d, src, src.날짜, o.have) : openIssues(d, src.id, o.have);
    // 줄: 체크 칸 · 내용 · 오른쪽에 "이미 있음" 또는 옮겨질 기한(새 행사 날짜를 고른 뒤에만)
    list.textContent = '';
    rows.forEach((r, j) => {
      const li = document.createElement('li');
      li.innerHTML = '<label class="ipk"><span class="ipkb"><input type="checkbox"><svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true"><path d="M2.5 7.4l3 3 6-6.4" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></span><span class="it"></span><span class="due"></span></label>';
      const lab = li.firstChild, box = lab.querySelector('input'), side = lab.querySelector('.due');
      box.id = lab.htmlFor = 'im-r-' + j;
      box.disabled = r.had;
      box.dataset.from = r.from;
      lab.querySelector('.it').textContent = r.내용;
      lab.classList.toggle('had', r.had);
      const due = r.had || o.kind !== '행사' || !o.start || !r.기한 ? null : dueLabel(moveDue(r.기한, src.날짜, o.start), todayYmd());
      side.textContent = r.had ? '이미 있음' : due ? due.text : '';
      side.className = 'due ' + (due ? due.tone : 'none');
      side.hidden = !side.textContent;
      list.append(li);
    });
    paint();
  }

  function paint() {
    const ev = o.kind === '행사', src = srcs[at], free = rows.filter(r => !r.had);
    for (const lb of pills.children) { const on = +lb.firstChild.value === at; lb.firstChild.checked = on; lb.classList.toggle('on', on); }
    $('im-none').hidden = rows.length > 0;
    $('im-none').textContent = ev ? '가져올 할 일이 없어요' : '결론이 없는 사안이 없어요';
    $('im-b').hidden = !rows.length;
    all.checked = free.length > 0 && pick.size === free.length;
    all.disabled = !free.length;
    for (const b of list.querySelectorAll('input')) b.checked = pick.has(b.dataset.from);
    $('im-note').hidden = !ev;
    $('im-note').textContent = o.start ? '기한은 행사 날짜가 달라진 만큼 옮겨져요' : '날짜를 고르면 기한이 정해져요';
    $('im-pr').hidden = !ev;
    $('im-pd').textContent = '지난 장소: ' + (src.장소 || '기록 없음');
    place.disabled = !src.장소;
    go.disabled = !pick.size;
    go.textContent = pick.size ? pick.size + '개 가져오기' : '가져오기';
  }

  function open(opt) {
    o = Object.assign({ name: '', start: '', selfId: '', have: [] }, opt);
    srcs = sources(o.kind, o.name, o.selfId);
    if (!srcs.length) return;
    const ev = o.kind === '행사';
    $('im-t').textContent = ev ? '지난 행사정보 가져오기' : '지난 사안 가져오기';
    $('im-lg').textContent = ev ? '지난 행사 고르기' : '지난 회의 고르기';
    list.setAttribute('aria-label', ev ? '가져올 할 일' : '가져올 사안');
    // 위쪽 알약: 행사는 "2025 겨울 수련회"(임기 해와 이름), 회의는 "11월 29일 신리더회의". 첫 알약이 먼저 골라진다
    pills.textContent = '';
    srcs.forEach((r, i) => {
      const lb = document.createElement('label'), x = document.createElement('input');
      lb.className = 'pill';
      x.type = 'radio'; x.name = 'im-src'; x.className = 'sr'; x.value = i;
      lb.append(x, ev ? termOf(r.날짜).year + ' ' + r.이름 : fmtMD(r.날짜) + ' ' + r.이름);
      pills.append(lb);
    });
    pills.scrollLeft = 0;
    list.scrollTop = 0;
    $('im-live').textContent = '';
    choose(0);
    Ui.open(sheet, v => { if (typeof v === 'function') v(); o = null; });
  }

  pills.addEventListener('change', e => { if (o) choose(+e.target.value); });
  list.addEventListener('change', e => {
    const f = e.target.dataset.from;
    if (!o || !f) return;
    e.target.checked ? pick.add(f) : pick.delete(f);
    paint();
  });
  all.addEventListener('change', () => {
    if (!o) return;
    pick = all.checked ? new Set(rows.filter(r => !r.had).map(r => r.from)) : new Set();
    paint();
  });
  place.addEventListener('change', () => { if (o) paint(); });
  $('im-no').addEventListener('click', () => Ui.close(sheet));
  // 가져오기: 판을 내린 뒤 부른 쪽이 줄을 넣는다(판이 내려가는 동안 줄이 하나씩 들어온다)
  go.addEventListener('click', () => {
    if (!o || !pick.size) return;
    Ui.buzz();
    const picked = rows.filter(r => pick.has(r.from)), src = srcs[at], pl = o.kind === '행사' && place.checked ? src.장소 || '' : '', done = o.done;
    Ui.close(sheet, () => done(picked, src, pl));
  });

  return { has, open };
})();
