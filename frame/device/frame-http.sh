#!/system/bin/sh
# One HTTP request on stdin/stdout, run by netcat on 127.0.0.1 only (frame-sleep.sh).
#   GET  /brightness            -> {"level":57,"auto":true}
#   POST /brightness?level=N    -> manual brightness, N = 5..255
#   POST /brightness?auto=1     -> hand control back to the light sensor
# Runs as root, so it accepts nothing else, and only from the dashboard's origin.

RUN=/dev/frame-sleep
BL=/sys/class/disp/disp/attr/lcdbl
DIM=/data/frame/dim-level # see frame-sleep.sh
ANDROID_MIN=10
. /data/frame/frame.conf

CR=$(printf '\r')
origin=
read -r method target _
while read -r line; do
	line=${line%$CR}
	[ -z "$line" ] && break
	case "$line" in
	[Oo]rigin:*) origin=${line#*:}; origin=${origin# } ;;
	esac
done

reply() {
	printf 'HTTP/1.1 %s\r\nAccess-Control-Allow-Origin: %s\r\nVary: Origin\r\n' "$1" "$ORIGIN"
	printf 'Access-Control-Allow-Private-Network: true\r\nCache-Control: no-store\r\n'
	printf 'Content-Type: application/json\r\nContent-Length: %s\r\nConnection: close\r\n\r\n%s' ${#2} "$2"
	exit 0
}

[ -n "$ORIGIN" ] && [ "$origin" = "$ORIGIN" ] || reply '403 Forbidden' '{}'

case "$method $target" in
'OPTIONS /brightness'*) reply '200 OK' '{}' ;;
'GET /brightness')
	level=$(cat $BL)
	[ "$level" = 0 ] && level=$(cat $RUN/level)
	auto=false
	[ "$(settings get system screen_brightness_mode)" = 1 ] && auto=true
	reply '200 OK' "{\"level\":$level,\"auto\":$auto}"
	;;
'POST /brightness?auto=1')
	rm -f $DIM
	settings put system screen_brightness_mode 1
	reply '200 OK' '{}'
	;;
'POST /brightness?level='*)
	level=${target#*=}
	case "$level" in
	'' | *[!0-9]* | 0* | ????*) reply '400 Bad Request' '{}' ;;
	esac
	[ $level -ge 5 ] && [ $level -le 255 ] || reply '400 Bad Request' '{}'
	echo $level > $BL # instant; the settings below make it stick
	if [ $level -lt $ANDROID_MIN ]; then
		echo $level > $DIM
		settings put system screen_brightness $ANDROID_MIN
		settings put system screen_brightness_mode 0
		# Android now fades to its minimum; let it finish, then go lower.
		usleep 1500000
		echo $level > $BL
	else
		rm -f $DIM
		settings put system screen_brightness $level
		settings put system screen_brightness_mode 0
	fi
	reply '200 OK' '{}'
	;;
*) reply '404 Not Found' '{}' ;;
esac
