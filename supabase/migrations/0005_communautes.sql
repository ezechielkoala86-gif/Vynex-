-- Vynex 5/7 : communautés, rôles, salons, modération
create table public.communities (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles on delete cascade,
  name text not null check (char_length(name) between 2 and 60), description text not null default '' check (char_length(description) <= 500),
  avatar_path text, created_at timestamptz not null default now()
);
create table public.community_members (
  community_id uuid not null references public.communities on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  joined_at timestamptz not null default now(), muted_until timestamptz, primary key (community_id, user_id)
);
create index on public.community_members (user_id);
create table public.permissions (key text primary key, label text not null);
insert into public.permissions values ('view', 'Voir les salons'), ('send', 'Écrire'), ('speak', 'Parler dans les salons vocaux'), ('invite', 'Inviter'), ('announce', 'Publier des annonces'),
  ('manage_channels', 'Gérer les salons'), ('manage_roles', 'Gérer les rôles'), ('manage_events', 'Gérer les événements'), ('moderate', 'Supprimer des messages et rendre muet'), ('ban', 'Exclure et bannir');
create table public.roles (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities on delete cascade,
  name text not null check (char_length(name) between 1 and 40), color text not null default '#6158E8' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  rank int not null default 1 check (rank between 0 and 99), is_default boolean not null default false,
  unique (community_id, name)
);
create table public.role_permissions (
  role_id uuid not null references public.roles on delete cascade, permission text not null references public.permissions, primary key (role_id, permission)
);
create table public.member_roles (
  community_id uuid not null, user_id uuid not null, role_id uuid not null references public.roles on delete cascade,
  primary key (user_id, role_id), foreign key (community_id, user_id) references public.community_members on delete cascade
);
create table public.channels (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities on delete cascade,
  conversation_id uuid not null unique references public.conversations on delete cascade,
  name text not null check (char_length(name) between 1 and 60), category text not null default '' check (char_length(category) <= 40),
  kind text not null default 'text' check (kind in ('text', 'announcement', 'voice', 'video')), position int not null default 0
);
create index on public.channels (community_id, position);
create table public.community_invites (
  code text primary key default replace(gen_random_uuid()::text, '-', ''),
  community_id uuid not null references public.communities on delete cascade,
  created_by uuid not null references public.profiles on delete cascade,
  expires_at timestamptz default now() + interval '7 days', uses_left int check (uses_left >= 0)
);
create table public.community_events (
  id uuid primary key default gen_random_uuid(), community_id uuid not null references public.communities on delete cascade,
  title text not null check (char_length(title) between 2 and 100), details text not null default '' check (char_length(details) <= 1000),
  starts_at timestamptz not null, created_by uuid not null default auth.uid() references public.profiles on delete cascade
);
create table public.community_bans (
  community_id uuid not null references public.communities on delete cascade, user_id uuid not null references public.profiles on delete cascade,
  reason text not null default '' check (char_length(reason) <= 300), created_at timestamptz not null default now(), primary key (community_id, user_id)
);
create table public.moderation_logs (
  id uuid primary key default gen_random_uuid(), community_id uuid references public.communities on delete cascade,
  actor_id uuid references public.profiles on delete set null, target_id uuid references public.profiles on delete set null,
  action text not null, details jsonb not null default '{}', created_at timestamptz not null default now()
);
create index on public.moderation_logs (community_id, created_at desc);

create function vx.in_community(c uuid, u uuid default auth.uid()) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.community_members where community_id = c and user_id = u) $$;
create function vx.has_perm(c uuid, p text, u uuid default auth.uid()) returns boolean language sql stable security definer set search_path = '' as $$
  select vx.in_community(c, u) and (exists (select 1 from public.communities where id = c and owner_id = u)
    or exists (select 1 from public.roles r join public.role_permissions x on x.role_id = r.id and x.permission = p
      where r.community_id = c and (r.is_default or exists (select 1 from public.member_roles m where m.role_id = r.id and m.user_id = u)))) $$;
create function vx.my_rank(c uuid, u uuid) returns int language sql stable security definer set search_path = '' as $$
  select case when exists (select 1 from public.communities where id = c and owner_id = u) then 100
    else coalesce((select max(r.rank) from public.roles r join public.member_roles m on m.role_id = r.id where r.community_id = c and m.user_id = u), 0) end $$;

-- Un salon est une conversation dont l'accès dépend de la communauté
create or replace function vx.is_member(c uuid, u uuid default auth.uid()) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.conversation_members where conversation_id = c and user_id = u)
    or exists (select 1 from public.channels h where h.conversation_id = c and vx.has_perm(h.community_id, 'view', u)) $$;
create or replace function vx.can_post(c uuid, u uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.conversations v where v.id = c and vx.is_member(c, u) and case v.type
    when 'direct' then (select count(*) from public.conversation_members where conversation_id = c) = 2
      and not exists (select 1 from public.conversation_members o where o.conversation_id = c and o.user_id <> u and not vx.allowed(o.user_id, u, 'messages')
        -- une discussion à laquelle l'autre a déjà répondu reste ouverte, sauf blocage
        and (vx.is_blocked(o.user_id, u) or not exists (select 1 from public.messages r where r.conversation_id = c and r.sender_id = o.user_id)))
    when 'group' then not v.only_admins_send or vx.is_conv_admin(c, u)
    else exists (select 1 from public.channels h join public.community_members m on m.community_id = h.community_id and m.user_id = u
      where h.conversation_id = c and (m.muted_until is null or m.muted_until < now()) and vx.has_perm(h.community_id, case h.kind when 'announcement' then 'announce' else 'send' end, u)) end) $$;

create function public.create_channel(c uuid, p_name text, p_kind text default 'text', p_category text default '') returns uuid language plpgsql security definer set search_path = '' as $$
declare v uuid; h uuid;
begin
  perform vx.require_active();
  if not vx.has_perm(c, 'manage_channels') then raise exception 'permission refusée' using errcode = '42501'; end if;
  if (select count(*) from public.channels where community_id = c) >= 100 then raise exception '100 salons maximum' using errcode = '22023'; end if;
  insert into public.conversations (type, title, created_by) values ('channel', p_name, auth.uid()) returning id into v;
  insert into public.channels (community_id, conversation_id, name, kind, category, position) values (c, v, p_name, p_kind, p_category, (select coalesce(max(position), 0) + 1 from public.channels where community_id = c)) returning id into h;
  return h;
end $$;
create function public.create_community(p_name text, p_description text default '') returns uuid language plpgsql security definer set search_path = '' as $$
declare me uuid := vx.require_active(); c uuid; r uuid; g uuid;
begin
  if (select count(*) from public.communities where owner_id = me) >= 10 then raise exception '10 communautés maximum' using errcode = '22023'; end if;
  insert into public.communities (owner_id, name, description) values (me, trim(p_name), coalesce(p_description, '')) returning id into c;
  insert into public.community_members (community_id, user_id) values (c, me);
  insert into public.roles (community_id, name, rank, is_default) values (c, 'Membre', 0, true) returning id into r;
  insert into public.role_permissions select r, unnest(array['view', 'send', 'speak', 'invite']);
  insert into public.roles (community_id, name, rank, color) values (c, 'Modérateur', 50, '#1F9D6B') returning id into g;
  insert into public.role_permissions select g, unnest(array['announce', 'moderate', 'ban', 'manage_events']);
  perform public.create_channel(c, 'Annonces', 'announcement', 'Informations');
  perform public.create_channel(c, 'Général', 'text', 'Discussions');
  return c;
end $$;
create function public.create_invite(c uuid, p_days int default 7, p_uses int default null) returns text language plpgsql security definer set search_path = '' as $$
declare k text;
begin
  if not vx.has_perm(c, 'invite') then raise exception 'permission refusée' using errcode = '42501'; end if;
  insert into public.community_invites (community_id, created_by, expires_at, uses_left) values (c, auth.uid(), now() + make_interval(days => least(greatest(p_days, 1), 90)), p_uses) returning code into k;
  return k;
end $$;
create function public.join_community(p_code text) returns uuid language plpgsql security definer set search_path = '' as $$
declare me uuid := vx.require_active(); i public.community_invites;
begin
  select * into i from public.community_invites where code = p_code and (expires_at is null or expires_at > now()) and (uses_left is null or uses_left > 0) for update;
  if not found then raise exception 'invitation expirée ou inconnue' using errcode = 'P0002'; end if;
  if exists (select 1 from public.community_bans where community_id = i.community_id and user_id = me) then raise exception 'accès refusé' using errcode = '42501'; end if;
  insert into public.community_members (community_id, user_id) values (i.community_id, me) on conflict do nothing;
  if found then update public.community_invites set uses_left = uses_left - 1 where code = p_code and uses_left is not null; end if;
  return i.community_id;
end $$;
-- On ne modère que les personnes de rang inférieur ; tout est journalisé
create function public.moderate_member(c uuid, target uuid, p_action text, p_reason text default '', p_minutes int default 60) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform vx.require_active();
  if p_action not in ('kick', 'ban', 'unban', 'mute', 'unmute') then raise exception 'action inconnue' using errcode = '22023'; end if;
  if not vx.has_perm(c, case when p_action in ('mute', 'unmute') then 'moderate' else 'ban' end) or vx.my_rank(c, target) >= vx.my_rank(c, auth.uid()) then raise exception 'permission refusée' using errcode = '42501'; end if;
  if p_action in ('kick', 'ban') then delete from public.community_members where community_id = c and user_id = target; end if;
  if p_action = 'ban' then insert into public.community_bans values (c, target, left(p_reason, 300)) on conflict do nothing; end if;
  if p_action = 'unban' then delete from public.community_bans where community_id = c and user_id = target; end if;
  if p_action in ('mute', 'unmute') then update public.community_members set muted_until = case p_action when 'mute' then now() + make_interval(mins => least(greatest(p_minutes, 1), 43200)) end where community_id = c and user_id = target; end if;
  insert into public.moderation_logs (community_id, actor_id, target_id, action, details) values (c, auth.uid(), target, p_action, jsonb_build_object('raison', left(p_reason, 300)));
end $$;
create function public.moderate_message(m uuid) returns void language plpgsql security definer set search_path = '' as $$
declare c uuid; s uuid;
begin
  select h.community_id, x.sender_id into c, s from public.messages x join public.channels h on h.conversation_id = x.conversation_id where x.id = m;
  if c is null or not vx.has_perm(c, 'moderate') then raise exception 'permission refusée' using errcode = '42501'; end if;
  update public.messages set body = '', payload = '{}', deleted_at = now() where id = m;
  delete from public.attachments where message_id = m;
  insert into public.moderation_logs (community_id, actor_id, target_id, action, details) values (c, auth.uid(), s, 'delete_message', jsonb_build_object('message', m));
end $$;
create function public.assign_role(p_role uuid, target uuid, give boolean) returns void language plpgsql security definer set search_path = '' as $$
declare r public.roles;
begin
  select * into r from public.roles where id = p_role and not is_default;
  if not found or not vx.has_perm(r.community_id, 'manage_roles') or r.rank >= vx.my_rank(r.community_id, auth.uid()) or not vx.in_community(r.community_id, target) then raise exception 'permission refusée' using errcode = '42501'; end if;
  if give then insert into public.member_roles values (r.community_id, target, p_role) on conflict do nothing; else delete from public.member_roles where role_id = p_role and user_id = target; end if;
  insert into public.moderation_logs (community_id, actor_id, target_id, action, details) values (r.community_id, auth.uid(), target, case when give then 'role_add' else 'role_remove' end, jsonb_build_object('role', r.name));
end $$;
-- Créer ou modifier un rôle : jamais au-dessus de soi, jamais une permission qu'on n'a pas
create function public.save_role(c uuid, p_role uuid, p_name text, p_color text, p_rank int, p_perms text[]) returns uuid language plpgsql security definer set search_path = '' as $$
declare id_ uuid := p_role; mine int := vx.my_rank(c, auth.uid());
begin
  if not vx.has_perm(c, 'manage_roles') or p_rank >= mine or exists (select 1 from unnest(p_perms) p where not vx.has_perm(c, p))
    or (p_role is not null and not exists (select 1 from public.roles where id = p_role and community_id = c and rank < mine)) then raise exception 'permission refusée' using errcode = '42501'; end if;
  if p_role is null then insert into public.roles (community_id, name, color, rank) values (c, p_name, p_color, greatest(p_rank, 1)) returning id into id_;
  else update public.roles set name = p_name, color = p_color, rank = case when is_default then 0 else greatest(p_rank, 1) end where id = p_role; end if;
  delete from public.role_permissions where role_id = id_;
  insert into public.role_permissions select id_, p from (select distinct unnest(p_perms) p) d;
  return id_;
end $$;
create function public.leave_community(c uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.communities where id = c and owner_id = auth.uid()) then raise exception 'le propriétaire doit supprimer la communauté' using errcode = '42501'; end if;
  delete from public.community_members where community_id = c and user_id = auth.uid();
end $$;
-- Supprimer un salon ou une communauté efface aussi ses messages
create function public.on_channel_deleted() returns trigger language plpgsql security definer set search_path = '' as $$ begin delete from public.conversations where id = old.conversation_id; return old; end $$;
create trigger on_channel_deleted after delete on public.channels for each row execute function public.on_channel_deleted();

do $$ declare t text; begin
  foreach t in array array['communities', 'community_members', 'permissions', 'roles', 'role_permissions', 'member_roles', 'channels', 'community_invites', 'community_events', 'community_bans', 'moderation_logs'] loop
    execute format('alter table public.%I enable row level security', t); end loop; end $$;
create policy member_read on public.communities for select to authenticated using (vx.in_community(id));
create policy owner_edit on public.communities for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy owner_delete on public.communities for delete to authenticated using (owner_id = auth.uid());
create policy member_read on public.community_members for select to authenticated using (vx.in_community(community_id));
create policy read on public.permissions for select to authenticated using (true);
create policy member_read on public.roles for select to authenticated using (vx.in_community(community_id));
create policy manage_delete on public.roles for delete to authenticated using (not is_default and vx.has_perm(community_id, 'manage_roles') and rank < vx.my_rank(community_id, auth.uid()));
create policy member_read on public.role_permissions for select to authenticated using (exists (select 1 from public.roles r where r.id = role_id));
create policy member_read on public.member_roles for select to authenticated using (vx.in_community(community_id));
create policy member_read on public.channels for select to authenticated using (vx.has_perm(community_id, 'view'));
create policy manage_edit on public.channels for update to authenticated using (vx.has_perm(community_id, 'manage_channels')) with check (vx.has_perm(community_id, 'manage_channels'));
create policy manage_delete on public.channels for delete to authenticated using (vx.has_perm(community_id, 'manage_channels'));
create policy inviter_read on public.community_invites for select to authenticated using (created_by = auth.uid() or vx.has_perm(community_id, 'ban'));
create policy inviter_delete on public.community_invites for delete to authenticated using (created_by = auth.uid() or vx.has_perm(community_id, 'ban'));
create policy member_read on public.community_events for select to authenticated using (vx.in_community(community_id));
create policy manage on public.community_events for all to authenticated using (vx.has_perm(community_id, 'manage_events')) with check (vx.has_perm(community_id, 'manage_events') and created_by = auth.uid());
create policy mod_read on public.community_bans for select to authenticated using (vx.has_perm(community_id, 'ban'));
create policy mod_read on public.moderation_logs for select to authenticated using (case when community_id is null then vx.has_role('moderator') else vx.has_perm(community_id, 'moderate') end);
