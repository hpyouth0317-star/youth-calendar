#!/usr/bin/env bash
# 시험용 서버에 curl을 보내 보는 시험 (계획 S1·S3~S7 "확인").
# 웹앱 주소와 넣기 열쇠는 저장소 밖의 설정 파일에서 읽는다. 저장소에는 주소도 열쇠도 없다.
# 진짜 시트에 대고 돌리지 않는다.
#
# 되풀이해서 돌려도 프로필이 늘지 않게, 시험 프로필 둘(가: 여러 시험용, 나: 잠금 시험용)을
# 처음 한 번만 만들고 그 id·비밀번호·열쇠를 저장소 밖 상태 파일에 적어 두고 다시 쓴다.
# 시험 프로필 이름은 "시험-숫자4개"다. 다 쓰면 시트에서 그 줄의 '지움' 칸에 시각을 적는다.
#
#   YC_WAIT=1 ./check.sh   잠금이 5분 뒤 풀리는지까지 기다려 본다(5분 넘게 걸린다).
#   CHECK_INVITE_LOCK=1 ./check.sh   초대코드를 10번 틀려 서버 전체 잠금을 걸어 본다.
#     10분 동안 프로필 만들기가 막힌다. 마지막 실행에서 10분 넘게 지난 뒤에 돌린다.
#     기본 실행에서는 틀린 초대코드를 2번만 보낸다.
set -u

CFG="${YC_TEST_CONFIG:-$HOME/.config/youth-calendar/test.json}"
STATE="${YC_CHECK_STATE:-$HOME/.config/youth-calendar/check-state.sh}"
[ -f "$CFG" ] || { echo "설정 파일이 없어요: $CFG"; exit 1; }

# JSON 한 값을 꺼낸다. 이 PC에 이미 있는 node를 쓴다(jq를 따로 깔지 않으려고).
#   사용: echo "$json" | jget 'o.ok'
jget() { node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{try{const o=JSON.parse(s);const v=($1);process.stdout.write(v===undefined||v===null?'':String(v))}catch(e){}})"; }

URL=$(jget 'o.url' < "$CFG")
INGEST=$(jget 'o.ingestKey' < "$CFG")
# 초대코드(서버 스크립트 속성 INVITE_CODE와 같은 값). 없으면 새 프로필을 만드는 시험을 건너뛴다.
INVITE=$(jget 'o.inviteCode' < "$CFG")
[ -n "$URL" ] || { echo "test.json의 url이 비어 있어요"; exit 1; }

# Apps Script는 답을 다른 주소로 돌려보낸다. -L로 따라간다.
# -X POST를 쓰지 않는다: 돌려보낸 주소는 GET으로 받아야 한다.
# 본문은 표준 입력(@-)으로 넘긴다. Windows curl은 명령줄 인자의 한글을 CP949로 바꿔 보내서
# 서버(UTF-8)에서 글자가 깨진다. 파이프로 넘기면 스크립트의 UTF-8 바이트가 그대로 간다.
call() { printf '%s' "$1" | curl -sSL -H 'Content-Type: text/plain; charset=utf-8' --data-binary @- "$URL"; }

fails=0; passes=0
INVITE0=$INVITE
# 실패를 찍을 때 열쇠 모양 값(프로필id.64자)과 넣기 열쇠·초대코드를 가린다. 화면 기록에 남지 않게.
mask() {
  local s=$1
  [ -n "$INGEST" ] && s=${s//"$INGEST"/<넣기열쇠>}
  [ -n "$INVITE0" ] && s=${s//"$INVITE0"/<초대코드>}
  printf '%s' "$s" | sed -E 's/[0-9a-z]{10}\.[0-9a-f]{64}/<열쇠>/g; s/("key":")[^"]*"/\1<가림>"/g'
}
check() { # 받은 값, 바라는 값, 설명
  if [ "$1" = "$2" ]; then echo "통과: $3"; passes=$((passes + 1))
  else echo "실패: $3 (받은 값: '$(mask "$1")')"; fails=$((fails + 1)); fi
}
notes=()

# ── 시험 프로필 준비 ─────────────────────────────────
# 상태 파일: A_ID, A_PIN, A_KEY, A_NAME, B_… (bash로 읽는다)
A_ID=; A_PIN=; A_KEY=; A_NAME=; B_ID=; B_PIN=; B_KEY=; B_NAME=
[ -f "$STATE" ] && . "$STATE"
save_state() {
  mkdir -p "$(dirname "$STATE")"
  printf "A_ID='%s'\nA_PIN='%s'\nA_KEY='%s'\nA_NAME='%s'\nB_ID='%s'\nB_PIN='%s'\nB_KEY='%s'\nB_NAME='%s'\n" \
    "$A_ID" "$A_PIN" "$A_KEY" "$A_NAME" "$B_ID" "$B_PIN" "$B_KEY" "$B_NAME" > "$STATE"
}

PROFILES=$(call '{"action":"profiles"}')
# 프로필 하나를 확인하거나 새로 만든다. 인자: A 또는 B
ensure() {
  local P=$1 id pin key name r hp
  eval "id=\$${P}_ID pin=\$${P}_PIN key=\$${P}_KEY name=\$${P}_NAME"
  if [ -n "$id" ]; then
    r=$(call '{"action":"load","key":"'"$key"'"}')
    [ "$(echo "$r" | jget 'o.ok')" = "true" ] && return 0
    hp=$(echo "$PROFILES" | jget "(o.profiles.find(p=>p.id==='$id')||{}).hasPin")
    if [ "$hp" = "false" ]; then
      # 관리자가 시트에서 비밀번호 칸을 비웠다. 계획 S3 "다 된 기준" 2번을 여기서 본다.
      echo "── 비밀번호 다시 정하기 ($name)"
      check "$(echo "$r" | jget 'o.error')" "auth" "비밀번호 칸을 비운 프로필의 옛 열쇠는 auth"
      pin=$(printf '%04d' $((RANDOM % 10000)))
      r=$(call '{"action":"enter","id":"'"$id"'","pin":"'"$pin"'"}')
      check "$(echo "$r" | jget 'o.ok')" "true" "빈 비밀번호 프로필의 enter가 새 비밀번호를 정한다"
      local old=$key; key=$(echo "$r" | jget 'o.key')
      check "$(call '{"action":"load","key":"'"$old"'"}' | jget 'o.error')" "auth" "새로 정한 뒤에도 옛 열쇠는 auth"
      check "$(call '{"action":"load","key":"'"$key"'"}' | jget 'o.ok')" "true" "새 열쇠로 load"
      check "$(call '{"action":"enter","id":"'"$id"'","pin":"'"$pin"'"}' | jget 'o.key')" "$key" "새 비밀번호로 enter"
      eval "${P}_PIN=\$pin ${P}_KEY=\$key"; save_state
      PROFILES=$(call '{"action":"profiles"}'); return 0
    fi
    echo "  (시험 프로필 $name 을 쓸 수 없어 새로 만들어요: 지웠거나 시트가 바뀜)"
  fi
  if [ -z "$INVITE" ]; then
    echo "시험 프로필 $P 를 새로 만들어야 하는데 test.json에 inviteCode가 없어요."; exit 1
  fi
  pin=$(printf '%04d' $((RANDOM % 10000)))
  for _ in 1 2 3; do
    name="시험-$(printf '%04d' $((RANDOM % 10000)))"
    r=$(call '{"action":"addProfile","name":"'"$name"'","pin":"'"$pin"'","photo":"a1","invite":"'"$INVITE"'"}')
    [ "$(echo "$r" | jget 'o.error')" = "same" ] || break
  done
  if [ "$(echo "$r" | jget 'o.ok')" != "true" ]; then
    echo "시험 프로필을 만들지 못했어요: $(mask "$r")"; exit 1
  fi
  id=$(echo "$r" | jget 'o.id'); key=$(echo "$r" | jget 'o.key')
  check "$(echo "$key" | grep -c "^$id\.")" "1" "새 프로필의 기기 열쇠가 '프로필id.' 꼴"
  eval "${P}_ID=\$id ${P}_PIN=\$pin ${P}_KEY=\$key ${P}_NAME=\$name"; save_state
  PROFILES=$(call '{"action":"profiles"}')
}

echo "── 0. 시험 프로필 준비"
ensure A
ensure B
check "$(echo "$PROFILES" | jget "o.profiles.some(p=>p.id==='$A_ID' && p.hasPin===true && !('비밀번호' in p))")" "true" \
  "profiles에 시험 프로필이 있고 비밀번호 칸은 없다"
check "$(echo "$PROFILES" | grep -cE '[0-9a-f]{64}')" "0" "profiles 답에 64자 16진 글자가 없다"
check "$(echo "$PROFILES" | jget "o.profiles.every(p=>Object.keys(p).join()==='id,이름,사진,hasPin')")" "true" "프로필마다 칸은 id·이름·사진·hasPin 넷뿐"

echo "── 0-1. 요청 꼴"
check "$(call '{"action":"load",' | jget 'o.error')" "bad" "잘못된 JSON은 bad"
check "$(call '{"action":"nosuch"}' | jget 'o.error')" "action" "모르는 action"
check "$(call '{"key":"x"}' | jget 'o.error')" "action" "action 없음"
check "$(call '{"action":"constructor"}' | jget 'o.error')" "action" "action이 constructor"
check "$(call '{"action":["profiles"]}' | jget 'o.error')" "action" "action이 배열"

# ── S1·S5 load ───────────────────────────────────────
echo "── 1. load: 받은 열쇠는 ok, 열쇠 없음·한 글자 바꾼 열쇠는 auth"
R=$(call '{"action":"load","key":"'"$A_KEY"'"}')
check "$(echo "$R" | jget 'o.ok')" "true" "기기 열쇠로 load"
check "$(echo "$R" | jget "o.me")" "$A_ID" "load의 me가 그 프로필"
check "$(echo "$R" | jget "Object.keys(o.tabs).join(',')")" "일정,항목,프로필,기록,회의록,말씀" "여섯 탭이 온다"
check "$(echo "$R" | jget "o.tabs['프로필'].some(p=>'비밀번호' in p)")" "false" "load에 비밀번호 칸이 없다"
check "$(call '{"action":"load"}' | jget 'o.error')" "auth" "열쇠 없이 load"
# 마지막 글자를 다른 16진 글자로 바꾼다.
LAST=${A_KEY: -1}; [ "$LAST" = "0" ] && NEW=1 || NEW=0
BADKEY="${A_KEY%?}$NEW"
check "$(call '{"action":"load","key":"'"$BADKEY"'"}' | jget 'o.error')" "auth" "한 글자 바꾼 열쇠로 load"
check "$(call '{"action":"load","key":"'"$A_ID"'"}' | jget 'o.error')" "auth" "프로필id만 열쇠로"
check "$(call '{"action":"load","key":"'"$A_ID"'."}' | jget 'o.error')" "auth" "'프로필id.'만 열쇠로"
check "$(call '{"action":"load","key":12345}' | jget 'o.error')" "auth" "숫자 열쇠"
check "$(call '{"action":"load","key":["'"$A_KEY"'"]}' | jget 'o.error')" "auth" "배열에 담은 열쇠"
check "$(call '{"action":"save","key":"'"$BADKEY"'","tabs":{"항목":[{"id":"aaaaaaaaaa","종류":"할일","내용":"x"}]}}' | jget 'o.error')" "auth" "한 글자 바꾼 열쇠로 save"
check "$(call '{"action":"saveProfile","key":"'"$BADKEY"'","name":"시험-남"}' | jget 'o.error')" "auth" "한 글자 바꾼 열쇠로 saveProfile"
if [ -n "$INGEST" ]; then
  IL=${INGEST: -1}; [ "$IL" = "0" ] && IN=1 || IN=0
  check "$(call '{"action":"ingest","key":"'"${INGEST%?}$IN"'","tabs":{"일정":[{"id":"aaaaaaaaaa","종류":"회의","이름":"x"}]}}' | jget 'o.error')" "auth" "한 글자 바꾼 넣기 열쇠로 ingest"
fi
if [ -n "$INGEST" ]; then
  check "$(call '{"action":"load","key":"'"$INGEST"'"}' | jget 'o.ok')" "true" "넣기 열쇠로 load"
fi

# ── 초대코드 잠금 (스위치 뒤). 10분 동안 프로필 만들기가 막히니 기본 실행에서는 하지 않는다.
# 2절보다 먼저 한다. 2절의 틀림 2번이 셈에 섞이지 않게. 잠긴 뒤 2절은 '잠금 중' 갈래로 초대코드 시험을 건너뛴다.
if [ "${CHECK_INVITE_LOCK:-}" = "1" ]; then
  echo "── 1-1. 초대코드 10번 틀리면 서버 전체 잠금"
  SEQ=
  for _ in 1 2 3 4 5; do SEQ+="$(call '{"action":"checkInvite","invite":"wrong-invite-code"}' | jget 'o.error'),"; done
  for _ in 1 2 3 4 5; do SEQ+="$(call '{"action":"addProfile","name":"시험-새","pin":"1234","invite":"wrong-invite-code"}' | jget 'o.error'),"; done
  check "$SEQ" "invite,invite,invite,invite,invite,invite,invite,invite,invite,locked," "checkInvite 5번 + addProfile 5번 틀리면 10번째에 locked(10분 안에 앞선 실행이 없을 때)"
  # 같은 이름을 쓴다. 잠금이 안 걸렸어도 same으로 거절돼 프로필이 생기지 않는다.
  check "$(call '{"action":"addProfile","name":"'"$A_NAME"'","pin":"1234","invite":"'"$INVITE0"'"}' | jget 'o.error')" "locked" "11번째는 맞는 초대코드도 locked"
  check "$(call '{"action":"enter","id":"'"$A_ID"'","pin":"'"$A_PIN"'"}' | jget 'o.ok')" "true" "초대코드 잠금 중에도 enter는 된다"
else
  notes+=("초대코드 잠금: CHECK_INVITE_LOCK=1 로 돌리면 본다(10분 동안 프로필 만들기가 막힌다)")
fi

# ── S3 인증 ──────────────────────────────────────────
echo "── 2. addProfile 검사 (모두 거절이라 줄이 늘지 않는다)"
P4=1234
# 틀린 초대코드는 한 번만 보낸다. 서버 전체로 10분에 10번 틀리면 프로필 만들기가 10분 막힌다.
# 꼴이 맞고 초대코드가 없는 요청이다(꼴 → 초대코드 차례라 꼴이 맞아야 초대코드까지 간다).
R=$(call '{"action":"addProfile","name":"시험-새","pin":"'$P4'"}')
if [ "$(echo "$R" | jget 'o.error')" = "locked" ]; then
  # 10분 안에 여러 번 돌려 서버 전체 초대코드 잠금이 걸렸다. 그동안은 초대코드가 드는 시험을 건너뛴다.
  check "$(echo "$R" | jget '!!o.until')" "true" "초대코드 잠금 중: locked와 풀리는 때가 온다"
  notes+=("초대코드: 잠금 중(풀리는 때 $(echo "$R" | jget 'o.until'))이라 초대코드 시험·같은 이름 시험을 건너뜀")
  INVITE=
elif [ -n "$INVITE" ]; then
  check "$(echo "$R" | jget 'o.error')" "invite" "초대코드 없는 addProfile은 invite"
elif [ "$(echo "$R" | jget 'o.error')" = "setup" ]; then
  check "setup" "setup" "서버에 INVITE_CODE가 없으면 프로필을 만들지 못한다(setup)"
  notes+=("초대코드: 서버에 INVITE_CODE가 없어 invite 시험을 건너뜀")
else
  check "$(echo "$R" | jget 'o.error')" "invite" "틀린 초대코드는 invite"
  notes+=("초대코드: test.json에 inviteCode가 없어 같은 이름·12개 상한 시험을 건너뜀")
fi
check "$(call '{"action":"addProfile","name":"  ","pin":"'$P4'"}' | jget 'o.error')" "name" "빈 이름"
check "$(call '{"action":"addProfile","name":"아홉글자이름입니다","pin":"'$P4'"}' | jget 'o.error')" "name" "9자 이름"
check "$(call '{"action":"addProfile","name":"시험-새","pin":"12a4"}' | jget 'o.error')" "pin" "숫자 4자리가 아닌 비밀번호"
check "$(call '{"action":"addProfile","name":"시험-새","pin":"'$P4'","photo":"a9"}' | jget 'o.error')" "photo" "없는 동물 번호"
BIG=$(node -e "process.stdout.write('data:image/jpeg;base64,'+'A'.repeat(45001-23))")
check "$(call '{"action":"addProfile","name":"시험-새","pin":"'$P4'","photo":"'"$BIG"'"}' | jget 'o.error')" "photo" "4만 5천 자를 넘는 사진"
check "$(call '{"action":"addProfile","name":"시험-새","pin":"'$P4'","photo":"data:image/png;base64,AAAA"}' | jget 'o.error')" "photo" "PNG 사진 글자"
check "$(call '{"action":"addProfile","name":"시험-새","pin":"'$P4'","photo":"javascript:alert(1)"}' | jget 'o.error')" "photo" "javascript: 사진"
ZW=$(node -e "process.stdout.write(String.fromCharCode(0x200b))")
check "$(call '{"action":"addProfile","name":"시험'"$ZW"'새","pin":"'$P4'"}' | jget 'o.error')" "name" "보이지 않는 글자(U+200B)가 든 이름"
check "$(call '{"action":"profiles"}' | jget 'o.profiles.length')" "$(echo "$PROFILES" | jget 'o.profiles.length')" "거절한 뒤 프로필 수가 그대로"
if [ -n "$INVITE" ]; then
  check "$(call '{"action":"checkInvite","invite":" '"$INVITE"' "}' | jget 'o.ok')" "true" "checkInvite: 맞는 초대코드(앞뒤 빈칸 뗀 뒤)"
  # 틀린 것은 한 번만. addProfile의 틀림과 같은 10분 10번 셈에 들어간다.
  check "$(call '{"action":"checkInvite","invite":"wrong-invite-code"}' | jget 'o.error')" "invite" "checkInvite: 틀린 초대코드는 invite"
  check "$(call '{"action":"addProfile","name":" '"$A_NAME"' ","pin":"'$P4'","invite":" '"$INVITE"' "}' | jget 'o.error')" "same"     "살아 있는 프로필과 같은 이름(이름·초대코드 앞뒤 빈칸 뗀 뒤)"
  LIVE=$(echo "$PROFILES" | jget 'o.profiles.length')
  if [ "$LIVE" -ge 12 ]; then
    check "$(call '{"action":"addProfile","name":"시험-새","pin":"'$P4'","invite":"'"$INVITE"'"}' | jget 'o.error')" "full" "프로필 12개면 더 만들지 않는다"
  else
    notes+=("12개 상한: 살아 있는 프로필이 ${LIVE}개라 건너뜀(12개일 때 'full'을 본다)")
  fi
fi

echo "── 3. enter: 맞으면 같은 열쇠, 틀리면 wrong과 남은 횟수"
check "$(call '{"action":"enter","id":"'"$A_ID"'","pin":"'"$A_PIN"'"}' | jget 'o.key')" "$A_KEY" "enter가 같은 열쇠를 준다"
WRONG=$(printf '%04d' $(( (10#$A_PIN + 1) % 10000 )))
R=$(call '{"action":"enter","id":"'"$A_ID"'","pin":"'"$WRONG"'"}')
check "$(echo "$R" | jget 'o.error+","+o.left')" "wrong,4" "틀린 비밀번호는 wrong, 남은 4번"
check "$(call '{"action":"enter","id":"'"$A_ID"'","pin":"'"$A_PIN"'"}' | jget 'o.ok')" "true" "맞히면 다시 들어온다(횟수 지움)"
check "$(call '{"action":"enter","id":"nosuchid00","pin":"'$P4'"}' | jget 'o.error')" "wrong" "없는 프로필id"

echo "── 4. 5번 틀리면 5분 막기 ($B_NAME)"
BWRONG=$(printf '%04d' $(( (10#$B_PIN + 1) % 10000 )))
R=$(call '{"action":"enter","id":"'"$B_ID"'","pin":"'"$B_PIN"'"}')
if [ "$(echo "$R" | jget 'o.error')" = "locked" ]; then
  # 직전 실행의 잠금이 아직 남았다. 잠긴 동안 맞는 비밀번호도 막히는지만 본다.
  check "$(echo "$R" | jget '!!o.until')" "true" "잠긴 동안 맞는 비밀번호도 locked, 풀리는 때가 온다"
  notes+=("잠금 세기: 직전 실행의 잠금이 남아 1~5번 세기는 건너뜀")
else
  # 맞히면 잠금 단계도 처음으로 돌아간다. 그래서 아래 잠금은 늘 1단계(5분)다.
  # 잠긴 채 다음 실행을 하면 위 갈래에서 건너뛰므로, 이 프로필이 30분·2시간 단계까지 가지 않는다.
  check "$(echo "$R" | jget 'o.ok')" "true" "잠금 시험 전 맞는 비밀번호로 들어온다"
  for n in 4 3 2 1; do
    check "$(call '{"action":"enter","id":"'"$B_ID"'","pin":"'"$BWRONG"'"}' | jget 'o.error+","+o.left')" "wrong,$n" "틀림 — 남은 $n번"
  done
  check "$(call '{"action":"enter","id":"'"$B_ID"'","pin":"'"$BWRONG"'"}' | jget 'o.error')" "locked" "5번째 틀리면 locked"
  R=$(call '{"action":"enter","id":"'"$B_ID"'","pin":"'"$B_PIN"'"}')
  check "$(echo "$R" | jget 'o.error')" "locked" "6번째는 맞아도 locked"
  check "$(node -e "process.stdout.write(String(Math.round((new Date(process.argv[1])-Date.now())/60000)))" "$(echo "$R" | jget 'o.until')")" "5" "1단계 잠금은 5분(30분·2시간·24시간 단계는 흉내로 본다)"
fi
UNTIL=$(echo "$R" | jget 'o.until')
check "$(echo "$UNTIL" | grep -cE '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9:]{8}\+09:00$')" "1" "풀리는 때가 서울 시각 꼴"
check "$(call '{"action":"load","key":"'"$B_KEY"'"}' | jget 'o.ok')" "true" "잠겨도 이미 받은 기기 열쇠는 그대로 쓴다"
if [ "${YC_WAIT:-}" = "1" ]; then
  WAIT=$(node -e "process.stdout.write(String(Math.max(0,Math.ceil((new Date(process.argv[1])-Date.now())/1000))+5))" "$UNTIL")
  echo "  잠금이 풀리기를 ${WAIT}초 기다려요"
  sleep "$WAIT"
  check "$(call '{"action":"enter","id":"'"$B_ID"'","pin":"'"$B_PIN"'"}' | jget 'o.ok')" "true" "5분 뒤 잠금이 풀린다"
else
  notes+=("5분 뒤 풀림: YC_WAIT=1 로 돌리면 기다려 본다")
fi

echo "── 5. saveProfile: 자기 이름·사진만"
check "$(call '{"action":"saveProfile","key":"'"$A_KEY"'","id":"'"$B_ID"'","name":"시험-남"}' | jget 'o.error')" "denied" "남의 프로필id로 saveProfile"
check "$(call '{"action":"profiles"}' | jget "o.profiles.find(p=>p.id==='$B_ID').이름")" "$B_NAME" "남의 프로필 이름이 그대로"
check "$(call '{"action":"saveProfile","name":"시험-남"}' | jget 'o.error')" "auth" "열쇠 없이 saveProfile"
[ -n "$INGEST" ] && check "$(call '{"action":"saveProfile","key":"'"$INGEST"'","name":"시험-남"}' | jget 'o.error')" "denied" "넣기 열쇠로 saveProfile"
check "$(call '{"action":"saveProfile","key":"'"$A_KEY"'","name":"'"$B_NAME"'"}' | jget 'o.error')" "same" "다른 프로필과 같은 이름으로 바꾸기"
check "$(call '{"action":"saveProfile","key":"'"$A_KEY"'","name":"아홉글자이름입니다"}' | jget 'o.error')" "name" "9자 이름으로 바꾸기"
check "$(call '{"action":"saveProfile","key":"'"$A_KEY"'","name":"=1+1"}' | jget 'o.ok')" "true" "이름을 =1+1로"
check "$(call '{"action":"profiles"}' | jget "o.profiles.find(p=>p.id==='$A_ID').이름")" "=1+1" "=1+1 이름이 수식이 되지 않는다"
check "$(call '{"action":"saveProfile","key":"'"$A_KEY"'","name":null}' | jget 'o.error')" "name" "이름 null"
check "$(call '{"action":"saveProfile","key":"'"$A_KEY"'","photo":"data:image/png;base64,AAAA"}' | jget 'o.error')" "photo" "PNG 사진으로 바꾸기"
check "$(call '{"action":"saveProfile","key":"'"$A_KEY"'","id":"'"$A_ID"'","name":" '"$A_NAME"' "}' | jget 'o.ok')" "true" "자기 이름 다시 저장(앞뒤 빈칸 뗌)"
check "$(call '{"action":"profiles"}' | jget "o.profiles.find(p=>p.id==='$A_ID').이름")" "$A_NAME" "이름이 돌아왔다"
# 설계서 18절 사실 확인 6번: 4만 자 안팎의 사진 글자가 시트 칸 하나에 들어가는가.
PHOTO=$(node -e "process.stdout.write('data:image/jpeg;base64,'+'A'.repeat(40000-23))")
check "$(call '{"action":"saveProfile","key":"'"$A_KEY"'","photo":"'"$PHOTO"'"}' | jget 'o.ok')" "true" "4만 자 사진 저장"
check "$(call '{"action":"profiles"}' | jget "o.profiles.find(p=>p.id==='$A_ID').사진.length")" "40000" "시트 칸에 4만 자가 그대로 들어갔다"
check "$(call '{"action":"saveProfile","key":"'"$A_KEY"'","photo":"a1"}' | jget 'o.ok')" "true" "사진을 동물로 되돌림"

# ── S4 save ──────────────────────────────────────────
# 시험 줄의 id는 돌릴 때마다 새로 만든다(영어 소문자·숫자 10자). 끝에 모두 '지움'으로 정리한다.
nid() { node -e "process.stdout.write(require('crypto').randomBytes(8).toString('hex').slice(0,10))"; }
save() { call '{"action":"save","key":"'"$A_KEY"'","tabs":'"$1"'}'; }
LOAD=
reload() { LOAD=$(call '{"action":"load","key":"'"$A_KEY"'"}'); }
lget() { echo "$LOAD" | jget "$1"; }
CLEAN_E=(); CLEAN_I=(); CLEAN_M=()

echo "── 6. save: 행사 하나와 할 일 셋, 체크리스트 둘을 한 번에"
E=$(nid); T1=$(nid); T2=$(nid); T3=$(nid); C1=$(nid); C2=$(nid)
CLEAN_E+=("$E"); CLEAN_I+=("$T1" "$T2" "$T3" "$C1" "$C2")
R=$(save '{"일정":[{"id":"'$E'","종류":"행사","이름":"시험 겨울 수련회","날짜":"2027-01-15","끝날":"2027-01-17","장소":"시험 수양관"}],
 "항목":[{"id":"'$C1'","종류":"할일","내용":"이불","부모id":"'$T1'"},{"id":"'$C2'","종류":"할일","내용":"손전등","부모id":"'$T1'"},
 {"id":"'$T1'","종류":"할일","내용":"준비물 챙기기","일정id":"'$E'","기한":"2027-01-10","맡은이":"'$A_ID','$B_ID'"},
 {"id":"'$T2'","종류":"할일","내용":"숙소 예약","일정id":"'$E'"},{"id":"'$T3'","종류":"할일","내용":"차량 정하기","일정id":"'$E'"}]}')
check "$(echo "$R" | jget 'o.ok+","+o.count')" "true,6" "여섯 줄이 한 번에 저장된다"
AT1=$(echo "$R" | jget 'o.at')
reload
check "$(lget "o.tabs['항목'].filter(r=>['$T1','$T2','$T3'].includes(r.id)&&r.일정id==='$E').length")" "3" "할 일 셋이 행사를 가리킨다"
check "$(lget "o.tabs['항목'].filter(r=>['$C1','$C2'].includes(r.id)&&r.부모id==='$T1').length")" "2" "체크리스트 둘이 할 일을 가리킨다"
check "$(lget "o.tabs['일정'].find(r=>r.id==='$E').고친이")" "$A_ID" "고친이는 서버가 적은 열쇠의 프로필"
check "$(lget "o.tabs['기록'].filter(r=>r.때==='$AT1'&&r.무엇==='더함').map(r=>r.대상id).sort().join(',')")" \
  "$(printf '%s\n' "$E" "$T1" "$T2" "$T3" | sort | paste -sd,)" "더함 기록은 행사와 할 일만(체크리스트 줄은 기록 안 함)"

echo "── 7. save: 있는 줄의 기한만 보내면 그 칸만 바뀐다"
R=$(save '{"항목":[{"id":"'$T1'","기한":"2027-01-12","고친이":"'$B_ID'","고친때":"2000-01-01T00:00:00+09:00"}]}')
AT2=$(echo "$R" | jget 'o.at')
reload
check "$(lget "(r=>[r.기한,r.내용,r.맡은이,r.일정id].join('|'))(o.tabs['항목'].find(r=>r.id==='$T1'))")" "2027-01-12|준비물 챙기기|$A_ID,$B_ID|$E" "기한만 바뀌고 나머지는 그대로"
check "$(lget "(r=>r.고친때+'|'+r.고친이)(o.tabs['항목'].find(r=>r.id==='$T1'))")" "$AT2|$A_ID" "보낸 고친이·고친때는 버리고 서버가 적는다"
check "$(lget "o.tabs['기록'].filter(r=>r.때==='$AT2'&&r.대상id==='$T1').map(r=>r.무엇+':'+r.바뀐칸).join()")" "고침:기한" "기록에 고침·바뀐칸 기한"
R=$(save '{"항목":[{"id":"'$T2'","끝냄":"2027-01-05"}]}')
reload
check "$(lget "o.tabs['기록'].filter(r=>r.대상id==='$T2').map(r=>r.무엇).pop()")" "끝냄" "끝냄만 바꾸면 기록에 끝냄"

echo "── 8. =·+·-·@로 시작하는 글은 글자 그대로"
F=$(nid); CLEAN_I+=("$F")
save '{"항목":[{"id":"'$F'","종류":"할일","내용":"=1+1"}]}' > /dev/null
save '{"항목":[{"id":"'$C2'","내용":"@SUM(1)"},{"id":"'$C1'","내용":"+82"},{"id":"'$T3'","내용":"-3 차량"},{"id":"'$T2'","내용":"'"'"'따옴표로 시작"}]}' > /dev/null
reload
check "$(lget "o.tabs['항목'].find(r=>r.id==='$F').내용")" "=1+1" "=1+1이 수식이 되지 않는다"
check "$(lget "['$C2','$C1','$T3','$T2'].map(i=>o.tabs['항목'].find(r=>r.id===i).내용).join('|')")" "@SUM(1)|+82|-3 차량|'따옴표로 시작" "@·+·-·작은따옴표로 시작하는 글도 그대로"
FE=$(nid); CLEAN_E+=("$FE")
R=$(save '{"일정":[{"id":"'$FE'","종류":"행사","이름":"=SUM(1,2)","날짜":"2027-02-01","장소":"+1 장소"}]}')
reload
check "$(lget "(r=>r.이름+'|'+r.장소)(o.tabs['일정'].find(r=>r.id==='$FE'))")" "=SUM(1,2)|+1 장소" "일정 이름·장소도 글자 그대로"
check "$(lget "o.tabs['기록'].filter(r=>r.대상id==='$FE').map(r=>r.이름).join()")" "=SUM(1,2)" "기록의 이름 칸도 글자 그대로"

echo "── 9. 꼴이 틀린 줄이 하나라도 섞이면 아무것도 쓰지 않는다"
N1=$(nid); N2=$(nid)
R=$(save '{"일정":[{"id":"'$N1'","종류":"행사","이름":"시험 섞임","날짜":"2027-01-20"}],"항목":[{"id":"'$N2'","종류":"할일","내용":"섞임","기한":"2027-02-30"}]}')
check "$(echo "$R" | jget 'o.error+","+o.field')" "invalid,기한" "없는 날(2월 30일)이 섞이면 invalid"
reload
check "$(lget "o.tabs['일정'].some(r=>r.id==='$N1')||o.tabs['항목'].some(r=>r.id==='$N2')")" "false" "함께 보낸 맞는 줄도 쓰이지 않았다"
check "$(save '{"일정":[{"id":"'$N1'","종류":"행사","이름":"날짜 없음"}]}' | jget 'o.field')" "날짜" "날짜 없는 행사"
check "$(save '{"일정":[{"id":"'$N1'","종류":"행사","이름":"거꾸로","날짜":"2027-01-20","끝날":"2027-01-19"}]}' | jget 'o.field')" "끝날" "끝날이 날짜보다 앞섬"
check "$(save '{"일정":[{"id":"'$N1'","종류":"회의","이름":"시간","시간":"14:35"}]}' | jget 'o.field')" "시간" "10분 단위가 아닌 시간"
check "$(save '{"일정":[{"id":"'$N1'","종류":"모임","이름":"종류"}]}' | jget 'o.field')" "종류" "정해지지 않은 종류"
check "$(save '{"항목":[{"id":"'$N2'","종류":"사안","내용":"회의 없는 사안"}]}' | jget 'o.field')" "일정id" "회의를 가리키지 않는 사안"
check "$(save '{"항목":[{"id":"'$N2'","종류":"할일","내용":"x","맡은이":"nosuchid00"}]}' | jget 'o.field')" "맡은이" "없는 프로필을 맡은이로"
check "$(save '{"항목":[{"id":"'$N2'","종류":"할일","내용":"x","부모id":"nosuchid00"}]}' | jget 'o.field')" "부모id" "없는 부모"
check "$(save '{"항목":[{"id":"BADID","종류":"할일","내용":"x"}]}' | jget 'o.field')" "id" "꼴이 틀린 id"
check "$(save '{"항목":[{"id":"'$N2'","종류":"할일","내용":"x","비밀":"x"}]}' | jget 'o.field')" "비밀" "없는 칸 이름"
check "$(save '{"프로필":[{"id":"'$N2'"}]}' | jget 'o.error')" "tabs" "save로 프로필 탭 쓰기"
check "$(save '{"항목":[{"id":"'$N2'","종류":"할일","내용":"'"$(printf 'x%.0s' $(seq 201))"'"}]}' | jget 'o.field')" "내용" "201자 내용"
check "$(call '{"action":"save","tabs":{"항목":[]}}' | jget 'o.error')" "auth" "열쇠 없이 save"
ROWS101=$(node -e "const a=[];for(let i=0;i<101;i++)a.push({id:'zz'+String(i).padStart(8,'0'),종류:'할일',내용:'x'});process.stdout.write(JSON.stringify({항목:a}))")
check "$(save "$ROWS101" | jget 'o.error')" "rows" "101줄은 rows"
check "$(save '{}' | jget 'o.error')" "rows" "tabs가 비면 rows"
check "$(save '[{"id":"'$N2'"}]' | jget 'o.error')" "tabs" "tabs가 배열이면 tabs"
check "$(save '{"constructor":[{}]}' | jget 'o.error')" "tabs" "탭 이름 constructor"
check "$(save '{"항목":[{"id":"'$N2'","종류":"할일","내용":"a"},{"id":"'$N2'","종류":"할일","내용":"b"}]}' | jget 'o.error+","+o.field')" "invalid,id" "한 요청에 같은 id 둘"
check "$(save '{"항목":[{"id":"'$N2'","종류":"할일","내용":5}]}' | jget 'o.error+","+o.field')" "invalid,내용" "글자가 아닌 숫자 값"
L61=$(printf 'x%.0s' $(seq 61)); L501=$(printf 'x%.0s' $(seq 501))
check "$(save '{"일정":[{"id":"'$N1'","종류":"회의","이름":"'$L61'"}]}' | jget 'o.field')" "이름" "61자 이름"
check "$(save '{"일정":[{"id":"'$N1'","종류":"회의","이름":"x","장소":"'$L61'"}]}' | jget 'o.field')" "장소" "61자 장소"
check "$(save '{"항목":[{"id":"'$N2'","종류":"할일","내용":"x","메모":"'$L501'"}]}' | jget 'o.field')" "메모" "501자 메모"
check "$(save '{"항목":[{"id":"'$N2'","종류":"사안","내용":"x","일정id":"'$E'"}]}' | jget 'o.field')" "일정id" "행사를 가리키는 사안"
check "$(save '{"항목":[{"id":"'$N2'","종류":"할일","내용":"x","부모id":"'$N2'"}]}' | jget 'o.field')" "부모id" "자기 자신이 부모"
check "$(save '{"항목":[{"id":"'$N2'","종류":"할일","내용":"x","부모id":"'$C1'"}]}' | jget 'o.field')" "부모id" "체크리스트 줄이 부모(한 단만)"
check "$(save '{"항목":[{"id":"'$N2'","종류":"할일","내용":"x","맡은이":"'$A_ID','$A_ID'"}]}' | jget 'o.field')" "맡은이" "맡은이에 같은 id 둘"
check "$(save '{"일정":[{"id":"'$E'","종류":"회의"}]}' | jget 'o.field')" "종류" "있는 행사를 회의로 바꾸기"
check "$(save '{"항목":[{"id":"'$T1'","종류":"사안"}]}' | jget 'o.field')" "종류" "있는 할 일을 사안으로 바꾸기"
[ -n "$INGEST" ] && check "$(call '{"action":"save","key":"'"$INGEST"'","tabs":{"항목":[{"id":"'$T1'","내용":"x"}]}}' | jget 'o.error')" "denied" "넣기 열쇠로 save"

echo "── 10. 회의록: 새 회의와 회의록을 한 번에, 본문 고치기, 지우기와 되살리기"
M=$(nid); CLEAN_E+=("$M"); CLEAN_M+=("$M")
R=$(save '{"일정":[{"id":"'$M'","종류":"회의","이름":"시험 리더회의","날짜":"2026-11-29","시간":"14:30"}],"회의록":[{"회의id":"'$M'","본문":"첫 문단\n\n둘째 문단"}]}')
check "$(echo "$R" | jget 'o.ok+","+o.count')" "true,2" "회의 한 줄과 회의록 한 줄이 함께 생긴다"
R=$(save '{"회의록":[{"회의id":"'$M'","본문":"고친 본문"}]}')
AT3=$(echo "$R" | jget 'o.at')
reload
check "$(lget "o.tabs['회의록'].find(r=>r.회의id==='$M').본문")" "고친 본문" "본문만 고쳐진다"
check "$(lget "(r=>[r.때,r.탭,r.무엇,r.이름,r.바뀐칸].join(':'))(o.tabs['기록'].filter(r=>r.대상id==='$M'&&r.탭==='회의록').pop())")" "$AT3:회의록:고침:시험 리더회의:본문" "기록에 탭 회의록·고침, 이름은 회의 이름"
save '{"회의록":[{"회의id":"'$M'","지움":"y"}]}' > /dev/null
reload
check "$(lget "[o.tabs['회의록'].some(r=>r.회의id==='$M'),o.tabs['일정'].some(r=>r.id==='$M')].join()")" "false,true" "회의록만 숨고 회의는 남는다"
check "$(lget "o.tabs['기록'].filter(r=>r.대상id==='$M'&&r.탭==='회의록').map(r=>r.무엇).pop()")" "지움" "기록에 회의록 지움"
save '{"회의록":[{"회의id":"'$M'","지움":"","본문":"다시 쓴 본문"}]}' > /dev/null
reload
check "$(lget "o.tabs['회의록'].find(r=>r.회의id==='$M').본문")" "다시 쓴 본문" "지움을 비우면 돌아온다"
check "$(save '{"회의록":[{"회의id":"'$M'","본문":" \n "}]}' | jget 'o.field')" "본문" "빈 본문은 거절"
check "$(save '{"회의록":[{"회의id":"'$E'","본문":"행사에 회의록"}]}' | jget 'o.field')" "회의id" "회의가 아닌 일정을 가리키는 회의록은 거절"
check "$(save '{"항목":[{"id":"'"$(nid)"'","종류":"할일","내용":"x","부모id":"'$M'"}]}' | jget 'o.field')" "부모id" "일정을 부모로"
B20K=$(node -e "process.stdout.write('가'.repeat(20001))")
check "$(save '{"회의록":[{"회의id":"'$M'","본문":"'"$B20K"'"}]}' | jget 'o.field')" "본문" "2만 1자 본문"
save '{"회의록":[{"회의id":"'$M'","본문":"=1+1 본문"}]}' > /dev/null
reload
check "$(lget "o.tabs['회의록'].find(r=>r.회의id==='$M').본문")" "=1+1 본문" "회의록 본문도 글자 그대로"

# ── S5 load ──────────────────────────────────────────
echo "── 11. load: 해시 없음, 지운 줄 빼기, 기록 30일, 서버 시각"
reload
check "$(echo "$LOAD" | grep -cE '[0-9a-f]{64}')" "0" "답 어디에도 64자 16진 글자(비밀번호 해시·서명)가 없다"
check "$(echo "$LOAD" | grep -c '비밀번호')" "0" "답 어디에도 비밀번호 칸이 없다"
NOW=$(lget 'o.now')
check "$(echo "$NOW" | grep -cE '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9:]{8}\+09:00$')" "1" "서버 시각이 온다"
check "$(lget "o.tabs['기록'].every(r=>new Date(r.때)>=new Date(o.now)-30*864e5)")" "true" "기록은 모두 최근 30일 것"
check "$(lget "['일정','항목','회의록'].every(t=>o.tabs[t].every(r=>!r.지움))")" "true" "지움 값이 있는 줄은 오지 않는다"
save '{"항목":[{"id":"'$F'","지움":"y"}]}' > /dev/null
reload
check "$(lget "o.tabs['항목'].some(r=>r.id==='$F')")" "false" "지운 줄은 빠진다"
save '{"항목":[{"id":"'$F'","지움":""}]}' > /dev/null
reload
check "$(lget "o.tabs['항목'].some(r=>r.id==='$F')")" "true" "지움 칸을 비우면 돌아온다"
check "$(lget "o.tabs['프로필'].some(p=>p.id==='$A_ID')")" "true" "프로필 탭도 온다"

# ── S6 ingest ────────────────────────────────────────
ingest() { call '{"action":"ingest","key":"'"$INGEST"'","tabs":'"$1"'}'; }
if [ -z "$INGEST" ]; then
  notes+=("ingest: test.json에 ingestKey가 없어 건너뜀")
else
  echo "── 12. ingest: 넣기 열쇠로 새 줄만"
  IP=$(call '{"action":"load","key":"'"$INGEST"'"}' | jget 'o.me')
  IM=$(nid); IS1=$(nid); IS2=$(nid); IT1=$(nid); IT2=$(nid)
  R=$(ingest '{"일정":[{"id":"'$IM'","종류":"회의","이름":"시험 넣기 회의","날짜":"2026-12-06"}],
   "회의록":[{"회의id":"'$IM'","본문":"넣은 회의록"}],
   "항목":[{"id":"'$IS1'","종류":"사안","내용":"수련회 날짜","일정id":"'$IM'","메모":"금토일로 정함"},
   {"id":"'$IS2'","종류":"사안","내용":"장소 후보","일정id":"'$IM'"},
   {"id":"'$IT1'","종류":"할일","내용":"장소 알아보기","일정id":"'$IM'","맡은이":"'$A_ID'","기한":"2026-12-31"},
   {"id":"'$IT2'","종류":"할일","내용":"공지 올리기","일정id":"'$IM'"}]}')
  if [ "$(echo "$R" | jget 'o.error')" = "setup" ]; then
    # 관리자가 아직 INGEST_PROFILE을 넣지 않았다(계획 U5의 5번). 넣기 시험은 건너뛰고 알린다.
    check "setup" "setup" "INGEST_PROFILE이 비었거나 없는 프로필id면 ingest는 setup"
    notes+=("ingest: 스크립트 속성 INGEST_PROFILE이 비어 있어 넣기 시험을 건너뜀. 시험 프로필 id를 넣고 다시 돌리세요")
  else
    CLEAN_E+=("$IM"); CLEAN_M+=("$IM"); CLEAN_I+=("$IS1" "$IS2" "$IT1" "$IT2")
    check "$(echo "$R" | jget 'o.ok+","+o.count')" "true,6" "회의·회의록·사안 둘·할 일 둘을 넣으면 줄 수 6"
    reload
    check "$(lget "[...o.tabs['일정'].filter(r=>r.id==='$IM'),...o.tabs['회의록'].filter(r=>r.회의id==='$IM'),...o.tabs['항목'].filter(r=>r.일정id==='$IM')].map(r=>r.고친이===('$IP')&&r.고친이!=='').join()")" \
      "true,true,true,true,true,true" "넣은 여섯 줄의 고친이가 INGEST_PROFILE"
    check "$(lget "o.tabs['기록'].filter(r=>r.때==='$(echo "$R" | jget 'o.at')'&&['$IM','$IS1','$IS2','$IT1','$IT2'].includes(r.대상id)).map(r=>r.누가==='$IP').join()")" \
      "true,true,true,true,true,true" "기록의 누가도 INGEST_PROFILE"
    BEFORE=$(lget "JSON.stringify(o.tabs['항목'].find(r=>r.id==='$T1'))")
    check "$(ingest '{"항목":[{"id":"'$T1'","내용":"넣기로 고침"}]}' | jget 'o.ok+","+o.error')" "false,exists" "넣기 열쇠로 있는 줄 고치기"
    check "$(ingest '{"항목":[{"id":"'$T1'","지움":"y"}]}' | jget 'o.ok')" "false" "넣기 열쇠로 있는 줄 지우기"
    check "$(ingest '{"일정":[{"id":"'"$(nid)"'","종류":"회의","이름":"지운 채 넣기","지움":"y"}]}' | jget 'o.ok+","+o.field')" "false,지움" "지움 값이 섞이면 거절"
    reload
    check "$(lget "JSON.stringify(o.tabs['항목'].find(r=>r.id==='$T1'))")" "$BEFORE" "시트의 그 줄은 그대로"
    check "$(ingest '{"회의록":[{"회의id":"'$IM'","본문":"한 번 더"}]}' | jget 'o.ok+","+o.error')" "false,exists" "같은 회의에 회의록을 한 번 더 넣으면 거절"
    N3=$(nid)
    check "$(ingest '{"일정":[{"id":"'$N3'","종류":"회의","이름":"섞임"}],"회의록":[{"회의id":"'$M'","본문":"이미 있음"}]}' | jget 'o.error')" "exists" "이미 있는 회의록이 섞이면 통째로 거절"
    reload
    check "$(lget "o.tabs['일정'].some(r=>r.id==='$N3')")" "false" "함께 보낸 새 회의도 쓰이지 않았다"
    save '{"회의록":[{"회의id":"'$M'","지움":"y"}]}' > /dev/null
    check "$(ingest '{"회의록":[{"회의id":"'$M'","본문":"지운 뒤 넣기"}]}' | jget 'o.error')" "exists" "지운 회의록이 있는 회의에 다시 넣기도 exists"
    check "$(ingest '{"항목":[{"id":"'"$(nid)"'","종류":"할일"}]}' | jget 'o.error+","+o.field')" "invalid,내용" "꼴이 틀린 줄(내용 없음)"
    check "$(ingest "$ROWS101" | jget 'o.error')" "rows" "101줄 ingest는 rows"
    IF=$(nid); CLEAN_E+=("$IF"); CLEAN_M+=("$IF")
    ingest '{"일정":[{"id":"'$IF'","종류":"회의","이름":"=2+2","장소":"@장소"}],"회의록":[{"회의id":"'$IF'","본문":"-본문"}]}' > /dev/null
    reload
    check "$(lget "[(r=>r.이름+'|'+r.장소)(o.tabs['일정'].find(r=>r.id==='$IF')),o.tabs['회의록'].find(r=>r.회의id==='$IF').본문].join('|')")" "=2+2|@장소|-본문" "ingest로 넣은 줄도 글자 그대로"
  fi
  check "$(call '{"action":"ingest","key":"'"$A_KEY"'","tabs":{"일정":[{"id":"'"$(nid)"'","종류":"회의","이름":"x"}]}}' | jget 'o.error')" "denied" "기기 열쇠로 ingest"
  check "$(call '{"action":"ingest","tabs":{"일정":[]}}' | jget 'o.error')" "auth" "열쇠 없이 ingest"
fi

# ── 정리: 이번에 만든 시험 줄을 모두 '지움'으로 (설계서 5절: 줄을 정말로 지우지 않는다)
J=$(node -e "const [e,i,m]=process.argv.slice(1).map(s=>s.split(' ').filter(Boolean));
const g=a=>a.map(id=>({id,지움:'y'}));
process.stdout.write(JSON.stringify({일정:g(e),항목:g(i),회의록:m.map(회의id=>({회의id,지움:'y'}))}))" "${CLEAN_E[*]}" "${CLEAN_I[*]}" "${CLEAN_M[*]}")
check "$(save "$J" | jget 'o.ok')" "true" "만든 시험 줄을 모두 지움으로 정리"

echo
for n in "${notes[@]}"; do echo "참고: $n"; done
echo "참고: 비밀번호 다시 정하기는 시트 '프로필' 탭에서 $A_NAME 줄의 '비밀번호' 칸을 비우고 다시 돌리면 본다."
echo "통과 $passes개"
[ "$fails" -eq 0 ] && echo "모두 통과" || { echo "실패 $fails개"; exit 1; }
