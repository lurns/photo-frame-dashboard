<script lang="ts">
	import { calendarStore } from '#lib/state/calendar.svelte.js';
	import { emojify } from '#lib/emoji.js';
	import type { CalendarEvent } from '#lib/types.js';

	function dayLabel(ev: CalendarEvent): string {
		const d = new Date(ev.start);
		const today = new Date();
		const tomorrow = new Date();
		tomorrow.setDate(today.getDate() + 1);
		const same = (a: Date, b: Date) => a.toDateString() === b.toDateString();
		if (same(d, today)) return 'Today';
		if (same(d, tomorrow)) return 'Tomorrow';
		return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
	}

	function timeLabel(ev: CalendarEvent): string {
		if (ev.allDay) return 'All day';
		return new Date(ev.start).toLocaleTimeString(undefined, {
			hour: 'numeric',
			minute: '2-digit'
		});
	}
</script>

<section class="flex h-full flex-col">
	<h2 class="mb-3 flex items-center gap-2 text-lg font-semibold text-slate-200">
		<span class="icon-[mdi--calendar-month] text-2xl text-sky-400"></span>
		Upcoming
	</h2>

	{#if !calendarStore.loaded}
		<p class="text-slate-500">Loading…</p>
	{:else if calendarStore.error}
		<p class="text-rose-400">Calendar unavailable</p>
	{:else if calendarStore.events.length === 0}
		<p class="text-slate-500">Nothing scheduled.</p>
	{:else}
		<ul class="flex flex-col gap-2 overflow-y-auto pr-1">
			{#each calendarStore.events as ev (ev.id)}
				<li class="rounded-lg bg-white/5 px-3 py-2">
					<div class="flex items-baseline justify-between gap-3">
						<span class="truncate font-medium text-slate-100">{@html emojify(ev.title)}</span>
						<span class="shrink-0 text-sm text-sky-300">{dayLabel(ev)}</span>
					</div>
					<div class="text-sm text-slate-400">
						{timeLabel(ev)}{#if ev.location}&nbsp;· {@html emojify(ev.location)}{/if}
					</div>
				</li>
			{/each}
		</ul>
	{/if}
</section>
