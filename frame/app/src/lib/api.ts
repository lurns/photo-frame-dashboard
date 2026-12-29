// Thin client for the frame-api Edge Function. Every request carries the current
// Supabase session's access token (JWT). The function verifies it is a valid
// logged-in user, then talks to Supabase/Google/S3 with the real secrets, which
// never reach the frame.

import { API_BASE_URL } from './config';
import { supabase } from './supabase';
import type { CalendarEvent, Photo, ShoppingItem, Weather } from './types';

async function authHeader(): Promise<Record<string, string>> {
	const { data } = await supabase.auth.getSession();
	const token = data.session?.access_token;
	return token ? { authorization: `Bearer ${token}` } : {};
}

async function request<T>(path: string, init: RequestInit = {}, base = API_BASE_URL): Promise<T> {
	const res = await fetch(`${base}${path}`, {
		...init,
		headers: {
			'content-type': 'application/json',
			...(await authHeader()),
			...(init.headers ?? {})
		}
	});
	if (!res.ok) {
		const body = await res.text().catch(() => '');
		throw new Error(`API ${init.method ?? 'GET'} ${path} -> ${res.status} ${body}`);
	}
	if (res.status === 204) return undefined as T;
	return (await res.json()) as T;
}

export const api = {
	// --- Shopping list ---
	listShopping: () => request<ShoppingItem[]>('/shopping'),
	addShopping: (name: string, quantity = 1) =>
		request<ShoppingItem>('/shopping', {
			method: 'POST',
			body: JSON.stringify({ name, quantity })
		}),
	updateShopping: (id: string, changes: Partial<Pick<ShoppingItem, 'done' | 'quantity' | 'name'>>) =>
		request<ShoppingItem>(`/shopping/${id}`, {
			method: 'PATCH',
			body: JSON.stringify(changes)
		}),
	removeShopping: (id: string) => request<void>(`/shopping/${id}`, { method: 'DELETE' }),

	// --- Calendar (read-only, proxied from Google) ---
	listCalendar: () => request<CalendarEvent[]>('/calendar'),

	// --- Weather (read-only, proxied from tomorrow.io) ---
	// Local dev gets it from the Vite server instead (see devWeather in vite.config.ts).
	getWeather: () =>
		import.meta.env.DEV
			? request<Weather>('/dev-api/weather', {}, '')
			: request<Weather>('/weather'),

	// --- Photos --- (each photo comes back with a short-lived presigned `url`)
	listPhotos: () => request<Photo[]>('/photos'),
	presignPhoto: (contentType: string) =>
		request<{ uploadUrl: string; key: string }>('/photos/presign', {
			method: 'POST',
			body: JSON.stringify({ contentType })
		}),
	recordPhoto: (key: string, caption: string | null = null) =>
		request<Photo>('/photos', {
			method: 'POST',
			body: JSON.stringify({ key, caption })
		}),
	removePhoto: (id: string) => request<void>(`/photos/${id}`, { method: 'DELETE' })
};
