<script lang="ts">
	import '../app.css';
	import { onMount } from 'svelte';
	import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
	import { supabase } from '#lib/supabase.js';

	let { children } = $props();

	let session = $state<Session | null>(null);
	let loading = $state(true);
	let email = $state('');
	let password = $state('');
	let authError = $state<string | null>(null);
	let busy = $state(false);

	onMount(() => {
		// Register the auth listener synchronously so onMount can return a working
		// cleanup; fetch the current session in parallel.
		supabase.auth.getSession().then(({ data }) => {
			session = data.session;
			loading = false;
		});
		const { data: sub } = supabase.auth.onAuthStateChange(
			(_e: AuthChangeEvent, s: Session | null) => (session = s)
		);
		return () => sub.subscription.unsubscribe();
	});

	async function login(e: Event) {
		e.preventDefault();
		if (busy) return;
		busy = true;
		authError = null;
		const { error } = await supabase.auth.signInWithPassword({ email, password });
		if (error) authError = error.message;
		busy = false;
	}
</script>

{#if loading}
	<div class="grid h-screen place-items-center text-slate-500">Loading…</div>
{:else if !session}
	<!-- Public visitors see only this wall. No data loads without a valid session. -->
	<div class="grid h-screen place-items-center p-6">
		<form onsubmit={login} class="flex w-full max-w-sm flex-col gap-3">
			<h1 class="mb-2 text-xl font-semibold text-slate-100">Frame sign in</h1>
			<input
				type="email"
				bind:value={email}
				placeholder="email"
				autocomplete="username"
				class="rounded-lg border-0 bg-white/10 px-3 py-2 text-slate-100 placeholder-slate-500"
			/>
			<input
				type="password"
				bind:value={password}
				placeholder="password"
				autocomplete="current-password"
				class="rounded-lg border-0 bg-white/10 px-3 py-2 text-slate-100 placeholder-slate-500"
			/>
			<button
				type="submit"
				disabled={busy}
				class="rounded-lg bg-emerald-500 px-4 py-2 font-medium text-slate-900 disabled:opacity-40"
			>
				{busy ? 'Signing in…' : 'Sign in'}
			</button>
			{#if authError}<p class="text-sm text-rose-400">{authError}</p>{/if}
		</form>
	</div>
{:else}
	{@render children()}
{/if}
