-- Vynex 9 : fichiers, sondages, messages épinglés et temporaires, accueil détaillé, temps réel privé, administration
alter table public.conversations add column ttl_seconds int check (ttl_seconds between 60 and 7776000);

-- Un fichier et son message sont enregistrés ensemble : le destinataire ne voit jamais l'un sans l'autre
create function public.send_file(p_id uuid, p_conversation uuid, p_kind text, p_path text, p_mime text, p_size bigint, p_name text default null, p_body text default '', p_width int default null, p_height int default null, p_duration real default null, p_reply uuid default null, p_ttl_seconds int default null)
returns public.messages language plpgsql security definer set search_path = '' as $$
declare m public.messages;
begin
  if p_kind not in ('image', 'video', 'voice', 'file') then raise exception 'type invalide' using errcode = '22023'; end if;
  if p_path not like p_conversation || '/' || auth.uid() || '/%' then raise exception 'fichier refusé' using errcode = '42501'; end if;
  m := public.send_message(p_id, p_conversation, p_body, p_kind, jsonb_build_object('path', p_path, 'mime', p_mime, 'size', p_size, 'name', p_name, 'w', p_width, 'h', p_height, 'duration', p_duration), p_reply, p_ttl_seconds);
  insert into public.attachments (message_id, path, mime, size, width, height, duration, name) values (m.id, p_path, p_mime, p_size, p_width, p_height, p_duration, left(p_name, 200)) on conflict (path) do nothing;
  return m;
end $$;

create table public.poll_votes (
  message_id uuid not null references public.messages on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  choice int not null check (choice between 0 and 9), primary key (message_id, user_id)
);
alter table public.poll_votes enable row level security;
create policy member_read on public.poll_votes for select to authenticated using (vx.can_read_message(message_id));
create function public.vote_poll(m uuid, p_choice int) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform vx.require_active();
  if not exists (select 1 from public.messages x where x.id = m and x.kind = 'poll' and x.deleted_at is null and vx.is_member(x.conversation_id) and p_choice >= 0 and p_choice < jsonb_array_length(x.payload -> 'options')) then raise exception 'vote impossible' using errcode = '42501'; end if;
  insert into public.poll_votes values (m, auth.uid(), p_choice) on conflict (message_id, user_id) do update set choice = excluded.choice;
end $$;

create function vx.can_manage(c uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.conversations v where v.id = c and vx.is_member(c) and case v.type when 'direct' then vx.can_post(c, auth.uid()) when 'group' then vx.is_conv_admin(c)
    else exists (select 1 from public.channels h where h.conversation_id = c and vx.has_perm(h.community_id, 'moderate')) end) $$;
create function public.pin_message(m uuid, pinned boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.messages set pinned_at = case when pinned then now() end where id = m and deleted_at is null and vx.can_manage(conversation_id);
  if not found then raise exception 'action refusée' using errcode = '42501'; end if;
end $$;
create function public.set_ttl(c uuid, seconds int) returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.conversations set ttl_seconds = seconds where id = c and type <> 'channel' and vx.can_manage(id);
  if not found then raise exception 'action refusée' using errcode = '42501'; end if;
end $$;

-- Accueil : une seule requête, avec l'état d'envoi de mon dernier message
create function public.inbox() returns table (id uuid, type text, title text, avatar_path text, ttl_seconds int, last_message_at timestamptz, last_id uuid, last_body text, last_kind text, last_sender uuid, last_deleted boolean, last_state text, unread bigint, other_id uuid, member_count bigint, pinned_at timestamptz, archived_at timestamptz, muted_until timestamptz, cleared_at timestamptz, favorite boolean)
language sql stable security definer set search_path = '' as $$
  select v.id, v.type, v.title, v.avatar_path, v.ttl_seconds, v.last_message_at, l.id, l.body, l.kind, l.sender_id, l.deleted_at is not null,
    case when l.sender_id = auth.uid() then (select case when count(*) = 0 then 'sent' when bool_and(r.read_at is not null) then 'read' else 'delivered' end from public.message_receipts r where r.message_id = l.id) end,
    greatest((select count(*) from (select 1 from public.messages x where x.conversation_id = v.id and x.sender_id is distinct from auth.uid() and x.deleted_at is null and x.created_at > greatest(coalesce(s.last_read_at, m.joined_at - interval '1 second'), coalesce(s.cleared_at, '-infinity')) and (x.expires_at is null or x.expires_at > now()) limit 100) n), (coalesce(s.marked_unread, false))::int),
    case when v.type = 'direct' then (select o.user_id from public.conversation_members o where o.conversation_id = v.id and o.user_id <> auth.uid()) end,
    (select count(*) from public.conversation_members o where o.conversation_id = v.id),
    s.pinned_at, s.archived_at, s.muted_until, s.cleared_at, coalesce(s.favorite, false)
  from public.conversation_members m join public.conversations v on v.id = m.conversation_id
  left join public.conversation_state s on s.conversation_id = v.id and s.user_id = m.user_id
  left join lateral (select * from public.messages x where x.conversation_id = v.id and (x.expires_at is null or x.expires_at > now()) and x.created_at > coalesce(s.cleared_at, '-infinity') order by x.created_at desc limit 1) l on true
  where m.user_id = auth.uid() and v.type <> 'channel' and (l.id is not null or v.type = 'group' or s.pinned_at is not null)
  order by s.pinned_at desc nulls last, v.last_message_at desc limit 300 $$;

-- Une personne bloquée disparaît partout, sauf de ma liste de blocages
create function public.blocked_people() returns table (id uuid, name text, username text) language sql stable security definer set search_path = '' as
$$ select p.id, p.name, p.username from public.blocked_users b join public.profiles p on p.id = b.blocked_id where b.blocker_id = auth.uid() order by b.created_at desc $$;

-- « Écrit… » : canal privé réservé aux membres de la discussion
create policy vx_typing_read on realtime.messages for select to authenticated using (realtime.topic() like 'conv:%' and vx.is_member(vx.try_uuid(substr(realtime.topic(), 6))));
create policy vx_typing_write on realtime.messages for insert to authenticated with check (realtime.topic() like 'conv:%' and vx.is_member(vx.try_uuid(substr(realtime.topic(), 6))));
-- Photo d'un groupe ou d'une communauté : visible de ses membres
create policy vx_group_photo_read on storage.objects for select to authenticated using (bucket_id = 'avatars' and (exists (select 1 from public.conversations v where v.avatar_path = objects.name) or exists (select 1 from public.communities k where k.avatar_path = objects.name)));

-- Administration : des chiffres et des signalements, jamais le contenu des conversations
create function public.admin_stats() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not vx.has_role('admin') then raise exception 'accès réservé' using errcode = '42501'; end if;
  return jsonb_build_object(
    'comptes', (select count(*) from public.accounts_private where onboarded_at is not null),
    'actifs_7j', (select count(*) from public.profiles where last_seen_at > now() - interval '7 days'),
    'nouveaux_7j', (select count(*) from public.accounts_private where onboarded_at > now() - interval '7 days'),
    'suspendus', (select count(*) from public.accounts_private where suspended_until > now()),
    'messages_24h', (select count(*) from public.messages where created_at > now() - interval '1 day'),
    'appels_7j', (select count(*) from public.calls where created_at > now() - interval '7 days'),
    'communautes', (select count(*) from public.communities),
    'abonnes', (select count(distinct user_id) from public.subscriptions where status in ('active', 'grace') and current_period_end > now()),
    'revenus_30j', (select coalesce(sum(amount), 0) from public.payments where status = 'paid' and created_at > now() - interval '30 days'),
    'signalements', (select count(*) from public.reports where status <> 'closed'));
end $$;
create function public.admin_close_report(r uuid, p_status text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not vx.has_role('moderator') then raise exception 'accès réservé' using errcode = '42501'; end if;
  if p_status not in ('open', 'reviewing', 'closed') then raise exception 'statut invalide' using errcode = '22023'; end if;
  update public.reports set status = p_status where id = r;
  insert into public.moderation_logs (actor_id, action, details) values (auth.uid(), 'report_' || p_status, jsonb_build_object('report', r));
end $$;
create function public.admin_suspend(target uuid, days int, p_reason text default '') returns void language plpgsql security definer set search_path = '' as $$
begin
  if not vx.has_role('moderator') or target = auth.uid() then raise exception 'accès réservé' using errcode = '42501'; end if;
  if exists (select 1 from public.accounts_private where user_id = target and role <> 'user') and not vx.has_role('admin') then raise exception 'accès réservé' using errcode = '42501'; end if;
  update public.accounts_private set suspended_until = case when days > 0 then now() + make_interval(days => least(days, 3650)) end where user_id = target;
  insert into public.moderation_logs (actor_id, target_id, action, details) values (auth.uid(), target, case when days > 0 then 'suspend' else 'unsuspend' end, jsonb_build_object('raison', left(p_reason, 300), 'jours', days));
end $$;

-- Liste blanche, comme dans 0007
revoke all on public.poll_votes from anon, authenticated;
grant select on public.poll_votes to authenticated;
grant all on public.poll_votes to service_role;
do $$ declare f record; begin
  for f in select p.oid::regprocedure sig from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('send_file', 'vote_poll', 'pin_message', 'set_ttl', 'inbox', 'blocked_people', 'admin_stats', 'admin_close_report', 'admin_suspend') loop
    execute format('revoke execute on function %s from public, anon', f.sig);
    execute format('grant execute on function %s to authenticated, service_role', f.sig);
  end loop; end $$;
revoke execute on function vx.can_manage(uuid) from public, anon;
grant execute on function vx.can_manage(uuid) to authenticated, service_role;
alter publication supabase_realtime add table public.poll_votes, public.story_views, public.story_reactions;
