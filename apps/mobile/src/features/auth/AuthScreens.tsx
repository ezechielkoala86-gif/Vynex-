import { createNativeStackNavigator, type NativeStackScreenProps } from '@react-navigation/native-stack';
import { useQuery } from '@tanstack/react-query';
import { Mail, Phone } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Alert, View } from 'react-native';
import { configured, enabledProviders, supabase } from '../../core/supabase';
import { useTheme } from '../../core/theme';
import { Button, Field, Logo, Page, Title, Txt } from '../../core/ui';
import { appleAvailable, signInApple, signInGoogle } from './social';
import { useAuth } from './store';
import { authMessage, emailError, passwordError, phoneE164 } from './validation';

type Routes = { Welcome: undefined; SignUp: { email?: string } | undefined; SignIn: { email?: string } | undefined; Phone: undefined; Forgot: { email?: string } | undefined; Code: { kind: 'signup' | 'recovery'; email: string } | { kind: 'sms'; phone: string } };
type P<K extends keyof Routes> = NativeStackScreenProps<Routes, K>;
const Stack = createNativeStackNavigator<Routes>();
export const AuthNavigator = () => (
  <Stack.Navigator screenOptions={{ headerShown: false, animationDuration: 200 }}>
    <Stack.Screen name="Welcome" component={Welcome} /><Stack.Screen name="SignUp" component={SignUp} /><Stack.Screen name="SignIn" component={SignIn} />
    <Stack.Screen name="Phone" component={PhoneScreen} /><Stack.Screen name="Forgot" component={Forgot} /><Stack.Screen name="Code" component={Code} />
  </Stack.Navigator>
);
/** Lance une action en gérant l'attente et l'erreur affichée. */
function useAction() {
  const [busy, setBusy] = useState(''), [error, setError] = useState('');
  const run = async (name: string, f: () => Promise<unknown>) => { if (busy) return; setBusy(name); setError(''); try { await f(); } catch (e) { setError(authMessage(e)); } finally { setBusy(''); } };
  return { busy, error, setError, run };
}
// Gardé en mémoire le temps de confirmer l'e-mail, jamais enregistré
let pending: { email: string; password: string } | null = null;
const ok = <T extends { error: unknown }>(r: T): T => { if (r.error) throw r.error; return r; };
const Err = ({ t }: { t: string }) => { const c = useTheme(); return t ? <Txt style={{ color: c.danger }}>{t}</Txt> : null; };

function Welcome({ navigation: n }: P<'Welcome'>) {
  const c = useTheme(), { busy, error, run } = useAction();
  const prov = useQuery({ queryKey: ['providers'], enabled: configured, staleTime: 0, refetchOnMount: 'always', queryFn: async () => { const [p, a] = await Promise.all([enabledProviders(), appleAvailable()]); return { ...p, apple: p.apple && a }; } });
  return (
    <Page center>
      <View style={{ alignItems: 'center', gap: 14, marginBottom: 26 }}><Logo size={84} /><Title>Bienvenue sur Vynex</Title><Txt dim style={{ textAlign: 'center' }}>Messages, appels et stories avec tes proches.</Txt></View>
      {!configured && <Txt style={{ color: c.danger, textAlign: 'center' }}>Configuration manquante : remplis le fichier .env.</Txt>}
      <Button label="Créer un compte" onPress={() => n.navigate('SignUp')} disabled={!configured} />
      <Button label="J'ai déjà un compte" kind="soft" onPress={() => n.navigate('SignIn')} disabled={!configured} icon={<Mail size={20} color={c.text} />} />
      {prov.data?.phone && <Button label="Continuer avec mon téléphone" kind="soft" onPress={() => n.navigate('Phone')} icon={<Phone size={20} color={c.text} />} />}
      {prov.data && !prov.data.phone && <Txt dim style={{ textAlign: 'center' }}>Inscription par téléphone : pas encore activée.</Txt>}
      {prov.data?.google && <Button label="Continuer avec Google" kind="soft" busy={busy === 'google'} onPress={() => run('google', signInGoogle)} />}
      {prov.data?.apple && <Button label="Continuer avec Apple" kind="soft" busy={busy === 'apple'} onPress={() => run('apple', signInApple)} />}
      <Err t={error} />
    </Page>
  );
}
function SignUp({ navigation: n, route }: P<'SignUp'>) {
  const [email, setEmail] = useState(route.params?.email ?? ''), [pass, setPass] = useState(''), [seen, setSeen] = useState(false), { busy, error, run } = useAction(), e1 = emailError(email), e2 = passwordError(pass);
  const go = () => { setSeen(true); if (!e1 && !e2) void run('up', async () => { const { data } = ok(await supabase.auth.signUp({ email: email.trim(), password: pass })); pending = data.session ? null : { email: email.trim(), password: pass }; if (!data.session) n.navigate('Code', { kind: 'signup', email: email.trim() }); }); };
  return (
    <Page onBack={n.goBack}>
      <Title>Crée ton compte</Title>
      <Field label="Adresse e-mail" value={email} onChangeText={setEmail} error={seen ? e1 : ''} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
      <Field label="Mot de passe" secure value={pass} onChangeText={setPass} error={seen ? e2 : ''} hint="8 caractères, avec une lettre et un chiffre" autoComplete="new-password" onSubmitEditing={go} />
      <Err t={error} /><Button label="Continuer" busy={!!busy} onPress={go} /><Button label="J'ai déjà un compte" kind="link" onPress={() => n.replace('SignIn', { email })} />
    </Page>
  );
}
function SignIn({ navigation: n, route }: P<'SignIn'>) {
  const [email, setEmail] = useState(route.params?.email ?? ''), [pass, setPass] = useState(''), { busy, error, setError, run } = useAction();
  const go = () => { if (emailError(email) || !pass) return setError('Entre ton e-mail et ton mot de passe.'); void run('in', async () => {
    const r = await supabase.auth.signInWithPassword({ email: email.trim(), password: pass });
    if (r.error?.code === 'email_not_confirmed') { pending = { email: email.trim(), password: pass }; ok(await supabase.auth.resend({ type: 'signup', email: email.trim() })); return n.navigate('Code', { kind: 'signup', email: email.trim() }); }
    ok(r); }); };
  return (
    <Page onBack={n.goBack}>
      <Title>Content de te revoir</Title>
      <Field label="Adresse e-mail" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
      <Field label="Mot de passe" secure value={pass} onChangeText={setPass} autoComplete="current-password" onSubmitEditing={go} />
      <Err t={error} /><Button label="Se connecter" busy={!!busy} onPress={go} /><Button label="Pas encore de compte ? Inscris-toi" kind="soft" onPress={() => n.replace('SignUp', { email })} /><Button label="Mot de passe oublié ?" kind="link" onPress={() => n.navigate('Forgot', { email })} />
    </Page>
  );
}
function PhoneScreen({ navigation: n }: P<'Phone'>) {
  const [v, setV] = useState(''), { busy, error, setError, run } = useAction();
  const go = () => { const phone = phoneE164(v); if (!phone) return setError('Numéro incorrect. Exemple : 70 12 34 56 ou +226 70 12 34 56.'); void run('sms', async () => { ok(await supabase.auth.signInWithOtp({ phone })); n.navigate('Code', { kind: 'sms', phone }); }); };
  return <Page onBack={n.goBack}><Title>Ton numéro</Title><Txt dim>Tu recevras un code par SMS.</Txt><Field label="Numéro de téléphone" value={v} onChangeText={setV} keyboardType="phone-pad" autoComplete="tel" placeholder="70 12 34 56" onSubmitEditing={go} /><Err t={error} /><Button label="Recevoir le code" busy={!!busy} onPress={go} /></Page>;
}
function Forgot({ navigation: n, route }: P<'Forgot'>) {
  const [email, setEmail] = useState(route.params?.email ?? ''), { busy, error, setError, run } = useAction();
  const go = () => { const e = emailError(email); if (e) return setError(e); void run('f', async () => { ok(await supabase.auth.resetPasswordForEmail(email.trim())); n.navigate('Code', { kind: 'recovery', email: email.trim() }); }); };
  return <Page onBack={n.goBack}><Title>Mot de passe oublié</Title><Txt dim>Si un compte existe avec cette adresse, nous y envoyons un code.</Txt><Field label="Adresse e-mail" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" onSubmitEditing={go} /><Err t={error} /><Button label="Envoyer le code" busy={!!busy} onPress={go} /></Page>;
}
function Code({ navigation: n, route: { params: p } }: P<'Code'>) {
  const [code, setCode] = useState(''), [wait, setWait] = useState(60), { busy, error, run } = useAction(), setRecovering = useAuth((s) => s.setRecovering);
  useEffect(() => { if (!wait) return; const t = setTimeout(() => setWait(wait - 1), 1000); return () => clearTimeout(t); }, [wait]);
  const check = (token: string) => run('c', async () => {
    if (p.kind === 'recovery') setRecovering(true); // l'app demandera le nouveau mot de passe avant tout
    try { ok(p.kind === 'sms' ? await supabase.auth.verifyOtp({ phone: p.phone, token, type: 'sms' }) : await supabase.auth.verifyOtp({ email: p.email, token, type: p.kind })); }
    catch (e) { setRecovering(false); setCode(''); throw e; }
  });
  // L'e-mail contient un lien ou un code selon le réglage de Supabase : les deux marchent
  const confirmed = () => run('l', async () => {
    if (p.kind !== 'signup') return;
    if (pending?.email !== p.email) return n.replace('SignIn', { email: p.email });
    ok(await supabase.auth.signInWithPassword(pending)); pending = null;
  });
  const again = () => run('r', async () => { ok(p.kind === 'sms' ? await supabase.auth.signInWithOtp({ phone: p.phone }) : p.kind === 'signup' ? await supabase.auth.resend({ type: 'signup', email: p.email }) : await supabase.auth.resetPasswordForEmail(p.email)); setWait(60); Alert.alert(p.kind === 'signup' ? 'E-mail envoyé' : 'Code envoyé'); });
  return (
    <Page onBack={n.goBack}>
      <Title>{p.kind === 'signup' ? 'Confirme ton e-mail' : 'Entre le code'}</Title><Txt dim>{p.kind === 'sms' ? `Envoyé par SMS au ${p.phone}.` : `Envoyé à ${p.email}. Pense à regarder dans les indésirables.`}</Txt>
      {p.kind === 'signup' && <><Txt dim>Ouvre l'e-mail et touche le lien. Si la page qui s'ouvre ne se charge pas, ce n'est pas grave : reviens ici et touche le bouton.</Txt>
        <Button label="J'ai touché le lien" busy={busy === 'l'} onPress={() => void confirmed()} /><Txt dim>Ou entre le code, si l'e-mail en contient un.</Txt></>}
      <Field label="Code" value={code} onChangeText={(v) => { const d = v.replace(/\D/g, '').slice(0, 8); setCode(d); }} keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" autoFocus={p.kind !== 'signup'} onSubmitEditing={() => void check(code)} />
      <Err t={error} /><Button label="Valider" kind={p.kind === 'signup' ? 'soft' : undefined} busy={busy === 'c'} disabled={code.length < 6} onPress={() => void check(code)} />
      <Button label={wait ? `Renvoyer dans ${wait} s` : p.kind === 'signup' ? "Renvoyer l'e-mail" : 'Renvoyer le code'} kind="link" disabled={!!wait} busy={busy === 'r'} onPress={() => void again()} />
    </Page>
  );
}
export function NewPassword() {
  const [pass, setPass] = useState(''), [seen, setSeen] = useState(false), { busy, error, run } = useAction(), { setRecovering, refresh, signOut } = useAuth(), e = passwordError(pass);
  const go = () => { setSeen(true); if (!e) void run('n', async () => { ok(await supabase.auth.updateUser({ password: pass })); await supabase.auth.signOut({ scope: 'others' }); setRecovering(false); await refresh(); }); };
  return <Page><Title>Nouveau mot de passe</Title><Txt dim>Tes autres appareils seront déconnectés.</Txt><Field label="Nouveau mot de passe" secure value={pass} onChangeText={setPass} error={seen ? e : ''} autoComplete="new-password" autoFocus onSubmitEditing={go} /><Err t={error} /><Button label="Enregistrer" busy={!!busy} onPress={go} /><Button label="Annuler" kind="link" onPress={() => void signOut()} /></Page>;
}
