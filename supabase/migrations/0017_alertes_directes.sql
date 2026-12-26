-- Vynex 17 : l'alerte apporte le message, et permet de répondre ou de refuser un appel sans ouvrir l'app.
-- Une clé par téléphone et par alerte, valable 24 heures. Seule son empreinte est gardée. Elle disparaît à la déconnexion.
create table public.alert_keys (
  hash text primary key, token text not null references public.device_tokens on delete cascade, user_id uuid not null references public.profiles on delete cascade,
  message_id uuid references public.messages on delete cascade, call_id uuid references public.calls on delete cascade, uses int not null default 0, created_at timestamptz not null default now(),
  check (num_nonnulls(message_id, call_id) = 1)
);
create index on public.alert_keys (created_at); create index on public.alert_keys (token); create index on public.alert_keys (user_id); create index on public.alert_keys (message_id); create index on public.alert_keys (call_id);
alter table public.alert_keys enable row level security; -- aucune lecture possible depuis l'app
create policy mfa on public.alert_keys as restrictive for all to authenticated using ((select vx.mfa_ok())) with check ((select vx.mfa_ok()));
revoke all on public.alert_keys from anon, authenticated; grant all on public.alert_keys to service_role;
create function vx.old_alert_keys() returns trigger language plpgsql security definer set search_path = '' as $$ begin delete from public.alert_keys where created_at < now() - interval '1 day'; return null; end $$;
create trigger tidy after insert on public.alert_keys for each statement execute function vx.old_alert_keys();
-- Vérifie la clé, puis agit exactement avec les droits de son propriétaire, le temps de cette demande
create function vx.use_alert(h text) returns public.alert_keys language plpgsql security definer set search_path = '' as $$
declare k public.alert_keys;
begin
  select a.* into k from public.alert_keys a join public.device_tokens d on d.token = a.token and d.user_id = a.user_id where a.hash = h and a.created_at > now() - interval '1 day' and vx.is_active(a.user_id);
  if k.hash is null then raise exception 'alerte périmée' using errcode = '42501'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', k.user_id, 'role', 'authenticated')::text, true);
  return k;
end $$;
revoke execute on function vx.use_alert(text) from public, anon, authenticated;
create function public.alert_open(h text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare k public.alert_keys := vx.use_alert(h); m public.messages; v public.conversations; c public.calls; mine text; s uuid; p public.profiles;
begin
  if k.message_id is not null then
    select * into m from public.messages where id = k.message_id and deleted_at is null and (expires_at is null or expires_at > now());
    if m.id is null or not vx.is_member(m.conversation_id) then return jsonb_build_object('fini', true); end if;
    select * into v from public.conversations where id = m.conversation_id; s := m.sender_id; perform public.mark_delivered(m.conversation_id);
  else
    select * into c from public.calls where id = k.call_id; select status into mine from public.call_participants where call_id = k.call_id and user_id = k.user_id; s := c.caller_id;
    if c.ended_at is not null or c.created_at < now() - interval '45 seconds' or mine not in ('calling', 'ringing') then return jsonb_build_object('fini', true); end if;
    if mine = 'calling' then perform public.set_call_status(c.id, 'ringing'); end if;
  end if;
  select * into p from public.profiles where id = s;
  return jsonb_build_object('name', p.name, 'from', p.id, 'photo', case when vx.allowed(p.id, k.user_id, 'photo') then p.avatar_path end,
    'preview', coalesce((select (prefs -> 'notif' ->> 'preview')::boolean from public.user_settings where user_id = k.user_id), true))
    || case when m.id is null then jsonb_build_object('video', c.video, 'group', c.is_group) else jsonb_build_object('message', to_jsonb(m) - 'thumb', 'direct', v.type = 'direct', 'title', v.title, 'reply', vx.can_post(v.id, k.user_id)) end;
end $$;
create function public.alert_reply(h text, p_id uuid, p_body text) returns uuid language plpgsql security definer set search_path = '' as $$
declare k public.alert_keys := vx.use_alert(h); c uuid;
begin
  if k.message_id is null or k.uses >= 30 or char_length(trim(coalesce(p_body, ''))) not between 1 and 4000 then raise exception 'réponse refusée' using errcode = '22023'; end if;
  select conversation_id into c from public.messages where id = k.message_id;
  perform public.send_message(p_id, c, trim(p_body), 'text', '{}', null, (select ttl_seconds from public.conversations where id = c)); perform public.mark_read(c);
  update public.alert_keys set uses = uses + 1 where hash = h; return k.user_id;
end $$;
create function public.alert_decline(h text) returns void language plpgsql security definer set search_path = '' as $$
declare k public.alert_keys := vx.use_alert(h);
begin if k.call_id is not null then perform public.set_call_status(k.call_id, 'declined'); end if; end $$;
do $$ declare f record; begin
  for f in select p.oid::regprocedure sig from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('alert_open', 'alert_reply', 'alert_decline') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig); execute format('grant execute on function %s to service_role', f.sig);
  end loop; end $$;
