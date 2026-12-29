import { queryOptions, useQuery } from '@tanstack/react-query';
import { useCallback, type ReactNode } from 'react';
import { View } from 'react-native';
import { ok, usePeople } from '../../core/db';
import type { Profile } from '../../core/profiles';
import { supabase } from '../../core/supabase';
import { useTheme } from '../../core/theme';
import { useCalls } from '../calls/CallProvider';

export type Story = { id: string; user_id: string; kind: 'text' | 'image' | 'video' | 'poll'; body: string; media_path: string | null; thumb?: string | null; style: { bg?: string; options?: string[]; tint?: string }; created_at: string; expires_at: string; story_views: { user_id: string; viewed_at: string }[]; story_reactions: { user_id: string; emoji: string | null; poll_choice: number | null }[] };
export type Group = { user: string; p?: Profile; items: Story[]; seen: boolean };
/** La base ne renvoie que les stories de moins de 24 heures que j'ai le droit de voir. */
const storiesQ = () => queryOptions({ queryKey: ['stories'], queryFn: async () => ok(await supabase.from('stories').select('*, story_views(user_id, viewed_at), story_reactions(user_id, emoji, poll_choice)').gt('expires_at', new Date().toISOString()).order('created_at')) as unknown as Story[] });
/** Nombre de personnes qui ont une story que je n'ai pas vue. */
export function useFreshStories(): number { const { me } = useCalls(); return useQuery({ ...storiesQ(), select: useCallback((l: Story[]) => new Set(l.filter((s) => s.user_id !== me && !s.story_views.some((v) => v.user_id === me)).map((s) => s.user_id)).size, [me]) }).data ?? 0; }
export function useStories() {
  const { me } = useCalls(), q = useQuery(storiesQ());
  const by = new Map<string, Story[]>(); q.data?.forEach((s) => by.set(s.user_id, [...(by.get(s.user_id) ?? []), s]));
  const people = usePeople([...by.keys()]).data, groups = [...by].map(([user, items]): Group => ({ user, items, p: people?.get(user), seen: items.every((s) => s.story_views.some((v) => v.user_id === me)) }));
  return { q, mine: groups.find((g) => g.user === me), others: groups.filter((g) => g.user !== me).sort((a, b) => Number(a.seen) - Number(b.seen) || b.items.at(-1)!.created_at.localeCompare(a.items.at(-1)!.created_at)) };
}
export const BGS = ['#1463FF', '#0B1F5C', '#0F7A5C', '#B3432B', '#A52F68', '#22293D'];
export const Ring = ({ on, children }: { on: boolean; children: ReactNode }) => { const c = useTheme(); return <View style={{ padding: 3, borderRadius: 99, borderWidth: 2.5, borderColor: on ? c.main : c.line }}>{children}</View>; };
