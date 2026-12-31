#!/system/bin/sh
# Runs on the frame as root (started at boot by install-recovery.sh; see README.md).
#  - turns the backlight off between SLEEP_AT and WAKE_AT
#  - a tap during those hours lights the screen for TAP_SECONDS
#  - starts the loopback-only brightness helper used by the Settings screen
# Android stays awake throughout, so Wi-Fi and dashboard updates keep going.

DIR=/data/frame
RUN=/dev/frame-sleep # tmpfs: cleared on every boot
BL=/sys/class/disp/disp/attr/lcdbl
DIM=$DIR/dim-level # a chosen level below Android's minimum, if any
ANDROID_MIN=10

umask 077
mkdir -p $RUN
echo $$ > $RUN/pid

SLEEP_AT=2200
WAKE_AT=0600
TAP_SECONDS=120
. $DIR/frame.conf

# The leading 1 stops times such as 0800 being read as octal.
is_night() {
	local now=1$(date +%H%M) from=1$SLEEP_AT to=1$WAKE_AT
	# Until network time arrives after a power cut, don't trust the clock.
	[ "$(date +%Y)" -ge 2026 ] || return 1
	if [ $from -gt $to ]; then
		[ $now -ge $from ] || [ $now -lt $to ]
	else
		[ $now -ge $from ] && [ $now -lt $to ]
	fi
}

recently_tapped() {
	[ -f $RUN/tap ] && [ $(($(date +%s) - $(cat $RUN/tap))) -lt $TAP_SECONDS ]
}

# Android can't store a level below its minimum, so after a boot it applies that
# minimum instead. Go the rest of the way down; any other level is left alone.
apply_dim() {
	[ -f $DIM ] && [ "$(cat $BL)" = $ANDROID_MIN ] && cat $DIM > $BL
}

light_on() {
	[ "$(cat $BL)" = 0 ] && cat $RUN/level > $BL
	apply_dim
}

# Remember the last level Android set, so the same one comes back.
light_off() {
	local level=$(cat $BL)
	[ "$level" = 0 ] && return
	echo $level > $RUN/level
	echo 0 > $BL
}

touch_device() {
	local n
	for n in /sys/class/input/event*; do
		[ "$(cat $n/device/name)" = gslX680 ] && echo /dev/input/${n##*/} && return
	done
}

watch_taps() {
	local dev
	while true; do
		dev=$(touch_device)
		if [ -n "$dev" ] && getevent -c 1 $dev > /dev/null 2>&1; then
			date +%s > $RUN/tap
			[ -f $RUN/asleep ] && light_on
		fi
		sleep 1
	done
}

# Loopback only, so nothing else on the network can reach it.
serve_brightness() {
	while true; do
		toybox nc -s 127.0.0.1 -p 8766 -L /system/bin/sh $DIR/frame-http.sh
		sleep 5
	done
}

rm -f $RUN/asleep $RUN/tap
watch_taps &
serve_brightness &

while true; do
	. $DIR/frame.conf # re-read, so edits apply without a restart
	if is_night; then
		touch $RUN/asleep
		# Re-checked every pass: auto-brightness can relight the screen by itself.
		recently_tapped || light_off
		sleep 2
	else
		if [ -f $RUN/asleep ]; then
			rm -f $RUN/asleep
			light_on
		fi
		apply_dim
		sleep 10
	fi
done
