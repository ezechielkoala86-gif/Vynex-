import { queryOptions, useQuery } from '@tanstack/react-query';
import { Megaphone, BookUser, MessageCircle, QrCode, UserPlus, UsersRound } from '../../core/icones';
import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { fetchProfiles, isOnline, searchProfiles, seenText, type Profile } from '../../core/profiles';
import { ok, reload, rpc, usePulse } from '../../core/db';
import { attempt, sheet } from '../../core/dialog';
import { useNav, type S } from '../../core/nav';
import { supabase } from '../../core/supabase';
import { useTheme } from '../../core/theme';
import { Button, Empty, Head, Ico, Item, Line, Screen, SearchBar, Tabs, Txt } from '../../core/ui';
import { useCalls } from '../calls/CallProvider';
import { openDirect } from '../messages/data';
import { addFriend, answer, block, cancelAsk, unfriend } from './actions';
import { PersonRow, useFriends } from './Picker';
import { allowContacts, useContacts, useContactsAllowed } from './phonebook';
import { useAuth } from '../auth/store';
import { toast } from '../../core/dialog';

const requestsQ = (me: string) => queryOptions({ queryKey: ['requests'], queryFn: async () => { const d = ok(await supabase.from('friend_requests').select('from_id, to_id, created_at')) as { from_id: string; to_id: string }[], who = await fetchProfiles(d.flatMap((r) => [r.from_id, r.to_id])); return { received: d.filter((r) => r.to_id === me).map((r) => who.get(r.from_id)!), sent: d.filter((r) => r.from_id === me).map((r) => who.get(r.to_id)!) }; } });
export const useRequests = () => { const { me } = useCalls(); return useQuery(requestsQ(me)); };
/** Nombre d'invitations à voir. Rien n'est redessiné tant qu'il ne change pas. */
export const useAskCount = () => { const { me } = useCalls(); return useQuery({ ...requestsQ(me), select: countAsks }).data ?? 0; };
const countAsks = (d: { received: Profile[] }) => d.received.length;
const useSuggestions = () => useQuery({ queryKey: ['suggestions'], queryFn: async () => { const d = await rpc<{ id: string; mutual: number; same_groups: number }[]>('friend_suggestions'), who = await fetchProfiles(d.map((x) => x.id)); return d.map((x) => ({ p: who.get(x.id)!, why: x.mutual ? `${x.mutual} ami${x.mutual > 1 ? 's' : ''} en commun` : `${x.same_groups} groupe${x.same_groups > 1 ? 's' : ''} en commun` })); } });
const H = ({ t }: { t: string }) => <View style={{ paddingHorizontal: 12, paddingTop: 4 }}><Head>{t}</Head></View>;
const Rows = ({ list, row }: { list: Profile[]; row: (p: Profile) => React.ReactElement }) => <>{list.map((p, i) => <View key={p.id}>{i > 0 && <Line inset={81} />}{row(p)}</View>)}</>;
/** Invitations reçues, avec leurs deux réponses, puis celles que j'ai envoyées. */
function Asks() {
  const n = useNav(), q = useRequests(), d = q.data;
  if (!d?.received.length && !d?.sent.length) return <Empty q={q} title="Aucune invitation" text="Celles que vous recevez ou envoyez apparaîtront ici." />;
  return <>{!!d.received.length && <H t={`Reçues (${d.received.length})`} />}<Rows list={d.received} row={(p) => <><PersonRow p={p} sub={p.username ? `@${p.username}` : ''} on={() => n.navigate('Person', { id: p.id })} /><View style={{ flexDirection: 'row', gap: 10, paddingLeft: 81, paddingRight: 16, paddingBottom: 12 }}><Button label="Accepter" style={{ flex: 1, minHeight: 44 }} onPress={() => void answer(p.id, true)} /><Button label="Refuser" kind="soft" style={{ flex: 1, minHeight: 44 }} onPress={() => void answer(p.id, false)} /></View></>} />
    {!!d.sent.length && <H t="Envoyées" />}<Rows list={d.sent} row={(p) => <PersonRow p={p} sub="En attente de réponse" on={() => n.navigate('Person', { id: p.id })} right={<Button label="Annuler" kind="link" onPress={() => void cancelAsk(p.id)} />} />} /></>;
}
type T = 'friends' | 'asks' | 'ideas';
/** Page Contacts : amis, personnes du répertoire, invitations et suggestions. */
export function Contacts({ navigation: n, route }: S<'Contacts'>) {
  usePulse();
  const c = useTheme(), { me, start } = useCalls(), [tab, setTab] = useState<T>(route.params?.tab ?? 'friends'), [text, setText] = useState(''), [q, setQ] = useState(''), friends = useFriends(), asks = useRequests(), ideas = useSuggestions(), searching = q.length >= 2;
  useEffect(() => { const t = setTimeout(() => setQ(text.trim()), 350); return () => clearTimeout(t); }, [text]);
  const found = useQuery({ queryKey: ['search', q], enabled: searching, placeholderData: (x) => x, queryFn: () => searchProfiles(q) }), wait = asks.data?.received.length ?? 0, all = friends.data ?? [], on = all.filter((p) => isOnline(p)), off = all.filter((p) => !isOnline(p));
  const phone = useAuth((s) => (s.session?.user.phone_confirmed_at ? s.session.user.phone : undefined)), allowed = useContactsAllowed(), book = useContacts(!!allowed.data, phone);
  const inBook = (book.data ?? []).filter((x) => !all.some((f) => f.id === x.p.id));
  const allow = () => void attempt(async () => { if (!(await allowContacts())) toast('Autorisez les contacts dans les réglages du téléphone.'); });
  const contacts = <>{allowed.data === false && <Item icon={BookUser} label="Trouver mes contacts sur Vynex" sub="Les numéros servent à la recherche et ne sont pas enregistrés" on={allow} />}
    {!!allowed.data && (book.isFetching && !book.data ? <Item icon={BookUser} label="Recherche dans vos contacts…" /> : book.isError && !book.data ? <Item icon={BookUser} label="Recherche impossible" sub="Touchez pour réessayer" on={() => void book.refetch()} /> : null)}
    {!!inBook.length && <><H t={`Dans vos contacts (${inBook.length})`} /><Rows list={inBook.map((x) => x.p)} row={(p) => { const as = inBook.find((x) => x.p.id === p.id)?.as; return row(p, as ? `Noté « ${as} » dans vos contacts` : ''); }} /></>}</>;
  const chat = (p: Profile) => void attempt(async () => n.navigate('Chat', { id: await openDirect(p.id) }));
  const menu = (p: Profile) => sheet({ title: p.name, actions: [{ label: 'Voir le profil', on: () => n.navigate('Person', { id: p.id }) }, { label: 'Appel audio', on: () => start([p], false) }, { label: 'Appel vidéo', on: () => start([p], true) }, { label: 'Retirer de mes amis', danger: true, on: () => unfriend(p.id, p.name) }, { label: 'Bloquer', danger: true, on: () => block(me, p.id, p.name) }] });
  const add = (p: Profile) => (asks.data?.sent.some((x) => x.id === p.id) ? <Txt dim style={{ fontSize: 14 }}>Envoyée</Txt> : <Ico icon={UserPlus} label={`Ajouter ${p.name}`} color={c.main} on={() => void addFriend(p.id)} />);
  const row = (p: Profile, sub = seenText(p) || (p.username ? `@${p.username}` : '')) => <PersonRow p={p} sub={sub} on={() => n.navigate('Person', { id: p.id })} hold={p.is_friend ? () => menu(p) : undefined} right={p.is_friend ? <Ico icon={MessageCircle} label={`Écrire à ${p.name}`} color={c.main} on={() => chat(p)} /> : add(p)} />;
  return (
    <Screen title="Contacts" onBack={() => n.goBack()} right={<Ico icon={QrCode} label="QR code" on={() => n.navigate('Qr')} />}>
      <View style={{ height: 12 }} /><SearchBar value={text} on={setText} placeholder="Nom ou @identifiant" /><View style={{ height: 6 }} />
      {!searching && <Tabs value={tab} on={(t) => { setTab(t); void reload('friends', 'requests', 'suggestions', 'contacts-allowed'); }} options={[['friends', 'Amis'], ['asks', wait ? `Invitations (${wait})` : 'Invitations'], ['ideas', 'Suggestions']]} />}
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingVertical: 6, paddingBottom: 24 }}>
        {searching ? (found.data?.length ? <Rows list={found.data} row={(p) => row(p, p.username ? `@${p.username}` : '')} /> : <Empty q={found} icon={UserPlus} title="Personne trouvé" text="Vérifiez le nom, ou demandez son @identifiant." />)
          : tab === 'asks' ? <Asks />
          : tab === 'ideas' ? (ideas.data?.length ? ideas.data.map((x, i) => <View key={x.p.id}>{i > 0 && <Line inset={81} />}{row(x.p, x.why)}</View>) : <Empty q={ideas} icon={UserPlus} title="Aucune suggestion" text="Elles viennent de vos amis et de vos groupes en commun." />)
          : !all.length ? <>{contacts}{!inBook.length && <Empty q={friends} icon={UsersRound} title="Aucun ami pour le moment" text="Cherchez quelqu'un avec son @identifiant, ou scannez son QR code." action={{ label: 'Mon QR code', on: () => n.navigate('Qr') }} />}</>
          : <><Item icon={UsersRound} label="Nouveau groupe" on={() => n.navigate('NewChat', { group: true })} /><Item icon={Megaphone} label="Listes de diffusion" on={() => n.navigate('Lists')} />{contacts}{!!on.length && <><H t={`En ligne (${on.length})`} /><Rows list={on} row={(p) => row(p)} /></>}{!!off.length && <><H t={on.length ? 'Hors ligne' : `Mes amis (${off.length})`} /><Rows list={off} row={(p) => row(p)} /></>}</>}
      </ScrollView>
    </Screen>
  );
}
/** Ouvert depuis une notification. */
export const Requests = ({ navigation: n }: S<'Requests'>) => <Screen title="Invitations" onBack={() => n.goBack()} scroll pad={false}><Asks /></Screen>;
