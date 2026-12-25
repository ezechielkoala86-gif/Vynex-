-- Vynex 14 : l'aperçu d'une vidéo dépasse la taille permise dans le contenu du message, il a sa propre colonne
alter table public.messages add column thumb text check (length(thumb) <= 45000);
create or replace function public.add_poster(m uuid, p_thumb text) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := vx.require_active();
begin
  if p_thumb is null or length(p_thumb) not between 100 and 45000 or p_thumb !~ '^[A-Za-z0-9+/]+=*$' then raise exception 'aperçu invalide' using errcode = '22023'; end if;
  update public.messages set thumb = p_thumb where id = m and sender_id = me and kind in ('image', 'video') and deleted_at is null and thumb is null;
end $$;
-- Message supprimé : son aperçu disparaît avec lui, quel que soit le chemin de suppression
create function vx.forget_thumb() returns trigger language plpgsql set search_path = '' as $$ begin new.thumb := null; return new; end $$;
create trigger forget_thumb before update of deleted_at on public.messages for each row when (new.deleted_at is not null and new.thumb is not null) execute function vx.forget_thumb();
