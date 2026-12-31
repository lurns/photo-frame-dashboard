<script lang="ts">
	import BrightnessSettings from '#lib/components/BrightnessSettings.svelte';
	import { wake } from '#lib/state/mode.svelte.js';
	import { refreshAll, refreshStore } from '#lib/state/refresh.svelte.js';

	// Rough "time ago" for the last manual refresh. Recomputes whenever
	// refreshStore.lastRefreshed changes (i.e. after a refresh completes).
	function relative(ts: number | null): string {
		if (!ts) return 'not yet this session';
		const s = Math.round((Date.now() - ts) / 1000);
		if (s < 10) return 'just now';
		if (s < 60) return `${s}s ago`;
		const m = Math.round(s / 60);
		if (m < 60) return `${m}m ago`;
		return `${Math.round(m / 60)}h ago`;
	}
</script>

<div class="flex h-full w-full flex-col gap-6 p-6">
	<header class="flex items-center justify-between">
		<h1 class="flex items-center gap-2 text-2xl font-semibold text-slate-100">
			<span class="icon-[mdi--cog] text-3xl text-slate-300"></span>
			Settings
		</h1>
		<button
			onclick={wake}
			class="rounded-xl bg-white/10 px-5 py-3 font-medium text-slate-200 hover:bg-white/15"
		>
			Done
		</button>
	</header>

	<div class="grid min-h-0 flex-1 content-start gap-4 overflow-y-auto">
		<!-- Data -->
		<section class="rounded-2xl bg-white/5 p-5">
			<h2 class="mb-1 text-lg font-semibold text-slate-200">Data</h2>
			<p class="mb-4 text-sm text-slate-400">
				Calendar (5 min), shopping (30s), weather (15 min), and photos (30 min) refresh on their own.
				Refresh now to pull the latest immediately.
			</p>
			<div class="flex flex-wrap items-center gap-4">
				<button
					onclick={refreshAll}
					disabled={refreshStore.refreshing}
					class="flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 font-medium text-slate-900 disabled:opacity-50"
				>
					<span
						class="icon-[mdi--refresh] text-2xl {refreshStore.refreshing ? 'animate-spin' : ''}"
					></span>
					{refreshStore.refreshing ? 'Refreshing…' : 'Refresh all'}
				</button>
				<span class="text-sm text-slate-500">
					Last refreshed {relative(refreshStore.lastRefreshed)}
				</span>
			</div>
		</section>

		<BrightnessSettings />

		<!-- Future settings land here as their own <section> cards. -->
		<section
			class="rounded-2xl border border-dashed border-white/10 p-5 text-sm text-slate-500"
		>
			More settings coming soon.
		</section>
	</div>
</div>
