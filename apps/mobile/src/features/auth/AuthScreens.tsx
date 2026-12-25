import { createNativeStackNavigator, type NativeStackScreenProps } from '@react-navigation/native-stack';
import { KeyRound, Lock, Mail, UserRound } from 'lucide-react-native';
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { toast } from '../../core/dialog';
import { configured, supabase } from '../../core/supabase';
import { useTheme } from '../../core/theme';
import { Button, Field, Logo, Page, Txt } from '../../core/ui';
import { useAuth } from './store';
import { newPhone, PhoneField } from '../../core/PhoneField';
import { authField, authMessage, emailError, nameError, passwordError, phoneE164, phonePretty, type AuthField } from './validation';

type Routes = { SignIn: { email?: string } | undefined; SignUp: { email?: string } | undefined; Phone: undefined; Forgot: { email?: string } | undefined; Code: { kind: 'signup' | 'recovery'; email: string } | { kind: 'sms'; phone: string } };
type P<K extends keyof Routes> = NativeStackScreenProps<Routes, K>;
const Stack = createNativeStackNavigator<Routes>();
export const AuthNavigator = () => (
  <Stack.Navigator screenOptions={{ headerShown: false, animationDuration: 200 }}>
    <Stack.Screen name="SignIn" component={SignIn} /><Stack.Screen name="SignUp" component={SignUp} /><Stack.Screen name="Phone" component={PhoneScreen} /><Stack.Screen name="Forgot" component={Forgot} /><Stack.Screen name="Code" component={Code} />
  </Stack.Navigator>
);
/** Lance une action. Une erreur s'affiche sous le champ qu'elle concerne, sinon au-dessus du bouton. */
function useAction() {
  const [busy, setBusy] = useState(''), [bad, setBad] = useState<{ at: AuthField; text: string } | null>(null);
  const run = async (name: string, f: () => Promise<unknown>) => { if (busy) return; setBusy(name); setBad(null); try { await f(); } catch (e) { setBad({ at: authField(e), text: authMessage(e) }); } finally { setBusy(''); } };
  return { busy, run, clear: () => setBad(null), setBad, at: (k: AuthField) => (bad?.at === k ? bad.text : '') };
}
// Gardé en mémoire le temps de confirmer l'e-mail, jamais enregistré
let pending: { email: string; password: string } | null = null;
const ok = <T extends { error: unknown }>(r: T): T => { if (r.error) throw r.error; return r; };
const Err = ({ t }: { t: string }) => { const c = useTheme(); return t ? <Txt style={{ color: c.danger, fontSize: 15 }}>{t}</Txt> : null; };
const Top = ({ title, text }: { title: string; text: string }) => <View style={{ alignItems: 'center', gap: 4, marginBottom: 10 }}><Logo size={62} /><Txt bold style={{ fontSize: 26, lineHeight: 34 }}>Vynex</Txt><Txt bold style={{ fontSize: 21, lineHeight: 28, marginTop: 14 }}>{title}</Txt><Txt dim style={{ textAlign: 'center' }}>{text}</Txt></View>;
const Link = ({ children, on }: { children: ReactNode; on: () => void }) => { const c = useTheme(); return <Pressable accessibilityRole="button" onPress={on} hitSlop={4} style={{ minHeight: 44, justifyContent: 'center' }}><Txt bold style={{ color: c.main, fontSize: 15 }}>{children}</Txt></Pressable>; };

function SignIn({ navigation: n, route }: P<'SignIn'>) {
  const c = useTheme(), [email, setEmail] = useState(route.params?.email ?? ''), [pass, setPass] = useState(''), [seen, setSeen] = useState(false), { busy, at, clear, run } = useAction(), e1 = emailError(email), e2 = pass ? '' : 'Entrez votre mot de passe.';
  const go = () => { setSeen(true); if (e1 || e2) return; void run('in', async () => {
    const r = await supabase.auth.signInWithPassword({ email: email.trim(), password: pass });
    if (r.error?.code === 'email_not_confirmed') { pending = { email: email.trim(), password: pass }; ok(await supabase.auth.resend({ type: 'signup', email: email.trim() })); return n.navigate('Code', { kind: 'signup', email: email.trim() }); }
    ok(r); }); };
  return (
    <Page center>
      <Top title="Connexion" text="Accédez à votre espace Vynex" />
      {!configured && <Err t="Configuration manquante : le fichier .env n'est pas rempli." />}
      <Field icon={Mail} label="E-mail" value={email} onChangeText={(x) => { setEmail(x); clear(); }} error={(seen ? e1 : '') || at('email')} keyboardType="email-address" autoCapitalize="none" autoComplete="email" returnKeyType="next" />
      <Field icon={Lock} label="Mot de passe" secure value={pass} onChangeText={(x) => { setPass(x); clear(); }} error={(seen ? e2 : '') || at('password')} autoComplete="current-password" returnKeyType="done" onSubmitEditing={go} />
      <View style={{ alignItems: 'flex-end', marginTop: -8 }}><Link on={() => n.navigate('Forgot', { email })}>Mot de passe oublié ?</Link></View>
      <Err t={at('')} /><Button label="Se connecter" busy={!!busy} disabled={!configured} onPress={go} />
      <View style={{ alignItems: 'center' }}><Link on={() => n.navigate('SignUp', { email })}>Créer un compte</Link>
        {/* Les comptes créés avant l'e-mail n'ont qu'un numéro : ils doivent pouvoir revenir */}
        <Pressable accessibilityRole="button" onPress={() => n.navigate('Phone')} style={{ minHeight: 44, justifyContent: 'center' }}><Txt style={{ color: c.dim, fontSize: 14 }}>Ancien compte avec un numéro</Txt></Pressable></View>
    </Page>
  );
}
function SignUp({ navigation: n, route }: P<'SignUp'>) {
  const [name, setName] = useState(''), [email, setEmail] = useState(route.params?.email ?? ''), [pass, setPass] = useState(''), [seen, setSeen] = useState(false), { busy, at, clear, run, setBad } = useAction(), e0 = nameError(name), e1 = emailError(email), e2 = passwordError(pass);
  const go = () => { setSeen(true); if (e0 || e1 || e2) return; void run('up', async () => {
    const { data } = ok(await supabase.auth.signUp({ email: email.trim(), password: pass, options: { data: { name: name.trim() } } }));
    // Supabase ne dit pas qu'une adresse est déjà prise, il renvoie un compte vide
    if (!data.session && data.user && !data.user.identities?.length) return setBad({ at: 'email', text: 'Un compte existe déjà avec cette adresse.' });
    if (!data.session) { pending = { email: email.trim(), password: pass }; n.navigate('Code', { kind: 'signup', email: email.trim() }); }
  }); };
  return (
    <Page onBack={n.goBack}>
      <Top title="Inscription" text="Créez votre compte Vynex" />
      <Field icon={UserRound} label="Nom" value={name} onChangeText={(x) => { setName(x); clear(); }} error={seen ? e0 : ''} maxLength={60} autoComplete="name" returnKeyType="next" />
      <Field icon={Mail} label="E-mail" value={email} onChangeText={(x) => { setEmail(x); clear(); }} error={(seen ? e1 : '') || at('email')} keyboardType="email-address" autoCapitalize="none" autoComplete="email" returnKeyType="next" />
      <Field icon={Lock} label="Mot de passe" secure value={pass} onChangeText={(x) => { setPass(x); clear(); }} error={(seen ? e2 : '') || at('password')} hint="8 caractères au minimum, avec une lettre et un chiffre" autoComplete="new-password" returnKeyType="done" onSubmitEditing={go} />
      <Err t={at('')} /><Button label="Créer mon compte" busy={!!busy} onPress={go} />
      <View style={{ alignItems: 'center' }}><Link on={n.goBack}>J'ai déjà un compte</Link></View>
    </Page>
  );
}
function PhoneScreen({ navigation: n }: P<'Phone'>) {
  const [v, setV] = useState(newPhone), [seen, setSeen] = useState(false), { busy, at, clear, run } = useAction(), phone = phoneE164(v.text, v.iso);
  // Aucun compte n'est créé ici : l'inscription passe par l'e-mail
  const go = () => { setSeen(true); if (phone) void run('sms', async () => { ok(await supabase.auth.signInWithOtp({ phone, options: { shouldCreateUser: false } })); n.navigate('Code', { kind: 'sms', phone }); }); };
  return <Page onBack={n.goBack}><Top title="Connexion par numéro" text="Pour les comptes créés avec un numéro de téléphone. Un code sera envoyé par SMS." /><PhoneField label="Numéro de téléphone" value={v} on={(x) => { setV(x); clear(); }} error={(seen && !phone ? 'Ce numéro ne correspond pas au pays choisi.' : '') || at('phone')} onSubmit={go} /><Err t={at('')} /><Button label="Recevoir le code" busy={!!busy} onPress={go} /></Page>;
}
function Forgot({ navigation: n, route }: P<'Forgot'>) {
  const [email, setEmail] = useState(route.params?.email ?? ''), [seen, setSeen] = useState(false), { busy, at, clear, run } = useAction(), e = emailError(email);
  const go = () => { setSeen(true); if (!e) void run('f', async () => { ok(await supabase.auth.resetPasswordForEmail(email.trim())); n.navigate('Code', { kind: 'recovery', email: email.trim() }); }); };
  return <Page onBack={n.goBack}><Top title="Mot de passe oublié" text="Si un compte existe avec cette adresse, un code y sera envoyé." /><Field icon={Mail} label="E-mail" value={email} onChangeText={(x) => { setEmail(x); clear(); }} error={(seen ? e : '') || at('email')} keyboardType="email-address" autoCapitalize="none" autoComplete="email" onSubmitEditing={go} /><Err t={at('')} /><Button label="Envoyer le code" busy={!!busy} onPress={go} /></Page>;
}
function Code({ navigation: n, route: { params: p } }: P<'Code'>) {
  const [code, setCode] = useState(''), [wait, setWait] = useState(60), { busy, at, clear, run } = useAction(), setRecovering = useAuth((s) => s.setRecovering);
  useEffect(() => { if (!wait) return; const t = setTimeout(() => setWait(wait - 1), 1000); return () => clearTimeout(t); }, [wait]);
  const check = () => run('c', async () => {
    if (p.kind === 'recovery') setRecovering(true); // l'app demandera le nouveau mot de passe avant tout
    try { ok(p.kind === 'sms' ? await supabase.auth.verifyOtp({ phone: p.phone, token: code, type: 'sms' }) : await supabase.auth.verifyOtp({ email: p.email, token: code, type: p.kind })); }
    catch (e) { setRecovering(false); setCode(''); throw e; }
  });
  // L'e-mail contient un lien ou un code selon le réglage de Supabase : les deux marchent
  const confirmed = () => run('l', async () => { if (p.kind !== 'signup') return; if (pending?.email !== p.email) return n.navigate('SignIn', { email: p.email }); ok(await supabase.auth.signInWithPassword(pending)); pending = null; });
  const again = () => run('r', async () => { ok(p.kind === 'sms' ? await supabase.auth.signInWithOtp({ phone: p.phone, options: { shouldCreateUser: false } }) : p.kind === 'signup' ? await supabase.auth.resend({ type: 'signup', email: p.email }) : await supabase.auth.resetPasswordForEmail(p.email)); setWait(60); toast(p.kind === 'sms' ? 'Code envoyé' : 'E-mail envoyé'); });
  return (
    <Page onBack={n.goBack}>
      <Top title={p.kind === 'signup' ? 'Vérifiez votre e-mail' : 'Entrez le code'} text={p.kind === 'sms' ? `Envoyé par SMS au ${phonePretty(p.phone)}.` : `Envoyé à ${p.email}. Pensez à regarder dans les indésirables.`} />
      {p.kind === 'signup' && <><Txt dim>Ouvrez l'e-mail et touchez le lien. Si la page ne se charge pas, ce n'est pas grave : revenez ici et touchez le bouton.</Txt><Button label="J'ai touché le lien" busy={busy === 'l'} onPress={() => void confirmed()} /><Txt dim>Ou entrez le code, si l'e-mail en contient un.</Txt></>}
      <Field icon={KeyRound} label="Code" value={code} onChangeText={(v) => { setCode(v.replace(/\D/g, '').slice(0, 8)); clear(); }} error={at('code')} keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" autoFocus={p.kind !== 'signup'} onSubmitEditing={() => void check()} />
      <Err t={at('') || at('password') || at('email')} /><Button label="Valider" kind={p.kind === 'signup' ? 'soft' : undefined} busy={busy === 'c'} disabled={code.length < 6} onPress={() => void check()} />
      <Button label={wait ? `Renvoyer dans ${wait} s` : p.kind === 'signup' ? "Renvoyer l'e-mail" : 'Renvoyer le code'} kind="link" disabled={!!wait} busy={busy === 'r'} onPress={() => void again()} />
    </Page>
  );
}
export function NewPassword() {
  const [pass, setPass] = useState(''), [two, setTwo] = useState(''), [seen, setSeen] = useState(false), { busy, at, clear, run } = useAction(), { setRecovering, refresh, signOut } = useAuth(), e = passwordError(pass), e2 = two === pass ? '' : 'Les deux mots de passe sont différents.';
  const go = () => { setSeen(true); if (!e && !e2) void run('n', async () => { ok(await supabase.auth.updateUser({ password: pass })); await supabase.auth.signOut({ scope: 'others' }); setRecovering(false); await refresh(); }); };
  return <Page><Top title="Nouveau mot de passe" text="Vos autres appareils seront déconnectés." /><Field icon={Lock} label="Nouveau mot de passe" secure value={pass} onChangeText={(x) => { setPass(x); clear(); }} error={(seen ? e : '') || at('password')} autoComplete="new-password" autoFocus /><Field icon={Lock} label="Confirmer le mot de passe" secure value={two} onChangeText={setTwo} error={seen && !e ? e2 : ''} autoComplete="new-password" onSubmitEditing={go} /><Err t={at('')} /><Button label="Enregistrer" busy={!!busy} onPress={go} /><Button label="Annuler" kind="link" onPress={() => void signOut()} /></Page>;
}
/** Double authentification : demandée après le mot de passe, vérifiée par le serveur. */
export function MfaCode() {
  const [code, setCode] = useState(''), { busy, at, clear, run } = useAction(), { refresh, signOut } = useAuth();
  const go = () => run('m', async () => { const { data } = ok(await supabase.auth.mfa.listFactors()), f = data!.totp[0]; if (!f) return refresh(); ok(await supabase.auth.mfa.challengeAndVerify({ factorId: f.id, code })); await refresh(); });
  return <Page center><Top title="Double authentification" text="Entrez le code à 6 chiffres affiché par votre application d'authentification." /><Field icon={KeyRound} label="Code" value={code} onChangeText={(v) => { setCode(v.replace(/\D/g, '').slice(0, 6)); clear(); }} error={at('code')} keyboardType="number-pad" autoComplete="one-time-code" autoFocus onSubmitEditing={() => void go()} /><Err t={at('')} /><Button label="Valider" busy={!!busy} disabled={code.length < 6} onPress={() => void go()} /><Button label="Se déconnecter" kind="link" onPress={() => void signOut()} /></Page>;
}
