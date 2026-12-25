-- Vynex 11 : Explorer, suggestions d'amis, appareils connectés, double authentification, forme d'onde, offres sans prix

-- ── Explorer : communautés publiques ──
alter table public.communities add column category text not null default 'autres' check (category in ('tech', 'design', 'gaming', 'autres')), add column is_public boolean not null default false;
create index on public.communities (category) where is_public;
grant update (category, is_public) on public.communities to authenticated;
-- Une communauté publique montre sa fiche ; ses salons et ses membres restent réservés aux membres
create function vx.is_banned(c uuid) returns boolean language sql stable security definer set search_path = '' as $$ select exists (select 1 from public.community_bans b where b.community_id = c and b.user_id = auth.uid()) $$;
revoke execute on function vx.is_banned(uuid) from public, anon; grant execute on function vx.is_banned(uuid) to authenticated, service_role;
create policy public_read on public.communities for select to authenticated using (is_public and vx.is_active(auth.uid()) and not vx.is_banned(id));
create function public.explore_communities(q text default '', cat text default '') returns table (id uuid, name text, description text, avatar_path text, category text, is_public boolean, owner_id uuid, members bigint, joined boolean)
language sql stable security definer set search_path = '' as $$
  select k.id, k.name, k.description, k.avatar_path, k.category, k.is_public, k.owner_id, (select count(*) from public.community_members m where m.community_id = k.id), vx.in_community(k.id, auth.uid())
  from public.communities k
  where vx.is_active(auth.uid()) and (vx.in_community(k.id, auth.uid()) or (k.is_public and not exists (select 1 from public.community_bans b where b.community_id = k.id and b.user_id = auth.uid())))
    and (coalesce(cat, '') = '' or k.category = cat) and (trim(coalesce(q, '')) = '' or position(lower(trim(q)) in lower(k.name || ' ' || k.description)) > 0)
  order by 9 desc, 8 desc, k.name limit 100 $$;
create function public.join_public(c uuid) returns uuid language plpgsql security definer set search_path = '' as $$
declare me uuid := vx.require_active();
begin
  if not exists (select 1 from public.communities where id = c and is_public) then raise exception 'cette communauté demande une invitation' using errcode = '42501'; end if;
  if exists (select 1 from public.community_bans where community_id = c and user_id = me) then raise exception 'accès refusé' using errcode = '42501'; end if;
  insert into public.community_members (community_id, user_id) values (c, me) on conflict do nothing;
  return c;
end $$;
-- Les anciennes versions de l'app créent sans ces deux valeurs : la communauté reste alors privée
drop function public.create_community(text, text);
create function public.create_community(p_name text, p_description text default '', p_category text default 'autres', p_public boolean default false) returns uuid language plpgsql security definer set search_path = '' as $$
declare me uuid := vx.require_active(); c uuid; r uuid; g uuid;
begin
  if (select count(*) from public.communities where owner_id = me) >= 10 then raise exception '10 communautés maximum' using errcode = '22023'; end if;
  insert into public.communities (owner_id, name, description, category, is_public) values (me, trim(p_name), coalesce(p_description, ''), p_category, p_public) returning id into c;
  insert into public.community_members (community_id, user_id) values (c, me);
  insert into public.roles (community_id, name, rank, is_default) values (c, 'Membre', 0, true) returning id into r;
  insert into public.role_permissions select r, unnest(array['view', 'send', 'speak', 'invite']);
  insert into public.roles (community_id, name, rank, color) values (c, 'Modérateur', 50, '#1F9D6B') returning id into g;
  insert into public.role_permissions select g, unnest(array['announce', 'moderate', 'ban', 'manage_events']);
  perform public.create_channel(c, 'Annonces', 'announcement', 'Informations');
  perform public.create_channel(c, 'Général', 'text', 'Discussions');
  perform public.create_channel(c, 'Vocal', 'voice', 'Discussions');
  return c;
end $$;
-- Entrée dans un salon vocal : le serveur demande cette vérification avant de donner un jeton
create function public.voice_channel(ch uuid) returns uuid language plpgsql stable security definer set search_path = '' as $$
declare me uuid := vx.require_active(); k public.channels;
begin
  select * into k from public.channels where id = ch and kind in ('voice', 'video');
  if not found or not vx.has_perm(k.community_id, 'speak') or exists (select 1 from public.community_members where community_id = k.community_id and user_id = me and muted_until > now()) then raise exception 'accès refusé à ce salon' using errcode = '42501'; end if;
  return k.id;
end $$;

-- ── Amis : suggestions ── amis d'amis, puis membres des mêmes groupes. Jamais un mineur, une personne bloquée ou déjà sollicitée.
create function public.friend_suggestions() returns table (id uuid, mutual int, same_groups int) language sql stable security definer set search_path = '' as $$
  with me as (select auth.uid() u), mine as (select case when a = u then b else a end f from public.friendships, me where u in (a, b)),
  fof as (select case when s.a = mine.f then s.b else s.a end p, count(*)::int n from mine join public.friendships s on mine.f in (s.a, s.b) group by 1),
  grp as (select o.user_id p, count(distinct o.conversation_id)::int n from public.conversation_members i join public.conversations v on v.id = i.conversation_id and v.type = 'group' join public.conversation_members o on o.conversation_id = v.id, me where i.user_id = u group by 1),
  every as (select coalesce(fof.p, grp.p) p, coalesce(fof.n, 0) m, coalesce(grp.n, 0) g from fof full join grp on grp.p = fof.p)
  select e.p, e.m, e.g from every e, me
  where vx.is_active(u) and e.p <> u and e.p not in (select f from mine) and vx.is_active(e.p) and not vx.is_minor(e.p) and not vx.is_minor(u) and not vx.is_blocked(u, e.p)
    and not exists (select 1 from public.friend_requests r where (r.from_id = u and r.to_id = e.p) or (r.from_id = e.p and r.to_id = u))
  order by e.m desc, e.g desc limit 30 $$;

-- ── Profil : changer d'identifiant ──
create function public.set_username(u text) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := vx.require_active(); n text := lower(trim(both '@ ' from u));
begin
  if n !~ '^[a-z0-9_.]{3,24}$' then raise exception 'identifiant invalide' using errcode = '22023'; end if;
  update public.profiles set username = n where id = me and username is distinct from n;
exception when unique_violation then raise exception 'cet identifiant est déjà pris' using errcode = '23505';
end $$;

-- ── Appareils et connexions ──
create table public.logins (
  session_id uuid primary key, user_id uuid not null references public.profiles on delete cascade,
  device text not null default '' check (char_length(device) <= 120), created_at timestamptz not null default now()
);
create index on public.logins (user_id, created_at desc);
alter table public.logins enable row level security;
create policy mine on public.logins for select to authenticated using (user_id = auth.uid());
revoke all on public.logins from anon, authenticated; grant select on public.logins to authenticated; grant all on public.logins to service_role;
create function vx.session() returns uuid language sql stable set search_path = '' as $$ select nullif(current_setting('request.jwt.claims', true)::jsonb ->> 'session_id', '')::uuid $$;
create function public.note_login(p_device text) returns void language plpgsql security definer set search_path = '' as $$
declare s uuid := vx.session();
begin
  if auth.uid() is null or s is null or not exists (select 1 from public.profiles where id = auth.uid()) then return; end if;
  insert into public.logins (session_id, user_id, device) values (s, auth.uid(), left(coalesce(p_device, ''), 120)) on conflict (session_id) do update set device = excluded.device where public.logins.user_id = auth.uid();
  delete from public.logins where user_id = auth.uid() and session_id not in (select l.session_id from public.logins l where l.user_id = auth.uid() order by l.created_at desc limit 50);
end $$;
create function public.my_sessions() returns table (id uuid, device text, created_at timestamptz, seen_at timestamptz, current boolean) language sql stable security definer set search_path = '' as $$
  select s.id, coalesce(l.device, ''), s.created_at, coalesce(s.refreshed_at at time zone 'utc', s.updated_at, s.created_at), s.id is not distinct from vx.session()
  from auth.sessions s left join public.logins l on l.session_id = s.id where s.user_id = auth.uid() and (s.not_after is null or s.not_after > now()) order by 5 desc, 4 desc $$;
create function public.end_session(s uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  if s = vx.session() then raise exception 'utilisez « Se déconnecter » pour cet appareil' using errcode = '22023'; end if;
  delete from auth.sessions where id = s and user_id = auth.uid();
  if not found then raise exception 'appareil déjà déconnecté' using errcode = 'P0002'; end if;
end $$;

-- ── Double authentification ── vérifiée par la base, pas seulement par l'écran
create function vx.mfa_ok() returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(current_setting('request.jwt.claims', true)::jsonb ->> 'aal', '') = 'aal2' or not exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified') $$;
-- Passe avant chaque demande de l'app, fonctions comprises
create function public.vx_guard() returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is not null and not vx.mfa_ok() then raise exception 'code de double authentification demandé' using errcode = '42501', hint = 'mfa'; end if;
end $$;
do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'public' loop execute format('create policy mfa on public.%I as restrictive for all to authenticated using ((select vx.mfa_ok())) with check ((select vx.mfa_ok()))', t); end loop; end $$;
create policy vx_mfa on storage.objects as restrictive for all to authenticated using ((select vx.mfa_ok())) with check ((select vx.mfa_ok()));

-- ── Vocaux : vraie forme d'onde, mesurée pendant l'enregistrement ──
drop function public.send_file(uuid, uuid, text, text, text, bigint, text, text, int, int, real, uuid, int);
create function public.send_file(p_id uuid, p_conversation uuid, p_kind text, p_path text, p_mime text, p_size bigint, p_name text default null, p_body text default '', p_width int default null, p_height int default null, p_duration real default null, p_reply uuid default null, p_ttl_seconds int default null, p_wave int[] default null)
returns public.messages language plpgsql security definer set search_path = '' as $$
declare m public.messages;
begin
  if p_kind not in ('image', 'video', 'voice', 'file') then raise exception 'type invalide' using errcode = '22023'; end if;
  if p_path not like p_conversation || '/' || auth.uid() || '/%' then raise exception 'fichier refusé' using errcode = '42501'; end if;
  if cardinality(p_wave) > 48 then raise exception 'vocal invalide' using errcode = '22023'; end if;
  m := public.send_message(p_id, p_conversation, p_body, p_kind, jsonb_build_object('path', p_path, 'mime', p_mime, 'size', p_size, 'name', p_name, 'w', p_width, 'h', p_height, 'duration', p_duration) || case when p_wave is null then '{}'::jsonb else jsonb_build_object('wave', p_wave) end, p_reply, p_ttl_seconds);
  insert into public.attachments (message_id, path, mime, size, width, height, duration, name) values (m.id, p_path, p_mime, p_size, p_width, p_height, p_duration, left(p_name, 200)) on conflict (path) do nothing;
  return m;
end $$;

-- ── Offres : aucun prix tant qu'il n'est pas décidé ──
alter table public.plans alter column price_fcfa drop not null;
update public.plans set active = false where id = 'premium';
update public.plans set features = '["Messagerie privée", "Appels audio et vidéo", "Communautés", "Accès limité à Vynex AI"]' where id = 'free';
update public.plans set price_fcfa = null, features = '["Modèles IA avancés", "Limites d''utilisation augmentées", "Envoi de fichiers volumineux", "Personnalisation avancée", "Badge premium", "Accès prioritaire aux nouveautés"]' where id = 'plus';
create or replace function public.my_plan(u uuid default auth.uid()) returns public.plans language sql stable security definer set search_path = '' as $$
  select p.* from public.plans p where p.id = coalesce((select s.plan_id from public.subscriptions s join public.plans q on q.id = s.plan_id
    where s.user_id = u and s.current_period_end > now() and s.status <> 'expired' order by q.ai_daily_limit desc limit 1), 'free') $$;
create table public.plus_waitlist (user_id uuid primary key default auth.uid() references public.profiles on delete cascade, created_at timestamptz not null default now());
alter table public.plus_waitlist enable row level security;
create policy mine on public.plus_waitlist for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy mfa on public.plus_waitlist as restrictive for all to authenticated using ((select vx.mfa_ok())) with check ((select vx.mfa_ok()));
revoke all on public.plus_waitlist from anon, authenticated; grant select, delete, insert (user_id) on public.plus_waitlist to authenticated; grant all on public.plus_waitlist to service_role;

-- Droits : liste blanche explicite
do $$ declare f record; begin
  for f in select p.oid::regprocedure sig, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname in ('explore_communities', 'join_public', 'create_community', 'voice_channel', 'friend_suggestions', 'set_username', 'note_login', 'my_sessions', 'end_session', 'send_file', 'vx_guard') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to authenticated, service_role', f.sig);
  end loop; end $$;
revoke execute on function vx.session(), vx.mfa_ok() from public, anon; grant execute on function vx.session(), vx.mfa_ok() to authenticated, service_role;
grant execute on function public.vx_guard() to anon;
alter role authenticator set pgrst.db_pre_request = 'public.vx_guard';
notify pgrst, 'reload config'; notify pgrst, 'reload schema';
