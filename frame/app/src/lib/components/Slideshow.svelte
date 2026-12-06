<script lang="ts">
	import { CONFIG } from '#lib/config.js';
	import { photosStore } from '#lib/state/photos.svelte.js';
	import { wake } from '#lib/state/mode.svelte.js';
	import { emojify } from '#lib/emoji.js';

	let index = $state(0);
	let pausedUntil = $state(0);
	// After a swipe, a touch device fires a synthesized click; suppress it so a
	// swipe never also triggers the click-to-exit below.
	let suppressClickUntil = 0;

	const photos = $derived(photosStore.photos);
	const current = $derived(photos[index] ?? null);
	const next = $derived(photos.length ? photos[(index + 1) % photos.length] : null);

	function go(delta: number) {
		if (!photos.length) return;
		index = (index + delta + photos.length) % photos.length;
	}

	function advance() {
		if (Date.now() < pausedUntil) return; // respect a recent manual swipe
		go(1);
	}

	// Auto-advance every minute. Sticky: the page keeps us in slideshow mode,
	// so this just cycles photos and never falls back to the screensaver.
	$effect(() => {
		const id = setInterval(advance, CONFIG.slideshowIntervalMs);
		return () => clearInterval(id);
	});

	// Keep the index valid if the photo set changes under us.
	$effect(() => {
		if (index >= photos.length) index = 0;
	});

	// --- Single-finger swipe (won't clash with the kiosk's two-finger nav gesture) ---
	let startX = 0;
	let startY = 0;
	let tracking = false;

	function onTouchStart(e: TouchEvent) {
		if (e.touches.length !== 1) return;
		tracking = true;
		startX = e.touches[0].clientX;
		startY = e.touches[0].clientY;
	}
	function onTouchEnd(e: TouchEvent) {
		if (!tracking) return;
		tracking = false;
		const t = e.changedTouches[0];
		const dx = t.clientX - startX;
		const dy = t.clientY - startY;
		if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy)) {
			// Horizontal swipe: change photo and pause auto-advance briefly.
			go(dx < 0 ? 1 : -1);
			pausedUntil = Date.now() + CONFIG.slideshowManualPauseMs;
			suppressClickUntil = Date.now() + 500; // ignore the swipe's synthesized click
		} else if (Math.abs(dx) < 12 && Math.abs(dy) < 12) {
			// A tap (not a swipe): leave the slideshow and return to the dashboard.
			wake();
		}
	}

	// --- Desktop fallbacks (mouse + keyboard). The frame uses touch; these don't
	// change that. Click/Escape exit to the dashboard; arrow keys change photo. ---
	function onClick() {
		if (Date.now() < suppressClickUntil) return; // don't exit right after a swipe
		wake();
	}

	function onKey(e: KeyboardEvent) {
		if (e.key === 'Escape') {
			wake();
		} else if (e.key === 'ArrowRight') {
			go(1);
			pausedUntil = Date.now() + CONFIG.slideshowManualPauseMs;
		} else if (e.key === 'ArrowLeft') {
			go(-1);
			pausedUntil = Date.now() + CONFIG.slideshowManualPauseMs;
		} else {
			return;
		}
		e.preventDefault();
	}
</script>

<svelte:window onkeydown={onKey} />

<!-- svelte-ignore a11y_click_events_have_key_events a11y_no_static_element_interactions -->
<div
	class="relative h-full w-full cursor-pointer overflow-hidden bg-black"
	ontouchstart={onTouchStart}
	ontouchend={onTouchEnd}
	onclick={onClick}
>
	{#if !photosStore.loaded}
		<div class="grid h-full place-items-center text-slate-500">Loading photos…</div>
	{:else if !current}
		<div class="grid h-full place-items-center text-slate-500">
			No photos yet — add some from the upload page.
		</div>
	{:else}
		{#key current.id}
			<img
				src={current.url}
				alt={current.caption ?? ''}
				class="absolute inset-0 h-full w-full animate-[fade_600ms_ease] object-cover"
			/>
		{/key}
		{#if current.caption}
			<div class="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/70 to-transparent p-6">
				<p class="text-xl text-white">{@html emojify(current.caption)}</p>
			</div>
		{/if}
		<!-- Preload the next image so the crossfade has no flash. -->
		{#if next}
			<img src={next.url} alt="" class="hidden" aria-hidden="true" />
		{/if}
	{/if}
</div>

<style>
	@keyframes fade {
		from {
			opacity: 0;
		}
		to {
			opacity: 1;
		}
	}
</style>
