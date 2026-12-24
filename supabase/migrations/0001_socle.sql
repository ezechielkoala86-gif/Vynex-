-- Vynex 1/7 : comptes, profils, confidentialité, amis, blocages, signalements
-- Principe : les tables se lisent sous RLS ; toute écriture sensible passe par une fonction qui vérifie les droits.
-- Fonctions internes : le schéma vx n'est pas exposé par l'API, seules les règles RLS s'en servent
create schema vx;

create type public.audience as enum ('everyone', 'friends', 'friends_except', 'nobody');
create type public.presence as enum ('online', 'away', 'busy', 'dnd', 'invisible');

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  username text unique check (username ~ '^[a-z0-9_.]{3,24}$'),
  name text not null default '' check (char_length(name) <= 60),
  bio text not null default '' check (char_length(bio) <= 160),
  status_text text not null default '' check (char_length(status_text) <= 60),
  presence public.presence not null default 'online',
  avatar_path text, cover_path text, phone text,
  last_seen_at timestamptz,
  created_at timestamptz not null default now()
);
-- Données que personne d'autre ne lit
create table public.accounts_private (
  user_id uuid primary key references public.profiles on delete cascade,
  birth_date date,
  onboarded_at timestamptz,
  role text not null default 'user' check (role in ('user', 'moderator', 'admin')),
  suspended_until timestamptz
);
create table public.user_settings (
  user_id uuid primary key references public.profiles on delete cascade,
  prefs jsonb not null default '{}' check (jsonb_typeof(prefs) = 'object' and pg_column_size(prefs) < 16384),
  updated_at timestamptz not null default now()
);
create table public.privacy_settings (
  user_id uuid primary key references public.profiles on delete cascade,
  photo public.audience not null default 'everyone',
  bio public.audience not null default 'everyone',
  online public.audience not null default 'friends',
  last_seen public.audience not null default 'friends',
  stories public.audience not null default 'friends',
  phone public.audience not null default 'nobody',
  messages public.audience not null default 'friends',
  calls public.audience not null default 'friends',
  groups public.audience not null default 'friends',
  excluded uuid[] not null default '{}' check (cardinality(excluded) <= 500),
  read_receipts boolean not null default true,
  typing boolean not null default true
);
create table public.friendships (
  a uuid not null references public.profiles on delete cascade,
  b uuid not null references public.profiles on delete cascade,
  created_at timestamptz not null default now(),
  primary key (a, b), check (a < b)
);
create index on public.friendships (b);
create table public.friend_requests (
  from_id uuid not null references public.profiles on delete cascade,
  to_id uuid not null references public.profiles on delete cascade,
  created_at timestamptz not null default now(),
  primary key (from_id, to_id), check (from_id <> to_id)
);
create index on public.friend_requests (to_id);
create table public.blocked_users (
  blocker_id uuid not null references public.profiles on delete cascade,
  blocked_id uuid not null references public.profiles on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id), check (blocker_id <> blocked_id)
);
create index on public.blocked_users (blocked_id);
create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid default auth.uid() references public.profiles on delete set null,
  target_type text not null check (target_type in ('user', 'message', 'story', 'community', 'bug', 'suggestion')),
  target_id uuid,
  reason text not null check (char_length(reason) between 3 and 1000),
  status text not null default 'open' check (status in ('open', 'reviewing', 'closed')),
  created_at timestamptz not null default now()
);
create table public.device_tokens (
  token text primary key check (char_length(token) <= 400),
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  platform text not null default 'android' check (platform in ('android', 'ios', 'web')),
  updated_at timestamptz not null default now()
);
create index on public.device_tokens (user_id);
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles on delete cascade,
  kind text not null, actor_id uuid references public.profiles on delete cascade,
  data jsonb not null default '{}', read_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.notifications (user_id, created_at desc);

-- ── Droits ────────────────────────────────────────────────────────────────
create function vx.are_friends(x uuid, y uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.friendships where a = least(x, y) and b = greatest(x, y)) $$;
create function vx.is_blocked(x uuid, y uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.blocked_users where (blocker_id = x and blocked_id = y) or (blocker_id = y and blocked_id = x)) $$;
create function vx.is_minor(u uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select coalesce((select birth_date > (current_date - interval '18 years') from public.accounts_private where user_id = u), false) $$;
create function vx.is_active(u uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.accounts_private where user_id = u and onboarded_at is not null and (suspended_until is null or suspended_until < now())) $$;
create function vx.has_role(r text) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.accounts_private where user_id = auth.uid() and (role = 'admin' or role = r)) $$;

-- Cœur de la confidentialité : « viewer peut-il faire what avec owner ? »
-- Un compte mineur n'est jamais ouvert au-delà de ses amis.
create function vx.allowed(owner uuid, viewer uuid, what text) returns boolean language plpgsql stable security definer set search_path = '' as $$
declare p public.privacy_settings; a public.audience;
begin
  if owner = viewer then return true; end if;
  if viewer is null or vx.is_blocked(owner, viewer) then return false; end if;
  select * into p from public.privacy_settings where user_id = owner;
  if not found then return false; end if;
  a := case what when 'photo' then p.photo when 'bio' then p.bio when 'online' then p.online when 'last_seen' then p.last_seen when 'stories' then p.stories
    when 'phone' then p.phone when 'messages' then p.messages when 'calls' then p.calls when 'groups' then p.groups else 'nobody'::public.audience end;
  if a = 'nobody' then return false; end if;
  if a = 'everyone' and not vx.is_minor(owner) then return true; end if;
  return vx.are_friends(owner, viewer) and not (a = 'friends_except' and viewer = any (p.excluded));
end $$;

-- Seule porte d'entrée vers le profil des autres : chaque champ est masqué selon ses réglages
create view public.visible_profiles with (security_barrier = true) as
select p.id, p.username, p.name, p.created_at, vx.are_friends(p.id, auth.uid()) as is_friend,
  case when vx.allowed(p.id, auth.uid(), 'photo') then p.avatar_path end as avatar_path,
  case when vx.allowed(p.id, auth.uid(), 'photo') then p.cover_path end as cover_path,
  case when vx.allowed(p.id, auth.uid(), 'bio') then p.bio end as bio,
  case when vx.allowed(p.id, auth.uid(), 'phone') then p.phone end as phone,
  case when vx.allowed(p.id, auth.uid(), 'online') and (p.presence <> 'invisible' or p.id = auth.uid()) then p.presence end as presence,
  case when vx.allowed(p.id, auth.uid(), 'online') then p.status_text end as status_text,
  case when vx.allowed(p.id, auth.uid(), 'last_seen') and (p.presence <> 'invisible' or p.id = auth.uid()) then p.last_seen_at end as last_seen_at
from public.profiles p
where auth.uid() is not null and (p.id = auth.uid() or (vx.is_active(p.id) and not vx.is_blocked(p.id, auth.uid())));

-- ── Inscription ───────────────────────────────────────────────────────────
create function public.on_signup() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, name) values (new.id, left(coalesce(new.raw_user_meta_data ->> 'name', new.raw_user_meta_data ->> 'full_name', ''), 60));
  insert into public.accounts_private (user_id) values (new.id);
  insert into public.user_settings (user_id) values (new.id);
  insert into public.privacy_settings (user_id) values (new.id);
  return new;
end $$;
create trigger on_signup after insert on auth.users for each row execute function public.on_signup();

create function public.username_available(u text) returns boolean language sql stable security definer set search_path = '' as
$$ select lower(u) ~ '^[a-z0-9_.]{3,24}$' and lower(u) not in ('vynex', 'admin', 'support', 'moderateur', 'securite', 'aide')
     and not exists (select 1 from public.profiles where username = lower(u) and id is distinct from auth.uid()) $$;

create function public.complete_onboarding(p_name text, p_username text, p_birth date, p_bio text default '') returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'non connecté' using errcode = '28000'; end if;
  if char_length(trim(p_name)) < 2 then raise exception 'nom trop court' using errcode = '22023'; end if;
  if p_birth is null or p_birth > current_date - interval '13 years' or p_birth < date '1900-01-01' then raise exception 'Vynex est réservé aux personnes de 13 ans et plus' using errcode = '22023'; end if;
  if not public.username_available(p_username) then raise exception 'identifiant indisponible' using errcode = '23505'; end if;
  if exists (select 1 from public.accounts_private where user_id = auth.uid() and onboarded_at is not null) then raise exception 'profil déjà créé' using errcode = '22023'; end if;
  update public.profiles set name = left(trim(p_name), 60), username = lower(p_username), bio = left(coalesce(p_bio, ''), 160) where id = auth.uid();
  update public.accounts_private set birth_date = p_birth, onboarded_at = now() where user_id = auth.uid();
end $$;

-- ── Amis et blocages ──────────────────────────────────────────────────────
create function vx.require_active() returns uuid language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'non connecté' using errcode = '28000'; end if;
  if not vx.is_active(auth.uid()) then raise exception 'compte incomplet ou suspendu' using errcode = '42501'; end if;
  return auth.uid();
end $$;

-- Recherche : début d'identifiant ou de nom. Un mineur n'apparaît qu'avec son identifiant exact.
create function public.search_profiles(q text) returns setof public.visible_profiles language sql stable security definer set search_path = '' as $$
  select v.* from public.visible_profiles v
  where char_length(trim(q)) >= 2 and v.id <> auth.uid()
    and (v.username = lower(trim(both '@ ' from q)) or (not vx.is_minor(v.id) or v.is_friend) and
      (starts_with(v.username, lower(trim(both '@ ' from q))) or position(lower(trim(q)) in lower(v.name)) > 0))
  order by (v.username = lower(trim(both '@ ' from q))) desc, v.is_friend desc, v.username limit 20 $$;

create function public.send_friend_request(target uuid) returns text language plpgsql security definer set search_path = '' as $$
declare me uuid := vx.require_active();
begin
  if target = me or not vx.is_active(target) or vx.is_blocked(me, target) then raise exception 'demande impossible' using errcode = '42501'; end if;
  if vx.are_friends(me, target) then return 'friends'; end if;
  if exists (select 1 from public.friend_requests where from_id = target and to_id = me) then
    perform public.answer_friend_request(target, true); return 'friends';
  end if;
  if (select count(*) from public.friend_requests where from_id = me and created_at > now() - interval '1 day') >= 50 then raise exception 'trop de demandes aujourd''hui' using errcode = '54000'; end if;
  insert into public.friend_requests values (me, target) on conflict do nothing;
  if found then insert into public.notifications (user_id, kind, actor_id) values (target, 'friend_request', me); end if;
  return 'sent';
end $$;
create function public.answer_friend_request(sender uuid, accept boolean) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := vx.require_active();
begin
  delete from public.friend_requests where from_id = sender and to_id = me;
  if not found then raise exception 'demande introuvable' using errcode = 'P0002'; end if;
  if accept and not vx.is_blocked(me, sender) then
    delete from public.friend_requests where from_id = me and to_id = sender;
    insert into public.friendships (a, b) values (least(me, sender), greatest(me, sender)) on conflict do nothing;
    insert into public.notifications (user_id, kind, actor_id) values (sender, 'friend_accepted', me);
  end if;
end $$;
create function public.remove_friend(other uuid) returns void language sql security definer set search_path = '' as
$$ delete from public.friendships where a = least(auth.uid(), other) and b = greatest(auth.uid(), other) $$;
create function public.on_block() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.friendships where a = least(new.blocker_id, new.blocked_id) and b = greatest(new.blocker_id, new.blocked_id);
  delete from public.friend_requests where (from_id, to_id) in ((new.blocker_id, new.blocked_id), (new.blocked_id, new.blocker_id));
  return new;
end $$;
create trigger on_block after insert on public.blocked_users for each row execute function public.on_block();

-- ── RLS ───────────────────────────────────────────────────────────────────
alter table public.profiles enable row level security;
alter table public.accounts_private enable row level security;
alter table public.user_settings enable row level security;
alter table public.privacy_settings enable row level security;
alter table public.friendships enable row level security;
alter table public.friend_requests enable row level security;
alter table public.blocked_users enable row level security;
alter table public.reports enable row level security;
alter table public.device_tokens enable row level security;
alter table public.notifications enable row level security;

create policy own_read on public.profiles for select to authenticated using (id = auth.uid());
create policy own_edit on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
create policy own_read on public.accounts_private for select to authenticated using (user_id = auth.uid());
create policy own_read on public.user_settings for select to authenticated using (user_id = auth.uid());
create policy own_edit on public.user_settings for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy own_read on public.privacy_settings for select to authenticated using (user_id = auth.uid());
create policy own_edit on public.privacy_settings for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy mine on public.friendships for select to authenticated using (auth.uid() in (a, b));
create policy mine on public.friend_requests for select to authenticated using (auth.uid() in (from_id, to_id));
create policy cancel on public.friend_requests for delete to authenticated using (from_id = auth.uid());
create policy mine on public.blocked_users for all to authenticated using (blocker_id = auth.uid()) with check (blocker_id = auth.uid());
create policy send on public.reports for insert to authenticated with check (reporter_id = auth.uid() and status = 'open');
create policy read on public.reports for select to authenticated using (reporter_id = auth.uid() or vx.has_role('moderator'));
create policy mine on public.device_tokens for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy mine on public.notifications for select to authenticated using (user_id = auth.uid());
create policy mark_read on public.notifications for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy remove on public.notifications for delete to authenticated using (user_id = auth.uid());
