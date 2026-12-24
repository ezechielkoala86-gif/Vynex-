import { ArrowLeft, Eye, EyeOff } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path, Rect } from 'react-native-svg';
import { useTheme } from './theme';

export function Txt({ children, style, bold, dim, n }: { children: ReactNode; style?: StyleProp<TextStyle>; bold?: boolean; dim?: boolean; n?: number }) {
  const c = useTheme();
  return <Text numberOfLines={n} style={[{ color: dim ? c.dim : c.text, fontSize: 16, lineHeight: 23, fontFamily: bold ? 'Inter_600SemiBold' : 'Inter_400Regular' }, style]}>{children}</Text>;
}
export const Title = ({ children }: { children: string }) => <Txt bold style={{ fontSize: 28, lineHeight: 34 }}>{children}</Txt>;
export function Logo({ size = 72 }: { size?: number }) {
  const c = useTheme();
  return <Svg width={size} height={size} viewBox="0 0 48 48" accessibilityLabel="Vynex"><Rect x={2} y={2} width={44} height={44} rx={14} fill={c.main} /><Path d="M12 15l11 20L36 13M27 15l-4 9" stroke={c.onMain} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" fill="none" /></Svg>;
}
export function Button({ label, onPress, busy, kind = 'main', disabled, icon, style }: { label: string; onPress: () => void; busy?: boolean; kind?: 'main' | 'soft' | 'link' | 'danger'; disabled?: boolean; icon?: ReactNode; style?: StyleProp<ViewStyle> }) {
  const c = useTheme(), off = busy || disabled, fg = kind === 'main' ? c.onMain : kind === 'danger' ? c.danger : kind === 'link' ? c.main : c.text;
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: !!off, busy: !!busy }} disabled={off} onPress={onPress}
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
