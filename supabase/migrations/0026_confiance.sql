-- Vynex 26 : signalements avec preuve, réponses de l'IA signalées, lien d'invitation des groupes, ménage automatique

-- ---------- Signalements ----------
-- « about » : la personne concernée, trouvée par la base. « copy » : le contenu signalé, joint seulement si la personne qui signale l'accepte.
alter table public.reports add column about uuid references public.profiles on delete set null, add column copy jsonb check (copy is null or pg_column_size(copy) < 200000);
grant insert (copy) on public.reports to authenticated;
create function vx.report_fill() returns trigger language plpgsql security definer set search_path = '' as $$
declare m public.messages; s public.stories; joined jsonb := new.copy;
begin
  if (select count(*) from public.reports where reporter_id = new.reporter_id and created_at > now() - interval '1 day') >= 40 then raise exception 'trop de demandes aujourd''hui' using errcode = '54000'; end if;
  new.copy := null;
  if new.target_type = 'message' then
    select * into m from public.messages where id = new.target_id and vx.is_member(conversation_id, new.reporter_id);
    new.about := m.sender_id;
    -- Le message signalé et, au plus, les quatre précédents de la même personne dans cette discussion : jamais ceux des autres
    if joined is not null and m.id is not null then
      new.copy := jsonb_build_object('messages', (select jsonb_agg(jsonb_build_object('id', x.id, 'kind', x.kind, 'body', left(x.body, 2000), 'at', x.created_at, 'name', x.payload ->> 'name') order by x.created_at)
        from (select * from public.messages where conversation_id = m.conversation_id and sender_id = m.sender_id and created_at <= m.created_at and deleted_at is null order by created_at desc limit 5) x), 'image', left(joined ->> 'image', 150000));
    end if;
  elsif new.target_type = 'story' then
    select * into s from public.stories where id = new.target_id; new.about := s.user_id;
    if joined is not null and s.id is not null then new.copy := jsonb_build_object('messages', jsonb_build_array(jsonb_build_object('id', s.id, 'kind', s.kind, 'body', s.body, 'at', s.created_at)), 'image', left(joined ->> 'image', 150000)); end if;
  elsif new.target_type = 'community' then new.about := (select owner_id from public.communities where id = new.target_id);
  elsif new.target_type = 'user' then new.about := (select id from public.profiles where id = new.target_id);
  end if;
  return new;
end $$;
revoke execute on function vx.report_fill() from public, anon, authenticated;
create trigger report_fill before insert on public.reports for each row execute function vx.report_fill();
create index on public.reports (reporter_id, created_at desc);

-- Retire le contenu signalé, et rien d'autre : la modération n'a pas accès aux discussions privées
create function public.admin_remove_reported(r uuid) returns void language plpgsql security definer set search_path = '' as $$
declare x public.reports;
begin
  if not vx.has_role('moderator') then raise exception 'accès réservé' using errcode = '42501'; end if;
  select * into x from public.reports where id = r;
  if x.target_type = 'message' then
    update public.messages set body = '', payload = '{}', deleted_at = now(), pinned_at = null where id = x.target_id and deleted_at is null;
    if not found then raise exception 'suppression impossible' using errcode = 'P0002'; end if;
    delete from public.attachments where message_id = x.target_id;
  elsif x.target_type = 'story' then
    delete from public.stories where id = x.target_id; if not found then raise exception 'suppression impossible' using errcode = 'P0002'; end if;
  else raise exception 'suppression impossible' using errcode = '22023'; end if;
  insert into public.moderation_logs (actor_id, target_id, action, details) values (auth.uid(), x.about, 'remove_reported', jsonb_build_object('report', r, 'type', x.target_type));
end $$;
revoke execute on function public.admin_remove_reported(uuid) from public, anon;

-- Réponse de Vynex AI jugée choquante ou fausse
create table public.ai_reports (
  id uuid primary key default gen_random_uuid(), user_id uuid default auth.uid() references public.profiles on delete set null,
  reason text not null check (char_length(reason) between 3 and 1000), answer text not null check (char_length(answer) between 1 and 20000),
  status text not null default 'open' check (status in ('open', 'closed')), created_at timestamptz not null default now()
);
alter table public.ai_reports enable row level security;
revoke all on public.ai_reports from anon, authenticated; grant select on public.ai_reports to authenticated; grant insert (reason, answer) on public.ai_reports to authenticated; grant update (status) on public.ai_reports to authenticated;
create policy send on public.ai_reports for insert to authenticated with check (user_id = auth.uid() and vx.is_active(auth.uid()));
create policy read on public.ai_reports for select to authenticated using (user_id = auth.uid() or vx.has_role('moderator'));
create policy close on public.ai_reports for update to authenticated using (vx.has_role('moderator')) with check (vx.has_role('moderator'));
create policy mfa on public.ai_reports as restrictive for all to authenticated using ((select vx.mfa_ok())) with check ((select vx.mfa_ok()));
create index on public.ai_reports (user_id, created_at desc);
create function vx.ai_report_limit() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.ai_reports where user_id = new.user_id and created_at > now() - interval '1 day') >= 40 then raise exception 'trop de demandes aujourd''hui' using errcode = '54000'; end if;
  return new;
end $$;
revoke execute on function vx.ai_report_limit() from public, anon, authenticated;
create trigger ai_report_limit before insert on public.ai_reports for each row execute function vx.ai_report_limit();

-- ---------- Lien d'invitation d'un groupe ----------
create table public.group_invites (
  conversation_id uuid primary key references public.conversations on delete cascade, code text not null unique default replace(gen_random_uuid()::text, '-', ''),
  created_by uuid references public.profiles on delete set null, created_at timestamptz not null default now()
);
alter table public.group_invites enable row level security; revoke all on public.group_invites from anon, authenticated; -- seulement par les fonctions ci-dessous
create policy mfa on public.group_invites as restrictive for all to authenticated using ((select vx.mfa_ok())) with check ((select vx.mfa_ok()));
create index on public.group_invites (created_by);
-- Le même lien pour tous, créé au premier partage. Un administrateur peut le remplacer : l'ancien ne marche plus.
create function public.group_link(c uuid, p_new boolean default false) returns text language plpgsql security definer set search_path = '' as $$
declare me uuid := vx.require_active(); k text;
begin
  if not exists (select 1 from public.conversations v where v.id = c and v.type = 'group' and vx.is_member(c, me) and (vx.is_conv_admin(c, me) or not v.only_admins_add and not p_new)) then raise exception 'permission refusée' using errcode = '42501'; end if;
  if p_new then delete from public.group_invites where conversation_id = c; end if;
  insert into public.group_invites (conversation_id, created_by) values (c, me) on conflict do nothing;
  select code into k from public.group_invites where conversation_id = c; return k;
end $$;
create function public.group_unlink(c uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform vx.require_active(); if not vx.is_conv_admin(c) then raise exception 'permission refusée' using errcode = '42501'; end if;
  delete from public.group_invites where conversation_id = c;
end $$;
-- Ce qu'on voit avant de rejoindre : nom, photo, nombre de membres. Jamais qui y est.
create function public.group_card(p_code text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare me uuid := vx.require_active(); r jsonb;
begin
  select jsonb_build_object('id', v.id, 'title', v.title, 'photo', v.avatar_path, 'about', v.description, 'members', (select count(*) from public.conversation_members m where m.conversation_id = v.id), 'inside', vx.is_member(v.id, me)) into r
  from public.group_invites i join public.conversations v on v.id = i.conversation_id where i.code = lower(p_code);
  return r; -- vide : ce code n'est pas celui d'un groupe
end $$;
create function public.join_group(p_code text) returns uuid language plpgsql security definer set search_path = '' as $$
declare me uuid := vx.require_active(); c uuid;
begin
  select v.id into c from public.group_invites i join public.conversations v on v.id = i.conversation_id where i.code = lower(p_code) for update of v;
  if c is null then raise exception 'invitation expirée ou inconnue' using errcode = 'P0002'; end if;
  if vx.is_member(c, me) then return c; end if;
  if (select count(*) from public.conversation_members where conversation_id = c) >= 256 then raise exception 'groupe trop grand' using errcode = '22023'; end if;
  insert into public.conversation_members (conversation_id, user_id) values (c, me);
  return c;
end $$;
revoke execute on function public.group_link(uuid, boolean), public.group_unlink(uuid), public.group_card(text), public.join_group(text) from public, anon;

-- ---------- Ménage ----------
-- Ce qui est supprimé ou terminé quitte vraiment le serveur : stories finies, photos à vue unique ouvertes, fichiers des messages supprimés, preuves des signalements fermés.
alter table vx.adresse add column menage timestamptz;
create function public.old_files() returns table (bucket text, name text) language plpgsql security definer set search_path = '' as $$
begin
  update vx.adresse set menage = now() where menage is null or menage < now() - interval '10 minutes';
  if not found then return; end if; -- une seule fois toutes les dix minutes, même si on l'appelle davantage
  delete from public.stories where expires_at < now() - interval '1 hour';
  -- Vue unique : ouverte par tous depuis dix minutes, ou jamais ouverte en 14 jours
  delete from public.attachments a using public.messages m where m.id = a.message_id and m.payload ->> 'once' = 'true' and (m.created_at < now() - interval '14 days' or not exists (
    select 1 from public.conversation_members o where o.conversation_id = m.conversation_id and o.user_id is distinct from m.sender_id and not exists (select 1 from public.once_views w where w.message_id = m.id and w.user_id = o.user_id and w.opened_at < now() - interval '10 minutes')));
  update public.reports set copy = null where status = 'closed' and copy is not null and created_at < now() - interval '90 days';
  delete from public.alert_keys where created_at < now() - interval '1 day';
  delete from public.app_journal where created_at < now() - interval '30 days';
  return query (select o.bucket_id, o.name from storage.objects o where o.bucket_id = 'attachments' and o.created_at < now() - interval '3 days' and not exists (select 1 from public.attachments a where a.path = o.name) limit 400)
    union all (select o.bucket_id, o.name from storage.objects o where o.bucket_id = 'stories' and o.created_at < now() - interval '3 hours' and not exists (select 1 from public.stories s where s.media_path = o.name) limit 400);
end $$;
revoke execute on function public.old_files() from public, anon, authenticated; grant execute on function public.old_files() to service_role;
do $$ begin
  if to_regclass('cron.job') is not null then perform cron.schedule('vynex-menage', '7 * * * *', $q$select vx.signaler('{"menage": true}')$q$); end if;
end $$;
