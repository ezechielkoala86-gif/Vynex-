-- Vynex 2/7 : conversations, messages, accusés, réactions, pièces jointes
create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in ('direct', 'group', 'channel')),
  title text check (char_length(title) <= 80), description text not null default '' check (char_length(description) <= 500),
  avatar_path text, created_by uuid references public.profiles on delete set null,
  direct_key text unique, -- empêche deux discussions privées entre les mêmes personnes
  only_admins_send boolean not null default false,
  only_admins_add boolean not null default false,
  last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create table public.conversation_members (
  conversation_id uuid not null references public.conversations on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  role text not null default 'member' check (role in ('owner', 'admin', 'member')),
  joined_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);
create index on public.conversation_members (user_id);
-- État privé de chacun : jamais visible des autres membres
create table public.conversation_state (
  conversation_id uuid not null references public.conversations on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  last_read_at timestamptz not null default now(),
  pinned_at timestamptz, archived_at timestamptz, muted_until timestamptz, cleared_at timestamptz,
  favorite boolean not null default false, marked_unread boolean not null default false,
  primary key (conversation_id, user_id)
);
create table public.messages (
  id uuid primary key, -- créé par le téléphone : renvoyer deux fois ne crée pas de doublon
  conversation_id uuid not null references public.conversations on delete cascade,
  sender_id uuid references public.profiles on delete set null,
  kind text not null default 'text' check (kind in ('text', 'image', 'video', 'voice', 'file', 'gif', 'sticker', 'contact', 'location', 'poll', 'system')),
  body text not null default '' check (char_length(body) <= 4000),
  payload jsonb not null default '{}' check (pg_column_size(payload) < 8192),
  reply_to uuid references public.messages on delete set null,
  created_at timestamptz not null default clock_timestamp(),
  edited_at timestamptz, deleted_at timestamptz, expires_at timestamptz, pinned_at timestamptz
);
create index on public.messages (conversation_id, created_at desc);
create index on public.messages (sender_id, created_at desc);
create index on public.messages (expires_at) where expires_at is not null;
create table public.message_receipts (
  message_id uuid not null references public.messages on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  delivered_at timestamptz not null default now(), read_at timestamptz,
  primary key (message_id, user_id)
);
create table public.message_reactions (
  message_id uuid not null references public.messages on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  emoji text not null check (char_length(emoji) <= 16),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id)
);
create table public.attachments (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.messages on delete cascade,
  path text not null unique, mime text not null, size bigint not null check (size > 0),
  width int, height int, duration real, name text check (char_length(name) <= 200)
);
create index on public.attachments (message_id);

create function vx.is_member(c uuid, u uuid default auth.uid()) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.conversation_members where conversation_id = c and user_id = u) $$;
create function vx.is_conv_admin(c uuid, u uuid default auth.uid()) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.conversation_members where conversation_id = c and user_id = u and role in ('owner', 'admin')) $$;
create function vx.can_read_message(m uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.messages x where x.id = m and vx.is_member(x.conversation_id)) $$;

create function public.open_direct(other uuid) returns uuid language plpgsql security definer set search_path = '' as $$
declare me uuid := vx.require_active(); k text := least(me, other) || ':' || greatest(me, other); c uuid;
begin
  if other = me or not vx.is_active(other) then raise exception 'personne introuvable' using errcode = 'P0002'; end if;
  select id into c from public.conversations where direct_key = k;
  if c is not null then return c; end if;
  if not vx.allowed(other, me, 'messages') then raise exception 'cette personne n''accepte pas tes messages' using errcode = '42501'; end if;
  insert into public.conversations (type, direct_key, created_by) values ('direct', k, me) on conflict (direct_key) do nothing returning id into c;
  if c is null then select id into c from public.conversations where direct_key = k; return c; end if;
  insert into public.conversation_members (conversation_id, user_id) values (c, me), (c, other);
  return c;
end $$;

create function public.create_group(p_title text, p_members uuid[]) returns uuid language plpgsql security definer set search_path = '' as $$
declare me uuid := vx.require_active(); c uuid;
begin
  if char_length(trim(p_title)) < 1 then raise exception 'nom de groupe requis' using errcode = '22023'; end if;
  if cardinality(p_members) > 256 then raise exception 'groupe trop grand' using errcode = '22023'; end if;
  insert into public.conversations (type, title, created_by) values ('group', trim(p_title), me) returning id into c;
  insert into public.conversation_members (conversation_id, user_id, role) values (c, me, 'owner');
  perform public.add_members(c, p_members);
  return c;
end $$;
-- N'ajoute que les personnes qui l'autorisent ; renvoie celles qui ont été ajoutées
create function public.add_members(c uuid, p_members uuid[]) returns uuid[] language plpgsql security definer set search_path = '' as $$
declare me uuid := vx.require_active(); added uuid[];
begin
  if not exists (select 1 from public.conversations v where v.id = c and v.type = 'group' and vx.is_member(c, me) and (not v.only_admins_add or vx.is_conv_admin(c, me))) then
    raise exception 'ajout refusé' using errcode = '42501'; end if;
  if (select count(*) from public.conversation_members where conversation_id = c) + cardinality(p_members) > 256 then raise exception 'groupe trop grand' using errcode = '22023'; end if;
  with x as (insert into public.conversation_members (conversation_id, user_id)
    select c, u from (select distinct unnest(p_members) u) d where u <> me and vx.is_active(u) and vx.allowed(u, me, 'groups') on conflict do nothing returning user_id)
  select coalesce(array_agg(user_id), '{}') into added from x;
  return added;
end $$;
create function public.leave_conversation(c uuid) returns void language plpgsql security definer set search_path = '' as $$
declare was text;
begin
  delete from public.conversation_members m using public.conversations v where v.id = c and v.type = 'group' and m.conversation_id = c and m.user_id = auth.uid() returning m.role into was;
  if was is null then raise exception 'groupe introuvable' using errcode = 'P0002'; end if;
  if was = 'owner' then update public.conversation_members set role = 'owner' where (conversation_id, user_id) = (select conversation_id, user_id from public.conversation_members where conversation_id = c order by (role = 'admin') desc, joined_at limit 1); end if;
  delete from public.conversations v where v.id = c and not exists (select 1 from public.conversation_members where conversation_id = c);
end $$;
create function public.set_member_role(c uuid, u uuid, r text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.conversation_members where conversation_id = c and user_id = auth.uid() and role = 'owner') or u = auth.uid() then raise exception 'réservé au propriétaire' using errcode = '42501'; end if;
  if r = 'removed' then delete from public.conversation_members where conversation_id = c and user_id = u;
  elsif r in ('admin', 'member') then update public.conversation_members set role = r where conversation_id = c and user_id = u;
  else raise exception 'rôle invalide' using errcode = '22023'; end if;
end $$;

-- Envoi : compte actif, droit de participer, blocages, anti-spam, puis enregistrement
create function public.send_message(p_id uuid, p_conversation uuid, p_body text, p_kind text default 'text', p_payload jsonb default '{}', p_reply uuid default null, p_ttl_seconds int default null)
returns public.messages language plpgsql security definer set search_path = '' as $$
declare me uuid := vx.require_active(); v public.conversations; m public.messages; other uuid;
begin
  select * into m from public.messages where id = p_id;
  if found then
    if m.sender_id = me and m.conversation_id = p_conversation then return m; end if;
    raise exception 'identifiant déjà utilisé' using errcode = '23505';
  end if;
  select * into v from public.conversations where id = p_conversation;
  if v.id is null or not vx.can_post(p_conversation, me) then raise exception 'envoi refusé' using errcode = '42501'; end if;
  if p_kind = 'system' then raise exception 'type réservé' using errcode = '42501'; end if;
  if p_kind = 'text' and trim(p_body) = '' then raise exception 'message vide' using errcode = '22023'; end if;
  if p_reply is not null and not exists (select 1 from public.messages where id = p_reply and conversation_id = p_conversation) then raise exception 'réponse invalide' using errcode = '22023'; end if;
  if p_ttl_seconds is not null and p_ttl_seconds not between 60 and 7776000 then raise exception 'durée invalide' using errcode = '22023'; end if;
  if (select count(*) from public.messages where sender_id = me and created_at > now() - interval '10 seconds') >= 20 then raise exception 'trop de messages, patiente un instant' using errcode = '54000'; end if;
  insert into public.messages (id, conversation_id, sender_id, kind, body, payload, reply_to, expires_at)
  values (p_id, p_conversation, me, p_kind, p_body, coalesce(p_payload, '{}'), p_reply, now() + make_interval(secs => p_ttl_seconds)) returning * into m;
  update public.conversations set last_message_at = m.created_at where id = p_conversation;
  return m;
end $$;
-- Complétée pour les salons dans 0005
create function vx.can_post(c uuid, u uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.conversations v where v.id = c and vx.is_member(c, u) and case v.type
    when 'direct' then not exists (select 1 from public.conversation_members o where o.conversation_id = c and o.user_id <> u and not vx.allowed(o.user_id, u, 'messages')
      -- une discussion déjà acceptée par l'autre reste ouverte, sauf blocage
      and (vx.is_blocked(o.user_id, u) or not exists (select 1 from public.messages r where r.conversation_id = c and r.sender_id = o.user_id)))
      and (select count(*) from public.conversation_members where conversation_id = c) = 2
    when 'group' then not v.only_admins_send or vx.is_conv_admin(c, u) else false end) $$;

create function public.edit_message(m uuid, p_body text) returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.messages set body = p_body, edited_at = now() where id = m and sender_id = auth.uid() and kind = 'text' and deleted_at is null and created_at > now() - interval '15 minutes' and trim(p_body) <> '' and vx.can_post(conversation_id, auth.uid());
  if not found then raise exception 'modification impossible' using errcode = '42501'; end if;
end $$;
create function public.delete_message(m uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.messages x set body = '', payload = '{}', deleted_at = now(), pinned_at = null where x.id = m and x.deleted_at is null
    and (x.sender_id = auth.uid() or vx.is_conv_admin(x.conversation_id) and exists (select 1 from public.conversations where id = x.conversation_id and type = 'group'));
  if not found then raise exception 'suppression impossible' using errcode = '42501'; end if;
  delete from public.attachments where message_id = m;
  delete from public.message_reactions where message_id = m;
end $$;
create function public.mark_delivered(c uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not vx.is_member(c) then return; end if;
  insert into public.message_receipts (message_id, user_id) select id, auth.uid() from public.messages m where conversation_id = c and sender_id is distinct from auth.uid() and created_at > now() - interval '30 days'
    and not exists (select 1 from public.message_receipts r where r.message_id = m.id and r.user_id = auth.uid()) order by created_at desc limit 500 on conflict do nothing;
end $$;
-- La lecture n'est partagée que si la personne l'accepte
create function public.mark_read(c uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not vx.is_member(c) then return; end if;
  perform public.mark_delivered(c);
  insert into public.conversation_state (conversation_id, user_id, last_read_at) values (c, auth.uid(), clock_timestamp())
    on conflict (conversation_id, user_id) do update set last_read_at = clock_timestamp(), marked_unread = false;
  if (select read_receipts from public.privacy_settings where user_id = auth.uid()) then
    update public.message_receipts r set read_at = now() from public.messages m where m.id = r.message_id and m.conversation_id = c and r.user_id = auth.uid() and r.read_at is null;
  end if;
end $$;
create function public.purge_expired_messages() returns int language plpgsql security definer set search_path = '' as
$$ declare n int; begin delete from public.messages where expires_at < now(); get diagnostics n = row_count; return n; end $$;

-- Liste d'accueil en une seule requête
create function public.my_conversations() returns table (id uuid, type text, title text, avatar_path text, last_message_at timestamptz, last_body text, last_kind text, last_sender uuid, last_deleted boolean, unread bigint, other_id uuid, pinned_at timestamptz, archived_at timestamptz, muted_until timestamptz, favorite boolean)
language sql stable security definer set search_path = '' as $$
  select v.id, v.type, v.title, v.avatar_path, v.last_message_at, l.body, l.kind, l.sender_id, l.deleted_at is not null,
    greatest((select count(*) from public.messages x where x.conversation_id = v.id and x.sender_id is distinct from auth.uid() and x.deleted_at is null and x.created_at > coalesce(s.last_read_at, m.joined_at - interval '1 second') and (x.expires_at is null or x.expires_at > now())), (coalesce(s.marked_unread, false))::int),
    case when v.type = 'direct' then (select o.user_id from public.conversation_members o where o.conversation_id = v.id and o.user_id <> auth.uid()) end,
    s.pinned_at, s.archived_at, s.muted_until, coalesce(s.favorite, false)
  from public.conversation_members m join public.conversations v on v.id = m.conversation_id
  left join public.conversation_state s on s.conversation_id = v.id and s.user_id = m.user_id
  left join lateral (select * from public.messages x where x.conversation_id = v.id and (x.expires_at is null or x.expires_at > now()) and x.created_at > coalesce(s.cleared_at, '-infinity') order by created_at desc limit 1) l on true
  where m.user_id = auth.uid() and v.type <> 'channel'
  order by s.pinned_at desc nulls last, v.last_message_at desc limit 300 $$;

alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.conversation_state enable row level security;
alter table public.messages enable row level security;
alter table public.message_receipts enable row level security;
alter table public.message_reactions enable row level security;
alter table public.attachments enable row level security;
create policy member_read on public.conversations for select to authenticated using (vx.is_member(id));
create policy admin_edit on public.conversations for update to authenticated using (type = 'group' and vx.is_conv_admin(id)) with check (type = 'group' and vx.is_conv_admin(id));
create policy member_read on public.conversation_members for select to authenticated using (vx.is_member(conversation_id));
create policy mine on public.conversation_state for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid() and vx.is_member(conversation_id));
create policy member_read on public.messages for select to authenticated using (vx.is_member(conversation_id) and (expires_at is null or expires_at > now()));
create policy involved on public.message_receipts for select to authenticated using (user_id = auth.uid() or exists (select 1 from public.messages m where m.id = message_id and m.sender_id = auth.uid()));
create policy member_read on public.message_reactions for select to authenticated using (vx.can_read_message(message_id));
create policy react on public.message_reactions for insert to authenticated with check (user_id = auth.uid() and exists (select 1 from public.messages m where m.id = message_id and m.deleted_at is null and vx.can_post(m.conversation_id, auth.uid())));
create policy rereact on public.message_reactions for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid() and vx.can_read_message(message_id));
create policy unreact on public.message_reactions for delete to authenticated using (user_id = auth.uid());
create policy member_read on public.attachments for select to authenticated using (vx.can_read_message(message_id));
create policy sender_add on public.attachments for insert to authenticated with check (exists (select 1 from public.messages m where m.id = message_id and m.sender_id = auth.uid() and m.deleted_at is null and path like m.conversation_id || '/' || auth.uid() || '/%'));
