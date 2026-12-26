import { BlurView } from 'expo-blur';
import { Crown, type LucideIcon } from 'lucide-react-native';
import { useEffect, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Pic } from '../../core/pic';
import type { Profile } from '../../core/profiles';
import { useTheme } from '../../core/theme';
import { Logo } from '../../core/ui';

export const C = { bg: '#0B0C11', accent: '#C084FC', red: '#EF4444', green: '#22C55E', dim: '#A1A1AA', line: 'rgba(255,255,255,0.14)' };
const TINTS = [['#e6e4ff', '#4a42d6'], ['#cfe5e1', '#0a665b'], ['#f0ddd0', '#94431a'], ['#d3e0ed', '#1d5389'], ['#f0d3df', '#92154a']];
const DEEP = [['#332F66', '#C9C5FF'], ['#173F3A', '#8FE0D0'], ['#4A2C1B', '#FFC59E'], ['#1D3A57', '#A6D0FA'], ['#4B2036', '#FFB3D1']]; // thème sombre : fonds profonds, lettres claires
export const tint = (id: string, dark?: boolean) => (dark ? DEEP : TINTS)[[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % TINTS.length];
export const clock = (s: number) => {
  const h = Math.floor(s / 3600), m = String(Math.floor((s % 3600) / 60)).padStart(2, '0'), x = String(s % 60).padStart(2, '0');
  return h ? `${h}:${m}:${x}` : `${m}:${x}`;
};
/** Badge des abonnés, à côté du nom. L'état vient de la base. */
export const PlusMark = ({ p, size = 15 }: { p?: Profile; size?: number }) => { const c = useTheme(); return p?.plus ? <View accessibilityLabel="Abonné Vynex Plus" style={{ width: size + 5, height: size + 5, borderRadius: size, backgroundColor: c.main, alignItems: 'center', justifyContent: 'center' }}><Crown size={size - 3} color={c.onMain} strokeWidth={2.4} /></View> : null; };
export const names = (p: Profile[]) => p.map((x) => x.name || 'Contact').join(', ') || 'Appel';

export function T({ style, w = 400, ...p }: { style?: StyleProp<TextStyle>; w?: 400 | 600; children: ReactNode; numberOfLines?: number }) {
  return <Text {...p} style={[{ color: '#fff', fontSize: 16, fontFamily: w === 600 ? 'Inter_600SemiBold' : 'Inter_400Regular' }, style]} />;
}

export function Avatar({ p, size = 128, online }: { p?: Partial<Profile>; size?: number; online?: boolean }) {
  const c = useTheme(), dot = Math.min(20, Math.max(13, size * 0.25));
  if (online) return <View><Avatar p={p} size={size} /><View accessibilityLabel="En ligne" style={{ position: 'absolute', right: size > 90 ? size * 0.07 : 0, bottom: size > 90 ? size * 0.07 : 0, width: dot, height: dot, borderRadius: size, backgroundColor: C.green, borderWidth: 2.5, borderColor: c.bg }} /></View>;
  const [bg, fg] = tint(p?.id ?? '', c.isDark);
  const letters = (p?.name || '?').trim().split(/\s+/).slice(0, 2).map((w) => [...w][0]).join('').toUpperCase();
  const box = { width: size, height: size, borderRadius: size / 2, backgroundColor: bg };
  const plain = <View style={[box, s.center]}><T w={600} style={{ color: fg, fontSize: size * 0.35 }}>{letters}</T></View>;
  return p?.avatar_url ? <Pic uri={p.avatar_url} style={box} label={`Photo de ${p.name}`} instead={plain} /> : plain;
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
      style={({ pressed }) => [s.center, { width: size, height: size, borderRadius: size / 2, backgroundColor: color ?? (active ? '#fff' : 'rgba(255,255,255,0.14)'), transform: [{ scale: pressed ? 0.92 : 1 }] }]}>
      <Icon size={size * 0.43} color={active ? '#17161C' : '#fff'} strokeWidth={1.8} style={turn ? { transform: [{ rotate: '135deg' }] } : undefined} />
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
  return <Animated.View style={[StyleSheet.absoluteFill, { borderRadius: 999, borderWidth: 2, borderColor: C.accent }, st]} />;
}
export const Pulse = ({ children }: { children: ReactNode }) => <View><Ring delay={0} /><Ring delay={1200} />{children}</View>;

/** Fond sombre uniforme, avec le logo en haut. */
export function Backdrop() { const top = useSafeAreaInsets().top; return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: C.bg, alignItems: 'center', paddingTop: top + 22 }]}><Logo size={34} color="#C084FC" /></View>; }

const s = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  glass: { overflow: 'hidden', backgroundColor: 'rgba(38,34,42,0.6)', borderWidth: 1, borderColor: C.line },
});
