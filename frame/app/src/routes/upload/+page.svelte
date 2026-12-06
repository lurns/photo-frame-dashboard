<script lang="ts">
	import { onMount } from 'svelte';
	import { api } from '#lib/api.js';
	import { resizeImage } from '#lib/upload.js';
	import { loadPhotos, photosStore, removePhoto } from '#lib/state/photos.svelte.js';

	type Row = { name: string; status: 'pending' | 'uploading' | 'done' | 'error'; error?: string };
	let rows = $state<Row[]>([]);
	let caption = $state('');

	onMount(() => loadPhotos(true));

	async function onFiles(e: Event) {
		const input = e.target as HTMLInputElement;
		const files = Array.from(input.files ?? []);
		input.value = '';

		for (const file of files) {
			const row: Row = { name: file.name, status: 'pending' };
			rows = [row, ...rows];
			try {
				row.status = 'uploading';
				rows = rows;
				const resized = await resizeImage(file);
				const { uploadUrl, key } = await api.presignPhoto('image/jpeg');
				const put = await fetch(uploadUrl, {
					method: 'PUT',
					headers: { 'content-type': 'image/jpeg' },
					body: resized
				});
				if (!put.ok) throw new Error(`S3 PUT ${put.status}`);
				await api.recordPhoto(key, caption.trim() || null);
				row.status = 'done';
				rows = rows;
			} catch (err) {
				row.status = 'error';
				row.error = (err as Error).message;
				rows = rows;
			}
		}
		caption = '';
		await loadPhotos(true);
	}
</script>

<svelte:head><title>Add photos</title></svelte:head>

<main class="mx-auto flex max-w-xl flex-col gap-5 p-5">
	<h1 class="text-2xl font-semibold">Add photos to the frame</h1>

	<label class="flex flex-col gap-1">
		<span class="text-sm text-slate-400">Caption (optional, applied to this batch)</span>
		<input
			type="text"
			bind:value={caption}
			class="rounded-lg border-0 bg-white/10 px-3 py-2 text-slate-100"
		/>
	</label>

	<label
		class="grid cursor-pointer place-items-center gap-2 rounded-2xl border-2 border-dashed border-slate-600 p-8 text-center"
	>
		<span class="icon-[mdi--cloud-upload-outline] text-5xl text-sky-400"></span>
		<span class="text-slate-300">Tap to choose photos</span>
		<input type="file" accept="image/*" multiple class="hidden" onchange={onFiles} />
	</label>

	{#if rows.length}
		<ul class="flex flex-col gap-1">
			{#each rows as r (r.name + r.status)}
				<li class="flex items-center justify-between rounded-lg bg-white/5 px-3 py-2 text-sm">
					<span class="truncate">{r.name}</span>
					<span
						class={r.status === 'done'
							? 'text-emerald-400'
							: r.status === 'error'
								? 'text-rose-400'
								: 'text-slate-400'}
					>
						{r.status}{#if r.error}&nbsp;· {r.error}{/if}
					</span>
				</li>
			{/each}
		</ul>
	{/if}

	<section>
		<h2 class="mb-2 text-lg font-medium">On the frame ({photosStore.count})</h2>
		<div class="grid grid-cols-3 gap-2">
			{#each photosStore.photos as p (p.id)}
				<div class="group relative aspect-square overflow-hidden rounded-lg bg-black">
					<img src={p.url} alt={p.caption ?? ''} class="h-full w-full object-cover" />
					<button
						onclick={() => removePhoto(p.id)}
						class="absolute right-1 top-1 grid size-7 place-items-center rounded-full bg-black/60 text-white"
						aria-label="Remove photo"
					>
						<span class="icon-[mdi--trash-can-outline]"></span>
					</button>
				</div>
			{/each}
		</div>
	</section>
</main>
