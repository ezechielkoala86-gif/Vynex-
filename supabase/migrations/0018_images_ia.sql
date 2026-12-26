-- Vynex 18 : Vynex AI crée des images. Limite par mois selon l'offre, avec une réserve commune pour l'offre gratuite.
alter table public.plans add column images_month int not null default 0 check (images_month >= 0);
alter table public.plans add column image_pool int check (image_pool >= 0);
update public.plans set images_month = 5, image_pool = 400 where id = 'free'; update public.plans set images_month = 60 where id = 'plus';
create table public.image_usage (user_id uuid not null references public.profiles on delete cascade, month date not null default date_trunc('month', now())::date, count int not null default 0 check (count >= 0), primary key (user_id, month));
alter table public.image_usage enable row level security;
create policy mine on public.image_usage for select to authenticated using (user_id = auth.uid());
create policy mfa on public.image_usage as restrictive for all to authenticated using ((select vx.mfa_ok())) with check ((select vx.mfa_ok()));
revoke all on public.image_usage from anon, authenticated; grant select on public.image_usage to authenticated; grant all on public.image_usage to service_role;
-- Réservé au serveur. back : rend l'image quand la création a échoué.
create function public.use_image(u uuid, back boolean default false) returns boolean language plpgsql security definer set search_path = '' as $$
declare p public.plans := public.my_plan(u); m date := date_trunc('month', now())::date;
begin
  if back then update public.image_usage set count = greatest(0, count - 1) where user_id = u and month = m; return true; end if;
  if p.images_month < 1 then return false; end if;
  if p.image_pool is not null and coalesce((select sum(i.count) from public.image_usage i where i.month = m and not vx.is_plus(i.user_id)), 0) >= p.image_pool then return false; end if;
  insert into public.image_usage (user_id, count) values (u, 1) on conflict (user_id, month) do update set count = public.image_usage.count + 1 where public.image_usage.count < p.images_month;
  return found;
end $$;
revoke execute on function public.use_image(uuid, boolean) from public, anon, authenticated; grant execute on function public.use_image(uuid, boolean) to service_role;
-- Images privées : chacun lit et efface les siennes, seul le serveur en ajoute
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('ia', 'ia', false, 6291456, array['image/jpeg']);
create policy vx_ia_read on storage.objects for select to authenticated using (bucket_id = 'ia' and (storage.foldername(name))[1] = auth.uid()::text);
create policy vx_ia_delete on storage.objects for delete to authenticated using (bucket_id = 'ia' and (storage.foldername(name))[1] = auth.uid()::text);
