<script lang="ts">
	import { shoppingStore, addItem, toggleItem, removeItem } from '#lib/state/shopping.svelte.js';
	import { emojify } from '#lib/emoji.js';

	let draft = $state('');
	let busy = $state(false);

	async function submit(e: Event) {
		e.preventDefault();
		if (!draft.trim() || busy) return;
		busy = true;
		try {
			await addItem(draft);
			draft = '';
		} catch (err) {
			console.error(err);
		} finally {
			busy = false;
		}
	}
</script>

<section class="flex h-full flex-col">
	<h2 class="mb-3 flex items-center gap-2 text-lg font-semibold text-slate-200">
		<span class="icon-[mdi--cart-outline] text-2xl text-emerald-400"></span>
		Shopping
		{#if shoppingStore.openCount > 0}
			<span class="ml-auto rounded-full bg-emerald-500/20 px-2 py-0.5 text-sm text-emerald-300">
				{shoppingStore.openCount}
			</span>
		{/if}
	</h2>

	<form onsubmit={submit} class="mb-3 flex gap-2">
		<!-- Tapping this input brings up the frame's on-screen keyboard. -->
		<input
			type="text"
			bind:value={draft}
			placeholder="Add an item…"
			enterkeyhint="done"
			autocomplete="off"
			autocapitalize="sentences"
			class="flex-1 rounded-lg border-0 bg-white/10 px-3 py-2 text-slate-100 placeholder-slate-500 focus:ring-2 focus:ring-emerald-400"
		/>
		<button
			type="submit"
			disabled={busy || !draft.trim()}
			class="rounded-lg bg-emerald-500 px-4 py-2 font-medium text-slate-900 disabled:opacity-40"
		>
			Add
		</button>
	</form>

	{#if shoppingStore.error}
		<p class="mb-2 text-sm text-rose-400">Couldn't reach the list.</p>
	{/if}

	<ul class="flex flex-col gap-1 overflow-y-auto pr-1">
		{#each shoppingStore.items as item (item.id)}
			<li class="flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-white/5">
				<button
					onclick={() => toggleItem(item.id)}
					class="grid size-7 place-items-center rounded-md border border-slate-600"
					aria-label="Toggle done"
				>
					{#if item.done}
						<span class="icon-[mdi--check] text-lg text-emerald-400"></span>
					{/if}
				</button>
				<span class="flex-1 {item.done ? 'text-slate-500 line-through' : 'text-slate-100'}">
					{@html emojify(item.name)}{#if item.quantity > 1}&nbsp;×{item.quantity}{/if}
				</span>
				<button
					onclick={() => removeItem(item.id)}
					class="text-slate-500 hover:text-rose-400"
					aria-label="Remove"
				>
					<span class="icon-[mdi--close] text-xl"></span>
				</button>
			</li>
		{:else}
			<li class="text-slate-500">List is empty.</li>
		{/each}
	</ul>
</section>
