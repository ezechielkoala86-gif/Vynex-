-- Vynex 7/7 : droits par colonne, fonctions exposées, fichiers privés, temps réel
revoke all on all tables in schema public from anon, authenticated;
grant select on public.plans to anon;
grant select on all tables in schema public to authenticated;
grant update (name, bio, status_text, presence, avatar_path, cover_path, phone, last_seen_at) on public.profiles to authenticated;
grant update (prefs, updated_at) on public.user_settings to authenticated;
grant update (photo, bio, online, last_seen, stories, phone, messages, calls, groups, excluded, read_receipts, typing) on public.privacy_settings to authenticated;
grant delete on public.friend_requests, public.notifications, public.stories, public.story_reactions, public.message_reactions, public.communities, public.roles, public.channels, public.community_invites, public.ai_conversations to authenticated;
grant insert (blocker_id, blocked_id), delete on public.blocked_users to authenticated;
grant insert (target_type, target_id, reason) on public.reports to authenticated;
grant insert (token, platform, user_id, updated_at), update, delete on public.device_tokens to authenticated;
grant update (read_at) on public.notifications to authenticated;
grant insert, update on public.conversation_state to authenticated;
grant update (title, description, avatar_path, only_admins_send, only_admins_add) on public.conversations to authenticated;
grant insert (message_id, user_id, emoji), update (emoji) on public.message_reactions to authenticated;
grant insert on public.attachments to authenticated;
grant insert (kind, body, media_path, style) on public.stories to authenticated;
grant insert (story_id, user_id) on public.story_views to authenticated;
grant insert (story_id, user_id, emoji, poll_choice) on public.story_reactions to authenticated;
grant update (name, description, avatar_path) on public.communities to authenticated;
grant update (name, category, position) on public.channels to authenticated;
grant insert, update (title, details, starts_at), delete on public.community_events to authenticated;

-- Aucune fonction n'est ouverte par défaut ; liste blanche explicite
revoke execute on all functions in schema public, vx from public, anon, authenticated;
grant usage on schema vx to authenticated, service_role;
grant execute on all functions in schema vx to authenticated, service_role;
do $$ declare f record; begin
  for f in select p.oid::regprocedure sig, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' loop
    if f.proname in ('username_available', 'complete_onboarding', 'search_profiles', 'send_friend_request', 'answer_friend_request', 'remove_friend', 'open_direct', 'create_group', 'add_members', 'leave_conversation', 'set_member_role',
      'send_message', 'edit_message', 'delete_message', 'mark_delivered', 'mark_read', 'my_conversations', 'start_call', 'invite_to_call', 'set_call_status', 'create_community', 'create_channel', 'create_invite', 'join_community', 'leave_community',
      'moderate_member', 'moderate_message', 'assign_role', 'save_role')
    then execute format('grant execute on function %s to authenticated', f.sig); end if;
    execute format('grant execute on function %s to service_role', f.sig);
  end loop; end $$;
grant all on all tables in schema public to service_role;

-- Fichiers : tout est privé, l'app obtient des liens temporaires
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('avatars', 'avatars', false, 2097152, array['image/jpeg', 'image/png', 'image/webp']),
  ('stories', 'stories', false, 52428800, array['image/jpeg', 'image/png', 'image/webp', 'video/mp4']),
  ('attachments', 'attachments', false, 104857600, null) on conflict (id) do nothing;
create function vx.try_uuid(t text) returns uuid language plpgsql immutable set search_path = '' as $$ begin return t::uuid; exception when others then return null; end $$;
grant execute on function vx.try_uuid(text) to authenticated;
create policy vx_avatar_write on storage.objects for insert to authenticated with check (bucket_id in ('avatars', 'stories') and (storage.foldername(name))[1] = auth.uid()::text);
create policy vx_avatar_delete on storage.objects for delete to authenticated using (owner_id = auth.uid()::text and bucket_id in ('avatars', 'stories', 'attachments'));
create policy vx_avatar_read on storage.objects for select to authenticated using (bucket_id = 'avatars' and vx.allowed(vx.try_uuid((storage.foldername(name))[1]), auth.uid(), 'photo'));
create policy vx_story_read on storage.objects for select to authenticated using (bucket_id = 'stories' and ((storage.foldername(name))[1] = auth.uid()::text or exists (select 1 from public.stories s where s.media_path = objects.name)));
create policy vx_file_write on storage.objects for insert to authenticated with check (bucket_id = 'attachments' and vx.can_post(vx.try_uuid((storage.foldername(name))[1]), auth.uid()) and (storage.foldername(name))[2] = auth.uid()::text);
create policy vx_file_read on storage.objects for select to authenticated using (bucket_id = 'attachments' and ((storage.foldername(name))[2] = auth.uid()::text or exists (select 1 from public.attachments a where a.path = objects.name)));

alter publication supabase_realtime add table public.conversations, public.conversation_members, public.messages, public.message_receipts, public.message_reactions,
  public.calls, public.call_participants, public.friend_requests, public.friendships, public.notifications, public.stories, public.user_settings;
