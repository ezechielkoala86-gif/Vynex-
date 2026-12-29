import { CameraView, useCameraPermissions } from 'expo-camera';
import qrcode from 'qrcode-generator';
import { useMemo, useRef, useState } from 'react';
import { Share, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { usePerson } from '../../core/db';
import { attempt, toast } from '../../core/dialog';
import type { S } from '../../core/nav';
import { searchProfiles } from '../../core/profiles';
import { useTheme } from '../../core/theme';
import { Button, Chips, Empty, Screen, Txt } from '../../core/ui';
import { useCalls } from '../calls/CallProvider';
import { openInvite } from '../groups/invite';

export function Code({ text, size = 230 }: { text: string; size?: number }) {
  const { d, n } = useMemo(() => { const q = qrcode(0, 'M'); q.addData(text); q.make(); const k = q.getModuleCount(); let p = ''; for (let y = 0; y < k; y++) for (let x = 0; x < k; x++) if (q.isDark(y, x)) p += `M${x + 2} ${y + 2}h1v1h-1z`; return { d: p, n: k + 4 }; }, [text]);
  return <Svg width={size} height={size} viewBox={`0 0 ${n} ${n}`} accessibilityLabel="QR code"><Rect width={n} height={n} fill="#fff" /><Path d={d} fill="#191B25" /></Svg>;
}
export const LINK = /vynex:\/\/(u|c|g)\/([a-z0-9_.]{3,64})/i;
export function Qr({ navigation: n }: S<'Qr'>) {
  const c = useTheme(), { me } = useCalls(), p = usePerson(me), [tab, setTab] = useState<'mine' | 'scan'>('mine'), [perm, ask] = useCameraPermissions(), busy = useRef(false);
  const read = async (t: string) => { if (busy.current) return; busy.current = true; const m = LINK.exec(t); if (m?.[1].toLowerCase() === 'u') await attempt(async () => { const x = (await searchProfiles(m[2])).find((y) => y.username === m[2].toLowerCase()); if (!x) return toast('Compte introuvable.'); n.replace('Person', { id: x.id }); }); else if (m) { n.goBack(); await openInvite(m[2]); } else toast('Ce QR code ne vient pas de Vynex.'); setTimeout(() => { busy.current = false; }, 2500); };
  return (
    <Screen title="QR code" onBack={() => n.goBack()}>
      <Chips value={tab} on={setTab} options={[['mine', 'Mon code'], ['scan', 'Scanner']]} />
      {tab === 'mine' ? (p?.username ? <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 22 }}><View style={{ padding: 18, borderRadius: 28, backgroundColor: '#fff', borderWidth: 1, borderColor: c.line }}><Code text={`vynex://u/${p.username}`} /></View><Txt bold style={{ fontSize: 20, lineHeight: 26 }}>{`@${p.username}`}</Txt><Txt dim style={{ textAlign: 'center' }}>Faites scanner ce code pour qu'on vous ajoute en ami.</Txt><Button label="Partager mon identifiant" kind="soft" onPress={() => void Share.share({ message: `Ajoutez-moi sur Vynex : @${p.username}` })} /></View> : <Empty q={{ isPending: true, isError: false, refetch: () => {} }} title="" />)
        : !perm?.granted ? <Empty title="Autorisez l'appareil photo" text="Il sert seulement à lire le code." action={{ label: 'Autoriser', on: () => void ask() }} />
        : <View style={{ flex: 1, margin: 18, borderRadius: 28, overflow: 'hidden', backgroundColor: '#000' }}><CameraView style={{ flex: 1 }} barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={(r) => void read(r.data)} /><View pointerEvents="none" style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center' }}><View style={{ width: 230, height: 230, borderRadius: 28, borderWidth: 3, borderColor: '#fff' }} /></View></View>}
    </Screen>
  );
}
