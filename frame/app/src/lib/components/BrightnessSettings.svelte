<script lang="ts">
	import { onMount } from 'svelte';
	import { MIN_LEVEL, MAX_LEVEL, getBrightness, setAuto, setLevel } from '#lib/brightness.js';

	// Hidden until the helper answers, so other browsers never see dead controls.
	let available = $state(false);
	let auto = $state(true);
	let level = $state(MAX_LEVEL);
	let busy = $state(false);
	let failed = $state(false);

	const percent = $derived(Math.round((level / MAX_LEVEL) * 100));

	async function load() {
		const now = await getBrightness();
		level = Math.max(MIN_LEVEL, now.level);
		auto = now.auto;
		available = true;
	}

	onMount(() => {
		load().catch(() => {});
	});

	async function apply(change: () => Promise<void>) {
		if (busy) return;
		busy = true;
		failed = false;
		try {
			await change();
			await load();
		} catch {
			failed = true;
		}
		busy = false;
	}
</script>

{#if available}
	<section class="rounded-2xl bg-white/5 p-5">
		<h2 class="mb-1 text-lg font-semibold text-slate-200">Brightness</h2>
		<p class="mb-4 text-sm text-slate-400">
			Auto follows the light in the room. Moving the slider switches to a fixed level.
		</p>
		<div class="flex items-center gap-5">
			<span class="icon-[mdi--brightness-5] shrink-0 text-2xl text-slate-400"></span>
			<input
				type="range"
				aria-label="Brightness"
				min={MIN_LEVEL}
				max={MAX_LEVEL}
				bind:value={level}
				onchange={() => apply(() => setLevel(level))}
				disabled={busy}
				class="h-12 min-w-0 flex-1 accent-emerald-500 disabled:opacity-50"
			/>
			<span class="w-14 text-right text-slate-200 tabular-nums">{percent}%</span>
			<button
				onclick={() => apply(setAuto)}
				disabled={busy || auto}
				aria-pressed={auto}
				class="rounded-xl px-5 py-3 font-medium {auto
					? 'bg-emerald-500 text-slate-900'
					: 'bg-white/10 text-slate-200 hover:bg-white/15'}"
			>
				Auto
			</button>
		</div>
		{#if failed}
			<p class="mt-3 text-sm text-rose-400">Couldn't change the brightness. Try again.</p>
		{/if}
	</section>
{/if}
