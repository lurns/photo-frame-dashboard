<script lang="ts">
	import { onMount } from 'svelte';
	import { CONFIG } from '#lib/config.js';
	import Dashboard from '#lib/components/Dashboard.svelte';
	import Screensaver from '#lib/components/Screensaver.svelte';
	import Slideshow from '#lib/components/Slideshow.svelte';
	import Settings from '#lib/components/Settings.svelte';
	import { modeStore, setMode, wake } from '#lib/state/mode.svelte.js';
	import { loadShopping } from '#lib/state/shopping.svelte.js';
	import { loadCalendar } from '#lib/state/calendar.svelte.js';
	import { loadPhotos } from '#lib/state/photos.svelte.js';
	import { loadWeather } from '#lib/state/weather.svelte.js';

	let lastActivity = $state(Date.now());

	function bump() {
		lastActivity = Date.now();
		// Only the screensaver wakes on a bare tap. The slideshow owns its own
		// gestures (swipe = next/prev, tap = exit), so we don't disturb it here.
		if (modeStore.current === 'screensaver') wake();
	}

	onMount(() => {
		// Initial load + polling.
		loadShopping();
		loadCalendar();
		loadPhotos();
		loadWeather();

		const shop = setInterval(() => loadShopping(true), CONFIG.shoppingPollMs);
		const cal = setInterval(() => loadCalendar(true), CONFIG.calendarPollMs);
		const pics = setInterval(() => loadPhotos(true), CONFIG.photosPollMs);
		const wx = setInterval(loadWeather, CONFIG.weatherPollMs);

		// Idle watcher: only the DASHBOARD falls back to the clock screensaver.
		// In slideshow mode we stay on photos (no screensaver takeover).
		const idle = setInterval(() => {
			if (modeStore.current !== 'dashboard') return;
			if (Date.now() - lastActivity >= CONFIG.idleToScreensaverMs) {
				setMode('screensaver');
			}
		}, 1000);

		return () => {
			clearInterval(shop);
			clearInterval(cal);
			clearInterval(pics);
			clearInterval(wx);
			clearInterval(idle);
		};
	});
</script>

<svelte:head><title>Frame</title></svelte:head>

<!-- Global activity listeners reset the idle timer and wake the dashboard. -->
<svelte:window onpointerdown={bump} onkeydown={bump} />

<main class="h-screen w-screen overflow-hidden">
	{#if modeStore.current === 'slideshow'}
		<Slideshow />
	{:else if modeStore.current === 'screensaver'}
		<Screensaver />
	{:else if modeStore.current === 'settings'}
		<Settings />
	{:else}
		<Dashboard />
	{/if}
</main>
