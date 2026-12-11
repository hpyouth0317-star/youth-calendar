'use strict';
// 프로필 창(설계서 4·7절, 시안 M-home `.prow` · M-wide). 프로필 동그라미(.me-b)를 누르면 단추 아래로 열린다.
// 지금 프로필 · 이름 바꾸기 · 소리 켜기 · 로그아웃. 이름 바꾸기와 로그아웃 확인은 창 안에서 판이 바뀐다.
// 이름 바꾸기는 saveProfile, 로그아웃은 기기 기억(열쇠·받아 둔 자료·알림 읽은 때·시작 화면 본 날)을 지우고 프로필 고르기로.

(() => {
  const $ = id => document.getElementById(id);
  const panel = $('pf'), form = $('pf-rn-f'), inp = $('pf-in'), help = $('pf-help'), saveB = $('pf-save');
  const HELP = '여덟 글자까지 쓸 수 있어요';
  const ERR = { same: '같은 이름이 이미 있어요', name: '쓸 수 없는 글자가 들어 있어요', net: '연결이 끊겼어요. 인터넷을 확인하고 다시 눌러 주세요.' };
  let face = '', busy = false;

  const mine = () => Api.data && Api.data.tabs.프로필.find(r => r.id === Api.data.me);

  // 창 안 판: menu · rename · logout
  function view(v, focus) {
    $('pf-menu').hidden = v !== 'menu';
    form.hidden = v !== 'rename';
    $('pf-logout').hidden = v !== 'logout';
    if (focus) focus.focus({ preventScroll: true });
  }
  function note(text, bad) {
    help.textContent = text;
    help.classList.toggle('err-t', !!bad);
    inp.classList.toggle('bad', !!bad);
    inp.setAttribute('aria-invalid', !!bad);
  }
  const sync = () => { saveB.disabled = busy || !inp.value.trim(); };

  document.addEventListener('click', e => {
    const b = e.target.closest('.me-b');
    if (!b || !Api.data) return;
    snd.checked = Ui.soundOn();
    view('menu');
    Ui.pop(panel, b);
  });
  $('pf-rn').addEventListener('click', () => {
    inp.value = (mine() || {}).이름 || '';
    note(HELP);
    sync();
    view('rename', inp);
  });
  // 소리 켜기: 이 기기의 설정(yc.sound = '1', 서버에 안 보낸다). 켤 때 한 번 들려 준다(누름 안이라 브라우저도 허락한다).
  const snd = $('pf-sound');
  snd.addEventListener('change', () => { Api.store.set('yc.sound', snd.checked ? '1' : null); if (snd.checked) Ui.sound('notice'); });
  $('pf-out').addEventListener('click', () => view('logout', $('pf-no')));
  for (const b of panel.querySelectorAll('[data-back]')) b.addEventListener('click', () => view('menu', $(form.hidden ? 'pf-out' : 'pf-rn')));
  inp.addEventListener('input', () => { note(HELP); sync(); });

  form.addEventListener('submit', async e => {
    e.preventDefault();
    const name = inp.value.trim(), me = mine();
    if (!name || busy || !me) return;
    if (name === me.이름) return view('menu', $('pf-rn'));
    const err = Enter.nameError(name, Api.data.tabs.프로필.filter(r => !r.지움 && r.id !== me.id).map(r => r.이름));
    if (err) return note(err, true);
    busy = true;
    sync();
    note('저장하고 있어요');
    const r = await Api.call({ action: 'saveProfile', id: me.id, name });
    busy = false;
    sync();
    if (!r.ok) return note(ERR[r.error] || '잠시 뒤에 다시 해 주세요', true);
    // 받아 둔 자료에도 고쳐 적는다. 홈 동그라미·이 창·알림 문구가 새 이름으로 다시 그려진다.
    // ponytail: 이 사이에 받던 load가 옛 이름으로 덮으면 다음 받기까지 옛 이름이 보인다. 드물어 두었다.
    const now = mine();
    if (now) { now.이름 = name; Api.store.set('yc.cache', JSON.stringify(Api.data)); }
    Ui.buzz();
    note(HELP);
    view('menu', $('pf-rn'));
    Ui.render();
  });

  $('pf-bye').addEventListener('click', () => {
    Api.flush(); // 되돌리기를 기다리던 저장은 열쇠를 지우기 전에 보낸다
    for (const k of ['yc.device', 'yc.cache', 'yc.noticeSeen', 'yc.noticeCleared', 'yc.splashDay']) Api.store.set(k, null); // yc.deploy(링크)·yc.sound(이 기기 설정)는 둔다
    Api.data = null;
    Ui.go('enter', null, true);
  });

  // 머리의 사진·이름
  Ui.watch(() => {
    const p = mine() || {};
    if (face === p.이름 + '|' + p.사진) return;
    face = p.이름 + '|' + p.사진;
    Ui.face($('pf-cv'), p.이름, p.사진);
    $('pf-nm').textContent = p.이름 || '';
  });
})();
