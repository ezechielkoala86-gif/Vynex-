-- Vynex 13 : petit aperçu d'une photo ou d'une vidéo, visible avant son téléchargement
-- Seul l'expéditeur peut l'ajouter, une seule fois. Rien d'autre ne change dans le message.
create function public.add_poster(m uuid, p_thumb text) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := vx.require_active();
begin
  if p_thumb is null or length(p_thumb) not between 100 and 45000 or p_thumb !~ '^[A-Za-z0-9+/]+=*$' then raise exception 'aperçu invalide' using errcode = '22023'; end if;
  update public.messages set payload = payload || jsonb_build_object('thumb', p_thumb) where id = m and sender_id = me and kind in ('image', 'video') and deleted_at is null and payload ->> 'thumb' is null;
end $$;
revoke execute on function public.add_poster(uuid, text) from public, anon;
grant execute on function public.add_poster(uuid, text) to authenticated;
