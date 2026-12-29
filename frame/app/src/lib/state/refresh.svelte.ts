import { loadShopping } from './shopping.svelte';
import { loadCalendar } from './calendar.svelte';
import { loadPhotos } from './photos.svelte';
import { loadWeather } from './weather.svelte';

let refreshing = $state(false);
let lastRefreshed = $state<number | null>(null);

export const refreshStore = {
	get refreshing() {
		return refreshing;
	},
	get lastRefreshed() {
		return lastRefreshed;
	}
};

/** Re-pull every data source right now (calendar + shopping + photos + weather). */
export async function refreshAll() {
	if (refreshing) return;
	refreshing = true;
	try {
		await Promise.all([loadShopping(true), loadCalendar(true), loadPhotos(true), loadWeather()]);
		lastRefreshed = Date.now();
	} finally {
		refreshing = false;
	}
}
