import Constants from 'expo-constants';
import { useQuery } from '@tanstack/react-query';
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useState } from 'react';
import { Linking, View } from 'react-native';
import { api } from '../../core/api';
import { ok, reload } from '../../core/db';
import { attempt, confirm, sheet, toast } from '../../core/dialog';
import type { S } from '../../core/nav';
import { pushOn } from '../../core/push';
import { supabase } from '../../core/supabase';
import { COLORS, usePrefs, WALLS, type Notif } from '../../core/theme';
import { Button, Card, Empty, Field, Head, Item, Screen, Toggle, Txt } from '../../core/ui';
import { useServices } from '../ai/api';
import { useAuth } from '../auth/store';
import { emailError, passwordError, phoneE164 } from '../auth/validation';
import { useCalls } from '../calls/CallProvider';
import { sizeText } from '../messages/data';
import { report, unblock } from '../people/actions';
import { PersonRow, useFriends } from '../people/Picker';
import { Choice } from '../profile/ProfileSetup';
import { canLock, unlock, useLock } from './lock';

export const PAGES: Record<string, string> = { compte: 'Mon compte', confidentialite: 'Confidentialité', securite: 'Sécurité', notifications: 'Notifications', apparence: 'Apparence', donnees: 'Stockage et données', aide: 'Centre d\'aide', apropos: 'À propos' };
export function Settings({ navigation: n, route: { params: { page } } }: S<'Settings'>) {
  const P = ({ compte: Account, confidentialite: Privacy, securite: Security, notifications: Notifs, apparence: Look, donnees: Data, aide: Help, apropos: About } as Record<string, () => React.ReactElement>)[page] ?? About;
  return <Screen title={PAGES[page] ?? ''} onBack={() => n.goBack()} scroll><P /></Screen>;
}
/* ── Mon compte ── */
function Change({ kind, close }: { kind: 'email' | 'phone' | 'password'; close: () => void }) {
  const [v, setV] = useState(''), [code, setCode] = useState(''), [sent, setSent] = useState(''), [busy, setBusy] = useState(false);
  const bad = kind === 'email' ? emailError(v) : kind === 'password' ? passwordError(v) : phoneE164(v) ? '' : 'Numéro incorrect.';
  const go = async () => { setBusy(true); const good = await attempt(async () => {
    if (sent) { const { error } = await supabase.auth.verifyOtp({ phone: sent, token: code, type: 'phone_change' }); if (error) throw new Error('Code incorrect ou expiré.'); toast('Numéro vérifié'); return close(); }
    const phone = phoneE164(v), { error } = await supabase.auth.updateUser(kind === 'email' ? { email: v.trim() } : kind === 'phone' ? { phone: phone! } : { password: v });
    if (error) throw new Error(({ same_password: 'Choisis un mot de passe différent.', sms_send_failed: 'Le SMS n\'est pas parti.', phone_exists: 'Ce numéro est déjà utilisé.', email_exists: 'Cette adresse est déjà utilisée.', reauthentication_needed: 'Reconnecte-toi puis réessaie.' } as Record<string, string>)[error.code ?? ''] ?? 'Modification impossible pour le moment.');
    if (kind === 'phone') setSent(phone!); else { toast(kind === 'email' ? 'Confirme avec le lien envoyé à cette adresse' : 'Mot de passe enregistré'); close(); }
  }); setBusy(false); if (good) await reload('people'); };
  return sent ? <><Txt dim>{`Entre le code envoyé au ${sent}.`}</Txt><Field label="Code" value={code} onChangeText={(x) => setCode(x.replace(/\D/g, '').slice(0, 8))} keyboardType="number-pad" /><Button label="Valider" busy={busy} disabled={code.length < 6} onPress={() => void go()} /></> : <><Field label={{ email: 'Nouvelle adresse', phone: 'Nouveau numéro', password: 'Nouveau mot de passe' }[kind]} value={v} onChangeText={setV} secure={kind === 'password'} keyboardType={kind === 'email' ? 'email-address' : kind === 'phone' ? 'phone-pad' : undefined} autoCapitalize="none" error={v.length > 3 ? bad : ''} /><Button label="Enregistrer" busy={busy} disabled={!!bad} onPress={() => void go()} /></>;
}
const TABLES = ['profiles', 'user_settings', 'privacy_settings', 'friendships', 'friend_requests', 'blocked_users', 'conversations', 'stories', 'calls', 'subscriptions', 'payments', 'reports', 'ai_conversations'];
/** Export lu avec mes propres droits : la base ne donne que ce qui m'appartient ou que je peux voir. */
async function exportAll(me: string) {
  const out: Record<string, unknown> = { exporte_le: new Date().toISOString() };
  for (const t of TABLES) out[t] = ok(await supabase.from(t).select('*').limit(5000));
  const messages: unknown[] = []; for (let i = 0; i < 50_000; i += 1000) { const d = ok(await supabase.from('messages').select('*').eq('sender_id', me).order('created_at').range(i, i + 999)); messages.push(...d); if (d.length < 1000) break; }
  const f = new File(Paths.cache, 'mes-donnees-vynex.json'); if (f.exists) f.delete(); f.create(); f.write(JSON.stringify({ ...out, messages }, null, 2)); await Sharing.shareAsync(f.uri, { mimeType: 'application/json' });
}
function Delete({ close }: { close: () => void }) { const [w, setW] = useState(''), [busy, setBusy] = useState(false), out = useAuth((s) => s.signOut); return <><Field label="Écris SUPPRIMER pour confirmer" value={w} onChangeText={setW} autoCapitalize="characters" /><Button label="Supprimer pour toujours" kind="danger" busy={busy} disabled={w.trim().toUpperCase() !== 'SUPPRIMER'} onPress={async () => { setBusy(true); if (await attempt(() => api('DELETE', '/account', { confirm: 'SUPPRIMER' }, 60_000), 'Compte supprimé')) { close(); await out(); } setBusy(false); }} /></>; }
function Account() {
  const u = useAuth((s) => s.session?.user), { me } = useCalls(), [busy, setBusy] = useState(false), form = (kind: 'email' | 'phone' | 'password', title: string) => sheet({ title, body: (close) => <Change kind={kind} close={close} /> });
  return <><Card><Item label="Adresse e-mail" sub={u?.email || 'Aucune'} on={() => form('email', 'Adresse e-mail')} /><Item label="Téléphone" sub={u?.phone ? `+${u.phone.replace(/^\+/, '')}, vérifié` : 'Aucun'} on={() => form('phone', 'Numéro de téléphone')} /><Item label="Mot de passe" sub="Pour te connecter aussi avec ton e-mail" on={() => form('password', 'Mot de passe')} /></Card>
    <Card><Item label="Exporter mes données" sub={busy ? 'Préparation…' : 'Un fichier avec ton profil et tes messages'} off={busy} on={async () => { setBusy(true); await attempt(() => exportAll(me)); setBusy(false); }} /><Item label="Supprimer mon compte" danger on={() => sheet({ title: 'Supprimer ton compte ?', text: 'Ton profil, tes messages, tes photos et tes stories seront effacés pour toujours, pour tout le monde.', body: (close) => <Delete close={close} /> })} /></Card></>;
}
/* ── Confidentialité ── */
type Aud = 'everyone' | 'friends' | 'friends_except' | 'nobody';
const AUD: [Aud, string][] = [['everyone', 'Tout le monde'], ['friends', 'Mes amis'], ['friends_except', 'Mes amis, sauf…'], ['nobody', 'Personne']];
function Except({ now, save, close }: { now: string[]; save: (l: string[]) => void; close: () => void }) { const q = useFriends(), [l, setL] = useState(now); return q.data?.length ? <>{q.data.map((p) => <PersonRow key={p.id} p={p} picked={l.includes(p.id)} on={() => setL((x) => (x.includes(p.id) ? x.filter((y) => y !== p.id) : [...x, p.id]))} />)}<Button label="Enregistrer" onPress={() => { save(l); close(); }} /></> : <Empty q={q} title="Aucun ami pour le moment" />; }
function Privacy() {
  const { me } = useCalls(), q = useQuery({ queryKey: ['privacy'], queryFn: async () => ok(await supabase.from('privacy_settings').select('*').eq('user_id', me).single()) as Record<string, any> }), v = q.data;
  const blocked = useQuery({ queryKey: ['blocked'], queryFn: async () => ok(await supabase.rpc('blocked_people')) as { id: string; name: string; username: string }[] });
  const save = (p: object) => attempt(async () => { ok(await supabase.from('privacy_settings').update(p).eq('user_id', me).select('user_id').single()); await reload('privacy', 'typing-ok'); });
  if (!v) return <Empty q={q} title="" />;
  const except = () => sheet({ title: 'Masquer à ces amis', body: (close) => <Except now={v.excluded} save={(excluded) => void save({ excluded })} close={close} /> });
  const row = (k: string, label: string) => <Item key={k} label={label} sub={AUD.find((a) => a[0] === v[k])?.[1]} on={() => sheet({ title: label, actions: AUD.map(([a, l]) => ({ label: v[k] === a ? `${l} ✓` : l, on: async () => { await save({ [k]: a }); if (a === 'friends_except') except(); } })) })} />;
  return <><Head>Qui peut voir</Head><Card>{row('photo', 'Ma photo')}{row('bio', 'Ma biographie')}{row('online', 'Mon statut en ligne')}{row('last_seen', 'Ma dernière connexion')}{row('stories', 'Mes stories')}{row('phone', 'Mon numéro de téléphone')}</Card>
    <Head>Qui peut</Head><Card>{row('messages', 'M\'écrire')}{row('calls', 'M\'appeler')}{row('groups', 'M\'ajouter à un groupe')}</Card>
    <Card><Item label="Amis exclus" sub={v.excluded.length ? `${v.excluded.length} personne${v.excluded.length > 1 ? 's' : ''}` : 'Pour le choix « Mes amis, sauf… »'} on={except} /></Card>
    <Head>Messages</Head><Card><Toggle label="Confirmations de lecture" sub="Montre quand tu as lu un message" value={v.read_receipts} on={(x) => void save({ read_receipts: x })} /><Toggle label="Indicateur de saisie" sub="Montre « écrit… » pendant que tu tapes" value={v.typing} on={(x) => void save({ typing: x })} /></Card>
    <Head>Utilisateurs bloqués</Head>{blocked.data?.length ? <Card>{blocked.data.map((b) => <Item key={b.id} label={b.name} sub={`@${b.username}`} on={() => confirm(`Débloquer ${b.name} ?`, '', 'Débloquer', () => unblock(b.id), false)} />)}</Card> : <Txt dim style={{ marginLeft: 4 }}>Tu n'as bloqué personne.</Txt>}
    <Txt dim style={{ fontSize: 14 }}>Avant 18 ans, seuls tes amis peuvent te contacter et voir ton profil, quels que soient ces choix.</Txt></>;
}
/* ── Sécurité ── */
function Security() {
  const { on, after, set } = useLock();
  const flip = (x: boolean) => attempt(async () => { if (x && !(await canLock())) return toast('Ajoute d\'abord une empreinte ou un code dans les réglages du téléphone.'); if (await unlock()) set({ on: x }); });
  return <><Card><Toggle label="Verrouiller Vynex" sub="Empreinte, visage ou code du téléphone à l'ouverture" value={on} on={(x) => void flip(x)} /></Card>{on && <Choice label="Verrouillage automatique" value={String(after)} onChange={(x) => set({ after: Number(x) })} options={[['0', 'Tout de suite'], ['1', 'Après 1 min'], ['5', 'Après 5 min'], ['30', 'Après 30 min']]} />}
    <Card><Item label="Déconnecter mes autres appareils" sub="Ton téléphone actuel reste connecté" on={() => confirm('Déconnecter les autres appareils ?', 'Ils devront se reconnecter à Vynex. Cela peut prendre jusqu\'à une heure.', 'Déconnecter', () => attempt(async () => { const { error } = await supabase.auth.signOut({ scope: 'others' }); if (error) throw error; }, 'Autres appareils déconnectés'))} /></Card>
    <Head>Pas encore disponible</Head><Card><Item label="Double authentification" sub="Prévue dans une prochaine version" off /><Item label="Alertes de connexion" sub="Prévues dans une prochaine version" off /></Card>
    <Txt dim style={{ fontSize: 14 }}>Les échanges avec Vynex passent par une connexion sécurisée. Les messages ne sont pas chiffrés de bout en bout : le responsable du serveur pourrait techniquement y accéder.</Txt></>;
}
/* ── Notifications ── */
function Notifs() {
  const p = usePrefs(), t = (k: keyof Notif, label: string, sub?: string) => <Toggle key={k} label={label} sub={sub} value={p.notif[k]} off={k !== 'silent' && p.notif.silent && (k === 'sound' || k === 'vibrate')} on={(x) => p.set({ notif: { ...p.notif, [k]: x } })} />;
  return <><Head>Me prévenir pour</Head><Card>{t('messages', 'Messages privés')}{t('groups', 'Groupes')}{t('stories', 'Stories de mes amis')}</Card><Head>Style</Head><Card>{t('preview', 'Aperçu du message', 'Affiche le texte dans la notification')}{t('sound', 'Son')}{t('vibrate', 'Vibrations')}{t('silent', 'Mode silencieux', 'Ni son ni vibration')}</Card><Card><Item label="Réglages du téléphone" sub="Autoriser ou couper les notifications de Vynex" on={() => void Linking.openSettings()} /></Card><Txt dim style={{ fontSize: 14 }}>{pushOn() ? 'Vynex peut te prévenir même quand l\'app est fermée. Le texte des messages n\'est jamais envoyé avec l\'alerte.' : 'Pour l\'instant, Vynex te prévient quand l\'app est ouverte ou vient de passer en arrière-plan. Les alertes de l\'app fermée demandent Firebase, pas encore relié.'}</Txt></>;
}
/* ── Apparence ── */
function Look() {
  const p = usePrefs();
  return <><Choice label="Thème" value={p.mode} onChange={p.setMode} options={[['auto', 'Système'], ['light', 'Clair'], ['dark', 'Sombre']]} /><Choice label="Couleur" value={p.color} onChange={(color) => p.set({ color })} options={(Object.keys(COLORS) as (keyof typeof COLORS)[]).map((k) => [k, COLORS[k][0]])} /><Choice label="Taille du texte" value={String(p.size)} onChange={(x) => p.set({ size: Number(x) })} options={[['0.9', 'Petite'], ['1', 'Normale'], ['1.15', 'Grande'], ['1.3', 'Très grande']]} /><Choice label="Fond des discussions" value={p.wall} onChange={(wall) => p.set({ wall })} options={(Object.keys(WALLS) as (keyof typeof WALLS)[]).map((k) => [k, WALLS[k][0]])} /><Card><Toggle label="Animations" sub="Transitions entre les écrans" value={p.motion} on={(motion) => p.set({ motion })} /></Card><Card><Item label="Langue" sub="Français. Les autres langues viendront plus tard." off /></Card></>;
}
/* ── Stockage et données ── */
function Data() {
  const p = usePrefs(), { me } = useCalls(), q = useQuery({ queryKey: ['usage'], queryFn: async () => { const d = ok(await supabase.from('messages').select('kind, payload').eq('sender_id', me).in('kind', ['image', 'video', 'voice', 'file']).is('deleted_at', null).limit(5000)) as { kind: string; payload: { size?: number } }[], s = (k: string) => d.filter((x) => x.kind === k).reduce((a, x) => a + (x.payload.size ?? 0), 0); return { image: s('image'), video: s('video'), voice: s('voice'), file: s('file') }; } });
  const clear = () => attempt(() => { const d = new Directory(Paths.cache, 'vynex'); if (d.exists) d.delete(); }, 'Fichiers temporaires effacés');
  return <><Head>Fichiers que j'ai envoyés</Head>{q.data ? <Card>{([['image', 'Photos'], ['video', 'Vidéos'], ['voice', 'Messages vocaux'], ['file', 'Documents']] as const).map(([k, l]) => <Item key={k} label={l} right={<Txt dim>{sizeText(q.data[k]) || '0 Ko'}</Txt>} />)}</Card> : <Empty q={q} title="" />}
    <Card><Item label="Effacer les fichiers temporaires" sub="Copies ouvertes sur ce téléphone. Tes messages restent." on={() => void clear()} /></Card><Head>Consommation internet</Head><Card><Toggle label="Télécharger les photos automatiquement" sub="Sinon, touche une photo pour la voir" value={p.autoPhotos} off={p.saver} on={(autoPhotos) => p.set({ autoPhotos })} /><Toggle label="Économie de données" sub="Photos plus légères et jamais téléchargées seules" value={p.saver} on={(saver) => p.set({ saver })} /></Card></>;
}
/* ── Aide ── */
const FAQ: [string, string][] = [['Comment ajouter un ami ?', 'Dans Contacts, cherche son @identifiant ou scanne son QR code, puis envoie une demande.'], ['Pourquoi je ne peux pas écrire à quelqu\'un ?', 'Par défaut, seuls les amis peuvent s\'écrire. Attends que ta demande soit acceptée.'], ['Que veulent dire les coches ?', 'Une horloge : en attente. Une coche : envoyé. Deux coches : reçu. Deux coches colorées : lu, si la personne le partage.'], ['Puis-je récupérer un message supprimé ?', 'Non. « Supprimer pour tous » est définitif.'], ['Mes stories restent combien de temps ?', '24 heures, puis plus personne ne peut les voir.']];
function Help() { return <><Card>{FAQ.map(([a, b]) => <Item key={a} label={a} on={() => sheet({ title: a, text: b })} />)}</Card><Card><Item label="Signaler un problème" on={() => report('bug')} /><Item label="Proposer une idée" on={() => report('suggestion')} /></Card></>; }
function About() { const s = useServices().data, l = (x?: boolean) => (x === undefined ? 'Vérification…' : x ? 'Activé' : 'Pas encore activé'); return <><Card><Item label="Version" right={<Txt dim>{`${Constants.expoConfig?.version ?? ''}, essai`}</Txt>} /><Item label="Appels audio et vidéo" right={<Txt dim>{l(s?.appels)}</Txt>} /><Item label="Vynex AI" right={<Txt dim>{l(s?.ia)}</Txt>} /><Item label="Alertes app fermée" right={<Txt dim>{l(s?.notifs)}</Txt>} /></Card><View><Txt dim style={{ fontSize: 14 }}>Vynex est une application de messagerie en cours de développement.</Txt></View></>; }
