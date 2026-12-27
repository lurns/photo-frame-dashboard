# Apple Reminders sync

Keeps a chosen Apple Reminders list (e.g. **Groceries**) in step with the frame's
shopping list, **two-way**: changes in Apple Reminders flow to the frame (a *pull*,
documented under **How it works** / **Build the pull Shortcut**), and new items and
check-offs on the frame flow back to Reminders (a *push*, see **Two-way (shipped)**).
One tap of the **`Sync Groceries`** shortcut runs the push, then the pull.

## Why a Shortcut

Apple has no official cloud API for Reminders. An iOS **Shortcut** running on your
phone is the reliable path: it reads the real Reminders app (so grocery
auto-categorization keeps working) and needs no stored iCloud password. It posts a
snapshot of the list to the frame's backend, which reconciles it.

## How it works

```
iPhone Shortcut  ──(1) read list──▶  Reminders app
       │
       └──(2) POST snapshot──▶  frame-api /shopping/sync  ──▶  frame_shopping_list
```

The snapshot is the **whole** list each run. The server upserts each reminder (by
`apple_id`) and removes Apple-origin rows whose reminder is gone. Rows you add on
the frame itself are never touched by the sync.

## Backend: `POST /shopping/sync`

Auth is the same as every other endpoint — a Supabase session JWT in
`Authorization: Bearer <token>` for the frame user (`ALLOWED_USER_EMAIL`). No new
static secret.

Request body:

```json
{
  "items": [
    { "name": "Milk", "done": false, "quantity": 1 },
    { "name": "Eggs", "done": true }
  ]
}
```

- `name` (required), `done` (optional, default false), `quantity` (optional, default 1).
- `apple_id` (optional): if your Shortcut can supply a stable reminder id, send it;
  otherwise the server keys by the normalized name (fine for a grocery list).

Response: `{ "upserted": <n>, "removed": <n> }`.

Deletion reconcile is skipped when `items` is empty, so a failed/empty read never
wipes the list. (One current limit: clearing the *entire* Reminders list won't
auto-clear the last frame items — remove them on the frame if needed.)

## One-time setup

1. **Deploy the migration + function** (from `frame/`):
   ```bash
   supabase db push
   supabase functions deploy frame-api --no-verify-jwt
   ```
2. Pick the Reminders list to sync (this doc assumes **Groceries**).
3. Have these ready for the Shortcut (same values as `frame/app/.env`):
   - Supabase URL: `https://<project-ref>.supabase.co`
   - Supabase anon/publishable key
   - frame-api URL: `https://<project-ref>.supabase.co/functions/v1/frame-api`
   - The frame user's email + password.

## Build the pull Shortcut (iOS)

This is the *Reminders → frame* half. (The *frame → Reminders* push ships as a
separate `Push Groceries` shortcut — see **Two-way (shipped)**.) Create a new
Shortcut with these actions in order:

1. **Find Reminders** — Filter: *List* is *Groceries* **and** *Is Not Completed*.
   (Active items only — a completed Apple reminder is absent from the snapshot, so the
   server reconciles it off the frame; see **Known limitations**.)
2. **Repeat with Each** (over the reminders from step 1):
   1. **Dictionary**:
      - `name` → *Repeat Item* → *Name*
   2. **Add to Variable** → `ReminderItems`.
3. After the Repeat: **Dictionary**:
   - `items` → the `ReminderItems` variable.
4. **Get Contents of URL** — the login call:
   - URL: `https://<project-ref>.supabase.co/auth/v1/token?grant_type=password`
   - Method: **POST**
   - Headers: `apikey` = *your anon key*; `Content-Type` = `application/json`
   - Request Body: **JSON** → `email` = *frame email*, `password` = *frame password*
5. **Get Dictionary Value** → `access_token` from the step-4 result.
6. **Get Contents of URL** — the sync call:
   - URL: `https://<project-ref>.supabase.co/functions/v1/frame-api/shopping/sync`
   - Method: **POST**
   - Headers: `Authorization` = `Bearer ` + the `access_token` from step 5;
     `Content-Type` = `application/json`
   - Request Body: **JSON** → use the dictionary from step 3 (the one with `items`).
7. (Optional) **Show Result** of step 6 while testing — you should see
   `{"upserted": N, "removed": M}`.

Your email/password live only inside this Shortcut on your own device.

## Run it on a schedule

Shortcuts app → **Automation** → **＋** → **Time of Day** → **Run** `Sync Groceries`
→ turn **Run Immediately** on (so it doesn't prompt). Add it to the Home Screen or
Control Center to run on demand too.

**iOS has no "every N minutes" trigger** — a Time of Day automation fires once per
day. For frequent sync, create several duplicate automations at different times
(e.g. one every 30 min across your waking hours), each pointing at the one
`Sync Groceries`. See **Known limitations**.

**Locked-device gotcha (and the fix).** A Time of Day automation that fires while the
phone is locked can fail with *"the shortcut requires privacy permissions that cannot
be granted while your device is locked."* Reminders access is privacy-protected and
the grant can get into a stale state where iOS refuses it in the background. The fix
is to **reset the Reminders privacy permission** (Settings → Privacy & Security →
Reminders, toggle Shortcuts off/on — or reset permissions), then re-run the shortcut
once to re-grant. After that, Time of Day automations run reliably even while locked.
(A Mac `launchd` timer with `StartInterval` is an alternative for true intervals, but
it won't run while the Mac is asleep and isn't needed once the iPhone grant is fixed.)

The frame polls its shopping list every 30s, so synced changes appear on the frame
within about half a minute of a run — or instantly via the frame's **Refresh all**
button in Settings.

## Known limitations

Going two-way fixed the old "Apple always wins" conflict — a frame check-off now
pushes to Reminders instead of being overwritten — but it didn't make everything
clean. What's still true:

- **Completed items leave the frame.** The pull only sends *active* (not-completed)
  reminders and the server reconciles deletions, so checking an item off — in Apple,
  or on the frame (which pushes the completion to Apple) — drops it from the frame on
  the next sync. Intended for a shopping list, but the frame never shows a
  struck-through "done" grocery item.
- **Name matching had to be normalized.** Apple reminder names can carry whitespace
  the trimmed DB name lost, so an exact match on the raw name failed. The push matches
  on a normalized key (`match_key` = lowercase + whitespace-stripped); the Shortcut
  strips whitespace from each reminder name before comparing. This leans on Shortcuts'
  `is` being case-insensitive.
- **Shortcuts gotcha: a `Find`/`Filter Reminders` returns *empty* when nested inside
  a `Repeat` loop.** It must sit *above* the loop. This silently broke the check-off
  push until the filter was lifted out — the single biggest time-sink here.
- **Groceries-type list filter quirk.** `Find Reminders where Name is X` returns 0 on
  a Groceries-type list; filter by *List* and match the name inside a loop instead.
- **No real-time / no interval scheduling.** Sync only happens when a run fires, and
  Apple platforms make frequent automatic runs awkward (see **Run it on a schedule**).
- **Background Reminders permission can go stale.** A locked-phone automation may fail
  with a "cannot be granted while your device is locked" error until you reset the
  Reminders privacy permission once (see **Run it on a schedule** → locked-device fix).
- **Keyed by name** — renaming a reminder reads as remove-old + add-new.
- Grocery **categories** live only in Apple; the frame shows a flat list.
- **Clearing the *entire* Reminders list** won't auto-clear the last frame items (the
  reconcile is skipped on an empty read, as a guard) — remove them on the frame.

## Two-way (shipped)

The *frame → Reminders* push ships as a separate **`Push Groceries`** shortcut plus
two endpoints (it did **not** reuse the `/shopping/sync` response as originally
sketched):

- `GET /shopping/apple-outbox` returns the work list:
  - `add` — rows created on the frame (`apple_id` IS NULL), to create in Reminders.
  - `setDone` — rows whose check state changed on the frame (`done <> apple_done`),
    each with `{ id, name, match_key, done }` for matching the reminder by name.
- `POST /shopping/apple-ack` records what the push did: it stamps `apple_id` on the
  items created in Reminders (and drops a frame-side duplicate if that name already
  exists), and moves the `apple_done` baseline up for the items whose completion was
  just set — so neither is offered again.

`Push Groceries` creates the `add` items in Reminders, finds the Shopping List once
(above the loop), sets `Is Completed` on each `setDone` match, then acks. The
**`Sync Groceries`** wrapper runs `Push Groceries`, then the pull shortcut — push
before pull, so a frame-side change reaches Apple before the pull snapshots it back.

## Other Reminders lists (read-only, planned)

Beyond groceries, the frame will also **display** other Reminders lists (to-dos,
etc.) — pulled the same Shortcut way, but **never written back**. These belong in
their own list-aware store, not `frame_shopping_list` (which is interactive and
headed for two-way). Plan: a `frame_reminders` table keyed by `(list, apple_id)`,
a `/reminders/sync` endpoint that reconciles **per list**, and a read-only panel on
the dashboard. This is a parallel, simpler path (no two-way logic) that leaves the
grocery sync above unchanged.
