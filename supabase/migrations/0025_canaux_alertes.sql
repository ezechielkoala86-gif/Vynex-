-- Vynex 25 : vrais canaux avec abonnés, alertes complètes, inscription réservée aux numéros vérifiés.

-- ---------- Inscription : un numéro vérifié, toujours ----------
-- L'écran ne propose que le numéro ; la base refuse tout compte créé autrement.
create or replace function public.complete_onboarding(p_name text, p_username text, p_birth date, p_bio text default '') returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'non connecté' using errcode = '28000'; end if;
  if not exists (select 1 from auth.users where id = auth.uid() and phone_confirmed_at is not null and coalesce(phone, '') <> '') then raise exception 'vérifiez d''abord votre numéro de téléphone' using errcode = '42501'; end if;
  if char_length(trim(p_name)) < 2 then raise exception 'nom trop court' using errcode = '22023'; end if;
  if p_birth is null or p_birth > current_date - interval '13 years' or p_birth < date '1900-01-01' then raise exception 'Vynex est réservé aux personnes de 13 ans et plus' using errcode = '22023'; end if;
  if not public.username_available(p_username) then raise exception 'identifiant indisponible' using errcode = '23505'; end if;
  if exists (select 1 from public.accounts_private where user_id = auth.uid() and onboarded_at is not null) then raise exception 'profil déjà créé' using errcode = '22023'; end if;
  update public.profiles set name = left(trim(p_name), 60), username = lower(p_username), bio = left(coalesce(p_bio, ''), 160) where id = auth.uid();
  update public.accounts_private set birth_date = p_birth, onboarded_at = now() where user_id = auth.uid();
end $$;

-- ---------- Canaux ----------
-- Un canal est une communauté à un seul salon d'annonces : ses responsables publient, ses abonnés lisent et réagissent.
-- Il reprend donc toutes les règles déjà éprouvées : rôles, invitations, bannissement, fichiers privés.
alter table public.communities add column style text not null default 'communaute' check (style in ('communaute', 'canal'));
create index communities_canaux on public.communities (created_at desc) where style = 'canal' and is_public;
alter table public.communities drop constraint communities_category_check;
alter table public.communities add constraint communities_category_check check (category in ('tech', 'design', 'gaming', 'actus', 'musique', 'sport', 'education', 'business', 'autres'));
create function vx.is_canal(k uuid) returns boolean language sql stable security definer set search_path = '' as $$ select exists (select 1 from public.communities where id = k and style = 'canal') $$;
/* Canal d'une conversation, ou rien */
create function vx.canal(c uuid) returns uuid language sql stable security definer set search_path = '' as
$$ select k.id from public.channels h join public.communities k on k.id = h.community_id where h.conversation_id = c and k.style = 'canal' $$;

create function public.create_broadcast(p_name text, p_description text default '', p_category text default 'autres', p_public boolean default true) returns uuid language plpgsql security definer set search_path = '' as $$
declare me uuid := vx.require_active(); c uuid; r uuid;
begin
  if char_length(trim(coalesce(p_name, ''))) not between 2 and 60 then raise exception 'nom de canal invalide' using errcode = '22023'; end if;
  if (select count(*) from public.communities where owner_id = me and style = 'canal') >= 10 then raise exception '10 canaux maximum' using errcode = '22023'; end if;
  insert into public.communities (owner_id, name, description, category, is_public, style) values (me, trim(p_name), left(coalesce(p_description, ''), 500), p_category, p_public, 'canal') returning id into c;
  insert into public.community_members (community_id, user_id) values (c, me);
  insert into public.roles (community_id, name, rank, is_default) values (c, 'Abonné', 0, true) returning id into r;
  insert into public.role_permissions select r, 'view';
  insert into public.roles (community_id, name, rank, color) values (c, 'Administrateur', 50, '#1463FF') returning id into r;
  insert into public.role_permissions select r, unnest(array['view', 'send', 'announce', 'invite', 'moderate', 'ban']);
  perform public.create_channel(c, trim(p_name), 'announcement', '');
  update public.conversations set description = left(coalesce(p_description, ''), 500) where id = (select conversation_id from public.channels where community_id = c);
  return c;
end $$;
-- Un canal n'a qu'un seul fil
create function vx.one_thread() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if vx.is_canal(new.community_id) and exists (select 1 from public.channels where community_id = new.community_id) then raise exception 'un canal n''a qu''un seul fil' using errcode = '22023'; end if;
  return new;
end $$;
create trigger one_thread before insert on public.channels for each row execute function vx.one_thread();
-- Le nom, la description et la photo du canal suivent partout où il s'affiche
create function vx.sync_canal() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.channels set name = left(new.name, 60) where community_id = new.id;
  update public.conversations set title = left(new.name, 80), description = left(new.description, 500), avatar_path = new.avatar_path where id in (select conversation_id from public.channels where community_id = new.id);
  return null;
end $$;
create trigger sync_canal after update of name, description, avatar_path on public.communities for each row when (new.style = 'canal') execute function vx.sync_canal();

-- Mes canaux, avec leur dernière publication
create function public.my_channels() returns table (id uuid, conversation_id uuid, name text, description text, avatar_path text, category text, is_public boolean, owner_id uuid, members bigint, staff boolean, last_id uuid, last_body text, last_kind text, last_deleted boolean, last_at timestamptz, unread bigint, muted_until timestamptz, pinned_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select k.id, h.conversation_id, k.name, k.description, k.avatar_path, k.category, k.is_public, k.owner_id, (select count(*) from public.community_members x where x.community_id = k.id),
    vx.has_perm(k.id, 'announce', auth.uid()), l.id, l.body, l.kind, l.deleted_at is not null, coalesce(l.created_at, k.created_at),
    (select count(*) from (select 1 from public.messages x where x.conversation_id = h.conversation_id and x.sender_id is distinct from auth.uid() and x.deleted_at is null and x.created_at > coalesce(s.last_read_at, m.joined_at) limit 100) n),
    s.muted_until, s.pinned_at
  from public.community_members m join public.communities k on k.id = m.community_id and k.style = 'canal' join public.channels h on h.community_id = k.id
  left join public.conversation_state s on s.conversation_id = h.conversation_id and s.user_id = m.user_id
  left join lateral (select * from public.messages x where x.conversation_id = h.conversation_id order by x.created_at desc limit 1) l on true
  where m.user_id = auth.uid() and vx.is_active(auth.uid()) order by s.pinned_at desc nulls last, 15 desc limit 300 $$;
-- Canaux publics à découvrir, les plus suivis d'abord
create function public.explore_channels(q text default '', cat text default '') returns table (id uuid, conversation_id uuid, name text, description text, avatar_path text, category text, is_public boolean, owner_id uuid, members bigint, joined boolean)
language sql stable security definer set search_path = '' as $$
  select k.id, h.conversation_id, k.name, k.description, k.avatar_path, k.category, k.is_public, k.owner_id, (select count(*) from public.community_members m where m.community_id = k.id), vx.in_community(k.id, auth.uid())
  from public.communities k join public.channels h on h.community_id = k.id
  where k.style = 'canal' and vx.is_active(auth.uid()) and (vx.in_community(k.id, auth.uid()) or (k.is_public and not vx.is_banned(k.id)))
    and (coalesce(cat, '') = '' or k.category = cat) and (trim(coalesce(q, '')) = '' or position(lower(trim(q)) in lower(k.name || ' ' || k.description)) > 0)
  order by 9 desc, k.name limit 60 $$;
-- Fiche d'un canal. Avant de s'abonner à un canal public, on voit ses dernières publications, sans leurs fichiers.
create function public.channel_card(c uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare k public.communities; h public.channels; me uuid := vx.require_active(); inside boolean;
begin
  select * into k from public.communities where id = c and style = 'canal'; inside := vx.in_community(c, me);
  if k.id is null or not (inside or (k.is_public and not vx.is_banned(c))) then return null; end if;
  select * into h from public.channels where community_id = c;
  return jsonb_build_object('id', k.id, 'conversation_id', h.conversation_id, 'name', k.name, 'description', k.description, 'avatar_path', k.avatar_path, 'category', k.category, 'is_public', k.is_public, 'owner_id', k.owner_id, 'created_at', k.created_at,
    'members', (select count(*) from public.community_members where community_id = c), 'joined', inside, 'staff', vx.has_perm(c, 'announce', me),
    'posts', case when inside then '[]'::jsonb else coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'kind', p.kind, 'body', left(p.body, 600), 'thumb', p.thumb, 'created_at', p.created_at) order by p.created_at desc)
      from (select * from public.messages x where x.conversation_id = h.conversation_id and x.deleted_at is null order by x.created_at desc limit 12) p), '[]'::jsonb) end);
end $$;
-- La liste des abonnés n'est visible que des responsables du canal
create function public.channel_people(c uuid, q text default '') returns table (user_id uuid, owner boolean, admin boolean, joined_at timestamptz) language sql stable security definer set search_path = '' as $$
  select m.user_id, k.owner_id = m.user_id, exists (select 1 from public.member_roles r where r.community_id = c and r.user_id = m.user_id), m.joined_at
  from public.community_members m join public.communities k on k.id = m.community_id and k.style = 'canal' join public.profiles p on p.id = m.user_id
  where m.community_id = c and vx.has_perm(c, 'announce', auth.uid()) and (trim(coalesce(q, '')) = '' or position(lower(trim(both '@ ' from q)) in lower(p.name || ' ' || coalesce(p.username, ''))) > 0)
  order by 2 desc, 3 desc, 4 desc limit 100 $$;
create function public.set_channel_admin(c uuid, target uuid, give boolean) returns void language plpgsql security definer set search_path = '' as $$
declare r uuid;
begin
  select id into r from public.roles where community_id = c and not is_default and vx.is_canal(c) order by rank desc limit 1;
  if r is null then raise exception 'canal introuvable' using errcode = 'P0002'; end if;
  perform public.assign_role(r, target, give); -- vérifie que je suis propriétaire
  if give then insert into public.notifications (user_id, kind, actor_id, data) select target, 'channel_admin', auth.uid(), jsonb_build_object('canal', c, 'title', name) from public.communities where id = c; end if;
end $$;

-- Un canal n'apparaît pas parmi les communautés, y compris dans les anciennes versions de l'app
create or replace function public.explore_communities(q text default '', cat text default '') returns table (id uuid, name text, description text, avatar_path text, category text, is_public boolean, owner_id uuid, members bigint, joined boolean)
language sql stable security definer set search_path = '' as $$
  select k.id, k.name, k.description, k.avatar_path, k.category, k.is_public, k.owner_id, (select count(*) from public.community_members m where m.community_id = k.id), vx.in_community(k.id, auth.uid())
  from public.communities k
  where k.style = 'communaute' and vx.is_active(auth.uid()) and (vx.in_community(k.id, auth.uid()) or (k.is_public and not exists (select 1 from public.community_bans b where b.community_id = k.id and b.user_id = auth.uid())))
    and (coalesce(cat, '') = '' or k.category = cat) and (trim(coalesce(q, '')) = '' or position(lower(trim(q)) in lower(k.name || ' ' || k.description)) > 0)
  order by 9 desc, 8 desc, k.name limit 100 $$;

-- Les abonnés ne se voient pas entre eux : ni leur liste, ni qui réagit, ni qui vote
drop policy member_read on public.community_members;
create policy member_read on public.community_members for select to authenticated using (user_id = auth.uid() or (vx.in_community(community_id) and (not vx.is_canal(community_id) or vx.has_perm(community_id, 'announce'))));
drop policy member_read on public.member_roles;
create policy member_read on public.member_roles for select to authenticated using (user_id = auth.uid() or (vx.in_community(community_id) and (not vx.is_canal(community_id) or vx.has_perm(community_id, 'announce'))));
create function vx.can_read_who(m uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.messages x where x.id = m and vx.is_member(x.conversation_id) and (vx.canal(x.conversation_id) is null or vx.has_perm(vx.canal(x.conversation_id), 'announce'))) $$;
drop policy member_read on public.message_reactions;
create policy member_read on public.message_reactions for select to authenticated using ((user_id = auth.uid() and vx.can_read_message(message_id)) or vx.can_read_who(message_id));
drop policy member_read on public.poll_votes;
create policy member_read on public.poll_votes for select to authenticated using ((user_id = auth.uid() and vx.can_read_message(message_id)) or vx.can_read_who(message_id));
-- Dans un canal, seuls les totaux sont publics. Ils sont écrits sur la publication, donc reçus en direct.
alter table public.messages add column tally jsonb;
create function vx.count_canal() returns trigger language plpgsql security definer set search_path = '' as $$
declare i uuid := case when tg_op = 'DELETE' then old.message_id else new.message_id end;
begin
  if not exists (select 1 from public.messages x where x.id = i and vx.canal(x.conversation_id) is not null) then return null; end if;
  update public.messages set tally = nullif(
    coalesce((select jsonb_object_agg(t.emoji, t.n) from (select emoji, count(*) n from public.message_reactions where message_id = i group by emoji) t), '{}'::jsonb)
    || coalesce((select jsonb_object_agg('v' || t.choice, t.n) from (select choice, count(*) n from public.poll_votes where message_id = i group by choice) t), '{}'::jsonb), '{}'::jsonb) where id = i;
  return null;
end $$;
create trigger count_canal after insert or update or delete on public.message_reactions for each row execute function vx.count_canal();
create trigger count_canal after insert or update or delete on public.poll_votes for each row execute function vx.count_canal();
-- Lire un salon d'annonces suffit pour y réagir, même sans pouvoir y écrire
create function vx.can_react(c uuid, u uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select vx.can_post(c, u) or (vx.is_active(u) and exists (select 1 from public.channels h join public.community_members m on m.community_id = h.community_id and m.user_id = u
    where h.conversation_id = c and h.kind = 'announcement' and (m.muted_until is null or m.muted_until < now()) and vx.has_perm(h.community_id, 'view', u))) $$;
drop policy react on public.message_reactions;
create policy react on public.message_reactions for insert to authenticated with check (user_id = auth.uid() and exists (select 1 from public.messages m where m.id = message_id and m.deleted_at is null and vx.can_react(m.conversation_id, auth.uid())));
-- Pas d'accusé par abonné dans un canal : seule ma propre date de lecture est gardée
create or replace function public.mark_delivered(c uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not vx.is_member(c) or vx.canal(c) is not null then return; end if;
  insert into public.message_receipts (message_id, user_id) select id, auth.uid() from public.messages m where conversation_id = c and sender_id is distinct from auth.uid() and created_at > now() - interval '30 days'
    and not exists (select 1 from public.message_receipts r where r.message_id = m.id and r.user_id = auth.uid()) order by created_at desc limit 500 on conflict do nothing;
end $$;

-- ---------- Alertes ----------
-- Une seule porte vers la fonction « serveur ». Une panne n'empêche jamais l'action de se terminer.
create function vx.signaler(p jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare a vx.adresse;
begin
  if not exists (select 1 from pg_catalog.pg_proc f join pg_catalog.pg_namespace n on n.oid = f.pronamespace where n.nspname = 'net' and f.proname = 'http_post') then return; end if;
  select * into a from vx.adresse;
  if a.url is not null then
    execute 'select net.http_post(url := $1, body := $2, headers := $3, timeout_milliseconds := 15000)'
      using a.url || '/arrive', p, jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || a.jeton, 'apikey', a.jeton);
  end if;
exception when others then return;
end $$;
create or replace function vx.prevenir() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- Les salons de communauté restent silencieux ; les canaux préviennent leurs abonnés
  if exists (select 1 from public.conversations where id = new.conversation_id and type = 'channel') and vx.canal(new.conversation_id) is null then return null; end if;
  perform vx.signaler(jsonb_build_object('id', new.id)); return null;
exception when others then return null;
end $$;
-- Abonnés à prévenir d'une publication, avec leurs réglages. Réservé à la fonction « serveur ».
create function public.channel_targets(c uuid, p_sender uuid) returns table (user_id uuid, notif jsonb) language sql stable security definer set search_path = '' as $$
  select m.user_id, u.prefs -> 'notif' from public.community_members m left join public.user_settings u on u.user_id = m.user_id
  where m.community_id = vx.canal(c) and m.user_id <> p_sender and exists (select 1 from public.device_tokens d where d.user_id = m.user_id)
    and not exists (select 1 from public.conversation_state s where s.conversation_id = c and s.user_id = m.user_id and s.muted_until > now()) order by m.joined_at limit 5000 $$;

-- Ajout à un groupe
create or replace function public.add_members(c uuid, p_members uuid[]) returns uuid[] language plpgsql security definer set search_path = '' as $$
declare me uuid := vx.require_active(); added uuid[];
begin
  if not exists (select 1 from public.conversations v where v.id = c and v.type = 'group' and vx.is_member(c, me) and (not v.only_admins_add or vx.is_conv_admin(c, me))) then
    raise exception 'ajout refusé' using errcode = '42501'; end if;
  if (select count(*) from public.conversation_members where conversation_id = c) + cardinality(p_members) > 256 then raise exception 'groupe trop grand' using errcode = '22023'; end if;
  with x as (insert into public.conversation_members (conversation_id, user_id)
    select c, u from (select distinct unnest(p_members) u) d where u <> me and vx.is_active(u) and vx.allowed(u, me, 'groups') on conflict do nothing returning user_id)
  select coalesce(array_agg(user_id), '{}') into added from x;
  insert into public.notifications (user_id, kind, actor_id, data) select u, 'group_added', me, jsonb_build_object('conv', c, 'title', (select title from public.conversations where id = c)) from unnest(added) u;
  return added;
end $$;

-- Nouvelle connexion au compte. Le téléphone qui vient de se connecter n'est pas prévenu de sa propre connexion.
alter table public.device_tokens add column session_id uuid;
create or replace function public.save_device_token(p_token text, p_platform text default 'android') returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'connexion requise' using errcode = '42501'; end if;
  insert into public.device_tokens (token, user_id, platform, session_id) values (p_token, auth.uid(), p_platform, vx.session())
    on conflict (token) do update set user_id = excluded.user_id, platform = excluded.platform, session_id = excluded.session_id, updated_at = now();
end $$;
create or replace function public.note_login(p_device text) returns void language plpgsql security definer set search_path = '' as $$
declare s uuid := vx.session(); neuf boolean;
begin
  if auth.uid() is null or s is null or not exists (select 1 from public.profiles where id = auth.uid()) then return; end if;
  neuf := not exists (select 1 from public.logins where session_id = s) and exists (select 1 from public.logins where user_id = auth.uid());
  insert into public.logins (session_id, user_id, device) values (s, auth.uid(), left(coalesce(p_device, ''), 120)) on conflict (session_id) do update set device = excluded.device where public.logins.user_id = auth.uid();
  delete from public.logins where user_id = auth.uid() and session_id not in (select l.session_id from public.logins l where l.user_id = auth.uid() order by l.created_at desc limit 50);
  if neuf then insert into public.notifications (user_id, kind, data) values (auth.uid(), 'login', jsonb_build_object('device', left(coalesce(p_device, ''), 120), 'session', s)); end if;
end $$;
-- Sécurité : double authentification activée ou retirée, numéro changé. Écrit par la base, donc impossible à cacher depuis l'app.
create function vx.note_mfa() returns trigger language plpgsql security definer set search_path = '' as $$
declare u uuid := case when tg_op = 'DELETE' then old.user_id else new.user_id end; what text;
begin
  what := case when tg_op = 'DELETE' then case when old.status::text = 'verified' then 'mfa_off' end when new.status::text = 'verified' and (tg_op = 'INSERT' or old.status::text <> 'verified') then 'mfa_on' end;
  if what is not null and exists (select 1 from public.profiles where id = u) then insert into public.notifications (user_id, kind, data) values (u, 'security', jsonb_build_object('what', what)); end if;
  return null;
exception when others then return null; -- compte en cours de suppression
end $$;
create trigger vx_note_mfa after insert or update or delete on auth.mfa_factors for each row execute function vx.note_mfa();
create or replace function public.on_verified_phone() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set phone = case when new.phone_confirmed_at is not null and coalesce(new.phone, '') <> '' then '+' || ltrim(new.phone, '+') end where id = new.id;
  if tg_op = 'UPDATE' and coalesce(old.phone, '') <> '' and old.phone_confirmed_at is not null and new.phone is distinct from old.phone then
    begin insert into public.notifications (user_id, kind, data) values (new.id, 'security', jsonb_build_object('what', 'phone')); exception when others then null; end;
  end if;
  return new;
end $$;

-- Appels manqués : aussi dans l'historique des alertes, appels de groupe compris
create or replace function vx.missed_note() returns trigger language plpgsql security definer set search_path = '' as $$
declare c public.calls; v public.conversations;
begin
  select * into c from public.calls where id = new.call_id;
  if new.user_id = c.caller_id then return null; end if;
  if not exists (select 1 from public.notifications where user_id = new.user_id and kind = 'missed_call' and data ->> 'call' = c.id::text) then
    insert into public.notifications (user_id, kind, actor_id, data) values (new.user_id, 'missed_call', c.caller_id, jsonb_build_object('call', c.id, 'video', c.video, 'group', c.is_group)); end if;
  if c.is_group then return null; end if;
  select x.* into v from public.conversations x where x.type = 'direct'
    and exists (select 1 from public.conversation_members m where m.conversation_id = x.id and m.user_id = c.caller_id) and exists (select 1 from public.conversation_members m where m.conversation_id = x.id and m.user_id = new.user_id) limit 1;
  if v.id is null or exists (select 1 from public.messages where kind = 'system' and payload ->> 'call' = c.id::text) then return null; end if;
  insert into public.messages (id, conversation_id, sender_id, kind, body, payload, expires_at)
    values (gen_random_uuid(), v.id, c.caller_id, 'system', case when c.video then 'Appel vidéo manqué' else 'Appel audio manqué' end, jsonb_build_object('call', c.id, 'video', c.video), now() + make_interval(secs => v.ttl_seconds));
  update public.conversations set last_message_at = now() where id = v.id;
  return null;
end $$;

-- Ces alertes partent aussi quand l'app est fermée. L'historique garde les 200 dernières de chacun.
create function vx.prevenir_avis() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.notifications where user_id = new.user_id and id not in (select n.id from public.notifications n where n.user_id = new.user_id order by n.created_at desc limit 200);
  if new.kind in ('group_added', 'channel_admin', 'login', 'security') then perform vx.signaler(jsonb_build_object('avis', new.id)); end if;
  return null;
exception when others then return null;
end $$;
create trigger prevenir_avis after insert on public.notifications for each row execute function vx.prevenir_avis();

-- L'alerte d'une publication porte le nom et la photo du canal, jamais ceux de la personne qui publie
create or replace function public.alert_open(h text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare k public.alert_keys := vx.use_alert(h); m public.messages; v public.conversations; c public.calls; mine text; s uuid; p public.profiles; canal boolean := false; voir boolean;
begin
  if k.message_id is not null then
    select * into m from public.messages where id = k.message_id and deleted_at is null and (expires_at is null or expires_at > now());
    if m.id is null or not vx.is_member(m.conversation_id) then return jsonb_build_object('fini', true); end if;
    select * into v from public.conversations where id = m.conversation_id; s := m.sender_id; canal := vx.canal(v.id) is not null; perform public.mark_delivered(m.conversation_id);
  else
    select * into c from public.calls where id = k.call_id; select status into mine from public.call_participants where call_id = k.call_id and user_id = k.user_id; s := c.caller_id;
    if c.ended_at is not null or c.created_at < now() - interval '45 seconds' or mine not in ('calling', 'ringing') then return jsonb_build_object('fini', true); end if;
    if mine = 'calling' then perform public.set_call_status(c.id, 'ringing'); end if;
  end if;
  voir := coalesce((select (prefs -> 'notif' ->> 'preview')::boolean from public.user_settings where user_id = k.user_id), true);
  if canal then return jsonb_build_object('name', v.title, 'from', '', 'photo', v.avatar_path, 'preview', voir, 'message', to_jsonb(m) - 'thumb' - 'sender_id' || jsonb_build_object('sender_id', null), 'direct', false, 'title', null, 'reply', false, 'canal', true); end if;
  select * into p from public.profiles where id = s;
  return jsonb_build_object('name', p.name, 'from', p.id, 'photo', case when vx.allowed(p.id, k.user_id, 'photo') then p.avatar_path end, 'preview', voir)
    || case when m.id is null then jsonb_build_object('video', c.video, 'group', c.is_group) else jsonb_build_object('message', to_jsonb(m) - 'thumb', 'direct', v.type = 'direct', 'title', v.title, 'reply', vx.can_post(v.id, k.user_id)) end;
end $$;

-- ---------- Droits ----------
do $$ declare f record; begin
  for f in select p.oid::regprocedure sig, p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('create_broadcast', 'my_channels', 'explore_channels', 'channel_card', 'channel_people', 'set_channel_admin', 'channel_targets') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
    if f.proname <> 'channel_targets' then execute format('grant execute on function %s to authenticated', f.sig); end if;
  end loop; end $$;
revoke execute on function vx.sync_canal(), vx.one_thread(), vx.count_canal(), vx.signaler(jsonb), vx.note_mfa(), vx.prevenir_avis() from public, anon, authenticated;
revoke execute on function vx.is_canal(uuid), vx.canal(uuid), vx.can_read_who(uuid), vx.can_react(uuid, uuid) from public, anon;
grant execute on function vx.is_canal(uuid), vx.canal(uuid), vx.can_read_who(uuid), vx.can_react(uuid, uuid) to authenticated, service_role;
notify pgrst, 'reload schema';
