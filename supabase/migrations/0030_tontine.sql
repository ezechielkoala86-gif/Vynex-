-- Carnet de tontine d'un groupe : qui touche à quel tour, qui a donné. Vynex ne reçoit ni n'envoie d'argent.
create table public.tontines (
  conversation_id uuid primary key references public.conversations(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  amount bigint not null check (amount between 1 and 1000000000),
  currency text not null default 'FCFA' check (char_length(currency) between 1 and 8),
  members uuid[] not null check (cardinality(members) between 2 and 60),
  round int not null default 1,
  paid uuid[] not null default '{}',
  history jsonb not null default '[]',
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now());
alter table public.tontines enable row level security;
revoke all on public.tontines from anon, authenticated;
grant select on public.tontines to authenticated;
create policy member_read on public.tontines for select to authenticated using (vx.is_member(conversation_id));
create policy mfa on public.tontines as restrictive for all to authenticated using ((select vx.mfa_ok())) with check ((select vx.mfa_ok()));

-- Seul un membre du groupe compte : celui qui a créé le carnet, ou un responsable du groupe, le tient
create function vx.tontine_boss(c uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select vx.mfa_ok() and exists (select 1 from public.conversation_members m join public.conversations v on v.id = m.conversation_id
    where m.conversation_id = c and m.user_id = auth.uid() and v.type = 'group'
      and (m.role in ('owner', 'admin') or exists (select 1 from public.tontines t where t.conversation_id = c and t.created_by = auth.uid()))) $$;
revoke execute on function vx.tontine_boss(uuid) from public, anon;

create function public.tontine_create(c uuid, p_name text, p_amount bigint, p_currency text, p_members uuid[]) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not vx.mfa_ok() or not exists (select 1 from public.conversation_members m join public.conversations v on v.id = m.conversation_id where m.conversation_id = c and m.user_id = auth.uid() and v.type = 'group') then
    raise exception 'réservé aux membres du groupe' using errcode = '42501'; end if;
  if cardinality(p_members) <> (select count(distinct x) from unnest(p_members) x)
     or exists (select 1 from unnest(p_members) x where not exists (select 1 from public.conversation_members m where m.conversation_id = c and m.user_id = x)) then
    raise exception 'participants refusés' using errcode = '22023'; end if;
  if exists (select 1 from public.tontines t where t.conversation_id = c) then raise exception 'ce groupe a déjà une tontine' using errcode = '23505'; end if;
  insert into public.tontines (conversation_id, name, amount, currency, members, created_by) values (c, trim(p_name), p_amount, trim(p_currency), p_members, auth.uid());
end $$;

create function public.tontine_mark(c uuid, p_user uuid, p_paid boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not vx.tontine_boss(c) then raise exception 'réservé aux responsables de la tontine' using errcode = '42501'; end if;
  update public.tontines set paid = case when p_paid then array_append(array_remove(paid, p_user), p_user) else array_remove(paid, p_user) end
  where conversation_id = c and p_user = any(members);
end $$;

-- « p_round » : deux téléphones qui touchent en même temps n'avancent que d'un tour
create function public.tontine_next(c uuid, p_round int) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not vx.tontine_boss(c) then raise exception 'réservé aux responsables de la tontine' using errcode = '42501'; end if;
  update public.tontines set history = history || jsonb_build_object('round', round, 'who', members[round], 'paid', to_jsonb(paid), 'at', now()), round = round + 1, paid = '{}'
  where conversation_id = c and round = p_round and round <= cardinality(members);
end $$;

create function public.tontine_delete(c uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not vx.tontine_boss(c) then raise exception 'réservé aux responsables de la tontine' using errcode = '42501'; end if;
  delete from public.tontines where conversation_id = c;
end $$;

revoke execute on function public.tontine_create(uuid, text, bigint, text, uuid[]), public.tontine_mark(uuid, uuid, boolean), public.tontine_next(uuid, int), public.tontine_delete(uuid) from public, anon;
grant execute on function public.tontine_create(uuid, text, bigint, text, uuid[]), public.tontine_mark(uuid, uuid, boolean), public.tontine_next(uuid, int), public.tontine_delete(uuid) to authenticated;
