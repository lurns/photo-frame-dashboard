// frame-api — the single gated backend door for the photo-frame dashboard.
//
// Auth: the frame sends `Authorization: Bearer <supabase access token>` from its
// logged-in session. We verify it is a valid user here, then use the service_role
// key (bypasses RLS) and server-only secrets (Google OAuth, S3) that NEVER reach
// the frame.
//
// Deploy: supabase functions deploy frame-api --no-verify-jwt
//   (We validate the session ourselves below, and --no-verify-jwt keeps CORS
//    preflight working for the browser.)
// Secrets: supabase secrets set \
//   ALLOWED_USER_EMAIL=<frame user email> \
//   GOOGLE_SERVICE_ACCOUNT_KEY='<the whole service-account JSON key file>' \
//   GOOGLE_CALENDAR_ID=<your calendar id, e.g. you@gmail.com> \
//   S3_REGION=... S3_BUCKET=... S3_ACCESS_KEY_ID=... S3_SECRET_ACCESS_KEY=... \
//   TOMORROW_WEATHER_KEY=<tomorrow.io api key> WEATHER_LOCATION='<city state>' \
//   ALLOWED_ORIGIN=<dashboard origin>
//   (SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are injected automatically.)
//
// Google Calendar auth: a service account (no token expiry). Share your calendar
// read-only with the service account's client_email, then it reads via a signed
// JWT bearer assertion. GOOGLE_CALENDAR_ID must be your calendar's id (your Gmail
// address for your primary calendar) — a service account has no "primary" of its own.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { AwsClient } from 'https://esm.sh/aws4fetch@1.0.20';
import { getWeather } from './weather.ts';

const env = (k: string) => Deno.env.get(k) ?? '';

// Origins allowed to call this API from a browser. Comma-separated; `*` allows any.
// A CORS allow-origin header carries a single origin, so we echo the caller's Origin
// when it's allowed — that's how the deployed frame and a local dev server can both
// be permitted at once. localhost/127.0.0.1 origins are always allowed for local dev
// (a real site can't forge a localhost Origin, and a valid session is still required).
const ALLOWED_ORIGINS = (env('ALLOWED_ORIGIN') || '*')
	.split(',')
	.map((o) => o.trim())
	.filter(Boolean);
const ALLOWED_USER_EMAIL = env('ALLOWED_USER_EMAIL');

// Table names (keep in sync with supabase/migrations/0001_frame_tables.sql).
const SHOPPING_TABLE = 'frame_shopping_list';
const PHOTOS_TABLE = 'frame_photos';

const supabase = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), {
	auth: { persistSession: false }
});

function isLocalhost(origin: string): boolean {
	try {
		const h = new URL(origin).hostname;
		return h === 'localhost' || h === '127.0.0.1' || h === '[::1]';
	} catch {
		return false;
	}
}

// Per-request CORS headers: a single allow-origin, chosen for the caller.
function corsHeaders(req: Request): Record<string, string> {
	const origin = req.headers.get('origin') ?? '';
	const allowAll = ALLOWED_ORIGINS.includes('*');
	const allowed = allowAll || ALLOWED_ORIGINS.includes(origin) || isLocalhost(origin);
	// Echo the caller's Origin when allowed; otherwise a configured origin, which
	// the browser will reject (the intended block for an unknown origin).
	const allow = allowAll ? '*' : allowed ? origin : (ALLOWED_ORIGINS[0] ?? '*');
	return {
		'access-control-allow-origin': allow,
		'access-control-allow-methods': 'GET,POST,PATCH,DELETE,OPTIONS',
		'access-control-allow-headers': 'authorization, content-type',
		vary: 'Origin'
	};
}

function json(body: unknown, status = 200): Response {
	return new Response(status === 204 ? null : JSON.stringify(body), {
		status,
		headers: { 'content-type': 'application/json' }
	});
}
function fail(status: number, message: string): Response {
	return json({ error: message }, status);
}

// --- Google Calendar (service-account JWT bearer; no token expiry) ---
function b64url(data: Uint8Array | string): string {
	const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
	let bin = '';
	for (const b of bytes) bin += String.fromCharCode(b);
	return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

// PEM (PKCS#8 "BEGIN PRIVATE KEY") -> DER bytes for SubtleCrypto.
function pemToDer(pem: string): Uint8Array {
	const body = pem
		.replace(/-----BEGIN [^-]+-----/, '')
		.replace(/-----END [^-]+-----/, '')
		.replace(/\s+/g, '');
	const bin = atob(body);
	const der = new Uint8Array(bin.length);
	for (let i = 0; i < bin.length; i++) der[i] = bin.charCodeAt(i);
	return der;
}

// Cache the access token across invocations of a warm instance.
let cachedToken: { token: string; exp: number } | null = null;

async function googleAccessToken(): Promise<string> {
	const now = Math.floor(Date.now() / 1000);
	if (cachedToken && cachedToken.exp - 60 > now) return cachedToken.token;

	const sa = JSON.parse(env('GOOGLE_SERVICE_ACCOUNT_KEY'));
	const header = { alg: 'RS256', typ: 'JWT' };
	const claims = {
		iss: sa.client_email,
		scope: 'https://www.googleapis.com/auth/calendar.readonly',
		aud: 'https://oauth2.googleapis.com/token',
		iat: now,
		exp: now + 3600
	};
	const signingInput = `${b64url(JSON.stringify(header))}.${b64url(JSON.stringify(claims))}`;
	const key = await crypto.subtle.importKey(
		'pkcs8',
		pemToDer(sa.private_key),
		{ name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
		false,
		['sign']
	);
	const sig = new Uint8Array(
		await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(signingInput))
	);
	const jwt = `${signingInput}.${b64url(sig)}`;

	const res = await fetch('https://oauth2.googleapis.com/token', {
		method: 'POST',
		headers: { 'content-type': 'application/x-www-form-urlencoded' },
		body: new URLSearchParams({
			grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
			assertion: jwt
		})
	});
	if (!res.ok) throw new Error(`google token ${res.status} ${await res.text()}`);
	const data = await res.json();
	cachedToken = { token: data.access_token as string, exp: now + (data.expires_in ?? 3600) };
	return cachedToken.token;
}

async function listCalendar(): Promise<unknown[]> {
	const token = await googleAccessToken();
	const calId = encodeURIComponent(env('GOOGLE_CALENDAR_ID') || 'primary');
	const params = new URLSearchParams({
		timeMin: new Date().toISOString(),
		singleEvents: 'true',
		orderBy: 'startTime',
		maxResults: '12'
	});
	const res = await fetch(
		`https://www.googleapis.com/calendar/v3/calendars/${calId}/events?${params}`,
		{ headers: { authorization: `Bearer ${token}` } }
	);
	if (!res.ok) throw new Error(`google calendar ${res.status} ${await res.text()}`);
	const data = await res.json();
	// deno-lint-ignore no-explicit-any
	return (data.items ?? []).map((e: any) => ({
		id: e.id,
		title: e.summary ?? '(no title)',
		start: e.start?.dateTime ?? e.start?.date,
		end: e.end?.dateTime ?? e.end?.date ?? null,
		allDay: !e.start?.dateTime,
		location: e.location ?? null
	}));
}

// --- S3 presign (private bucket; only the logged-in frame gets URLs) ---
function s3Client(): AwsClient {
	return new AwsClient({
		accessKeyId: env('S3_ACCESS_KEY_ID'),
		secretAccessKey: env('S3_SECRET_ACCESS_KEY'),
		region: env('S3_REGION'),
		service: 's3'
	});
}
function s3Url(key: string): string {
	return `https://${env('S3_BUCKET')}.s3.${env('S3_REGION')}.amazonaws.com/${key}`;
}
async function presignPut(contentType: string): Promise<{ uploadUrl: string; key: string }> {
	const key = `photos/${crypto.randomUUID()}.jpg`;
	const signed = await s3Client().sign(
		new Request(s3Url(key), { method: 'PUT', headers: { 'content-type': contentType } }),
		{ aws: { signQuery: true } }
	);
	return { uploadUrl: signed.url, key };
}
async function presignGet(key: string): Promise<string> {
	const signed = await s3Client().sign(new Request(s3Url(key), { method: 'GET' }), {
		aws: { signQuery: true }
	});
	return signed.url;
}
// deno-lint-ignore no-explicit-any
async function withPhotoUrl(row: any) {
	return { ...row, url: await presignGet(row.key) };
}

async function handle(req: Request): Promise<Response> {
	// Validate the Supabase session: must be a real logged-in user (not anon).
	const auth = req.headers.get('authorization') ?? '';
	const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
	if (!token) return fail(401, 'unauthorized');
	const { data: userData, error: userErr } = await supabase.auth.getUser(token);
	const user = userData?.user;
	if (userErr || !user) return fail(401, 'unauthorized');
	if (ALLOWED_USER_EMAIL && user.email?.toLowerCase() !== ALLOWED_USER_EMAIL.toLowerCase()) {
		return fail(403, 'forbidden');
	}

	// Normalize the sub-path (works locally and when mounted at /functions/v1/frame-api).
	const url = new URL(req.url);
	let path = url.pathname.replace(/^\/functions\/v1/, '').replace(/^\/frame-api/, '');
	if (path === '') path = '/';
	const seg = path.split('/').filter(Boolean); // e.g. ['shopping','<id>']

	try {
		// ---------- /shopping ----------
		if (seg[0] === 'shopping') {
			// ----- /shopping/sync : Apple Reminders -> frame -----
			// The Shortcut POSTs a full snapshot of the Reminders list. We upsert
			// each item by apple_id (one frame row per reminder) and reconcile
			// deletions. Rows added on the frame itself (apple_id NULL) are untouched.
			// The frame -> Reminders direction is handled by /apple-outbox + /apple-ack
			// below (a "push" Shortcut), so a complete two-way sync runs push-then-pull.
			if (req.method === 'POST' && seg[1] === 'sync' && seg.length === 2) {
				const body = await req.json();
				const now = new Date().toISOString();
				const incoming = Array.isArray(body.items) ? body.items : [];

				// Normalize. apple_id = the reminder's id if the Shortcut sends one,
				// else the normalized name (reminders in a grocery list are ~unique
				// by name, and Shortcuts doesn't reliably expose a stable id).
				// deno-lint-ignore no-explicit-any
				const items = incoming
					.map((r: any) => {
						const name = String(r.name ?? '').trim().slice(0, 200);
						const apple_id = (String(r.apple_id ?? '').trim() || name.toLowerCase()).slice(0, 200);
						// `done` may arrive as a real boolean, a number (1/0), or a string
						// ("1"/"0", "true"/"false", "yes") depending on how the Shortcut
						// serializes the reminder's "Is Completed" value — accept them all.
						const done = /^(1|true|yes)$/i.test(String(r.done ?? '').trim());
						return {
							apple_id,
							name,
							done,
							quantity: Math.max(1, parseInt(r.quantity ?? 1, 10) || 1)
						};
					})
					.filter((r: { name: string; apple_id: string }) => r.name && r.apple_id);

				// Upsert by apple_id; Apple is the source of truth for these rows.
				// apple_done = done baselines the check state we just read, so a later
				// outbox doesn't mistake a Reminders-side change for a frame-side one.
				if (items.length) {
					const rows = items.map((r) => ({ ...r, apple_synced_at: now, apple_done: r.done }));
					const { error } = await supabase
						.from(SHOPPING_TABLE)
						.upsert(rows, { onConflict: 'apple_id' });
					if (error) throw error;
				}

				// Reconcile deletions: drop Apple-origin rows whose reminder is gone.
				// Guarded by items.length so a failed/empty read never wipes the list.
				// Delete by internal id (uuid) to avoid building a filter from
				// untrusted apple_id strings.
				let removed = 0;
				if (items.length) {
					const { data: existing, error: exErr } = await supabase
						.from(SHOPPING_TABLE)
						.select('id, apple_id')
						.not('apple_id', 'is', null);
					if (exErr) throw exErr;
					const keep = new Set(items.map((r) => r.apple_id));
					const staleIds = (existing ?? [])
						.filter((row: { apple_id: string | null }) => !keep.has(row.apple_id as string))
						.map((row: { id: string }) => row.id);
					if (staleIds.length) {
						const { error } = await supabase.from(SHOPPING_TABLE).delete().in('id', staleIds);
						if (error) throw error;
						removed = staleIds.length;
					}
				}

				return json({ upserted: items.length, removed });
			}

			// ----- /shopping/apple-outbox : frame -> Reminders work list -----
			// What a "push" Shortcut does in Reminders this run:
			//   add     — items created on the frame, not yet in Reminders (apple_id NULL)
			//   setDone — items whose check state changed on the frame (done <> apple_done):
			//             the Shortcut sets each matching reminder's Completed = done.
			// Both are acked (below) so they aren't offered again. PostgREST can't compare
			// two columns, so setDone is filtered here in JS over the synced rows.
			if (req.method === 'GET' && seg[1] === 'apple-outbox' && seg.length === 2) {
				const { data: add, error: addErr } = await supabase
					.from(SHOPPING_TABLE)
					.select('id, name')
					.is('apple_id', null)
					.order('created_at', { ascending: true });
				if (addErr) throw addErr;
				const { data: synced, error: sErr } = await supabase
					.from(SHOPPING_TABLE)
					.select('id, name, done, apple_done')
					.not('apple_id', 'is', null)
					.order('created_at', { ascending: true });
				if (sErr) throw sErr;
				// deno-lint-ignore no-explicit-any
				const setDone = (synced ?? [])
					.filter((r: any) => !!r.done !== !!r.apple_done)
					.map((r: any) => ({
						id: r.id,
						name: r.name,
						// Normalized key for matching the Apple reminder by name without
						// being tripped up by case or whitespace (the reminder's own name
						// may carry stray spaces that the trimmed DB name lost). The
						// Shortcut normalizes each reminder's name the same way (lowercase,
						// all whitespace removed) and compares with "is".
						match_key: String(r.name ?? '').toLowerCase().replace(/\s+/g, ''),
						done: !!r.done,
					}));
				return json({ add: add ?? [], setDone });
			}

			// ----- /shopping/apple-ack : record what the push did in Reminders -----
			// added:  rows the Shortcut created in Reminders. Stamp apple_id = lower(name)
			//         (the identity the pull uses) so the row becomes a normal two-way row.
			//         The reminder was created uncompleted, so baseline apple_done = false.
			//         If that apple_id already exists (name was already in Reminders), drop
			//         this frame duplicate instead — keeping apple_id unique.
			// synced: rows whose Completed the Shortcut just set to match the frame. Move
			//         the baseline up (apple_done = done) so they aren't offered again.
			if (req.method === 'POST' && seg[1] === 'apple-ack' && seg.length === 2) {
				const body = await req.json();
				// deno-lint-ignore no-explicit-any
				const toIds = (v: unknown): string[] =>
					Array.isArray(v) ? v.map((x: any) => String(x).trim()).filter(Boolean) : [];
				const added = toIds(body.added);
				const synced = toIds(body.synced);
				const now = new Date().toISOString();
				let acked = 0;
				let merged = 0;
				let marked = 0;
				if (added.length) {
					const { data: rows, error: selErr } = await supabase
						.from(SHOPPING_TABLE)
						.select('id, name')
						.in('id', added);
					if (selErr) throw selErr;
					for (const row of rows ?? []) {
						const apple_id = String(row.name ?? '').trim().toLowerCase().slice(0, 200);
						if (!apple_id) continue;
						const { data: dupe, error: dErr } = await supabase
							.from(SHOPPING_TABLE)
							.select('id')
							.eq('apple_id', apple_id)
							.neq('id', row.id)
							.limit(1);
						if (dErr) throw dErr;
						if (dupe && dupe.length) {
							const { error } = await supabase.from(SHOPPING_TABLE).delete().eq('id', row.id);
							if (error) throw error;
							merged++;
						} else {
							const { error } = await supabase
								.from(SHOPPING_TABLE)
								.update({ apple_id, apple_synced_at: now, apple_done: false })
								.eq('id', row.id);
							if (error) throw error;
							acked++;
						}
					}
				}
				if (synced.length) {
					const { data: rows, error: selErr } = await supabase
						.from(SHOPPING_TABLE)
						.select('id, done')
						.in('id', synced);
					if (selErr) throw selErr;
					for (const row of rows ?? []) {
						const { error } = await supabase
							.from(SHOPPING_TABLE)
							.update({ apple_done: !!row.done, apple_synced_at: now })
							.eq('id', row.id);
						if (error) throw error;
						marked++;
					}
				}
				return json({ acked, merged, marked });
			}

			if (req.method === 'GET' && seg.length === 1) {
				const { data, error } = await supabase
					.from(SHOPPING_TABLE)
					.select('*')
					.order('created_at', { ascending: false });
				if (error) throw error;
				return json(data);
			}
			if (req.method === 'POST' && seg.length === 1) {
				const body = await req.json();
				const name = String(body.name ?? '').trim();
				const quantity = Math.max(1, parseInt(body.quantity ?? 1, 10) || 1);
				if (!name) return fail(400, 'name required');
				const { data, error } = await supabase
					.from(SHOPPING_TABLE)
					.insert({ name, quantity })
					.select()
					.single();
				if (error) throw error;
				return json(data, 201);
			}
			if (req.method === 'PATCH' && seg.length === 2) {
				const body = await req.json();
				const changes: Record<string, unknown> = {};
				if ('done' in body) changes.done = !!body.done;
				if ('name' in body) changes.name = String(body.name).trim();
				if ('quantity' in body) changes.quantity = Math.max(1, parseInt(body.quantity, 10) || 1);
				const { data, error } = await supabase
					.from(SHOPPING_TABLE)
					.update(changes)
					.eq('id', seg[1])
					.select()
					.single();
				if (error) throw error;
				return json(data);
			}
			if (req.method === 'DELETE' && seg.length === 2) {
				const { error } = await supabase
					.from(SHOPPING_TABLE)
					.delete()
					.eq('id', seg[1]);
				if (error) throw error;
				return json(null, 204);
			}
		}

		// ---------- /weather ----------
		if (seg[0] === 'weather' && req.method === 'GET' && seg.length === 1) {
			return json(await getWeather(env));
		}

		// ---------- /calendar ----------
		if (seg[0] === 'calendar' && req.method === 'GET' && seg.length === 1) {
			return json(await listCalendar());
		}

		// ---------- /photos ----------
		if (seg[0] === 'photos') {
			if (req.method === 'GET' && seg.length === 1) {
				const { data, error } = await supabase
					.from(PHOTOS_TABLE)
					.select('*')
					.order('created_at', { ascending: false });
				if (error) throw error;
				return json(await Promise.all((data ?? []).map(withPhotoUrl)));
			}
			if (req.method === 'POST' && seg[1] === 'presign') {
				const body = await req.json();
				return json(await presignPut(String(body.contentType ?? 'image/jpeg')));
			}
			if (req.method === 'POST' && seg.length === 1) {
				const body = await req.json();
				const key = String(body.key ?? '').trim();
				if (!key) return fail(400, 'key required');
				const { data, error } = await supabase
					.from(PHOTOS_TABLE)
					.insert({ key, caption: body.caption ?? null })
					.select()
					.single();
				if (error) throw error;
				return json(await withPhotoUrl(data), 201);
			}
			if (req.method === 'DELETE' && seg.length === 2) {
				// Removes the DB row only. Deleting the S3 object is a Phase-2 nicety;
				// orphaned objects are cheap and unreferenced.
				const { error } = await supabase.from(PHOTOS_TABLE).delete().eq('id', seg[1]);
				if (error) throw error;
				return json(null, 204);
			}
		}

		return fail(404, 'not found');
	} catch (e) {
		console.error(e);
		return fail(500, (e as Error).message);
	}
}

Deno.serve(async (req) => {
	const cors = corsHeaders(req);
	if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
	const res = await handle(req);
	// Attach CORS to every response (success and error) so the browser can read it.
	for (const [k, v] of Object.entries(cors)) res.headers.set(k, v);
	return res;
});
