// Emoji rendering for the frame's ancient WebView.
//
// Android 6's system emoji font is frozen at ~2016, so newer emoji render as tofu.
// Twemoji swaps emoji characters for small flat SVG images served first-party from
// /twemoji/svg/*.svg (copied into static/ at build time). This makes emoji render
// identically regardless of the device's font age.
//
// Usage in markup: {@html emojify(text)} — the input is HTML-escaped first, so this
// is safe for calendar/shopping text from the backend; Twemoji only adds <img> tags.
import twemoji from '@twemoji/api';

// @twemoji/api's default export carries `.parse`.
const tw = (twemoji as unknown as { parse: typeof twemoji.parse }).parse
	? (twemoji as unknown as { parse: typeof twemoji.parse })
	: ((twemoji as unknown as { default: { parse: typeof twemoji.parse } }).default);

function escapeHtml(s: string): string {
	return s
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&#39;');
}

export function emojify(text: string | null | undefined): string {
	if (!text) return '';
	return tw.parse(escapeHtml(text), {
		base: '/twemoji/',
		folder: 'svg',
		ext: '.svg',
		className: 'emoji'
	});
}
