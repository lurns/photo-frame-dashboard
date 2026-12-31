# Frame dashboard

My own dashboard for the jailbroken AEEZO photo frame (Allwinner A33, Android 6,
WebView 106). Self-contained — it doesn't touch the upstream `dashboard/` folder.

## Architecture

```
┌─────────────┐  loads shell   ┌──────────────────────────┐
│   Frame     │ ─────────────▶ │ CloudFront + S3 (private) │  static SvelteKit SPA
│ (WebView    │   (login wall) └──────────────────────────┘  (no secret in the bundle)
│  kiosk)     │
│             │  session JWT   ┌──────────────────────────┐  service_role (bypasses RLS)
│   logs in   │ ─────────────▶ │ Supabase Edge Function    │ ─┬─▶ Postgres (frame_* tables)
│   once      │                │   "frame-api"             │  ├─▶ Google Calendar (read-only)
└─────────────┘                └──────────────────────────┘  └─▶ S3 presign (photo put/get)
       photos fetched via short-lived presigned S3 URLs (private bucket)
```

### Why this is private
- The shell is public but holds **no secret** — only the Supabase anon (publishable)
  key and a login wall. A random visitor gets the login screen and nothing else.
- All data sits behind a real **Supabase Auth** session. The frame logs in **once**;
  the session persists in the WebView's localStorage and auto-refreshes across reboots.
- The Edge Function verifies the session JWT (and that it's the frame user), then uses
  `service_role` — so **no RLS policies to write**, and the real secrets (Google, S3)
  never reach the frame.
- Photos live in a **private** S3 bucket, served only via short-lived presigned URLs the
  function mints for the logged-in frame. Nothing is publicly fetchable.

### Modes
- **Dashboard** (default): clock, weather (now, high/low, feels like, next of
  8 AM / Noon / 8 PM), calendar agenda, shopping list.
- **Screensaver**: big clock, auto-entered after 60s idle on the dashboard.
- **Slideshow**: photos, auto-advance every 60s, single-finger swipe for prev/next, tap to exit.
  **Sticky** — while in the slideshow the screensaver never takes over.

## One-time setup (needs your accounts; run in order)

```bash
brew install terraform awscli supabase/tap/supabase
aws configure   # your AWS keys — set them yourself
```

> This toolchain (Vite 8 / Rolldown) needs **Node ≥20.19**. An `.nvmrc` pins Node 24;
> run `nvm use` in `app/` before `npm` commands.

### 1. AWS infra (Terraform)

```bash
cd frame/infra
cp terraform.tfvars.example terraform.tfvars
terraform init
terraform apply
```

Outputs: `cloudfront_url`, `shell_bucket`, `cloudfront_distribution_id`, `photos_bucket`,
`s3_region`, `presign_access_key_id`, and `terraform output -raw presign_secret_access_key`.

### 2. Supabase (auth user + migrations + function)

```bash
cd frame/supabase
supabase link --project-ref <your-existing-project-ref>
supabase db push                                   # applies 0001_frame_tables.sql
supabase functions deploy frame-api --no-verify-jwt
```

Create the dedicated frame user (Supabase dashboard → Authentication → Add user, with a
strong password), then set the function secrets:

Run this from `frame/supabase`. The S3 values are pulled straight from Terraform via
command substitution — do **not** paste the access key as a literal, because some
terminals mask anything that looks like an AWS key (`AKIA…`) and would store the mask
instead of the real value:

```bash
supabase secrets set \
  ALLOWED_USER_EMAIL=<frame user email> \
  GOOGLE_SERVICE_ACCOUNT_KEY="$(cat /path/to/service-account.json)" \
  GOOGLE_CALENDAR_ID=<your calendar id, e.g. you@gmail.com> \
  TOMORROW_WEATHER_KEY=<tomorrow.io api key> \
  WEATHER_LOCATION="<city state>" \
  S3_REGION=<s3_region> S3_BUCKET=<photos_bucket> \
  S3_ACCESS_KEY_ID="$(terraform -chdir=../infra output -raw presign_access_key_id)" \
  S3_SECRET_ACCESS_KEY="$(terraform -chdir=../infra output -raw presign_secret_access_key)" \
  ALLOWED_ORIGIN=<cloudfront_url>
```

> **Google Calendar** uses a **service account** (no token expiry, no consent screen):
> create a service account in Google Cloud, enable the **Google Calendar API**, download its
> JSON key, and share your calendar **read-only** with the service account's `client_email`.
> Set `GOOGLE_CALENDAR_ID` to your calendar's id (your Gmail address for the primary calendar;
> a service account has no "primary" of its own).
> **Holidays** come from Google's public US holiday calendar and need no sharing. For another
> country, set `GOOGLE_HOLIDAY_CALENDAR_ID` (Google Calendar → that calendar's settings →
> Integrate calendar → Calendar ID). Holidays show up to 30 days ahead.
> Google's **Birthdays** calendar can't be shared, so the frame can't show those.

### 3. Build + deploy the front end

First-time setup:

```bash
cd frame/app
nvm use
cp .env.example .env     # fill in the three values below
npm install
```

Then every deploy is one command (builds, uploads with Cache-Control, invalidates):

```bash
frame/deploy.sh          # --dry-run to preview, --no-build to skip the build
```

It reads the bucket + distribution id from Terraform outputs, long-caches the
hashed assets and Twemoji, and serves `index.html` as `no-cache` so the frame
picks up a new deploy on its next reload — no WebView cache-clear needed. Under
the hood that is a two-pass `s3 sync` plus `aws cloudfront create-invalidation`.

`.env` values:
- `VITE_API_BASE_URL`     = `https://<project-ref>.supabase.co/functions/v1/frame-api`
- `VITE_SUPABASE_URL`     = `https://<project-ref>.supabase.co`
- `VITE_SUPABASE_ANON_KEY`= your project's anon/publishable key

For weather under `npm run dev`, also set `TOMORROW_WEATHER_KEY` and `WEATHER_LOCATION` in
`.env`. The dev server calls tomorrow.io itself, so the function doesn't need deploying first.
The deployed frame uses the Supabase secrets from step 2, not `.env`.

### 4. Point the frame at it, then sign in once

```bash
cd /Users/lurns/dev/photo-frame-dashboard
scripts/set-kiosk-url.sh <cloudfront_url>
```

On the frame, sign in with the frame user once — the session persists across reboots.
Add photos from your phone at `<cloudfront_url>/upload` (sign in there once too).

## Security notes
- Rotate access by changing the frame user's password (or disabling the user) — that
  instantly locks out the frame; sign in again to restore. No static tokens anywhere.
- Buckets are private. The shell is read by CloudFront via OAC; photos are read only via
  presigned URLs minted for the logged-in session.
- Secrets live only in the Edge Function and Terraform state (gitignored). Never commit them.
- Deploys stay one command (`s3 sync` + invalidate) because the shell carries no secret.

## Apple Reminders sync

### Shopping list ⇄ Apple (shipped, two-way)
The frame's shopping list stays in step with an Apple Reminders list (e.g. **Groceries**)
**both ways**, driven by iOS Shortcuts:
- **Reminders → frame** (pull): a Shortcut snapshots the list and POSTs it to `frame-api`
  `/shopping/sync`, which reconciles it into `frame_shopping_list`.
- **Frame → Reminders** (push): `/shopping/apple-outbox` hands the Shortcut frame-side
  adds and check-offs; `/shopping/apple-ack` records what it did.

One `Sync Groceries` Shortcut runs push-then-pull. Migrations `0002_apple_sync.sql`
(`apple_id`) and `0003_apple_done.sql` (`apple_done`) back it. Chose Shortcuts over
iCloud CalDAV: it uses the real Reminders app (reliable, keeps grocery categories) and
needs no stored iCloud password. Setup, Shortcut recipes, and known limitations:
[docs/apple-reminders-sync.md](docs/apple-reminders-sync.md).

### Other lists → frame (TBD, one-way read-only)
Displaying other Reminders lists (to-dos, etc.) on the frame is **not built yet**. Planned
as a one-way, read-only fetch in its own list-aware store (a `frame_reminders` table keyed
by `(list, apple_id)` + a `/reminders/sync` endpoint), never written back — separate from
the interactive shopping list above. See the end of
[docs/apple-reminders-sync.md](docs/apple-reminders-sync.md).
