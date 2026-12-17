-- Run once in the Supabase SQL editor (free tier).
create table if not exists public.revlog (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  id bigint not null,
  card_key text not null,
  rating smallint not null check (rating between 1 and 4),
  ts bigint not null,
  ms integer not null default 0,
  source text not null default 'app',
  seq bigint generated always as identity,
  primary key (user_id, id)
);
create index if not exists revlog_user_seq on public.revlog (user_id, seq);
alter table public.revlog enable row level security;
create policy "own rows" on public.revlog for all
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
