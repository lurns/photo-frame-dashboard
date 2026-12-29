// Weather from tomorrow.io. Used by the Edge Function, and by the local dev server
// (frame/app/vite.config.ts), so keep it free of Deno-only APIs.

// Cached in a warm instance so reloads don't eat into the free plan's rate limit,
// which is shared with the Discord bot.
const WEATHER_CACHE_MS = 10 * 60 * 1000;
let cachedWeather: { at: number; body: unknown } | null = null;

export async function getWeather(env: (k: string) => string): Promise<unknown> {
	if (cachedWeather && Date.now() - cachedWeather.at < WEATHER_CACHE_MS) return cachedWeather.body;

	const key = env('TOMORROW_WEATHER_KEY');
	const location = env('WEATHER_LOCATION');
	if (!key || !location) throw new Error('TOMORROW_WEATHER_KEY / WEATHER_LOCATION not set');

	const params = new URLSearchParams({ location, units: 'imperial', apikey: key });
	// Don't surface the raw network error: it can include the URL, and so the key.
	const res = await fetch(`https://api.tomorrow.io/v4/weather/forecast?${params}`, {
		headers: { accept: 'application/json' }
	}).catch(() => {
		throw new Error('tomorrow.io unreachable');
	});
	if (!res.ok) throw new Error(`tomorrow.io ${res.status}`);
	const { timelines } = await res.json();

	const current = (timelines.minutely?.[0] ?? timelines.hourly[0]).values;
	// Match today by local date; before the day's entry begins, use the first one.
	const ymd = (d: Date) =>
		d.toLocaleDateString('en-CA', { timeZone: env('TIMEZONE') || 'America/Chicago' });
	const today = ymd(new Date());
	const day = (
		// deno-lint-ignore no-explicit-any
		timelines.daily.find((d: any) => ymd(new Date(d.time)) === today) ?? timelines.daily[0]
	).values;

	const body = {
		fetchedAt: new Date().toISOString(),
		now: {
			temp: current.temperature,
			feelsLike: current.temperatureApparent,
			code: current.weatherCode
		},
		high: day.temperatureMax,
		low: day.temperatureMin,
		// 48h always covers the three times the frame shows.
		// deno-lint-ignore no-explicit-any
		hours: timelines.hourly.slice(0, 48).map((h: any) => ({
			time: h.time,
			temp: h.values.temperature,
			code: h.values.weatherCode
		}))
	};
	cachedWeather = { at: Date.now(), body };
	return body;
}
