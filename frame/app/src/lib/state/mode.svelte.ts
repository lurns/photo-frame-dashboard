// Which full-screen mode the frame is showing.
//   dashboard   - the default: clock + calendar + shopping list
//   screensaver - idle big clock (auto-entered after idle on the dashboard)
//   slideshow   - photos; auto-advances every minute. STICKY: once in the
//                 slideshow, idle does NOT fall back to the screensaver.

export type Mode = 'dashboard' | 'screensaver' | 'slideshow';

let mode = $state<Mode>('dashboard');

export const modeStore = {
	get current() {
		return mode;
	},
	get isSlideshow() {
		return mode === 'slideshow';
	}
};

export function setMode(next: Mode) {
	mode = next;
}

/** Tapping anywhere that isn't an interactive control returns to the dashboard. */
export function wake() {
	if (mode !== 'dashboard') mode = 'dashboard';
}

export function startSlideshow() {
	mode = 'slideshow';
}
