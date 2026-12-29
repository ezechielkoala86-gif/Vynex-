import { Camera, UserRound } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { supabase } from '../../core/supabase';
import { toast, why } from '../../core/dialog';
import { useTheme, useThemeStore } from '../../core/theme';
import { Button, Field, Page, Txt } from '../../core/ui';
import { Steps } from '../auth/AuthScreens';
import { useAuth } from '../auth/store';
import { birthDate, cleanUsername, typeDate, usernameError } from '../auth/validation';
import { pickPhoto, uploadPhoto } from './photo';

export function Choice<V extends string>({ label, options, value, onChange }: { label: string; options: [V, string][]; value: V; onChange: (v: V) => void }) {
  const c = useTheme();
  return <View style={{ gap: 8 }}><Txt dim style={{ fontSize: 14 }}>{label}</Txt><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{options.map(([v, t]) => <Pressable key={v} accessibilityRole="radio" accessibilityState={{ checked: v === value }} onPress={() => onChange(v)} style={{ minHeight: 44, paddingHorizontal: 15, borderRadius: 14, justifyContent: 'center', backgroundColor: v === value ? c.fill : c.bg2 }}><Txt bold style={{ color: v === value ? c.onMain : c.text, fontSize: 15 }}>{t}</Txt></Pressable>)}</View></View>;
}

/** Dernière étape de l'inscription : photo, nom, identifiant, âge, et qui peut écrire. */
export function ProfileSetup() {
  const c = useTheme(), { session, refresh, signOut } = useAuth(), { mode } = useThemeStore();
  const [name, setName] = useState(''), [typed, setTyped] = useState<string | null>(null), [free, setFree] = useState<boolean | null>(null);
  const [birth, setBirth] = useState(''), [photo, setPhoto] = useState<string | null>(null), [who, setWho] = useState<'everyone' | 'friends'>('everyone'), [busy, setBusy] = useState(false), [seen, setSeen] = useState(false);
  // Tant que la personne n'a pas écrit son identifiant, il suit son nom
  const user = typed ?? cleanUsername(name.trim().replace(/\s+/g, '.')), ue = usernameError(user), b = birthDate(birth), ne = name.trim().length < 2 ? 'Entrez au moins 2 lettres.' : '';
  useEffect(() => {
    setFree(null);
    if (ue) return;
    let on = true;
    const t = setTimeout(async () => { const { data, error } = await supabase.rpc('username_available', { u: user }); if (on && !error) setFree(data as boolean); }, 400);
    return () => { on = false; clearTimeout(t); };
  }, [user, ue]);
  const choose = async () => { try { const u = await pickPhoto(); if (u) setPhoto(u); } catch { toast('Photo impossible à ouvrir. Essayez avec une autre image.'); } };
  const finish = async () => {
    setSeen(true); if (ne || ue || free === false || !b.iso) return;
    setBusy(true);
    const uid = session!.user.id, { error } = await supabase.rpc('complete_onboarding', { p_name: name, p_username: user, p_birth: b.iso });
    if (error && !/déjà créé/.test(error.message)) { setBusy(false); if (/indisponible/.test(error.message)) return setFree(false); return toast(why(error)); }
    // Le compte existe : une photo ou un réglage raté ne doit pas bloquer l'entrée
    const pr = await supabase.from('privacy_settings').update({ messages: who, calls: who }).eq('user_id', uid);
    const pf = await supabase.from('user_settings').update({ prefs: { theme: mode }, updated_at: new Date().toISOString() }).eq('user_id', uid);
    let bad = !!pr.error || !!pf.error;
    if (photo) try { await uploadPhoto(uid, photo); } catch { bad = true; }
    if (bad) toast('Profil créé. La photo ou une préférence n\'a pas été enregistrée, vous pourrez la modifier dans vos réglages.');
    await refresh();
    setBusy(false);
  };
  return (
    <Page><Steps at={3} />
      <View style={{ alignItems: 'center', gap: 8, marginBottom: 6 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Choisir une photo de profil" onPress={() => void choose()} style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>
          <View style={{ width: 112, height: 112, borderRadius: 56, backgroundColor: c.bg2, borderWidth: 2, borderColor: photo ? c.main : c.line, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>{photo ? <Image source={{ uri: photo }} style={{ width: 112, height: 112 }} /> : <UserRound size={46} color={c.dim} strokeWidth={1.5} />}</View>
          <View style={{ position: 'absolute', right: 0, bottom: 2, width: 36, height: 36, borderRadius: 18, borderWidth: 3, borderColor: c.bg, backgroundColor: c.fill, alignItems: 'center', justifyContent: 'center' }}><Camera size={17} color={c.onMain} /></View>
        </Pressable>
        <Txt bold style={{ fontSize: 24, lineHeight: 31 }}>Votre profil</Txt><Txt dim style={{ textAlign: 'center' }}>C'est ce que verront vos contacts.</Txt>
      </View>
      <Field label="Nom" value={name} onChangeText={setName} maxLength={60} autoComplete="name" error={seen ? ne : ''} />
      <Field label="Identifiant" value={user} onChangeText={(v) => setTyped(cleanUsername(v))} autoCapitalize="none" autoCorrect={false} placeholder="awa.traore" error={free === false ? 'Cet identifiant est déjà pris.' : seen ? ue : ''} hint={free ? `@${user} est disponible` : 'On vous trouve aussi avec @identifiant'} />
      <Field label="Date de naissance" value={birth} onChangeText={(v) => setBirth(typeDate(v))} keyboardType="number-pad" placeholder="JJ/MM/AAAA" error={seen ? b.error : ''} hint="Jamais visible des autres" />
      <Choice label="Qui peut vous écrire et vous appeler ?" value={who} onChange={setWho} options={[['everyone', 'Tout le monde'], ['friends', 'Mes amis seulement']]} />
      <Txt dim style={{ fontSize: 14 }}>Avant 18 ans, seuls vos amis peuvent vous contacter, quel que soit ce choix.</Txt>
      <Button label="Entrer dans Vynex" busy={busy} onPress={() => void finish()} /><Button label="Se déconnecter" kind="link" onPress={() => void signOut()} />
    </Page>
  );
}
