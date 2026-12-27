-- Phase 2: Apple Reminders sync (one-way Reminders -> frame to start).
--
-- Map each frame_shopping_list row to the Apple reminder it came from, so the
-- Shortcut-based sync can dedup (upsert the same item in place) and reconcile
-- deletions. The key is supplied by the sync endpoint: the reminder's own id if
-- the Shortcut can provide one, else a normalized name.
--
-- apple_id is nullable: rows added on the frame itself stay apple_id = NULL and
-- are never touched by the sync. apple_synced_at (added in 0001) is stamped each
-- time a row is reconciled from Apple.

alter table public.frame_shopping_list
	add column if not exists apple_id text;

-- UNIQUE on a nullable column: Postgres treats NULLs as distinct, so any number
-- of frame-native rows (apple_id NULL) are allowed, while each Apple reminder
-- maps to at most one row. This index backs the sync endpoint's upsert.
create unique index if not exists frame_shopping_list_apple_id_key
	on public.frame_shopping_list (apple_id);
