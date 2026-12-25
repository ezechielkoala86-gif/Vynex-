-- Alertes quand l'app est fermée : un envoi au plus par message, et un téléphone n'appartient qu'à un compte.
create table public.push_sent (id uuid primary key, created_at timestamptz not null default now());
alter table public.push_sent enable row level security;
revoke all on public.push_sent from anon, authenticated;
grant all on public.push_sent to service_role;

create function public.save_device_token(p_token text, p_platform text default 'android') returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'connexion requise' using errcode = '42501'; end if;
  insert into public.device_tokens (token, user_id, platform) values (p_token, auth.uid(), p_platform)
    on conflict (token) do update set user_id = excluded.user_id, platform = excluded.platform, updated_at = now();
end $$;
revoke execute on function public.save_device_token(text, text) from public, anon;
grant execute on function public.save_device_token(text, text) to authenticated, service_role;
