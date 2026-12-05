// Copies the Twemoji SVG assets into static/twemoji/svg so they deploy with the app
// and are served first-party from our own CloudFront (no third-party emoji CDN).
// Runs before `vite build`. The destination is gitignored — it's regenerated here
// from node_modules, so the 3700+ SVGs never bloat the repo.
import { cpSync, mkdirSync, rmSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const src = resolve(here, '../node_modules/@twemoji/svg');
const dest = resolve(here, '../static/twemoji/svg');

rmSync(dest, { recursive: true, force: true });
mkdirSync(dest, { recursive: true });
// Copy only the .svg files (skip the package's LICENSE/package.json/etc).
cpSync(src, dest, {
	recursive: true,
	filter: (s) => s === src || s.endsWith('.svg')
});

const n = readdirSync(dest).filter((f) => f.endsWith('.svg')).length;
console.log(`copy-emoji: ${n} twemoji svgs -> static/twemoji/svg`);
