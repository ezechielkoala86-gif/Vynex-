import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Phone, UserPlus, Video, X } from 'lucide-react-native';
import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { fetchFriends, fetchProfiles, searchProfiles, type Profile } from '../../core/profiles';
import { supabase } from '../../core/supabase';
import { useTheme } from '../../core/theme';
import { Button, Field, Logo, Txt } from '../../core/ui';
import { loadHistory } from '../calls/api';
import { useCalls } from '../calls/CallProvider';
import { Avatar, clock, names } from '../calls/ui';
import { MyProfile } from '../profile/MyProfile';

const TABS = [['contacts', 'Contacts'], ['calls', 'Appels'], ['profile', 'Profil']] as const;
export function Home({ me, onOpen }: { me: string; onOpen: (p: Profile) => void }) {
  const c = useTheme(), [tab, setTab] = useState<(typeof TABS)[number][0]>('contacts');
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 11, padding: 18 }}><Logo size={38} /><Txt bold style={{ fontSize: 26, lineHeight: 32 }}>Vynex</Txt></View>
      <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 18, paddingBottom: 6 }}>{TABS.map(([k, t]) => <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: tab === k }} onPress={() => setTab(k)} style={{ minHeight: 44, borderRadius: 22, paddingHorizontal: 17, justifyContent: 'center', backgroundColor: tab === k ? c.main : c.bg2 }}><Txt bold style={{ fontSize: 15, color: tab === k ? c.onMain : c.dim }}>{t}</Txt></Pressable>)}</View>
      {tab === 'contacts' ? <Contacts me={me} onOpen={onOpen} /> : tab === 'calls' ? <History me={me} /> : <MyProfile me={me} />}
    </SafeAreaView>
  );
}
const Ic = ({ label, on, children }: { label: string; on: () => void; children: ReactNode }) => { const c = useTheme(); return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={on} style={({ pressed }) => ({ width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: c.bg2, opacity: pressed ? 0.7 : 1 })}>{children}</Pressable>; };
const Row = ({ p, sub, onPress, children }: { p?: Profile; sub?: string; onPress?: () => void; children?: ReactNode }) => <Pressable disabled={!onPress} onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, paddingVertical: 10 }}><Avatar p={p} size={52} /><View style={{ flex: 1 }}><Txt bold n={1}>{p?.name || 'Utilisateur'}</Txt>{!!sub && <Txt dim n={1} style={{ fontSize: 14 }}>{sub}</Txt>}</View>{children}</Pressable>;
const State = ({ q, empty }: { q: { isPending: boolean; isError: boolean; refetch: () => unknown }; empty: string }) => q.isPending ? <ActivityIndicator style={{ marginTop: 30 }} /> : q.isError ? <View style={{ padding: 18, gap: 12 }}><Txt>Chargement impossible. Vérifie ta connexion.</Txt><Button label="Réessayer" kind="soft" onPress={() => void q.refetch()} /></View> : <Txt dim style={{ padding: 18 }}>{empty}</Txt>;

function Contacts({ me, onOpen }: { me: string; onOpen: (p: Profile) => void }) {
  const c = useTheme(), qc = useQueryClient(), { start } = useCalls(), [text, setText] = useState(''), [q, setQ] = useState('');
  useEffect(() => { const t = setTimeout(() => setQ(text.trim()), 350); return () => clearTimeout(t); }, [text]);
  const friends = useQuery({ queryKey: ['friends'], queryFn: () => fetchFriends(me) });
  const asks = useQuery({ queryKey: ['requests'], queryFn: async () => { const { data, error } = await supabase.from('friend_requests').select('from_id, to_id'); if (error) throw error; const who = await fetchProfiles(data.map((r) => r.from_id)); return { received: data.filter((r) => r.to_id === me).map((r) => who.get(r.from_id)!), sent: new Set(data.filter((r) => r.from_id === me).map((r) => r.to_id as string)) }; } });
  const found = useQuery({ queryKey: ['search', q], enabled: q.length >= 2, queryFn: () => searchProfiles(q) });
  const reload = () => Promise.all([qc.invalidateQueries({ queryKey: ['friends'] }), qc.invalidateQueries({ queryKey: ['requests'] }), qc.invalidateQueries({ queryKey: ['search'] })]);
  useEffect(() => {
    const ch = supabase.channel('amis').on('postgres_changes', { event: '*', schema: 'public', table: 'friend_requests' }, () => void reload()).on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'friendships' }, () => void reload()).subscribe();
    return () => { void supabase.removeChannel(ch); };
  }, []);
  const act = async (fn: string, args: object) => { const { error } = await supabase.rpc(fn, args); if (error) Alert.alert('Action impossible', /[éa-z] (aujourd'hui|impossible|introuvable)/.test(error.message) ? error.message : 'Vérifie ta connexion et réessaie.'); await reload(); };
  const calls = (p: Profile) => <><Ic label={`Appel audio avec ${p.name}`} on={() => start([p], false)}><Phone size={20} color={c.main} /></Ic><Ic label={`Appel vidéo avec ${p.name}`} on={() => start([p], true)}><Video size={20} color={c.main} /></Ic></>;
  const searching = q.length >= 2;
  return (
    <FlatList keyboardShouldPersistTaps="handled" data={searching ? found.data ?? [] : friends.data ?? []} keyExtractor={(p) => p.id} refreshing={false} onRefresh={() => void reload()}
      ListHeaderComponent={<><View style={{ paddingHorizontal: 18, paddingVertical: 8 }}><Field label="Rechercher par nom ou @identifiant" value={text} onChangeText={setText} autoCapitalize="none" autoCorrect={false} /></View>
        {!searching && !!asks.data?.received.length && <><Txt bold style={{ paddingHorizontal: 18, paddingTop: 8 }}>Demandes reçues</Txt>{asks.data.received.map((p) => <Row key={p.id} p={p} sub={p.username ? `@${p.username}` : ''}><Ic label={`Refuser ${p.name}`} on={() => void act('answer_friend_request', { sender: p.id, accept: false })}><X size={20} color={c.danger} /></Ic><Ic label={`Accepter ${p.name}`} on={() => void act('answer_friend_request', { sender: p.id, accept: true })}><Check size={20} color={c.ok} /></Ic></Row>)}</>}
        {!searching && !!friends.data?.length && <Txt bold style={{ paddingHorizontal: 18, paddingTop: 8 }}>Mes amis</Txt>}</>}
      ListEmptyComponent={<State q={searching ? found : friends} empty={searching ? 'Personne trouvé. Vérifie l\'identifiant.' : 'Aucun ami pour le moment. Cherche quelqu\'un avec son @identifiant.'} />}
      renderItem={({ item: p }) => <Row p={p} sub={p.username ? `@${p.username}` : ''} onPress={p.is_friend ? () => onOpen(p) : undefined}>{p.is_friend ? calls(p) : asks.data?.sent.has(p.id) ? <Txt dim style={{ fontSize: 14 }}>Envoyée</Txt> : <Ic label={`Ajouter ${p.name}`} on={() => void act('send_friend_request', { target: p.id })}><UserPlus size={20} color={c.main} /></Ic>}</Row>} />
  );
}
function History({ me }: { me: string }) {
  const c = useTheme(), { start, call } = useCalls(), idle = call.phase === 'idle', q = useQuery({ queryKey: ['calls'], queryFn: () => loadHistory(me) });
  useEffect(() => { if (idle) void q.refetch(); }, [idle]);
  return <FlatList data={q.data ?? []} keyExtractor={(x) => x.id} refreshing={q.isRefetching} onRefresh={() => void q.refetch()} ListEmptyComponent={<State q={q} empty="Aucun appel pour le moment." />}
    renderItem={({ item: x }) => <Row p={x.people.length ? { ...x.people[0], name: names(x.people) } : undefined} onPress={() => start(x.people, x.video)} sub={(x.out ? 'Sortant' : x.missed ? 'Manqué' : 'Entrant') + (x.video ? ', vidéo' : '') + (x.seconds ? `, ${clock(x.seconds)}` : x.out && x.missed ? ', sans réponse' : '')}><Txt style={{ fontSize: 13, color: x.missed && !x.out ? c.danger : c.dim }}>{new Date(x.at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}</Txt></Row>} />;
}
