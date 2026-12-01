/** @OnlyCurrentDoc */
// 청년부 달력 서버 (설계서 4·5·6절).
// 이 스크립트가 붙은 시트 하나만 읽고 쓴다(@OnlyCurrentDoc로 권한을 그 시트로 좁힌다).
// 이름이 _로 끝나는 함수는 편집기 실행 목록에 나오지 않는다. 그래서 목록에는 setup과 doPost만 보인다.

// 탭과 머리글. 시트가 곧 다음 해 리더가 읽는 기록이라 머리글은 한글이다(설계서 5절).
const TABS = {
  '일정': ['id', '종류', '이름', '날짜', '끝날', '시간', '장소', '고친이', '고친때', '지움'],
  '항목': ['id', '종류', '내용', '일정id', '부모id', '기한', '맡은이', '끝냄', '메모', '고친이', '고친때', '지움'],
  '프로필': ['id', '이름', '사진', '비밀번호', '만든때', '지움'],
  '기록': ['때', '누가', '무엇', '탭', '대상id', '이름', '바뀐칸'],
  '회의록': ['회의id', '본문', '고친이', '고친때', '지움'],
  '말씀': ['번호', '본문', '장절'],
};

// 편집기에서 한 번 실행한다. 여러 번 돌려도 있는 것은 건드리지 않는다.
function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  for (const [name, head] of Object.entries(TABS)) {
    const sh = ss.getSheetByName(name) || ss.insertSheet(name);
    // 모든 칸을 일반 텍스트로 둔다. 날짜가 시간대 탓에 밀리지 않고, 숫자처럼 생긴 id·해시가 바뀌지 않게.
    sh.getRange(1, 1, sh.getMaxRows(), sh.getMaxColumns()).setNumberFormat('@');
    // 머리글이 이미 있으면 그대로 둔다. 머리글을 바꾸는 일은 먼저 묻는다(설계서 16절).
    if (!sh.getRange(1, 1).getValue()) {
      sh.getRange(1, 1, 1, head.length).setValues([head]);
      sh.setFrozenRows(1);
    }
  }
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('SECRET')) {
    // getUuid는 안전한 난수로 만든다. 둘을 이어 244비트쯤 된다.
    props.setProperty('SECRET', (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''));
  }
}

const HANDLERS = {
  profiles: profiles_, addProfile: addProfile_, enter: enter_, load: load_, saveProfile: saveProfile_,
  checkInvite: checkInvite_, save: save_, ingest: ingest_,
};

const MAX_PROFILES = 12;   // 링크를 아는 사람이 마구 만드는 일을 막는 값싼 둑(설계서 4절)
const MAX_TRIES = 5;       // 5번 틀리면
// 잠글 때마다 길어진다: 5분 → 30분 → 2시간 → 그 뒤로는 24시간(사용자 결정 2026-12-01).
// 맞는 비밀번호로 들어오거나 비밀번호를 다시 정하면 처음 단계로 돌아간다.
const LOCK_STEPS = [300, 1800, 7200, 86400];
const TRY_FORGET = 300;    // 잠기기 전 틀린 횟수는 마지막 틀림에서 5분 지나면 잊는다
const INVITE_TRIES = 10;   // 초대코드를 서버 전체에서 10분 안에 10번 틀리면
const INVITE_SECONDS = 600; // 10분 동안 프로필 만들기를 막는다

// save·ingest가 받는 탭과 그 탭의 열쇠 칸. 회의록은 회의 하나에 줄 하나라 회의id가 열쇠다.
const WRITABLE = { '일정': 'id', '항목': 'id', '회의록': '회의id' };
const MAX_ROWS = 100;
const MAX_LEN = { 이름: 60, 장소: 60, 내용: 200, 메모: 500, 본문: 20000 };
// 본문 글자 수 상한. 사진 4만 5천 자, 회의록 2만 자 몇 개, 100줄이 넉넉히 들어간다.
const MAX_BODY = 300000;

// 주소 하나가 JSON을 받아 JSON으로 답한다. 화면은 미리 묻는 요청이 생기지 않게 text/plain으로 보낸다.
function doPost(e) {
  let res;
  try {
    const body = e && e.postData && e.postData.contents;
    if (typeof body !== 'string' || body.length > MAX_BODY) throw new Error('size');
    const req = JSON.parse(body);
    // action은 글자여야 한다. ["load"] 같은 배열이 글자로 바뀌어 통과하지 않게.
    const fn = typeof req.action === 'string' && Object.prototype.hasOwnProperty.call(HANDLERS, req.action) ? HANDLERS[req.action] : null;
    res = fn ? fn(req) : fail_('action');
  } catch (err) {
    // 오류 종류만 남긴다. 메시지에는 요청 본문 일부(열쇠·비밀번호)가 섞일 수 있다.
    console.error('doPost: ' + (err && err.message === 'setup' ? 'setup' : err && err.name));
    // 'setup'은 탭이나 SECRET이 없을 때다(INVITE_CODE·INGEST_PROFILE이 없을 때도 그 요청이 setup을 돌려준다).
    // 그 밖의 속사정은 답에 싣지 않는다.
    res = fail_(err && err.message === 'setup' ? 'setup' : 'bad');
  }
  return ContentService.createTextOutput(JSON.stringify(res)).setMimeType(ContentService.MimeType.JSON);
}

// ── 요청 ─────────────────────────────────────────────

// 열쇠 없음. 비밀번호 해시는 싣지 않고, 정해져 있는지만 알린다.
function profiles_() {
  const list = rows_('프로필').filter(p => !p.지움)
    .map(p => ({ id: p.id, 이름: p.이름, 사진: p.사진, hasPin: hasPin_(p) }));
  return { ok: true, profiles: list };
}

// 열쇠 없음. { name, photo, pin, invite } → { id, key }
// 처음 만들 때는 초대코드(스크립트 속성 INVITE_CODE)가 맞아야 한다(사용자 결정 2026-12-01).
// 틀리면 { error:'invite' }, 서버 전체로 너무 많이 틀렸으면 { error:'locked', until }.
function addProfile_(req) {
  const name = trimmed_(req.name);
  const pin = String(req.pin || '');
  const photo = String(req.photo || '');
  const bad = badName_(name) || (/^\d{4}$/.test(pin) ? '' : 'pin') || badPhoto_(photo);
  if (bad) return fail_(bad);
  // 화면이 앞 단계에서 checkInvite로 맞혔더라도 여기서 다시 본다. 앞 단계를 믿지 않는다.
  const code = inviteCode_();
  if (!code) return fail_('setup');
  // 겹침과 개수는 잠근 채로 본다. 둘이 동시에 같은 이름으로 만들거나 13번째를 함께 넘기지 않게.
  // 초대코드 횟수도 잠근 채로 센다. 겹침·개수보다 먼저 봐서, 코드를 모르는 사람에게는 이름이 겹치는지도 알리지 않는다.
  return withLock_(() => {
    const locked = inviteFails_(String(req.invite || '').trim(), code);
    if (locked) return locked;
    const live = rows_('프로필').filter(p => !p.지움);
    if (live.some(p => p.이름 === name)) return fail_('same');
    if (live.length >= MAX_PROFILES) return fail_('full');
    const id = newProfileId_();
    const hash = pinHash_(id, pin);
    appendRows_('프로필', [{ id, 이름: name, 사진: photo, 비밀번호: hash, 만든때: now_() }]);
    return { ok: true, id, key: deviceKey_(id, hash) };
  });
}

// 열쇠 없음. { invite } → { ok:true }. 화면이 초대코드 화면에서 바로 맞는지 알려 주려고 쓴다.
// 틀린 횟수는 addProfile과 같은 셈에 들어간다. 그래야 이 길로 마구 맞혀 볼 수 없다.
function checkInvite_(req) {
  const code = inviteCode_();
  if (!code) return fail_('setup');
  return withLock_(() => inviteFails_(String(req.invite || '').trim(), code) || { ok: true });
}

// 스크립트 속성 INVITE_CODE. 붙여 넣을 때 딸려 온 앞뒤 빈칸은 뗀다. 없으면 ''.
function inviteCode_() {
  return String(PropertiesService.getScriptProperties().getProperty('INVITE_CODE') || '').trim();
}

// 초대코드를 견준다. 맞으면 null, 틀리거나 막혔으면 돌려줄 답.
// 둘을 각각 SECRET으로 HMAC한 뒤 견준다. 길이가 달라도 같은 길이의 글자를 끝까지 견주게 된다(설계서 4절).
// 프로필마다가 아니라 서버 전체로 센다. 맞힐 대상이 코드 하나뿐이기 때문이다.
// 첫 틀림부터 10분 안에 10번이면 10분 막는다. 막힌 동안은 맞는 코드도 받지 않는다.
// ponytail: CacheService는 드물게 먼저 비워질 수 있다. 그러면 횟수가 처음부터 다시 센다. 5명이 쓰는 앱이라 받아들인다.
function inviteFails_(sent, code) {
  const cache = CacheService.getScriptCache();
  const now = Date.now();
  let st = JSON.parse(cache.get('invite') || 'null');
  if (st && st.until && now < st.until) return { ok: false, error: 'locked', until: timeText_(st.until) };
  if (!st || st.until || now - st.start > INVITE_SECONDS * 1000) st = { n: 0, start: now };
  if (sameText_(hmacHex_('invite|' + sent), hmacHex_('invite|' + code))) return null;
  st.n++;
  if (st.n >= INVITE_TRIES) st.until = now + INVITE_SECONDS * 1000;
  cache.put('invite', JSON.stringify(st), INVITE_SECONDS * 2);
  return st.until ? { ok: false, error: 'locked', until: timeText_(st.until) } : fail_('invite');
}

// 열쇠 없음. { id, pin } → { id, key }
// 틀리면 { error:'wrong', left: 남은 횟수 }, 막혔으면 { error:'locked', until: 풀리는 때 }.
// 없는 프로필·지운 프로필이면 left 없이 { error:'wrong' }.
// 비밀번호 칸이 빈 프로필(관리자가 비움)은 받은 4자리를 새 비밀번호로 정한다(설계서 4절).
function enter_(req) {
  const id = String(req.id || '');
  const pin = String(req.pin || '');
  // 세는 동안 잠근다. 한꺼번에 여러 번 보내 횟수를 비켜 가는 수를 막는다.
  return withLock_(() => {
    const t = table_('프로필');
    const i = t.rows.findIndex(r => r.id === id && !r.지움);
    if (i < 0) return fail_('wrong');
    const p = t.rows[i];
    // 횟수와 잠금 단계는 프로필마다 스크립트 속성 'tries:id'에 { n, at, until, step }로 둔다.
    // 캐시는 저절로 비워져 단계가 사라질 수 있어 쓰지 않는다.
    const props = PropertiesService.getScriptProperties();
    const pk = 'tries:' + id;
    if (!hasPin_(p)) {
      if (!/^\d{4}$/.test(pin)) return fail_('pin');
      const hash = pinHash_(id, pin);
      writeCell_(t, i, '비밀번호', hash);
      props.deleteProperty(pk);
      return { ok: true, id, key: deviceKey_(id, hash) };
    }
    const now = Date.now();
    let st = JSON.parse(props.getProperty(pk) || '{}');
    if (st.until && now < st.until) return { ok: false, error: 'locked', until: timeText_(st.until) };
    // 잠금이 풀렸거나 마지막 틀림에서 오래 지났으면 횟수만 새로 센다. 단계는 둔다.
    if (st.until || now - (st.at || 0) > TRY_FORGET * 1000) st = { n: 0, step: st.step || 0 };
    if (/^\d{4}$/.test(pin) && sameText_(pinHash_(id, pin), p.비밀번호)) {
      props.deleteProperty(pk);
      return { ok: true, id, key: deviceKey_(id, p.비밀번호) };
    }
    st.n++;
    st.at = now;
    if (st.n >= MAX_TRIES) {
      st.until = now + LOCK_STEPS[Math.min(st.step, LOCK_STEPS.length - 1)] * 1000;
      st.step++;
    }
    props.setProperty(pk, JSON.stringify(st));
    return st.until ? { ok: false, error: 'locked', until: timeText_(st.until) }
      : { ok: false, error: 'wrong', left: MAX_TRIES - st.n };
  });
}

// 기기 열쇠. 자기 프로필의 이름·사진만 고친다. { key, id?, name?, photo? }
// 보낸 것만 바꾼다. id를 보냈다면 열쇠의 프로필id와 같아야 한다.
function saveProfile_(req) {
  const who = whoIs_(req.key);
  if (!who) return fail_('auth');
  if (who.ingest || (req.id !== undefined && String(req.id) !== who.me)) return fail_('denied');
  const name = trimmed_(req.name); // 보내지 않았으면 undefined
  const photo = req.photo === undefined ? null : String(req.photo);
  const bad = (name !== undefined && badName_(name)) || (photo !== null && badPhoto_(photo));
  if (bad) return fail_(bad);
  return withLock_(() => {
    const t = table_('프로필');
    const i = t.rows.findIndex(r => r.id === who.me);
    if (i < 0) return fail_('auth');
    if (name !== undefined) {
      if (t.rows.some((r, j) => j !== i && !r.지움 && r.이름 === name)) return fail_('same');
      writeCell_(t, i, '이름', name);
    }
    if (photo !== null) writeCell_(t, i, '사진', photo);
    return { ok: true };
  });
}

// 기기 열쇠. { key, tabs: { 일정: [줄…], 항목: [줄…], 회의록: [줄…] } }
// 줄은 { 칸이름: 글자 }. 열쇠 칸이 있는 줄이면 보낸 칸만 덮고, 없으면 새 줄을 만든다.
function save_(req) {
  const who = whoIs_(req.key);
  if (!who) return fail_('auth');
  // 넣기 열쇠는 새 줄만 넣는다. 고치기·지우기 길인 save는 열어 주지 않는다(설계서 6절).
  if (who.ingest) return fail_('denied');
  return write_(req.tabs, who.me, false);
}

// 넣기 열쇠. save와 같은 꼴로 새 줄만 받는다. 고친이와 기록의 누가는 INGEST_PROFILE로 적는다.
function ingest_(req) {
  const who = whoIs_(req.key);
  if (!who) return fail_('auth');
  // 기기 열쇠는 save로 쓴다. 이 길은 Claude의 넣기 열쇠만 쓴다.
  if (!who.ingest) return fail_('denied');
  // INGEST_PROFILE이 없으면 누가 넣었는지 적을 수 없다. 관리자가 스크립트 속성에 넣어야 한다.
  if (!who.me || !rows_('프로필').some(p => p.id === who.me)) return fail_('setup');
  return write_(req.tabs, who.me, true);
}

// save와 ingest가 함께 쓴다. onlyNew면 있는 줄과 지움 값을 거절한다.
// 하나라도 어긋나면 아무것도 쓰지 않는다. 그래서 검사를 모두 마친 뒤에 쓴다.
function write_(tabs, me, onlyNew) {
  if (!tabs || typeof tabs !== 'object' || Array.isArray(tabs)) return bad_('tabs');
  let count = 0;
  for (const [tab, list] of Object.entries(tabs)) {
    // 내 것인 이름만 본다. 'constructor'·'__proto__'·'toString' 같은 물려받은 이름을 탭으로 읽지 않게.
    if (!Object.prototype.hasOwnProperty.call(WRITABLE, tab) || !Array.isArray(list)) return bad_('tabs', tab);
    count += list.length;
  }
  if (count < 1 || count > MAX_ROWS) return bad_('rows');

  return withLock_(() => {
    const t = {};
    const view = {}; // 탭마다 열쇠 → 이번 저장이 끝난 뒤의 줄. 같은 요청에서 만드는 줄을 가리킬 수 있게.
    for (const tab of Object.keys(WRITABLE)) {
      t[tab] = table_(tab);
      view[tab] = new Map(t[tab].rows.map(r => [r[WRITABLE[tab]], r]));
    }
    const profileIds = new Set(rows_('프로필').map(p => p.id));
    const stamp = now_();
    const plan = [];

    // 1. 칸 이름과 열쇠를 보고, 있는 줄과 합친다.
    for (const tab of Object.keys(WRITABLE)) {
      const K = WRITABLE[tab];
      for (const [n, sent] of (tabs[tab] || []).entries()) {
        if (!sent || typeof sent !== 'object' || Array.isArray(sent)) return bad_('invalid', tab, n);
        for (const [col, v] of Object.entries(sent)) {
          if (!TABS[tab].includes(col) || typeof v !== 'string') return bad_('invalid', tab, n, col);
        }
        const key = sent[K];
        if (!/^[a-z0-9]{10}$/.test(key || '') || plan.some(q => q.tab === tab && q.key === key)) {
          return bad_('invalid', tab, n, K);
        }
        const i = t[tab].rows.findIndex(r => r[K] === key);
        // 지운 줄도 "있는 줄"이다. 같은 회의에 회의록을 다시 쓰면 그 줄을 되살려 덮는다(설계서 5절).
        if (onlyNew && i >= 0) return bad_('exists', tab, n, K);
        if (onlyNew && sent.지움) return bad_('invalid', tab, n, '지움');
        const before = i >= 0 ? t[tab].rows[i] : null;
        // 있는 줄의 종류는 바꾸지 못한다. 회의를 행사로 바꾸면 딸린 사안·회의록이 갈 곳이 없다(설계서 18절 짐작 4).
        if (before && sent.종류 !== undefined && sent.종류 !== before.종류) return bad_('invalid', tab, n, '종류');
        const row = Object.assign({}, before || {}, sent);
        // 고친이·고친때는 보낸 값을 버리고 서버가 적는다.
        row.고친이 = before ? before.고친이 : '';
        row.고친때 = before ? before.고친때 : '';
        // 지움에는 지운 시각을 서버가 적는다. 이미 지운 줄은 처음 지운 때를 둔다.
        if (sent.지움 !== undefined) row.지움 = sent.지움 ? (before && before.지움) || stamp : '';
        plan.push({ tab, key, n, i, before, row });
        view[tab].set(key, row);
      }
    }

    // 2. 합친 줄을 검사한다. 보낸 칸만이 아니라 줄 전체가 규칙에 맞아야 한다.
    for (const q of plan) {
      const col = badRow_(q.tab, q.row, view, profileIds);
      if (col) return bad_('invalid', q.tab, q.n, col);
    }

    // 3. 쓰고, 바뀐 줄마다 기록을 남긴다.
    const add = { '일정': [], '항목': [], '회의록': [] };
    const logs = [];
    let written = 0;
    for (const q of plan) {
      const cols = TABS[q.tab].filter(c => c !== '고친이' && c !== '고친때');
      const changed = q.before ? cols.filter(c => (q.row[c] || '') !== (q.before[c] || '')) : null;
      if (changed && !changed.length) continue; // 바뀐 것이 없으면 쓰지도 기록하지도 않는다
      q.row.고친이 = me;
      q.row.고친때 = stamp;
      if (q.before) {
        t[q.tab].rows[q.i] = q.row;
        writeRow_(t[q.tab], q.i);
      } else {
        add[q.tab].push(q.row);
      }
      written++;
      // 체크리스트 줄은 기록하지 않는다. 알림이 시끄러워진다(설계서 5절).
      // 고치기 전 줄로 가린다. 할 일에 부모id를 달며 지워 기록 없이 숨기는 길을 막는다.
      if (q.tab === '항목' && (q.before || q.row).부모id) continue;
      let what = '더함';
      let cols2 = '';
      if (changed) {
        if (changed.includes('지움') && q.row.지움) what = '지움';
        else if (q.tab === '항목' && changed.length === 1 && changed[0] === '끝냄' && q.row.끝냄) what = '끝냄';
        else { what = '고침'; cols2 = changed.join(','); }
      }
      const label = q.tab === '일정' ? q.row.이름 : q.tab === '항목' ? q.row.내용 : view['일정'].get(q.key).이름;
      logs.push({ 때: stamp, 누가: me, 무엇: what, 탭: q.tab, 대상id: q.key,
        이름: String(label || '').replace(/\s+/g, ' ').slice(0, 60), 바뀐칸: cols2 });
    }
    for (const tab of Object.keys(add)) appendRows_(tab, add[tab]);
    appendRows_('기록', logs);
    return { ok: true, count: written, at: stamp };
  });
}

// 줄 하나가 설계서 5·6절의 꼴에 맞는지 본다. 어긋난 칸 이름을, 맞으면 ''를 돌려준다.
function badRow_(tab, r, view, profileIds) {
  const ymd = v => !v || isDate_(v);
  for (const [col, max] of Object.entries(MAX_LEN)) if ((r[col] || '').length > max) return col;
  if (tab === '일정') {
    if (r.종류 !== '행사' && r.종류 !== '회의') return '종류';
    if (!(r.이름 || '').trim()) return '이름';
    if (!ymd(r.날짜)) return '날짜';
    if (!ymd(r.끝날)) return '끝날';
    if (r.시간 && !/^([01]\d|2[0-3]):[0-5]0$/.test(r.시간)) return '시간';
    if (r.종류 === '행사' && !r.날짜) return '날짜';
    if (r.끝날 && r.날짜 && r.끝날 < r.날짜) return '끝날';
  } else if (tab === '항목') {
    if (r.종류 !== '할일' && r.종류 !== '사안') return '종류';
    if (!(r.내용 || '').trim()) return '내용';
    if (!ymd(r.기한)) return '기한';
    if (!ymd(r.끝냄)) return '끝냄';
    // 사안은 회의에 딸린다. 할 일은 행사·회의 어느 쪽에 딸려도, 안 딸려도 된다.
    const ev = r.일정id ? view['일정'].get(r.일정id) : null;
    if (r.일정id && !ev) return '일정id';
    if (r.종류 === '사안' && (!ev || ev.종류 !== '회의')) return '일정id';
    // 체크리스트 줄은 부모id가 빈 할 일 아래에만 단다. 한 단만 허락하니 고리가 생길 수 없다.
    // 체크리스트를 거느린 할 일도 다른 할 일 아래로 들어가지 못한다.
    if (r.부모id) {
      const parent = view['항목'].get(r.부모id);
      if (r.종류 !== '할일' || r.부모id === r.id || !parent || parent.종류 !== '할일' || parent.부모id) return '부모id';
      for (const x of view['항목'].values()) if (x.부모id === r.id && !x.지움) return '부모id';
    }
    // 맡은이는 겹치지 않는 프로필id를 프로필 수 상한까지. 같은 id를 되풀이해 칸 하나의 5만 자를 넘기지 못하게.
    if (r.맡은이) {
      const ids = r.맡은이.split(',');
      if (ids.length > MAX_PROFILES || new Set(ids).size !== ids.length || !ids.every(id => profileIds.has(id))) return '맡은이';
    }
  } else {
    const meeting = view['일정'].get(r.회의id);
    if (!meeting || meeting.종류 !== '회의') return '회의id';
    if (!(r.본문 || '').trim()) return '본문';
  }
  return '';
}

// 'YYYY-MM-DD'이고 실제로 있는 날인가. 2월 30일 같은 것을 거른다.
function isDate_(v) {
  return /^\d{4}-\d{2}-\d{2}$/.test(v) && new Date(v + 'T00:00:00Z').toISOString().slice(0, 10) === v;
}

// 꼴이 어긋난 까닭. 화면과 시험이 어느 줄의 어느 칸인지 알 수 있게 탭·줄 번호·칸을 함께 싣는다.
function bad_(error, tab, row, field) {
  return { ok: false, error, tab, row, field };
}

// 글자면 앞뒤 빈칸을 떼고, 글자가 아니면 그대로 둔다(badName_이 거절한다).
function trimmed_(v) {
  return typeof v === 'string' ? v.trim() : v;
}

// 이름은 앞뒤 빈칸을 뗀 뒤 1~8자의 글자. 겹침은 잠근 뒤에 따로 본다.
// 제어 글자와 보이지 않는 글자(제로폭·방향 표시·한글 채움 문자)는 받지 않는다. 같아 보이는 두 이름이 생기지 않게.
function badName_(name) {
  return typeof name === 'string' && name.length >= 1 && name.length <= 8 &&
    !/[\u0000-\u001f\u007f-\u009f\u00ad\u115f\u1160\u180e\u200b-\u200f\u202a-\u202e\u2060-\u206f\u3164\ufeff\uffa0]/.test(name)
    ? '' : 'name';
}

// 비밀번호가 정해져 있는가. 사람이 시트에 빈칸만 남긴 것도 비운 것으로 본다.
function hasPin_(p) {
  return !!String(p.비밀번호 || '').trim();
}

// 사진은 빈칸, 동물 번호 a1~a8, 또는 4만 5천 자까지의 JPEG 글자(설계서 4·6절).
function badPhoto_(photo) {
  const jpeg = photo.length <= 45000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(photo);
  return !photo || /^a[1-8]$/.test(photo) || jpeg ? '' : 'photo';
}

// 기기 열쇠나 넣기 열쇠. 여섯 탭을 탭 이름별 줄 목록으로, 누구의 열쇠인지(me)와 서버 시각(now)과 함께 돌려준다.
function load_(req) {
  const who = whoIs_(req.key);
  if (!who) return fail_('auth');
  const now = Date.now();
  // 기록은 최근 30일 것만 보낸다. 시트의 옛 줄은 해 넘김 때 지워도 된다(설계서 5절).
  // 때를 읽지 못하는 줄(사람이 시트에 잘못 적은 것)도 뺀다.
  const since = now - 30 * 24 * 3600 * 1000;
  const tabs = {};
  for (const [name, head] of Object.entries(TABS)) {
    let rows = rows_(name);
    // 지운 줄은 뺀다. 프로필만은 지난 기록에 이름·사진을 보이려고 남긴다.
    if (name !== '프로필') rows = rows.filter(r => !r.지움);
    if (name === '기록') rows = rows.filter(r => new Date(r.때).getTime() >= since);
    // 정한 칸만 싣는다. 사람이 시트에 더한 칸은 보내지 않는다. 비밀번호 해시는 어떤 답에도 싣지 않는다.
    const cols = head.filter(c => c !== '비밀번호');
    tabs[name] = rows.map(r => Object.fromEntries(cols.map(c => [c, r[c] === undefined ? '' : r[c]])));
  }
  return { ok: true, me: who.me, now: timeText_(now), tabs };
}

// ── 열쇠 ─────────────────────────────────────────────

// 기기 열쇠나 넣기 열쇠를 확인해 { me, ingest }를 돌려준다. 맞지 않으면 null.
function whoIs_(key) {
  if (typeof key !== 'string' || !key) return null;
  const props = PropertiesService.getScriptProperties();
  const ingest = props.getProperty('INGEST_KEY');
  // 넣기 열쇠도 둘을 각각 SECRET으로 HMAC한 뒤 끝까지 견준다. 길이로 새는 것이 없게.
  if (ingest && sameText_(hmacHex_('ingest|' + key), hmacHex_('ingest|' + ingest))) return { me: props.getProperty('INGEST_PROFILE') || '', ingest: true };

  // 기기 열쇠는 적어 두지 않는다. '.' 앞의 프로필id로 줄을 찾아 같은 셈을 다시 해서 견준다(설계서 4절).
  const dot = key.indexOf('.');
  if (dot < 1) return null;
  const id = key.slice(0, dot);
  const p = rows_('프로필').find(r => r.id === id);
  // 지운 프로필, 비밀번호 칸을 비운 프로필의 열쇠는 거절한다.
  if (!p || p.지움 || !hasPin_(p)) return null;
  return sameText_(key, deviceKey_(id, p.비밀번호)) ? { me: id, ingest: false } : null;
}

// 비밀번호 해시 = HMAC-SHA256(SECRET, "pin|" + 프로필id + "|" + 4자리) → 16진 글자
// 4자리는 경우의 수가 만 가지뿐이라 SECRET을 섞어야 거꾸로 풀리지 않는다.
function pinHash_(id, pin) {
  return hmacHex_('pin|' + id + '|' + pin);
}

// 기기 열쇠 = 프로필id + "." + HMAC-SHA256(SECRET, "device|" + 프로필id + "|" + 비밀번호 해시)
// 해시에 묶여 있어, 비밀번호를 다시 정하면 그 프로필의 옛 열쇠가 모두 무효가 된다.
function deviceKey_(id, hash) {
  return id + '.' + hmacHex_('device|' + id + '|' + hash);
}

function hmacHex_(msg) {
  return Utilities.computeHmacSha256Signature(msg, secret_(), Utilities.Charset.UTF_8)
    .map(b => (b & 0xff).toString(16).padStart(2, '0')).join('');
}

function secret_() {
  const s = PropertiesService.getScriptProperties().getProperty('SECRET');
  if (!s) throw new Error('setup');
  return s;
}

// 글자 수가 같은지 보고 끝까지 견준다. 앞에서 틀렸다고 일찍 멈추면 걸린 시간으로 맞는 앞부분이 새어 나간다.
function sameText_(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// 화면이 만드는 id와 같은 꼴(영어 소문자·숫자 10자). '.'이 없어야 기기 열쇠를 나눌 수 있다.
function newProfileId_() {
  const used = new Set(rows_('프로필').map(p => p.id));
  let id;
  do id = Utilities.getUuid().replace(/-/g, '').slice(0, 10); while (used.has(id));
  return id;
}

// ── 시트 ─────────────────────────────────────────────

function sheet_(name) {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
  if (!sh) throw new Error('setup');
  return sh;
}

// 탭을 { sh, head, rows }로 읽는다. rows[i]는 시트의 i+2번째 줄이다.
// 보이는 값 그대로 읽어 모두 글자다(모든 칸이 일반 텍스트라 적은 글자와 같다).
function table_(name) {
  const sh = sheet_(name);
  const [head, ...body] = sh.getDataRange().getDisplayValues();
  return { sh, head, rows: body.map(r => Object.fromEntries(head.map((h, i) => [h, r[i]]))) };
}

function rows_(name) {
  return table_(name).rows;
}

// 쓰기는 모두 아래 셋을 거친다. 서식을 먼저 일반 텍스트로 두고 값을 쓴다. 해시·id가 숫자로 읽히지 않게.
// 일반 텍스트 서식만으로는 =로 시작하는 글이 수식이 된다(시험 서버에서 =1+1이 2가 됨, 설계서 18절 사실 확인 7번).
// 그래서 =·+·-·@로 시작하는 글 앞에 작은따옴표를 붙인다. 시트는 그 따옴표를 "글로 둔다"는 표시로 읽고 보이지 않는다.
// 작은따옴표로 시작하는 글도 같은 까닭으로 따옴표를 하나 더 붙여야 첫 따옴표가 사라지지 않는다.
// 칸 자리는 시트의 실제 머리글로 찾는다. 사람이 시트에서 칸 순서를 바꿔도 엉뚱한 칸에 쓰지 않게.
function asText_(v) {
  const s = v === undefined ? '' : String(v);
  return /^[=+\-@']/.test(s) ? "'" + s : s;
}

function writeCell_(t, i, col, value) {
  t.sh.getRange(i + 2, t.head.indexOf(col) + 1).setNumberFormat('@').setValue(asText_(value));
  t.rows[i][col] = String(value);
}

function writeRow_(t, i) {
  const row = t.head.map(h => asText_(t.rows[i][h]));
  t.sh.getRange(i + 2, 1, 1, row.length).setNumberFormat('@').setValues([row]);
}

function appendRows_(name, objs) {
  if (!objs.length) return;
  const sh = sheet_(name);
  const head = sh.getRange(1, 1, 1, sh.getLastColumn()).getDisplayValues()[0];
  const rows = objs.map(o => head.map(h => asText_(o[h])));
  const at = sh.getLastRow() + 1;
  // 시트 끝(처음엔 1000줄)을 넘으면 줄을 늘린다. 기록 탭은 해마다 자란다.
  const short = at + rows.length - 1 - sh.getMaxRows();
  if (short > 0) sh.insertRowsAfter(sh.getMaxRows(), short);
  sh.getRange(at, 1, rows.length, head.length).setNumberFormat('@').setValues(rows);
}

// 쓰기 잠금. 10초 안에 못 얻으면 busy를 돌려주고, 화면이 한 번 더 보낸다(설계서 6절).
function withLock_(fn) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return fail_('busy');
  try {
    return fn();
  } finally {
    lock.releaseLock();
  }
}

// 서버가 적는 시각. 서울 시각에 +09:00을 붙여 사람이 읽기 쉽고 글자 순서가 곧 시간 순서다.
function now_() {
  return timeText_(Date.now());
}

function timeText_(ms) {
  return Utilities.formatDate(new Date(ms), 'Asia/Seoul', "yyyy-MM-dd'T'HH:mm:ssXXX");
}

function fail_(error) {
  return { ok: false, error };
}
