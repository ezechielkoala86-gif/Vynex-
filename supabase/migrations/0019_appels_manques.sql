-- Vynex 19 : un appel sans réponse est écrit « manqué » dans la discussion, et ne reste jamais ouvert sans fin.
create index messages_call on public.messages ((payload ->> 'call')) where kind = 'system';
-- Appels jamais terminés parce que l'app de l'appelant s'est fermée
create function public.expire_calls(secs int default 45) returns void language plpgsql security definer set search_path = '' as $$
declare k uuid;
begin
  for k in select id from public.calls where ended_at is null and answered_at is null and created_at < now() - make_interval(secs => secs) for update skip locked loop
    update public.call_participants set status = 'missed', updated_at = now() where call_id = k and status in ('calling', 'ringing');
    update public.calls set ended_at = now() where id = k;
  end loop;
  -- Appel de groupe en cours : ceux qui n'ont pas répondu ne sonnent plus
  update public.call_participants p set status = 'missed', updated_at = now() from public.calls c
    where c.id = p.call_id and c.ended_at is null and c.answered_at is not null and p.status in ('calling', 'ringing') and p.updated_at < now() - make_interval(secs => greatest(secs - 10, 0));
end $$;
revoke execute on function public.expire_calls(int) from public, anon, authenticated; grant execute on function public.expire_calls(int) to service_role;
select public.expire_calls(); -- les anciens, avant d'écrire dans les discussions
-- La ligne vient de la base : personne ne peut l'inventer depuis l'app
create function vx.missed_note() returns trigger language plpgsql security definer set search_path = '' as $$
declare c public.calls; v public.conversations;
begin
  select * into c from public.calls where id = new.call_id;
  if c.is_group or new.user_id = c.caller_id then return null; end if;
  select x.* into v from public.conversations x where x.type = 'direct'
    and exists (select 1 from public.conversation_members m where m.conversation_id = x.id and m.user_id = c.caller_id) and exists (select 1 from public.conversation_members m where m.conversation_id = x.id and m.user_id = new.user_id) limit 1;
  if v.id is null or exists (select 1 from public.messages where kind = 'system' and payload ->> 'call' = c.id::text) then return null; end if;
  insert into public.messages (id, conversation_id, sender_id, kind, body, payload, expires_at)
    values (gen_random_uuid(), v.id, c.caller_id, 'system', case when c.video then 'Appel vidéo manqué' else 'Appel audio manqué' end, jsonb_build_object('call', c.id, 'video', c.video), now() + make_interval(secs => v.ttl_seconds));
  update public.conversations set last_message_at = now() where id = v.id;
  return null;
end $$;
revoke execute on function vx.missed_note() from public, anon, authenticated;
create trigger missed_note after update of status on public.call_participants for each row when (new.status in ('missed', 'busy') and old.status is distinct from new.status) execute function vx.missed_note();
