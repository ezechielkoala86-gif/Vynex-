import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, View } from 'react-native';
import { api } from '../../core/api';
import { fetchProfiles } from '../../core/profiles';
import { useThemeStore, type Mode } from '../../core/theme';
import { Button, Field, Txt } from '../../core/ui';
import { useAuth } from '../auth/store';
import { Avatar } from '../calls/ui';
import { pickPhoto, uploadPhoto } from './photo';
import { Choice } from './ProfileSetup';

export function MyProfile({ me }: { me: string }) {
  const qc = useQueryClient(), signOut = useAuth((s) => s.signOut), { mode, setMode } = useThemeStore(), [busy, setBusy] = useState(''), [del, setDel] = useState(false), [word, setWord] = useState('');
  const q = useQuery({ queryKey: ['profile', me], queryFn: async () => (await fetchProfiles([me])).get(me)! });
  const photo = async () => { try { const u = await pickPhoto(); if (!u) return; setBusy('photo'); await uploadPhoto(me, u); await qc.invalidateQueries({ queryKey: ['profile', me] }); } catch { Alert.alert('Photo non enregistrée', 'Vérifie ta connexion et réessaie.'); } finally { setBusy(''); } };
  const remove = async () => { setBusy('del'); try { await api('DELETE', '/account', { confirm: 'SUPPRIMER' }); await signOut(); } catch (e) { Alert.alert('Compte non supprimé', (e as Error).message); setBusy(''); } };
  if (q.isPending) return <ActivityIndicator style={{ marginTop: 40 }} />;
  if (q.isError) return <View style={{ padding: 20, gap: 12 }}><Txt>Profil indisponible.</Txt><Button label="Réessayer" kind="soft" onPress={() => void q.refetch()} /></View>;
  return (
    <ScrollView contentContainerStyle={{ padding: 20, gap: 16 }} keyboardShouldPersistTaps="handled">
      <View style={{ alignItems: 'center', gap: 6 }}><Avatar p={q.data} size={112} /><Txt bold style={{ fontSize: 22, lineHeight: 28 }}>{q.data.name}</Txt><Txt dim>{`@${q.data.username}`}</Txt>{!!q.data.bio && <Txt style={{ textAlign: 'center' }}>{q.data.bio}</Txt>}</View>
      <Button label="Changer de photo" kind="soft" busy={busy === 'photo'} onPress={() => void photo()} />
      <Choice label="Apparence" value={mode} onChange={setMode} options={[['auto', 'Système'], ['light', 'Clair'], ['dark', 'Sombre']] as [Mode, string][]} />
      <Button label="Se déconnecter" kind="soft" onPress={() => Alert.alert('Se déconnecter ?', '', [{ text: 'Annuler' }, { text: 'Se déconnecter', style: 'destructive', onPress: () => void signOut() }])} />
      {del ? <><Txt>Ton compte, tes messages et tes photos seront effacés pour toujours.</Txt><Field label="Écris SUPPRIMER pour confirmer" value={word} onChangeText={setWord} autoCapitalize="characters" /><Button label="Supprimer pour toujours" kind="danger" busy={busy === 'del'} disabled={word.trim().toUpperCase() !== 'SUPPRIMER'} onPress={() => void remove()} /><Button label="Annuler" kind="link" onPress={() => { setDel(false); setWord(''); }} /></> : <Button label="Supprimer mon compte" kind="danger" onPress={() => setDel(true)} />}
    </ScrollView>
  );
}
