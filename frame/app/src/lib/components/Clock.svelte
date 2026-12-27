<script lang="ts">
	// A self-updating clock. `big` renders the screensaver size.
	import { TIMEZONE } from '#lib/config.js';

	let { big = false }: { big?: boolean } = $props();

	let now = $state(new Date());

	$effect(() => {
		const id = setInterval(() => (now = new Date()), 1000);
		return () => clearInterval(id);
	});

	// Pin to the frame's timezone so the clock is right even when the device's
	// OS clock is set to the wrong zone.
	const time = $derived(
		now.toLocaleTimeString(undefined, { timeZone: TIMEZONE, hour: 'numeric', minute: '2-digit' })
	);
	const date = $derived(
		now.toLocaleDateString(undefined, {
			timeZone: TIMEZONE,
			weekday: 'long',
			month: 'long',
			day: 'numeric'
		})
	);
</script>

<div class="flex flex-col items-center justify-center text-center">
	<div class={big ? 'text-[9rem] leading-none font-light tabular-nums' : 'text-6xl font-light tabular-nums'}>
		{time}
	</div>
	<div class={big ? 'mt-4 text-3xl text-slate-300' : 'mt-1 text-xl text-slate-400'}>
		{date}
	</div>
</div>
