import { setStringAsync } from 'expo-clipboard';
import { useEffect, useState } from 'react';
import { Share, View } from 'react-native';
import { reload, rpc } from '../../core/db';
import { attempt, confirm, sheet, toast } from '../../core/dialog';
import { nav } from '../../core/nav';
import { Button, Calm, Txt } from '../../core/ui';
import { join } from '../communities/Communities';
import { GroupAvatar } from '../messages/Chat';
import { Code } from '../people/Qr';

type Card = { id: string; title: string | null; photo: string | null; about: string; members: number; inside: boolean };
/** Lien d'un groupe : le même pour tous, à partager ou à faire scanner. Un administrateur peut le remplacer. */
function Panel({ id, title, admin, close }: { id: string; title: string; admin: boolean; close: () => void }) {
  const [code, setCode] = useState(''), load = () => attempt(async () => setCode(await rpc<string>('group_link', { c: id })));
  useEffect(() => { void load().then((ok) => { if (!ok) close(); }); }, []);
  if (!code) return <View style={{ height: 300, justifyContent: 'center' }}><Calm /></View>;
  const link = `vynex://g/${code}`;
  return <View style={{ alignItems: 'center', gap: 12 }}>
    <View style={{ padding: 14, borderRadius: 24, backgroundColor: '#fff' }}><Code text={link} size={196} /></View>
    <Txt dim style={{ textAlign: 'center' }}>Toute personne qui a ce lien peut entrer dans le groupe.</Txt>
    <View style={{ alignSelf: 'stretch', gap: 8 }}>
      <Button label="Partager le lien" onPress={() => void Share.share({ message: `Rejoignez le groupe « ${title} » sur Vynex : ${link}\nSi le lien ne s'ouvre pas : dans Vynex, Groupes, puis Rejoindre avec un code : ${code}` })} />
      <Button label="Copier le code" kind="soft" onPress={() => { void setStringAsync(code); toast('Copié'); }} />
      {admin && <Button label="Remplacer le lien" kind="soft" onPress={() => confirm('Remplacer le lien ?', 'L\'ancien ne marchera plus. Les membres restent dans le groupe.', 'Remplacer', async () => { if (await attempt(() => rpc('group_link', { c: id, p_new: true }))) invite(id, title, admin); })} />}
      {admin && <Button label="Désactiver le lien" kind="danger" onPress={() => { close(); void attempt(() => rpc('group_unlink', { c: id }), 'Lien désactivé'); }} />}
    </View>
  </View>;
}
export const invite = (id: string, title: string, admin: boolean) => sheet({ title: 'Inviter avec un lien', body: (close) => <Panel id={id} title={title} admin={admin} close={close} /> });

const open = (id: string) => nav.navigate('Chat', { id });
/** Code, lien ou QR code d'invitation : on montre le groupe avant d'entrer. Sinon, c'est peut-être une communauté ou un canal. */
export const openInvite = (text: string) => attempt(async () => {
  const code = /([a-f0-9]{32})/i.exec(text)?.[1].toLowerCase(); if (!code) throw new Error('Code d\'invitation incorrect.');
  const g = await rpc<Card | null>('group_card', { p_code: code }); if (!g) return void (await join(code));
  if (g.inside) return open(g.id); const name = g.title ?? 'Groupe';
  sheet({ body: () => <View style={{ alignItems: 'center', gap: 8, paddingVertical: 6 }}><GroupAvatar id={g.id} name={name} path={g.photo} size={92} /><Txt bold style={{ fontSize: 21, lineHeight: 27, textAlign: 'center' }}>{name}</Txt><Txt dim>{`${g.members} membre${g.members > 1 ? 's' : ''}`}</Txt>{!!g.about && <Txt dim style={{ textAlign: 'center' }}>{g.about}</Txt>}</View>,
    actions: [{ label: 'Rejoindre le groupe', main: true, on: () => attempt(async () => { const id = await rpc<string>('join_group', { p_code: code }); await reload('inbox', 'conv'); open(id); }, 'Bienvenue dans le groupe') }] });
});
