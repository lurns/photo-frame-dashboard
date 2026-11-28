-- Phase 1 tables for the photo-frame dashboard.

create extension if not exists pgcrypto;

create table if not exists public.frame_shopping_list (
	id uuid primary key default gen_random_uuid(),
	name text not null check (length(name) between 1 and 200),
	quantity integer not null default 1 check (quantity >= 1),
	done boolean not null default false,
	-- Set once the item has been pushed to Apple Reminders (Phase 2). Null until then.
	apple_synced_at timestamptz,
	created_at timestamptz not null default now()
);

create table if not exists public.frame_photos (
	id uuid primary key default gen_random_uuid(),
	key text not null unique,
	caption text,
	created_at timestamptz not null default now()
);

create index if not exists frame_shopping_list_created_idx
	on public.frame_shopping_list (created_at desc);
create index if not exists frame_photos_created_idx
	on public.frame_photos (created_at desc);

-- RLS ON, with NO policies: these tables are reachable only through the
-- frame-api Edge Function, which uses the service_role key (bypasses RLS).
-- This keeps the anon/authenticated browser clients used by your other apps
-- from reading or writing the frame's data.
alter table public.frame_shopping_list enable row level security;
alter table public.frame_photos enable row level security;
