<script lang="ts">
	import { weatherStore } from '#lib/state/weather.svelte.js';
	import { emojify } from '#lib/emoji.js';
	import { CONFIG } from '#lib/config.js';
	import { isNight, nextTimes, weatherEmoji } from '#lib/weather.js';

	// Ticks so the times roll over (and stale data drops off) between fetches.
	let now = $state(new Date());

	$effect(() => {
		const id = setInterval(() => (now = new Date()), 60 * 1000);
		return () => clearInterval(id);
	});

	const weather = $derived.by(() => {
		const w = weatherStore.data;
		if (!w || now.getTime() - Date.parse(w.fetchedAt) > CONFIG.weatherStaleMs) return null;
		return w;
	});
	const times = $derived(weather ? nextTimes(weather.hours, now) : []);
	const deg = (n: number) => `${Math.round(n)}°`;
</script>

{#if weather}
	<section class="flex items-center gap-6" aria-label="Weather">
		<div class="flex items-center gap-3">
			<span class="text-5xl leading-none whitespace-nowrap">
				{@html emojify(weatherEmoji(weather.now.code, isNight(now)))}
			</span>
			<div>
				<div class="flex items-baseline gap-3">
					<span class="text-4xl font-light text-slate-100 tabular-nums">{deg(weather.now.temp)}</span>
					<span class="text-lg whitespace-nowrap tabular-nums">
						<span class="text-amber-300">↑{deg(weather.high)}</span>
						<span class="ml-1 text-sky-300">↓{deg(weather.low)}</span>
					</span>
				</div>
				<div class="text-sm whitespace-nowrap text-slate-400">
					Feels like {deg(weather.now.feelsLike)}
				</div>
			</div>
		</div>

		<ul class="flex gap-5 border-l border-white/10 pl-6">
			{#each times as t (t.label)}
				<li class="flex min-w-14 flex-col items-center gap-1">
					<span class="text-sm text-slate-400">{t.label}</span>
					<span class="text-2xl leading-none whitespace-nowrap">{@html emojify(t.emoji)}</span>
					<span class="text-lg leading-tight text-slate-100 tabular-nums">{deg(t.temp)}</span>
				</li>
			{/each}
		</ul>
	</section>
{:else if weatherStore.error}
	<p class="text-sm text-slate-500">Weather unavailable</p>
{/if}
