import { ArrowLeft, Check, ChevronRight, Eye, EyeOff, Search, X, type LucideIcon } from 'lucide-react-native';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Animated, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { DIM, usePrefs, useTheme } from './theme';

export function Txt({ children, style, bold, dim, n, fixed }: { fixed?: boolean; children: ReactNode; style?: StyleProp<TextStyle>; bold?: boolean; dim?: boolean; n?: number }) {
  const c = useTheme();
  const f = StyleSheet.flatten(style) as TextStyle | undefined, k = fixed ? 1 : c.size, fs = f?.fontSize ?? 16;
  return <Text numberOfLines={n} maxFontSizeMultiplier={fixed ? 1.1 : 1.3} style={[{ color: dim ? c.dim : c.text, fontFamily: bold ? 'Inter_600SemiBold' : 'Inter_400Regular' }, style, { fontSize: fs * k, lineHeight: (f?.lineHeight ?? Math.round(fs * 1.42)) * k }]}>{children}</Text>;
}
export const Title = ({ children }: { children: string }) => <Txt bold style={{ fontSize: 28, lineHeight: 34 }}>{children}</Txt>;
export function Logo({ size = 72, color }: { size?: number; color?: string }) {
  const c = useTheme();
  return <Svg width={size} height={size} viewBox="6 6 36 36" accessibilityLabel="Vynex"><Path d="M12 12.5L23.4 35.5L36 12.5" stroke={color ?? c.main} strokeWidth={5.6} strokeLinecap="round" strokeLinejoin="round" fill="none" /></Svg>;
}
/** En-tête des onglets : le V, le nom, puis les actions à droite. */
export const Brand = ({ children, title = 'Vynex' }: { children?: ReactNode; title?: string }) => <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: DIM.side, minHeight: 60 }}><Logo size={30} /><Txt bold style={{ fontSize: 23, lineHeight: 30, flex: 1 }}>{title}</Txt>{children}</View>;
/** Onglets : seul l'onglet actif est souligné. */
export function Tabs<V extends string>({ options, value, on }: { options: [V, string][]; value: V; on: (v: V) => void }) {
  const c = useTheme(), many = options.length > 3 || c.size > 1.1, items = options.map(([v, t]) => { const a = v === value; return <Pressable key={v} accessibilityRole="tab" accessibilityLabel={t} accessibilityState={{ selected: a }} onPress={() => on(v)} style={{ flex: many ? undefined : 1, minHeight: 46, paddingHorizontal: many ? 14 : 4, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 2, borderColor: a ? c.main : 'transparent' }}><Txt bold={a} n={1} style={{ fontSize: 15, color: a ? c.main : c.dim }}>{t}</Txt></Pressable>; });
  return many ? <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, borderBottomWidth: 1, borderColor: c.line }} contentContainerStyle={{ paddingHorizontal: 6 }}>{items}</ScrollView> : <View style={{ flexDirection: 'row', marginHorizontal: DIM.side, borderBottomWidth: 1, borderColor: c.line }}>{items}</View>;
}
/** Trait fin entre deux lignes, aligné sur le texte. */
export const Line = ({ inset = 0 }: { inset?: number }) => { const c = useTheme(); return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.line, marginLeft: inset }} />; };
export function Button({ label, onPress, busy, kind = 'main', disabled, icon, style, fast }: { fast?: boolean; label: string; onPress: () => void; busy?: boolean; kind?: 'main' | 'soft' | 'line' | 'link' | 'danger'; disabled?: boolean; icon?: ReactNode; style?: StyleProp<ViewStyle> }) {
  const c = useTheme(), off = busy || disabled, fg = kind === 'main' ? c.onMain : kind === 'danger' ? c.danger : kind === 'link' || kind === 'line' ? c.main : c.text;
  // Un double appui ne doit jamais envoyer ou créer deux fois
  const last = useRef(0), press = () => { const t = Date.now(); if (!fast && t - last.current < 1000) return; last.current = t; onPress(); };
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: !!off, busy: !!busy }} disabled={off} onPress={press}
      style={({ pressed }) => [{ minHeight: DIM.button, borderRadius: DIM.radius, paddingHorizontal: 16, flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: kind === 'main' ? c.main : kind === 'link' || kind === 'line' ? 'transparent' : c.bg2, borderWidth: kind === 'line' ? 1.5 : 0, borderColor: c.main, opacity: disabled ? 0.45 : pressed ? 0.8 : 1 }, style]}>
      {busy ? <ActivityIndicator color={fg} /> : <>{icon}<Txt bold style={{ color: fg }}>{label}</Txt></>}
    </Pressable>
  );
}
export function Field({ label, error, hint, secure, icon: L, ...p }: TextInputProps & { icon?: LucideIcon; label: string; error?: string; hint?: string; secure?: boolean }) {
  const c = useTheme(), [focus, setFocus] = useState(false), [show, setShow] = useState(false), I = show ? EyeOff : Eye;
  return (
    <View style={{ gap: 6 }}>
      {!L && <Txt dim style={{ fontSize: 14 }}>{label}</Txt>}
      <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: c.field, borderRadius: DIM.radius, borderWidth: 1, borderColor: error ? c.danger : focus ? c.main : c.line }}>
        {L && <L size={20} color={focus ? c.main : c.dim} strokeWidth={1.8} style={{ marginLeft: 14 }} />}
        <TextInput placeholder={L ? label : undefined} {...p} accessibilityLabel={label} secureTextEntry={secure && !show} placeholderTextColor={c.dim} onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}
          style={{ flex: 1, minWidth: 0, minHeight: DIM.field - 2, paddingHorizontal: L ? 11 : 14, paddingVertical: 12, fontSize: 16, color: c.text, fontFamily: 'Inter_400Regular' }} />
        {secure && <Pressable accessibilityRole="button" accessibilityLabel={show ? 'Masquer le mot de passe' : 'Afficher le mot de passe'} onPress={() => setShow(!show)} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}><I size={20} color={c.dim} /></Pressable>}
      </View>
      {(error || hint) && <Text accessibilityLiveRegion="polite" style={{ color: error ? c.danger : c.dim, fontSize: 14, fontFamily: 'Inter_400Regular' }}>{error || hint}</Text>}
    </View>
  );
}
export function Page({ children, onBack, center }: { children: ReactNode; onBack?: () => void; center?: boolean }) {
  const c = useTheme();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, padding: DIM.side, gap: 14, width: '100%', maxWidth: 520, alignSelf: 'center', justifyContent: center ? 'center' : 'flex-start' }}>
          {onBack && <Pressable accessibilityRole="button" accessibilityLabel="Retour" onPress={onBack} style={{ width: 46, height: 46, marginLeft: -10, alignItems: 'center', justifyContent: 'center' }}><ArrowLeft size={DIM.icon} color={c.text} strokeWidth={1.8} /></Pressable>}
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/* ── Éléments communs à tous les écrans ── */
export function Ico({ icon: I, label, on, color, size = 46, bg, off }: { icon: LucideIcon; label: string; on: () => void; color?: string; size?: number; bg?: string; off?: boolean }) {
  const c = useTheme();
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!off }} disabled={off} onPress={on} hitSlop={3} style={({ pressed }) => ({ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: bg ?? 'transparent', opacity: off ? 0.4 : pressed ? 0.65 : 1 })}><I size={Math.min(24, Math.max(18, Math.round(size * 0.5)))} color={color ?? c.text} strokeWidth={1.8} /></Pressable>;
}
export function Screen({ title, sub, onBack, right, children, scroll, pad = true }: { title: string; sub?: string; onBack?: () => void; right?: ReactNode; children: ReactNode; scroll?: boolean; pad?: boolean }) {
  const c = useTheme();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingRight: 8, paddingLeft: onBack ? 6 : DIM.side, minHeight: 58, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: c.line }}>
        {onBack && <Ico icon={ArrowLeft} label="Retour" on={onBack} />}<View style={{ flex: 1 }}><Txt bold n={1} style={{ fontSize: 19, lineHeight: 25 }}>{title}</Txt>{!!sub && <Txt dim n={1} style={{ fontSize: 14 }}>{sub}</Txt>}</View>{right}
      </View>
      {scroll ? <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: pad ? DIM.side : 0, paddingTop: 14, paddingBottom: 36, gap: 12, width: '100%', maxWidth: 620, alignSelf: 'center' }}>{children}</ScrollView></KeyboardAvoidingView> : children}
    </SafeAreaView>
  );
}
export const Card = ({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) => { const c = useTheme(); return <View style={[{ backgroundColor: c.bg2, borderRadius: DIM.radius, overflow: 'hidden' }, style]}>{children}</View>; };
export const Head = ({ children }: { children: string }) => <Txt dim bold style={{ fontSize: 14, marginTop: 8, marginHorizontal: 4 }}>{children}</Txt>;
/** Ligne de menu : ouvre quelque chose, coche une option, ou explique pourquoi c'est indisponible. */
export function Item({ icon: I, label, sub, on, right, danger, off, picked }: { icon?: LucideIcon; label: string; sub?: string; on?: () => void; right?: ReactNode; danger?: boolean; off?: boolean; picked?: boolean }) {
  const c = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: off || !on, selected: picked }} disabled={off || !on} onPress={on} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 54, paddingHorizontal: 14, paddingVertical: 9, opacity: off ? 0.6 : pressed ? 0.6 : 1 })}>
      {I && <I size={22} color={danger ? c.danger : c.main} strokeWidth={1.8} />}
      <View style={{ flex: 1 }}><Txt style={danger ? { color: c.danger } : undefined}>{label}</Txt>{!!sub && <Txt dim style={{ fontSize: 14 }}>{sub}</Txt>}</View>
      {right ?? (picked ? <Check size={20} color={c.main} /> : on && !off && picked === undefined && !danger ? <ChevronRight size={19} color={c.dim} /> : null)}
    </Pressable>
  );
}
/** Interrupteur identique sur tous les téléphones. */
function Knob({ label, value, on, off }: { label: string; value: boolean; on: (v: boolean) => void; off?: boolean }) {
  const c = useTheme(), motion = usePrefs((s) => s.motion), x = useRef(new Animated.Value(value ? 1 : 0)).current;
  useEffect(() => { Animated.timing(x, { toValue: value ? 1 : 0, duration: motion ? 160 : 0, useNativeDriver: false }).start(); }, [value]);
  return <Pressable accessibilityRole="switch" accessibilityLabel={label} accessibilityState={{ checked: value, disabled: !!off }} disabled={off} onPress={() => on(!value)} hitSlop={10}>
    <Animated.View style={{ width: 48, height: 28, borderRadius: 14, justifyContent: 'center', backgroundColor: x.interpolate({ inputRange: [0, 1], outputRange: [c.isDark ? '#3A3B46' : '#C9CAD4', c.main] }) }}><Animated.View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: '#fff', transform: [{ translateX: x.interpolate({ inputRange: [0, 1], outputRange: [3, 23] }) }] }} /></Animated.View>
  </Pressable>;
}
export function Toggle({ label, sub, value, on, off }: { label: string; sub?: string; value: boolean; on: (v: boolean) => void; off?: boolean }) {
  const c = useTheme();
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 54, paddingHorizontal: 14, paddingVertical: 9, opacity: off ? 0.6 : 1 }}><View style={{ flex: 1 }}><Txt>{label}</Txt>{!!sub && <Txt dim style={{ fontSize: 14 }}>{sub}</Txt>}</View><Knob label={label} value={value} on={on} off={off} /></View>;
}
export function Chips<V extends string>({ options, value, on }: { options: [V, string][]; value: V; on: (v: V) => void }) {
  const c = useTheme();
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: DIM.side, paddingVertical: 6 }}>{options.map(([v, t]) => <Pressable key={v} accessibilityRole="tab" accessibilityState={{ selected: v === value }} onPress={() => on(v)} style={{ minHeight: 40, borderRadius: DIM.radius, paddingHorizontal: 15, justifyContent: 'center', backgroundColor: v === value ? c.main : c.bg2 }}><Txt bold style={{ fontSize: 15, color: v === value ? c.onMain : c.dim }}>{t}</Txt></Pressable>)}</ScrollView>;
}
export function SearchBar({ value, on, placeholder }: { value: string; on: (v: string) => void; placeholder: string }) {
  const c = useTheme();
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: c.field, borderRadius: DIM.radius, paddingLeft: 14, marginHorizontal: DIM.side, minHeight: 46 }}><Search size={20} strokeWidth={1.8} color={c.dim} /><TextInput accessibilityLabel={placeholder} value={value} onChangeText={on} placeholder={placeholder} placeholderTextColor={c.dim} autoCapitalize="none" autoCorrect={false} style={{ flex: 1, minWidth: 0, minHeight: 46, color: c.text, fontSize: 16 * c.size, fontFamily: 'Inter_400Regular' }} />{!!value && <Ico icon={X} label="Effacer la recherche" on={() => on('')} size={40} color={c.dim} />}</View>;
}
type Q = { isPending: boolean; isError: boolean; refetch: () => unknown };
/** Silhouette d'une liste pendant le premier chargement. */
function Bones() {
  const c = useTheme(), motion = usePrefs((s) => s.motion), o = useRef(new Animated.Value(0.55)).current;
  useEffect(() => { if (!motion) return; const a = Animated.loop(Animated.sequence([1, 0.55].map((toValue) => Animated.timing(o, { toValue, duration: 700, useNativeDriver: Platform.OS !== 'web' })))); a.start(); return () => a.stop(); }, [motion]);
  return <Animated.View accessibilityLabel="Chargement" style={{ opacity: o }}>{[150, 110, 170, 130, 95, 140].map((w, i) => <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 13, paddingHorizontal: DIM.side, minHeight: 72 }}><View style={{ width: DIM.avatar, height: DIM.avatar, borderRadius: DIM.avatar / 2, backgroundColor: c.bg2 }} /><View style={{ gap: 9 }}><View style={{ width: w, height: 13, borderRadius: 7, backgroundColor: c.field }} /><View style={{ width: w * 0.7 + 60, height: 11, borderRadius: 6, backgroundColor: c.bg2 }} /></View></View>)}</Animated.View>;
}
/** Chargement, erreur ou écran sans données : jamais une page vide. « rows » : silhouette de liste au lieu de la roue. */
export function Empty({ q, title, text, action, icon: I, rows }: { icon?: LucideIcon; rows?: boolean; q?: Q; title: string; text?: string; action?: { label: string; on: () => void } }) {
  const c = useTheme();
  if (q?.isPending) return rows ? <Bones /> : <ActivityIndicator style={{ margin: 36 }} accessibilityLabel="Chargement" />;
  if (q?.isError) return <View style={{ padding: 24, gap: 12 }}><Txt>Chargement impossible. Vérifiez votre connexion.</Txt><Button label="Réessayer" kind="soft" onPress={() => void q.refetch()} /></View>;
  return <View style={{ padding: 28, gap: 8, alignItems: 'center' }}>{I && <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: c.bg2, alignItems: 'center', justifyContent: 'center', marginTop: 16, marginBottom: 8 }}><I size={30} color={c.main} strokeWidth={1.6} /></View>}<Txt bold style={{ fontSize: 18, textAlign: 'center' }}>{title}</Txt>{!!text && <Txt dim style={{ textAlign: 'center' }}>{text}</Txt>}{action && <Button label={action.label} onPress={action.on} style={{ marginTop: 10, alignSelf: 'stretch' }} />}</View>;
}
