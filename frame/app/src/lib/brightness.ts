// Real backlight control, through the helper that frame/device installs on the
// frame. It listens on the frame's own loopback address only, so in any other
// browser these calls fail and Settings hides the brightness card.

const URL = 'http://127.0.0.1:8766/brightness';

export const MIN_LEVEL = 5; // still readable on this panel; 0 is fully off
export const MAX_LEVEL = 255;

export type Brightness = { level: number; auto: boolean };

async function call(query = '', method = 'GET'): Promise<Response> {
	// The frame takes a second or two to save a setting.
	const res = await fetch(URL + query, { method, signal: AbortSignal.timeout(10_000) });
	if (!res.ok) throw new Error(`brightness helper: ${res.status}`);
	return res;
}

export async function getBrightness(): Promise<Brightness> {
	return (await call()).json();
}

export async function setLevel(level: number): Promise<void> {
	await call(`?level=${level}`, 'POST');
}

export async function setAuto(): Promise<void> {
	await call('?auto=1', 'POST');
}
