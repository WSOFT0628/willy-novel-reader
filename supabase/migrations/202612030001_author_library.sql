create schema if not exists private;

create or replace function private.is_willy_author()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from auth.identities
    where user_id = auth.uid()
      and provider = 'github'
      and provider_id = '100460329'
  );
$$;

revoke all on function private.is_willy_author() from public;
grant usage on schema private to authenticated;
grant execute on function private.is_willy_author() to authenticated;

create table public.author_libraries (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  books jsonb not null check (jsonb_typeof(books) = 'array'),
  revision uuid not null default gen_random_uuid(),
  updated_at timestamptz not null default now()
);

alter table public.author_libraries enable row level security;
revoke all on public.author_libraries from public, anon, authenticated;
grant select, insert on public.author_libraries to authenticated;
grant update (books, revision, updated_at) on public.author_libraries to authenticated;

create policy author_select on public.author_libraries for select to authenticated
using (owner_id = (select auth.uid()) and (select private.is_willy_author()));

create policy author_insert on public.author_libraries for insert to authenticated
with check (owner_id = (select auth.uid()) and (select private.is_willy_author()));

create policy author_update on public.author_libraries for update to authenticated
using (owner_id = (select auth.uid()) and (select private.is_willy_author()))
with check (owner_id = (select auth.uid()) and (select private.is_willy_author()));
