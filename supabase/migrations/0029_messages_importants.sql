-- « Messages importants » : ma liste à moi, la même sur tous mes téléphones. Personne d'autre ne la voit.
create table public.starred_messages (
  user_id uuid not null references public.profiles(id) on delete cascade,
  message_id uuid not null references public.messages(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, message_id));
create index starred_messages_message on public.starred_messages (message_id);
alter table public.starred_messages enable row level security;
revoke all on public.starred_messages from anon, authenticated;
grant select on public.starred_messages to authenticated;
create policy mine on public.starred_messages for select to authenticated using (user_id = auth.uid());
create policy mfa on public.starred_messages as restrictive for all to authenticated using ((select vx.mfa_ok())) with check ((select vx.mfa_ok()));

create function public.star_message(m uuid, starred boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  if starred then
    insert into public.starred_messages (user_id, message_id)
    select auth.uid(), x.id from public.messages x where x.id = m and x.deleted_at is null and vx.is_member(x.conversation_id)
    on conflict do nothing;
  else
    delete from public.starred_messages s where s.user_id = auth.uid() and s.message_id = m;
  end if;
end $$;
revoke execute on function public.star_message(uuid, boolean) from public, anon;
grant execute on function public.star_message(uuid, boolean) to authenticated;
