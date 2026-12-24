import { useQuery, useQueryClient } from '@tanstack/react-query';
import { randomUUID } from 'expo-crypto';
import { ArrowLeft, Phone, Send, Video } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, KeyboardAvoidingView, Platform, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Profile } from '../../core/profiles';
import { supabase } from '../../core/supabase';
import { useTheme } from '../../core/theme';
import { Button, Txt } from '../../core/ui';
import { useCalls } from '../calls/CallProvider';
import { Avatar, Round } from '../calls/ui';

type Msg = { id: string; sender_id: string | null; body: string; created_at: string; deleted_at: string | null };
/** Version simple, reprise de l'app existante. La messagerie complète arrive en phase 4. */
export function Chat({ p, draft, me, onBack }: { p: Profile; draft?: string; me: string; onBack: () => void }) {
  const c = useTheme(), qc = useQueryClient(), { start } = useCalls(), [text, setText] = useState(draft ?? ''), [busy, setBusy] = useState(false);
  const conv = useQuery({ queryKey: ['direct', p.id], queryFn: async () => { const { data, error } = await supabase.rpc('open_direct', { other: p.id }); if (error) throw error; return data as string; } });
  const id = conv.data, key = ['messages', id];
  const msgs = useQuery({ queryKey: key, enabled: !!id, queryFn: async () => { const { data, error } = await supabase.from('messages').select('id, sender_id, body, created_at, deleted_at').eq('conversation_id', id!).order('created_at', { ascending: false }).limit(100); if (error) throw error; void supabase.rpc('mark_read', { c: id }); return data as Msg[]; } });
  useEffect(() => {
    if (!id) return;
    const ch = supabase.channel(`chat-${id}`).on('postgres_changes', { event: '*', schema: 'public', table: 'messages', filter: `conversation_id=eq.${id}` }, () => void qc.invalidateQueries({ queryKey: key })).subscribe();
    return () => { void supabase.removeChannel(ch); };
  }, [id]);
  const send = async () => {
    const body = text.trim();
    if (!body || !id || busy) return;
    setBusy(true); setText('');
    const { error } = await supabase.rpc('send_message', { p_id: randomUUID(), p_conversation: id, p_body: body });
    setBusy(false);
    if (error) { setText((t) => t || body); Alert.alert('Message non envoyé', /refusé/.test(error.message) ? "Cette personne n'accepte pas tes messages." : /trop de/.test(error.message) ? error.message : 'Vérifie ta connexion.'); }
    void qc.invalidateQueries({ queryKey: key });
  };
  const bad = conv.isError || msgs.isError;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderBottomWidth: 1, borderColor: c.line }}><Round icon={ArrowLeft} label="Retour" onPress={onBack} size={44} color={c.main} /><Avatar p={p} size={44} /><View style={{ flex: 1 }}><Txt bold n={1}>{p.name}</Txt></View><Round icon={Phone} label="Appel audio" onPress={() => start([p], false)} size={44} color={c.main} /><Round icon={Video} label="Appel vidéo" onPress={() => start([p], true)} size={44} color={c.main} /></View>
        {bad ? <View style={{ flex: 1, padding: 20, gap: 12 }}><Txt>Discussion indisponible. Cette personne a peut-être limité ses messages, ou ta connexion est coupée.</Txt><Button label="Réessayer" kind="soft" onPress={() => { void conv.refetch(); if (id) void msgs.refetch(); }} /></View> : msgs.isPending ? <ActivityIndicator style={{ flex: 1 }} /> : msgs.data.length ? (
          <FlatList inverted data={msgs.data} keyExtractor={(m) => m.id} contentContainerStyle={{ padding: 14, gap: 8 }} renderItem={({ item: m }) => { const mine = m.sender_id === me; return <View style={{ maxWidth: '82%', alignSelf: mine ? 'flex-end' : 'flex-start', borderRadius: 20, paddingHorizontal: 15, paddingVertical: 10, backgroundColor: mine ? c.main : c.bg2 }}><Txt style={{ color: mine ? c.onMain : c.text }}>{m.deleted_at ? 'Message supprimé' : m.body}</Txt></View>; }} />
        ) : <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><Txt dim>Écris le premier message.</Txt></View>}
        <View style={{ flexDirection: 'row', gap: 8, padding: 12 }}><TextInput style={{ flex: 1, backgroundColor: c.bg2, color: c.text, borderRadius: 24, paddingHorizontal: 18, paddingVertical: 13, fontSize: 16, maxHeight: 130, fontFamily: 'Inter_400Regular' }} value={text} onChangeText={setText} placeholder="Votre message…" placeholderTextColor={c.dim} accessibilityLabel="Message" maxLength={4000} multiline /><Round icon={Send} label="Envoyer" onPress={() => void send()} color={c.main} size={48} /></View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
