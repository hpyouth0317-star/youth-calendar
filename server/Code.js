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

const HANDLERS = { profiles: profiles_, addProfile: addProfile_, enter: enter_, load: load_ };

// 주소 하나가 JSON을 받아 JSON으로 답한다. 화면은 미리 묻는 요청이 생기지 않게 text/plain으로 보낸다.
function doPost(e) {
  let res;
  try {
    const req = JSON.parse(e.postData.contents);
    const fn = Object.prototype.hasOwnProperty.call(HANDLERS, req.action) ? HANDLERS[req.action] : null;
    res = fn ? fn(req) : fail_('action');
  } catch (err) {
    console.error(err);
    // 'setup'은 탭이나 SECRET이 없을 때다. 그 밖의 속사정은 답에 싣지 않는다.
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

// 열쇠 없음. { name, photo, pin } → { id, key }
function addProfile_(req) {
  const name = String(req.name || '').trim();
  const pin = String(req.pin || '');
  const photo = String(req.photo || '');
  // 겹친 이름과 12개 상한은 S3에서 본다. 여기서는 시트와 화면을 지키는 최소한만.
  // =,+,-,@로 시작하는 이름은 시트가 수식으로 읽을 수 있어 받지 않는다(글로 저장하는 길은 S4에서 정한다).
  if (name.length < 1 || name.length > 8 || /^[=+\-@]/.test(name)) return fail_('name');
  if (!/^\d{4}$/.test(pin)) return fail_('pin');
  const jpeg = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(photo) && photo.length <= 45000;
  if (photo && !/^a[1-8]$/.test(photo) && !jpeg) return fail_('photo');

  const id = newProfileId_();
  const hash = pinHash_(id, pin);
  // ponytail: 잠금 없이 붙인다. 동시에 둘이 만들어도 id가 달라 줄이 섞이지 않는다. 잠금은 S3에서.
  appendRow_('프로필', { id, 이름: name, 사진: photo, 비밀번호: hash, 만든때: now_() });
  return { ok: true, id, key: deviceKey_(id, hash) };
}

// 열쇠 없음. { id, pin } → { id, key }
function enter_(req) {
  const id = String(req.id || '');
  const pin = String(req.pin || '');
  const p = rows_('프로필').find(r => r.id === id && !r.지움);
  // 5번·5분 잠금과, 비밀번호 칸이 빈 프로필의 새 비밀번호 정하기는 S3에서.
  if (!p || !p.비밀번호 || !/^\d{4}$/.test(pin) || !sameText_(pinHash_(id, pin), p.비밀번호)) {
    return fail_('wrong');
  }
  return { ok: true, id, key: deviceKey_(id, p.비밀번호) };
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

// 탭의 줄을 { 머리글: 값 } 꼴로. 보이는 값 그대로 읽어 모두 글자다.
function rows_(name) {
  const [head, ...body] = sheet_(name).getDataRange().getDisplayValues();
  return body.map(r => Object.fromEntries(head.map((h, i) => [h, r[i]])));
}

function appendRow_(name, obj) {
  const sh = sheet_(name);
  const row = TABS[name].map(h => (obj[h] === undefined ? '' : String(obj[h])));
  // 서식을 먼저 일반 텍스트로 두고 값을 쓴다. 해시·id가 숫자로 읽히지 않게.
  // ponytail: 시트 끝(기본 1000줄)을 넘으면 getRange가 실패한다. 기록 탭이 자라는 S4에서 줄 늘리기를 더한다.
  sh.getRange(sh.getLastRow() + 1, 1, 1, row.length).setNumberFormat('@').setValues([row]);
}

// 서버가 적는 시각. 서울 시각에 +09:00을 붙여 사람이 읽기 쉽고 글자 순서가 곧 시간 순서다.
function now_() {
  return Utilities.formatDate(new Date(), 'Asia/Seoul', "yyyy-MM-dd'T'HH:mm:ssXXX");
}

function fail_(error) {
  return { ok: false, error };
}
