#!/usr/bin/env bash
# 시험용 서버에 curl을 보내 보는 시험 (계획 S1 "확인").
# 웹앱 주소와 넣기 열쇠는 저장소 밖의 설정 파일에서 읽는다. 저장소에는 주소도 열쇠도 없다.
# 진짜 시트에 대고 돌리지 않는다. 돌릴 때마다 시험 프로필이 하나 생긴다.
set -u

CFG="${YC_TEST_CONFIG:-$HOME/.config/youth-calendar/test.json}"
[ -f "$CFG" ] || { echo "설정 파일이 없어요: $CFG"; exit 1; }

# JSON 한 값을 꺼낸다. 이 PC에 이미 있는 node를 쓴다(jq를 따로 깔지 않으려고).
#   사용: echo "$json" | jget 'o.ok'
jget() { node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{try{const o=JSON.parse(s);const v=($1);process.stdout.write(v===undefined||v===null?'':String(v))}catch(e){}})"; }

URL=$(jget 'o.url' < "$CFG")
INGEST=$(jget 'o.ingestKey' < "$CFG")
[ -n "$URL" ] || { echo "test.json의 url이 비어 있어요"; exit 1; }

# Apps Script는 답을 다른 주소로 돌려보낸다. -L로 따라간다.
# -X POST를 쓰지 않는다: 돌려보낸 주소는 GET으로 받아야 한다.
# 본문은 표준 입력(@-)으로 넘긴다. Windows curl은 명령줄 인자의 한글을 CP949로 바꿔 보내서
# 서버(UTF-8)에서 글자가 깨진다. 파이프로 넘기면 스크립트의 UTF-8 바이트가 그대로 간다.
call() { printf '%s' "$1" | curl -sSL -H 'Content-Type: text/plain; charset=utf-8' --data-binary @- "$URL"; }

fails=0
check() { # 받은 값, 바라는 값, 설명
  if [ "$1" = "$2" ]; then echo "통과: $3"; else echo "실패: $3 (받은 값: '$1')"; fails=$((fails + 1)); fi
}

PIN=$(printf '%04d' $((RANDOM % 10000)))

echo "── 1. addProfile: 프로필이 생기고, 비밀번호가 그대로 실리지 않는다"
R=$(call '{"action":"addProfile","name":"하늘","pin":"'"$PIN"'"}')
check "$(echo "$R" | jget 'o.ok')" "true" "addProfile이 ok"
ID=$(echo "$R" | jget 'o.id')
KEY=$(echo "$R" | jget 'o.key')
check "$(echo "$KEY" | grep -c "^$ID\.")" "1" "기기 열쇠가 '프로필id.' 꼴"
R=$(call '{"action":"profiles"}')
check "$(echo "$R" | jget "o.profiles.some(p=>p.id==='$ID' && p.hasPin===true && !('비밀번호' in p))")" "true" \
  "profiles에 새 프로필이 있고 비밀번호 칸은 없다"

echo "── 2. load: 받은 열쇠는 ok, 열쇠 없음·한 글자 바꾼 열쇠는 auth"
R=$(call '{"action":"load","key":"'"$KEY"'"}')
check "$(echo "$R" | jget 'o.ok')" "true" "기기 열쇠로 load"
check "$(echo "$R" | jget "o.me")" "$ID" "load의 me가 그 프로필"
check "$(echo "$R" | jget "Object.keys(o.tabs).join(',')")" "일정,항목,프로필,기록,회의록,말씀" "여섯 탭이 온다"
check "$(echo "$R" | jget "o.tabs['프로필'].some(p=>'비밀번호' in p)")" "false" "load에 비밀번호 칸이 없다"
R=$(call '{"action":"load"}')
check "$(echo "$R" | jget 'o.error')" "auth" "열쇠 없이 load"
# 마지막 글자를 다른 16진 글자로 바꾼다.
LAST=${KEY: -1}; [ "$LAST" = "0" ] && NEW=1 || NEW=0
BAD="${KEY%?}$NEW"
R=$(call '{"action":"load","key":"'"$BAD"'"}')
check "$(echo "$R" | jget 'o.error')" "auth" "한 글자 바꾼 열쇠로 load"
if [ -n "$INGEST" ]; then
  R=$(call '{"action":"load","key":"'"$INGEST"'"}')
  check "$(echo "$R" | jget 'o.ok')" "true" "넣기 열쇠로 load"
fi

echo "── 3. enter: 맞는 비밀번호면 같은 기기 열쇠"
R=$(call '{"action":"enter","id":"'"$ID"'","pin":"'"$PIN"'"}')
check "$(echo "$R" | jget 'o.key')" "$KEY" "enter가 같은 열쇠를 준다"
WRONG=$(printf '%04d' $(( (10#$PIN + 1) % 10000 )))
R=$(call '{"action":"enter","id":"'"$ID"'","pin":"'"$WRONG"'"}')
check "$(echo "$R" | jget 'o.error')" "wrong" "틀린 비밀번호는 wrong"

echo
echo "시트 '프로필' 탭을 열어 새 줄의 '비밀번호' 칸이 64자 16진 글자(숫자 $PIN 아님)인지 눈으로 보세요."
[ "$fails" -eq 0 ] && echo "모두 통과" || { echo "실패 $fails개"; exit 1; }
