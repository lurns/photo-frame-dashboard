import { api } from '$lib/api';
import type { Photo } from '$lib/types';

let photos = $state<Photo[]>([]);
let loaded = $state(false);
let error = $state<string | null>(null);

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

export async function loadPhotos(force = false) {
	if (loaded && !force) return;
	try {
		// Each photo arrives with a short-lived presigned `url`. Re-fetching
		// (on the poll interval) re-mints URLs before they expire.
		photos = await api.listPhotos();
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
