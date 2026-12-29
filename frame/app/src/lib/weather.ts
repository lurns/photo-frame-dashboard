// Turns the raw hourly forecast into what the frame shows: an emoji per weather
// code, and the next three forecast times.
import { TIMEZONE } from '#lib/config.js';
import type { WeatherHour } from '#lib/types.js';

const HOUR_MS = 60 * 60 * 1000;

// ref: https://docs.tomorrow.io/reference/data-layers-weather-codes
export function weatherEmoji(code: number, night = false): string {
	switch (String(code).charAt(0)) {
		case '1': // clear || cloudy
			if (code === 1000 || code === 1100) return night ? '🌙' : '☀️';
			return '☁️';
		case '2': // fog
			return '🌫️';
		case '4': // rain || heavy rain
			return code < 4201 ? '🌧️' : '☔️';
		case '5': // snow || heavy snow
			return code < 5101 ? '🌨️' : '☃️';
		case '6': // freezing rain
			return '❄️☔️';
		case '7': // ice
			return '❄️';
		case '8': // thunderstorm
			return '⛈️';
		default:
			return '🧙‍♂️';
	}
}

// The times of day the frame shows, by hour in the frame's timezone.
const FORECAST_TIMES: Record<number, string> = { 8: '8 AM', 12: 'Noon', 20: '8 PM' };

export type ForecastTime = { label: string; temp: number; emoji: string };

// Hour of day (0-23) in the frame's timezone.
export function hourInTz(d: Date): number {
	const parts = new Intl.DateTimeFormat('en-US', {
		timeZone: TIMEZONE,
		hour: 'numeric',
		hourCycle: 'h23'
	}).formatToParts(d);
	return Number(parts.find((p) => p.type === 'hour')?.value ?? 0);
}

// 6pm-6am.
export function isNight(d: Date): boolean {
	const hour = hourInTz(d);
	return hour < 6 || hour >= 18;
}

/**
 * The next three of 8 AM / Noon / 8 PM, with the forecast for that exact hour.
 * Each stays up through its own hour, so at noon this is Noon, 8 PM, 8 AM.
 */
export function nextTimes(hours: WeatherHour[], now: Date): ForecastTime[] {
	const times: ForecastTime[] = [];
	for (const h of hours) {
		const at = new Date(h.time);
		if (at.getTime() + HOUR_MS <= now.getTime()) continue; // already over
		const label = FORECAST_TIMES[hourInTz(at)];
		if (!label) continue;
		times.push({ label, temp: h.temp, emoji: weatherEmoji(h.code, isNight(at)) });
		if (times.length === 3) break;
	}
	return times;
}
