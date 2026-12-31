<script lang="ts">
	import { calendarStore } from '#lib/state/calendar.svelte.js';
	import { emojify } from '#lib/emoji.js';
	import { TIMEZONE } from '#lib/config.js';
	import { ymdInTz, addDaysYmd, localDateFromYmd } from '#lib/datetime.js';
	import type { CalendarEvent } from '#lib/types.js';

	// The event's calendar date (YYYY-MM-DD). All-day events already carry a bare
	// date from Google (e.g. "2026-12-08"); use it directly rather than letting
	// `new Date()` reinterpret it as UTC midnight and slip a day. Timed events
	// carry a full instant, resolved to the frame's timezone.
	function eventYmd(ev: CalendarEvent): string {
		if (ev.allDay) return ev.start.slice(0, 10);
		return ymdInTz(new Date(ev.start));
	}

	function dayLabel(ev: CalendarEvent): string {
		const todayYmd = ymdInTz(new Date());
		const y = eventYmd(ev);
		if (y === todayYmd) return 'Today';
		if (y === addDaysYmd(todayYmd, 1)) return 'Tomorrow';
		return localDateFromYmd(y).toLocaleDateString(undefined, {
			weekday: 'short',
			month: 'short',
			day: 'numeric'
		});
	}

	function timeLabel(ev: CalendarEvent): string {
		if (ev.kind === 'holiday') return 'Holiday';
		if (ev.allDay) return 'All day';
		return new Date(ev.start).toLocaleTimeString(undefined, {
			timeZone: TIMEZONE,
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
						<span class="truncate font-medium text-slate-100">
							{#if ev.kind === 'holiday'}
								<span class="icon-[mdi--party-popper] mr-1 align-text-bottom text-xl text-amber-300"
								></span>
							{/if}
							{@html emojify(ev.title)}
						</span>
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
