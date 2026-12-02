'use strict';
// 처음 들어오기(설계서 4절, 7절 ②·⑬, 시안 M-enter). 여섯 장이 옆으로 밀리며 바뀐다.
//   있는 프로필: 고르기(pick) → 비밀번호(pin) → 완료(done)
//   프로필 추가: 고르기 → 초대코드(code) → 이름(name) → 사진(photo) → 비밀번호 두 번(pin) → 완료
//   비밀번호 칸을 관리자가 비운 프로필: 고르기 → 새 비밀번호 두 번(pin) → 완료(서버 enter가 받은 값으로 정한다)
// 초대코드는 휴대폰에 적어 두지 않는다. 이 화면의 기억(s)에만 두고 addProfile에 함께 싣는다.

const Enter = (() => {
  // ── 문구와 셈(화면 없이 시험한다) ──
  const WRONG = '비밀번호가 맞지 않아요. 다시 눌러 주세요';
  // 남은 횟수 둘째 줄: 3번·2번이면 "n번 더 틀리면 잠시 잠겨요", 1번이면 "한 번 더 틀리면 잠겨요", 4번은 없음
  const leftText = left => left === 1 ? '한 번 더 틀리면 잠겨요' : left > 1 && left <= 3 ? left + '번 더 틀리면 잠시 잠겨요' : '';
  // 잠김 문구 두 줄. 서버는 풀리는 때(until)만 주므로 남은 시간으로 단계를 짐작한다(5분 · 30분 · 2시간 · 24시간).
  // ponytail: 30분 잠금이 4분 남았을 때 다시 열면 첫 줄이 "5번 틀려서"로 보인다. 단계까지 맞추려면 서버가 step을 함께 주면 된다.
  function lockText(until, now) {
    const ms = until - now;
    if (ms > 7200000) {
      const u = new Date(until), n = new Date(now), next = new Date(now + 864e5);
      const day = u.toDateString() === n.toDateString() ? '오늘' : u.toDateString() === next.toDateString() ? '내일' : (u.getMonth() + 1) + '월 ' + u.getDate() + '일';
      const h = u.getHours(), time = (h < 12 ? '오전 ' : '오후 ') + ((h + 11) % 12 + 1) + ':' + String(u.getMinutes()).padStart(2, '0');
      return ['여러 번 틀려서 하루 동안 잠겼어요', day + ' ' + time + '부터 누를 수 있어요. 급하면 관리자에게 알려 주세요'];
    }
    const l1 = ms > 300000 ? '또 5번 틀려서 잠겼어요' : '5번 틀려서 잠겼어요';
    if (ms < 60000) return [l1, '곧 풀려요'];
    const min = Math.ceil(ms / 60000), h = Math.floor(min / 60), m = min % 60;
    return [l1, (h ? h + '시간' + (m ? ' ' + m + '분' : '') : m + '분') + ' 뒤에 다시 눌러 주세요'];
  }
  // 이름 검사(서버 badName_과 같은 글자, 겹침은 받아 둔 목록으로 먼저 본다. 마지막 판단은 서버가 한다)
  const BAD = /[\u0000-\u001f\u007f-\u009f­ᅟᅠ᠎​-‏‪-‮⁠-⁯ㅤ﻿ﾠ]/;
  const nameError = (name, names) => BAD.test(name) ? '쓸 수 없는 글자가 들어 있어요' : names.includes(name) ? '같은 이름이 이미 있어요' : '';
  const failText = e => e === 'net' ? '연결이 끊겼어요. 인터넷을 확인하고 다시 눌러 주세요.' : '잠시 뒤에 다시 해 주세요';
  const CODE_ERR = {
    locked: '지금은 초대코드를 확인할 수 없어요. 10분 뒤에 다시 해 주세요.',
    setup: '지금은 프로필을 만들 수 없어요. 관리자에게 알려 주세요',
  };

  if (typeof document === 'undefined') return { leftText, lockText, nameError };

  // 올린 사진: 가운데를 정사각형으로 잘라 256px JPEG로 줄인다. 글자가 4만 자를 넘으면 화질을 낮춘다. 못 읽으면 ''.
  // CSP가 blob: 그림을 막으므로 data: 글자로 읽는다.
  async function shrink(file) {
    const url = await new Promise(res => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => res(''); r.readAsDataURL(file); });
    const img = new Image();
    try { img.src = url; await img.decode(); } catch (e) { return ''; }
    const w = img.naturalWidth, h = img.naturalHeight, side = Math.min(w, h);
    if (!side) return '';
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = '#111'; // 투명한 그림은 동그라미 바탕색으로
    g.fillRect(0, 0, 256, 256);
    g.drawImage(img, (w - side) / 2, (h - side) / 2, side, side, 0, 0, 256, 256);
    for (const q of [0.85, 0.7, 0.55, 0.4, 0.25, 0.1]) {
      const d = c.toDataURL('image/jpeg', q);
      if (d.length <= 40000) return d;
    }
    return '';
  }

  const $ = id => document.getElementById(id);
  const STEPS = ['pick', 'pin', 'code', 'name', 'photo', 'done'];
  const msgEl = $('e-msg'), dots = $('e-dots'), keys = Array.from($('e-pad').querySelectorAll('button'));
  const cd = $('e-cd'), cdGo = $('e-cd-go'), nm = $('e-nm'), nmGo = $('e-nm-go'), pv = $('e-pv');
  // 이 화면의 기억. adding: 새 프로필을 만드는 중, first: 처음 누른 비밀번호(두 번 정할 때), until: 잠김이 풀리는 때(ms)
  let s = {};
  let timer = 0;

  // ── 장 넘기기 ──
  function go(step, back) {
    if (!back) s.hist.push(s.step);
    s.step = step;
    for (const k of STEPS) {
      const p = $('e-' + k), here = k === step;
      p.classList.toggle('cur', here);
      p.classList.toggle('left', !here && s.hist.includes(k));
      p.classList.toggle('right', !here && !s.hist.includes(k));
      p.inert = !here;
    }
    const f = step === 'code' ? cd : step === 'name' ? nm : $('e-' + step).querySelector('h1');
    f.focus({ preventScroll: true });
  }
  // 앞 장으로 되감는다(서버가 이름·사진·초대코드를 거절했을 때). 그 장 뒤의 기록은 버린다.
  function rewind(step) {
    while (s.hist.length && s.hist[s.hist.length - 1] !== step) s.hist.pop();
    s.hist.pop();
    go(step, true);
  }
  function back() {
    const prev = s.hist.pop() || 'pick';
    Object.assign(s, { pin: '', first: '', msg: null, busy: false });
    go(prev, true);
    paintPin();
  }
  for (const b of document.querySelectorAll('.enter [data-back]')) b.addEventListener('click', back);

  // ── 프로필 고르기 ──
  async function loadList() {
    $('e-skel').hidden = false;
    $('e-fail').hidden = $('e-list').hidden = true;
    const r = await Api.call({ action: 'profiles' });
    $('e-skel').hidden = true;
    if (r.error === 'nolink') return noLink();
    if (!r.ok) { $('e-fail').hidden = false; return; }
    s.list = r.profiles || [];
    drawList();
  }
  function noLink() {
    $('e-pick-t').textContent = '카톡에 올린 링크로 다시 열어 주세요';
    $('e-pick-s').hidden = true;
    $('e-skel').hidden = $('e-fail').hidden = $('e-list').hidden = true;
  }
  function drawList() {
    const ul = $('e-list');
    ul.textContent = '';
    const item = (cv, label, sub, act) => {
      const li = document.createElement('li'), b = document.createElement('button'), n = document.createElement('span');
      b.type = 'button';
      b.className = 'pf';
      n.className = 'pf-n' + (sub ? ' sub' : '');
      n.textContent = label;
      b.append(cv, n);
      b.addEventListener('click', act);
      li.append(b);
      ul.append(li);
    };
    for (const p of s.list) {
      const cv = document.createElement('span');
      cv.className = 'cv s84';
      cv.setAttribute('aria-hidden', 'true');
      Ui.face(cv, p.이름, p.사진);
      item(cv, p.이름, false, () => pick(p));
    }
    const plus = document.createElement('span');
    plus.className = 'cv s84 ghost';
    plus.setAttribute('aria-hidden', 'true');
    plus.innerHTML = '<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>';
    item(plus, '프로필 추가', true, startAdd);
    ul.hidden = false;
  }
  $('e-reload').addEventListener('click', loadList);

  function pinHead(name, photo) {
    Ui.face($('e-pin-cv'), name, photo);
    $('e-pin-h').textContent = name;
  }
  function pick(p) {
    Object.assign(s, { sel: p, adding: false, mode: p.hasPin ? 'enter' : 'set', pin: '', first: '', msg: null, until: 0 });
    $('e-note').hidden = true;
    pinHead(p.이름, p.사진);
    go('pin');
    paintPin();
  }

  // ── 비밀번호 ──
  function paintPin() {
    const now = Date.now(), locked = s.until > now;
    let m = s.msg;
    if (locked) m = lockText(s.until, now).concat(true);
    else if (!m) m = [s.mode === 'enter' ? '비밀번호 4자리를 눌러 주세요' : s.first ? '한 번 더 눌러 주세요' : '쓸 비밀번호 4자리를 정해 주세요', '', false];
    msgEl.firstElementChild.textContent = m[0];
    msgEl.lastElementChild.textContent = m[1];
    msgEl.lastElementChild.hidden = !m[1];
    msgEl.classList.toggle('err', !!m[2]);
    $('e-lock').hidden = !locked;
    dots.hidden = locked;
    Array.from(dots.children).forEach((d, i) => d.classList.toggle('on', i < s.pin.length));
    dots.setAttribute('aria-label', s.pin.length + '자리 눌림, 4자리 중');
    for (const k of keys) k.disabled = locked || s.busy;
    $('e-pin').querySelector('[data-back]').textContent = s.hist[s.hist.length - 1] === 'pick' ? '‹ 프로필' : '‹ 뒤로';
    // 잠긴 동안 남은 시간을 고쳐 쓰고, 풀리면 숫자판을 다시 켠다
    clearInterval(timer);
    if (locked) timer = setInterval(() => { if (s.until <= Date.now()) { s.until = 0; s.msg = null; } paintPin(); }, 5000);
  }
  function shake(el) {
    Ui.buzz(40);
    el.classList.remove('shake');
    void el.offsetWidth; // 다시 흔들리게 한 번 그린다
    el.classList.add('shake');
  }
  function press(d) {
    if (s.busy || s.until > Date.now() || s.pin.length >= 4) return;
    Ui.buzz(6);
    s.pin += d;
    s.msg = null;
    paintPin();
    if (s.pin.length === 4) setTimeout(full, 180);
  }
  function erase() {
    if (s.busy || s.until > Date.now()) return;
    s.pin = s.pin.slice(0, -1);
    paintPin();
  }
  keys.forEach(k => k.addEventListener('click', () => (k.classList.contains('del') ? erase() : press(k.textContent))));
  document.addEventListener('keydown', e => {
    if (Ui.current() !== 'enter' || s.step !== 'pin' || e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^[0-9]$/.test(e.key)) press(e.key);
    else if (e.key === 'Backspace') erase();
  });

  function full() {
    const pin = s.pin;
    if (s.mode === 'enter') return enter(pin);
    if (!s.first) { s.first = pin; s.pin = ''; paintPin(); return; }
    if (s.first !== pin) {
      Object.assign(s, { first: '', pin: '', msg: ['두 번이 달라요. 처음부터 정해 주세요', '', true] });
      shake(dots);
      paintPin();
      return;
    }
    s.adding ? create() : enter(pin);
  }

  async function enter(pin) {
    Object.assign(s, { busy: true, msg: ['확인하고 있어요', '', false] });
    paintPin();
    const r = await Api.call({ action: 'enter', id: s.sel.id, pin });
    Object.assign(s, { busy: false, pin: '', msg: null });
    if (r.ok) return welcome(r, s.sel.이름);
    if (r.error === 'locked') s.until = Date.parse(r.until) || Date.now() + 300000;
    else if (r.error === 'wrong') { Object.assign(s, { mode: 'enter', first: '', msg: [WRONG, leftText(r.left), true] }); shake(dots); }
    else if (r.error === 'pin') s.first = ''; // 비운 칸에 4자리가 아닌 값: 처음부터 다시 정한다
    else s.msg = [failText(r.error), '', true]; // 정하던 비밀번호(first)는 두어, 한 번만 다시 누르면 된다
    paintPin();
  }

  function welcome(r, name) {
    clearInterval(timer);
    Api.keep(r);
    $('e-done-h').textContent = '반가워요, ' + name + ' 님';
    go('done');
  }
  $('e-start').addEventListener('click', () => { Ui.go('home', null, true); Api.start(); Splash.run(); });

  // ── 프로필 추가 ──
  function startAdd() {
    Object.assign(s, { adding: true, sel: null, invite: '', name: '', photo: '', first: '', pin: '', msg: null });
    cd.value = nm.value = '';
    codeMsg('');
    nameMsg('');
    $('e-phm').textContent = '';
    $('e-note').hidden = true;
    syncCode();
    nmGo.disabled = true;
    go('code');
  }

  function codeMsg(text, tone, bad) {
    $('e-cdm').textContent = text;
    $('e-cdm').className = 'fmsg ' + (tone === 'info' ? 'info' : 'err-t');
    cd.classList.toggle('bad', !!bad);
    cd.setAttribute('aria-invalid', !!bad);
  }
  const syncCode = () => { cdGo.disabled = !cd.value.trim() || s.busy; };
  cd.addEventListener('input', () => { codeMsg(''); syncCode(); });
  $('e-code-f').addEventListener('submit', async e => {
    e.preventDefault();
    const code = cd.value.trim();
    if (!code || s.busy) return;
    s.busy = true;
    syncCode();
    codeMsg('확인하고 있어요', 'info');
    const r = await Api.call({ action: 'checkInvite', invite: code });
    s.busy = false;
    syncCode();
    if (r.ok) {
      s.invite = code;
      codeMsg('');
      // 마지막 단계에서 코드가 바뀌어 돌아온 길이면, 정해 둔 이름·사진·비밀번호로 바로 만든다
      if (s.first) { go('pin'); create(); } else go('name');
      return;
    }
    if (r.error === 'invite') { codeMsg('초대코드가 맞지 않아요', 'err', true); shake($('e-cd-w')); }
    else codeMsg(CODE_ERR[r.error] || failText(r.error));
  });

  function nameMsg(text, bad) {
    $('e-nmm').textContent = text;
    nm.classList.toggle('bad', !!bad);
    nm.setAttribute('aria-invalid', !!bad);
  }
  nm.addEventListener('input', () => { nameMsg(''); nmGo.disabled = !nm.value.trim(); });
  nmGo.addEventListener('click', () => {
    const n = nm.value.trim();
    const err = nameError(n, s.list.map(p => p.이름));
    if (err) return nameMsg(err, true);
    s.name = n;
    paintPhoto();
    go('photo');
  });

  // 사진: 동물 8 + 올리기. 같은 동물을 다시 누르면 고름을 푼다.
  const anis = $('e-anis');
  for (const [k, [label]] of Object.entries(Ui.animals)) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'pk';
    b.dataset.v = k;
    b.setAttribute('aria-label', label + ' 그림');
    b.innerHTML = '<span class="cv s76" aria-hidden="true"></span>';
    Ui.face(b.firstChild, '', k);
    b.addEventListener('click', () => { Ui.buzz(6); setPhoto(s.photo === k ? '' : k); });
    anis.append(b);
  }
  const plus = document.createElement('button');
  plus.type = 'button';
  plus.className = 'pk';
  plus.setAttribute('aria-label', '내 사진 올리기');
  plus.setAttribute('aria-haspopup', 'dialog');
  plus.innerHTML = '<span class="cv s76 dash" aria-hidden="true"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg></span>';
  plus.addEventListener('click', () => Ui.open($('e-up')));
  anis.append(plus);
  $('e-up-no').addEventListener('click', () => Ui.close($('e-up')));
  $('e-file').addEventListener('change', async e => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    Ui.close($('e-up'));
    if (!f) return;
    const d = await shrink(f);
    if (d) setPhoto(d);
    else $('e-phm').textContent = '이 사진은 쓸 수 없어요. 다른 사진을 골라 주세요';
  });

  function setPhoto(v) {
    s.photo = v;
    $('e-phm').textContent = '';
    paintPhoto();
    pv.classList.remove('pop');
    void pv.offsetWidth;
    pv.classList.add('pop');
  }
  function paintPhoto() {
    const a = Ui.animals[s.photo];
    Ui.face(pv, s.name, s.photo);
    pv.setAttribute('aria-label', !s.photo ? '고른 사진 없음, 이름 글자로 보여요' : '고른 사진: ' + (a ? a[0] : '내 사진'));
    for (const b of anis.children) {
      const on = b === plus ? s.photo.startsWith('data:') : b.dataset.v === s.photo;
      b.classList.toggle('on', on);
      if (b !== plus) b.setAttribute('aria-pressed', on);
    }
  }
  $('e-ph-go').addEventListener('click', () => {
    s.mode = 'set';
    pinHead(s.name, s.photo);
    go('pin');
    if (s.first) create(); else paintPin();
  });

  async function create() {
    Object.assign(s, { busy: true, msg: ['프로필을 만들고 있어요', '', false] });
    paintPin();
    const r = await Api.call({ action: 'addProfile', invite: s.invite, name: s.name, photo: s.photo, pin: s.first });
    Object.assign(s, { busy: false, pin: '', msg: null });
    if (r.ok) return welcome(r, s.name);
    paintPin();
    // 이름·사진·비밀번호(first)는 그대로 두고 고칠 장으로 되감는다
    if (r.error === 'invite') { rewind('code'); codeMsg('초대코드가 바뀌었어요. 새 코드를 넣어 주세요.', 'err', true); }
    else if (CODE_ERR[r.error]) { rewind('code'); codeMsg(CODE_ERR[r.error]); }
    else if (r.error === 'same') { rewind('name'); nameMsg('같은 이름이 이미 있어요', true); }
    else if (r.error === 'name') { rewind('name'); nameMsg('쓸 수 없는 글자가 들어 있어요', true); }
    else if (r.error === 'full') { rewind('name'); nameMsg('프로필이 가득 찼어요. 관리자에게 알려 주세요'); }
    else if (r.error === 'photo') { rewind('photo'); $('e-phm').textContent = '이 사진은 쓸 수 없어요. 다른 사진을 골라 주세요'; }
    else if (r.error === 'pin') { s.first = ''; paintPin(); }
    else { s.msg = [failText(r.error), '', true]; paintPin(); } // first는 두어, 한 번 더 누르면 다시 보낸다
  }

  // ── 화면에 들어올 때마다 처음 장으로 ──
  Ui.screen('enter', {
    show(p) {
      clearInterval(timer);
      s = { step: 'pick', hist: [], list: [], sel: null, adding: false, mode: 'enter', pin: '', first: '', msg: null, busy: false, until: 0, invite: '', name: '', photo: '' };
      for (const k of STEPS) {
        const el = $('e-' + k);
        el.classList.toggle('cur', k === 'pick');
        el.classList.remove('left');
        el.classList.toggle('right', k !== 'pick');
        el.inert = k !== 'pick';
      }
      $('e-pick-t').textContent = '누가 쓰시나요?';
      $('e-pick-s').hidden = false;
      $('e-note').textContent = p.note || '';
      $('e-note').hidden = !p.note;
      if (Api.hasLink()) loadList(); else noLink();
    },
  });

  return { leftText, lockText, nameError, shrink };
})();

// Node 시험에서만 쓰인다(문구 셈).
if (typeof module !== 'undefined') module.exports = Enter;
