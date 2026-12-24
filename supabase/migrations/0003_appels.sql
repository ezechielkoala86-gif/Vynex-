-- Vynex 3/7 : appels et historique
create table public.calls (
  id uuid primary key default gen_random_uuid(),
  caller_id uuid not null references public.profiles on delete cascade,
  conversation_id uuid references public.conversations on delete set null,
  video boolean not null default true, is_group boolean not null default false,
  created_at timestamptz not null default now(), answered_at timestamptz, ended_at timestamptz
);
create table public.call_participants (
  call_id uuid not null references public.calls on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  status text not null default 'calling' check (status in ('caller', 'calling', 'ringing', 'accepted', 'declined', 'busy', 'missed', 'left')),
  updated_at timestamptz not null default now(),
  primary key (call_id, user_id)
);
create index on public.call_participants (user_id, updated_at desc);
create index on public.calls (caller_id, created_at desc);
create function vx.in_call(c uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.call_participants where call_id = c and user_id = auth.uid()) $$;

create function public.start_call(p_users uuid[], p_video boolean) returns uuid language plpgsql security definer set search_path = '' as $$
declare me uuid := vx.require_active(); u uuid[]; c uuid;
begin
  select array_agg(x) into u from (select distinct unnest(p_users) x) d where x <> me and vx.is_active(x) and vx.allowed(x, me, 'calls');
  if u is null then raise exception 'cette personne n''accepte pas tes appels' using errcode = '42501'; end if;
  if cardinality(u) > 11 then raise exception '12 personnes maximum' using errcode = '22023'; end if;
  if (select count(*) from public.calls where caller_id = me and created_at > now() - interval '1 minute') >= 6 then raise exception 'trop d''appels, patiente un instant' using errcode = '54000'; end if;
  insert into public.calls (caller_id, video, is_group) values (me, p_video, cardinality(u) > 1) returning id into c;
  insert into public.call_participants (call_id, user_id, status) select c, me, 'caller' union all select c, unnest(u), 'calling';
  return c;
end $$;
create function public.invite_to_call(c uuid, p_users uuid[]) returns uuid[] language plpgsql security definer set search_path = '' as $$
declare me uuid := vx.require_active(); added uuid[];
begin
  perform 1 from public.calls where id = c and ended_at is null for update;
  if not found or not exists (select 1 from public.call_participants where call_id = c and user_id = me and status in ('caller', 'accepted')) then raise exception 'rejoins d''abord l''appel' using errcode = '42501'; end if;
  if (select count(*) from public.call_participants where call_id = c) + cardinality(p_users) > 12 then raise exception 'appel complet' using errcode = '22023'; end if;
  with x as (insert into public.call_participants (call_id, user_id) select c, u from (select distinct unnest(p_users) u) d where vx.is_active(u) and vx.allowed(u, me, 'calls') on conflict do nothing returning user_id)
  select coalesce(array_agg(user_id), '{}') into added from x;
  if cardinality(added) > 0 then update public.calls set is_group = true where id = c; end if;
  return added;
end $$;
-- Répondre, refuser, quitter. Quand il ne reste personne, l'appel est clos.
create function public.set_call_status(c uuid, s text) returns void language plpgsql security definer set search_path = '' as $$
declare mine text; grp boolean; answered timestamptz; live int;
begin
  if s not in ('ringing', 'accepted', 'declined', 'busy', 'missed', 'left') then raise exception 'statut invalide' using errcode = '22023'; end if;
  select is_group, answered_at into grp, answered from public.calls where id = c and ended_at is null for update;
  if not found then return; end if;
  select status into mine from public.call_participants where call_id = c and user_id = auth.uid();
  if mine is null then raise exception 'accès refusé' using errcode = '42501'; end if;
  if mine in ('accepted', 'caller') and s <> 'left' then return; end if;
  if mine = s then return; end if;
  update public.call_participants set status = s, updated_at = now() where call_id = c and user_id = auth.uid();
  if s = 'accepted' then update public.calls set answered_at = coalesce(answered_at, now()) where id = c; end if;
  select count(*) into live from public.call_participants where call_id = c and status in ('caller', 'accepted', 'calling', 'ringing');
  if live < 2 or (s = 'left' and (not grp or (mine = 'caller' and answered is null))) then
    update public.call_participants set status = 'missed', updated_at = now() where call_id = c and status in ('calling', 'ringing');
    update public.calls set ended_at = now() where id = c;
  end if;
end $$;
alter table public.calls enable row level security;
alter table public.call_participants enable row level security;
create policy mine on public.calls for select to authenticated using (vx.in_call(id));
create policy mine on public.call_participants for select to authenticated using (vx.in_call(call_id));
