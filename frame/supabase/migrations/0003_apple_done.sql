-- Phase 2: two-way check-off sync (frame <-> Apple Reminders).
--
-- `done` is the frame's live checked state. `apple_done` records the check state
-- that Reminders last agreed to (the sync baseline). Comparing the two tells the
-- sync WHICH side changed since last run, so a check made on the frame and one
-- made in Reminders don't clobber each other:
--   done <> apple_done  -> the frame changed it; push the change to Reminders.
--   the pull sets both equal -> Reminders changed it; no push needed.
--
-- Backfilled to done so existing rows don't look "changed" on first sync.

alter table public.frame_shopping_list
	add column if not exists apple_done boolean not null default false;

update public.frame_shopping_list
	set apple_done = done
	where apple_done is distinct from done;
