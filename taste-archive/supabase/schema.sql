-- ============================================================
-- 취향 아카이브 (Taste Archive) — Supabase Postgres Schema
-- Single unified `items` table across book/film/music/fashion/furniture
-- with Row Level Security (public reads `confirmed` only) and
-- Agent Import Contract (dedup via source + external_id, default `candidate`).
-- ============================================================

create table if not exists public.items (
  id              bigint generated always as identity primary key,
  category        text not null check (category in ('book', 'film', 'music', 'fashion', 'furniture')),
  title           text not null,
  creator         text not null default '',
  year            smallint check (year is null or (year >= 1000 and year <= 2100)),
  status          text not null default 'reference' check (status in ('owned', 'experienced', 'wish', 'reference')),
  why             text not null default '',
  tags            text[] not null default '{}',
  image_url       text not null default '',
  front_image_url text,
  back_image_url  text,
  form            text,

  -- Agent import contract
  state           text not null default 'candidate' check (state in ('candidate', 'confirmed', 'archived')),
  source          text not null default '',
  source_url      text,
  external_id     text,
  imported_by     text,
  metadata        jsonb not null default '{}'::jsonb,

  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

-- Automatic updated_at maintenance (SECURITY INVOKER, explicit search_path)
create or replace function public.set_items_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_items_updated_at on public.items;
create trigger trg_items_updated_at
  before update on public.items
  for each row
  execute function public.set_items_updated_at();

-- Indexes (Supabase Postgres best practices)
-- 1. Partial unique index for agent import deduplication (source + external_id)
create unique index if not exists items_source_external_id_uidx
  on public.items (source, external_id)
  where external_id is not null and source <> '';

-- 2. Partial index for fast public shelf queries (confirmed items only)
create index if not exists items_confirmed_cat_created_idx
  on public.items (category, created_at)
  where state = 'confirmed';

-- 3. Partial index for candidate review queue
create index if not exists items_candidate_created_idx
  on public.items (created_at desc)
  where state = 'candidate';

-- 4. GIN index for cross-category tag search
create index if not exists items_tags_gin_idx
  on public.items using gin (tags);

-- ============================================================
-- Row Level Security & Least-Privilege Grants
-- ============================================================
alter table public.items enable row level security;

-- Explicit minimal grants (Data API exposure + no DELETE for agents/public)
revoke all on public.items from public, anon, authenticated;
grant usage on schema public to anon, authenticated;
grant select on public.items to anon;
grant select, insert, update on public.items to authenticated;

-- Public & authenticated read: ONLY JUNHEE-confirmed items are displayed
drop policy if exists "items_public_read_confirmed" on public.items;
create policy "items_public_read_confirmed"
  on public.items
  for select
  to anon, authenticated
  using (state = 'confirmed');
