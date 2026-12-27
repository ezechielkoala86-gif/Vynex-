-- Vynex 21 : retrouver les personnes de son répertoire. Les numéros envoyés ne sont jamais enregistrés.
alter table public.privacy_settings add column find_by_phone boolean not null default true;
grant update (find_by_phone) on public.privacy_settings to authenticated;
-- Seul le nombre de numéros cherchés par jour est compté, contre le balayage de numéros
create table public.contact_checks (user_id uuid not null references public.profiles on delete cascade, day date not null default current_date, n int not null default 0, primary key (user_id, day));
alter table public.contact_checks enable row level security;
create policy mfa on public.contact_checks as restrictive for all to authenticated using ((select vx.mfa_ok())) with check ((select vx.mfa_ok()));
revoke all on public.contact_checks from anon, authenticated; grant all on public.contact_checks to service_role;
create function public.contacts_on_vynex(p_numbers text[]) returns table (id uuid, phone text) language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare me uuid := auth.uid(); asked int := coalesce(cardinality(p_numbers), 0); total int;
begin
  if me is null or not vx.mfa_ok() or not vx.is_active(me) then raise exception 'Terminez votre inscription.' using errcode = '42501'; end if;
  if asked > 1000 then raise exception 'Trop de numéros à la fois.' using errcode = '22023'; end if;
  insert into public.contact_checks as c (user_id, n) values (me, asked) on conflict (user_id, day) do update set n = c.n + excluded.n returning c.n into total;
  if total > 20000 then raise exception 'La recherche de contacts reprendra demain.' using errcode = '54000'; end if;
  return query select p.id, p.phone from public.profiles p join public.privacy_settings s on s.user_id = p.id
    where p.phone = any (p_numbers) and p.id <> me and s.find_by_phone and vx.is_active(p.id) and not vx.is_blocked(p.id, me) and (not vx.is_minor(p.id) or vx.are_friends(p.id, me));
end $$;
revoke execute on function public.contacts_on_vynex(text[]) from public, anon; grant execute on function public.contacts_on_vynex(text[]) to authenticated;
