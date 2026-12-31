// Google Calendar reads for the agenda: the next events on the main calendar, plus
// holidays coming up soon from Google's public holiday calendar, which any service
// account can read.
//
// No birthdays: Google returned none to the service account, even with full access to
// a calendar that shows them to its owner.

type Env = (key: string) => string;

export type CalendarEvent = {
	id: string;
	title: string;
	start: string;
	end: string | null;
	allDay: boolean;
	location: string | null;
	kind: 'event' | 'holiday';
};

const US_HOLIDAYS = 'en.usa#holiday@group.v.calendar.google.com';
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_EVENTS = '12';
// Holidays repeat forever, so only look this far ahead.
const HOLIDAY_DAYS_AHEAD = 30;

// deno-lint-ignore no-explicit-any
type GoogleEvent = any;
type GoogleList = { items?: GoogleEvent[]; timeZone?: string };

async function fetchEvents(
	token: string,
	calendarId: string,
	extra: Record<string, string>
): Promise<GoogleList> {
	const params = new URLSearchParams({ singleEvents: 'true', orderBy: 'startTime', ...extra });
	const res = await fetch(
		`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events?${params}`,
		{ headers: { authorization: `Bearer ${token}` } }
	);
	if (!res.ok) throw new Error(`google calendar ${res.status} ${await res.text()}`);
	return await res.json();
}

function toEvent(e: GoogleEvent, kind: CalendarEvent['kind']): CalendarEvent {
	return {
		id: e.id,
		title: e.summary ?? '(no title)',
		start: e.start?.dateTime ?? e.start?.date,
		end: e.end?.dateTime ?? e.end?.date ?? null,
		allDay: !e.start?.dateTime,
		location: e.location ?? null,
		kind
	};
}

// By day, with all-day entries ahead of timed ones. Google returns timed starts in
// the calendar's own timezone, so the first 10 characters are the local date.
function byStart(a: CalendarEvent, b: CalendarEvent): number {
	const dayA = a.start.slice(0, 10);
	const dayB = b.start.slice(0, 10);
	if (dayA !== dayB) return dayA < dayB ? -1 : 1;
	if (a.allDay !== b.allDay) return a.allDay ? -1 : 1;
	return a.allDay ? 0 : Date.parse(a.start) - Date.parse(b.start);
}

export async function listCalendar(env: Env, token: string): Promise<CalendarEvent[]> {
	const mainId = env('GOOGLE_CALENDAR_ID') || 'primary';
	const holidayId = env('GOOGLE_HOLIDAY_CALENDAR_ID') || US_HOLIDAYS;
	const now = Date.now();
	const holidayWindow = {
		// The holiday calendar runs on UTC, so asking from "now" would drop today's
		// holiday in the early evening. Start a day back; finished days are removed below.
		timeMin: new Date(now - DAY_MS).toISOString(),
		timeMax: new Date(now + HOLIDAY_DAYS_AHEAD * DAY_MS).toISOString(),
		maxResults: '50'
	};

	const [main, holidayList] = await Promise.all([
		fetchEvents(token, mainId, { timeMin: new Date(now).toISOString(), maxResults: MAX_EVENTS }),
		// If this fails, the agenda still shows the main calendar.
		fetchEvents(token, holidayId, holidayWindow).catch((e): GoogleList => {
			console.error('holidays unavailable:', e);
			return {};
		})
	]);

	// Today (YYYY-MM-DD) where the main calendar lives. An all-day end is exclusive.
	const today = new Intl.DateTimeFormat('en-CA', {
		timeZone: main.timeZone ?? 'UTC',
		year: 'numeric',
		month: '2-digit',
		day: '2-digit'
	}).format(now);
	const holidays = (holidayList.items ?? [])
		.map((e) => toEvent(e, 'holiday'))
		.filter((e) => (e.end ?? e.start) > today);

	return [...(main.items ?? []).map((e) => toEvent(e, 'event')), ...holidays].sort(byStart);
}
