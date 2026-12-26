-- Только первое подтверждение новой учётной записи.
create schema if not exists forma_internal;
revoke all on schema forma_internal from public, anon, authenticated;
create function forma_internal.enroll_confirmed_email()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and old.email_confirmed_at is not null then
    return new;
  end if;
  if new.email_confirmed_at is not null and new.email is not null
      and new.is_anonymous is false and new.deleted_at is null
      and new.raw_app_meta_data ->> 'provider' = 'email' then
    insert into public.forma_members (user_id) values (new.id)
      on conflict (user_id) do nothing;
  end if;
  return new;
end;
$$;
revoke all on function forma_internal.enroll_confirmed_email() from public, anon, authenticated;
create trigger forma_on_email_confirmed
after insert or update of email_confirmed_at on auth.users
for each row execute function forma_internal.enroll_confirmed_email();
