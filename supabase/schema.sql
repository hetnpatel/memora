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

-- Study buddies: share your streak with friends who add your code (and you add theirs).
create table if not exists public.profiles (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  handle text not null check (char_length(handle) between 1 and 40),
  code text not null unique,
  streak integer not null default 0,
  studied_on date,
  updated_at timestamptz not null default now()
);
create table if not exists public.buddies (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  buddy_id uuid not null references auth.users on delete cascade,
  primary key (user_id, buddy_id)
);
alter table public.profiles enable row level security;
alter table public.buddies enable row level security;

-- True when you and `other` have each added the other's code.
create or replace function public.is_mutual_buddy(other uuid) returns boolean
language sql security definer stable set search_path = public as $$
  select exists (select 1 from buddies a join buddies b on a.user_id = b.buddy_id and a.buddy_id = b.user_id
                 where a.user_id = (select auth.uid()) and a.buddy_id = other)
$$;
-- Adds a buddy by code without exposing anyone else's profile.
create or replace function public.add_buddy(friend_code text) returns boolean
language plpgsql security definer set search_path = public as $$
declare friend uuid;
begin
  select user_id into friend from profiles where code = upper(trim(friend_code)) and user_id <> (select auth.uid());
  if friend is null then return false; end if;
  insert into buddies (user_id, buddy_id) values ((select auth.uid()), friend) on conflict do nothing;
  return true;
end $$;

create policy "own profile" on public.profiles for all
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "mutual buddies can read" on public.profiles for select using (public.is_mutual_buddy(user_id));
create policy "own buddy list" on public.buddies for all
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Only signed-in people may call the helper functions.
revoke execute on function public.is_mutual_buddy(uuid) from public, anon;
revoke execute on function public.add_buddy(text) from public, anon;
grant execute on function public.is_mutual_buddy(uuid) to authenticated;
grant execute on function public.add_buddy(text) to authenticated;
create index if not exists buddies_buddy on public.buddies (buddy_id);

-- Hardening (2026-12-18): reject malformed data; no anonymous table access.
alter table public.revlog
  add constraint revlog_card_key_len check (char_length(card_key) between 1 and 200),
  add constraint revlog_ms_range check (ms between 0 and 3600000),
  add constraint revlog_ts_range check (ts between 946684800000 and 4102444800000),
  add constraint revlog_source_ok check (source in ('app', 'anki'));
alter table public.profiles
  add constraint profiles_code_format check (code ~ '^[A-Z0-9]{4,12}$'),
  add constraint profiles_streak_range check (streak between 0 and 100000);
alter table public.buddies add constraint buddies_not_self check (user_id <> buddy_id);
revoke all on public.revlog, public.profiles, public.buddies from anon;
