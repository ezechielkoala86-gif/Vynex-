import { ArrowLeft, Check, ChevronRight, Eye, EyeOff, Search, X, type LucideIcon } from 'lucide-react-native';
import { useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path, Rect } from 'react-native-svg';
import { useTheme } from './theme';

export function Txt({ children, style, bold, dim, n }: { children: ReactNode; style?: StyleProp<TextStyle>; bold?: boolean; dim?: boolean; n?: number }) {
  const c = useTheme();
  const f = StyleSheet.flatten(style) as TextStyle | undefined, k = c.size, fs = f?.fontSize ?? 16;
  return <Text numberOfLines={n} style={[{ color: dim ? c.dim : c.text, fontFamily: bold ? 'Inter_600SemiBold' : 'Inter_400Regular' }, style, { fontSize: fs * k, lineHeight: (f?.lineHeight ?? Math.round(fs * 1.42)) * k }]}>{children}</Text>;
}
export const Title = ({ children }: { children: string }) => <Txt bold style={{ fontSize: 28, lineHeight: 34 }}>{children}</Txt>;
export function Logo({ size = 72 }: { size?: number }) {
  const c = useTheme();
  return <Svg width={size} height={size} viewBox="0 0 48 48" accessibilityLabel="Vynex"><Rect x={2} y={2} width={44} height={44} rx={14} fill={c.main} /><Path d="M12 15l11 20L36 13M27 15l-4 9" stroke={c.onMain} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" fill="none" /></Svg>;
}
export function Button({ label, onPress, busy, kind = 'main', disabled, icon, style }: { label: string; onPress: () => void; busy?: boolean; kind?: 'main' | 'soft' | 'link' | 'danger'; disabled?: boolean; icon?: ReactNode; style?: StyleProp<ViewStyle> }) {
  const c = useTheme(), off = busy || disabled, fg = kind === 'main' ? c.onMain : kind === 'danger' ? c.danger : kind === 'link' ? c.main : c.text;
  // Un double appui ne doit jamais envoyer ou créer deux fois
  const last = useRef(0), press = () => { const t = Date.now(); if (t - last.current < 1000) return; last.current = t; onPress(); };
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: !!off, busy: !!busy }} disabled={off} onPress={press}
      style={({ pressed }) => [{ minHeight: 52, borderRadius: 18, paddingHorizontal: 18, flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: kind === 'main' ? c.main : kind === 'link' ? 'transparent' : c.bg2, opacity: disabled ? 0.45 : pressed ? 0.8 : 1 }, style]}>
      {busy ? <ActivityIndicator color={fg} /> : <>{icon}<Txt bold style={{ color: fg }}>{label}</Txt></>}
    </Pressable>
  );
}
export function Field({ label, error, hint, secure, ...p }: TextInputProps & { label: string; error?: string; hint?: string; secure?: boolean }) {
  const c = useTheme(), [focus, setFocus] = useState(false), [show, setShow] = useState(false), I = show ? EyeOff : Eye;
  return (
    <View style={{ gap: 6 }}>
      <Txt dim style={{ fontSize: 14 }}>{label}</Txt>
      <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: c.bg2, borderRadius: 16, borderWidth: 1.5, borderColor: error ? c.danger : focus ? c.main : 'transparent' }}>
        <TextInput {...p} accessibilityLabel={label} secureTextEntry={secure && !show} placeholderTextColor={c.dim} onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}
          style={{ flex: 1, minHeight: 52, paddingHorizontal: 16, paddingVertical: 13, fontSize: 16, color: c.text, fontFamily: 'Inter_400Regular' }} />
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
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, padding: 22, gap: 16, width: '100%', maxWidth: 520, alignSelf: 'center', justifyContent: center ? 'center' : 'flex-start' }}>
          {onBack && <Pressable accessibilityRole="button" accessibilityLabel="Retour" onPress={onBack} style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: c.bg2, alignItems: 'center', justifyContent: 'center' }}><ArrowLeft size={22} color={c.main} /></Pressable>}
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/* ── Éléments communs à tous les écrans ── */
export function Ico({ icon: I, label, on, color, size = 46, bg, off }: { icon: LucideIcon; label: string; on: () => void; color?: string; size?: number; bg?: string; off?: boolean }) {
  const c = useTheme();
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!off }} disabled={off} onPress={on} hitSlop={3} style={({ pressed }) => ({ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: bg ?? c.bg2, opacity: off ? 0.4 : pressed ? 0.65 : 1 })}><I size={Math.round(size * 0.45)} color={color ?? c.main} strokeWidth={2} /></Pressable>;
}
export function Screen({ title, sub, onBack, right, children, scroll, pad = true }: { title: string; sub?: string; onBack?: () => void; right?: ReactNode; children: ReactNode; scroll?: boolean; pad?: boolean }) {
  const c = useTheme();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10, minHeight: 66 }}>
        {onBack && <Ico icon={ArrowLeft} label="Retour" on={onBack} />}<View style={{ flex: 1 }}><Txt bold n={1} style={{ fontSize: 21, lineHeight: 27 }}>{title}</Txt>{!!sub && <Txt dim n={1} style={{ fontSize: 14 }}>{sub}</Txt>}</View>{right}
      </View>
      {scroll ? <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: pad ? 18 : 0, paddingTop: 6, paddingBottom: 40, gap: 14, width: '100%', maxWidth: 620, alignSelf: 'center' }}>{children}</ScrollView></KeyboardAvoidingView> : children}
    </SafeAreaView>
  );
}
export const Card = ({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) => { const c = useTheme(); return <View style={[{ backgroundColor: c.bg2, borderRadius: 20, overflow: 'hidden' }, style]}>{children}</View>; };
export const Head = ({ children }: { children: string }) => <Txt dim bold style={{ fontSize: 14, marginTop: 8, marginHorizontal: 4 }}>{children}</Txt>;
/** Ligne de menu : ouvre quelque chose, coche une option, ou explique pourquoi c'est indisponible. */
export function Item({ icon: I, label, sub, on, right, danger, off, picked }: { icon?: LucideIcon; label: string; sub?: string; on?: () => void; right?: ReactNode; danger?: boolean; off?: boolean; picked?: boolean }) {
  const c = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: off || !on, selected: picked }} disabled={off || !on} onPress={on} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 58, paddingHorizontal: 16, paddingVertical: 10, opacity: off ? 0.6 : pressed ? 0.6 : 1 })}>
      {I && <I size={21} color={danger ? c.danger : c.main} strokeWidth={2} />}
      <View style={{ flex: 1 }}><Txt style={danger ? { color: c.danger } : undefined}>{label}</Txt>{!!sub && <Txt dim style={{ fontSize: 14 }}>{sub}</Txt>}</View>
      {right ?? (picked ? <Check size={20} color={c.main} /> : on && !off && picked === undefined && !danger ? <ChevronRight size={19} color={c.dim} /> : null)}
    </Pressable>
  );
}
export function Toggle({ label, sub, value, on, off }: { label: string; sub?: string; value: boolean; on: (v: boolean) => void; off?: boolean }) {
  const c = useTheme();
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 58, paddingHorizontal: 16, paddingVertical: 10, opacity: off ? 0.6 : 1 }}><View style={{ flex: 1 }}><Txt>{label}</Txt>{!!sub && <Txt dim style={{ fontSize: 14 }}>{sub}</Txt>}</View><Switch accessibilityLabel={label} value={value} disabled={off} onValueChange={on} trackColor={{ true: c.main, false: c.isDark ? '#4A4B58' : '#C9CAD4' }} thumbColor="#fff" /></View>;
}
export function Chips<V extends string>({ options, value, on }: { options: [V, string][]; value: V; on: (v: V) => void }) {
  const c = useTheme();
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 18, paddingVertical: 6 }}>{options.map(([v, t]) => <Pressable key={v} accessibilityRole="tab" accessibilityState={{ selected: v === value }} onPress={() => on(v)} style={{ minHeight: 42, borderRadius: 21, paddingHorizontal: 17, justifyContent: 'center', backgroundColor: v === value ? c.main : c.bg2 }}><Txt bold style={{ fontSize: 15, color: v === value ? c.onMain : c.dim }}>{t}</Txt></Pressable>)}</ScrollView>;
}
export function SearchBar({ value, on, placeholder }: { value: string; on: (v: string) => void; placeholder: string }) {
  const c = useTheme();
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: c.bg2, borderRadius: 18, paddingLeft: 16, marginHorizontal: 18, minHeight: 48 }}><Search size={19} color={c.dim} /><TextInput accessibilityLabel={placeholder} value={value} onChangeText={on} placeholder={placeholder} placeholderTextColor={c.dim} autoCapitalize="none" autoCorrect={false} style={{ flex: 1, minHeight: 48, color: c.text, fontSize: 16 * c.size, fontFamily: 'Inter_400Regular' }} />{!!value && <Ico icon={X} label="Effacer la recherche" on={() => on('')} size={40} color={c.dim} />}</View>;
}
type Q = { isPending: boolean; isError: boolean; refetch: () => unknown };
/** Chargement, erreur ou écran sans données : jamais une page vide. */
export function Empty({ q, title, text, action }: { q?: Q; title: string; text?: string; action?: { label: string; on: () => void } }) {
  if (q?.isPending) return <ActivityIndicator style={{ margin: 36 }} accessibilityLabel="Chargement" />;
  if (q?.isError) return <View style={{ padding: 24, gap: 12 }}><Txt>Chargement impossible. Vérifie ta connexion.</Txt><Button label="Réessayer" kind="soft" onPress={() => void q.refetch()} /></View>;
  return <View style={{ padding: 28, gap: 8, alignItems: 'center' }}><Txt bold style={{ fontSize: 18, textAlign: 'center' }}>{title}</Txt>{!!text && <Txt dim style={{ textAlign: 'center' }}>{text}</Txt>}{action && <Button label={action.label} onPress={action.on} style={{ marginTop: 10, alignSelf: 'stretch' }} />}</View>;
}
