import { queryOptions, useQuery } from '@tanstack/react-query';
import { setStringAsync } from 'expo-clipboard';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { coffre } from '../../core/coffre';
import { client, reload, rpc, usePeople } from '../../core/db';
import { attempt, confirm, sheet, toast } from '../../core/dialog';
import { KeyRound, Lock, ShieldCheck, X } from '../../core/icones';
import { useNav, type S } from '../../core/nav';
import type { Profile } from '../../core/profiles';
import { supabase } from '../../core/supabase';
import { useTheme } from '../../core/theme';
import { Button, Card, Empty, Field, Head, Item, Line, Screen, Txt } from '../../core/ui';
import { useCalls } from '../calls/CallProvider';
import { PersonRow } from '../people/Picker';
import { titleOf, useConv, useInbox } from './data';
import { codesOf, forgetOpened, keyFor, myDevice, saveKeys, useSceau, useSealed, type People } from './scelle';
import { pairCode } from './scellePlan';

const peopleOf = (id: string) => queryOptions({ queryKey: ['secret', id], staleTime: 0, queryFn: () => rpc<People>('e2e_people', { c: id }) });
/** Ce téléphone sait-il chiffrer ? Les essais du coffre ont pu échouer. */
const worksQ = queryOptions({ queryKey: ['coffre'], staleTime: (q) => (q.state.data ? Infinity : 0), queryFn: async () => !!coffre && (await coffre.works()) });
const NO = 'Chiffrement indisponible sur ce téléphone pour le moment. Vérifiez que vous avez la dernière version de Vynex, puis redémarrez le téléphone.';
const SEES = 'Le serveur voit encore qui écrit à qui, à quelle heure, la taille des fichiers, les réactions et les votes. Il ne voit ni les textes, ni les photos, ni les vocaux, ni les noms des fichiers.';

/** Chiffrement d'une discussion : l'activer, savoir ce qu'il protège, comparer les codes de sécurité. */
export function Secret({ navigation: n, route: { params: { id } } }: S<'Secret'>) {
  const c = useTheme(), { me } = useCalls(), conv = useConv(id, me, useInbox().data?.find((r) => r.id === id)).data, on = useSealed(id), can = useQuery(worksQ).data, q = useQuery(peopleOf(id)), d = q.data, ids = conv?.members.map((m) => m.user_id) ?? [], people = usePeople(ids).data, [busy, setBusy] = useState(false);
  const start = () => confirm('Chiffrer cette discussion ?', 'Ses prochains messages ne pourront être lus que par ses membres. Elle ne pourra pas redevenir comme avant. Les messages déjà envoyés ne changent pas.', 'Chiffrer', async () => {
    setBusy(true); const good = await attempt(async () => { await keyFor(me, id, true, true); await reload('conv', 'inbox', 'secret'); }); setBusy(false); if (good) await remind(me, () => n.navigate('Settings', { page: 'chiffrement' }));
  }, false);
  return <Screen title="Chiffrement" sub={titleOf(conv, me, people)} onBack={() => n.goBack()} scroll>
    <View style={{ alignItems: 'center', gap: 10, paddingVertical: 8 }}><View style={{ width: 76, height: 76, borderRadius: 38, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.fill : c.bg2 }}><Lock size={34} color={on ? c.onMain : c.dim} /></View>
      <Txt bold style={{ fontSize: 20, lineHeight: 27, textAlign: 'center' }}>{on ? 'Chiffrée de bout en bout' : 'Pas encore chiffrée'}</Txt>
      <Txt dim style={{ textAlign: 'center' }}>{on ? 'Seules les personnes de cette discussion peuvent lire ses messages. Vynex et son hébergeur ne le peuvent pas.' : 'Les messages passent par une connexion sécurisée, mais le responsable du serveur pourrait techniquement les lire.'}</Txt></View>
    {can === false ? <Card style={{ padding: 16 }}><Txt>{NO}</Txt></Card> : !d ? <Empty q={q} title="" /> : on ? <Codes id={id} me={me} d={d} people={people} ids={ids} /> : d.ready ? <Button label="Chiffrer cette discussion" busy={busy} onPress={start} />
      : <><Card style={{ padding: 16 }}><Txt>{d.late.length ? 'Ces personnes doivent d\'abord installer la dernière version de Vynex et l\'ouvrir une fois :' : 'Un téléphone de cette discussion utilise encore une ancienne version de Vynex. Ce sera possible dès qu\'il l\'aura remplacée.'}</Txt></Card>{!!d.late.length && <Card>{d.late.map((u) => <PersonRow key={u} p={people?.get(u)} sub="" />)}</Card>}<Button label="Vérifier de nouveau" kind="soft" busy={q.isFetching} onPress={() => void myDevice(me).catch(() => {}).then(() => q.refetch())} /></>}
    {on && <><Head>Ce qui reste visible</Head><Card style={{ padding: 16 }}><Txt>{SEES}</Txt></Card></>}
  </Screen>;
}
/** Une personne par ligne. À deux, son code s'affiche directement. */
function Codes({ id, me, d, people, ids }: { id: string; me: string; d: People; people?: Map<string, Profile>; ids: string[] }) {
  const others = ids.filter((u) => u !== me && d.devices.some((x) => x.user === u)), late = d.late.filter((u) => u !== me), vus = useSceau((s) => s.vus);
  return <><Head>Codes de sécurité</Head>
    {others.length === 1 ? <Code id={id} many={false} me={me} user={others[0]} d={d} name={people?.get(others[0])?.name ?? 'Cette personne'} /> : <Card>{others.map((u) => <PersonRow key={u} p={people?.get(u)} sub={vus[u] ? 'Code vérifié' : 'Voir son code'} on={() => sheet({ title: people?.get(u)?.name, body: () => <Code id={id} many me={me} user={u} d={d} name={people?.get(u)?.name ?? 'Cette personne'} /> })} />)}</Card>}
    {!!late.length && <Card style={{ padding: 16 }}><Txt>{`Ne peut pas encore lire les nouveaux messages, faute de la dernière version de Vynex : ${late.map((u) => people?.get(u)?.name ?? 'Utilisateur').join(', ')}.`}</Txt></Card>}</>;
}
/** Soixante chiffres, les mêmes sur les deux téléphones si personne ne s'est glissé entre eux. */
function Code({ id, many, me, user, d, name }: { id: string; many: boolean; me: string; user: string; d: People; name: string }) {
  const c = useTheme(), q = useQuery({ queryKey: ['code', id, user, d.devices.map((x) => x.id).sort().join()], staleTime: 0, gcTime: 0, queryFn: async () => { const [mine, theirs] = await codesOf(me, id, user, d); return { theirs: theirs.code, all: pairCode(mine.code, theirs.code), phones: [mine.phones, theirs.phones] }; } }), kept = useSceau((s) => s.vus[user]), ok = !!q.data && kept === q.data.theirs;
  const mark = (x?: string) => useSceau.setState((s) => { const { [user]: _, ...vus } = s.vus, { [user]: __, ...changes } = s.changes; return { vus: x ? { ...vus, [user]: x } : vus, changes }; });
  return <View style={{ gap: 12 }}><Card style={{ padding: 16, gap: 12 }}>
    <View accessible accessibilityLabel={`Code de sécurité : ${q.data?.all ?? ''}`} style={{ direction: 'ltr', flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', rowGap: 8 }}>{(q.data?.all.split(' ') ?? Array<string>(12).fill('·····')).map((x, i) => <Txt key={i} bold style={{ width: '25%', textAlign: 'center', fontSize: 18, letterSpacing: 1.5 }}>{x}</Txt>)}</View>
    <Txt dim style={{ fontSize: 14 }}>{many ? `${name} voit aussi des chiffres sur son téléphone, au même endroit. Comparez-les de vive voix ou côte à côte. S'ils sont identiques, ce sont bien vos deux téléphones. Dans un groupe, chacun doit le vérifier avec tous les autres.` : `${name} voit aussi des chiffres sur son téléphone, au même endroit. Comparez-les de vive voix ou côte à côte. S'ils sont identiques, personne ne lit entre vous.`}</Txt>
    {!!q.data && <Txt dim style={{ fontSize: 14 }}>{`Téléphones reliés : ${q.data.phones[0]} pour vous, ${q.data.phones[1]} pour ${name}. Un nombre vous étonne ? Quelqu'un d'autre est peut-être connecté : voyez Réglages, Sécurité, Appareils connectés.`}</Txt>}
    {!!kept && !!q.data && !ok && <Txt style={{ color: c.danger, fontSize: 14 }}>Ce code a changé depuis votre vérification : cette personne a un nouveau téléphone, ou en a retiré un. Comparez de nouveau.</Txt>}
    {ok && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><ShieldCheck size={20} color={c.ok} /><Txt bold style={{ color: c.ok }}>Code vérifié</Txt></View>}
  </Card>{!!q.data && (ok ? <Button label="Ne plus marquer comme vérifié" kind="link" onPress={() => mark()} /> : <Button label="Les chiffres sont identiques" kind="soft" onPress={() => { mark(q.data.theirs); toast('Code vérifié'); }} />)}</View>;
}
/** Tout en haut d'une discussion chiffrée. */
export function SealLine({ id }: { id: string }) {
  const c = useTheme(), n = useNav();
  return <Pressable accessibilityRole="button" onPress={() => n.navigate('Secret', { id })} style={({ pressed }) => ({ flexDirection: 'row', alignSelf: 'center', alignItems: 'center', gap: 8, maxWidth: '88%', backgroundColor: c.bg2, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 9, marginVertical: 12, opacity: pressed ? 0.6 : 1 })}><Lock size={15} color={c.dim} /><Txt dim style={{ fontSize: 13, flexShrink: 1 }}>À partir d'ici, les messages sont chiffrés de bout en bout. Touchez pour en savoir plus.</Txt></Pressable>;
}
/** Une personne de la discussion a un téléphone de plus : on le dit une fois, sans l'accuser de rien. Si c'est mon compte, la page des appareils permet de déconnecter l'autre. */
export function ChangeLine({ id, ids, people, me }: { id: string; ids: string[]; people?: Map<string, Profile>; me: string }) {
  const c = useTheme(), n = useNav(), on = useSealed(id), who = useSceau((s) => ids.find((u) => s.changes[u])), self = who === me, hide = () => useSceau.setState((s) => { const changes = { ...s.changes }; delete changes[who!]; return { changes }; });
  if (!on || !who) return null;
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 16, paddingRight: 4, minHeight: 48, backgroundColor: c.bg2 }}><KeyRound size={17} color={c.main} /><Pressable accessibilityRole="button" onPress={() => { hide(); if (self) n.navigate('Settings', { page: 'appareils' }); else n.navigate('Secret', { id }); }} style={{ flex: 1, paddingVertical: 8 }}><Txt style={{ fontSize: 14 }}>{self ? 'Votre compte est ouvert sur un autre téléphone. Si ce n\'est pas vous, touchez ici.' : `${people?.get(who)?.name ?? 'Cette personne'} a un nouveau téléphone : son code de sécurité a changé. Touchez pour vérifier.`}</Txt></Pressable><Pressable accessibilityRole="button" accessibilityLabel="Fermer" onPress={hide} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><X size={18} color={c.dim} /></Pressable></View>;
}
/** Ligne des pages « Profil » et « Infos du groupe ». */
export function SealItem({ id }: { id: string }) { const n = useNav(), on = useSealed(id); return <Item icon={Lock} label="Chiffrement" sub={on ? 'Chiffrée de bout en bout' : 'Pas encore activé'} on={() => n.navigate('Secret', { id })} />; }

/* ── Réglages, Sécurité, Chiffrement de bout en bout ── */
const backupQ = (me: string) => queryOptions({ queryKey: ['secours', me], queryFn: async () => { const { data, error } = await supabase.from('e2e_backup_codes').select('sign, created_at').maybeSingle(); if (error) throw error; return { there: data as { sign: string; created_at: string } | null, here: coffre ? await coffre.hasCode(me) : null }; } });
/** Première discussion chiffrée : c'est le moment d'avoir un code de récupération. */
async function remind(me: string, go: () => void) { const b = await client.fetchQuery(backupQ(me)).catch(() => null); if (b && !b.there) sheet({ title: 'Discussion chiffrée', text: 'Si vous changez de téléphone, il vous faudra un code de récupération pour relire vos messages chiffrés. Créez-le maintenant : c\'est rapide.', actions: [{ label: 'Créer mon code', main: true, on: go }] }); else toast('Discussion chiffrée'); }
export function SealSettings() {
  const { me } = useCalls(), can = useQuery(worksQ).data, q = useQuery(backupQ(me)), b = q.data, lost = !!b?.there && b.there.sign !== b.here;
  const create = () => sheet({ title: 'Votre code de récupération', body: (close) => <NewCode me={me} close={close} /> });
  if (can === false) return <Card style={{ padding: 16 }}><Txt>{NO}</Txt></Card>;
  return <>
    <Txt>Dans une discussion chiffrée, les messages sont fermés sur votre téléphone et ouverts sur celui de vos proches. Personne d'autre ne peut les lire, pas même Vynex.</Txt>
    <Head>Code de récupération</Head>
    {!b ? <Empty q={q} title="" /> : lost ? <Card style={{ padding: 16, gap: 12 }}><Txt>Vos anciens messages chiffrés attendent votre code de récupération. Entrez-le pour les relire sur ce téléphone.</Txt><Restore me={me} sign={b.there!.sign} /><Button label="Je n'ai plus ce code" kind="link" onPress={() => confirm('Créer un nouveau code ?', 'Les anciens messages chiffrés qui dépendaient du code perdu resteront illisibles sur ce téléphone.', 'Créer', create)} /></Card>
      : <Card><Item icon={KeyRound} label={b.there ? 'Code actif' : 'Créer mon code'} sub={b.there ? 'Vos clés sont copiées, fermées par ce code' : 'Pour relire vos messages chiffrés sur un nouveau téléphone. Il doit exister avant d\'en changer'} on={b.there ? undefined : create} />{b.there && <><Line inset={64} /><Item label="Créer un nouveau code" on={() => confirm('Remplacer votre code ?', 'L\'ancien ne marchera plus.', 'Remplacer', create)} /><Line inset={64} /><Item label="Supprimer le code" danger on={() => confirm('Supprimer le code de récupération ?', 'Sur un nouveau téléphone, vous ne pourrez plus relire vos anciens messages chiffrés.', 'Supprimer', () => attempt(async () => { await erase(); await coffre!.dropCode(me); await q.refetch(); }, 'Code supprimé'))} /></>}</Card>}
    <Head>Ce qui est chiffré</Head>
    <Card style={{ padding: 16, gap: 8 }}><Txt bold>Protégé</Txt><Txt>Textes, photos, vidéos, vocaux, documents, contacts, positions et sondages des discussions privées et des groupes où le chiffrement est activé.</Txt><Txt bold style={{ marginTop: 6 }}>Pas encore protégé</Txt><Txt>Les appels, les stories, les canaux, les communautés, Vynex AI, et les messages envoyés avant l'activation. Ils passent quand même par une connexion sécurisée.</Txt><Txt bold style={{ marginTop: 6 }}>Traduire, résumer, transcrire</Txt><Txt>Quand vous le demandez, ou tant que vous laissez la traduction automatique active, le texte ou le vocal concerné est envoyé à OpenAI. Rien n'est envoyé sans votre accord.</Txt></Card>
    <Txt dim style={{ fontSize: 14 }}>Pour chiffrer une discussion : ouvrez-la, touchez le nom en haut, puis Chiffrement. Tous ses membres doivent avoir la dernière version de Vynex.</Txt></>;
}
/** Efface les copies gardées par le serveur. */
const erase = async () => { for (const t of ['e2e_backups', 'e2e_backup_codes']) { const { error } = await supabase.from(t).delete().not('user_id', 'is', null); if (error) throw error; } };
function NewCode({ me, close }: { me: string; close: () => void }) {
  const q = useQuery({ queryKey: ['code-neuf'], gcTime: 0, staleTime: Infinity, queryFn: () => coffre!.newCode() }), [busy, setBusy] = useState(false), code = q.data ?? '';
  const keep = async () => { setBusy(true); const good = await attempt(async () => { await erase(); const sign = await coffre!.useCode(me, code), { error } = await supabase.from('e2e_backup_codes').insert({ sign }); if (error) throw error; await saveKeys(me); await reload('secours'); }, 'Code de récupération activé'); setBusy(false); if (good) close(); };
  return <><Card style={{ padding: 18 }}><Txt bold style={{ fontSize: 21, lineHeight: 34, letterSpacing: 1.5, textAlign: 'center' }}>{code}</Txt></Card><Txt>Écrivez-le sur un papier ou gardez-le ailleurs que sur ce téléphone. Vynex ne le connaît pas et ne pourra jamais vous le redonner.</Txt><Button label="Copier" kind="soft" onPress={() => { void setStringAsync(code); toast('Copié'); }} /><Button label="Je l'ai noté" busy={busy} disabled={!code} onPress={() => void keep()} /></>;
}
function Restore({ me, sign }: { me: string; sign: string }) {
  const [t, setT] = useState(''), [busy, setBusy] = useState(false), n = t.replace(/[^0-9a-z]/gi, '').length;
  const go = async () => { setBusy(true); await attempt(async () => {
    const all: Record<string, string> = {}; for (let i = 0; i < 100; i++) { const { data, error } = await supabase.from('e2e_backups').select('key_id, box').order('key_id').range(i * 1000, i * 1000 + 999); if (error) throw error; for (const x of data) all[x.key_id] = x.box; if (data.length < 1000) break; }
    const got = await coffre!.restore(me, t, sign, all); if (got < 0) throw new Error('Ce code n\'est pas le bon. Vérifiez chaque signe.'); forgetOpened(); await reload('msgs', 'inbox', 'secours'); toast(got ? 'Vos messages chiffrés sont de nouveau lisibles' : 'Code accepté');
  }); setBusy(false); };
  return <><Field label="Code de récupération" value={t} onChangeText={setT} autoCapitalize="characters" autoCorrect={false} maxLength={40} /><Button label="Relire mes messages" busy={busy} disabled={n !== 24} onPress={() => void go()} /></>;
}
