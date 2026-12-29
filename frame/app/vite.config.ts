import tailwindcss from '@tailwindcss/vite';
import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv, type Plugin } from 'vite';

const WEATHER_MODULE = fileURLToPath(
	new URL('../supabase/functions/frame-api/weather.ts', import.meta.url)
);

// Dev server only: answers /dev-api/weather with the same code the Edge Function
// runs, using TOMORROW_WEATHER_KEY + WEATHER_LOCATION from .env. They have no VITE_
// prefix, so they stay on the server and never reach the bundle.
function devWeather(): Plugin {
	return {
		name: 'dev-weather',
		apply: 'serve',
		configureServer(server) {
			const vars = loadEnv(server.config.mode, server.config.envDir || server.config.root, '');
			server.middlewares.use('/dev-api/weather', async (_req, res) => {
				res.setHeader('content-type', 'application/json');
				try {
					const { getWeather } = await server.ssrLoadModule(WEATHER_MODULE);
					res.end(JSON.stringify(await getWeather((k: string) => vars[k] ?? '')));
				} catch (e) {
					res.statusCode = 500;
					res.end(JSON.stringify({ error: (e as Error).message }));
				}
			});
		}
	};
}

export default defineConfig({
	plugins: [
		devWeather(),
		tailwindcss(),
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			// Static SPA build for an S3 + CloudFront host; fallback enables client-side routing.
			adapter: adapter({
				pages: 'build',
				assets: 'build',
				fallback: 'index.html'
			})
		})
	],
	build: {
		// The frame runs Chromium 106 (WebView 106). Pin the target so we never ship
		// syntax the kiosk can't parse.
		target: 'chrome106'
	}
});
