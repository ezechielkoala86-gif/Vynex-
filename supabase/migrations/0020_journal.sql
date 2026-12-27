-- Vynex 20 : journal technique (fermetures, erreurs, temps d'ouverture). Le téléphone écrit, seul le responsable lit.
create table public.app_journal (id bigint generated always as identity primary key, user_id uuid not null default auth.uid() references public.profiles on delete cascade, version text not null check (char_length(version) <= 20), device text not null default '' check (char_length(device) <= 80), start_ms int check (start_ms between 1 and 120000), entries jsonb not null default '[]' check (jsonb_typeof(entries) = 'array' and pg_column_size(entries) < 24000), created_at timestamptz not null default now());
create index app_journal_person on public.app_journal (user_id, created_at);
alter table public.app_journal enable row level security;
create policy add_own on public.app_journal for insert to authenticated with check (user_id = auth.uid());
create policy mfa on public.app_journal as restrictive for all to authenticated using ((select vx.mfa_ok())) with check ((select vx.mfa_ok()));
revoke all on public.app_journal from anon, authenticated; grant insert (version, device, start_ms, entries) on public.app_journal to authenticated; grant all on public.app_journal to service_role;
-- Au plus 40 rapports par personne et par jour, gardés 30 jours
create function vx.journal_room() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.app_journal where user_id = new.user_id and created_at < now() - interval '30 days';
  if (select count(*) from public.app_journal where user_id = new.user_id and created_at > now() - interval '1 day') >= 40 then return null; end if;
  return new;
end $$;
create trigger journal_room before insert on public.app_journal for each row execute function vx.journal_room();
