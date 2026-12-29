import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { Crown, type IconType } from '../../core/icones';
import { memo, useEffect, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Pic } from '../../core/pic';
import type { Profile } from '../../core/profiles';
import { useTheme } from '../../core/theme';
import { Logo } from '../../core/ui';

export const C = { bg: '#070D1F', accent: '#1F6BFF', red: '#EF4444', green: '#22C55E', dim: '#A9B8D8', line: 'rgba(255,255,255,0.14)' };
const TINTS = [['#dbe7ff', '#1550c8'], ['#cfeae6', '#0a665b'], ['#f3dfd2', '#94431a'], ['#d5e9f7', '#125a86'], ['#e3e0ff', '#4a42d6']];
const DEEP = [['#17357F', '#BCD4FF'], ['#0F4248', '#8FE6DC'], ['#4A2C24', '#FFC59E'], ['#0F4467', '#A6DBFA'], ['#332F6E', '#CBC7FF']]; // thème sombre : fonds profonds, lettres claires
export const tint = (id: string, dark?: boolean) => (dark ? DEEP : TINTS)[[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % TINTS.length];
export const clock = (s: number) => {
  const h = Math.floor(s / 3600), m = String(Math.floor((s % 3600) / 60)).padStart(2, '0'), x = String(s % 60).padStart(2, '0');
  return h ? `${h}:${m}:${x}` : `${m}:${x}`;
};
/** Badge des abonnés, à côté du nom. L'état vient de la base. */
export const PlusMark = ({ p, size = 15 }: { p?: Profile; size?: number }) => { const c = useTheme(); return p?.plus ? <View accessibilityLabel="Abonné Vynex Plus" style={{ width: size + 5, height: size + 5, borderRadius: size, backgroundColor: c.fill, alignItems: 'center', justifyContent: 'center' }}><Crown size={size - 3} color={c.onMain} strokeWidth={2.4} /></View> : null; };
export const names = (p: Profile[]) => p.map((x) => x.name || 'Contact').join(', ') || 'Appel';

export function T({ style, w = 400, ...p }: { style?: StyleProp<TextStyle>; w?: 400 | 600; children: ReactNode; numberOfLines?: number }) {
  return <Text {...p} style={[{ color: '#fff', fontSize: 16, fontFamily: w === 600 ? 'Inter_600SemiBold' : 'Inter_400Regular' }, style]} />;
}

/** Retenu : tant que la personne ne change pas, sa photo n'est pas redessinée avec le reste. */
export const Avatar = memo(Portrait);
function Portrait({ p, size = 128, online }: { p?: Partial<Profile>; size?: number; online?: boolean }): ReactNode {
  const c = useTheme(), dot = Math.min(20, Math.max(13, size * 0.25));
  if (online) return <View><Avatar p={p} size={size} /><View accessibilityLabel="En ligne" style={{ position: 'absolute', right: size > 90 ? size * 0.07 : 0, bottom: size > 90 ? size * 0.07 : 0, width: dot, height: dot, borderRadius: size, backgroundColor: C.green, borderWidth: 2.5, borderColor: c.bg }} /></View>;
  const [bg, fg] = tint(p?.id ?? '', c.isDark);
  const letters = (p?.name || '?').replace(/[\u200e\u200f]/g, '').trim().split(/\s+/).slice(0, 2).map((w) => [...w][0]).join('').toUpperCase();
  const box = { width: size, height: size, borderRadius: size / 2, backgroundColor: bg };
  const plain = <View style={[box, s.center]}><T w={600} style={{ color: fg, fontSize: size * 0.35 }}>{letters}</T></View>;
  return p?.avatar_url ? <Pic uri={p.avatar_url} style={box} label={`Photo de ${p.name}`} instead={plain} /> : plain;
}

/** Verre dépoli. Le fond semi-transparent reste lisible là où le flou n'est pas pris en charge. */
export function Glass({ children, style }: { children?: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[s.glass, style]}><BlurView intensity={40} tint="dark" style={StyleSheet.absoluteFill} />{children}</View>;
}

export function Round({ icon: Icon, label, onPress, active, color, size = 54, turn }: {
  icon: IconType; label: string; onPress: () => void; active?: boolean; color?: string; size?: number; turn?: boolean;
}) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: !!active }} hitSlop={4}
      style={({ pressed }) => [s.center, { width: size, height: size, borderRadius: size / 2, backgroundColor: color ?? (active ? '#fff' : 'rgba(45,116,255,0.5)'), transform: [{ scale: pressed ? 0.92 : 1 }] }]}>
      <Icon size={size * 0.43} color={active ? '#0A1633' : '#fff'} strokeWidth={1.8} style={turn ? { transform: [{ rotate: '135deg' }] } : undefined} />
    </Pressable>
  );
}

function Ring({ delay }: { delay: number }) {
  const v = useSharedValue(0);
  useEffect(() => {
    v.value = withDelay(delay, withRepeat(withTiming(1, { duration: 2400, easing: Easing.out(Easing.quad) }), -1));
    return () => cancelAnimation(v);
  }, [delay, v]);
  const st = useAnimatedStyle(() => ({ opacity: 0.7 * (1 - v.value), transform: [{ scale: 1 + v.value * 0.42 }] }));
  return <Animated.View style={[StyleSheet.absoluteFill, { borderRadius: 999, borderWidth: 2, borderColor: '#4A90FF' }, st]} />;
}
export const Pulse = ({ children }: { children: ReactNode }) => <View><Ring delay={0} /><Ring delay={1200} />{children}</View>;

/** Fond bleu nuit des appels, avec le logo en haut. */
export function Backdrop() { const top = useSafeAreaInsets().top; return <LinearGradient pointerEvents="none" colors={['#12275F', '#0A1430', '#060B1C']} locations={[0, 0.5, 1]} style={[StyleSheet.absoluteFill, { alignItems: 'center', paddingTop: top + 20 }]}><Logo size={36} /></LinearGradient>; }

const s = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  glass: { overflow: 'hidden', backgroundColor: 'rgba(13,22,48,0.6)', borderWidth: 1, borderColor: C.line },
});
