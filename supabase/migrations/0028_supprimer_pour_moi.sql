-- « Supprimer pour moi » : le message disparaît chez moi seulement, sur tous mes téléphones. Les autres le gardent.
create table public.hidden_messages (
  user_id uuid not null references public.profiles(id) on delete cascade,
  message_id uuid not null references public.messages(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, message_id));
create index hidden_messages_message on public.hidden_messages (message_id);
alter table public.hidden_messages enable row level security;
revoke all on public.hidden_messages from anon, authenticated;
grant select on public.hidden_messages to authenticated;
create policy mine on public.hidden_messages for select to authenticated using (user_id = auth.uid());
create policy mfa on public.hidden_messages as restrictive for all to authenticated using ((select vx.mfa_ok())) with check ((select vx.mfa_ok()));

create function public.hide_message(m uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.hidden_messages (user_id, message_id)
  select auth.uid(), x.id from public.messages x where x.id = m and vx.is_member(x.conversation_id)
  on conflict do nothing;
end $$;
revoke execute on function public.hide_message(uuid) from public, anon;
grant execute on function public.hide_message(uuid) to authenticated;

alter policy member_read on public.messages using (vx.is_member(conversation_id) and (expires_at is null or expires_at > now())
  and not exists (select 1 from public.hidden_messages hm where hm.user_id = auth.uid() and hm.message_id = messages.id));

-- La liste d'accueil et les canaux ne montrent plus un message supprimé pour moi
create or replace function public.inbox() returns table (id uuid, type text, title text, avatar_path text, ttl_seconds int, last_message_at timestamptz, last_id uuid, last_body text, last_kind text, last_sender uuid, last_deleted boolean, last_state text, unread bigint, other_id uuid, member_count bigint, pinned_at timestamptz, archived_at timestamptz, muted_until timestamptz, cleared_at timestamptz, favorite boolean)
language sql stable security definer set search_path = '' as $$
  select v.id, v.type, v.title, v.avatar_path, v.ttl_seconds, v.last_message_at, l.id, l.body, l.kind, l.sender_id, l.deleted_at is not null,
    case when l.sender_id = auth.uid() then (select case when count(*) = 0 then 'sent' when bool_and(r.read_at is not null) then 'read' else 'delivered' end from public.message_receipts r where r.message_id = l.id) end,
    greatest((select count(*) from (select 1 from public.messages x where x.conversation_id = v.id and not exists (select 1 from public.hidden_messages hm where hm.user_id = auth.uid() and hm.message_id = x.id) and x.sender_id is distinct from auth.uid() and x.deleted_at is null and x.created_at > greatest(coalesce(s.last_read_at, m.joined_at - interval '1 second'), coalesce(s.cleared_at, '-infinity')) and (x.expires_at is null or x.expires_at > now()) limit 100) n), (coalesce(s.marked_unread, false))::int),
    case when v.type = 'direct' then (select o.user_id from public.conversation_members o where o.conversation_id = v.id and o.user_id <> auth.uid()) end,
    (select count(*) from public.conversation_members o where o.conversation_id = v.id),
    s.pinned_at, s.archived_at, s.muted_until, s.cleared_at, coalesce(s.favorite, false)
  from public.conversation_members m join public.conversations v on v.id = m.conversation_id
  left join public.conversation_state s on s.conversation_id = v.id and s.user_id = m.user_id
  left join lateral (select * from public.messages x where x.conversation_id = v.id and not exists (select 1 from public.hidden_messages hm where hm.user_id = auth.uid() and hm.message_id = x.id) and (x.expires_at is null or x.expires_at > now()) and x.created_at > coalesce(s.cleared_at, '-infinity') order by x.created_at desc limit 1) l on true
  where m.user_id = auth.uid() and v.type <> 'channel' and (l.id is not null or v.type = 'group' or s.pinned_at is not null)
  order by s.pinned_at desc nulls last, v.last_message_at desc limit 300 $$;

create or replace function public.my_channels() returns table (id uuid, conversation_id uuid, name text, description text, avatar_path text, category text, is_public boolean, owner_id uuid, members bigint, staff boolean, last_id uuid, last_body text, last_kind text, last_deleted boolean, last_at timestamptz, unread bigint, muted_until timestamptz, pinned_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select k.id, h.conversation_id, k.name, k.description, k.avatar_path, k.category, k.is_public, k.owner_id, (select count(*) from public.community_members x where x.community_id = k.id),
    vx.has_perm(k.id, 'announce', auth.uid()), l.id, l.body, l.kind, l.deleted_at is not null, coalesce(l.created_at, k.created_at),
    (select count(*) from (select 1 from public.messages x where x.conversation_id = h.conversation_id and not exists (select 1 from public.hidden_messages hm where hm.user_id = auth.uid() and hm.message_id = x.id) and x.sender_id is distinct from auth.uid() and x.deleted_at is null and x.created_at > coalesce(s.last_read_at, m.joined_at) limit 100) n),
    s.muted_until, s.pinned_at
  from public.community_members m join public.communities k on k.id = m.community_id and k.style = 'canal' join public.channels h on h.community_id = k.id
  left join public.conversation_state s on s.conversation_id = h.conversation_id and s.user_id = m.user_id
  left join lateral (select * from public.messages x where x.conversation_id = h.conversation_id and not exists (select 1 from public.hidden_messages hm where hm.user_id = auth.uid() and hm.message_id = x.id) order by x.created_at desc limit 1) l on true
  where m.user_id = auth.uid() and vx.is_active(auth.uid()) order by s.pinned_at desc nulls last, 15 desc limit 300 $$;
