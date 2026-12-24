-- Vynex 6/7 : abonnements et Vynex AI. Le client lit, seul le serveur écrit.
create table public.plans (
  id text primary key, name text not null, price_fcfa int not null check (price_fcfa >= 0),
  max_file_mb int not null, max_video_height int not null, ai_daily_limit int not null, features jsonb not null default '[]', active boolean not null default true
);
insert into public.plans values
  ('free', 'Vynex Gratuit', 0, 100, 720, 10, '["Messages illimités", "Appels audio et vidéo", "Stories", "Groupes"]', true),
  ('plus', 'Vynex Plus', 1500, 1024, 1080, 100, '["Thèmes supplémentaires", "Personnalisation avancée"]', true),
  ('premium', 'Vynex Premium', 3500, 2048, 1080, 300, '["Badge Premium", "Thèmes exclusifs", "Profil personnalisé", "Fonctionnalités expérimentales"]', true);
create table public.subscriptions (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles on delete cascade,
  plan_id text not null references public.plans, provider text not null check (provider in ('google_play', 'app_store', 'web')),
  provider_ref text not null, status text not null check (status in ('active', 'grace', 'cancelled', 'expired')),
  current_period_end timestamptz not null, updated_at timestamptz not null default now(), unique (provider, provider_ref)
);
create index on public.subscriptions (user_id, current_period_end desc);
create table public.payments (
  id uuid primary key default gen_random_uuid(), user_id uuid references public.profiles on delete set null,
  subscription_id uuid references public.subscriptions on delete set null, provider text not null, provider_ref text not null,
  amount int not null, currency text not null default 'XOF', status text not null check (status in ('paid', 'refunded', 'failed')),
  created_at timestamptz not null default now(), unique (provider, provider_ref)
);
create function public.my_plan(u uuid default auth.uid()) returns public.plans language sql stable security definer set search_path = '' as $$
  select p.* from public.plans p where p.id = coalesce((select s.plan_id from public.subscriptions s join public.plans q on q.id = s.plan_id
    where s.user_id = u and s.current_period_end > now() and s.status <> 'expired' order by q.price_fcfa desc limit 1), 'free') $$;
create table public.ai_conversations (
  id uuid primary key default gen_random_uuid(), user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  title text not null default '' check (char_length(title) <= 120), messages jsonb not null default '[]',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.ai_usage (user_id uuid not null references public.profiles on delete cascade, day date not null default current_date, count int not null default 0, primary key (user_id, day));
-- Réservé au serveur : consomme un crédit IA et refuse au-delà de la limite de l'offre
create function public.use_ai_credit(u uuid) returns boolean language plpgsql security definer set search_path = '' as $$
declare lim int := (public.my_plan(u)).ai_daily_limit;
begin
  insert into public.ai_usage (user_id, count) values (u, 1) on conflict (user_id, day) do update set count = public.ai_usage.count + 1 where public.ai_usage.count < lim;
  return found;
end $$;
alter table public.plans enable row level security;
alter table public.subscriptions enable row level security;
alter table public.payments enable row level security;
alter table public.ai_conversations enable row level security;
alter table public.ai_usage enable row level security;
create policy read on public.plans for select to anon, authenticated using (active);
create policy mine on public.subscriptions for select to authenticated using (user_id = auth.uid());
create policy mine on public.payments for select to authenticated using (user_id = auth.uid());
create policy mine on public.ai_conversations for select to authenticated using (user_id = auth.uid());
create policy remove on public.ai_conversations for delete to authenticated using (user_id = auth.uid());
create policy mine on public.ai_usage for select to authenticated using (user_id = auth.uid());
