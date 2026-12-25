import { Camera } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Alert, Image, Pressable, View } from 'react-native';
import { supabase } from '../../core/supabase';
import { useTheme, useThemeStore, type Mode } from '../../core/theme';
import { Button, Field, Page, Title, Txt } from '../../core/ui';
import { useAuth } from '../auth/store';
import { birthDate, cleanUsername, typeDate, usernameError } from '../auth/validation';
import { pickPhoto, uploadPhoto } from './photo';

export function Choice<V extends string>({ label, options, value, onChange }: { label: string; options: [V, string][]; value: V; onChange: (v: V) => void }) {
  const c = useTheme();
  return <View style={{ gap: 8 }}><Txt dim style={{ fontSize: 14 }}>{label}</Txt><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{options.map(([v, t]) => <Pressable key={v} accessibilityRole="radio" accessibilityState={{ checked: v === value }} onPress={() => onChange(v)} style={{ minHeight: 44, paddingHorizontal: 15, borderRadius: 14, justifyContent: 'center', backgroundColor: v === value ? c.main : c.bg2 }}><Txt bold style={{ color: v === value ? c.onMain : c.text, fontSize: 15 }}>{t}</Txt></Pressable>)}</View></View>;
}

export function ProfileSetup() {
  const c = useTheme(), { session, refresh, signOut } = useAuth(), { mode, setMode } = useThemeStore(), meta = session?.user.user_metadata;
  const [step, setStep] = useState(0), [name, setName] = useState<string>(meta?.full_name ?? meta?.name ?? ''), [user, setUser] = useState(''), [free, setFree] = useState<boolean | null>(null);
  const [birth, setBirth] = useState(''), [bio, setBio] = useState(''), [photo, setPhoto] = useState<string | null>(null), [who, setWho] = useState<'everyone' | 'friends'>('friends'), [busy, setBusy] = useState(false), [seen, setSeen] = useState(false);
  const ue = usernameError(user), b = birthDate(birth), ne = name.trim().length < 2 ? 'Entrez au moins 2 lettres.' : '';
  useEffect(() => {
    setFree(null);
    if (ue) return;
    let on = true;
    const t = setTimeout(async () => { const { data, error } = await supabase.rpc('username_available', { u: user }); if (on && !error) setFree(data as boolean); }, 400);
    return () => { on = false; clearTimeout(t); };
  }, [user, ue]);
  const next = () => { setSeen(true); if (!ne && !ue && free !== false && b.iso) setStep(1); };
  const choose = async () => { try { const u = await pickPhoto(); if (u) setPhoto(u); } catch { Alert.alert('Photo impossible à ouvrir', 'Essayez avec une autre image.'); } };
  const finish = async () => {
    setBusy(true);
    const uid = session!.user.id, { error } = await supabase.rpc('complete_onboarding', { p_name: name, p_username: user, p_birth: b.iso, p_bio: bio });
    if (error && !/déjà créé/.test(error.message)) { setBusy(false); if (/indisponible/.test(error.message)) { setFree(false); setStep(0); } return Alert.alert('Profil non enregistré', /identifiant|13 ans|nom/.test(error.message) ? error.message : 'Vérifiez votre connexion et réessayez.'); }
    // Le compte existe : une photo ou un réglage raté ne doit pas bloquer l'entrée
    const pr = await supabase.from('privacy_settings').update({ messages: who, calls: who }).eq('user_id', uid);
    const pf = await supabase.from('user_settings').update({ prefs: { theme: mode }, updated_at: new Date().toISOString() }).eq('user_id', uid);
    let bad = !!pr.error || !!pf.error;
    if (photo) try { await uploadPhoto(uid, photo); } catch { bad = true; }
    if (bad) Alert.alert('Profil créé', "La photo ou une préférence n'a pas été enregistrée. Vous pourrez la modifier dans votre profil.");
    await refresh();
    setBusy(false);
  };
  if (step === 0) return (
    <Page>
      <Title>Votre profil</Title>
      <Field label="Nom" value={name} onChangeText={setName} maxLength={60} autoComplete="name" error={seen ? ne : ''} />
      <Field label="Identifiant" value={user} onChangeText={(v) => setUser(cleanUsername(v))} autoCapitalize="none" autoCorrect={false} placeholder="ezechiel" error={free === false ? 'Cet identifiant est déjà pris.' : seen ? ue : ''} hint={free ? `@${user} est disponible` : 'Vos amis vous trouveront avec @identifiant'} />
      <Field label="Date de naissance" value={birth} onChangeText={(v) => setBirth(typeDate(v))} keyboardType="number-pad" placeholder="JJ/MM/AAAA" error={seen ? b.error : ''} hint="Jamais visible des autres" />
      <Button label="Continuer" onPress={next} /><Button label="Se déconnecter" kind="link" onPress={() => void signOut()} />
    </Page>
  );
  return (
    <Page onBack={() => setStep(0)}>
      <Title>Encore un détail</Title>
      <Pressable accessibilityRole="button" accessibilityLabel="Choisir une photo de profil" onPress={() => void choose()} style={{ alignSelf: 'center', width: 124, height: 124, borderRadius: 62, backgroundColor: c.bg2, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>{photo ? <Image source={{ uri: photo }} style={{ width: 124, height: 124 }} /> : <Camera size={34} color={c.main} />}</Pressable>
      <Txt dim style={{ textAlign: 'center' }}>{photo ? 'Touchez pour changer' : 'Ajouter une photo, facultatif'}</Txt>
      <Field label="Biographie, facultatif" value={bio} onChangeText={setBio} maxLength={160} multiline />
      <Choice label="Apparence" value={mode} onChange={setMode} options={[['auto', 'Système'], ['light', 'Clair'], ['dark', 'Sombre']] as [Mode, string][]} />
      <Choice label="Qui peut vous écrire et vous appeler ?" value={who} onChange={setWho} options={[['friends', 'Mes amis'], ['everyone', 'Tout le monde']]} />
      <Txt dim style={{ fontSize: 14 }}>Avant 18 ans, seuls vos amis peuvent vous contacter, quel que soit ce choix.</Txt>
      <Button label="Entrer dans Vynex" busy={busy} onPress={() => void finish()} />
    </Page>
  );
}
