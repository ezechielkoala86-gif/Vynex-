-- Vynex 23 : photos et vidéos à vue unique, position en direct, listes de diffusion

-- ---------- Vue unique ----------
-- Qui a ouvert quoi. Le chemin du fichier n'est jamais écrit dans le message.
create table public.once_views (
  message_id uuid not null references public.messages on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  opened_at timestamptz not null default now(),
  primary key (message_id, user_id)
);
alter table public.once_views enable row level security;
create policy member_read on public.once_views for select to authenticated using (vx.can_read_message(message_id));
create policy mfa on public.once_views as restrictive for all to authenticated using ((select vx.mfa_ok())) with check ((select vx.mfa_ok()));

create function vx.is_once(p_path text) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.attachments a join public.messages m on m.id = a.message_id where a.path = p_path and m.payload ->> 'once' = 'true') $$;
-- Le fichier ne se lit que dans les deux minutes qui suivent l'ouverture
create function vx.once_window(p_path text) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.attachments a join public.once_views v on v.message_id = a.message_id join public.messages m on m.id = a.message_id
     where a.path = p_path and v.user_id = auth.uid() and v.opened_at > now() - interval '2 minutes' and m.deleted_at is null and vx.is_member(m.conversation_id)) $$;
drop policy vx_file_read on storage.objects;
create policy vx_file_read on storage.objects for select to authenticated using (bucket_id = 'attachments' and
  case when vx.is_once(name) then vx.once_window(name)
  else ((storage.foldername(name))[2] = auth.uid()::text or exists (select 1 from public.attachments a where a.path = objects.name)) end);

create function public.send_once(p_id uuid, p_conversation uuid, p_kind text, p_path text, p_mime text, p_size bigint, p_width int default null, p_height int default null, p_duration real default null, p_ttl_seconds int default null)
returns public.messages language plpgsql security definer set search_path = '' as $$
declare m public.messages;
begin
  if p_kind not in ('image', 'video') then raise exception 'type invalide' using errcode = '22023'; end if;
  if p_path not like p_conversation || '/' || auth.uid() || '/%' then raise exception 'fichier refusé' using errcode = '42501'; end if;
  m := public.send_message(p_id, p_conversation, '', p_kind, jsonb_build_object('once', true, 'mime', p_mime, 'size', p_size, 'w', p_width, 'h', p_height, 'duration', p_duration), null, p_ttl_seconds);
  insert into public.attachments (message_id, path, mime, size, width, height, duration) values (m.id, p_path, p_mime, p_size, p_width, p_height, p_duration) on conflict (path) do nothing;
  return m;
end $$;
-- Rend le chemin une fois. Un nouvel essai reste possible pendant deux minutes si le téléchargement a échoué.
create function public.open_once(m uuid) returns text language plpgsql security definer set search_path = '' as $$
declare me uuid := vx.require_active(); x public.messages; p text; t timestamptz;
begin
  select * into x from public.messages where id = m and deleted_at is null and payload ->> 'once' = 'true' and (expires_at is null or expires_at > now());
  if x.id is null or not vx.is_member(x.conversation_id, me) or x.sender_id = me then raise exception 'ouverture impossible' using errcode = '42501'; end if;
  insert into public.once_views (message_id, user_id) values (m, me) on conflict do nothing;
  select opened_at into t from public.once_views where message_id = m and user_id = me;
  if t < now() - interval '2 minutes' then raise exception 'déjà ouverte' using errcode = '42501'; end if;
  select path into p from public.attachments where message_id = m limit 1;
  return p;
end $$;

-- ---------- Position en direct ----------
create table public.live_locations (
  message_id uuid primary key references public.messages on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  updated_at timestamptz not null default now(),
  ends_at timestamptz not null
);
create index on public.live_locations (user_id);
alter table public.live_locations enable row level security;
create policy member_read on public.live_locations for select to authenticated using (exists (select 1 from public.messages x where x.id = message_id and x.deleted_at is null and vx.is_member(x.conversation_id)));
create policy mfa on public.live_locations as restrictive for all to authenticated using ((select vx.mfa_ok())) with check ((select vx.mfa_ok()));

create function public.send_live(p_id uuid, p_conversation uuid, p_lat double precision, p_lng double precision, p_minutes int)
returns public.messages language plpgsql security definer set search_path = '' as $$
declare m public.messages; until timestamptz := now() + make_interval(mins => p_minutes);
begin
  if p_minutes not in (15, 60, 480) then raise exception 'durée invalide' using errcode = '22023'; end if;
  m := public.send_message(p_id, p_conversation, '', 'location', jsonb_build_object('lat', p_lat, 'lng', p_lng, 'live', until));
  insert into public.live_locations (message_id, user_id, lat, lng, ends_at) values (m.id, auth.uid(), p_lat, p_lng, until) on conflict (message_id) do nothing;
  return m;
end $$;
-- Faux = le partage est fini : le téléphone arrête de suivre
create function public.move_live(m uuid, p_lat double precision, p_lng double precision) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  perform vx.require_active();
  update public.live_locations l set lat = p_lat, lng = p_lng, updated_at = now() from public.messages x
    where l.message_id = m and x.id = m and x.deleted_at is null and l.user_id = auth.uid() and l.ends_at > now() and vx.can_post(x.conversation_id, auth.uid());
  return found;
end $$;
create function public.stop_live(m uuid) returns void language sql security definer set search_path = '' as
$$ update public.live_locations set ends_at = now() where message_id = m and user_id = auth.uid() and ends_at > now() $$;

-- ---------- Listes de diffusion ----------
create table public.broadcast_lists (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 60),
  members uuid[] not null check (cardinality(members) between 1 and 50),
  created_at timestamptz not null default now()
);
create index on public.broadcast_lists (owner_id);
alter table public.broadcast_lists enable row level security;
create policy mine on public.broadcast_lists for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy mfa on public.broadcast_lists as restrictive for all to authenticated using ((select vx.mfa_ok())) with check ((select vx.mfa_ok()));

-- ---------- Droits ----------
revoke all on public.once_views, public.live_locations, public.broadcast_lists from anon, authenticated;
grant select on public.once_views, public.live_locations, public.broadcast_lists to authenticated;
grant insert (name, members), update (name, members), delete on public.broadcast_lists to authenticated;
grant all on public.once_views, public.live_locations, public.broadcast_lists to service_role;
revoke execute on function vx.is_once(text), vx.once_window(text) from public, anon;
grant execute on function vx.is_once(text), vx.once_window(text) to authenticated, service_role;
do $$ declare f record; begin
  for f in select p.oid::regprocedure sig from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('send_once', 'open_once', 'send_live', 'move_live', 'stop_live') loop
    execute format('revoke execute on function %s from public, anon', f.sig);
    execute format('grant execute on function %s to authenticated, service_role', f.sig);
  end loop; end $$;
alter publication supabase_realtime add table public.once_views;
