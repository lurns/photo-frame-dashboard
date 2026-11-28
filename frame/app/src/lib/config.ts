// Runtime configuration, read from Vite env (see .env.example).
// Supabase URL/anon key are read by src/lib/supabase.ts directly.

export const API_BASE_URL: string = import.meta.env.VITE_API_BASE_URL ?? '';

// Timings (ms).
export const CONFIG = {
	// How often to refresh calendar + shopping data.
	calendarPollMs: 5 * 60 * 1000,
	shoppingPollMs: 30 * 1000,
	// Photos refresh (also re-mints presigned URLs before they expire).
	photosPollMs: 30 * 60 * 1000,
	// Idle time on the dashboard before the clock screensaver takes over.
	idleToScreensaverMs: 60 * 1000,
	// Slideshow advance interval.
	slideshowIntervalMs: 60 * 1000,
	// After a manual swipe, how long to pause auto-advance.
	slideshowManualPauseMs: 15 * 1000
} as const;

if (!API_BASE_URL) {
	console.warn('[config] VITE_API_BASE_URL not set — API calls will fail.');
}
