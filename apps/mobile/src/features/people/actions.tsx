import { queryOptions } from '@tanstack/react-query';
import { useState } from 'react';
import { client, known, ok, quick, reload, rpc } from '../../core/db';
import { attempt, confirm, sheet, toast } from '../../core/dialog';
import { dit, MOTIFS, MOTIFS_IA } from '../../core/erreurs';
import type { Profile } from '../../core/profiles';
import { tell } from '../../core/push';
import { supabase } from '../../core/supabase';
import { Button, Card, Field, Toggle } from '../../core/ui';
import { Choice } from '../profile/ProfileSetup';

type Asks = { received: Profile[]; sent: Profile[] };
/** Personne déjà affichée quelque part : liste, recherche ou suggestions. */
const who = (id: string) => known([id])?.get(id) ?? client.getQueriesData<Profile[]>({ queryKey: ['search'] }).flatMap(([, d]) => d ?? []).find((p) => p.id === id) ?? client.getQueryData<{ p: Profile }[]>(['suggestions'])?.find((x) => x.p.id === id)?.p;
const without = (l: Profile[], id: string) => l.filter((p) => p.id !== id), add = (l: Profile[], p?: Profile) => (p && !l.some((x) => x.id === p.id) ? [...l, p] : l);
const all = () => reload('friends', 'suggestions', 'requests', 'search', 'people', 'inbox', 'blocked', 'profile', 'stories', 'conv');
export const block = (me: string, id: string, name: string, done?: () => void) => confirm(`Bloquer ${name} ?`, 'Vous ne pourrez plus vous écrire ni vous appeler, et vous ne verrez plus vos profils. Cette personne n\'est pas prévenue.', 'Bloquer', () => attempt(async () => { ok(await supabase.from('blocked_users').insert({ blocker_id: me, blocked_id: id }).select('blocked_id')); await all(); done?.(); }, `${name} est bloqué`));
export const unblock = (id: string) => attempt(async () => { const { error } = await supabase.from('blocked_users').delete().eq('blocked_id', id); if (error) throw error; await all(); }, 'Personne débloquée');
export const blockedQ = () => queryOptions({ queryKey: ['blocked'], queryFn: async () => ok(await supabase.rpc('blocked_people')) as { id: string; name: string; username: string }[] });
export const askUnblock = (id: string, name: string) => confirm(`Débloquer ${name} ?`, '', 'Débloquer', () => unblock(id), false);
export const unfriend = (id: string, name: string) => confirm(`Retirer ${name} de vos amis ?`, 'Vos discussions restent enregistrées.', 'Retirer', () => attempt(async () => { await quick([[['friends'], (l: Profile[]) => without(l, id)]], () => rpc('remove_friend', { other: id })); await all(); }, 'Ami retiré'));
export const addFriend = (id: string) => attempt(async () => { const p = who(id), r = await quick([[['requests'], (d: Asks) => ({ ...d, sent: add(d.sent, p) })]], () => rpc<string>('send_friend_request', { target: id })); void tell('ami', id); await all(); toast(r === 'friends' ? 'Vous êtes maintenant amis' : 'Demande envoyée'); });
export const answer = (id: string, accept: boolean) => attempt(async () => { const p = who(id) ?? client.getQueryData<Asks>(['requests'])?.received.find((x) => x.id === id); await quick([[['requests'], (d: Asks) => ({ ...d, received: without(d.received, id) })], [['friends'], (l: Profile[]) => (accept && p ? add(l, { ...p, is_friend: true }) : l)]], () => rpc('answer_friend_request', { sender: id, accept })); if (accept) void tell('ami', id); await all(); }, accept ? 'Vous êtes maintenant amis' : 'Demande refusée');
export const cancelAsk = (id: string) => attempt(() => quick([[['requests'], (d: Asks) => ({ ...d, sent: without(d.sent, id) })]], async () => { const { error } = await supabase.from('friend_requests').delete().eq('to_id', id); if (error) throw error; }, 'suggestions'), 'Demande annulée');

type Target = 'user' | 'message' | 'story' | 'community' | 'bug' | 'suggestion';
/** « proof » : photo réduite du contenu signalé, préparée seulement au moment de l'envoi. */
type Read = Record<string, { kind: string; body: string; name?: string }>;
function ReportForm({ type, id, proof, read, close }: { type: Target; id?: string; proof?: () => Promise<string | undefined>; read?: () => Read; close: () => void }) {
  const [w, setW] = useState(MOTIFS[0]), [t, setT] = useState(''), [busy, setBusy] = useState(false), [join, setJoin] = useState(true), free = type === 'bug' || type === 'suggestion', content = type === 'message' || type === 'story';
  const go = async () => {
    setBusy(true); const good = await attempt(async () => {
      const image = content && join ? await proof?.().catch(() => undefined) : undefined, { error } = await supabase.from('reports').insert({ target_type: type, target_id: id ?? null, reason: free ? t.trim() : [w, t.trim()].filter(Boolean).join(' : '), ...(content && join && { copy: { ...(image && { image }), ...(read && { lus: read() }) } }) }); if (error) throw error;
    }, 'Merci, votre message est envoyé à l\'équipe Vynex'); setBusy(false); if (good) close();
  };
  return <>{!free && <Choice label="Motif" value={w} onChange={setW} options={MOTIFS.map((x) => [x, dit(x)])} />}<Field label={free ? 'Décrivez le problème' : 'Précisions, facultatif'} value={t} onChangeText={setT} maxLength={800} multiline />
    {content && <Card><Toggle label="Joindre une copie" sub={type === 'message' ? 'Ce message et, au plus, les quatre précédents de cette personne. Sans copie, l\'équipe ne peut pas les lire.' : 'Sans copie, l\'équipe ne verra pas la story après sa disparition.'} value={join} on={setJoin} /></Card>}
    <Button label="Envoyer" busy={busy} disabled={free && t.trim().length < 5} onPress={() => void go()} /></>;
}
/** « read » : textes d'une discussion chiffrée, tels que la personne les a lus. Le serveur n'a pas de quoi les ouvrir. */
export const report = (type: Target, id?: string, proof?: () => Promise<string | undefined>, read?: () => Read) => sheet({ title: type === 'bug' ? 'Signaler un problème' : type === 'suggestion' ? 'Proposer une idée' : 'Signaler', text: type === 'bug' || type === 'suggestion' ? undefined : 'L\'équipe Vynex étudiera votre signalement. La personne ne saura pas que c\'est vous.', body: (close) => <ReportForm type={type} id={id} proof={proof} read={read} close={close} /> });
function AiReport({ answer, close }: { answer: string; close: () => void }) {
  const [w, setW] = useState(MOTIFS_IA[0]), [t, setT] = useState(''), [busy, setBusy] = useState(false);
  return <><Choice label="Cette réponse est" value={w} onChange={setW} options={MOTIFS_IA.map((x) => [x, dit(x)])} /><Field label="Précisions, facultatif" value={t} onChangeText={setT} maxLength={800} multiline /><Button label="Envoyer" busy={busy} onPress={async () => { setBusy(true); const good = await attempt(async () => { const { error } = await supabase.from('ai_reports').insert({ reason: [w, t.trim()].filter(Boolean).join(' : '), answer: answer.slice(0, 19_000) }); if (error) throw error; }, 'Merci, votre message est envoyé à l\'équipe Vynex'); setBusy(false); if (good) close(); }} /></>;
}
/** Réponse de l'IA choquante ou fausse : elle part à l'équipe avec le motif. */
export const reportAi = (answer: string) => sheet({ title: 'Signaler cette réponse', text: 'La réponse de Vynex AI est envoyée à l\'équipe Vynex, sans le reste de la conversation.', body: (close) => <AiReport answer={answer} close={close} /> });
export const forget = () => client.clear();
