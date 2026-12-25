import { useState } from 'react';
import { client, ok, reload, rpc } from '../../core/db';
import { attempt, confirm, sheet, toast } from '../../core/dialog';
import { tell } from '../../core/push';
import { supabase } from '../../core/supabase';
import { Button, Field } from '../../core/ui';
import { Choice } from '../profile/ProfileSetup';

const all = () => reload('friends', 'suggestions', 'requests', 'search', 'people', 'inbox', 'blocked', 'profile', 'stories', 'conv');
export const block = (me: string, id: string, name: string, done?: () => void) => confirm(`Bloquer ${name} ?`, 'Vous ne pourrez plus vous écrire ni vous appeler, et vous ne verrez plus vos profils. Cette personne n\'est pas prévenue.', 'Bloquer', () => attempt(async () => { ok(await supabase.from('blocked_users').insert({ blocker_id: me, blocked_id: id }).select('blocked_id')); await all(); done?.(); }, `${name} est bloqué`));
export const unblock = (id: string) => attempt(async () => { const { error } = await supabase.from('blocked_users').delete().eq('blocked_id', id); if (error) throw error; await all(); }, 'Personne débloquée');
export const unfriend = (id: string, name: string) => confirm(`Retirer ${name} de vos amis ?`, 'Vos discussions restent enregistrées.', 'Retirer', () => attempt(async () => { await rpc('remove_friend', { other: id }); await all(); }, 'Ami retiré'));
export const addFriend = (id: string) => attempt(async () => { const r = await rpc<string>('send_friend_request', { target: id }); void tell('ami', id); await all(); toast(r === 'friends' ? 'Vous êtes maintenant amis' : 'Demande envoyée'); });
export const answer = (id: string, accept: boolean) => attempt(async () => { await rpc('answer_friend_request', { sender: id, accept }); if (accept) void tell('ami', id); await all(); }, accept ? 'Vous êtes maintenant amis' : 'Demande refusée');
export const cancelAsk = (id: string) => attempt(async () => { const { error } = await supabase.from('friend_requests').delete().eq('to_id', id); if (error) throw error; await reload('requests', 'suggestions'); }, 'Demande annulée');

const WHY = ['Contenu indésirable', 'Harcèlement', 'Faux compte', 'Contenu choquant', 'Autre'];
function ReportForm({ type, id, close }: { type: string; id?: string; close: () => void }) {
  const [w, setW] = useState(WHY[0]), [t, setT] = useState(''), [busy, setBusy] = useState(false), free = type === 'bug' || type === 'suggestion';
  const go = async () => { setBusy(true); const good = await attempt(async () => { const { error } = await supabase.from('reports').insert({ target_type: type, target_id: id ?? null, reason: free ? t.trim() : [w, t.trim()].filter(Boolean).join(' : ') }); if (error) throw error; }, 'Merci, votre message est envoyé à l\'équipe Vynex'); setBusy(false); if (good) close(); };
  return <>{!free && <Choice label="Motif" value={w} onChange={setW} options={WHY.map((x) => [x, x])} />}<Field label={free ? 'Décrivez le problème' : 'Précisions, facultatif'} value={t} onChangeText={setT} maxLength={800} multiline /><Button label="Envoyer" busy={busy} disabled={free && t.trim().length < 5} onPress={() => void go()} /></>;
}
export const report = (type: 'user' | 'message' | 'story' | 'community' | 'bug' | 'suggestion', id?: string) => sheet({ title: type === 'bug' ? 'Signaler un problème' : type === 'suggestion' ? 'Proposer une idée' : 'Signaler', text: type === 'bug' || type === 'suggestion' ? undefined : 'L\'équipe Vynex étudiera votre signalement. La personne ne saura pas que c\'est vous.', body: (close) => <ReportForm type={type} id={id} close={close} /> });
export const forget = () => client.clear();
