import { api } from '#lib/api.js';
import type { Photo } from '#lib/types.js';

let photos = $state<Photo[]>([]);
let loaded = $state(false);
let error = $state<string | null>(null);

// When the currently-held presigned URLs were last minted wholesale. Presigned
// GET URLs are valid 24h; we re-mint the full set at least this often so a frame
// left untouched never shows an expired URL.
let lastMintAt = 0;
const MINT_MAX_AGE_MS = 12 * 60 * 60 * 1000;

export const photosStore = {
	get photos() {
		return photos;
	},
	get loaded() {
		return loaded;
	},
	get error() {
		return error;
	},
	get count() {
		return photos.length;
	}
};

// Merge a freshly-fetched list into the current one, keeping the URL we already
// hold for any photo that's still present. Each fetch re-mints every URL, but
// swapping a displayed photo's `url` for a new (still-equivalent) one makes the
// slideshow <img> reload and flash. Preserving the existing URL avoids that; new
// photos come in with their fresh URL, removed ones drop out, order follows the
// server, and other fields (e.g. caption) are taken from the fresh row.
function merge(fetched: Photo[]): Photo[] {
	const byId = new Map(photos.map((p) => [p.id, p]));
	return fetched.map((row) => {
		const existing = byId.get(row.id);
		return existing ? { ...row, url: existing.url } : row;
	});
}

export async function loadPhotos(force = false) {
	if (loaded && !force) return;
	try {
		const fetched = await api.listPhotos();
		const stale = Date.now() - lastMintAt > MINT_MAX_AGE_MS;
		if (!loaded || stale) {
			// First load, or the held URLs are old enough to risk expiry: take the
			// fresh mint wholesale (a reload here is fine — not in the slideshow).
			photos = fetched;
			lastMintAt = Date.now();
		} else {
			// Background poll or manual refresh: merge so unchanged photos keep
			// their URLs and the slideshow never flashes.
			photos = merge(fetched);
		}
		loaded = true;
		error = null;
	} catch (e) {
		error = (e as Error).message;
		console.error(e);
	}
}

export async function removePhoto(id: string) {
	await api.removePhoto(id);
	photos = photos.filter((p) => p.id !== id);
}
