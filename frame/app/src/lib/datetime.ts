// Date/time helpers that pin everything to the frame's configured timezone, so
// the dashboard is correct no matter how the device's OS clock is set. (The
// AEEZO frame ships set to the wrong timezone, and we don't want correctness to
// depend on fixing — or re-fixing — a device setting over ADB.)
import { TIMEZONE } from '#lib/config.js';

// The calendar date (YYYY-MM-DD) for an instant, as seen in TIMEZONE.
// Uses formatToParts rather than a locale string so the format is stable
// regardless of the device's locale.
export function ymdInTz(d: Date, tz: string = TIMEZONE): string {
	const parts = new Intl.DateTimeFormat('en-US', {
		timeZone: tz,
		year: 'numeric',
		month: '2-digit',
		day: '2-digit'
	}).formatToParts(d);
	const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
	return `${get('year')}-${get('month')}-${get('day')}`;
}

// Add n whole days to a YYYY-MM-DD string, using UTC math on the bare date so
// DST boundaries can never nudge the result onto the wrong day.
export function addDaysYmd(ymd: string, n: number): string {
	const [y, m, d] = ymd.split('-').map(Number);
	const dt = new Date(Date.UTC(y, m - 1, d));
	dt.setUTCDate(dt.getUTCDate() + n);
	return dt.toISOString().slice(0, 10);
}

// A Date at local midnight for a YYYY-MM-DD string. Unlike `new Date("YYYY-MM-DD")`
// (which the spec parses as UTC midnight, shifting the day back in a negative
// offset), this lands on the intended calendar day for display formatting.
export function localDateFromYmd(ymd: string): Date {
	const [y, m, d] = ymd.split('-').map(Number);
	return new Date(y, m - 1, d);
}
