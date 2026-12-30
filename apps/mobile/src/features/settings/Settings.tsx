import Constants from 'expo-constants';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { Bug, FileDown, FileText, LifeBuoy, Lightbulb, Lock as Padlock, Phone, ShieldCheck, Smartphone, Trash2, UserRound, type IconType } from '../../core/icones';
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { Linking, View } from 'react-native';
import { getCameraPermissionsAsync, getMediaLibraryPermissionsAsync } from 'expo-image-picker';
import { getForegroundPermissionsAsync } from 'expo-location';
import { getRecordingPermissionsAsync } from 'expo-audio';
import { getPermissionsAsync } from 'expo-notifications';
import { setStringAsync } from 'expo-clipboard';
import { alertes, configureAlertes } from '../../core/alertes';
import { api } from '../../core/api';
import { coffre } from '../../core/coffre';
import { client, ok, quick, reload, rpc } from '../../core/db';
import { newPhone, PhoneField } from '../../core/PhoneField';
import { forgetPics } from '../../core/pic';
import { forgetFiles } from '../messages/save';
import { attempt, confirm, sheet, toast } from '../../core/dialog';
import { CONFIRMER } from '../../core/erreurs';
import { LangList } from '../../core/LangList';
import { langue, setLangue, type Langue } from '../../core/langue';
import { useNav, type S } from '../../core/nav';
import { ago } from '../../core/profiles';
import { pushOn, registerPush } from '../../core/push';
import { CALL_TONES, MSG_TONES, tryCall, tryMsg } from '../../core/sons';
import { supabase } from '../../core/supabase';
import { COLORS, isPlusStyle, PLUS_COLORS, PLUS_WALLS, usePlus, usePrefs, WALLS, type Notif, type Prefs } from '../../core/theme';
import { Button, Card, Empty, Field, Head, Item, Line, Screen, Toggle, Txt } from '../../core/ui';
import { ModelList } from '../ai/Ai';
import { useModels, useServices } from '../ai/api';
import { retryNatural } from '../ai/natural';
import { LiveVoices, VoiceList } from '../ai/VoiceList';
import { phoneVoices, quiet, sample, say } from '../ai/speech';
import { useAuth } from '../auth/store';
import { myId, openAll } from '../messages/scelle';
import { SealSettings } from '../messages/Secret';
import { authMessage, phoneE164, phonePretty } from '../auth/validation';
import { useCalls } from '../calls/CallProvider';
import { sizeText } from '../messages/data';
import { askUnblock, blockedQ, report } from '../people/actions';
import { PersonRow, useFriends } from '../people/Picker';
import { Choice } from '../profile/ProfileSetup';
import { canLock, unlock, useLock } from './lock';

/** Cinq secondes pour se raviser : le message ne part qu'ensuite, et l'autre ne voit rien. */
function UndoRow() { const on = usePrefs((s) => s.undo); return <Toggle label="Annuler l'envoi" sub="Vos textes partent après 5 secondes. Pendant ce temps, vous pouvez les reprendre." value={on} on={(undo) => usePrefs.getState().set({ undo })} />; }
export const PAGES: Record<string, string> = { langue: 'Langue', compte: 'Mon compte', securite: 'Sécurité', chiffrement: 'Chiffrement', double: 'Double authentification', appareils: 'Appareils connectés', connexions: 'Historique des connexions', confidentialite: 'Confidentialité', bloques: 'Utilisateurs bloqués', notifications: 'Notifications', apparence: 'Apparence', voix: 'Voix', modeles: 'Modèles IA', integrations: 'Intégrations', donnees: 'Stockage et données', aide: 'Centre d\'aide', apropos: 'À propos de Vynex' };
export function Settings({ navigation: n, route: { params: { page } } }: S<'Settings'>) {
  const P = ({ langue: Lang, compte: Account, securite: Security, chiffrement: SealSettings, double: Mfa, appareils: Devices, connexions: Logins, confidentialite: Privacy, bloques: Blocked, notifications: Notifs, apparence: Look, voix: VoicePage, modeles: Models, integrations: Links, donnees: Data, aide: Help, apropos: About } as Record<string, () => React.ReactElement>)[page] ?? About;
  return <Screen title={PAGES[page] ?? ''} onBack={() => n.goBack()} scroll><P /></Screen>;
}
const Models = () => <ModelList />;
/* ── Mon compte ── */
/** Changer de numéro : le nouveau n'est pris en compte qu'une fois son code reçu et vérifié. */
function Change({ close }: { close: () => void }) {
  const [tel, setTel] = useState(newPhone), [code, setCode] = useState(''), [sent, setSent] = useState(''), [busy, setBusy] = useState(false), phone = phoneE164(tel.text, tel.iso);
  const go = async () => { setBusy(true); const good = await attempt(async () => {
    if (sent) { const { error } = await supabase.auth.verifyOtp({ phone: sent, token: code, type: 'phone_change' }); if (error) throw new Error('Code incorrect ou expiré.'); toast('Numéro vérifié'); return close(); }
    const { error } = await supabase.auth.updateUser({ phone: phone! });
    if (error) throw new Error(({ phone_exists: 'Ce numéro est déjà utilisé.', insufficient_aal: 'Reconnectez-vous avec votre code de double authentification.', reauthentication_needed: 'Reconnectez-vous puis réessayez.' } as Record<string, string>)[error.code ?? ''] ?? authMessage(error));
    setSent(phone!);
  }); setBusy(false); if (good) await reload('people'); };
  return sent ? <><Txt dim>{`Entrez le code envoyé au ${phonePretty(sent)}.`}</Txt><Field label="Code" value={code} onChangeText={(x) => setCode(x.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" autoComplete="sms-otp" /><Button label="Valider" busy={busy} disabled={code.length < 6} onPress={() => void go()} /></> : <><PhoneField label="Nouveau numéro" value={tel} on={setTel} error={tel.text.length > 5 && !phone ? 'Numéro incorrect.' : ''} /><Button label="Recevoir le code" busy={busy} disabled={!phone} onPress={() => void go()} /></>;
}
const TABLES = ['profiles', 'user_settings', 'privacy_settings', 'friendships', 'friend_requests', 'blocked_users', 'conversations', 'stories', 'calls', 'subscriptions', 'payments', 'reports', 'ai_reports', 'ai_conversations'];
/** Export lu avec mes propres droits : la base ne donne que ce qui m'appartient ou que je peux voir. */
async function exportAll(me: string) {
  const out: Record<string, unknown> = { exporte_le: new Date().toISOString() };
  for (const t of TABLES) out[t] = ok(await supabase.from(t).select('*').limit(5000));
  const messages: unknown[] = []; for (let i = 0; i < 50_000; i += 1000) { const d = ok(await supabase.from('messages').select('*').eq('sender_id', me).order('created_at').range(i, i + 999)); messages.push(...await openAll(me, d as never)); if (d.length < 1000) break; }
  const f = new File(Paths.cache, 'mes-donnees-vynex.json'); if (f.exists) f.delete(); f.create(); f.write(JSON.stringify({ ...out, messages }, null, 2)); await Sharing.shareAsync(f.uri, { mimeType: 'application/json' });
}
function Delete({ close }: { close: () => void }) { const [w, setW] = useState(''), [busy, setBusy] = useState(false), out = useAuth((s) => s.signOut), mot = 'SUPPRIMER'; return <><Field label="Écrivez SUPPRIMER pour confirmer" value={w} onChangeText={setW} autoCapitalize="characters" /><Button label="Supprimer pour toujours" kind="danger" busy={busy} disabled={w.trim().toUpperCase() !== mot} onPress={async () => { setBusy(true); if (await attempt(() => api('DELETE', '/account', { confirm: CONFIRMER }, 60_000), 'Compte supprimé')) { await myId().then((me) => coffre?.forget(me)).catch(() => {}); close(); await out(); } setBusy(false); }} /></>; }
function Account() {
  const u = useAuth((s) => s.session?.user), { me } = useCalls(), [busy, setBusy] = useState(false), n = useNav();
  return <><Head>Informations personnelles</Head><Card><Item icon={UserRound} label="Nom, identifiant et photo" on={() => n.navigate('EditProfile')} /></Card>
    <Head>Connexion</Head><Card><Item icon={Phone} label="Numéro de téléphone" sub={u?.phone ? `${phonePretty(u.phone)}, vérifié` : 'Aucun numéro vérifié'} on={() => sheet({ title: 'Changer de numéro', text: 'Un code sera envoyé au nouveau numéro. Vos messages et vos groupes restent.', body: (close) => <Change close={close} /> })} /></Card>
    <Txt dim style={{ fontSize: 14, marginHorizontal: 4 }}>Votre numéro est la clé de votre compte : on se connecte avec lui et un code reçu par SMS. Avant de changer de carte SIM, changez-le ici.</Txt>
    <Head>Données</Head><Card><Item icon={FileDown} label="Exporter mes données" sub={busy ? 'Préparation…' : 'Un fichier avec votre profil et vos messages'} off={busy} on={async () => { setBusy(true); await attempt(() => exportAll(me)); setBusy(false); }} /><Line inset={64} /><Item icon={Trash2} label="Supprimer mon compte" danger on={() => sheet({ title: 'Supprimer votre compte ?', text: 'Votre profil, vos messages, vos photos, vos stories et vos canaux seront effacés pour toujours, pour tout le monde.', body: (close) => <Delete close={close} /> })} /></Card></>;
}
/* ── Confidentialité ── */
type Aud = 'everyone' | 'friends' | 'friends_except' | 'nobody';
const AUD: [Aud, string][] = [['everyone', 'Tout le monde'], ['friends', 'Mes amis'], ['friends_except', 'Mes amis, sauf…'], ['nobody', 'Personne']];
function Except({ now, save, close }: { now: string[]; save: (l: string[]) => void; close: () => void }) { const q = useFriends(), [l, setL] = useState(now); return q.data?.length ? <>{q.data.map((p) => <PersonRow key={p.id} p={p} picked={l.includes(p.id)} on={() => setL((x) => (x.includes(p.id) ? x.filter((y) => y !== p.id) : [...x, p.id]))} />)}<Button label="Enregistrer" onPress={() => { save(l); close(); }} /></> : <Empty q={q} title="Aucun ami pour le moment" />; }
function Privacy() {
  const tr = usePrefs((x) => x.translate), sg = usePrefs((x) => x.suggest);
  const { me } = useCalls(), q = useQuery(privacyQ(me)), v = q.data;
  const n = useNav();
  const save = (p: object) => attempt(() => quick([[['privacy'], (d: object) => ({ ...d, ...p })]], async () => ok(await supabase.from('privacy_settings').update(p).eq('user_id', me).select('user_id').single()), 'typing-ok'));
  if (!v) return <Empty q={q} title="" />;
  const except = () => sheet({ title: 'Masquer à ces amis', body: (close) => <Except now={v.excluded} save={(excluded) => void save({ excluded })} close={close} /> });
  const row = (k: string, label: string) => <Item key={k} label={label} sub={AUD.find((a) => a[0] === v[k])?.[1]} on={() => sheet({ title: label, actions: AUD.map(([a, l]) => ({ label: v[k] === a ? `${l} ✓` : l, on: async () => { await save({ [k]: a }); if (a === 'friends_except') except(); } })) })} />;
  return <><Head>Visibilité du profil</Head><Card>{row('photo', 'Ma photo')}{row('bio', 'Ma biographie')}{row('online', 'Mon statut en ligne')}{row('last_seen', 'Ma dernière connexion')}{row('stories', 'Mes stories')}{row('phone', 'Mon numéro de téléphone')}</Card>
    <Head>Qui peut</Head><Card>{row('messages', 'M\'écrire')}{row('calls', 'M\'appeler')}{row('groups', 'M\'ajouter à un groupe')}</Card>
    <Card><Item label="Amis exclus" sub={v.excluded.length ? `${v.excluded.length} personne${v.excluded.length > 1 ? 's' : ''}` : 'Pour le choix « Mes amis, sauf… »'} on={except} /></Card>
    <Head>Contacts</Head><Card><Toggle label="Me trouver avec mon numéro" sub="Les personnes qui ont votre numéro dans leurs contacts voient votre compte" value={v.find_by_phone ?? true} on={(x) => void save({ find_by_phone: x })} /></Card>
    <Head>Vynex AI dans les discussions</Head><Card><Toggle label="Traduire avec l'IA" sub="En écrivant et sous les messages reçus. Seul le texte choisi est envoyé à OpenAI." value={tr} on={(translate) => usePrefs.getState().set({ translate })} /><Toggle label="Réponses suggérées" sub="Un bouton sous les messages reçus. Rien n'est envoyé tant que vous ne le touchez pas." value={sg} on={(suggest) => usePrefs.getState().set({ suggest })} /></Card>
    <Head>Envoi</Head><Card><UndoRow /></Card>
    <Head>Messages</Head><Card><Toggle label="Confirmations de lecture" sub="Montre quand vous avez lu un message" value={v.read_receipts} on={(x) => void save({ read_receipts: x })} /><Toggle label="Indicateur de saisie" sub="Montre « écrit… » pendant que vous écrivez" value={v.typing} on={(x) => void save({ typing: x })} /></Card>
    <Card><Item label="Utilisateurs bloqués" on={() => n.push('Settings', { page: 'bloques' })} /></Card>
    <Txt dim style={{ fontSize: 14 }}>Avant 18 ans, seuls vos amis peuvent vous contacter et voir votre profil, quels que soient ces choix.</Txt>
    <Txt dim style={{ fontSize: 14 }}>Si Vynex se ferme ou rencontre une erreur, un rapport technique est envoyé au responsable : modèle du téléphone, cause, temps d'ouverture et fonctionnement de l'IA vidéo. Aucun contact n'y figure et vos messages n'y sont pas ajoutés.</Txt></>;
}
function Blocked() {
  const q = useQuery(blockedQ());
  return q.data?.length ? <Card>{q.data.map((b, i) => <View key={b.id}>{i > 0 && <Line inset={14} />}<Item label={b.name} sub={`@${b.username}`} right={<Button label="Débloquer" kind="link" onPress={() => askUnblock(b.id, b.name)} />} /></View>)}</Card> : <Empty q={q} title="Aucun utilisateur bloqué" text="Les personnes que vous bloquez apparaîtront ici." />;
}
/* ── Sécurité ── */
function Security() {
  const { on, after, set } = useLock(), n = useNav(), mfa = useMfa();
  const flip = (x: boolean) => attempt(async () => { if (x && !(await canLock())) return toast('Ajoutez d\'abord une empreinte ou un code dans les réglages du téléphone.'); if (await unlock()) set({ on: x }); });
  return <><Card><Toggle label="Verrouiller Vynex" sub="Empreinte, visage ou code du téléphone à l'ouverture" value={on} on={(x) => void flip(x)} /></Card>{on && <Choice label="Verrouillage automatique" value={String(after)} onChange={(x) => set({ after: Number(x) })} options={[['0', 'Tout de suite'], ['1', 'Après 1 min'], ['5', 'Après 5 min'], ['30', 'Après 30 min']]} />}
    <Card><Item label="Chiffrement de bout en bout" sub="Ce qui est protégé, et votre code de récupération" on={() => n.push('Settings', { page: 'chiffrement' })} /></Card>
    <Card><Item label="Double authentification" sub={mfa.data === undefined ? undefined : mfa.data ? 'Activée' : 'Désactivée'} on={() => n.push('Settings', { page: 'double' })} /><Line inset={14} /><Item label="Appareils connectés" sub="Voir et fermer les sessions" on={() => n.push('Settings', { page: 'appareils' })} /><Line inset={14} /><Item label="Historique des connexions" on={() => n.push('Settings', { page: 'connexions' })} /></Card>
    <Txt dim style={{ fontSize: 14 }}>Les échanges avec Vynex passent par une connexion sécurisée. En plus, une discussion peut être chiffrée de bout en bout : seuls ses membres peuvent alors la lire.</Txt></>;
}
type Factor = { id: string } | null;
const useMfa = () => useQuery(mfaQ());
const MFA_BAD: Record<string, string> = { mfa_verification_failed: 'Code incorrect. Attendez le suivant et réessayez.', mfa_totp_enroll_not_enabled: 'La double authentification est désactivée dans Supabase.', insufficient_aal: 'Reconnectez-vous avec votre code, puis réessayez.' };
const mfaFail = (e: { code?: string }) => new Error(MFA_BAD[e.code ?? ''] ?? 'Action impossible pour le moment. Réessayez.');
/** Application d'authentification (codes à 6 chiffres). Une fois activée, la base refuse toute session sans ce code. */
function Mfa() {
  const q = useMfa(), [f, setF] = useState<{ id: string; secret: string; uri: string } | null>(null), [code, setCode] = useState(''), [busy, setBusy] = useState(false);
  const act = async (g: () => Promise<unknown>, done?: string) => { setBusy(true); const good = await attempt(g, done); setBusy(false); return good; };
  const begin = () => act(async () => { const old = await supabase.auth.mfa.listFactors(); for (const x of old.data?.all.filter((y) => y.status !== 'verified') ?? []) await supabase.auth.mfa.unenroll({ factorId: x.id }); const { data, error } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: `Vynex ${Date.now()}`, issuer: 'Vynex' }); if (error) throw mfaFail(error); setF({ id: data.id, secret: data.totp.secret, uri: data.totp.uri }); });
  const check = () => act(async () => { const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: f!.id, code }); if (error) { setCode(''); throw mfaFail(error); } setF(null); setCode(''); await q.refetch(); }, 'Double authentification activée');
  if (q.data === undefined) return <Empty q={q} title="" />;
  if (q.data) return <><Txt>La double authentification est activée. Un code de votre application d'authentification est demandé à chaque nouvelle connexion.</Txt><Button label="Désactiver" kind="danger" busy={busy} onPress={() => confirm('Désactiver la double authentification ?', 'Le code reçu par SMS suffira pour entrer dans votre compte.', 'Désactiver', () => act(async () => { const { error } = await supabase.auth.mfa.unenroll({ factorId: q.data!.id }); if (error) throw mfaFail(error); await supabase.auth.refreshSession(); await q.refetch(); }, 'Double authentification désactivée'))} /></>;
  if (!f) return <><Txt>Protégez votre compte avec un second code à 6 chiffres, en plus de celui reçu par SMS. Même si quelqu'un prend votre carte SIM, il ne pourra pas entrer. Il vous faut une application comme Google Authenticator, Microsoft Authenticator ou Aegis.</Txt><Txt dim>Si vous perdez cette application, vous ne pourrez plus vous connecter seul. Gardez une copie de la clé dans un endroit sûr.</Txt><Button label="Activer" busy={busy} onPress={() => void begin()} /></>;
  return <><Txt bold>1. Ajoutez Vynex dans votre application</Txt><Button label="Ouvrir mon application" kind="soft" onPress={() => void Linking.openURL(f.uri).catch(() => toast('Aucune application trouvée. Copiez la clé à la place.'))} /><Card style={{ padding: 14, gap: 4 }}><Txt dim style={{ fontSize: 14 }}>Ou entrez cette clé à la main</Txt><Txt bold>{f.secret.replace(/(.{4})/g, '$1 ').trim()}</Txt></Card><Button label="Copier la clé" kind="soft" onPress={() => { void setStringAsync(f.secret); toast('Clé copiée. Ne la partagez avec personne.'); }} />
    <Txt bold style={{ marginTop: 8 }}>2. Entrez le code affiché</Txt><Field label="Code à 6 chiffres" value={code} onChangeText={(x) => setCode(x.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" autoComplete="one-time-code" /><Button label="Valider et activer" busy={busy} disabled={code.length < 6} onPress={() => void check()} /><Button label="Annuler" kind="link" onPress={() => { void supabase.auth.mfa.unenroll({ factorId: f.id }); setF(null); setCode(''); }} /></>;
}
type Session = { id: string; device: string; created_at: string; seen_at: string; current: boolean };
function Devices() {
  const q = useQuery(sessionsQ()), d = q.data;
  const end = (x: Session) => confirm('Déconnecter cet appareil ?', 'Il devra se reconnecter à Vynex. Cela peut prendre jusqu\'à une heure.', 'Déconnecter', () => attempt(async () => { await rpc('end_session', { s: x.id }); await q.refetch(); }, 'Appareil déconnecté'));
  if (!d?.length) return <Empty q={q} title="Aucun appareil" />;
  return <><Card>{d.map((x, i) => <View key={x.id}>{i > 0 && <Line inset={64} />}<Item icon={Smartphone} label={x.device || 'Appareil non identifié'} sub={x.current ? 'Cet appareil' : `Actif ${ago(x.seen_at)}. Touchez pour déconnecter.`} on={x.current ? undefined : () => end(x)} /></View>)}</Card>
    {d.length > 1 && <Button label="Déconnecter tous les autres" kind="danger" onPress={() => confirm('Déconnecter les autres appareils ?', 'Ils devront se reconnecter à Vynex. Cela peut prendre jusqu\'à une heure.', 'Déconnecter', () => attempt(async () => { const { error } = await supabase.auth.signOut({ scope: 'others' }); if (error) throw error; await q.refetch(); }, 'Autres appareils déconnectés'))} />}</>;
}
function Logins() {
  const q = useQuery(loginsQ());
  return q.data?.length ? <><Card>{q.data.map((x, i) => <View key={x.session_id}>{i > 0 && <Line inset={64} />}<Item icon={Smartphone} label={x.device || 'Appareil non identifié'} sub={`Connecté ${ago(x.created_at)}`} /></View>)}</Card><Txt dim style={{ fontSize: 14 }}>Un appareil que vous ne reconnaissez pas ? Déconnectez-le, puis activez la double authentification.</Txt></> : <Empty q={q} title="Aucune connexion enregistrée" text="Les prochaines connexions apparaîtront ici." />;
}
/* ── Notifications ── */
function Notifs() {
  const tones = usePrefs(), [busy, setBusy] = useState(false), [sent, setSent] = useState(false);
  const trial = async () => { setBusy(true); setSent(false); setSent(await attempt(async () => { await registerPush(); await api('POST', '/notifier', { type: 'essai' }); })); setBusy(false); };
  const p = usePrefs(), v = p.notif, t = (k: keyof Notif, label: string, sub?: string) => <Toggle key={k} label={label} sub={sub} value={v[k]} off={(k !== 'dnd' && v.dnd) || (v.silent && (k === 'sound' || k === 'vibrate'))} on={(x) => p.set({ notif: { ...p.notif, [k]: x } })} />;
  return <><Card>{t('dnd', 'Ne pas déranger', 'Aucune alerte ni sonnerie, même pour les appels')}</Card><Head>Me prévenir pour</Head><Card>{t('messages', 'Messages privés')}{t('groups', 'Groupes')}{t('channels', 'Canaux', 'Nouvelles publications')}{t('calls', 'Appels', 'Sinon, l\'appel s\'affiche sans sonner')}{t('invites', 'Invitations', 'Demandes d\'amis, ajouts à un groupe ou à un canal')}{t('security', 'Sécurité du compte', 'Nouvelle connexion, numéro changé')}{t('stories', 'Stories de mes amis')}</Card><Head>Sons et vibrations</Head><Card>{t('sound', 'Son')}{t('vibrate', 'Vibrations')}{t('silent', 'Mode silencieux', 'Alertes affichées sans son ni vibration')}{t('preview', 'Aperçu du message', 'Affiche le texte dans la notification')}</Card><Card><Item label="Réglages du téléphone" sub="Autoriser ou couper les notifications de Vynex" on={() => void Linking.openSettings()} /></Card><Choice label="Son des messages" value={tones.msgTone} onChange={(msgTone) => { tones.set({ msgTone }); configureAlertes(); tryMsg(msgTone); }} options={MSG_TONES.filter(([k]) => k !== 'tel' || !!alertes).map(([k, l]) => [k, l])} /><Choice label="Sonnerie des appels" value={tones.ringTone} onChange={(ringTone) => { tones.set({ ringTone }); configureAlertes(); tryCall(ringTone); }} options={CALL_TONES.filter(([k]) => k !== 'tel' || !!alertes).map(([k, l]) => [k, l])} /><Button label="Tester les alertes" kind="soft" busy={busy} onPress={() => void trial()} />{sent && <Card style={{ padding: 14 }}><Txt>Quittez Vynex maintenant et verrouillez le téléphone. L'alerte arrive dans une dizaine de secondes.</Txt></Card>}<Txt dim style={{ fontSize: 14 }}>{pushOn() ? 'Vynex peut vous prévenir même quand l\'app est fermée. Google transmet le signal, jamais le texte : votre téléphone le lit directement chez Vynex. Pour le cacher sur l\'écran, coupez « Aperçu du message ».' : 'Pour l\'instant, Vynex vous prévient quand l\'app est ouverte ou vient de passer en arrière-plan. Touchez « Tester les alertes » pour savoir ce qui manque.'}</Txt></>;
}
/* ── Apparence ── */
const keys = <T extends object>(o: T) => Object.keys(o) as (keyof T & string)[];
function Look() {
  const p = usePrefs(), n = useNav(), plus = usePlus((s) => s.on), sell = () => n.navigate('Plans');
  return <><Choice label="Thème" value={p.mode} onChange={p.setMode} options={[['dark', 'Sombre'], ['light', 'Clair'], ['auto', 'Système']]} /><Choice label="Couleur d'accent" value={p.color} onChange={(color) => p.set({ color })} options={keys(COLORS).filter((k) => !isPlusStyle(k)).map((k) => [k, COLORS[k][0]])} /><Choice label="Taille du texte" value={String(p.size)} onChange={(x) => p.set({ size: Number(x) })} options={[['0.9', 'Petite'], ['1', 'Normale'], ['1.15', 'Grande'], ['1.3', 'Très grande']]} /><Choice label="Fond des discussions" value={p.wall} onChange={(wall) => p.set({ wall })} options={keys(WALLS).filter((k) => !isPlusStyle(k)).map((k) => [k, WALLS[k][0]])} /><Head>Avec Vynex Plus</Head>{!plus && <Txt dim style={{ fontSize: 14 }}>Ces couleurs sont réservées aux abonnés.</Txt>}<Choice label="Couleurs exclusives" value={plus ? p.color : ''} onChange={(color) => (plus ? p.set({ color: color as Prefs['color'] }) : sell())} options={PLUS_COLORS.map((k) => [k as string, COLORS[k][0]] as [string, string])} /><Choice label="Fonds exclusifs" value={plus ? p.wall : ''} onChange={(wall) => (plus ? p.set({ wall: wall as Prefs['wall'] }) : sell())} options={PLUS_WALLS.map((k) => [k as string, WALLS[k][0]] as [string, string])} /><Card><Toggle label="Animations" sub="Transitions entre les écrans" value={p.motion} on={(motion) => p.set({ motion })} /></Card></>;
}
/* ── Langue ── */
/** Changer de langue relance l'app : jamais pendant un appel. */
function Lang() {
  const { call } = useCalls();
  const pick = (l: Langue) => (l === langue ? undefined : call.phase !== 'idle' && call.phase !== 'ended' ? toast("Terminez d'abord l'appel en cours.") : void attempt(() => setLangue(l)));
  return <><LangList on={pick} /><Txt dim style={{ fontSize: 14, padding: 8 }}>Vynex se relance pour changer de langue. Vos messages ne sont pas traduits.</Txt></>;
}
/* ── Voix ── */
function VoicePage() {
  const m = useModels().data, v = m?.voix, p = usePrefs(), nat = !!v?.on && p.nat, q = useQuery(voicesQ()), test = () => { quiet(); say('Bonjour, je suis Vynex AI. Voici ma voix.'); }, choose = (voice: string) => { p.set({ voice, ...(v?.on && { nat: false }) }); test(); };
  return <><Head>Mode vocal</Head><Txt dim style={{ fontSize: 14 }}>{m?.direct?.on === false ? 'La discussion en direct n\'est pas encore activée par le responsable. Le mode vocal répond un peu plus lentement.' : 'Pour parler avec Vynex AI comme au téléphone. Touchez une voix pour l\'entendre.'}</Txt>{m?.direct?.on !== false && <LiveVoices />}
    <Card><Toggle label="Interrompre en parlant" sub="Sinon, touchez la boule. À couper si l'IA s'arrête toute seule" value={p.cutIn} on={(cutIn) => p.set({ cutIn })} /><Line inset={16} /><Toggle label="Garder le texte" sub="Ce qui se dit s'ajoute à l'historique de Vynex AI" value={p.keepText} on={(keepText) => p.set({ keepText })} /></Card>
    <Choice label="Sensibilité du microphone" value={String(p.sens)} onChange={(x) => p.set({ sens: Number(x) })} options={[['1', 'Faible'], ['2', 'Normale'], ['3', 'Forte']]} /><Txt dim style={{ fontSize: 14 }}>Faible dans un endroit bruyant, forte si vous parlez doucement.</Txt>
    <Choice label="Vitesse de la voix" value={String(p.rate)} onChange={(x) => p.set({ rate: Number(x) })} options={[['0.8', 'Lente'], ['1', 'Normale'], ['1.25', 'Rapide'], ['1.5', 'Très rapide']]} />
    <Head>Lecture des réponses écrites</Head><Txt dim style={{ fontSize: 14 }}>{nat ? 'La voix naturelle lit les réponses de Vynex AI. Si elle est indisponible, celle du téléphone prend la suite.' : 'Ces voix sont celles de votre téléphone. Elles lisent les réponses de Vynex AI.'}</Txt>
    <Card><Toggle label="Voix naturelle" sub={!v ? 'Vérification…' : !v.on ? 'Pas encore activée par le responsable' : `${v.used.toLocaleString('fr-FR')} caractères lus sur ${v.limit.toLocaleString('fr-FR')} ce mois-ci`} value={nat} off={!v?.on} on={(x) => p.set({ nat: x })} /></Card>{nat && <VoiceList onPick={(x) => { retryNatural(); sample(x); }} />}{!!v?.on && <Txt dim style={{ fontSize: 14 }}>Seul le texte de la réponse à lire est envoyé à ElevenLabs, quand vous l'écoutez. Les exemples ne comptent pas dans la limite.</Txt>}
    <Head>Voix du téléphone</Head>{q.data ? <Card><Item label="Voix du téléphone" picked={!nat && !p.voice} on={() => choose('')} />{q.data.slice(0, 12).map((v, i) => <Item key={v.identifier} label={`Voix ${i + 1}`} sub={[v.language.replace('_', '-'), v.quality === 'Enhanced' ? 'qualité améliorée' : ''].filter(Boolean).join(', ')} picked={!nat && p.voice === v.identifier} on={() => choose(v.identifier)} />)}</Card> : <Empty q={q} title="" />}<Button label="Écouter un exemple" kind="soft" onPress={test} />
    <Head>Appels</Head><Card><Toggle label="Réduction du bruit" sub="Pendant les appels et les salons vocaux" value={p.noise} on={(noise) => p.set({ noise })} /></Card></>;
}
/* ── Intégrations ── */
type Ask = [string, string, () => Promise<{ granted: boolean }>];
const ASKS: Ask[] = [['Microphone', 'Appels, vocaux et dictée', getRecordingPermissionsAsync], ['Appareil photo', 'Appels vidéo, photos et QR codes', getCameraPermissionsAsync], ['Photos', 'Envoyer des images choisies', getMediaLibraryPermissionsAsync], ['Position', 'Seulement quand vous la partagez', getForegroundPermissionsAsync], ['Notifications', 'Messages et appels', getPermissionsAsync as never]];
function Links() {
  const p = usePrefs(), s = useServices(), m = useModels().data, q = useQuery(permsQ());
  useFocusEffect(useCallback(() => { void q.refetch(); }, []));
  const flip = () => (p.ai ? confirm('Déconnecter Vynex AI ?', 'Rien ne sera plus envoyé à OpenAI. Vos conversations avec l\'IA restent enregistrées.', 'Déconnecter', () => p.set({ ai: false })) : p.set({ ai: true }));
  return <><Head>Applications connectées</Head><Card><Toggle label="OpenAI, pour Vynex AI" sub={!s.data ? 'Vérification…' : !s.data.ia ? 'Pas encore activé par le responsable' : p.ai ? `Connecté${m ? `, ${m.used} demande${m.used > 1 ? 's' : ''} aujourd'hui` : ''}` : 'Déconnecté'} value={p.ai && !!s.data?.ia} off={!s.data?.ia} on={flip} /></Card>
    <Txt dim style={{ fontSize: 14 }}>OpenAI reçoit seulement ce que vous envoyez vous-même à Vynex AI, y compris votre voix en mode vocal et les images à créer ou à modifier. ElevenLabs reçoit seulement la réponse que vous faites lire, si la voix naturelle est active. Vynex ne propose pas encore de connexion à d'autres applications, comme un agenda ou un stockage en ligne.</Txt>
    <Head>Autorisations du téléphone</Head><Card>{ASKS.map(([l, d], i) => <View key={l}>{i > 0 && <Line inset={14} />}<Item label={l} sub={d} right={<Txt dim style={{ fontSize: 14 }}>{q.data ? (q.data[i] ? 'Autorisé' : 'Non autorisé') : ''}</Txt>} /></View>)}</Card><Button label="Gérer les autorisations" kind="soft" onPress={() => void Linking.openSettings()} /></>;
}
/* ── Stockage et données ── */
function Data() {
  const p = usePrefs(), { me } = useCalls(), q = useQuery(usageQ(me));
  const clear = () => attempt(async () => { forgetFiles(); await forgetPics(); void client.invalidateQueries({ queryKey: ['pic'] }); client.removeQueries({ queryKey: ['clair'] }); }, 'Fichiers temporaires effacés');
  return <><Head>Fichiers que j'ai envoyés</Head>{q.data ? <Card>{([['image', 'Photos'], ['video', 'Vidéos'], ['voice', 'Messages vocaux'], ['file', 'Documents'], ...(q.data.shut ? [['shut', 'Dans les discussions chiffrées'] as const] : [])] as const).map(([k, l]) => <Item key={k} label={l} right={<Txt dim>{sizeText(q.data[k]) || '0 Ko'}</Txt>} />)}</Card> : <Empty q={q} title="" />}
    <Card><Item label="Effacer les fichiers temporaires" sub="Photos et copies gardées sur ce téléphone. Vos messages restent." on={() => void clear()} /></Card><Head>Consommation internet</Head><Card><Toggle label="Télécharger les photos automatiquement" sub="Les vocaux aussi. Les vidéos, en Wi-Fi seulement" value={p.autoPhotos} off={p.saver} on={(autoPhotos) => p.set({ autoPhotos })} /><Toggle label="Économie de données" sub="Photos plus légères et jamais téléchargées seules" value={p.saver} on={(saver) => p.set({ saver })} /></Card></>;
}
/* ── Aide ── */
const FAQ: [string, string][] = [
  ['Comment trouver mes contacts ?', 'Dans Messages, touchez l\'icône Contacts en haut. Autorisez le répertoire pour voir qui a déjà Vynex, ou cherchez quelqu\'un avec son @identifiant ou son QR code.'],
  ['Pourquoi je ne peux pas écrire à quelqu\'un ?', 'Cette personne n\'accepte peut-être que les messages de ses amis. Envoyez-lui une demande d\'ami depuis son profil.'],
  ['Quelle différence entre un groupe et un canal ?', 'Dans un groupe, tout le monde discute et se voit. Dans un canal, seuls les responsables publient ; les abonnés lisent et réagissent, sans se voir entre eux.'],
  ['Que veulent dire les coches ?', 'Une horloge : en attente. Une coche : envoyé. Deux coches : reçu. Deux coches colorées : lu, si la personne le partage.'],
  ['Je change de carte SIM, que faire ?', 'Avant de perdre l\'ancien numéro, allez dans Réglages, Mon compte, puis Numéro de téléphone. Un code sera envoyé au nouveau.'],
  ['Puis-je récupérer un message supprimé ?', 'Non. « Supprimer pour tous » est définitif.'],
  ['Mes stories restent combien de temps ?', '24 heures, puis plus personne ne peut les voir.']];
const RULES: [IconType, string, 'confidentialite' | 'conditions' | 'enfants'][] = [[Padlock, 'Politique de confidentialité', 'confidentialite'], [FileText, 'Conditions d\'utilisation', 'conditions'], [ShieldCheck, 'Sécurité des enfants', 'enfants']];
function Help() { const n = useNav(); return <><Card><Item icon={LifeBuoy} label="Poser une question" sub="Un assistant répond tout de suite, par IA" on={() => n.navigate('Support')} /></Card><Head>Questions fréquentes</Head><Card>{FAQ.map(([a, b], i) => <View key={a}>{i > 0 && <Line inset={14} />}<Item label={a} on={() => sheet({ title: a, text: b })} /></View>)}</Card><Head>Nous écrire</Head><Card><Item icon={Bug} label="Signaler un problème" on={() => report('bug')} /><Line inset={64} /><Item icon={Lightbulb} label="Proposer une idée" on={() => report('suggestion')} /></Card><Head>Règles</Head><Card>{RULES.map(([I, label, page], i) => <View key={page}>{i > 0 && <Line inset={64} />}<Item icon={I} label={label} on={() => n.navigate('Legal', { page })} /></View>)}</Card></>; }
function About() { const s = useServices().data, l = (x?: boolean) => (x === undefined ? 'Vérification…' : x ? 'Activé' : 'Pas encore activé'); return <><Card><Item label="Version" right={<Txt dim>{`${Constants.expoConfig?.version ?? ''}, essai`}</Txt>} /><Item label="Appels audio et vidéo" sub={l(s?.appels)} /><Item label="Vynex AI" sub={l(s?.ia)} /><Item label="Alertes app fermée" sub={l(s?.notifs)} /></Card><View><Txt dim style={{ fontSize: 14 }}>Vynex est une application de messagerie en cours de développement.</Txt></View></>; }
export const privacyQ = (me: string) => queryOptions({ queryKey: ['privacy'], queryFn: async () => ok(await supabase.from('privacy_settings').select('*').eq('user_id', me).single()) as Record<string, any> });
export const mfaQ = () => queryOptions({ queryKey: ['mfa'], queryFn: async (): Promise<Factor> => { const { data, error } = await supabase.auth.mfa.listFactors(); if (error) throw error; return data.totp[0] ?? null; } });
export const sessionsQ = () => queryOptions({ queryKey: ['sessions'], staleTime: 0, queryFn: () => rpc<Session[]>('my_sessions') });
export const loginsQ = () => queryOptions({ queryKey: ['logins'], staleTime: 0, queryFn: async () => ok(await supabase.from('logins').select('session_id, device, created_at').order('created_at', { ascending: false }).limit(50)) as { session_id: string; device: string; created_at: string }[] });
export const voicesQ = () => queryOptions({ queryKey: ['voices'], staleTime: Infinity, queryFn: phoneVoices });
export const permsQ = () => queryOptions({ queryKey: ['perms'], staleTime: 0, queryFn: () => Promise.all(ASKS.map(async (x) => (await x[2]().catch(() => ({ granted: false }))).granted)) });
export const usageQ = (me: string) => queryOptions({ queryKey: ['usage'], queryFn: async () => { const d = ok(await supabase.from('messages').select('kind, payload').eq('sender_id', me).in('kind', ['image', 'video', 'voice', 'file']).is('deleted_at', null).limit(5000)) as { kind: string; payload: { size?: number } }[], s = (k: string) => d.filter((x) => x.kind === k).reduce((a, x) => a + (x.payload.size ?? 0), 0); const shut = ok(await supabase.from('messages').select('attachments!inner(size)').eq('sender_id', me).not('sealed', 'is', null).is('deleted_at', null).limit(5000)) as unknown as { attachments: { size: number }[] }[]; return { image: s('image'), video: s('video'), voice: s('voice'), file: s('file'), shut: shut.flatMap((x) => x.attachments).reduce((a, x) => a + (x.size ?? 0), 0) }; } });
