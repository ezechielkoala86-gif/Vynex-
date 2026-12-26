import { Directory, File, Paths } from 'expo-file-system';
import { Asset, requestPermissionsAsync } from 'expo-media-library';
import * as Sharing from 'expo-sharing';
import { Download, PenLine, Send, Share2 } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Platform, Pressable, View } from 'react-native';
import { link, usePeople, usePicture } from '../../core/db';
import { attempt, sheet, toast } from '../../core/dialog';
import { nav } from '../../core/nav';
import { Pic } from '../../core/pic';
import { useTheme } from '../../core/theme';
import { Button, Card, Empty, Item, Txt } from '../../core/ui';
import { useCalls } from '../calls/CallProvider';
import { useInbox } from '../messages/data';
import { useOutbox, type LocalFile } from '../messages/outbox';
import { openPhoto } from '../people/PhotoView';

export type Drawn = { created: string; alt: string };
/** Copie de l'image sur le téléphone, pour l'enregistrer ou l'envoyer. */
async function copy(path: string): Promise<LocalFile> {
  const url = await link('ia', path), name = `Vynex-AI-${path.split('/').pop()}`; if (Platform.OS === 'web') { const b = await (await fetch(url)).blob(); return { uri: URL.createObjectURL(b), mime: 'image/jpeg', size: b.size, name }; }
  const dir = new Directory(Paths.cache, 'vynex', 'ia'); if (!dir.exists) dir.create({ intermediates: true });
  const f = new File(dir, name); if (!f.exists || !f.size) { if (f.exists) f.delete(); await File.downloadFileAsync(url, f); }
  return { uri: f.uri, mime: 'image/jpeg', size: f.size ?? 1, name };
}
const store = (path: string) => attempt(async () => {
  if (Platform.OS === 'android' && Number(Platform.Version) < 30 && !(await requestPermissionsAsync(true)).granted) throw new Error('Autorisez Vynex à enregistrer des photos dans les réglages du téléphone.');
  await Asset.create((await copy(path)).uri);
}, 'Image enregistrée dans la galerie');
const share = (path: string) => attempt(async () => { await Sharing.shareAsync((await copy(path)).uri, { mimeType: 'image/jpeg' }); });
/** Choix de la discussion : l'image part comme une photo normale. */
function To({ path, size, close }: { path: string; size: { w: number; h: number } | null; close: () => void }) {
  const { me } = useCalls(), q = useInbox(), people = usePeople(q.data?.flatMap((r) => (r.other_id ? [r.other_id] : [])) ?? []).data, [busy, setBusy] = useState(false);
  const go = async (conv: string) => { setBusy(true); const good = await attempt(async () => useOutbox.getState().add({ me, conv, kind: 'image', body: '', file: { ...(await copy(path)), ...size } })); setBusy(false); if (good) { close(); nav.navigate('Chat', { id: conv }); } };
  return q.data?.length ? <Card>{q.data.map((r) => <Item key={r.id} label={r.type === 'direct' ? people?.get(r.other_id!)?.name ?? 'Utilisateur' : r.title ?? 'Groupe'} sub={r.type === 'group' ? 'Groupe' : undefined} off={busy} on={() => void go(r.id)} />)}</Card> : <Empty q={q} title="Aucune discussion" text="Ajoutez un ami pour lui envoyer cette image." />;
}
const Btn = ({ icon: I, label, on }: { icon: typeof Send; label: string; on: () => void }) => { const c = useTheme(); return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={on} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 42, paddingRight: 14, opacity: pressed ? 0.5 : 1 })}><I size={16} color={c.dim} strokeWidth={1.8} /><Txt dim style={{ fontSize: 14 }}>{label}</Txt></Pressable>; };
/** Image créée par Vynex AI, avec ce qu'on peut en faire. */
export function MadeImage({ created, alt, change }: Drawn & { change?: () => void }) {
  const c = useTheme(), q = usePicture('ia', created), [size, setSize] = useState<{ w: number; h: number } | null>(null), k = size ? size.w / size.h : 1;
  return <View style={{ gap: 2 }}>
    <Pressable accessibilityRole="imagebutton" accessibilityLabel={`Voir l'image : ${alt.slice(0, 120)}`} disabled={!q.data} onPress={() => openPhoto({ name: 'Image de Vynex AI', uri: q.data })} style={{ width: k < 0.9 ? 230 : 300, maxWidth: '100%', aspectRatio: k, borderRadius: 16, overflow: 'hidden', backgroundColor: c.bg2, alignItems: 'center', justifyContent: 'center' }}>
      {q.data ? <Pic uri={q.data} style={{ width: '100%', height: '100%' }} label={alt} onSize={(w, h) => setSize({ w, h })} /> : q.isError ? <Button label="Réessayer" kind="link" onPress={() => void q.refetch()} /> : <ActivityIndicator color={c.main} />}</Pressable>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}><Btn icon={Send} label="Envoyer" on={() => sheet({ title: 'Envoyer l\'image à', body: (close) => <To path={created} size={size} close={close} /> })} /><Btn icon={Download} label="Enregistrer" on={() => void store(created)} /><Btn icon={Share2} label="Partager" on={() => void share(created)} />{change && <Btn icon={PenLine} label="Modifier" on={change} />}</View>
  </View>;
}
export const askChange = () => toast('Écrivez ce qu\'il faut changer, par exemple « change le ciel en bleu ».');
