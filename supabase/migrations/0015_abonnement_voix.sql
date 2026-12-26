-- Vynex 15 : un abonnement qui fait exactement ce qu'il annonce, et une voix naturelle limitée par offre
-- Caractères lus par la voix naturelle chaque mois. Le texte de l'offre est écrit à partir de ce chiffre.
alter table public.plans add column voice_chars int not null default 0 check (voice_chars >= 0);
alter table public.plans add column pay_info text check (char_length(pay_info) <= 600);
-- Réserve commune de l'offre gratuite : elle ne peut jamais épuiser la voix promise aux abonnés
alter table public.plans add column voice_pool int check (voice_pool >= 0);
update public.plans set voice_chars = 2000, voice_pool = 10000, max_file_mb = 50, features = '["Messagerie, groupes et stories", "Appels audio et vidéo", "Communautés"]' where id = 'free';
update public.plans set voice_chars = 20000, max_file_mb = 50, features = '["Modèle IA Avancé, pour les travaux longs et précis", "4 couleurs et 4 fonds de discussion exclusifs", "Badge Plus à côté de votre nom"]' where id = 'plus';
create table public.voice_usage (user_id uuid not null references public.profiles on delete cascade, month date not null default date_trunc('month', now())::date, chars int not null default 0 check (chars >= 0), primary key (user_id, month));
alter table public.voice_usage enable row level security;
create policy mine on public.voice_usage for select to authenticated using (user_id = auth.uid());
create policy mfa on public.voice_usage as restrictive for all to authenticated using ((select vx.mfa_ok())) with check ((select vx.mfa_ok()));
revoke all on public.voice_usage from anon, authenticated; grant select on public.voice_usage to authenticated; grant all on public.voice_usage to service_role;
create function vx.is_plus(u uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.subscriptions s where s.user_id = u and s.plan_id <> 'free' and s.status <> 'expired' and s.current_period_end > now()) $$;
grant execute on function vx.is_plus(uuid) to authenticated;
-- Réservé au serveur. n négatif : rend les caractères quand la lecture a échoué.
create function public.use_voice_chars(u uuid, n int) returns boolean language plpgsql security definer set search_path = '' as $$
declare p public.plans := public.my_plan(u); lim int := p.voice_chars;
begin
  if n < 0 then update public.voice_usage set chars = greatest(0, chars + n) where user_id = u and month = date_trunc('month', now())::date; return true; end if;
  if n > lim then return false; end if;
  if p.voice_pool is not null and n + coalesce((select sum(v.chars) from public.voice_usage v where v.month = date_trunc('month', now())::date and not vx.is_plus(v.user_id)), 0) > p.voice_pool then return false; end if;
  insert into public.voice_usage (user_id, chars) values (u, n) on conflict (user_id, month) do update set chars = public.voice_usage.chars + n where public.voice_usage.chars + n <= lim;
  return found;
end $$;
revoke execute on function public.use_voice_chars(uuid, int) from public, anon, authenticated; grant execute on function public.use_voice_chars(uuid, int) to service_role;

-- Badge Plus : visible par ceux qui voient déjà le profil
create or replace view public.visible_profiles with (security_barrier = true) as
select p.id, p.username, p.name, p.created_at, vx.are_friends(p.id, auth.uid()) as is_friend,
  case when vx.allowed(p.id, auth.uid(), 'photo') then p.avatar_path end as avatar_path,
  case when vx.allowed(p.id, auth.uid(), 'photo') then p.cover_path end as cover_path,
  case when vx.allowed(p.id, auth.uid(), 'bio') then p.bio end as bio,
  case when vx.allowed(p.id, auth.uid(), 'phone') then p.phone end as phone,
  case when vx.allowed(p.id, auth.uid(), 'online') and (p.presence <> 'invisible' or p.id = auth.uid()) then p.presence end as presence,
  case when vx.allowed(p.id, auth.uid(), 'online') then p.status_text end as status_text,
  case when vx.allowed(p.id, auth.uid(), 'last_seen') and (p.presence <> 'invisible' or p.id = auth.uid()) then p.last_seen_at end as last_seen_at,
  vx.is_plus(p.id) as plus
from public.profiles p
where auth.uid() is not null and (p.id = auth.uid() or (vx.is_active(p.id) and not vx.is_blocked(p.id, auth.uid())));

-- Achat : la personne paie le responsable, donne la référence, et Plus s'active seulement une fois le paiement vérifié
create table public.plus_requests (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles on delete cascade, months int not null check (months between 1 and 12),
  amount int not null check (amount > 0), ref text not null unique check (char_length(ref) between 4 and 60), status text not null default 'pending' check (status in ('pending', 'accepted', 'refused')), created_at timestamptz not null default now()
);
create index on public.plus_requests (status, created_at); create index on public.plus_requests (user_id);
alter table public.plus_requests enable row level security;
create policy mine on public.plus_requests for select to authenticated using (user_id = auth.uid());
create policy mfa on public.plus_requests as restrictive for all to authenticated using ((select vx.mfa_ok())) with check ((select vx.mfa_ok()));
revoke all on public.plus_requests from anon, authenticated; grant select on public.plus_requests to authenticated; grant all on public.plus_requests to service_role;
create function public.ask_plus(p_months int, p_ref text) returns uuid language plpgsql security definer set search_path = '' as $$
declare me uuid := vx.require_active(); p public.plans; r text := upper(regexp_replace(coalesce(p_ref, ''), '\s', '', 'g')); out uuid;
begin
  select * into p from public.plans where id = 'plus' and active;
  if p.price_fcfa is null or coalesce(p.pay_info, '') = '' then raise exception 'Vynex Plus n''est pas encore en vente' using errcode = '22023'; end if;
  if p_months is null or p_months not in (1, 3, 6, 12) then raise exception 'Durée invalide' using errcode = '22023'; end if;
  if char_length(r) not between 4 and 60 then raise exception 'Référence de paiement invalide' using errcode = '22023'; end if;
  if (select count(*) from public.plus_requests where user_id = me and status = 'pending') >= 2 then raise exception 'Vos demandes précédentes sont encore en vérification' using errcode = '54000'; end if;
  if exists (select 1 from public.plus_requests where ref = r) then raise exception 'Cette référence a déjà été envoyée' using errcode = '22023'; end if;
  insert into public.plus_requests (user_id, months, amount, ref) values (me, p_months, p_months * p.price_fcfa, r) returning id into out;
  return out;
end $$;
create function vx.add_plus(u uuid, m int, r text) returns uuid language plpgsql security definer set search_path = '' as $$
declare out uuid;
begin
  perform pg_advisory_xact_lock(hashtext('plus' || u::text));
  insert into public.subscriptions (user_id, plan_id, provider, provider_ref, status, current_period_end)
  values (u, 'plus', 'web', r, 'active', greatest(now(), coalesce((select max(current_period_end) from public.subscriptions where user_id = u and status <> 'expired'), now())) + make_interval(months => m)) returning id into out;
  return out;
end $$;
revoke execute on function vx.add_plus(uuid, int, text) from public, anon, authenticated;
create function public.admin_answer_plus(r uuid, yes boolean) returns void language plpgsql security definer set search_path = '' as $$
declare q public.plus_requests; s uuid;
begin
  if not vx.has_role('admin') then raise exception 'accès réservé' using errcode = '42501'; end if;
  update public.plus_requests set status = case when yes then 'accepted' else 'refused' end where id = r and status = 'pending' returning * into q;
  if not found then raise exception 'Demande déjà traitée' using errcode = '22023'; end if;
  if yes then s := vx.add_plus(q.user_id, q.months, q.ref); insert into public.payments (user_id, subscription_id, provider, provider_ref, amount, status) values (q.user_id, s, 'web', q.ref, q.amount, 'paid'); end if;
  insert into public.moderation_logs (actor_id, action, details) values (auth.uid(), case when yes then 'plus_accepted' else 'plus_refused' end, jsonb_build_object('request', r));
end $$;
-- Offert : aucun paiement n'est inscrit
create function public.admin_gift_plus(p_username text, p_months int) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid;
begin
  if not vx.has_role('admin') then raise exception 'accès réservé' using errcode = '42501'; end if;
  if p_months is null or p_months not between 1 and 12 then raise exception 'Durée invalide' using errcode = '22023'; end if;
  select id into u from public.profiles where username = lower(ltrim(trim(p_username), '@')); if u is null then raise exception 'Personne introuvable' using errcode = 'P0002'; end if;
  perform vx.add_plus(u, p_months, 'offert-' || gen_random_uuid());
  insert into public.moderation_logs (actor_id, action, details) values (auth.uid(), 'plus_gift', jsonb_build_object('user', u, 'months', p_months));
end $$;
-- Remboursement : arrête Plus. L'argent est rendu par le responsable, avec le moyen de paiement d'origine.
create function public.admin_refund_plus(s uuid) returns void language plpgsql security definer set search_path = '' as $$
declare x public.subscriptions;
begin
  if not vx.has_role('admin') then raise exception 'accès réservé' using errcode = '42501'; end if;
  select * into x from public.subscriptions where id = s and status <> 'expired'; if not found then raise exception 'Abonnement déjà arrêté' using errcode = '22023'; end if;
  if exists (select 1 from public.subscriptions where user_id = x.user_id and status <> 'expired' and current_period_end > x.current_period_end) then raise exception 'Arrêtez d''abord la période la plus récente' using errcode = '22023'; end if;
  update public.subscriptions set status = 'expired', updated_at = now() where id = s;
  update public.payments set status = 'refunded' where subscription_id = s and status = 'paid';
  insert into public.moderation_logs (actor_id, action, details) values (auth.uid(), 'plus_refund', jsonb_build_object('subscription', s));
end $$;
create function public.admin_set_plus(p_price int, p_info text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not vx.has_role('admin') then raise exception 'accès réservé' using errcode = '42501'; end if;
  if p_price is not null and p_price not between 100 and 1000000 then raise exception 'Prix invalide' using errcode = '22023'; end if;
  update public.plans set price_fcfa = p_price, pay_info = nullif(trim(p_info), '') where id = 'plus';
  insert into public.moderation_logs (actor_id, action, details) values (auth.uid(), 'plus_price', jsonb_build_object('price', p_price));
end $$;
create function public.admin_plus() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not vx.has_role('admin') then raise exception 'accès réservé' using errcode = '42501'; end if;
  return jsonb_build_object('attente', (select count(*) from public.plus_waitlist),
    'demandes', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'name', p.name, 'username', p.username, 'months', r.months, 'amount', r.amount, 'ref', r.ref, 'at', r.created_at) order by r.created_at) from public.plus_requests r join public.profiles p on p.id = r.user_id where r.status = 'pending'), '[]'),
    'abonnes', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'name', p.name, 'username', p.username, 'until', s.current_period_end, 'ref', s.provider_ref, 'amount', (select amount from public.payments y where y.subscription_id = s.id limit 1)) order by s.current_period_end desc) from public.subscriptions s join public.profiles p on p.id = s.user_id where s.status <> 'expired' and s.current_period_end > now()), '[]'));
end $$;
do $$ declare f record; begin
  for f in select p.oid::regprocedure sig from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('ask_plus', 'admin_answer_plus', 'admin_gift_plus', 'admin_refund_plus', 'admin_set_plus', 'admin_plus') loop
    execute format('revoke execute on function %s from public, anon', f.sig); execute format('grant execute on function %s to authenticated', f.sig);
  end loop; end $$;
