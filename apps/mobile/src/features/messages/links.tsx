import { useRef, type ReactNode } from 'react';
import { Animated, Linking, Text, View, type GestureResponderEvent } from 'react-native';
import { toast } from '../../core/dialog';

/** Une adresse web dans un message, sans la ponctuation qui la suit. */
export const LINK = /(?:https?:\/\/|www\.)[^\s<>()]*[^\s<>().,;:!?'"»]/g;
/** Le texte d'un message, ses adresses à toucher. L'appui long ouvre toujours les actions du message. */
export function linked(text: string, color: string, hold: () => void, tags = ''): ReactNode {
  const names = tags && text.includes('@') ? tags.split('\n').filter((n) => text.includes(`@${n}`)).sort((a, b) => b.length - a.length) : [];
  if (names.length) { // les personnes mentionnées ressortent en gras
    const at = new RegExp(`(@(?:${names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')}))`);
    return text.split(at).map((part, i) => (i % 2 ? <Text key={i} style={{ color, fontWeight: '700' }}>{part}</Text> : <Text key={i}>{linked(part, color, hold)}</Text>));
  }
  LINK.lastIndex = 0; if (!LINK.test(text)) return text;
  LINK.lastIndex = 0; const out: ReactNode[] = []; let at = 0;
  for (const m of text.matchAll(LINK)) {
    const url = m[0]; if (m.index > at) out.push(text.slice(at, m.index)); at = m.index + url.length;
    out.push(<Text key={m.index} accessibilityRole="link" suppressHighlighting onLongPress={hold} onPress={() => void Linking.openURL(url.startsWith('http') ? url : `https://${url}`).catch(() => toast('Ce lien ne peut pas s\'ouvrir.'))} style={{ color, textDecorationLine: 'underline' }}>{url}</Text>);
  }
  if (at < text.length) out.push(text.slice(at));
  return out;
}
/** Glisser un message vers la droite pour y répondre. Un geste vertical fait toujours défiler la discussion. */
export function Swipe({ on, children }: { on: () => void; children: ReactNode }) {
  const x = useRef(new Animated.Value(0)).current, from = useRef({ x: 0, y: 0 });
  const back = () => Animated.spring(x, { toValue: 0, useNativeDriver: true, bounciness: 0 }).start();
  const dx = (e: GestureResponderEvent) => e.nativeEvent.pageX - from.current.x;
  return <View onStartShouldSetResponderCapture={(e) => { from.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY }; return false; }}
    onMoveShouldSetResponderCapture={(e) => dx(e) > 16 && Math.abs(e.nativeEvent.pageY - from.current.y) < dx(e) / 2}
    onResponderTerminationRequest={() => false} onResponderMove={(e) => x.setValue(Math.max(0, Math.min(72, dx(e))))}
    onResponderRelease={(e) => { if (dx(e) > 56) on(); back(); }} onResponderTerminate={back}>
    <Animated.View style={{ transform: [{ translateX: x }] }}>{children}</Animated.View>
  </View>;
}
