import { Bug, Lightbulb, LifeBuoy, Send, Square } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Platform, TextInput, View } from 'react-native';
import { why } from '../../core/dialog';
import type { S } from '../../core/nav';
import { usePrefs, useTheme } from '../../core/theme';
import { Card, Empty, Ico, Item, Line, Screen, Txt } from '../../core/ui';
import { streamAi, useServices, type AiMsg } from '../ai/api';
import { Markdown } from '../ai/Markdown';
import { report } from '../people/actions';

const ASKS = ['Comment créer un canal ?', 'Comment masquer mon numéro ?', 'Pourquoi je ne reçois pas les notifications ?', 'Comment changer de numéro ?'];
/** Assistance : répond seulement aux questions sur Vynex. Rien n'est enregistré, et aucune discussion n'est envoyée. */
export function Support({ navigation: n }: S<'Support'>) {
  const c = useTheme(), s = useServices(), linked = usePrefs((x) => x.ai), [m, setM] = useState<AiMsg[]>([]), [t, setT] = useState(''), [busy, setBusy] = useState(false), [bad, setBad] = useState(''), ctl = useRef<AbortController>(undefined), list = useRef<FlatList<AiMsg>>(null);
  useEffect(() => () => ctl.current?.abort(), []);
  const go = async (text: string) => {
    if (!text.trim() || busy) return; const next: AiMsg[] = [...m, { role: 'user', content: text.trim() }]; setT(''); setBad(''); setM(next); setBusy(true); ctl.current = new AbortController();
    try { await streamAi(next.slice(-12), { help: true, stop: ctl.current.signal, on: (x) => setM([...next, { role: 'assistant', content: x }]) }); } catch (e) { setBad(why(e)); } setBusy(false);
  };
  const team = <Card><Item icon={Bug} label="Signaler un problème" sub="Votre message est lu par l'équipe Vynex" on={() => report('bug')} /><Line inset={64} /><Item icon={Lightbulb} label="Proposer une idée" on={() => report('suggestion')} /></Card>;
  const off = (s.data && !s.data.ia) || !linked;
  return <Screen title="Assistance" sub="Réponses par l'IA, sur l'utilisation de Vynex" onBack={() => n.goBack()}>
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <FlatList ref={list} data={off ? [] : m} keyExtractor={(_, i) => String(i)} contentContainerStyle={{ padding: 16, gap: 14, flexGrow: 1 }} keyboardShouldPersistTaps="handled" onContentSizeChange={() => { if (m.length) list.current?.scrollToEnd({ animated: false }); }}
        ListEmptyComponent={off ? <View style={{ gap: 14 }}><Empty icon={LifeBuoy} title="L'assistant n'est pas disponible" text={linked ? 'Vynex AI n\'est pas activé pour le moment. Écrivez directement à l\'équipe.' : 'Vous avez déconnecté Vynex AI. Écrivez directement à l\'équipe, ou réactivez-le dans Intégrations.'} />{team}</View> : <View style={{ gap: 14 }}><Empty icon={LifeBuoy} title="Comment puis-je vous aider ?" text="Posez une question sur Vynex. Vos discussions ne sont pas envoyées à l'assistant." /><Card>{ASKS.map((x, i) => <View key={x}>{i > 0 && <Line inset={14} />}<Item label={x} on={() => void go(x)} /></View>)}</Card>{team}</View>}
        ListFooterComponent={<>{busy && m.at(-1)?.role === 'user' && <ActivityIndicator color={c.main} style={{ alignSelf: 'flex-start', margin: 6 }} accessibilityLabel="L'assistant réfléchit" />}{!!bad && <Txt style={{ color: c.danger }}>{bad}</Txt>}{!busy && m.length > 1 && <View style={{ marginTop: 6 }}><Txt dim style={{ fontSize: 14, marginBottom: 8 }}>Pas de réponse à votre question ?</Txt>{team}</View>}</>}
        renderItem={({ item: x }) => (x.role === 'user' ? <View style={{ alignSelf: 'flex-end', maxWidth: '86%', backgroundColor: c.bub, borderRadius: 18, borderBottomRightRadius: 5, paddingHorizontal: 13, paddingVertical: 9 }}><Txt style={{ color: '#fff' }}>{x.content}</Txt></View> : <Markdown text={x.content} />)} />
      {!off && <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6, padding: 8, borderTopWidth: 1, borderColor: c.line }}><TextInput accessibilityLabel="Votre question" value={t} onChangeText={setT} placeholder="Votre question sur Vynex…" placeholderTextColor={c.dim} multiline maxLength={1000} style={{ flex: 1, minWidth: 0, minHeight: 46, maxHeight: 120, borderRadius: 23, backgroundColor: c.field, paddingHorizontal: 16, paddingVertical: 11, color: c.text, fontSize: 16 * c.size, fontFamily: 'Inter_400Regular' }} />{busy ? <Ico icon={Square} label="Arrêter" on={() => ctl.current?.abort()} color={c.onMain} bg={c.fill} /> : <Ico icon={Send} label="Envoyer" on={() => void go(t)} off={!t.trim()} color={c.onMain} bg={c.fill} />}</View>}
    </KeyboardAvoidingView></Screen>;
}
