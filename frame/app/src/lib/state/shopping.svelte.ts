import { api } from '#lib/api.js';
import type { ShoppingItem } from '#lib/types.js';

let items = $state<ShoppingItem[]>([]);
let loaded = $state(false);
let error = $state<string | null>(null);

export const shoppingStore = {
	get items() {
		return items;
	},
	get loaded() {
		return loaded;
	},
	get error() {
		return error;
	},
	get openCount() {
		return items.filter((i) => !i.done).length;
	}
};

export async function loadShopping(force = false) {
	if (loaded && !force) return;
	try {
		items = await api.listShopping();
		loaded = true;
		error = null;
	} catch (e) {
		error = (e as Error).message;
		console.error(e);
	}
}

export async function addItem(name: string, quantity = 1) {
	const trimmed = name.trim();
	if (!trimmed) return;
	const created = await api.addShopping(trimmed, quantity);
	items = [created, ...items];
}

export async function toggleItem(id: string) {
	const item = items.find((i) => i.id === id);
	if (!item) return;
	const updated = await api.updateShopping(id, { done: !item.done });
	const idx = items.findIndex((i) => i.id === id);
	if (idx !== -1) items[idx] = updated;
}

export async function removeItem(id: string) {
	await api.removeShopping(id);
	items = items.filter((i) => i.id !== id);
}
