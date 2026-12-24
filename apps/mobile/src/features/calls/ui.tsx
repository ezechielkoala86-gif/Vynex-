import { BlurView } from 'expo-blur';
import type { LucideIcon } from 'lucide-react-native';
import { useEffect, type ReactNode } from 'react';
import { Image, Pressable, StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withTiming } from 'react-native-reanimated';
import type { Profile } from '../../core/profiles';

export const C = { bg: '#14131a', accent: '#5850e6', red: '#f23d4d', green: '#1fae6d', dim: 'rgba(255,255,255,0.78)', line: 'rgba(255,255,255,0.14)' };
const TINTS = [['#e6e4ff', '#4a42d6'], ['#cfe5e1', '#0a665b'], ['#f0ddd0', '#94431a'], ['#d3e0ed', '#1d5389'], ['#f0d3df', '#92154a']];
export const tint = (id: string) => TINTS[[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % TINTS.length];
export const clock = (s: number) => {
  const h = Math.floor(s / 3600), m = String(Math.floor((s % 3600) / 60)).padStart(2, '0'), x = String(s % 60).padStart(2, '0');
  return h ? `${h}:${m}:${x}` : `${m}:${x}`;
};
export const names = (p: Profile[]) => p.map((x) => x.name || 'Contact').join(', ') || 'Appel';

export function T({ style, w = 400, ...p }: { style?: StyleProp<TextStyle>; w?: 400 | 600; children: ReactNode; numberOfLines?: number }) {
  return <Text {...p} style={[{ color: '#fff', fontSize: 16, fontFamily: w === 600 ? 'Inter_600SemiBold' : 'Inter_400Regular' }, style]} />;
}

export function Avatar({ p, size = 128, online }: { p?: Partial<Profile>; size?: number; online?: boolean }) {
  if (online) return <View><Avatar p={p} size={size} /><View accessibilityLabel="En ligne" style={{ position: 'absolute', right: 0, bottom: 0, width: Math.max(12, size * 0.25), height: Math.max(12, size * 0.25), borderRadius: size, backgroundColor: C.green, borderWidth: 2, borderColor: '#fff' }} /></View>;
  const [bg, fg] = tint(p?.id ?? '');
  const letters = (p?.name || '?').trim().split(/\s+/).slice(0, 2).map((w) => [...w][0]).join('').toUpperCase();
  const box = { width: size, height: size, borderRadius: size / 2, backgroundColor: bg };
  if (p?.avatar_url) return <Image source={{ uri: p.avatar_url }} style={box} accessibilityLabel={`Photo de ${p.name}`} />;
  return <View style={[box, s.center]}><T w={600} style={{ color: fg, fontSize: size * 0.35 }}>{letters}</T></View>;
}

/** Verre dépoli. Le fond semi-transparent reste lisible là où le flou n'est pas pris en charge. */
export function Glass({ children, style }: { children?: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[s.glass, style]}><BlurView intensity={40} tint="dark" style={StyleSheet.absoluteFill} />{children}</View>;
}

export function Round({ icon: Icon, label, onPress, active, color, size = 54, turn }: {
  icon: LucideIcon; label: string; onPress: () => void; active?: boolean; color?: string; size?: number; turn?: boolean;
}) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: !!active }} hitSlop={4}
      style={({ pressed }) => [s.center, { width: size, height: size, borderRadius: size / 2, backgroundColor: color ?? (active ? '#fff' : 'rgba(255,255,255,0.17)'), transform: [{ scale: pressed ? 0.92 : 1 }] }]}>
      <Icon size={size * 0.43} color={active ? '#1b1a22' : '#fff'} strokeWidth={2} style={turn ? { transform: [{ rotate: '135deg' }] } : undefined} />
    </Pressable>
  );
}

function Ring({ delay }: { delay: number }) {
  const v = useSharedValue(0);
  useEffect(() => {
    v.value = withDelay(delay, withRepeat(withTiming(1, { duration: 2400, easing: Easing.out(Easing.quad) }), -1));
    return () => cancelAnimation(v);
  }, [delay, v]);
  const st = useAnimatedStyle(() => ({ opacity: 0.7 * (1 - v.value), transform: [{ scale: 1 + v.value * 0.9 }] }));
  return <Animated.View style={[StyleSheet.absoluteFill, { borderRadius: 999, borderWidth: 2, borderColor: '#fff' }, st]} />;
}
export const Pulse = ({ children }: { children: ReactNode }) => <View><Ring delay={0} /><Ring delay={1200} />{children}</View>;

/** Fond flouté fait avec la photo ou la couleur du contact. */
export function Backdrop({ p }: { p?: Partial<Profile> }) {
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: tint(p?.id ?? '')[1] }]}>
      {p?.avatar_url ? <Image source={{ uri: p.avatar_url }} blurRadius={30} style={StyleSheet.absoluteFill} /> : null}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(16,14,22,0.62)' }]} />
    </View>
  );
}

const s = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  glass: { overflow: 'hidden', backgroundColor: 'rgba(38,34,42,0.6)', borderWidth: 1, borderColor: C.line },
});
