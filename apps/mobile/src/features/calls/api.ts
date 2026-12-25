import { api } from '../../core/api';
import { fetchProfiles, type Profile } from '../../core/profiles';
import { supabase } from '../../core/supabase';

export type Access = { callId: string; url: string; token: string };
export type Status = 'ringing' | 'accepted' | 'declined' | 'busy' | 'missed' | 'left';
export type HistoryItem = { id: string; video: boolean; out: boolean; missed: boolean; seconds: number; at: string; people: Profile[] };

export const startCall = (userIds: string[], video: boolean) => api<Access>('POST', '/calls', { userIds, video });
export const joinCall = (callId: string) => api<Access>('POST', `/calls/${callId}/join`);
export const invite = (callId: string, userIds: string[]) => api<{ added: string[] }>('POST', `/calls/${callId}/invite`, { userIds });

// Un changement de statut perdu laisserait l'autre téléphone sonner : on réessayez
export async function setStatus(callId: string, status: Status) {
  for (let i = 0; i < 3; i++) {
    const { error } = await supabase.rpc('set_call_status', { c: callId, s: status });
    if (!error) return;
    await new Promise((r) => setTimeout(r, 600 * (i + 1)));
  }
}

const FIELDS = 'id, video, is_group, caller_id, created_at, answered_at, ended_at, call_participants(user_id, status)';
type Part = { user_id: string; status: string };

export async function loadCall(callId: string, me: string) {
  const { data } = await supabase.from('calls').select(FIELDS).eq('id', callId).maybeSingle();
  if (!data) return null;
  const parts = data.call_participants as Part[], who = await fetchProfiles(parts.map((p) => p.user_id));
  return {
    id: data.id as string, video: data.video as boolean, ended: !!data.ended_at, group: data.is_group as boolean,
    age: Date.now() - Date.parse(data.created_at), status: parts.find((p) => p.user_id === me)?.status,
    caller: who.get(data.caller_id), people: parts.filter((p) => p.user_id !== me).map((p) => who.get(p.user_id)!),
  };
}

export async function loadHistory(me: string): Promise<HistoryItem[]> {
  const { data, error } = await supabase.from('calls').select(FIELDS).order('created_at', { ascending: false }).limit(50);
  if (error) throw error;
  const who = await fetchProfiles((data ?? []).flatMap((c) => (c.call_participants as Part[]).map((p) => p.user_id)));
  return (data ?? []).map((c) => {
    const parts = c.call_participants as Part[], mine = parts.find((p) => p.user_id === me)?.status ?? '';
    return {
      id: c.id, video: c.video, out: c.caller_id === me, at: c.created_at, people: parts.filter((p) => p.user_id !== me).map((p) => who.get(p.user_id)!),
      missed: !c.answered_at || ['missed', 'declined', 'busy'].includes(mine),
      seconds: c.answered_at && c.ended_at ? Math.max(0, Math.round((Date.parse(c.ended_at) - Date.parse(c.answered_at)) / 1000)) : 0,
    };
  });
}
