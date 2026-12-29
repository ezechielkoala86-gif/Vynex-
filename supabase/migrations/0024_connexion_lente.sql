-- Vynex 24 : connexion très lente. Plusieurs textes partent en une seule demande, et la base prévient elle-même le destinataire.

-- ---------- Envoi groupé ----------
-- Jusqu'à 20 messages sans fichier, dans l'ordre. Chacun suit exactement les règles de send_message, et un refus n'arrête pas les autres.
-- Renvoyer la même demande ne crée jamais de doublon : l'identifiant vient du téléphone.
create function public.send_batch(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare x jsonb; m public.messages; r jsonb := '[]';
begin
  perform vx.require_active();
  if jsonb_typeof(p) <> 'array' or jsonb_array_length(p) not between 1 and 20 then raise exception 'envoi invalide' using errcode = '22023'; end if;
  for x in select value from jsonb_array_elements(p) with ordinality order by ordinality loop
    begin
      if coalesce(x ->> 'kind', 'text') in ('image', 'video', 'voice', 'file') then raise exception 'type invalide' using errcode = '22023'; end if;
      m := public.send_message((x ->> 'id')::uuid, (x ->> 'conv')::uuid, coalesce(x ->> 'body', ''), coalesce(x ->> 'kind', 'text'), coalesce(x -> 'payload', '{}'), (x ->> 'reply')::uuid,
        coalesce((x ->> 'ttl')::int, (select ttl_seconds from public.conversations where id = (x ->> 'conv')::uuid))); -- messages temporaires : la durée de la discussion s'applique toujours
      r := r || jsonb_build_object('id', m.id, 'at', m.created_at, 'exp', m.expires_at);
    exception when others then r := r || jsonb_build_object('id', x ->> 'id', 'code', sqlstate, 'err', sqlerrm);
    end;
  end loop;
  return r;
end $$;
revoke execute on function public.send_batch(jsonb) from public, anon;
grant execute on function public.send_batch(jsonb) to authenticated, service_role;

-- ---------- La base prévient elle-même ----------
-- Avant, le téléphone de l'expéditeur demandait l'alerte après l'envoi : s'il perdait le réseau entre les deux, le destinataire n'était pas prévenu.
-- Maintenant, dès que le message est enregistré, la base le signale à la fonction « serveur », qui vérifie tout et n'envoie qu'une alerte.
do $$ begin if exists (select 1 from pg_available_extensions where name = 'pg_net') then create extension if not exists pg_net with schema extensions; end if; end $$;
-- Adresse et clé publiques du projet, les mêmes que dans l'application
create table vx.adresse (un boolean primary key default true check (un), url text not null, jeton text not null);
revoke all on vx.adresse from public, anon, authenticated;
insert into vx.adresse (url, jeton) values ('https://hxkrafhopcupgordaksj.supabase.co/functions/v1/serveur',
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imh4a3JhZmhvcGN1cGdvcmRha3NqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTgwOTA2OTYsImV4cCI6MjExMzY2NjY5Nn0.xU88xKJz_0gML3ig7OxtnybQwb1RVLzowwFBqMIkaNM');
create function vx.prevenir() returns trigger language plpgsql security definer set search_path = '' as $$
declare a vx.adresse;
begin
  if not exists (select 1 from pg_catalog.pg_proc f join pg_catalog.pg_namespace n on n.oid = f.pronamespace where n.nspname = 'net' and f.proname = 'http_post')
    or exists (select 1 from public.conversations where id = new.conversation_id and type = 'channel') then return null; end if;
  select * into a from vx.adresse;
  if a.url is not null then
    execute 'select net.http_post(url := $1, body := $2, headers := $3, timeout_milliseconds := 15000)'
      using a.url || '/arrive', jsonb_build_object('id', new.id), jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || a.jeton, 'apikey', a.jeton);
  end if;
  return null;
exception when others then return null; -- une alerte ne doit jamais empêcher un message de partir
end $$;
revoke execute on function vx.prevenir() from public, anon, authenticated;
create trigger prevenir after insert on public.messages for each row when (new.kind <> 'system') execute function vx.prevenir();

-- ---------- Suppression du compte ----------
-- Tous les fichiers envoyés, y compris les morceaux d'un envoi jamais terminé. Réservé à la fonction « serveur ».
create function public.files_of(p_user uuid) returns setof text language sql stable security definer set search_path = '' as
$$ select name from storage.objects where bucket_id = 'attachments' and owner_id = p_user::text limit 100 $$;
revoke execute on function public.files_of(uuid) from public, anon, authenticated;
grant execute on function public.files_of(uuid) to service_role;
