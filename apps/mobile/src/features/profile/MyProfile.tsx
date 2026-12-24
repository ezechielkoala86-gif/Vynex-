import { Bell, CircleHelp, Crown, HardDrive, Info, Lock, LogOut, Palette, PenLine, QrCode, Shield, ShieldCheck, UserRound } from 'lucide-react-native';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { client, ok, reload, usePeople } from '../../core/db';
import { attempt, confirm, sheet } from '../../core/dialog';
import { useNav, type S } from '../../core/nav';
import { supabase } from '../../core/supabase';
import { Button, Card, Empty, Field, Item, Screen, Txt } from '../../core/ui';
import { useAuth } from '../auth/store';
import { useCalls } from '../calls/CallProvider';
import { Banner } from '../people/Person';
import { pickCover, pickPhoto, uploadPhoto } from './photo';

const PRES = [['online', 'En ligne'], ['away', 'Absent'], ['busy', 'Occupé'], ['dnd', 'Ne pas déranger'], ['invisible', 'Invisible']] as [string, string][];
export const useRole = (me: string) => useQuery({ queryKey: ['role'], staleTime: 300_000, queryFn: async () => ok(await supabase.from('accounts_private').select('role').eq('user_id', me).single()).role as string }).data;
export function MyProfile() {
  const n = useNav(), { me } = useCalls(), q = usePeople([me]), p = q.data?.get(me), out = useAuth((s) => s.signOut), role = useRole(me), go = (page: string) => () => n.navigate('Settings', { page });
  if (!p) return <Empty q={q} title="Profil indisponible" />;
  return (
    <ScrollView contentContainerStyle={{ padding: 18, gap: 14, paddingBottom: 36 }}>
      <Banner p={p}>{!!p.bio && <Txt dim style={{ textAlign: 'center' }}>{p.bio}</Txt>}</Banner>
      <Card><Item icon={PenLine} label="Modifier mon profil" on={() => n.navigate('EditProfile')} /><Item icon={UserRound} label="Mon statut" sub={PRES.find((x) => x[0] === p.presence)?.[1] ?? 'En ligne'} on={() => sheet({ title: 'Mon statut', text: 'Invisible : personne ne voit que tu es connecté.', actions: PRES.map(([k, l]) => ({ label: p.presence === k ? `${l} ✓` : l, on: () => attempt(async () => { ok(await supabase.from('profiles').update({ presence: k }).eq('id', me).select('id').single()); await reload('people'); }) })) })} /><Item icon={QrCode} label="Mon QR code" on={() => n.navigate('Qr')} /></Card>
      <Card><Item icon={Crown} label="Offres Vynex" sub="Gratuit, Plus et Premium" on={() => n.navigate('Plans')} />{(role === 'admin' || role === 'moderator') && <Item icon={ShieldCheck} label="Administration" sub="Signalements et statistiques" on={() => n.navigate('Admin')} />}</Card>
      <Card><Item icon={UserRound} label="Mon compte" on={go('compte')} /><Item icon={Lock} label="Confidentialité" on={go('confidentialite')} /><Item icon={Shield} label="Sécurité" on={go('securite')} /><Item icon={Bell} label="Notifications" on={go('notifications')} /><Item icon={Palette} label="Apparence" on={go('apparence')} /><Item icon={HardDrive} label="Stockage et données" on={go('donnees')} /><Item icon={CircleHelp} label="Centre d'aide" on={go('aide')} /><Item icon={Info} label="À propos" on={go('apropos')} /></Card>
      <Card><Item icon={LogOut} label="Se déconnecter" danger on={() => confirm('Se déconnecter ?', 'Tes messages restent enregistrés dans ton compte.', 'Se déconnecter', out)} /></Card>
    </ScrollView>
  );
}
export function EditProfile({ navigation: n }: S<'EditProfile'>) {
  const { me } = useCalls(), q = usePeople([me]), p = q.data?.get(me);
  return <Screen title="Modifier mon profil" onBack={() => n.goBack()} scroll>{p ? <Form key={p.id} me={me} start={{ name: p.name, bio: p.bio ?? '', status_text: p.status_text ?? '' }} done={() => n.goBack()} /> : <Empty q={q} title="Profil indisponible" />}</Screen>;
}
function Form({ me, start, done }: { me: string; start: { name: string; bio: string; status_text: string }; done: () => void }) {
  const p = usePeople([me]).data?.get(me), [v, setV] = useState(start), [busy, setBusy] = useState(''), set = (k: keyof typeof start) => (x: string) => setV({ ...v, [k]: x });
  const image = (kind: 'photo' | 'cover') => async () => { const u = await (kind === 'photo' ? pickPhoto() : pickCover()).catch(() => null); if (!u) return; setBusy(kind); await attempt(async () => { await uploadPhoto(me, u, kind === 'photo' ? 'avatar_path' : 'cover_path'); await reload('people', 'link'); }, 'Photo enregistrée'); setBusy(''); };
  const save = async () => { setBusy('save'); const good = await attempt(async () => { ok(await supabase.from('profiles').update({ name: v.name.trim(), bio: v.bio.trim(), status_text: v.status_text.trim() }).eq('id', me).select('id').single()); await client.invalidateQueries({ queryKey: ['people'] }); }, 'Profil enregistré'); setBusy(''); if (good) done(); };
  return <><Banner p={p} /><View style={{ flexDirection: 'row', gap: 10 }}><Button label="Ma photo" kind="soft" busy={busy === 'photo'} style={{ flex: 1 }} onPress={() => void image('photo')()} /><Button label="Couverture" kind="soft" busy={busy === 'cover'} style={{ flex: 1 }} onPress={() => void image('cover')()} /></View><Field label="Nom" value={v.name} onChangeText={set('name')} maxLength={60} /><Field label="Statut personnalisé" value={v.status_text} onChangeText={set('status_text')} maxLength={60} placeholder="Disponible pour discuter" /><Field label="Biographie" value={v.bio} onChangeText={set('bio')} maxLength={160} multiline /><Button label="Enregistrer" busy={busy === 'save'} disabled={v.name.trim().length < 2} onPress={() => void save()} /></>;
}
