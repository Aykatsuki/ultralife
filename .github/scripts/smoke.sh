#!/usr/bin/env bash
# Installs the APK on the emulator, opens UltraLife, and saves the crash log + a screenshot.
APK="$1"; OUT=smoke; mkdir -p "$OUT"
adb wait-for-device
adb install -r "$APK" > "$OUT/install.txt" 2>&1
adb logcat -c
adb shell am start -W -n com.ultralife.app/.MainActivity > "$OUT/start.txt" 2>&1
sleep 40
PID=$(adb shell pidof com.ultralife.app | tr -d '\r')
if [ -n "$PID" ]; then echo "RUNNING pid $PID" > "$OUT/status.txt"; else echo "NOT RUNNING (crashed)" > "$OUT/status.txt"; fi
adb exec-out screencap -p > "$OUT/screen.png"
adb logcat -d -v time > "$OUT/logcat-full.txt"
grep -E "AndroidRuntime|ReactNativeJS|FATAL|Exception|Error|ReactNative|expo|unknown|SoLoader" "$OUT/logcat-full.txt" | head -400 > "$OUT/logcat-errors.txt"

# Keyboard check: open "Create account", focus the last field and screenshot with the keyboard up
tap() { # tap the first on-screen element whose text, hint or description matches $1
  adb shell uiautomator dump /sdcard/ui.xml > /dev/null 2>&1; adb pull /sdcard/ui.xml "$OUT/ui.xml" > /dev/null 2>&1
  XY=$(python3 - "$1" "$OUT/ui.xml" <<'PY'
import re, sys
want, path = sys.argv[1], sys.argv[2]
xml = open(path, encoding='utf-8', errors='ignore').read()
for node in re.findall(r'<node [^>]*>', xml):
    attrs = dict(re.findall(r'([\w-]+)="([^"]*)"', node))
    if want in (attrs.get('text'), attrs.get('hint'), attrs.get('content-desc')):
        l, t, r, b = map(int, re.findall(r'\d+', attrs['bounds']))
        print((l + r) // 2, (t + b) // 2); break
PY
)
  [ -n "$XY" ] && adb shell input tap $XY && echo "tapped $1 at $XY" >> "$OUT/keyboard.txt" || echo "not found: $1" >> "$OUT/keyboard.txt"
}
SIZE=$(adb shell wm size | grep -oE '[0-9]+x[0-9]+' | tail -1); SW=${SIZE%x*}; SH=${SIZE#*x}
adb shell input swipe $((SW/2)) $((SH*8/10)) $((SW/2)) $((SH*3/10)) 300; sleep 1
tap "Create account"; sleep 3
tap "Confirm password"; sleep 4
adb exec-out screencap -p > "$OUT/keyboard-signup.png"
adb shell dumpsys input_method | grep -m1 -E "mInputShown" >> "$OUT/keyboard.txt"
cat "$OUT/status.txt"; cat "$OUT/keyboard.txt"; head -80 "$OUT/logcat-errors.txt"
exit 0
