<script lang="ts">
	import Clock from './Clock.svelte';
	import CalendarAgenda from './CalendarAgenda.svelte';
	import ShoppingList from './ShoppingList.svelte';
	import { startSlideshow } from '$lib/state/mode.svelte';
	import { photosStore } from '$lib/state/photos.svelte';
</script>

<!-- Landscape 1280×800 layout: header clock, then calendar + shopping side by side. -->
<div class="flex h-full w-full flex-col gap-4 p-6">
	<header class="flex items-center justify-between">
		<Clock />
		<button
			onclick={startSlideshow}
			disabled={photosStore.count === 0}
			class="flex items-center gap-2 rounded-xl bg-white/10 px-4 py-3 text-slate-200 disabled:opacity-40"
		>
			<span class="icon-[mdi--image-multiple] text-2xl text-amber-300"></span>
			Slideshow
			{#if photosStore.count > 0}
				<span class="text-sm text-slate-400">({photosStore.count})</span>
			{/if}
		</button>
	</header>

	<div class="grid min-h-0 flex-1 grid-cols-2 gap-4">
		<div class="min-h-0 rounded-2xl bg-white/5 p-5">
			<CalendarAgenda />
		</div>
		<div class="min-h-0 rounded-2xl bg-white/5 p-5">
			<ShoppingList />
		</div>
	</div>
</div>
