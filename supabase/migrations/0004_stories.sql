-- Vynex 4/7 : stories de 24 heures, visibilité vérifiée par la base
create table public.stories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  kind text not null check (kind in ('text', 'image', 'video', 'poll')),
  body text not null default '' check (char_length(body) <= 700), media_path text,
  style jsonb not null default '{}' check (pg_column_size(style) < 8192),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '24 hours',
  check (kind in ('text', 'poll') or media_path is not null)
);
create index on public.stories (user_id, expires_at desc);
create table public.story_views (
  story_id uuid not null references public.stories on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  viewed_at timestamptz not null default now(), primary key (story_id, user_id)
);
create table public.story_reactions (
  story_id uuid not null references public.stories on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  emoji text check (char_length(emoji) <= 16), poll_choice int check (poll_choice between 0 and 9),
  created_at timestamptz not null default now(), primary key (story_id, user_id)
);
create function vx.can_see_story(s uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.stories x where x.id = s and x.expires_at > now() and vx.is_active(x.user_id) and vx.allowed(x.user_id, auth.uid(), 'stories')) $$;
create function vx.owns_story(s uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.stories where id = s and user_id = auth.uid()) $$;
alter table public.stories enable row level security;
alter table public.story_views enable row level security;
alter table public.story_reactions enable row level security;
create policy see on public.stories for select to authenticated using (user_id = auth.uid() or (expires_at > now() and vx.is_active(user_id) and vx.allowed(user_id, auth.uid(), 'stories')));
create policy publish on public.stories for insert to authenticated with check (user_id = auth.uid() and vx.is_active(auth.uid()) and expires_at <= now() + interval '24 hours 1 minute' and (media_path is null or media_path like auth.uid() || '/%'));
create policy remove on public.stories for delete to authenticated using (user_id = auth.uid());
create policy see on public.story_views for select to authenticated using (user_id = auth.uid() or vx.owns_story(story_id));
create policy watch on public.story_views for insert to authenticated with check (user_id = auth.uid() and vx.can_see_story(story_id));
create policy see on public.story_reactions for select to authenticated using (user_id = auth.uid() or vx.owns_story(story_id));
create policy react on public.story_reactions for insert to authenticated with check (user_id = auth.uid() and vx.can_see_story(story_id));
create policy unreact on public.story_reactions for delete to authenticated using (user_id = auth.uid());
