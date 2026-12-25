#!/bin/bash
# usage: check.sh <app or binary> <out dir>
APP=$1; OUT=$2; mkdir -p "$OUT"; FAILS=0
CASE="$PWD/shelf/testdata/conformance/cases/empty-folder/shelf"
ID=$(sed -n 's/.*"id": "\(.*\)".*/\1/p' "$(find "$CASE" -path '*handbook*' -name book.json)")
MAC=0; [ "$(uname)" = Darwin ] && MAC=1
if [ $MAC = 1 ]; then DATA="$HOME/Library/Application Support/PlainShelf"; else DATA="$XDG_CONFIG_HOME/PlainShelf"; fi
SHELF="$DATA/shelf"
js(){ curl -s --max-time 5 --data-binary "$1" http://127.0.0.1:18999/; }
pid(){ pgrep -x plainshelf || pgrep -x PlainShelf; }
shot(){ if [ $MAC = 1 ]; then screencapture -x "$OUT/$1.png"; else import -window root "$OUT/$1.png"; fi; }
ok(){ if [ "$2" = "$3" ]; then echo "PASS $1"; else echo "FAIL $1 (got $2, want $3)"; FAILS=$((FAILS+1)); fi; }
alive(){ [ -n "$(pid)" ] && echo alive || echo exited; }
dialogs(){ grep -c 'page: dialog' "$LOG"; }
osa(){ perl -e 'alarm 15; exec @ARGV' osascript "$@" 2>&1 | sed 's/^/  osa: /'; }
OBS='const r=m=>fetch("/__check?m="+encodeURIComponent(m));let on=false;new MutationObserver(()=>{const d=[...document.querySelectorAll("button")].some(b=>b.textContent.trim()==="Keep editing");if(d!==on){on=d;r(d?"dialog open":"closed-dlg")}}).observe(document.body,{childList:true,subtree:true,attributes:true});r("ready")'
TYPE='const c=document.querySelector(".cm-content");c.focus();document.execCommand("insertText",false,"UNSAVED ");setTimeout(()=>fetch("/__check?m="+encodeURIComponent("typed="+c.textContent.includes("UNSAVED")+" dirty="+document.body.textContent.includes("Unsaved changes"))),500)'
press(){ js "[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='$1').click()"; }
start(){
  NAME=$1; LOG="$OUT/$1.log"; echo "== $1"; rm -rf "$DATA"; mkdir -p "$DATA"; cp -R "$CASE" "$SHELF"
  if [ $MAC = 1 ]; then open --stdout "$LOG" --stderr "$LOG" --env PS_TEST_URL="/books/$ID/sources" "$APP"
  else PS_TEST_URL="/books/$ID/sources" "$APP" > "$LOG" 2>&1 & fi
  sleep 9; js "$OBS"; sleep 1
  [ "$2" = clean ] || { js "$TYPE"; sleep 2; }
  grep CHECK "$LOG"
}
request(){
  echo "  $(date +%T) request: $1"
  if [ $MAC = 0 ]; then xdotool key alt+F4; return; fi
  P='tell application "System Events" to tell (first process whose unix id is '$(pid)')'
  osa -e "$P to set frontmost to true"; sleep 1
  case $1 in
    button) osa -e "$P to click (first button of window 1 whose subrole is \"AXCloseButton\")";;
    cmdq) osa -e 'tell application "System Events" to keystroke "q" using command down';;
    menu) osa -e "$P to click (last menu item of menu 1 of menu bar item 2 of menu bar 1)";;
    dock) osa -e "$P to set value of attribute \"AXMinimized\" of window 1 to true"; sleep 2; shot $NAME-minimised
          (osa -e "tell application \"$APP\" to quit") & ;;
  esac
}
finish(){ [ -n "$(pid)" ] && kill -9 $(pid); sleep 1; }
for how in ${CASES:-button cmdq menu dock}; do
  start $how; ok "$how: starts dirty" "$(grep -c 'typed=true dirty=true' "$LOG")" 1
  request $how; sleep 3; shot $how-asked
  ok "$how: asks" "$(dialogs)" 1
  if [ $how = dock ] && [ $MAC = 1 ]; then ok "dock: window restored" "$(osascript -e "tell application \"System Events\" to tell (first process whose unix id is $(pid)) to get value of attribute \"AXMinimized\" of window 1")" false; fi
  sleep 5; ok "$how: still open after the timeout" "$(alive)" alive
  press "Keep editing"; sleep 1; shot $how-stayed
  js 'fetch("/__check?m="+encodeURIComponent("after-stay="+document.querySelector(".cm-content").textContent.includes("UNSAVED")))'; sleep 1
  ok "$how: text kept" "$(grep -c 'after-stay=true' "$LOG")" 1
  request $how; sleep 3; ok "$how: asks again" "$(dialogs)" 2
  press Discard; sleep 3; ok "$how: exits after discard" "$(alive)" exited
  ok "$how: nothing written" "$(grep -rl UNSAVED "$SHELF" | wc -l | tr -d ' ')" 0
  ok "$how: lock released" "$(python3 -c 'import fcntl,sys;fcntl.flock(open(sys.argv[1]),fcntl.LOCK_EX|fcntl.LOCK_NB);print("free")' "$SHELF/app/library.lock" 2>/dev/null)" free
  grep CHECK "$LOG" | tail -6; finish
done
start clean clean; request cmdq; sleep 3
ok "clean: closes without asking" "$(alive)/$(dialogs)" exited/0; finish
echo "failures: $FAILS"; [ $FAILS = 0 ]
