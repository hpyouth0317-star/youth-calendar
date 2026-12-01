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
  checkInvite: checkInvite_,
};

const MAX_PROFILES = 12;   // 링크를 아는 사람이 마구 만드는 일을 막는 값싼 둑(설계서 4절)
const MAX_TRIES = 5;       // 5번 틀리면
const LOCK_SECONDS = 300;  // 5분 막는다
const INVITE_TRIES = 10;   // 초대코드를 서버 전체에서 10분 안에 10번 틀리면
const INVITE_SECONDS = 600; // 10분 동안 프로필 만들기를 막는다

// 주소 하나가 JSON을 받아 JSON으로 답한다. 화면은 미리 묻는 요청이 생기지 않게 text/plain으로 보낸다.
function doPost(e) {
  let res;
  try {
    const req = JSON.parse(e.postData.contents);
    const fn = Object.prototype.hasOwnProperty.call(HANDLERS, req.action) ? HANDLERS[req.action] : null;
    res = fn ? fn(req) : fail_('action');
  } catch (err) {
    console.error(err);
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
    .map(p => ({ id: p.id, 이름: p.이름, 사진: p.사진, hasPin: !!p.비밀번호 }));
  return { ok: true, profiles: list };
}

// 열쇠 없음. { name, photo, pin, invite } → { id, key }
// 처음 만들 때는 초대코드(스크립트 속성 INVITE_CODE)가 맞아야 한다(사용자 결정 2026-12-01).
// 틀리면 { error:'invite' }, 서버 전체로 너무 많이 틀렸으면 { error:'locked', until }.
function addProfile_(req) {
  const name = String(req.name || '').trim();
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
// 프로필마다가 아니라 서버 전체로 센다. 맞힐 대상이 코드 하나뿐이기 때문이다.
// 첫 틀림부터 10분 안에 10번이면 10분 막는다. 막힌 동안은 맞는 코드도 받지 않는다.
// ponytail: CacheService는 드물게 먼저 비워질 수 있다. 그러면 횟수가 처음부터 다시 센다. 5명이 쓰는 앱이라 받아들인다.
function inviteFails_(sent, code) {
  const cache = CacheService.getScriptCache();
  const now = Date.now();
  let st = JSON.parse(cache.get('invite') || 'null');
  if (st && st.until && now < st.until) return { ok: false, error: 'locked', until: timeText_(st.until) };
  if (!st || st.until || now - st.start > INVITE_SECONDS * 1000) st = { n: 0, start: now };
  if (sameText_(sent, code)) return null;
  st.n++;
  if (st.n >= INVITE_TRIES) st.until = now + INVITE_SECONDS * 1000;
  cache.put('invite', JSON.stringify(st), INVITE_SECONDS * 2);
  return st.until ? { ok: false, error: 'locked', until: timeText_(st.until) } : fail_('invite');
}

// 열쇠 없음. { id, pin } → { id, key }
// 틀리면 { error:'wrong', left: 남은 횟수 }, 막혔으면 { error:'locked', until: 풀리는 때 }.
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
    if (!p.비밀번호) {
      if (!/^\d{4}$/.test(pin)) return fail_('pin');
      const hash = pinHash_(id, pin);
      writeCell_(t, i, '비밀번호', hash);
      return { ok: true, id, key: deviceKey_(id, hash) };
    }
    // 횟수는 프로필마다 CacheService에 { n: 틀린 수, until: 풀리는 때(ms) }로 둔다.
    const cache = CacheService.getScriptCache();
    const ck = 'tries:' + id;
    const now = Date.now();
    let st = JSON.parse(cache.get(ck) || '{"n":0}');
    if (st.until && now < st.until) return { ok: false, error: 'locked', until: timeText_(st.until) };
    if (st.until) st = { n: 0 };
    if (/^\d{4}$/.test(pin) && sameText_(pinHash_(id, pin), p.비밀번호)) {
      cache.remove(ck);
      return { ok: true, id, key: deviceKey_(id, p.비밀번호) };
    }
    st.n++;
    if (st.n >= MAX_TRIES) st.until = now + LOCK_SECONDS * 1000;
    cache.put(ck, JSON.stringify(st), LOCK_SECONDS);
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
  const name = req.name === undefined ? null : String(req.name).trim();
  const photo = req.photo === undefined ? null : String(req.photo);
  const bad = (name !== null && badName_(name)) || (photo !== null && badPhoto_(photo));
  if (bad) return fail_(bad);
  return withLock_(() => {
    const t = table_('프로필');
    const i = t.rows.findIndex(r => r.id === who.me);
    if (name !== null) {
      if (t.rows.some((r, j) => j !== i && !r.지움 && r.이름 === name)) return fail_('same');
      writeCell_(t, i, '이름', name);
    }
    if (photo !== null) writeCell_(t, i, '사진', photo);
    return { ok: true };
  });
}

// 이름은 앞뒤 빈칸을 뗀 뒤 1~8자. 겹침은 잠근 뒤에 따로 본다.
function badName_(name) {
  return name.length >= 1 && name.length <= 8 ? '' : 'name';
}

// 사진은 빈칸, 동물 번호 a1~a8, 또는 4만 5천 자까지의 JPEG 글자(설계서 4·6절).
function badPhoto_(photo) {
  const jpeg = photo.length <= 45000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(photo);
  return !photo || /^a[1-8]$/.test(photo) || jpeg ? '' : 'photo';
}

// 기기 열쇠나 넣기 열쇠. 여섯 탭을 탭 이름별 줄 목록으로 돌려준다.
function load_(req) {
  const who = whoIs_(req.key);
  if (!who) return fail_('auth');
  const tabs = {};
  for (const name of Object.keys(TABS)) {
    // 지운 줄은 뺀다. 프로필만은 지난 기록에 이름·사진을 보이려고 남긴다.
    tabs[name] = rows_(name).filter(r => name === '프로필' || !r.지움);
  }
  // 비밀번호 해시는 어떤 답에도 싣지 않는다.
  tabs['프로필'].forEach(p => delete p.비밀번호);
  // 기록 30일 거르기와 서버 시각은 S5에서.
  return { ok: true, me: who.me, tabs };
}

// ── 열쇠 ─────────────────────────────────────────────

// 기기 열쇠나 넣기 열쇠를 확인해 { me, ingest }를 돌려준다. 맞지 않으면 null.
function whoIs_(key) {
  if (typeof key !== 'string' || !key) return null;
  const props = PropertiesService.getScriptProperties();
  const ingest = props.getProperty('INGEST_KEY');
  if (ingest && sameText_(key, ingest)) return { me: props.getProperty('INGEST_PROFILE') || '', ingest: true };

  // 기기 열쇠는 적어 두지 않는다. '.' 앞의 프로필id로 줄을 찾아 같은 셈을 다시 해서 견준다(설계서 4절).
  const dot = key.indexOf('.');
  if (dot < 1) return null;
  const id = key.slice(0, dot);
  const p = rows_('프로필').find(r => r.id === id);
  // 지운 프로필, 비밀번호 칸을 비운 프로필의 열쇠는 거절한다.
  if (!p || p.지움 || !p.비밀번호) return null;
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

// 쓰기는 모두 아래 셋을 거친다. 서식을 먼저 일반 텍스트로 두고 값을 쓴다.
// 그래야 해시·id가 숫자로 읽히지 않고, =·+·-·@로 시작하는 글이 수식이 되지 않는다(설계서 5절).
// 칸 자리는 시트의 실제 머리글로 찾는다. 사람이 시트에서 칸 순서를 바꿔도 엉뚱한 칸에 쓰지 않게.
function writeCell_(t, i, col, value) {
  t.sh.getRange(i + 2, t.head.indexOf(col) + 1).setNumberFormat('@').setValue(String(value));
  t.rows[i][col] = String(value);
}

function writeRow_(t, i) {
  const row = t.head.map(h => (t.rows[i][h] === undefined ? '' : String(t.rows[i][h])));
  t.sh.getRange(i + 2, 1, 1, row.length).setNumberFormat('@').setValues([row]);
}

function appendRows_(name, objs) {
  if (!objs.length) return;
  const sh = sheet_(name);
  const head = sh.getRange(1, 1, 1, sh.getLastColumn()).getDisplayValues()[0];
  const rows = objs.map(o => head.map(h => (o[h] === undefined ? '' : String(o[h]))));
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
