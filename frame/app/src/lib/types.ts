// Shared data shapes, mirrored on the Edge Function side.

export type ShoppingItem = {
	id: string;
	name: string;
	quantity: number;
	done: boolean;
	created_at: string;
	// Set once the item has been pushed to Apple (Phase 2). Null until then.
	apple_synced_at: string | null;
};

export type CalendarEvent = {
	id: string;
	title: string;
	start: string; // ISO datetime, or date for all-day
	end: string | null;
	allDay: boolean;
	location: string | null;
	kind: 'event' | 'holiday';
};

// Temperatures are °F. `code` is a tomorrow.io weather code.
export type WeatherHour = { time: string; temp: number; code: number };

export type Weather = {
	fetchedAt: string;
	now: { temp: number; feelsLike: number; code: number };
	high: number;
	low: number;
	hours: WeatherHour[]; // from the current hour forward
};

export type Photo = {
	id: string;
	key: string; // S3 object key
	url: string; // short-lived presigned GET URL, minted by the Edge Function
	caption: string | null;
	created_at: string;
};
