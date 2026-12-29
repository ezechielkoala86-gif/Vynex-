import { createNativeStackNavigator, type NativeStackScreenProps } from '@react-navigation/native-stack';
import { LinearGradient } from 'expo-linear-gradient';
import { KeyRound, Languages, Megaphone, MessagesSquare, Pencil, Sparkles, type IconType } from '../../core/icones';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { attempt, confirm, sheet, toast } from '../../core/dialog';
import { LangList } from '../../core/LangList';
import { LANGUES, langue, setLangue } from '../../core/langue';
import { configured, supabase } from '../../core/supabase';
import { usePrefs, useTheme } from '../../core/theme';
import { Button, Field, Logo, Page, Txt } from '../../core/ui';
import { Legal } from '../legal/Legal';
import type { Cle } from '../legal/textes';
import { useAuth } from './store';
import { newPhone, PhoneField, type PhoneValue } from '../../core/PhoneField';
import { authMessage, phoneE164, phonePretty } from './validation';

/** Un numéro et un code reçu par SMS : c'est la seule façon d'entrer dans Vynex. */
type Routes = { Welcome: undefined; Phone: undefined; Code: { phone: string }; Legal: { page: Cle } };
type P<K extends keyof Routes> = NativeStackScreenProps<Routes, K>;
const Stack = createNativeStackNavigator<Routes>();
export const AuthNavigator = () => (
  <Stack.Navigator screenOptions={{ headerShown: false, animationDuration: 200 }}>
    <Stack.Screen name="Welcome" component={Welcome} /><Stack.Screen name="Phone" component={PhoneScreen} /><Stack.Screen name="Code" component={Code} /><Stack.Screen name="Legal" component={Legal} />
  </Stack.Navigator>
);
function useAction() {
  const [busy, setBusy] = useState(''), [bad, setBad] = useState('');
  const run = async (name: string, f: () => Promise<unknown>) => { if (busy) return; setBusy(name); setBad(''); try { await f(); } catch (e) { setBad(authMessage(e)); } finally { setBusy(''); } };
  return { busy, run, bad, clear: () => setBad('') };
}
const ok = <T extends { error: unknown }>(r: T): T => { if (r.error) throw r.error; return r; };
const Err = ({ t }: { t: string }) => { const c = useTheme(); return t ? <Txt style={{ color: c.danger, fontSize: 15, textAlign: 'center' }}>{t}</Txt> : null; };
/** Où l'on en est : numéro, code, profil. */
export const Steps = ({ at }: { at: 1 | 2 | 3 }) => { const c = useTheme(); return <View accessibilityLabel={`Étape ${at} sur 3`} style={{ flexDirection: 'row', gap: 6, alignSelf: 'center', marginBottom: 6 }}>{[1, 2, 3].map((i) => <View key={i} style={{ width: i === at ? 26 : 8, height: 8, borderRadius: 4, backgroundColor: i <= at ? c.fill : c.line }} />)}</View>; };
export const Top = ({ title, text, children }: { title: string; text: ReactNode; children?: ReactNode }) => <View style={{ alignItems: 'center', gap: 6, marginBottom: 12 }}>{children ?? <Logo size={58} />}<Txt bold style={{ fontSize: 24, lineHeight: 31, marginTop: 10, textAlign: 'center' }}>{title}</Txt><Txt dim style={{ textAlign: 'center' }}>{text}</Txt></View>;

const PLUS: [IconType, string, string][] = [[MessagesSquare, 'Messages et appels', 'Texte, vocal, audio et vidéo, même en connexion lente'], [Megaphone, 'Groupes et canaux', 'Vos proches, vos équipes et vos abonnés'], [Sparkles, 'Vynex AI', 'Un assistant pour écrire, traduire et créer']];
const NAME = LANGUES.find(([k]) => k === langue)![1];
const chooseLangue = () => sheet({ title: 'Langue', body: (close) => <LangList on={(k) => { close(); void attempt(() => setLangue(k)); }} /> });
/** Premier écran : toujours bleu nuit, quel que soit le thème choisi. */
function Welcome({ navigation: n }: P<'Welcome'>) {
  return (
    <LinearGradient colors={['#16357F', '#0A1533', '#060B1C']} locations={[0, 0.48, 1]} style={{ flex: 1 }}><StatusBar style="light" />
      <SafeAreaView style={{ flex: 1, paddingHorizontal: 24, width: '100%', maxWidth: 520, alignSelf: 'center' }}>
        <Pressable accessibilityRole="button" accessibilityLabel={`Langue : ${NAME}`} hitSlop={6} onPress={chooseLangue} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-end', marginTop: 8, minHeight: 40, paddingHorizontal: 14, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.1)', opacity: pressed ? 0.6 : 1 })}><Languages size={18} color="#8FC0FF" /><Txt bold style={{ color: '#fff', fontSize: 14 }}>{NAME}</Txt></Pressable>
        <View style={{ flex: 1.1, alignItems: 'center', justifyContent: 'center', gap: 10, minHeight: 170 }}>
          <View style={{ width: 132, height: 132, borderRadius: 40, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.22)' }}><Logo size={82} /></View>
          <Txt bold style={{ color: '#fff', fontSize: 34, lineHeight: 42, letterSpacing: 5, marginTop: 8, marginLeft: 5 }}>VYNEX</Txt>
        </View>
        <View style={{ gap: 18, paddingBottom: 26 }}>{PLUS.map(([I, a, b]) => <View key={a} style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}><View style={{ width: 44, height: 44, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(74,144,255,0.18)' }}><I size={22} color="#8FC0FF" strokeWidth={1.8} /></View><View style={{ flex: 1 }}><Txt bold style={{ color: '#fff' }}>{a}</Txt><Txt style={{ color: '#B4C5E8', fontSize: 14 }}>{b}</Txt></View></View>)}</View>
        {!configured && <Err t="Configuration manquante : le fichier .env n'est pas rempli." />}
        <View style={{ gap: 12, paddingBottom: 20 }}><Pressable accessibilityRole="button" disabled={!configured} onPress={() => n.navigate('Phone')} style={({ pressed }) => ({ minHeight: 56, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: '#1F6BFF', opacity: pressed ? 0.85 : 1 })}><Txt bold style={{ color: '#fff', fontSize: 17 }}>Accepter et continuer</Txt></Pressable>
          <Txt style={{ color: '#B4C5E8', fontSize: 14, textAlign: 'center' }}>En continuant, vous acceptez les règles de Vynex.</Txt>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 18 }}>{([['Conditions d\'utilisation', 'conditions'], ['Confidentialité', 'confidentialite']] as [string, Cle][]).map(([l, page]) => <Pressable key={page} accessibilityRole="link" hitSlop={4} onPress={() => n.navigate('Legal', { page })} style={{ minHeight: 40, justifyContent: 'center' }}><Txt bold style={{ color: '#8FC0FF', fontSize: 14 }}>{l}</Txt></Pressable>)}</View></View>
      </SafeAreaView>
    </LinearGradient>
  );
}
// Gardé si on revient corriger son numéro
let typed: PhoneValue | null = null;
const sendCode = async (phone: string) => { ok(await supabase.auth.signInWithOtp({ phone, options: { shouldCreateUser: true } })); };
function PhoneScreen({ navigation: n }: P<'Phone'>) {
  const [v, setV] = useState<PhoneValue>(() => typed ?? newPhone()), [seen, setSeen] = useState(false), { busy, bad, clear, run } = useAction(), phone = phoneE164(v.text, v.iso);
  // Un SMS envoyé au mauvais numéro ne se rattrape pas : on le fait relire
  const go = () => { setSeen(true); if (phone) confirm(phonePretty(phone), 'Est-ce le bon numéro ? Un code y sera envoyé par SMS.', 'Envoyer le code', () => run('sms', async () => { await sendCode(phone); n.navigate('Code', { phone }); }), false); };
  return (
    <Page onBack={n.goBack}><Steps at={1} />
      <Top title="Votre numéro de téléphone" text="Il sert à créer votre compte ou à vous reconnecter. Un code vous sera envoyé par SMS." />
      <PhoneField label="Numéro de téléphone" value={v} on={(x) => { typed = x; setV(x); clear(); }} error={seen && !phone ? 'Ce numéro ne correspond pas au pays choisi.' : ''} onSubmit={go} auto />
      <Err t={bad} /><Button label="Recevoir le code" busy={!!busy} onPress={go} />
      <Txt dim style={{ fontSize: 14, textAlign: 'center' }}>Personne ne voit votre numéro, sauf si vous le décidez dans la confidentialité.</Txt>
    </Page>
  );
}
const LEN = 6;
/** Six cases, un seul champ : le code proposé par le clavier se remplit en une fois, puis part tout seul. */
export function CodeBoxes({ value, on, bad, off }: { value: string; on: (v: string) => void; bad?: boolean; off?: boolean }) {
  const c = useTheme(), field = useRef<React.ComponentRef<typeof TextInput>>(null), [focus, setFocus] = useState(false);
  return (
    <Pressable accessible={false} onPress={() => field.current?.focus()} style={{ alignSelf: 'center' }}>
      <View pointerEvents="none" style={{ flexDirection: 'row', gap: 8 }}>{Array.from({ length: LEN }, (_, i) => { const here = focus && i === Math.min(value.length, LEN - 1); return <View key={i} style={{ width: 46, height: 58, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: c.field, borderWidth: here || bad ? 2 : 1, borderColor: bad ? c.danger : here ? c.main : c.line }}><Txt fixed bold style={{ fontSize: 24, lineHeight: 30 }}>{value[i] ?? ''}</Txt></View>; })}</View>
      <TextInput ref={field} accessibilityLabel="Code" value={value} onChangeText={(x) => on(x.replace(/\D/g, '').slice(0, LEN))} editable={!off} autoFocus keyboardType="number-pad" autoComplete="sms-otp" textContentType="oneTimeCode" maxLength={LEN + 3} caretHidden onFocus={() => setFocus(true)} onBlur={() => setFocus(false)} style={[StyleSheet.absoluteFill, { opacity: 0.011, color: 'transparent' }]} />
    </Pressable>
  );
}
function Code({ navigation: n, route: { params: { phone } } }: P<'Code'>) {
  const c = useTheme(), [code, setCode] = useState(''), [wait, setWait] = useState(60), { busy, bad, clear, run } = useAction();
  useEffect(() => { if (!wait) return; const t = setTimeout(() => setWait(wait - 1), 1000); return () => clearTimeout(t); }, [wait]);
  const check = (token: string) => run('c', async () => { try { ok(await supabase.auth.verifyOtp({ phone, token, type: 'sms' })); typed = null; } catch (e) { setCode(''); throw e; } });
  const type = (x: string) => { clear(); setCode(x); if (x.length === LEN && x !== code) void check(x); };
  const again = () => run('r', async () => { await sendCode(phone); setCode(''); setWait(60); toast('Code envoyé'); });
  return (
    <Page onBack={n.goBack}><Steps at={2} />
      <Top title="Entrez le code" text={`Envoyé par SMS au ${phonePretty(phone)}.`} />
      <CodeBoxes value={code} on={type} bad={!!bad} off={busy === 'c'} />
      <Err t={bad} />
      <Button label="Valider" busy={busy === 'c'} disabled={code.length < LEN} onPress={() => void check(code)} />
      <Button label={wait ? `Renvoyer le code dans ${wait} s` : 'Renvoyer le code'} kind="link" disabled={!!wait} busy={busy === 'r'} onPress={() => void again()} />
      <Pressable accessibilityRole="button" onPress={n.goBack} style={{ minHeight: 44, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' }}><Pencil size={16} color={c.dim} /><Txt dim style={{ fontSize: 15 }}>Corriger mon numéro</Txt></Pressable>
    </Page>
  );
}
/** Double authentification : demandée après le code reçu par SMS, vérifiée par le serveur. */
export function MfaCode() {
  const [code, setCode] = useState(''), { busy, bad, clear, run } = useAction(), { refresh, signOut } = useAuth();
  const go = (token: string) => run('m', async () => { const { data } = ok(await supabase.auth.mfa.listFactors()), f = data!.totp[0]; if (!f) return refresh(); try { ok(await supabase.auth.mfa.challengeAndVerify({ factorId: f.id, code: token })); } catch (e) { setCode(''); throw e; } await refresh(); });
  return <Page center><Top title="Double authentification" text="Entrez le code à 6 chiffres affiché par votre application d'authentification." /><CodeBoxes value={code} on={(x) => { clear(); setCode(x); if (x.length === LEN && x !== code) void go(x); }} bad={!!bad} off={!!busy} /><Err t={bad} /><Button label="Valider" busy={!!busy} disabled={code.length < LEN} onPress={() => void go(code)} /><Button label="Se déconnecter" kind="link" onPress={() => void signOut()} /></Page>;
}
/** Attente du démarrage : la même image que l'ouverture d'Android, sans éclair clair. */
export function Splash({ slow }: { slow: boolean }) {
  usePrefs((s) => s.motion);
  return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#070D1F' }}><StatusBar style="light" /><Logo size={114} /><View style={{ position: 'absolute', bottom: 64, alignItems: 'center', gap: 10, paddingHorizontal: 28 }}>{slow && <Txt style={{ color: '#9FB0D3', textAlign: 'center' }}>Connexion lente. Vynex continue d'essayer…</Txt>}<Txt fixed bold style={{ color: '#fff', letterSpacing: 4, fontSize: 15 }}>VYNEX</Txt></View></View>;
}
