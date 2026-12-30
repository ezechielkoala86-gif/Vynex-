import { Heart, AudioLines, Bell, Blocks, ChevronRight, CircleHelp, Contact, Crown, HardDrive, Info, Languages, Lock, LogOut, Palette, QrCode, Shield, ShieldCheck, Sparkles, UserRound, type IconType } from '../../core/icones';
import { Fragment } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { peopleQ } from '../../core/db';
import { confirm } from '../../core/dialog';
import { useNav } from '../../core/nav';
import { tabSeen, useSeenQuery } from '../../core/seen';
import { useTheme } from '../../core/theme';
import { Brand, Card, Ico, Item, Line, Txt } from '../../core/ui';
import { useAuth } from '../auth/store';
import { phonePretty } from '../auth/validation';
import { useCalls } from '../calls/CallProvider';
import { Avatar, PlusMark } from '../calls/ui';
import { useAskCount } from '../people/Contacts';
import { useRole } from '../profile/MyProfile';
import { PAGES } from './Settings';

type Row = [IconType, string, () => void, string?];
/** Onglet Réglages : mon profil en haut, puis tous les réglages, rangés par sujet. */
export function SettingsHome() {
  const c = useTheme(), n = useNav(), { me } = useCalls(), p = useSeenQuery(peopleQ([me]), tabSeen('settings')).data?.get(me), phone = useAuth((s) => s.session?.user.phone), out = useAuth((s) => s.signOut), role = useRole(me), asks = useAskCount();
  const page = (k: string): Row => [ICONS[k], PAGES[k], () => n.navigate('Settings', { page: k })];
  const group = (rows: Row[]) => <Card>{rows.map(([I, label, on, sub], i) => <Fragment key={label}>{i > 0 && <Line inset={64} />}<Item icon={I} label={label} sub={sub} on={on} /></Fragment>)}</Card>;
  return (
    <View style={{ flex: 1 }}><Brand title="Réglages"><Ico icon={QrCode} label="Mon QR code" on={() => n.navigate('Qr')} /></Brand>
      <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 6, gap: 14, paddingBottom: 28 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Mon profil" onPress={() => n.navigate('Me')} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: 20, backgroundColor: c.bg2, opacity: pressed ? 0.7 : 1 })}>
          <Avatar p={p ?? { id: me, name: 'Moi' }} size={66} /><View style={{ flex: 1 }}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Txt bold n={1} style={{ fontSize: 19, lineHeight: 25, flexShrink: 1 }}>{p?.name || 'Mon profil'}</Txt><PlusMark p={p} /></View>{!!p?.username && <Txt dim n={1} style={{ fontSize: 15 }}>{`@${p.username}`}</Txt>}{!!phone && <Txt dim n={1} style={{ fontSize: 15 }}>{phonePretty(phone)}</Txt>}</View><ChevronRight size={20} color={c.dim} />
        </Pressable>
        {group([page('compte'), page('confidentialite'), page('securite'), page('notifications')])}
        {group([[Heart, 'Messages importants', () => n.navigate('Starred')], page('apparence'), page('langue'), page('donnees')])}
        {group([page('voix'), page('modeles'), page('integrations'), [Crown, 'Abonnement', () => n.navigate('Plans')]])}
        {group([[Contact, 'Contacts', () => n.navigate('Contacts', asks ? { tab: 'asks' } : undefined), asks ? `${asks} invitation${asks > 1 ? 's' : ''} à voir` : undefined], page('aide'), page('apropos'), ...(role === 'admin' || role === 'moderator' ? [[ShieldCheck, 'Administration', () => n.navigate('Admin')] as Row] : [])])}
        <Card><Item icon={LogOut} label="Se déconnecter" danger on={() => confirm('Se déconnecter ?', 'Vos messages restent enregistrés dans votre compte. Pour revenir, il faudra un code reçu par SMS.', 'Se déconnecter', out)} /></Card>
      </ScrollView>
    </View>
  );
}
const ICONS: Record<string, IconType> = { compte: UserRound, confidentialite: Lock, securite: Shield, notifications: Bell, apparence: Palette, langue: Languages, donnees: HardDrive, voix: AudioLines, modeles: Sparkles, integrations: Blocks, aide: CircleHelp, apropos: Info };
