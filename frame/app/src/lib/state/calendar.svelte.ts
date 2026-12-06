import { api } from '#lib/api.js';
import type { CalendarEvent } from '#lib/types.js';

let events = $state<CalendarEvent[]>([]);
let loaded = $state(false);
let error = $state<string | null>(null);

export const calendarStore = {
	get events() {
		return events;
	},
	get loaded() {
		return loaded;
	},
	get error() {
		return error;
	}
};

export async function loadCalendar(force = false) {
	if (loaded && !force) return;
	try {
		events = await api.listCalendar();
		loaded = true;
		error = null;
	} catch (e) {
		error = (e as Error).message;
		console.error(e);
	}
}
