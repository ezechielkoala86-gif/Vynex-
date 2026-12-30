import type { VideoPlayer } from 'expo-video';
import { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Pause, Play, Volume2 } from '../../core/icones';
import { useTheme } from '../../core/theme';
import { Txt } from '../../core/ui';
import { clock } from '../calls/ui';

const GLASS = 'rgba(10,22,51,0.72)', RATES = [1, 1.5, 2];
/** Les commandes de Vynex sur une vidéo. On touche l'image pour les montrer ou les cacher ; en lecture, elles s'effacent seules. */
export function Controls({ p, low }: { p: VideoPlayer; low?: boolean }) {
  const c = useTheme(), bottom = useSafeAreaInsets().bottom;
  const [on, setOn] = useState(p.playing), [at, setAt] = useState(p.currentTime || 0), [long, setLong] = useState(p.duration || 0), [mute, setMute] = useState(p.muted), [rate, setRate] = useState(p.playbackRate || 1);
  const [shown, setShown] = useState(true), [drag, setDrag] = useState<number | null>(null), [touch, setTouch] = useState(0), width = useRef(1);
  useEffect(() => {
    p.timeUpdateEventInterval = 0.25;
    const length = () => { if (p.duration > 0) setLong(p.duration); };
    const subs = [p.addListener('playingChange', (e) => { setOn(e.isPlaying); if (!e.isPlaying) setShown(true); }), p.addListener('timeUpdate', (e) => { setAt(e.currentTime); length(); }), p.addListener('statusChange', length), p.addListener('sourceLoad', length)];
    setOn(p.playing); length();
    return () => subs.forEach((s) => s.remove());
  }, [p]);
  useEffect(() => { if (!shown || !on || drag !== null) return; const t = setTimeout(() => setShown(false), 3000); return () => clearTimeout(t); }, [shown, on, drag, touch]);
  const act = (f: () => void) => () => { f(); setTouch((n) => n + 1); };
  const toggle = () => { if (p.playing) p.pause(); else if (long && p.currentTime >= long - 0.3) p.replay(); else p.play(); };
  const jump = (s: number) => { const t = Math.max(0, Math.min(long, s)); p.currentTime = t; setAt(t); };
  const where = (x: number) => Math.max(0, Math.min(1, x / width.current)) * long;
  const now = drag ?? at, part = long ? Math.min(1, now / long) : 0;
  const round = (label: string, size: number, press: () => void, child: React.ReactNode, fill = GLASS) => <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={act(press)} hitSlop={6} style={({ pressed }) => ({ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: fill, opacity: pressed ? 0.65 : 1 })}>{child}</Pressable>;
  const small = (t: string) => <Txt bold style={{ color: '#fff', fontSize: 14 }}>{t}</Txt>;
  return (
    <View style={{ position: 'absolute', inset: 0 }} pointerEvents="box-none">
      <Pressable accessibilityRole="button" accessibilityLabel="Commandes de la vidéo" onPress={() => setShown((s) => !s)} style={{ position: 'absolute', inset: 0 }} />
      {shown && <>
        <View pointerEvents="box-none" style={{ position: 'absolute', inset: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 30 }}>
          {round('Reculer de 10 secondes', 52, () => jump(p.currentTime - 10), small('−10'))}
          {round(on ? 'Pause' : 'Lecture', 74, toggle, on ? <Pause size={32} color="#fff" /> : <Play size={32} color="#fff" />, c.fill)}
          {round('Avancer de 10 secondes', 52, () => jump(p.currentTime + 10), small('+10'))}
        </View>
        <View style={{ position: 'absolute', left: 12, right: 12, bottom: (low ? 8 : bottom + 14), borderRadius: 22, backgroundColor: GLASS, paddingHorizontal: 14, paddingTop: 6, paddingBottom: 8 }}>
          <View accessibilityRole="adjustable" accessibilityLabel="Position dans la vidéo" accessibilityValue={{ text: `${clock(Math.floor(now))} / ${clock(Math.floor(long))}` }}
            accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={(e) => jump(p.currentTime + (e.nativeEvent.actionName === 'increment' ? 10 : -10))}
            onLayout={(e) => { width.current = e.nativeEvent.layout.width || 1; }} onStartShouldSetResponder={() => true} onMoveShouldSetResponder={() => true} onResponderTerminationRequest={() => false}
            onResponderGrant={(e) => setDrag(where(e.nativeEvent.locationX))} onResponderMove={(e) => setDrag(where(e.nativeEvent.locationX))}
            onResponderRelease={(e) => { jump(where(e.nativeEvent.locationX)); setDrag(null); }} onResponderTerminate={() => setDrag(null)} style={{ height: 30, justifyContent: 'center' }}>
            <View pointerEvents="none" style={{ height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.28)' }}><View style={{ width: `${part * 100}%`, height: 5, borderRadius: 3, backgroundColor: c.fill }} /></View>
            <View pointerEvents="none" style={{ position: 'absolute', left: `${part * 100}%`, marginLeft: -8, width: 16, height: 16, borderRadius: 8, backgroundColor: '#fff' }} />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Txt style={{ color: '#fff', fontSize: 13, flex: 1 }}>{`${clock(Math.floor(now))} / ${clock(Math.floor(long))}`}</Txt>
            {round('Vitesse de lecture', 38, () => { const r = RATES[(RATES.indexOf(rate) + 1) % RATES.length]!; p.playbackRate = r; setRate(r); }, small(`${String(rate).replace('.', ',')}×`), 'transparent')}
            {round(mute ? 'Remettre le son' : 'Couper le son', 38, () => { p.muted = !mute; setMute(!mute); }, <View><Volume2 size={21} color={mute ? 'rgba(255,255,255,0.45)' : '#fff'} />{mute && <View style={{ position: 'absolute', left: -2, top: 9, width: 25, height: 2, backgroundColor: '#fff', transform: [{ rotate: '45deg' }] }} />}</View>, 'transparent')}
          </View>
        </View>
      </>}
    </View>
  );
}
