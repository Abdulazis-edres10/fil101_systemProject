-- LAYAG database schema. Run once in Supabase: SQL Editor → New query → paste → Run.

create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  role text not null default 'user' check (role in ('user', 'admin')),
  status text not null default 'active' check (status in ('active', 'suspended')),
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.vocab    (id text primary key, data jsonb not null, created_at timestamptz not null default now());
create table if not exists public.culture  (id text primary key, data jsonb not null, created_at timestamptz not null default now());
create table if not exists public.history  (id text primary key, data jsonb not null, created_at timestamptz not null default now());
create table if not exists public.timeline (id text primary key, data jsonb not null, created_at timestamptz not null default now());

create table if not exists public.contributions (
  id text primary key,
  user_id uuid references public.profiles on delete set null,
  status text not null default 'Pending',
  data jsonb not null,
  created_at timestamptz not null default now()
);

-- Helpers --------------------------------------------------------------------
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'admin' and status = 'active');
$$;

create or replace function public.user_count() returns integer
language sql stable security definer set search_path = public as $$
  select count(*)::int from profiles;
$$;
grant execute on function public.user_count() to anon, authenticated;

-- New sign-ups get a profile automatically.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, data) values (new.id, jsonb_build_object(
    'name', coalesce(new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)),
    'email', lower(new.email),
    'affiliation', coalesce(new.raw_user_meta_data->>'affiliation', ''),
    'bio', '', 'avatar', '',
    'createdAt', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
  ));
  return new;
end;
$$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Only admins may change anyone's role or status. Direct database sessions
-- (SQL Editor) have no auth.uid() and are allowed.
create or replace function public.guard_profile_role() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null
     and (new.role is distinct from old.role or new.status is distinct from old.status)
     and not is_admin() then
    raise exception 'Only administrators can change roles or account status.';
  end if;
  return new;
end;
$$;
drop trigger if exists guard_profile_role on public.profiles;
create trigger guard_profile_role before update on public.profiles
  for each row execute function public.guard_profile_role();

-- Table access for the browser client (rows are still filtered by RLS below).
grant usage on schema public to anon, authenticated;
grant select on public.vocab, public.culture, public.history, public.timeline to anon, authenticated;
grant insert, update, delete on public.vocab, public.culture, public.history, public.timeline to authenticated;
grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.contributions to authenticated;

-- Row Level Security ---------------------------------------------------------
alter table public.profiles      enable row level security;
alter table public.vocab         enable row level security;
alter table public.culture       enable row level security;
alter table public.history       enable row level security;
alter table public.timeline      enable row level security;
alter table public.contributions enable row level security;

drop policy if exists "profiles read" on public.profiles;
create policy "profiles read" on public.profiles for select
  using (id = auth.uid() or public.is_admin());
drop policy if exists "profiles update" on public.profiles;
create policy "profiles update" on public.profiles for update
  using (id = auth.uid() or public.is_admin());

do $$
declare t text;
begin
  foreach t in array array['vocab', 'culture', 'history', 'timeline'] loop
    execute format('drop policy if exists "%1$s read" on public.%1$I', t);
    execute format('create policy "%1$s read" on public.%1$I for select using (true)', t);
    execute format('drop policy if exists "%1$s admin write" on public.%1$I', t);
    execute format('create policy "%1$s admin write" on public.%1$I for all using (public.is_admin()) with check (public.is_admin())', t);
  end loop;
end $$;

drop policy if exists "contrib read" on public.contributions;
create policy "contrib read" on public.contributions for select
  using (user_id = auth.uid() or public.is_admin());
drop policy if exists "contrib insert" on public.contributions;
create policy "contrib insert" on public.contributions for insert
  with check (user_id = auth.uid() and status = 'Pending');
drop policy if exists "contrib withdraw" on public.contributions;
create policy "contrib withdraw" on public.contributions for delete
  using ((user_id = auth.uid() and status = 'Pending') or public.is_admin());
-- Public bucket for uploaded pictures; rows store only the public URL.
insert into storage.buckets (id, name, public) values ('images', 'images', true)
  on conflict (id) do update set public = true;
drop policy if exists "images upload" on storage.objects;
create policy "images upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'images');

drop policy if exists "contrib admin update" on public.contributions;
create policy "contrib admin update" on public.contributions for update
  using (public.is_admin()) with check (public.is_admin());
