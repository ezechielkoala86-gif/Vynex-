import { ArrowLeft, Check, ChevronRight, Eye, EyeOff, Search, X, type IconType } from './icones';
import { Children, memo, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Animated, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { DIM, usePrefs, useTheme } from './theme';
import { rtl } from './langue';

const glue = (s: string) => s.replace(/ (?=[?!:;»%])/g, '\u00a0').replace(/« /g, '«\u00a0');
/** Ponctuation française : « ? », « ! », « : » et les guillemets restent collés à leur mot, jamais seuls en début de ligne. */
const tidy = (x: ReactNode): ReactNode => (typeof x === 'string' ? glue(x) : !Array.isArray(x) ? x : x.every((y) => typeof y === 'string' || typeof y === 'number') ? glue(x.join('')) : Children.map(x as ReactNode[], (y) => (typeof y === 'string' ? glue(y) : y)));
export function Txt({ children, style, bold, dim, n, fixed }: { fixed?: boolean; children: ReactNode; style?: StyleProp<TextStyle>; bold?: boolean; dim?: boolean; n?: number }) {
  const c = useTheme();
  const f = StyleSheet.flatten(style) as TextStyle | undefined, k = fixed ? 1 : c.size, fs = f?.fontSize ?? 16;
  return <Text numberOfLines={n} maxFontSizeMultiplier={fixed ? 1.1 : 1.3} style={[{ color: dim ? c.dim : c.text, fontFamily: bold ? 'Inter_600SemiBold' : 'Inter_400Regular' }, style, { fontSize: fs * k, lineHeight: (f?.lineHeight ?? Math.round(fs * 1.42)) * k }]}>{tidy(children)}</Text>;
}
export const Title = ({ children }: { children: string }) => <Txt bold style={{ fontSize: 28, lineHeight: 34 }}>{children}</Txt>;
/** Le V de Vynex : deux rubans bleus. Une seule couleur quand il doit rester discret. */
export function Logo({ size = 72, color }: { size?: number; color?: string }) {
  const id = useId().replace(/\W/g, ''), a = `a${id}`, b = `b${id}`;
  return <Svg width={size} height={size} viewBox="5 5 38 38" accessibilityLabel="Vynex">
    {!color && <Defs><LinearGradient id={a} x1="9" y1="9" x2="25" y2="38" gradientUnits="userSpaceOnUse"><Stop offset="0" stopColor="#7FDBFF" /><Stop offset="1" stopColor="#1F6BFF" /></LinearGradient><LinearGradient id={b} x1="39" y1="9" x2="23" y2="38" gradientUnits="userSpaceOnUse"><Stop offset="0" stopColor="#3D86FF" /><Stop offset="1" stopColor="#0A3CD0" /></LinearGradient></Defs>}
    <Path d="M37.6 12.6L24 35.4" stroke={color ?? `url(#${b})`} strokeWidth={8.6} strokeLinecap="round" fill="none" /><Path d="M10.4 12.6L24 35.4" stroke={color ?? `url(#${a})`} strokeWidth={8.6} strokeLinecap="round" fill="none" />
  </Svg>;
}
/** Fond des discussions : de petits V très discrets. Des carreaux tout prêts, posés une fois : le clavier peut s'ouvrir sans que rien ne soit redessiné. */
export const Motif = memo(function Motif({ dark }: { dark: boolean }) {
  const { width, height } = useWindowDimensions(), n = Math.ceil(width / TILE), src = dark ? require('../../assets/motif_sombre.png') : require('../../assets/motif_clair.png');
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}>{Array.from({ length: n * Math.ceil(height / TILE) }, (_, i) => <Image key={i} source={src} fadeDuration={0} style={{ position: 'absolute', left: (i % n) * TILE, top: Math.floor(i / n) * TILE, width: TILE, height: TILE }} />)}</View>;
});
const TILE = 252;
/** En-tête des onglets : le V et « Vynex » sur le premier, le nom de la page sur les autres, puis les actions à droite. */
export const Brand = ({ children, title }: { children?: ReactNode; title?: string }) => <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9, paddingLeft: DIM.side, paddingRight: 8, minHeight: 62 }}>{!title && <Logo size={32} />}<Txt bold n={1} style={{ fontSize: 24, lineHeight: 31, flex: 1 }}>{title ?? 'Vynex'}</Txt>{children}</View>;
/** Pastille de nouveautés. */
export const Count = ({ n, dim }: { n: number; dim?: boolean }) => { const c = useTheme(); return n > 0 ? <View style={{ minWidth: 21, height: 21, borderRadius: 11, paddingHorizontal: 6, backgroundColor: dim ? c.dim : c.fill, alignItems: 'center', justifyContent: 'center' }}><Txt fixed bold style={{ fontSize: 12, lineHeight: 15, color: c.onMain }}>{n > 99 ? '99+' : String(n)}</Txt></View> : null; };
/** Icône d'en-tête avec sa pastille. */
export const IcoCount = ({ n, ...p }: { n: number } & Parameters<typeof Ico>[0]) => { const c = useTheme(); return <View><Ico {...p} label={n ? `${p.label}, ${n} nouveauté${n > 1 ? 's' : ''}` : p.label} />{n > 0 && <View pointerEvents="none" style={{ position: 'absolute', right: 5, top: 5, minWidth: 17, height: 17, borderRadius: 9, paddingHorizontal: 4, backgroundColor: c.fill, borderWidth: 1.5, borderColor: c.bg, alignItems: 'center', justifyContent: 'center' }}><Txt fixed bold style={{ fontSize: 10, lineHeight: 12, color: c.onMain }}>{n > 9 ? '9+' : String(n)}</Txt></View>}</View>; };
/** Bouton principal d'une page, toujours sous le pouce. */
export function Fab({ icon: I, label, on }: { icon: IconType; label: string; on: () => void }) {
  const c = useTheme();
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={on} style={({ pressed }) => ({ position: 'absolute', right: 16, bottom: 16, width: 58, height: 58, borderRadius: 20, backgroundColor: c.fill, alignItems: 'center', justifyContent: 'center', transform: [{ scale: pressed ? 0.93 : 1 }], elevation: 6, shadowColor: '#0B3FD1', shadowOpacity: 0.35, shadowRadius: 12, shadowOffset: { width: 0, height: 6 } })}><I size={25} color={c.onMain} strokeWidth={2} /></Pressable>;
}
/** Deux ou trois vues d'une même page. */
export function Segment<V extends string>({ options, value, on }: { options: [V, string][]; value: V; on: (v: V) => void }) {
  const c = useTheme();
  return <View style={{ flexDirection: 'row', marginHorizontal: DIM.side, padding: 4, borderRadius: DIM.radius, backgroundColor: c.bg2 }}>{options.map(([v, t]) => { const a = v === value; return <Pressable key={v} accessibilityRole="tab" accessibilityLabel={t} accessibilityState={{ selected: a }} onPress={() => on(v)} style={{ flex: 1, minHeight: 42, paddingHorizontal: 6, borderRadius: DIM.radius - 4, alignItems: 'center', justifyContent: 'center', backgroundColor: a ? c.fill : 'transparent' }}><Txt bold n={1} style={{ fontSize: 15, color: a ? c.onMain : c.dim }}>{t}</Txt></Pressable>; })}</View>;
}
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
      style={({ pressed }) => [{ minHeight: DIM.button, borderRadius: DIM.radius, paddingHorizontal: 16, flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: kind === 'main' ? c.fill : kind === 'link' || kind === 'line' ? 'transparent' : c.bg2, borderWidth: kind === 'line' ? 1.5 : 0, borderColor: c.main, opacity: disabled ? 0.45 : pressed ? 0.8 : 1 }, style]}>
      {busy ? <ActivityIndicator color={fg} /> : <>{icon}<Txt bold style={{ color: fg }}>{label}</Txt></>}
    </Pressable>
  );
}
export function Field({ label, error, hint, secure, icon: L, ...p }: TextInputProps & { icon?: IconType; label: string; error?: string; hint?: string; secure?: boolean }) {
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
export function Ico({ icon: I, label, on, color, size = 46, bg, off }: { icon: IconType; label: string; on: () => void; color?: string; size?: number; bg?: string; off?: boolean }) {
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
export function Item({ icon: I, label, sub, on, right, danger, off, picked }: { icon?: IconType; label: string; sub?: string; on?: () => void; right?: ReactNode; danger?: boolean; off?: boolean; picked?: boolean }) {
  const c = useTheme(), box = { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 54, paddingHorizontal: 14, paddingVertical: 9 } as const;
  const inside = (
    <>
      {I && <View style={{ width: 36, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: `${danger ? c.danger : c.main}1F` }}><I size={19} color={danger ? c.danger : c.main} strokeWidth={1.9} /></View>}
      <View style={{ flex: 1 }}><Txt style={danger ? { color: c.danger } : undefined}>{label}</Txt>{!!sub && <Txt dim style={{ fontSize: 14 }}>{sub}</Txt>}</View>
      {right ?? (picked ? <Check size={20} color={c.main} /> : on && !off && picked === undefined && !danger ? <ChevronRight size={19} color={c.dim} /> : null)}
    </>
  );
  // Sans action, c'est une simple ligne : un lecteur d'écran ne doit pas annoncer un bouton mort
  if (!on) return <View style={[box, off && { opacity: 0.6 }]}>{inside}</View>;
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled: !!off, selected: picked }} disabled={off} onPress={on} style={({ pressed }) => [box, { opacity: off || pressed ? 0.6 : 1 }]}>{inside}</Pressable>;
}
/** Interrupteur identique sur tous les téléphones. */
function Knob({ label, value, on, off }: { label: string; value: boolean; on: (v: boolean) => void; off?: boolean }) {
  const c = useTheme(), motion = usePrefs((s) => s.motion), x = useRef(new Animated.Value(value ? 1 : 0)).current;
  useEffect(() => { Animated.timing(x, { toValue: value ? 1 : 0, duration: motion ? 160 : 0, useNativeDriver: false }).start(); }, [value]);
  return <Pressable accessibilityRole="switch" accessibilityLabel={label} accessibilityState={{ checked: value, disabled: !!off }} disabled={off} onPress={() => on(!value)} hitSlop={10}>
    <Animated.View style={{ width: 48, height: 28, borderRadius: 14, justifyContent: 'center', backgroundColor: x.interpolate({ inputRange: [0, 1], outputRange: [c.isDark ? '#2B3C64' : '#C2CEE4', c.fill] }) }}><Animated.View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: '#fff', transform: [{ translateX: x.interpolate({ inputRange: [0, 1], outputRange: rtl ? [-3, -23] : [3, 23] }) }] }} /></Animated.View>
  </Pressable>;
}
export function Toggle({ label, sub, value, on, off }: { label: string; sub?: string; value: boolean; on: (v: boolean) => void; off?: boolean }) {
  const c = useTheme();
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 54, paddingHorizontal: 14, paddingVertical: 9, opacity: off ? 0.6 : 1 }}><View style={{ flex: 1 }}><Txt>{label}</Txt>{!!sub && <Txt dim style={{ fontSize: 14 }}>{sub}</Txt>}</View><Knob label={label} value={value} on={on} off={off} /></View>;
}
export function Chips<V extends string>({ options, value, on }: { options: [V, string][]; value: V; on: (v: V) => void }) {
  const c = useTheme();
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: DIM.side, paddingVertical: 6 }}>{options.map(([v, t]) => <Pressable key={v} accessibilityRole="tab" accessibilityState={{ selected: v === value }} onPress={() => on(v)} style={{ minHeight: 38, borderRadius: 19, paddingHorizontal: 15, justifyContent: 'center', backgroundColor: v === value ? c.fill : c.bg2 }}><Txt bold style={{ fontSize: 15, color: v === value ? c.onMain : c.dim }}>{t}</Txt></Pressable>)}</ScrollView>;
}
export function SearchBar({ value, on, placeholder }: { value: string; on: (v: string) => void; placeholder: string }) {
  const c = useTheme();
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: c.field, borderRadius: DIM.radius, paddingLeft: 14, marginHorizontal: DIM.side, minHeight: 46 }}><Search size={20} strokeWidth={1.8} color={c.dim} /><TextInput accessibilityLabel={placeholder} value={value} onChangeText={on} placeholder={placeholder} placeholderTextColor={c.dim} autoCapitalize="none" autoCorrect={false} style={{ flex: 1, minWidth: 0, minHeight: 46, color: c.text, fontSize: 16 * c.size, fontFamily: 'Inter_400Regular' }} />{!!value && <Ico icon={X} label="Effacer la recherche" on={() => on('')} size={40} color={c.dim} />}</View>;
}
type Q = { isPending: boolean; isError: boolean; refetch: () => unknown };
/** Aucune roue à l'écran : la page est là, son contenu s'ajoute. Si le réseau traîne, on le dit. */
export function Calm({ light }: { light?: boolean }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => { const t = setTimeout(() => setSlow(true), 4000); return () => clearTimeout(t); }, []);
  return slow ? <Txt dim style={{ textAlign: 'center', padding: 24, fontSize: 14, ...(light && { color: '#fff' }) }}>Connexion lente. Vynex continue d'essayer…</Txt> : null;
}
/** Attente, erreur ou écran sans données : jamais une page vide. */
export function Empty({ q, title, text, action, icon: I }: { icon?: IconType; q?: Q; title: string; text?: string; action?: { label: string; on: () => void } }) {
  const c = useTheme();
  if (q?.isPending) return <Calm />;
  if (q?.isError) return <View style={{ padding: 24, gap: 12 }}><Txt>Impossible d'afficher cette page. Vérifiez votre connexion.</Txt><Button label="Réessayer" kind="soft" onPress={() => void q.refetch()} /></View>;
  return <View style={{ padding: 28, gap: 8, alignItems: 'center' }}>{I && <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: c.bg2, alignItems: 'center', justifyContent: 'center', marginTop: 16, marginBottom: 8 }}><I size={30} color={c.main} strokeWidth={1.6} /></View>}<Txt bold style={{ fontSize: 18, textAlign: 'center' }}>{title}</Txt>{!!text && <Txt dim style={{ textAlign: 'center' }}>{text}</Txt>}{action && <Button label={action.label} onPress={action.on} style={{ marginTop: 10, minWidth: 190, maxWidth: 230 }} />}</View>;
}
