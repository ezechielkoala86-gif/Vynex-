import { CircleDashed, Eye, ImageIcon, Plus, Send, Trash2, X } from '../../core/icones';
import { useEffect, useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ok, quick, reload, useLink, usePeople, usePicture } from '../../core/db';
import { Pic } from '../../core/pic';
import { attempt, confirm, sheet } from '../../core/dialog';
import { useNav, type S } from '../../core/nav';
import { ago } from '../../core/profiles';
import { supabase } from '../../core/supabase';
import { useTheme } from '../../core/theme';
import { Calm, Button, Chips, Empty, Field, Head, Ico, Screen, Txt } from '../../core/ui';
import { useCalls } from '../calls/CallProvider';
import { Avatar } from '../calls/ui';
import { openDirect } from '../messages/data';
import { pickMedia, proofOf, takePhoto, type Picked } from '../messages/media';
import { sendMedia, useOutbox, useUp } from '../messages/outbox';
import { Film } from '../messages/parts';
import { report } from '../people/actions';
import { PersonRow } from '../people/Picker';
import { holdReady, readyFile } from './ready';
import { BGS, Ring, useStories, type Story } from './data';

export function Stories({ navigation: n }: S<'Stories'>) {
  const c = useTheme(), { me } = useCalls(), { q, mine, others } = useStories(), views = new Set(mine?.items.flatMap((s) => s.story_views.map((v) => v.user_id)).filter((u) => u !== me)).size;
  return (
    <Screen title="Stories" onBack={() => n.goBack()} right={<Ico icon={Plus} label="Nouvelle story" on={() => n.navigate('StoryNew')} color={c.main} />}><ScrollView contentContainerStyle={{ paddingVertical: 10 }}>
      <Pressable accessibilityRole="button" onPress={() => (mine ? n.navigate('StoryView', { user: me }) : n.navigate('StoryNew'))} style={{ flexDirection: 'row', alignItems: 'center', gap: 13, paddingHorizontal: 18, paddingVertical: 10 }}><Ring on={!!mine}><Avatar p={mine?.p ?? { id: me, name: 'Moi' }} size={50} /></Ring><View style={{ flex: 1 }}><Txt bold>Ma story</Txt><Txt dim style={{ fontSize: 14 }}>{mine ? `${mine.items.length} en ligne, ${views} vue${views > 1 ? 's' : ''}` : 'Touchez pour publier, visible 24 heures'}</Txt></View></Pressable>
      <View style={{ paddingHorizontal: 14 }}><Head>Récentes</Head></View>
      {others.map((s) => <Pressable key={s.user} accessibilityRole="button" onPress={() => n.navigate('StoryView', { user: s.user })} style={{ flexDirection: 'row', alignItems: 'center', gap: 13, paddingHorizontal: 18, paddingVertical: 9 }}><Ring on={!s.seen}><Avatar p={s.p} size={50} /></Ring><View style={{ flex: 1 }}><Txt bold n={1}>{s.p?.name ?? 'Utilisateur'}</Txt><Txt dim style={{ fontSize: 14 }}>{ago(s.items.at(-1)!.created_at)}</Txt></View></Pressable>)}
      {!others.length && <Empty q={q} icon={CircleDashed} title="Aucune story récente" text="Celles de vos amis apparaîtront ici pendant 24 heures." />}
    </ScrollView></Screen>
  );
}
/** Rangée du haut de l'onglet Canaux : publier, revoir la sienne, ouvrir celles des amis. */
export function StoryRow() {
  const c = useTheme(), n = useNav(), { me } = useCalls(), { mine, others } = useStories(), my = usePeople([me]).data?.get(me);
  const one = (key: string, label: string, name: string, p: Parameters<typeof Avatar>[0]['p'], on: boolean, go: () => void, plus?: boolean) => <Pressable key={key} accessibilityRole="button" accessibilityLabel={label} onPress={go} style={({ pressed }) => ({ width: 76, alignItems: 'center', gap: 4, opacity: pressed ? 0.6 : 1 })}><View><Ring on={on}><Avatar p={p} size={54} /></Ring>{plus && <View style={{ position: 'absolute', right: 0, bottom: 0, width: 24, height: 24, borderRadius: 12, backgroundColor: c.fill, borderWidth: 2, borderColor: c.bg, alignItems: 'center', justifyContent: 'center' }}><Plus size={14} color={c.onMain} strokeWidth={3} /></View>}</View><Txt n={1} style={{ fontSize: 13, textAlign: 'center' }}>{name}</Txt></Pressable>;
  return <View><View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 16, paddingRight: 8 }}><Txt bold style={{ fontSize: 15 }}>Stories</Txt><Pressable accessibilityRole="button" accessibilityLabel="Toutes les stories" onPress={() => n.navigate('Stories')} style={{ minHeight: 44, paddingHorizontal: 8, justifyContent: 'center' }}><Txt style={{ color: c.main, fontSize: 14 }}>Tout voir</Txt></Pressable></View>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingHorizontal: 10, paddingBottom: 10 }}>
      {one('new', 'Publier une story', 'Publier', my ?? { id: me, name: 'Moi' }, false, () => n.navigate('StoryNew'), true)}
      {mine && one('mine', 'Voir ma story', 'Ma story', mine.p ?? my, true, () => n.navigate('StoryView', { user: me }))}
      {others.map((s) => one(s.user, `Story de ${s.p?.name ?? 'Utilisateur'}`, s.p?.name.split(' ')[0] ?? 'Utilisateur', s.p, !s.seen, () => n.navigate('StoryView', { user: s.user })))}
    </ScrollView></View>;
}
const TINTS: [string, string][] = [['', 'Aucun'], ['rgba(255,150,60,0.22)', 'Chaud'], ['rgba(50,120,255,0.22)', 'Froid'], ['rgba(200,60,150,0.2)', 'Rose'], ['rgba(0,0,0,0.35)', 'Sombre']];
export function StoryNew({ navigation: n }: S<'StoryNew'>) {
  const c = useTheme(), { me } = useCalls(), [k, setK] = useState<'text' | 'media' | 'poll'>('text'), [t, setT] = useState(''), [bg, setBg] = useState(BGS[0]), [m, setM] = useState<Picked | null>(null), [o, setO] = useState(['', '']), [tintV, setTint] = useState(''), [busy, setBusy] = useState(false), up = useUp((s) => s.story);
  const opts = o.map((x) => x.trim()).filter(Boolean), good = k === 'text' ? !!t.trim() : k === 'media' ? !!m : !!t.trim() && opts.length > 1;
  const go = async () => { setBusy(true); useUp.setState({ story: undefined as never }); const sent = await attempt(async () => {
    let path: string | null = null;
    if (k === 'media' && m) { path = `${me}/${Date.now()}.${m.kind === 'video' ? 'mp4' : ({ 'image/png': 'png', 'image/webp': 'webp' } as Record<string, string>)[m.file.mime] ?? 'jpg'}`; await sendMedia('stories', 'story', path, { ...m.file, ...(m.kind === 'video' && { mime: 'video/mp4' }) }); }
    const { error } = await supabase.from('stories').insert({ kind: k === 'media' ? m!.kind : k, body: t.trim(), media_path: path, ...(m?.kind === 'video' && k === 'media' && m.file.thumb && { thumb: m.file.thumb }), style: { bg, ...(k === 'poll' && { options: opts }), ...(tintV && k === 'media' && { tint: tintV }) } });
    if (error) { if (path) await supabase.storage.from('stories').remove([path]); throw error; }
    await reload('stories');
  }, 'Story publiée pour 24 heures'); if (sent) n.goBack(); else setBusy(false); };
  return (
    <Screen title="Nouvelle story" onBack={() => n.goBack()} scroll>
      <View style={{ marginHorizontal: -16 }}><Chips value={k} on={setK} options={[['text', 'Texte'], ['media', 'Photo ou vidéo'], ['poll', 'Sondage']]} /></View>
      {k === 'media' && <><View style={{ height: 330, borderRadius: 16, backgroundColor: c.bg2, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>{!m ? <><ImageIcon size={34} color={c.dim} /><Txt dim>Aucune photo choisie</Txt></> : m.kind === 'video' ? <Film url={m.file.uri} loop /> : <Pic uri={m.file.uri} style={{ width: '100%', height: '100%' }} fit="contain" label="Aperçu" />}{!!tintV && m && <View pointerEvents="none" style={{ position: 'absolute', inset: 0, backgroundColor: tintV }} />}</View>
        <View style={{ flexDirection: 'row', gap: 10 }}><Button label="Galerie" kind="soft" style={{ flex: 1 }} onPress={() => void attempt(async () => { const [x] = await pickMedia(['images', 'videos'], false, true); if (x) setM(x); })} /><Button label="Appareil photo" kind="soft" style={{ flex: 1 }} onPress={() => void attempt(async () => { const [x] = await takePhoto(true, true); if (x) setM(x); })} /></View>
        {m && <><Head>Filtre</Head><View style={{ marginHorizontal: -16 }}><Chips value={tintV} on={setTint} options={TINTS} /></View></>}<Field label="Texte, facultatif" value={t} onChangeText={setT} maxLength={200} /></>}
      {k !== 'media' && <><View style={{ minHeight: 250, borderRadius: 16, backgroundColor: bg, padding: 22, justifyContent: 'center' }}><TextInput accessibilityLabel={k === 'poll' ? 'Question' : 'Texte de la story'} value={t} onChangeText={setT} placeholder={k === 'poll' ? 'Votre question' : 'Quoi de neuf ?'} placeholderTextColor="rgba(255,255,255,0.75)" multiline maxLength={k === 'poll' ? 200 : 500} style={{ color: '#fff', fontSize: 25, textAlign: 'center', fontFamily: 'Inter_600SemiBold' }} /></View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'center' }}>{BGS.map((x, i) => <Pressable key={x} accessibilityRole="radio" accessibilityLabel={`Couleur ${i + 1}`} accessibilityState={{ checked: bg === x }} onPress={() => setBg(x)} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: x, borderWidth: bg === x ? 4 : 0, borderColor: c.isDark ? '#fff' : '#B4BAFF' }} />)}</View></>}
      {k === 'poll' && <>{o.map((v, i) => <Field key={i} label={`Réponse ${i + 1}`} value={v} onChangeText={(x) => setO(o.map((y, j) => (j === i ? x : y)))} maxLength={60} />)}{o.length < 4 && <Button label="Ajouter une réponse" kind="soft" onPress={() => setO([...o, ''])} />}</>}
      {busy && up !== undefined && <Txt dim style={{ textAlign: 'center' }}>{`Envoi ${up} %. Gardez cette page ouverte.`}</Txt>}
      <Button label="Publier" busy={busy} disabled={!good} onPress={() => void go()} />
      <Pressable accessibilityRole="button" onPress={() => n.navigate('Settings', { page: 'confidentialite' })} style={{ minHeight: 44, justifyContent: 'center' }}><Txt style={{ color: c.main, textAlign: 'center' }}>Choisir qui voit mes stories</Txt></Pressable>
    </Screen>
  );
}
export function StoryView({ navigation: n, route: { params: { user } } }: S<'StoryView'>) {
  const { me } = useCalls(), st = useStories(), g = user === me ? st.mine : st.others.find((x) => x.user === user), items = g?.items ?? [], [i, setI] = useState(() => 0), [k, setK] = useState(0), [hold, setHold] = useState(false), [t, setT] = useState(''), s = items[Math.min(i, items.length - 1)], film = s?.kind === 'video', file = useMemo(() => readyFile(s), [s?.id]), vid = useLink('stories', s?.media_path, film && !file), pic = usePicture('stories', s?.media_path, !film), src = film ? vid : pic, url = film ? file ?? vid.data : pic.data, own = user === me, started = useRef(false);
  useEffect(() => { if (!started.current && items.length) { started.current = true; const first = items.findIndex((x) => !x.story_views.some((v) => v.user_id === me)); if (first > 0) setI(first); } }, [items.length]);
  useEffect(() => { holdReady(film && !file); return () => holdReady(false); }, [s?.id]);
  const go = (d: number) => { setK(0); if (i + d >= items.length) return n.goBack(); setI(Math.max(0, i + d)); };
  useEffect(() => { if (s && !own && !s.story_views.some((v) => v.user_id === me)) void supabase.from('story_views').insert({ story_id: s.id, user_id: me }).then(() => reload('stories')); }, [s?.id]);
  const wait = !!s?.media_path && !url;
  useEffect(() => { if (!s || hold || wait || film || t) return; const x = setInterval(() => setK((v) => v + 0.02), s.kind === 'poll' ? 180 : 120); return () => clearInterval(x); }, [s?.id, hold, wait, film, !!t]);
  useEffect(() => { if (k >= 1) go(1); }, [k]);
  if (!s || !g) return <View style={{ flex: 1, backgroundColor: '#07071F' }}><SafeAreaView style={{ flex: 1 }}><View style={{ padding: 14 }}><Ico icon={X} label="Fermer" on={() => n.goBack()} color="#fff" bg="rgba(255,255,255,0.18)" /></View><View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>{st.q.isPending ? <Calm light /> : <Txt style={{ color: '#fff' }}>Cette story n'est plus disponible.</Txt>}</View></SafeAreaView></View>;
  const react = (emoji: string | null, choice: number | null) => attempt(() => { const old = s.story_reactions.find((r) => r.user_id === me), mine = { user_id: me, emoji: emoji ?? old?.emoji ?? null, poll_choice: choice ?? old?.poll_choice ?? null }; return quick([[['stories'], (l: Story[]) => l.map((x) => (x.id === s.id ? { ...x, story_reactions: [...x.story_reactions.filter((r) => r.user_id !== me), mine] } : x))]], async () => { await supabase.from('story_reactions').delete().eq('story_id', s.id).eq('user_id', me); const { error } = await supabase.from('story_reactions').insert({ story_id: s.id, ...mine }); if (error) throw error; }); }, choice === null ? 'Réaction envoyée' : undefined);
  const answer = () => attempt(async () => { const id = await openDirect(user); useOutbox.getState().add({ me, conv: id, kind: 'text', body: `Réponse à votre story${s.body ? ` « ${s.body.slice(0, 60)} »` : ''} : ${t.trim()}` }); setT(''); }, 'Réponse envoyée en privé');
  const mine = s.story_reactions.find((r) => r.user_id === me)?.poll_choice, voted = own || mine != null, total = s.story_reactions.filter((r) => r.poll_choice !== null).length, seenBy = s.story_views.filter((v) => v.user_id !== me);
  return (
    <View style={{ flex: 1, backgroundColor: s.media_path ? '#050514' : s.style.bg ?? BGS[0] }}>
      {film && !!s.thumb && <Pic key={`t${s.id}`} uri={`data:image/jpeg;base64,${s.thumb}`} style={{ position: 'absolute', inset: 0 }} fit="contain" />}
      {s.media_path && url && <View style={{ position: 'absolute', inset: 0 }}>{film ? <Film key={s.id} url={url} soft={s.thumb ? `data:image/jpeg;base64,${s.thumb}` : undefined} onEnd={() => go(1)} /> : <Pic uri={url} style={{ width: '100%', height: '100%' }} fit="contain" label={s.body || 'Story'} />}{!!s.style.tint && <View pointerEvents="none" style={{ position: 'absolute', inset: 0, backgroundColor: s.style.tint }} />}</View>}
      <View style={{ position: 'absolute', inset: 0, flexDirection: 'row' }}>{[-1, 1].map((d) => <Pressable key={d} accessibilityRole="button" accessibilityLabel={d < 0 ? 'Story précédente' : 'Story suivante'} onPressIn={() => setHold(true)} onPressOut={() => setHold(false)} onPress={() => go(d)} style={{ flex: d < 0 ? 1 : 2 }} />)}</View>
      <SafeAreaView style={{ flex: 1 }} pointerEvents="box-none"><KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'} pointerEvents="box-none">
        <View style={{ flexDirection: 'row', gap: 4, padding: 12 }} pointerEvents="none">{items.map((x, j) => <View key={x.id} style={{ flex: 1, height: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.35)' }}><View style={{ width: `${(j < i ? 1 : j > i ? 0 : film ? 1 : Math.min(1, k)) * 100}%`, height: 3, borderRadius: 2, backgroundColor: '#fff' }} /></View>)}</View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 14 }}><Avatar p={g.p} size={42} /><View style={{ flex: 1 }}><Txt bold n={1} style={{ color: '#fff' }}>{own ? 'Ma story' : g.p?.name ?? ''}</Txt><Txt style={{ color: '#fff', fontSize: 13 }}>{ago(s.created_at)}</Txt></View>
          {own ? <Ico icon={Trash2} label="Supprimer cette story" on={() => { setHold(true); confirm('Supprimer cette story ?', '', 'Supprimer', () => attempt(async () => { ok(await supabase.from('stories').delete().eq('id', s.id).select('id')); if (s.media_path) await supabase.storage.from('stories').remove([s.media_path]); await reload('stories'); if (items.length < 2) n.goBack(); }, 'Story supprimée')); }} color="#fff" bg="rgba(20,20,28,0.5)" /> : <Pressable accessibilityRole="button" onPress={() => { setHold(true); report('story', s.id, s.kind === 'image' && s.media_path ? () => proofOf('stories', s.media_path!) : undefined); setTimeout(() => setHold(false), 400); }} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 }}><Txt style={{ color: '#fff', fontSize: 14 }}>Signaler</Txt></Pressable>}<Ico icon={X} label="Fermer" on={() => n.goBack()} color="#fff" bg="rgba(20,20,28,0.5)" /></View>
        <View style={{ flex: 1, justifyContent: s.media_path ? 'flex-end' : 'center', padding: 26, gap: 14 }} pointerEvents="box-none">{wait && (src.isError ? <Button label="Réessayer" kind="soft" onPress={() => void src.refetch()} /> : <Calm light />)}{!!s.body && <Txt bold style={{ color: '#fff', textAlign: 'center', fontSize: s.media_path ? 19 : 28, lineHeight: s.media_path ? 26 : 38, ...(s.media_path && { backgroundColor: 'rgba(0,0,0,0.5)', borderRadius: 14, padding: 10 }) }}>{s.body}</Txt>}
          {s.kind === 'poll' && s.style.options?.map((x, j) => { const v = s.story_reactions.filter((r) => r.poll_choice === j).length; return <Pressable key={j} accessibilityRole="radio" accessibilityState={{ checked: mine === j }} disabled={own} onPress={() => void react(null, j)} style={{ minHeight: 52, borderRadius: 17, backgroundColor: 'rgba(255,255,255,0.22)', borderWidth: mine === j ? 2 : 0, borderColor: '#fff', paddingHorizontal: 16, alignItems: 'center', flexDirection: 'row' }}><Txt bold style={{ color: '#fff', flex: 1 }}>{x}</Txt>{own && <Txt style={{ color: '#fff' }}>{`${total ? Math.round((v / total) * 100) : 0} %`}</Txt>}</Pressable>; })}{s.kind === 'poll' && voted && !own && <Txt style={{ color: '#fff', textAlign: 'center', fontSize: 14 }}>Vote envoyé. Seul l'auteur voit les résultats.</Txt>}</View>
        {own ? <Pressable accessibilityRole="button" onPress={() => { setHold(true); sheet({ title: `Vue par ${seenBy.length}`, body: () => <Seen s={s} me={me} /> }); setTimeout(() => setHold(false), 400); }} style={{ minHeight: 60, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' }}><Eye size={20} color="#fff" /><Txt bold style={{ color: '#fff' }}>{`${seenBy.length} vue${seenBy.length > 1 ? 's' : ''}`}</Txt></Pressable>
          : <View style={{ padding: 12, gap: 8 }}><View style={{ flexDirection: 'row', justifyContent: 'center', gap: 6 }}>{['❤️', '😂', '😮', '👏', '🔥', '😢'].map((e) => <Pressable key={e} accessibilityRole="button" accessibilityLabel={`Réagir ${e}`} onPress={() => void react(e, null)} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}><Txt style={{ fontSize: 27, lineHeight: 36 }}>{e}</Txt></Pressable>)}</View><View style={{ flexDirection: 'row', gap: 8 }}><TextInput accessibilityLabel="Répondre en privé" value={t} onChangeText={setT} placeholder="Répondre en privé…" placeholderTextColor="rgba(255,255,255,0.8)" style={{ flex: 1, minHeight: 48, borderRadius: 16, paddingHorizontal: 18, color: '#fff', backgroundColor: 'rgba(20,20,28,0.55)', fontSize: 16, fontFamily: 'Inter_400Regular' }} /><Ico icon={Send} label="Envoyer la réponse" on={() => void answer()} off={!t.trim()} color="#fff" bg="rgba(20,20,28,0.55)" size={48} /></View></View>}
      </KeyboardAvoidingView></SafeAreaView>
    </View>
  );
}
function Seen({ s, me }: { s: Story; me: string }) {
  const list = s.story_views.filter((v) => v.user_id !== me), people = usePeople(list.map((v) => v.user_id)).data;
  if (!list.length) return <Empty title="Personne pour le moment" />;
  return <View style={{ marginHorizontal: -16 }}>{list.map((v) => { const r = s.story_reactions.find((x) => x.user_id === v.user_id); return <PersonRow key={v.user_id} p={people?.get(v.user_id)} sub={ago(v.viewed_at)} right={<Txt style={{ fontSize: 22, lineHeight: 30 }}>{r?.emoji ?? ''}</Txt>} />; })}</View>;
}
