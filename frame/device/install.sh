#!/usr/bin/env bash
# Install (or update) the sleep schedule and brightness helper on the frame, over
# USB ADB. Takes effect immediately and on every boot.
#
#   frame/device/install.sh              install or update
#   frame/device/install.sh --uninstall  put the original boot script back
#
# The hours live in /data/frame/frame.conf on the frame; updating keeps them.
set -euo pipefail
cd "$(dirname "$0")"

BOOT=/system/bin/install-recovery.sh # Android runs this as root at every boot
ORIG=/system/bin/install-recovery.sh.orig
START='setsid /system/bin/sh /data/frame/frame-sleep.sh > /dev/null 2>&1 < /dev/null &'

[ "$(adb shell id -u 2>/dev/null | tr -d '\r')" = 0 ] || adb shell id | grep -q 'uid=0' ||
	{ echo "no frame with root ADB found (see: adb devices)" >&2; exit 1; }

# frame-sleep.sh leads its own process group, so this stops it and its helpers.
stop_running() {
	adb shell 'P=$(cat /dev/frame-sleep/pid 2>/dev/null)
		[ -n "$P" ] && grep -q frame-sleep.sh /proc/$P/cmdline && kill -- -$P
		[ -f /dev/frame-sleep/asleep ] && cat /dev/frame-sleep/level > /sys/class/disp/disp/attr/lcdbl
		rm -rf /dev/frame-sleep'
}

if [ "${1:-}" = --uninstall ]; then
	stop_running
	adb shell "[ -f $ORIG ] && mount -o remount,rw /system && cat $ORIG > $BOOT && rm $ORIG
		sync; mount -o remount,ro /system; rm -rf /data/frame"
	echo "Removed."
	exit 0
fi

stop_running
adb shell 'mkdir -p /data/frame'
adb push frame-sleep.sh /data/frame/frame-sleep.sh
adb push frame-http.sh /data/frame/frame-http.sh

if ! adb shell 'ls /data/frame/frame.conf 2>&1' | grep -qv 'No such'; then
	# Only the dashboard's own origin may use the helper: take it from the kiosk.
	ORIGIN=$(adb shell 'cat /data/data/com.wesbos.homehq/shared_prefs/*.xml' | tr -d '\r' |
		sed -n 's/.*name="url">\(https*:\/\/[^/<]*\).*/\1/p' | head -1)
	[ -n "$ORIGIN" ] || { echo "kiosk has no saved URL; run scripts/set-kiosk-url.sh first" >&2; exit 1; }
	adb shell "printf 'SLEEP_AT=2200\nWAKE_AT=0600\nTAP_SECONDS=120\nORIGIN=%s\n' '$ORIGIN' > /data/frame/frame.conf"
fi
adb shell 'chmod 700 /data/frame; chmod 600 /data/frame/*'

# Put the start line right after the shebang; keep the original beside it.
if ! adb shell "cat $BOOT" | grep -q frame-sleep.sh; then
	TMP=$(mktemp -d)
	trap 'rm -rf "$TMP"' EXIT
	adb pull $BOOT "$TMP/orig" >/dev/null
	[ "$(head -c 2 "$TMP/orig")" = '#!' ] || { echo "unexpected $BOOT; not touching it" >&2; exit 1; }
	{ head -1 "$TMP/orig"; echo "$START"; tail -n +2 "$TMP/orig"; } > "$TMP/new"
	adb push "$TMP/new" /data/frame/boot.new >/dev/null
	adb shell "mount -o remount,rw /system && cp $BOOT $ORIG && cat /data/frame/boot.new > $BOOT
		sync; mount -o remount,ro /system; rm /data/frame/boot.new"
	adb pull $BOOT "$TMP/check" >/dev/null
	cmp "$TMP/new" "$TMP/check" || { echo "boot script did not verify; run --uninstall" >&2; exit 1; }
fi

# Hold the shell open briefly: closing it at once kills the script before setsid runs.
adb shell "$START
	sleep 2"
adb shell 'grep -q frame-sleep.sh /proc/$(cat /dev/frame-sleep/pid)/cmdline && echo running' | grep -q running ||
	{ echo "installed, but frame-sleep.sh is not running" >&2; exit 1; }
echo "Installed and running:"
adb shell cat /data/frame/frame.conf
