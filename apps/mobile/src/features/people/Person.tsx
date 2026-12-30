import { queryOptions, useQuery } from '@tanstack/react-query';
import { Ban, Camera, Flag, MessageCircle, Phone, UserMinus, UserPlus, Video } from '../../core/icones';
import { Pressable, View } from 'react-native';
import type { IconType } from '../../core/icones';
import { ok, usePeople, usePicture, usePulse } from '../../core/db';
import { phonePretty } from '../auth/validation';
import { Pic } from '../../core/pic';
import { attempt } from '../../core/dialog';
import { useNav, type S } from '../../core/nav';
import { isOnline, seenText, type Profile } from '../../core/profiles';
import { supabase } from '../../core/supabase';
import { useTheme } from '../../core/theme';
import { Button, Card, Empty, Head, Item, Screen, Txt } from '../../core/ui';
import { useCalls } from '../calls/CallProvider';
import { Avatar, PlusMark } from '../calls/ui';
import { Shared } from '../messages/ConvInfo';
import { SealItem } from '../messages/Secret';
import { openDirect, useInbox } from '../messages/data';
import { addFriend, answer, askUnblock, block, blockedQ, cancelAsk, report, unfriend } from './actions';
import { Zoom } from './PhotoView';
import { useRequests } from './Contacts';

export function Banner({ p, children, onEdit }: { p?: Profile; children?: React.ReactNode; onEdit?: () => void }) {
  const c = useTheme(), q = usePicture('avatars', p?.cover_path);
  // Sur son propre profil, la photo se change en la touchant ; ailleurs, elle s'agrandit
  const face = (size: number) => onEdit ? <Pressable accessibilityRole="button" accessibilityLabel="Changer ma photo de profil" onPress={onEdit} style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}><Avatar p={p} size={size} /><View style={{ position: 'absolute', right: 0, bottom: 0, width: 36, height: 36, borderRadius: 18, borderWidth: 3, borderColor: c.bg, backgroundColor: c.main, alignItems: 'center', justifyContent: 'center' }}><Camera size={18} color="#fff" /></View></Pressable>
    : <Zoom shot={{ name: p?.name ?? '', uri: p?.avatar_url }}><Avatar p={p} size={size} online={isOnline(p)} /></Zoom>;
  return <View style={{ alignItems: 'center', gap: 4 }}>{q.data ? <><View style={{ alignSelf: 'stretch', height: 120, borderRadius: 14, overflow: 'hidden' }}><Zoom shot={{ name: `${p?.name ?? ''}, couverture`, uri: q.data }}><Pic uri={q.data} style={{ width: '100%', height: '100%' }} label="Photo de couverture" /></Zoom></View><View style={{ marginTop: -58, borderRadius: 64, borderWidth: 5, borderColor: c.bg }}>{face(110)}</View></> : face(118)}<View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Txt bold style={{ fontSize: 23, lineHeight: 29, textAlign: 'center', flexShrink: 1 }}>{p?.name ?? ''}</Txt><PlusMark p={p} size={18} /></View>{!!p?.username && <Txt dim>{`@${p.username}`}</Txt>}{!!p?.status_text && <Txt style={{ textAlign: 'center' }}>{p.status_text}</Txt>}{children}</View>;
}
const Big = ({ icon: I, label, on }: { icon: IconType; label: string; on: () => void }) => { const c = useTheme(); return <Pressable accessibilityRole="button" onPress={on} style={({ pressed }) => ({ flex: 1, minHeight: 68, borderRadius: 14, backgroundColor: c.bg2, alignItems: 'center', justifyContent: 'center', gap: 6, opacity: pressed ? 0.6 : 1 })}><I size={23} color={c.main} strokeWidth={1.8} /><Txt style={{ fontSize: 14 }}>{label}</Txt></Pressable>; };
export function Person({ route: { params: { id } } }: S<'Person'>) {
  usePulse();
  const c = useTheme(), n = useNav(), { me, start } = useCalls(), q = usePeople([id]), p = q.data?.get(id), asks = useRequests().data, inbox = useInbox().data, direct = inbox?.find((r) => r.other_id === id)?.id, got = asks?.received.some((x) => x.id === id), sent = asks?.sent.some((x) => x.id === id);
  const groups = useQuery(commonQ(id)).data, blocked = useQuery(blockedQ()).data?.find((b) => b.id === id);
  if (blocked) return <Screen title="Contact" onBack={() => n.goBack()} scroll><Card><Item label={blocked.name} sub="Vous avez bloqué cette personne." /></Card><Button label="Débloquer" onPress={() => askUnblock(id, blocked.name)} /></Screen>;
  if (!p || !p.username) return <Screen title="Contact" onBack={() => n.goBack()}><Empty q={q} title="Personne indisponible" text="Ce compte n'existe plus, ou vous vous êtes bloqués." /></Screen>;
  const chat = () => attempt(async () => n.navigate('Chat', { id: await openDirect(id) }));
  return (
    <Screen title="Profil" onBack={() => n.goBack()} scroll>
      <Banner p={p}>{!!seenText(p) && <Txt dim style={{ fontSize: 14 }}>{seenText(p)}</Txt>}</Banner>
      {id !== me && <><View style={{ flexDirection: 'row', gap: 10 }}><Big icon={MessageCircle} label="Message" on={() => void chat()} /><Big icon={Phone} label="Audio" on={() => start([p], false)} /><Big icon={Video} label="Vidéo" on={() => start([p], true)} /></View>
        {got ? <View style={{ flexDirection: 'row', gap: 10 }}><Button label="Accepter en ami" style={{ flex: 1 }} onPress={() => void answer(id, true)} /><Button label="Refuser" kind="soft" onPress={() => void answer(id, false)} /></View> : sent ? <Button label="Annuler ma demande d'ami" kind="soft" onPress={() => void cancelAsk(id)} /> : !p.is_friend && <Button label="Ajouter en ami" icon={<UserPlus size={20} color={c.onMain} />} onPress={() => void addFriend(id)} />}</>}
      {!!p.bio && <><Head>Biographie</Head><Card style={{ padding: 16 }}><Txt>{p.bio}</Txt></Card></>}
      {!!p.phone && <><Head>Téléphone vérifié</Head><Card style={{ padding: 16 }}><Txt>{phonePretty(p.phone)}</Txt></Card></>}
      {direct && id !== me && <Card><SealItem id={direct} /></Card>}
      {direct && <Shared id={direct} />}
      {!!groups?.length && id !== me && <><Head>Groupes en commun</Head><Card>{groups.map((g) => <Item key={g.conversations.id} label={g.conversations.title} on={() => n.navigate('Chat', { id: g.conversations.id })} />)}</Card></>}
      {id !== me && <Card>{p.is_friend && <Item icon={UserMinus} label="Retirer de mes amis" danger on={() => unfriend(id, p.name)} />}<Item icon={Flag} label="Signaler" danger on={() => report('user', id)} /><Item icon={Ban} label="Bloquer" danger on={() => block(me, id, p.name, () => n.popToTop())} /></Card>}
    </Screen>
  );
}
export const commonQ = (id: string) => queryOptions({ queryKey: ['common', id], queryFn: async () => ok(await supabase.from('conversation_members').select('conversations!inner(id, title, type)').eq('user_id', id).eq('conversations.type', 'group')) as unknown as { conversations: { id: string; title: string } }[] });
