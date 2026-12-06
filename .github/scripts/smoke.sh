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
cat "$OUT/status.txt"; head -80 "$OUT/logcat-errors.txt"
exit 0
