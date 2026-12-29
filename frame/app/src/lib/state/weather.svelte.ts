import { api } from '#lib/api.js';
import type { Weather } from '#lib/types.js';

let data = $state<Weather | null>(null);
let error = $state<string | null>(null);

export const weatherStore = {
	get data() {
		return data;
	},
	get error() {
		return error;
	}
};

export async function loadWeather() {
	try {
		data = await api.getWeather();
		error = null;
	} catch (e) {
		// Keep the last good forecast; the strip stops showing it once it's stale.
		error = (e as Error).message;
		console.error(e);
	}
}
