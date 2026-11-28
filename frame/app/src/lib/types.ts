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
};

export type Photo = {
	id: string;
	key: string; // S3 object key
	url: string; // short-lived presigned GET URL, minted by the Edge Function
	caption: string | null;
	created_at: string;
};
