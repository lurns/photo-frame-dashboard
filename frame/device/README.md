# On-frame scripts

Small root scripts for the AEEZO frame (Allwinner A33, Android 6, root ADB).

- `frame-sleep.sh` turns the backlight off from 10pm to 6am. A tap lights it for
  two minutes; that first tap also reaches the dashboard. Android stays awake.
- `frame-http.sh` answers the brightness controls in Settings. It listens on
  `127.0.0.1` on the frame and only accepts the dashboard's own origin.
- `install.sh` installs or updates both over USB; `install.sh --uninstall` undoes it.

It starts at boot from one line added to `/system/bin/install-recovery.sh`. The
original is kept next to it as `install-recovery.sh.orig`.

To change the hours, edit `/data/frame/frame.conf` on the frame (24-hour `HHMM`,
frame's own timezone). It is re-read within seconds. If the dashboard moves to a
new address, change `ORIGIN` there too, or the brightness card disappears.
