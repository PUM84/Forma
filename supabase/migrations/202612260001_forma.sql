-- Выдача доступа только по приглашению администратора.
create table public.forma_members (
  user_id uuid primary key references auth.users(id) on delete cascade
);
create table public.forma_diaries (
  user_id uuid primary key references public.forma_members(user_id) on delete cascade,
  revision bigint not null default 1 check (revision > 0),
  payload jsonb not null check (jsonb_typeof(payload)='object' and octet_length(payload::text)<=3000000)
);
alter table public.forma_members enable row level security;
alter table public.forma_diaries enable row level security;
revoke all on public.forma_members,public.forma_diaries from public, anon, authenticated;
grant select on public.forma_members to authenticated;
grant select,insert,update(payload,revision) on public.forma_diaries to authenticated;
create policy read_own_membership on public.forma_members for select to authenticated
  using ((select auth.uid())=user_id);
create policy read_own_diary on public.forma_diaries for select to authenticated
  using ((select auth.uid())=user_id);
create policy insert_own_diary on public.forma_diaries for insert to authenticated
  with check ((select auth.uid())=user_id and revision=1 and exists(select 1 from public.forma_members where user_id=(select auth.uid())));
create policy update_own_diary on public.forma_diaries for update to authenticated
  using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
