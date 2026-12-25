-- Vynex 12 : un échange vocal avec l'IA compte pour une demande au lieu de deux
alter table public.ai_usage add column voices int not null default 0;
-- Réservé au serveur : autorise une écoute tant qu'il reste une demande, avec un plafond de deux écoutes par demande de l'offre
create function public.use_voice_credit(u uuid) returns boolean language plpgsql security definer set search_path = '' as $$
declare lim int := (public.my_plan(u)).ai_daily_limit;
begin
  insert into public.ai_usage (user_id, count, voices) values (u, 0, 1) on conflict (user_id, day) do update set voices = public.ai_usage.voices + 1 where public.ai_usage.count < lim and public.ai_usage.voices < lim * 2;
  return found;
end $$;
revoke execute on function public.use_voice_credit(uuid) from public, anon, authenticated;
grant execute on function public.use_voice_credit(uuid) to service_role;
