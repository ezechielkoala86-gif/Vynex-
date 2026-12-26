import { Bell, CircleDashed, Crown, PenLine, Phone, QrCode, Settings as Gear, ShieldCheck, Smile } from 'lucide-react-native';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { client, ok, quick, reload, rpc, usePeople } from '../../core/db';
import { attempt, sheet } from '../../core/dialog';
import { useNav, type S } from '../../core/nav';
import type { Profile } from '../../core/profiles';
import { supabase } from '../../core/supabase';
import { Brand, Button, Card, Empty, Field, Head, Ico, Item, Line, Screen, Txt } from '../../core/ui';
import { cleanUsername, usernameError } from '../auth/validation';
import { useCalls } from '../calls/CallProvider';
import { Avatar, PlusMark } from '../calls/ui';
import { useNotices } from '../messages/Notices';
import { Zoom } from '../people/PhotoView';
import { Banner } from '../people/Person';
import { useStories } from '../stories/data';
import { pickCover, pickPhoto, uploadPhoto } from './photo';

const PRES = [['online', 'En ligne'], ['away', 'Absent'], ['busy', 'Occupé'], ['dnd', 'Ne pas déranger'], ['invisible', 'Invisible']] as [string, string][];
export const useRole = (me: string) => useQuery({ queryKey: ['role'], staleTime: 300_000, queryFn: async () => ok(await supabase.from('accounts_private').select('role').eq('user_id', me).single()).role as string }).data;
export function MyProfile() {
  const n = useNav(), { me } = useCalls(), q = usePeople([me]), p = q.data?.get(me), role = useRole(me), news = useNotices().data?.filter((x) => !x.read_at).length ?? 0, st = useStories(), fresh = st.others.filter((x) => !x.seen).length;
  const status = () => sheet({ title: 'Mon statut', text: 'Invisible : personne ne voit que vous êtes connecté.', actions: PRES.map(([k, l]) => ({ label: p!.presence === k ? `${l} ✓` : l, on: () => attempt(() => quick([[['people'], (d: Map<string, Profile>) => (d instanceof Map && d.has(me) ? new Map(d).set(me, { ...d.get(me)!, presence: k }) : d)]], async () => ok(await supabase.from('profiles').update({ presence: k }).eq('id', me).select('id').single()))) })) });
  return (
    <View style={{ flex: 1 }}><Brand title="Profil"><Ico icon={Gear} label="Paramètres" on={() => n.navigate('Settings', { page: 'menu' })} /></Brand>
      {!p ? <Empty q={q} title="Profil indisponible" /> : <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 6, gap: 12, paddingBottom: 28 }}>
        <View style={{ alignItems: 'center', gap: 2, marginBottom: 4 }}>{p.avatar_url ? <Zoom shot={{ name: p.name, uri: p.avatar_url }}><Avatar p={p} size={118} /></Zoom> : <Pressable accessibilityRole="button" accessibilityLabel="Ajouter ma photo" onPress={() => n.navigate('EditProfile')}><Avatar p={p} size={118} /></Pressable>}<View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 10 }}><Txt bold style={{ fontSize: 23, lineHeight: 30, textAlign: 'center', flexShrink: 1 }}>{p.name}</Txt><PlusMark p={p} size={18} /></View>{!!p.username && <Txt dim>{`@${p.username}`}</Txt>}{!!p.status_text && <Txt style={{ textAlign: 'center' }}>{p.status_text}</Txt>}</View>
        <Button label="Modifier le profil" kind="line" onPress={() => n.navigate('EditProfile')} />
        {p.bio ? <><Head>À propos</Head><Card style={{ padding: 14 }}><Txt>{p.bio}</Txt></Card></> : <Card><Item icon={PenLine} label="Ajouter une biographie" sub="Quelques mots visibles sur votre profil" on={() => n.navigate('EditProfile')} /></Card>}
        <Card><Item icon={Gear} label="Paramètres" on={() => n.navigate('Settings', { page: 'menu' })} /><Line inset={50} /><Item icon={Crown} label="Abonnement" on={() => n.navigate('Plans')} /></Card>
        <Card><Item icon={Bell} label="Notifications" sub={news ? `${news} nouvelle${news > 1 ? 's' : ''}` : undefined} on={() => n.navigate('Notices')} /><Line inset={50} /><Item icon={Phone} label="Historique des appels" on={() => n.navigate('Calls')} /><Line inset={50} /><Item icon={CircleDashed} label="Stories" sub={fresh ? `${fresh} à voir` : undefined} on={() => n.navigate('Stories')} /><Line inset={50} /><Item icon={QrCode} label="Mon QR code" on={() => n.navigate('Qr')} /><Line inset={50} /><Item icon={Smile} label="Mon statut" sub={PRES.find((x) => x[0] === p.presence)?.[1] ?? 'En ligne'} on={status} />{(role === 'admin' || role === 'moderator') && <><Line inset={50} /><Item icon={ShieldCheck} label="Administration" on={() => n.navigate('Admin')} /></>}</Card>
      </ScrollView>}
    </View>
  );
}
export function EditProfile({ navigation: n }: S<'EditProfile'>) {
  const { me } = useCalls(), q = usePeople([me]), p = q.data?.get(me);
  return <Screen title="Modifier le profil" onBack={() => n.goBack()} scroll>{p ? <Form key={p.id} me={me} start={{ name: p.name, username: p.username ?? '', bio: p.bio ?? '', status_text: p.status_text ?? '' }} done={() => n.goBack()} /> : <Empty q={q} title="Profil indisponible" />}</Screen>;
}
function Form({ me, start, done }: { me: string; start: { name: string; username: string; bio: string; status_text: string }; done: () => void }) {
  const p = usePeople([me]).data?.get(me), [v, setV] = useState(start), [busy, setBusy] = useState(''), [free, setFree] = useState<boolean | null>(null), moved = v.username !== start.username, bad = moved ? usernameError(v.username) : '', set = (k: keyof typeof start) => (x: string) => setV({ ...v, [k]: x });
  useEffect(() => { setFree(null); if (!moved || bad) return; let on = true; const t = setTimeout(() => void rpc<boolean>('username_available', { u: v.username }).then((x) => on && setFree(x), () => {}), 400); return () => { on = false; clearTimeout(t); }; }, [v.username]);
  const image = (kind: 'photo' | 'cover') => async () => { const u = await (kind === 'photo' ? pickPhoto() : pickCover()).catch(() => null); if (!u) return; setBusy(kind); await attempt(async () => { await uploadPhoto(me, u, kind === 'photo' ? 'avatar_path' : 'cover_path'); await reload('people', 'link'); }, 'Photo enregistrée'); setBusy(''); };
  const save = async () => { setBusy('save'); const good = await attempt(async () => { if (moved) await rpc('set_username', { u: v.username }); ok(await supabase.from('profiles').update({ name: v.name.trim(), bio: v.bio.trim(), status_text: v.status_text.trim() }).eq('id', me).select('id').single()); await client.invalidateQueries({ queryKey: ['people'] }); }, 'Profil enregistré'); setBusy(''); if (good) done(); };
  return <><Banner p={p} /><View style={{ flexDirection: 'row', gap: 10 }}><Button label="Ma photo" kind="soft" busy={busy === 'photo'} style={{ flex: 1 }} onPress={() => void image('photo')()} /><Button label="Couverture" kind="soft" busy={busy === 'cover'} style={{ flex: 1 }} onPress={() => void image('cover')()} /></View><Field label="Nom" value={v.name} onChangeText={set('name')} maxLength={60} /><Field label="Identifiant" value={v.username} onChangeText={(x) => set('username')(cleanUsername(x))} autoCapitalize="none" autoCorrect={false} error={bad || (free === false ? 'Cet identifiant est déjà pris.' : '')} hint={moved && free ? `@${v.username} est disponible` : 'Vos amis vous trouvent avec @identifiant'} /><Field label="Statut personnalisé" value={v.status_text} onChangeText={set('status_text')} maxLength={60} placeholder="Disponible pour discuter" /><Field label="Biographie" value={v.bio} onChangeText={set('bio')} maxLength={160} multiline /><Button label="Enregistrer" busy={busy === 'save'} disabled={v.name.trim().length < 2 || !!bad || free === false} onPress={() => void save()} /></>;
}
