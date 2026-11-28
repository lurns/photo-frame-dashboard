<script lang="ts">
	import Clock from './Clock.svelte';
</script>

<!-- Idle screensaver: a big centered clock. Tap anywhere (handled by the page) to wake. -->
<div class="flex h-full w-full items-center justify-center bg-[#0b0f17]">
	<Clock big />
</div>
