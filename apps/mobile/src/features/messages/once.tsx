import { useQuery } from '@tanstack/react-query';
import { Directory, File, Paths } from 'expo-file-system';
import { allowScreenCaptureAsync, preventScreenCaptureAsync } from 'expo-screen-capture';
import { Eye, EyeOff, X } from '../../core/icones';
import { useEffect, useState } from 'react';
import { Modal, Platform, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { coffre } from '../../core/coffre';
import { client, link, ok, rpc } from '../../core/db';
import { toast, why } from '../../core/dialog';
import { Pic } from '../../core/pic';
import { supabase } from '../../core/supabase';
import { Ico, Txt } from '../../core/ui';
import type { Msg } from './data';
import { Film, Still } from './parts';
import { extOf } from './scellePlan';

const secure = (on: boolean) => { if (Platform.OS !== 'web') void (on ? preventScreenCaptureAsync('vue-unique') : allowScreenCaptureAsync('vue-unique')).catch(() => {}); };
/** Qui l'a ouverte. L'expéditeur voit « Ouverte », le destinataire ne peut plus la rouvrir. */
const useSeen = (id: string, on: boolean) => useQuery({ queryKey: ['once', id], enabled: on, staleTime: 10_000, refetchInterval: (q) => (q.state.data?.length ? false : 15_000), queryFn: async () => ok(await supabase.from('once_views').select('user_id').eq('message_id', id)) as { user_id: string }[] });

/** Photo ou vidéo à vue unique : aucune vignette, aucun enregistrement, aucune capture pendant qu'elle est affichée. */
export function Once({ m, me, fg, pending }: { m: Msg; me: string; fg: string; pending: boolean }) {
  const mine = m.sender_id === me, q = useSeen(m.id, !pending), seen = !!q.data?.some((v) => mine || v.user_id === me), video = m.kind === 'video', [shown, setShown] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const open = async () => {
    if (mine || seen || busy || pending) return; setBusy(true);
    try {
      const path = await rpc<string>('open_once', { m: m.id });
      let uri = await link('attachments', path); const { fk, mime } = m.payload;
      if (Platform.OS !== 'web') { const dir = new Directory(Paths.cache, 'vue-unique'); if (dir.exists) dir.delete(); dir.create({ intermediates: true }); const got = await File.downloadFileAsync(uri, new File(dir, `${m.id}.${path.split('.').pop()}`)); uri = got.uri; if (fk) { uri = await coffre!.openFile(got.uri, fk, new File(dir, `${m.id}-vu.${extOf(mime)}`).uri, ''); got.delete(); } }
      else if (fk) uri = await coffre!.openFile(uri, fk, '', mime ?? '');
      secure(true); setShown(uri);
    } catch (e) { toast(why(e)); void client.invalidateQueries({ queryKey: ['once', m.id] }); } finally { setBusy(false); }
  };
  const close = () => { setShown(null); secure(false); if (Platform.OS !== 'web') try { const d = new Directory(Paths.cache, 'vue-unique'); if (d.exists) d.delete(); } catch { /* le cache du téléphone sera vidé plus tard */ } client.setQueryData(['once', m.id], [{ user_id: me }]); };
  useEffect(() => () => secure(false), []);
  const I = seen ? EyeOff : Eye, what = video ? 'Vidéo' : 'Photo';
  return <>
    <Pressable accessibilityRole="button" accessibilityLabel={`${what} à vue unique${seen ? ', ouverte' : ''}`} disabled={mine || seen || pending} onPress={() => void open()} style={{ flexDirection: 'row', alignItems: 'center', gap: 11, minWidth: 180, opacity: seen ? 0.65 : 1 }}>
      <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(128,128,150,0.22)', alignItems: 'center', justifyContent: 'center' }}><I size={21} color={fg} /></View>
      <View><Txt bold style={{ color: fg, fontSize: 15 }}>{`${what} à vue unique`}</Txt><Txt style={{ color: fg, fontSize: 13, opacity: 0.85 }}>{seen ? 'Ouverte' : busy ? 'Ouverture…' : mine ? 'Pas encore ouverte' : 'Touchez pour ouvrir une fois'}</Txt></View>
    </Pressable>
    {!!shown && <Full uri={shown} video={video} close={close} />}
  </>;
}
function Full({ uri, video, close }: { uri: string; video: boolean; close: () => void }) {
  const t = useSafeAreaInsets().top;
  return <Modal visible animationType="fade" onRequestClose={close} statusBarTranslucent>
    <View style={{ flex: 1, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center' }}>
      {video ? <Film url={uri} /> : <><Still /><Pic uri={uri} style={{ width: '100%', height: '100%' }} fit="contain" keep={false} label="Photo à vue unique" /></>}
      <View style={{ position: 'absolute', top: t + 14, left: 16 }}><Ico icon={X} label="Fermer" on={close} color="#fff" bg="rgba(40,40,50,0.85)" /></View>
      <Txt style={{ position: 'absolute', bottom: 40, color: '#fff', fontSize: 14 }}>Vue unique : elle ne pourra pas être rouverte.</Txt>
    </View>
  </Modal>;
}
