-- Vynex 27 : chiffrement de bout en bout des discussions privées et des groupes
-- Le serveur transporte des boîtes fermées. Il ne reçoit jamais une clé privée, ni une clé de discussion en clair.

-- ---------- Appareils et clés ----------
-- Clés publiques d'un téléphone. La ligne reste après une déconnexion : elle sert à vérifier ses anciens messages.
create table public.e2e_devices (
  id uuid primary key, user_id uuid references public.profiles on delete set null, session_id uuid,
  box text not null check (char_length(box) = 88), sign text not null check (char_length(sign) = 88), proof text not null check (char_length(proof) = 88), created_at timestamptz not null default now()
);
create index on public.e2e_devices (user_id); create index on public.e2e_devices (session_id);
-- Clé d'une discussion : son numéro et qui l'a faite, jamais la clé. « stale_at » : ses membres ont changé, il en faut une autre.
create table public.e2e_keys (
  id uuid primary key, conversation_id uuid not null references public.conversations on delete cascade, device_id uuid references public.e2e_devices on delete set null,
  created_at timestamptz not null default now(), stale_at timestamptz
);
create index on public.e2e_keys (conversation_id, created_at desc); create index on public.e2e_keys (device_id);
-- La même clé, fermée séparément pour chaque appareil : lui seul peut l'ouvrir
create table public.e2e_boxes (
  key_id uuid not null references public.e2e_keys on delete cascade, device_id uuid not null references public.e2e_devices on delete cascade, by_device uuid references public.e2e_devices on delete set null,
  box text not null check (char_length(box) between 100 and 400), primary key (key_id, device_id)
);
create index on public.e2e_boxes (device_id); create index on public.e2e_boxes (by_device);
-- Copies des clés, fermées par le code de récupération que seule la personne connaît
create table public.e2e_backup_codes (user_id uuid primary key default auth.uid() references public.profiles on delete cascade, sign text not null check (char_length(sign) = 16), created_at timestamptz not null default now());
create table public.e2e_backups (user_id uuid not null default auth.uid() references public.profiles on delete cascade, key_id uuid not null, box text not null check (char_length(box) between 60 and 400), primary key (user_id, key_id));

alter table public.e2e_devices enable row level security; alter table public.e2e_keys enable row level security; alter table public.e2e_boxes enable row level security;
alter table public.e2e_backup_codes enable row level security; alter table public.e2e_backups enable row level security;
revoke all on public.e2e_devices, public.e2e_keys, public.e2e_boxes, public.e2e_backup_codes, public.e2e_backups from anon, authenticated; -- les trois premières : seulement par les fonctions ci-dessous
grant select, insert, update, delete on public.e2e_backup_codes, public.e2e_backups to authenticated;
create policy own on public.e2e_backup_codes for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid() and vx.is_active(auth.uid()));
create policy own on public.e2e_backups for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid() and vx.is_active(auth.uid()));
create policy mfa on public.e2e_devices as restrictive for all to authenticated using ((select vx.mfa_ok())) with check ((select vx.mfa_ok()));
create policy mfa on public.e2e_keys as restrictive for all to authenticated using ((select vx.mfa_ok())) with check ((select vx.mfa_ok()));
create policy mfa on public.e2e_boxes as restrictive for all to authenticated using ((select vx.mfa_ok())) with check ((select vx.mfa_ok()));
create policy mfa on public.e2e_backup_codes as restrictive for all to authenticated using ((select vx.mfa_ok())) with check ((select vx.mfa_ok()));
create policy mfa on public.e2e_backups as restrictive for all to authenticated using ((select vx.mfa_ok())) with check ((select vx.mfa_ok()));

alter table public.conversations add column e2e_at timestamptz;
-- « sealed » : le message fermé, avec sa vraie nature à l'intérieur. « choices » : nombre de réponses d'un sondage, pour vérifier les votes sans le lire.
alter table public.messages add column sealed text check (char_length(sealed) <= 60000), add column sealed_thumb text check (char_length(sealed_thumb) <= 64000), add column choices smallint check (choices between 2 and 12);
alter table public.live_locations add column sealed text check (char_length(sealed) <= 2000);
-- Faux : une discussion devient chiffrée quand quelqu'un le demande. Vrai : dès que tous ses membres ont la bonne version.
alter table vx.adresse add column e2e_auto boolean not null default false;

-- ---------- Règles ----------
/* Appareils à qui confier la clé : ceux des membres, connectés et utilisés depuis moins de 90 jours */
create function vx.e2e_targets(c uuid) returns setof public.e2e_devices language sql stable security definer set search_path = '' as $$
  select d.* from public.conversation_members m join public.e2e_devices d on d.user_id = m.user_id join auth.sessions s on s.id = d.session_id
  where m.conversation_id = c and (s.not_after is null or s.not_after > now()) and greatest(s.refreshed_at at time zone 'utc', s.updated_at, s.created_at) > now() - interval '90 days' $$;
/* Tous les membres ont un téléphone qui sait chiffrer, et aucun ne se sert encore d'une ancienne version */
create function vx.e2e_ready(c uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.conversations where id = c and type in ('direct', 'group')) and not exists (select 1 from public.conversation_members m where m.conversation_id = c and (
    not exists (select 1 from vx.e2e_targets(c) t where t.user_id = m.user_id)
    or exists (select 1 from auth.sessions s where s.user_id = m.user_id and (s.not_after is null or s.not_after > now()) and greatest(s.refreshed_at at time zone 'utc', s.updated_at, s.created_at) > now() - interval '3 days' and not exists (select 1 from public.e2e_devices d where d.session_id = s.id)))) $$;
/* Clé en service : membres inchangés, moins de 30 jours, et aucun appareil déconnecté depuis ne la possède */
create function vx.e2e_current(c uuid) returns uuid language sql stable security definer set search_path = '' as $$
  select k.id from public.e2e_keys k where k.conversation_id = c and k.stale_at is null and k.created_at > now() - interval '30 days'
    and not exists (select 1 from public.e2e_boxes b join public.e2e_devices d on d.id = b.device_id where b.key_id = k.id and not exists (select 1 from auth.sessions s where s.id = d.session_id and (s.not_after is null or s.not_after > now())))
  order by k.created_at desc limit 1 $$;
create function vx.e2e_missing(c uuid, k uuid) returns setof public.e2e_devices language sql stable security definer set search_path = '' as $$
  select t.* from vx.e2e_targets(c) t where not exists (select 1 from public.e2e_boxes b where b.key_id = k and b.device_id = t.id) $$;
create function vx.e2e_show(d public.e2e_devices) returns jsonb language sql immutable set search_path = '' as $$ select jsonb_build_object('id', d.id, 'user', coalesce(d.user_id::text, ''), 'box', d.box, 'sign', d.sign) $$;
/* Ce que lisent les versions trop anciennes */
create function vx.e2e_text() returns text language sql immutable set search_path = '' as $$ select '🔒 Message chiffré. Installez la dernière version de Vynex pour le lire.'::text $$;
/* Appareil de la connexion en cours */
create function vx.e2e_mine() returns uuid language sql stable security definer set search_path = '' as $$ select id from public.e2e_devices where user_id = auth.uid() and session_id = vx.session() limit 1 $$;
/* Un message fermé n'est accepté que s'il l'est avec la clé en service, et si aucun appareil n'est oublié */
create function vx.e2e_check(c uuid, me uuid, s text) returns void language plpgsql stable security definer set search_path = '' as $$
declare p text[] := string_to_array(s, '.'); k uuid;
begin
  if s is null or char_length(s) > 60000 or cardinality(p) <> 4 or p[1] <> '1' or p[4] !~ '^[A-Za-z0-9+/]+=*$' then raise exception 'message chiffré invalide' using errcode = '22023'; end if;
  if not exists (select 1 from public.conversations where id = c and e2e_at is not null) then raise exception 'discussion non chiffrée' using errcode = 'VX002'; end if;
  if not exists (select 1 from public.e2e_devices where id = p[3]::uuid and user_id = me) then raise exception 'appareil refusé' using errcode = '42501'; end if;
  k := p[2]::uuid;
  if k is distinct from vx.e2e_current(c) or exists (select 1 from vx.e2e_missing(c, k)) then raise exception 'clé à renouveler' using errcode = 'VX001'; end if;
end $$;
revoke execute on function vx.e2e_targets(uuid), vx.e2e_ready(uuid), vx.e2e_current(uuid), vx.e2e_missing(uuid, uuid), vx.e2e_show(public.e2e_devices), vx.e2e_text(), vx.e2e_mine(), vx.e2e_check(uuid, uuid, text) from public, anon, authenticated;

/* Quelqu'un arrive ou s'en va : la clé suivante sera neuve. Le nouveau ne lit pas l'ancien, l'ancien ne lit pas la suite. */
create function vx.e2e_stale() returns trigger language plpgsql security definer set search_path = '' as $$
begin update public.e2e_keys set stale_at = now() where conversation_id = coalesce(new.conversation_id, old.conversation_id) and stale_at is null; return null; end $$;
revoke execute on function vx.e2e_stale() from public, anon, authenticated;
create trigger e2e_stale after insert or delete on public.conversation_members for each row execute function vx.e2e_stale();
/* Supprimé pour tous : la boîte fermée part aussi */
create function vx.forget_sealed() returns trigger language plpgsql set search_path = '' as $$ begin new.sealed := null; new.sealed_thumb := null; new.choices := null; return new; end $$;
revoke execute on function vx.forget_sealed() from public, anon, authenticated;
create trigger forget_sealed before update of deleted_at on public.messages for each row when (new.deleted_at is not null and new.sealed is not null) execute function vx.forget_sealed();

-- ---------- Fonctions appelées par l'app ----------
/* Ce téléphone sait chiffrer. Un appareil par connexion : le précédent de la même connexion est mis de côté. */
create function public.e2e_register(p_id uuid, p_box text, p_sign text, p_proof text) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := vx.require_active(); s uuid := vx.session();
begin
  if s is null then raise exception 'connexion requise' using errcode = '42501'; end if;
  if (select count(*) from public.e2e_devices where user_id = me and created_at > now() - interval '1 day') >= 20 then raise exception 'trop de demandes aujourd''hui' using errcode = '54000'; end if;
  insert into public.e2e_devices (id, user_id, session_id, box, sign, proof) values (p_id, me, s, p_box, p_sign, p_proof)
    on conflict (id) do update set session_id = excluded.session_id where e2e_devices.user_id = me and e2e_devices.box = excluded.box and e2e_devices.sign = excluded.sign;
  if not found then raise exception 'appareil refusé' using errcode = '42501'; end if;
  update public.e2e_devices set session_id = null where session_id = s and id <> p_id;
end $$;
/* Où en sont ces discussions : chiffrées ou non, clé en service, et appareils à qui il faut la confier */
create function public.e2e_state(p uuid[]) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform vx.require_active(); if cardinality(p) > 60 then raise exception 'envoi invalide' using errcode = '22023'; end if;
  return jsonb_build_object('auto', coalesce((select e2e_auto from vx.adresse limit 1), false), 'list', coalesce((
    select jsonb_agg(jsonb_build_object('id', v.id, 'on', v.e2e_at, 'ready', r.ok, 'key', k.id, 'need', case when v.e2e_at is null and not r.ok then '[]'::jsonb else coalesce((select jsonb_agg(vx.e2e_show(d)) from vx.e2e_missing(v.id, k.id) d), '[]'::jsonb) end))
    from public.conversations v cross join lateral (select v.e2e_at is not null or vx.e2e_ready(v.id) as ok) r cross join lateral (select vx.e2e_current(v.id) as id) k
    where v.id = any (p) and v.type in ('direct', 'group') and vx.is_member(v.id)), '[]'::jsonb));
end $$;
/* Nouvelle clé, avec sa boîte pour chaque appareil. Rend la clé à utiliser : celle d'un autre membre s'il vient de la faire. « p_not » : celle en service, que ce téléphone n'a pas ou ne veut plus. */
create function public.e2e_key(c uuid, p_key uuid, p_boxes jsonb, p_start boolean default false, p_not uuid default null) returns uuid language plpgsql security definer set search_path = '' as $$
declare me uuid := vx.require_active(); d uuid := vx.e2e_mine(); v public.conversations; k uuid;
begin
  if d is null or not vx.is_member(c, me) then raise exception 'permission refusée' using errcode = '42501'; end if;
  select * into v from public.conversations where id = c for update;
  if v.type not in ('direct', 'group') then raise exception 'chiffrement impossible' using errcode = '22023'; end if;
  if v.e2e_at is null and not (p_start and vx.e2e_ready(c)) then raise exception 'chiffrement pas encore possible' using errcode = 'VX003'; end if;
  k := vx.e2e_current(c); if k is not null and k is distinct from p_not and exists (select 1 from public.e2e_boxes where key_id = k and device_id = d) then return k; end if;
  if (select count(*) from public.e2e_keys where conversation_id = c and created_at > now() - interval '1 hour') >= 120 then raise exception 'trop de demandes aujourd''hui' using errcode = '54000'; end if;
  update public.e2e_keys set stale_at = now() where conversation_id = c and stale_at is null; -- une seule clé en service à la fois
  insert into public.e2e_keys (id, conversation_id, device_id) values (p_key, c, d);
  insert into public.e2e_boxes (key_id, device_id, by_device, box) select p_key, t.id, d, p_boxes ->> t.id::text from vx.e2e_targets(c) t where p_boxes ? t.id::text;
  if exists (select 1 from vx.e2e_missing(c, p_key)) then raise exception 'clé à renouveler' using errcode = 'VX001'; end if;
  if v.e2e_at is null then update public.conversations set e2e_at = now() where id = c; end if;
  return p_key;
end $$;
/* Un membre a un nouvel appareil : on lui confie la clé en service */
create function public.e2e_share(p_key uuid, p_boxes jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare c uuid; d uuid := vx.e2e_mine();
begin
  perform vx.require_active(); select conversation_id into c from public.e2e_keys where id = p_key;
  if c is null or not vx.is_member(c) or not exists (select 1 from public.e2e_boxes where key_id = p_key and device_id = d) then raise exception 'permission refusée' using errcode = '42501'; end if;
  if p_key is distinct from vx.e2e_current(c) then raise exception 'clé à renouveler' using errcode = 'VX001'; end if;
  insert into public.e2e_boxes (key_id, device_id, by_device, box) select p_key, t.id, d, p_boxes ->> t.id::text from vx.e2e_missing(c, p_key) t where p_boxes ? t.id::text on conflict do nothing;
end $$;
/* Mes boîtes pour ces clés, et les appareils qui les ont faites */
create function public.e2e_boxes_of(p uuid[]) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare d uuid := vx.e2e_mine();
begin
  perform vx.require_active(); if cardinality(p) > 200 then raise exception 'envoi invalide' using errcode = '22023'; end if;
  return jsonb_build_object('boxes', coalesce((select jsonb_agg(jsonb_build_object('kid', b.key_id, 'conv', k.conversation_id, 'from', b.by_device, 'box', b.box)) from public.e2e_boxes b join public.e2e_keys k on k.id = b.key_id where b.device_id = d and b.key_id = any (p) and b.by_device is not null), '[]'::jsonb),
    'devices', coalesce((select jsonb_agg(vx.e2e_show(x)) from public.e2e_devices x where x.id in (select b.by_device from public.e2e_boxes b where b.device_id = d and b.key_id = any (p))), '[]'::jsonb));
end $$;
/* Clés publiques d'appareils cités dans des messages. Leur numéro ne se devine pas. */
create function public.e2e_devices_of(p uuid[]) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform vx.require_active(); if cardinality(p) > 200 then raise exception 'envoi invalide' using errcode = '22023'; end if;
  return coalesce((select jsonb_agg(vx.e2e_show(d)) from public.e2e_devices d where d.id = any (p)), '[]'::jsonb);
end $$;
/* Page « Chiffrement » d'une discussion : appareils de chacun, autres appareils qui ont la clé en service, et personnes qui doivent encore mettre Vynex à jour */
create function public.e2e_people(c uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform vx.require_active(); if not vx.is_member(c) then raise exception 'permission refusée' using errcode = '42501'; end if;
  return (select jsonb_build_object('on', v.e2e_at, 'ready', v.e2e_at is not null or vx.e2e_ready(c), 'devices', coalesce((select jsonb_agg(vx.e2e_show(t)) from vx.e2e_targets(c) t), '[]'::jsonb),
    'held', coalesce((select jsonb_agg(vx.e2e_show(d)) from public.e2e_devices d where d.id in (select b.device_id from public.e2e_boxes b where b.key_id = vx.e2e_current(c)) and d.id not in (select t.id from vx.e2e_targets(c) t)), '[]'::jsonb),
    'late', coalesce((select jsonb_agg(m.user_id) from public.conversation_members m where m.conversation_id = c and not exists (select 1 from vx.e2e_targets(c) t where t.user_id = m.user_id)), '[]'::jsonb)) from public.conversations v where v.id = c);
end $$;

-- ---------- Messages ----------
/* Une seule porte d'entrée pour tous les messages. Dans une discussion chiffrée, rien n'entre en clair. */
create function vx.post_message(p_id uuid, p_conversation uuid, p_body text, p_kind text, p_payload jsonb, p_reply uuid, p_ttl_seconds int, p_sealed text, p_choices int) returns public.messages language plpgsql security definer set search_path = '' as $$
declare me uuid := vx.require_active(); v public.conversations; m public.messages;
begin
  select * into m from public.messages where id = p_id;
  if found then
    if m.sender_id = me and m.conversation_id = p_conversation then return m; end if;
    raise exception 'identifiant déjà utilisé' using errcode = '23505';
  end if;
  select * into v from public.conversations where id = p_conversation;
  if v.id is null or not vx.can_post(p_conversation, me) then raise exception 'envoi refusé' using errcode = '42501'; end if;
  if v.e2e_at is not null and p_sealed is null then raise exception 'discussion chiffrée : mettez Vynex à jour pour y écrire' using errcode = '22023'; end if;
  if p_kind = 'system' then raise exception 'type réservé' using errcode = '42501'; end if;
  if p_kind = 'text' and trim(p_body) = '' then raise exception 'message vide' using errcode = '22023'; end if;
  if p_reply is not null and not exists (select 1 from public.messages where id = p_reply and conversation_id = p_conversation) then raise exception 'réponse invalide' using errcode = '22023'; end if;
  if p_ttl_seconds is not null and p_ttl_seconds not between 60 and 7776000 then raise exception 'durée invalide' using errcode = '22023'; end if;
  if (select count(*) from public.messages where sender_id = me and created_at > now() - interval '10 seconds') >= 20 then raise exception 'trop de messages, patiente un instant' using errcode = '54000'; end if;
  insert into public.messages (id, conversation_id, sender_id, kind, body, payload, reply_to, expires_at, sealed, choices)
  values (p_id, p_conversation, me, p_kind, p_body, coalesce(p_payload, '{}'), p_reply, now() + make_interval(secs => p_ttl_seconds), p_sealed, p_choices) returning * into m;
  update public.conversations set last_message_at = m.created_at where id = p_conversation;
  return m;
end $$;
create or replace function public.send_message(p_id uuid, p_conversation uuid, p_body text, p_kind text default 'text', p_payload jsonb default '{}', p_reply uuid default null, p_ttl_seconds int default null) returns public.messages language sql security definer set search_path = '' as $$
  select vx.post_message(p_id, p_conversation, p_body, p_kind, p_payload, p_reply, p_ttl_seconds, null, null) $$;
/* Message fermé : le serveur voit qui écrit, où, quand, et la taille du fichier. Ni le texte, ni sa nature, ni le nom du fichier. */
create function vx.send_sealed(x jsonb) returns public.messages language plpgsql security definer set search_path = '' as $$
declare me uuid := vx.require_active(); i uuid := (x ->> 'id')::uuid; c uuid := (x ->> 'conv')::uuid; f text := x ->> 'path'; m public.messages; mins int := (x ->> 'live')::int;
begin
  select * into m from public.messages where id = i;
  if found then if m.sender_id = me and m.conversation_id = c then return m; end if; raise exception 'identifiant déjà utilisé' using errcode = '23505'; end if;
  perform vx.e2e_check(c, me, x ->> 'sealed');
  if f is not null and f not like c || '/' || me || '/%' then raise exception 'fichier refusé' using errcode = '42501'; end if;
  if mins is not null and mins not in (15, 60, 480) then raise exception 'durée invalide' using errcode = '22023'; end if;
  m := vx.post_message(i, c, vx.e2e_text(), 'text', case when f is not null and x ->> 'once' = 'true' then '{"once": true}'::jsonb else '{}'::jsonb end, (x ->> 'reply')::uuid,
    coalesce((x ->> 'ttl')::int, (select ttl_seconds from public.conversations where id = c)), x ->> 'sealed', (x ->> 'choices')::int);
  if f is not null then insert into public.attachments (message_id, path, mime, size) values (m.id, f, 'application/octet-stream', (x ->> 'size')::bigint) on conflict (path) do nothing; end if;
  if mins is not null then insert into public.live_locations (message_id, user_id, lat, lng, ends_at, sealed) values (m.id, me, 0, 0, now() + make_interval(mins => mins), x ->> 'spot') on conflict (message_id) do nothing; end if;
  return m;
end $$;
revoke execute on function vx.post_message(uuid, uuid, text, text, jsonb, uuid, int, text, int), vx.send_sealed(jsonb) from public, anon, authenticated;
create or replace function public.send_batch(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare x jsonb; m public.messages; r jsonb := '[]';
begin
  perform vx.require_active();
  if jsonb_typeof(p) <> 'array' or jsonb_array_length(p) not between 1 and 20 then raise exception 'envoi invalide' using errcode = '22023'; end if;
  for x in select value from jsonb_array_elements(p) with ordinality order by ordinality loop
    begin
      if x ? 'sealed' then m := vx.send_sealed(x);
      else
        if coalesce(x ->> 'kind', 'text') in ('image', 'video', 'voice', 'file') then raise exception 'type invalide' using errcode = '22023'; end if;
        m := public.send_message((x ->> 'id')::uuid, (x ->> 'conv')::uuid, coalesce(x ->> 'body', ''), coalesce(x ->> 'kind', 'text'), coalesce(x -> 'payload', '{}'), (x ->> 'reply')::uuid,
          coalesce((x ->> 'ttl')::int, (select ttl_seconds from public.conversations where id = (x ->> 'conv')::uuid))); -- messages temporaires : la durée de la discussion s'applique toujours
      end if;
      r := r || jsonb_build_object('id', m.id, 'at', m.created_at, 'exp', m.expires_at);
    exception when others then r := r || jsonb_build_object('id', x ->> 'id', 'code', sqlstate, 'err', sqlerrm);
    end;
  end loop;
  return r;
end $$;
create function public.edit_sealed(m uuid, p_sealed text) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := vx.require_active(); c uuid;
begin
  select conversation_id into c from public.messages where id = m and sender_id = me and sealed is not null; perform vx.e2e_check(c, me, p_sealed);
  update public.messages set sealed = p_sealed, edited_at = now() where id = m and sender_id = me and sealed is not null and choices is null and deleted_at is null and created_at > now() - interval '15 minutes' and vx.can_post(conversation_id, me);
  if not found then raise exception 'modification impossible' using errcode = '42501'; end if;
end $$;
create or replace function public.edit_message(m uuid, p_body text) returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.messages set body = p_body, edited_at = now() where id = m and sender_id = auth.uid() and kind = 'text' and sealed is null and deleted_at is null and created_at > now() - interval '15 minutes' and trim(p_body) <> '' and vx.can_post(conversation_id, auth.uid());
  if not found then raise exception 'modification impossible' using errcode = '42501'; end if;
end $$;
create function public.sealed_poster(m uuid, p_thumb text) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := vx.require_active();
begin
  if p_thumb is null or char_length(p_thumb) not between 100 and 64000 or p_thumb !~ '^1\.[0-9a-f-]{36}\.[0-9a-f-]{36}\.[A-Za-z0-9+/]+=*$' then raise exception 'aperçu invalide' using errcode = '22023'; end if;
  update public.messages set sealed_thumb = p_thumb where id = m and sender_id = me and sealed is not null and deleted_at is null and sealed_thumb is null;
end $$;
create function public.move_live_sealed(m uuid, p_sealed text) returns boolean language plpgsql security definer set search_path = '' as $$
declare me uuid := vx.require_active(); c uuid := (select conversation_id from public.messages where id = m and sender_id = me and sealed is not null and deleted_at is null);
begin
  if c is null then return false; end if; perform vx.e2e_check(c, me, p_sealed);
  update public.live_locations l set sealed = p_sealed, updated_at = now() from public.messages x where l.message_id = m and x.id = m and x.deleted_at is null and x.sealed is not null and l.user_id = auth.uid() and l.ends_at > now() and vx.can_post(x.conversation_id, auth.uid());
  return found;
end $$;
create or replace function public.vote_poll(m uuid, p_choice int) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform vx.require_active();
  if not exists (select 1 from public.messages x where x.id = m and (x.kind = 'poll' or x.choices is not null) and x.deleted_at is null and vx.is_member(x.conversation_id) and p_choice >= 0 and p_choice < coalesce(x.choices, jsonb_array_length(x.payload -> 'options'))) then raise exception 'vote impossible' using errcode = '42501'; end if;
  insert into public.poll_votes values (m, auth.uid(), p_choice) on conflict (message_id, user_id) do update set choice = excluded.choice;
end $$;
/* La liste d'accueil, avec le dernier message fermé : le téléphone l'ouvre lui-même */
create function public.inbox_sealed() returns table (id uuid, type text, title text, avatar_path text, ttl_seconds int, last_message_at timestamptz, last_id uuid, last_body text, last_kind text, last_sender uuid, last_deleted boolean, last_state text, unread bigint, other_id uuid, member_count bigint, pinned_at timestamptz, archived_at timestamptz, muted_until timestamptz, cleared_at timestamptz, favorite boolean, last_sealed text, e2e_at timestamptz)
  language sql stable security definer set search_path = '' as $$
  select i.*, l.sealed, v.e2e_at from public.inbox() i join public.conversations v on v.id = i.id left join public.messages l on l.id = i.last_id order by i.pinned_at desc nulls last, i.last_message_at desc $$;

-- ---------- Alertes ----------
create or replace function public.alert_open(h text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare k public.alert_keys := vx.use_alert(h); m public.messages; v public.conversations; c public.calls; mine text; s uuid; p public.profiles; canal boolean := false; voir boolean; b public.e2e_boxes;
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
  -- Message fermé : sa clé, dans la boîte de ce téléphone, et les appareils qui permettent de vérifier d'où il vient
  if m.sealed is not null then select x.* into b from public.e2e_boxes x join public.e2e_devices d on d.id = x.device_id join public.device_tokens t on t.session_id = d.session_id where t.token = k.token and x.key_id = split_part(m.sealed, '.', 2)::uuid limit 1; end if;
  return jsonb_build_object('name', p.name, 'from', p.id, 'photo', case when vx.allowed(p.id, k.user_id, 'photo') then p.avatar_path end, 'preview', voir)
    || case when m.id is null then jsonb_build_object('video', c.video, 'group', c.is_group) else jsonb_build_object('message', to_jsonb(m) - 'thumb' - 'sealed_thumb', 'direct', v.type = 'direct', 'title', v.title, 'reply', vx.can_post(v.id, k.user_id)) end
    || case when m.sealed is null then '{}'::jsonb else jsonb_build_object('me', k.user_id, 'cleEnCours', vx.e2e_current(v.id), 'boite', case when b.key_id is not null then jsonb_build_object('kid', b.key_id, 'from', b.by_device, 'box', b.box) end,
      'appareils', coalesce((select jsonb_agg(vx.e2e_show(d)) from public.e2e_devices d where d.id = b.by_device or d.id = split_part(m.sealed, '.', 3)::uuid), '[]'::jsonb)) end;
end $$;
create function public.alert_reply_sealed(h text, p_id uuid, p_sealed text) returns uuid language plpgsql security definer set search_path = '' as $$
declare k public.alert_keys := vx.use_alert(h); c uuid;
begin
  if k.message_id is null or k.uses >= 30 then raise exception 'réponse refusée' using errcode = '22023'; end if;
  select conversation_id into c from public.messages where id = k.message_id;
  perform vx.send_sealed(jsonb_build_object('id', p_id, 'conv', c, 'sealed', p_sealed)); perform public.mark_read(c);
  update public.alert_keys set uses = uses + 1 where hash = h; return k.user_id;
end $$;

-- ---------- Signalements ----------
/* Message fermé : le texte joint est celui que la personne qui signale a lu sur son téléphone, le serveur ne peut pas le vérifier. Il le dit. */
create or replace function vx.report_fill() returns trigger language plpgsql security definer set search_path = '' as $$
declare m public.messages; s public.stories; joined jsonb := new.copy;
begin
  if (select count(*) from public.reports where reporter_id = new.reporter_id and created_at > now() - interval '1 day') >= 40 then raise exception 'trop de demandes aujourd''hui' using errcode = '54000'; end if;
  new.copy := null;
  if new.target_type = 'message' then
    select * into m from public.messages where id = new.target_id and vx.is_member(conversation_id, new.reporter_id);
    new.about := m.sender_id;
    -- Le message signalé et, au plus, les quatre précédents de la même personne dans cette discussion : jamais ceux des autres
    if joined is not null and m.id is not null then
      new.copy := jsonb_build_object('messages', (select jsonb_agg(case when x.sealed is null then jsonb_build_object('id', x.id, 'kind', x.kind, 'body', left(x.body, 2000), 'at', x.created_at, 'name', x.payload ->> 'name')
          else jsonb_build_object('id', x.id, 'kind', left(coalesce(joined -> 'lus' -> x.id::text ->> 'kind', 'text'), 20), 'body', left(coalesce(joined -> 'lus' -> x.id::text ->> 'body', ''), 2000), 'at', x.created_at, 'name', left(joined -> 'lus' -> x.id::text ->> 'name', 200), 'fourni', true) end order by x.created_at)
        from (select * from public.messages where conversation_id = m.conversation_id and sender_id = m.sender_id and created_at <= m.created_at and deleted_at is null order by created_at desc limit 5) x), 'image', left(joined ->> 'image', 150000));
    end if;
  elsif new.target_type = 'story' then
    select * into s from public.stories where id = new.target_id; new.about := s.user_id;
    if joined is not null and s.id is not null then new.copy := jsonb_build_object('messages', jsonb_build_array(jsonb_build_object('id', s.id, 'kind', s.kind, 'body', s.body, 'at', s.created_at)), 'image', left(joined ->> 'image', 150000)); end if;
  elsif new.target_type = 'community' then new.about := (select owner_id from public.communities where id = new.target_id);
  elsif new.target_type = 'user' then new.about := (select id from public.profiles where id = new.target_id);
  end if;
  return new;
end $$;

revoke execute on function public.e2e_register(uuid, text, text, text), public.e2e_state(uuid[]), public.e2e_key(uuid, uuid, jsonb, boolean, uuid), public.e2e_share(uuid, jsonb), public.e2e_boxes_of(uuid[]), public.e2e_devices_of(uuid[]), public.e2e_people(uuid),
  public.edit_sealed(uuid, text), public.sealed_poster(uuid, text), public.move_live_sealed(uuid, text), public.inbox_sealed() from public, anon;
revoke execute on function public.alert_reply_sealed(text, uuid, text) from public, anon, authenticated; grant execute on function public.alert_reply_sealed(text, uuid, text) to service_role;
