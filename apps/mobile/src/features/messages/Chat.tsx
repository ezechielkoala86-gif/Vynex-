import { useFocusEffect } from '@react-navigation/native';
import { setStringAsync } from 'expo-clipboard';
import { ArrowLeft, BellOff, BellRing, Check, CheckCheck, ChevronDown, CircleAlert, Clock, EllipsisVertical, Phone, PhoneMissed, Pin, Video, Languages } from 'lucide-react-native';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, FlatList, Image, KeyboardAvoidingView, Platform, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { alertes } from '../../core/alertes';
import { client, reload, rpc, usePicture, usePeople, usePulse } from '../../core/db';
import { attempt, confirm, sheet, toast } from '../../core/dialog';
import type { S } from '../../core/nav';
import { NetLine } from '../../core/NetLine';
import { dayName, hour, isOnline, seenText, type Profile } from '../../core/profiles';
import { supabase } from '../../core/supabase';
import { usePrefs, useTheme } from '../../core/theme';
import { Calm, Empty, Ico, Motif, SearchBar, Txt } from '../../core/ui';
import { showAi, transcribe, translate, useTranslate, withChat } from '../ai/tools';
import { PROMPTS } from '../ai/api';
import { pickAuto, useAutoLang, useAutoTranslate, useTranslated } from '../ai/auto';
import { useCalls } from '../calls/CallProvider';
import { Avatar, PlusMark } from '../calls/ui';
import { shareChannel } from '../channels/Channel';
import { subs, useChannels } from '../channels/data';
import { tallyOf } from '../channels/plan';
import { usePerms } from '../communities/data';
import { block, report } from '../people/actions';
import { Composer, type Send } from './Composer';
import { isMuted, preview, setState, titleOf, TTL, useConv, useInbox, useMessages, quickMsg, type Msg } from './data';
import { asMsg, retry, useOutbox, useUp, type Out, sentFiles } from './outbox';
import { readAll } from './direct';
import { keepFile } from './save';
import { LivePlace } from './live';
import { Once } from './once';
import { Clip, ContactCard, Doc, Photo, Place, Poll, Viewer, Voice } from './parts';
import { STICKERS } from './stickers';
import { hush } from './voice';

/** Discussion ouverte : pas de notification pour elle. */
export const opened: { id: string | null } = { id: null };
type Shown = Msg & { out?: Out };

export function Chat({ navigation: n, route: { params: { id, draft } } }: S<'Chat'>) {
  usePulse();
  const c = useTheme(), { me, start } = useCalls(), inbox = useInbox(), row = inbox.data?.find((x) => x.id === id), conv = useConv(id, me, row), v = conv.data;
  const msgs = useMessages(id, (v ? v.cleared_at : row?.cleared_at) ?? null, !!v || !!row), out = useOutbox((s) => s.list), queue = useMemo(() => out.filter((x) => x.conv === id && x.me === me), [out, id, me]);
  const server = useMemo(() => msgs.data?.pages.flat() ?? [], [msgs.data]), known = useMemo(() => new Set(server.map((m) => m.id)), [server]);
  const all: Shown[] = useMemo(() => [...queue.filter((o) => !known.has(o.id)).map(asMsg).reverse(), ...server], [queue, known, server]);
  const people = usePeople([...(v?.members.map((m) => m.user_id) ?? []), ...server.flatMap((m) => (m.sender_id ? [m.sender_id] : []))]).data, other = v?.type === 'direct' ? v.members.find((m) => m.user_id !== me)?.user_id : undefined, p = other ? people?.get(other) : undefined;
  const title = titleOf(v, me, people), role = v?.members.find((m) => m.user_id === me)?.role, admin = role === 'owner' || role === 'admin', perms = usePerms(v?.channel?.canal ? undefined : v?.channel?.community_id, me);
  // Canal : ses responsables publient, ses abonnés lisent et réagissent
  const canal = !!v?.channel?.canal, chans = useChannels().data, chan = canal ? chans?.find((x) => x.id === v!.channel!.community_id) : undefined;
  const lang = useAutoLang(id), top = server[0]; useAutoTranslate(lang, server, me);
  const [reply, setReply] = useState<Msg | null>(null), [edit, setEdit] = useState<Msg | null>(null), [view, setView] = useState<Shown | null>(null), [find, setFind] = useState<string | null>(null), [typing, setTyping] = useState<string[]>([]), [far, setFar] = useState(false), list = useRef<FlatList>(null);
  const canWrite = !v ? false : v.type === 'direct' ? true : v.type === 'group' ? !v.only_admins_send || admin : canal ? !!chan?.staff : perms.has(v.channel?.kind === 'announcement' ? 'announce' : 'send');

  const seen = useCallback(() => { if (AppState.currentState === 'active' && opened.id === id) void markRead(id); }, [id]);
  useFocusEffect(useCallback(() => { opened.id = id; seen(); const a = AppState.addEventListener('change', (s) => { if (s === 'active') seen(); }); return () => { opened.id = null; a.remove(); }; }, [id, seen]));
  useEffect(() => hush, []);
  // Un message arrivé : la personne n'est plus en train de l'écrire
  const newest = server[0]?.id; useEffect(() => { if (!newest) return; const m = server[0]; if (m.sender_id !== me && !m.message_receipts.some((r) => r.user_id === me && r.read_at)) seen(); const u = server[0]?.sender_id ?? ''; if (who.current.has(u)) { clearTimeout(who.current.get(u)); who.current.delete(u); setTyping([...who.current.keys()]); } }, [newest, seen]);

  /* « Écrit… » sur un canal privé réservé aux membres */
  const ch = useRef<ReturnType<typeof supabase.channel> | null>(null), last = useRef(0), who = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  useEffect(() => {
    const x = supabase.channel(`conv:${id}`, { config: { private: true } }).on('broadcast', { event: 'typing' }, ({ payload }) => { const u = payload?.u as string; if (!u || u === me) return; clearTimeout(who.current.get(u)); who.current.set(u, setTimeout(() => { who.current.delete(u); setTyping([...who.current.keys()]); }, 4000)); setTyping([...who.current.keys()]); }).subscribe();
    ch.current = x; return () => { ch.current = null; void supabase.removeChannel(x); who.current.forEach(clearTimeout); who.current.clear(); };
  }, [id, me]);
  const onType = async () => { if (Date.now() - last.current < 2500) return; last.current = Date.now(); if ((await typingAllowed(me)) && ch.current) void ch.current.send({ type: 'broadcast', event: 'typing', payload: { u: me } }); };

  const send: Send = (kind, body, payload, file) => { useOutbox.getState().add({ me, conv: id, kind, body, payload, file, reply: reply?.id, ttl: v?.ttl_seconds }); setReply(null); list.current?.scrollToOffset({ offset: 0, animated: true }); };
  const refresh = () => client.invalidateQueries({ queryKey: ['msgs', id] });
  const context = () => server.filter((m) => !m.deleted_at && m.kind === 'text').slice(0, 60).reverse().map((m) => `${m.sender_id === me ? 'Moi' : people?.get(m.sender_id ?? '')?.name ?? 'Quelqu\'un'} : ${m.body}`).join('\n').slice(-14000);
  const react = (m: Msg, emoji: string) => { const old = m.message_reactions.find((r) => r.user_id === me)?.emoji, rest = m.message_reactions.filter((r) => r.user_id !== me), off = old === emoji; return attempt(() => quickMsg(m, { message_reactions: off ? rest : [...rest, { user_id: me, emoji }] }, async () => { const t = supabase.from('message_reactions'), r = off ? await t.delete().eq('message_id', m.id).eq('user_id', me) : old ? await t.update({ emoji }).eq('message_id', m.id).eq('user_id', me) : await t.insert({ message_id: m.id, user_id: me, emoji }); if (r.error) throw r.error; })); };

  const menu = (m: Shown) => {
    if (m.out) return sheet({ title: m.out.failed ? 'Message non envoyé' : 'En attente d\'envoi', text: m.out.failed ?? 'Il partira dès que la connexion reviendra.', actions: [{ label: 'Réessayer maintenant', on: () => retry(m.id) }, { label: 'Supprimer', danger: true, on: () => useOutbox.getState().drop(m.id) }] });
    if (m.deleted_at) return;
    const mine = m.sender_id === me, mod = v?.type === 'group' ? admin : canal ? !!chan?.staff : perms.has('moderate'), canPin = v?.type === 'direct' || mod, fresh = Date.now() - Date.parse(m.created_at) < 9e5;
    sheet({
      body: (close) => <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>{['👍', '❤️', '😂', '😮', '😢', '🙏'].map((e) => <Pressable key={e} accessibilityRole="button" accessibilityLabel={`Réagir ${e}`} onPress={() => { close(); void react(m, e); }} style={{ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: m.message_reactions.some((r) => r.user_id === me && r.emoji === e) ? c.fill : c.bg2 }}><Txt style={{ fontSize: 25, lineHeight: 33 }}>{e}</Txt></Pressable>)}</View>,
      actions: [
        ...(canWrite ? [{ label: 'Répondre', on: () => setReply(m) }] : []), ...(m.kind === 'text' ? [{ label: 'Copier', on: () => { void setStringAsync(m.body); toast('Copié'); } }] : []),
        ...(['video', 'image', 'gif'].includes(m.kind) && m.payload.path && !m.payload.once ? [{ label: 'Enregistrer dans la galerie', on: () => keepFile(m, 'save') }] : []),
        ...(m.kind !== 'poll' && !m.payload.once ? [{ label: 'Transférer', on: () => n.navigate('Forward', { ids: [m.id], from: id }) }] : []), ...(mine && m.kind === 'text' && fresh ? [{ label: 'Modifier', on: () => setEdit(m) }] : []),
        ...(!mine && m.kind === 'text' && usePrefs.getState().ai && usePrefs.getState().translate ? [{ label: 'Traduire', on: () => translate(m.body) }] : []), ...(m.kind === 'voice' && m.payload.path ? [{ label: 'Transcrire', on: () => confirm('Envoyer ce vocal à l\'IA ?', 'Il sera envoyé à OpenAI pour être écrit, pour cette demande seulement.', 'Transcrire', () => transcribe(m.payload.path!), false) }] : []),
        ...(canPin ? [{ label: m.pinned_at ? 'Ne plus épingler' : 'Épingler', on: () => attempt(() => quickMsg(m, { pinned_at: m.pinned_at ? null : new Date().toISOString() }, () => rpc('pin_message', { m: m.id, pinned: !m.pinned_at }))) }] : []),
        ...(mine && v?.type === 'group' ? [{ label: 'Voir qui a lu', on: () => sheet({ title: 'Lu par', text: m.message_receipts.filter((r) => r.read_at).map((r) => people?.get(r.user_id)?.name).filter(Boolean).join(', ') || 'Personne pour le moment, ou les confirmations sont désactivées.' }) }] : []),
        ...(!mine ? [{ label: 'Signaler', on: () => report('message', m.id) }] : []),
        ...(mine || mod ? [{ label: 'Supprimer pour tous', danger: true, on: () => confirm('Supprimer ce message ?', 'Il disparaîtra pour tout le monde.', 'Supprimer', () => attempt(() => quickMsg(m, { deleted_at: new Date().toISOString() }, () => rpc(mine || v?.type === 'group' ? 'delete_message' : 'moderate_message', { m: m.id })))) }] : []),
      ],
    });
  };
  const more = () => sheet({ title, actions: [
    ...(canal ? [{ label: 'Infos du canal', on: () => n.navigate('Channel', { id: v!.channel!.community_id }) }, ...(chan && (chan.is_public || chan.staff) ? [{ label: 'Partager le canal', on: () => shareChannel(chan) }] : [])] : v?.type === 'channel' ? [{ label: 'Voir la communauté', on: () => n.navigate('Community', { id: v.channel!.community_id }) }] : [{ label: v?.type === 'group' ? 'Infos du groupe' : 'Voir le contact', on: () => (other ? n.navigate('Person', { id: other }) : n.navigate('ConvInfo', { id })) }]),
    { label: 'Rechercher', on: () => setFind('') }, { label: 'Résumer avec Vynex AI', on: () => withChat('Résumé', PROMPTS.summary, context) }, { label: lang ? `Traduction automatique : ${lang}` : 'Traduction automatique', on: () => pickAuto(id) },
    ...(v && v.type !== 'channel' ? [
      ...(v.type === 'direct' || admin ? [{ label: 'Messages temporaires', on: () => sheet({ title: 'Messages temporaires', text: 'Les prochains messages disparaîtront après ce délai, pour tout le monde.', actions: TTL.map(([s, l]) => ({ label: (v.ttl_seconds ?? 0) === s ? `${l} ✓` : l, on: () => attempt(async () => { await rpc('set_ttl', { c: id, seconds: s || null }); await reload('conv', 'inbox'); }, 'Enregistré') })) }) }] : []),
      { label: row && isMuted(row) ? 'Réactiver les alertes' : 'Mettre en sourdine', on: () => attempt(() => setState(me, id, { muted_until: row && isMuted(row) ? null : '2099-01-01' })) },
      { label: 'Vider la discussion pour moi', danger: true, on: () => confirm('Vider cette discussion ?', 'Les messages disparaissent chez vous seulement.', 'Vider', () => attempt(async () => { await setState(me, id, { cleared_at: new Date().toISOString() }); await reload('conv', 'msgs'); })) }] : []),
    ...(p ? [{ label: 'Signaler', on: () => report('user', p.id) }, { label: 'Bloquer', danger: true, on: () => block(me, p.id, p.name, () => n.popToTop()) }] : [])] });
  const found = find !== null && find.trim().length > 1 ? all.filter((m) => !m.deleted_at && m.body.toLowerCase().includes(find.trim().toLowerCase())) : null, data = found ?? all, pinned = server.find((m) => m.pinned_at && !m.deleted_at);
  const calling = (video: boolean) => { const who2 = v!.members.filter((m) => m.user_id !== me).map((m) => people?.get(m.user_id)).filter(Boolean) as Profile[]; if (who2.length > 11) return toast('Un appel réunit 12 personnes au maximum.'); if (who2.length) return start(who2, video);
    if (v!.type === 'direct') return toast('Cette personne n\'est pas disponible.');
    if (v!.members.length > 1 || conv.isPlaceholderData) return toast('Les membres du groupe arrivent. Réessayez dans un instant.');
    sheet({ title: 'Personne à appeler', text: 'Vous êtes seul dans ce groupe. Ajoutez des membres pour lancer un appel.', actions: [{ label: 'Ajouter des membres', main: true, on: () => n.navigate('ConvInfo', { id }) }] }); };
  const status = typing.length ? (v?.type === 'direct' ? 'écrit…' : `${people?.get(typing[0])?.name?.split(' ')[0] ?? 'Quelqu\'un'} écrit…`) : v?.type === 'direct' ? seenText(p) : v?.type === 'group' ? many(conv.isPlaceholderData ? row?.member_count ?? 1 : v.members.length) : canal ? (chan ? subs(chan.members) : 'Canal') : v?.channel?.kind === 'announcement' ? 'Annonces' : v ? 'Salon' : '';
  const hand = useRef<Hand>(null!); hand.current = { menu, view: setView, react: (m, e) => void react(m, e), call: calling };
  if (!v) return <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}><View style={{ padding: 12 }}><Ico icon={ArrowLeft} label="Retour" on={() => n.goBack()} /></View><Empty q={conv} title="Discussion indisponible" text="Vous n'en faites plus partie, ou elle a été supprimée." /></SafeAreaView>;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 6, minHeight: 60, borderBottomWidth: 1, borderColor: c.line }}>
          <Ico icon={ArrowLeft} label="Retour" on={() => n.goBack()} bg="transparent" size={42} />
          <Pressable accessibilityRole="button" accessibilityLabel={`Infos, ${title}`} onPress={() => (other ? n.navigate('Person', { id: other }) : canal ? n.navigate('Channel', { id: v.channel!.community_id }) : v.type === 'channel' ? n.navigate('Community', { id: v.channel!.community_id }) : n.navigate('ConvInfo', { id }))} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }}>{p ? <Avatar p={p} size={42} online={isOnline(p)} /> : <GroupAvatar id={canal ? v.channel!.community_id : id} name={title} path={v.avatar_path} size={42} />}<View style={{ flex: 1 }}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Txt bold n={1} style={{ flexShrink: 1 }}>{title}</Txt><PlusMark p={p} size={13} /></View>{!!status && <Txt n={1} style={{ fontSize: 13, color: typing.length || isOnline(p) ? c.ok : c.dim }}>{status}</Txt>}</View></Pressable>
          {v.type !== 'channel' && <><Ico icon={Phone} label="Appel audio" on={() => calling(false)} bg="transparent" size={42} /><Ico icon={Video} label="Appel vidéo" on={() => calling(true)} bg="transparent" size={42} /></>}<Ico icon={EllipsisVertical} label="Plus d'options" on={more} bg="transparent" size={42} />
        </View>
        <NetLine />
        {find !== null && <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 8 }}><View style={{ flex: 1 }}><SearchBar value={find} on={setFind} placeholder="Rechercher dans la discussion" /></View><Pressable accessibilityRole="button" onPress={() => setFind(null)} style={{ minHeight: 44, justifyContent: 'center', paddingRight: 18 }}><Txt bold style={{ color: c.main }}>Fermer</Txt></Pressable></View>}
        {pinned && find === null && <Pressable accessibilityRole="button" accessibilityLabel="Message épinglé" onPress={() => { const i = all.findIndex((m) => m.id === pinned.id); if (i >= 0) list.current?.scrollToIndex({ index: i, viewPosition: 0.5 }); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 18, minHeight: 44, backgroundColor: c.bg2 }}><Pin size={16} color={c.main} /><Txt n={1} style={{ flex: 1, fontSize: 14 }}>{preview(pinned.kind, pinned.body)}</Txt></Pressable>}
        <View style={{ flex: 1, backgroundColor: c.wall }}>
          {c.motif && <Motif dark={c.isDark} />}
          {msgs.isPending && !all.length ? <View style={{ flex: 1, justifyContent: 'center' }}><Calm /></View> : msgs.isError && !all.length ? <Empty q={msgs} title="" /> : data.length ? (
            <FlatList ref={list} inverted data={data} keyExtractor={(m) => m.id} contentContainerStyle={{ padding: 12, gap: 3 }} keyboardShouldPersistTaps="handled" onEndReachedThreshold={2} onEndReached={() => { if (msgs.hasNextPage && !msgs.isFetchingNextPage) void msgs.fetchNextPage(); }} onScroll={(e) => setFar(e.nativeEvent.contentOffset.y > 500)} scrollEventThrottle={120} onScrollToIndexFailed={(i) => list.current?.scrollToOffset({ offset: i.averageItemLength * i.index })}
              renderItem={({ item: m, index: i }) => { const prev = data[i + 1], day = !prev || dayName(prev.created_at) !== dayName(m.created_at), next = data[i - 1], tail = !next || next.sender_id !== m.sender_id || next.kind === 'system' || dayName(next.created_at) !== dayName(m.created_at); const quote = m.reply_to ? all.find((x) => x.id === m.reply_to) : undefined; return <Line_ tail={tail} first={!prev || prev.sender_id !== m.sender_id} day={day ? dayName(m.created_at) : ''} face={!canal && m.sender_id && m.sender_id !== me ? people?.get(m.sender_id) : undefined} hand={hand} m={m} me={me} canal={canal} lang={lang} name={!canal && v.type !== 'direct' && m.sender_id !== me && (day || prev?.sender_id !== m.sender_id) ? people?.get(m.sender_id ?? '')?.name ?? 'Utilisateur' : ''} quote={quote} quoteName={!quote ? '' : canal ? title : quote.sender_id === me ? 'Vous' : people?.get(quote.sender_id ?? '')?.name ?? 'Utilisateur'} />; }} initialNumToRender={14} maxToRenderPerBatch={10} windowSize={9} />
          ) : <View style={{ flex: 1, justifyContent: 'center' }}><Empty title={found ? 'Aucun résultat' : canal ? (canWrite ? 'Publiez votre premier message' : 'Aucune publication pour le moment') : 'Écrivez le premier message'} text={found ? 'La recherche porte sur les messages déjà chargés.' : canal ? 'Texte, photos, vidéos, vocaux, documents et sondages.' : v.ttl_seconds ? 'Les messages temporaires sont activés ici.' : undefined} /></View>}
          {far && <View style={{ position: 'absolute', right: 14, bottom: 14 }}><Ico icon={ChevronDown} label="Aller au dernier message" on={() => list.current?.scrollToOffset({ offset: 0, animated: true })} bg={c.bg2} /></View>}
        </View>
        {canWrite ? <Composer key={id} me={me} conv={id} send={send} onType={() => void onType()} reply={reply} clearReply={() => setReply(null)} edit={edit} clearEdit={() => setEdit(null)} draft={draft} context={context} suggest={top && !top.deleted_at && top.kind === 'text' && top.sender_id && top.sender_id !== me && !canal ? top.id : undefined} saveEdit={(t) => attempt(() => quickMsg(edit!, { body: t, edited_at: new Date().toISOString() }, () => rpc('edit_message', { m: edit!.id, p_body: t }))).then((good) => { if (good) setEdit(null); return good; })} /> : canal ? <Quiet me={me} conv={id} off={!!chan && isMuted(chan)} ready={!!chan} /> : <Txt dim style={{ textAlign: 'center', padding: 18 }}>{v.type === 'channel' ? 'Vous pouvez lire ce salon, sans y écrire.' : 'Seuls les administrateurs peuvent écrire ici.'}</Txt>}
      </KeyboardAvoidingView>
      <Viewer m={view} uri={view?.out?.file?.uri ?? (view ? sentFiles.get(view.id)?.uri : undefined)} onClose={() => setView(null)} />
    </SafeAreaView>
  );
}
const typingAllowed = (me: string) => client.fetchQuery({ queryKey: ['typing-ok'], staleTime: 300_000, queryFn: async () => (await supabase.from('privacy_settings').select('typing').eq('user_id', me).single()).data?.typing !== false });
export const GroupAvatar = ({ id, name, path, size }: { id: string; name: string; path: string | null; size: number }) => <Avatar p={{ id, name, avatar_url: usePicture('avatars', path).data ?? null }} size={size} />;

const many = (n: number) => `${n} membre${n > 1 ? 's' : ''}`;
type Hand = { menu: (m: Shown) => void; view: (m: Shown) => void; react: (m: Shown, e: string) => void; call: (video: boolean) => void };
type LineProps = { lang?: string; canal?: boolean; m: Shown; me: string; name: string; day: string; tail: boolean; first: boolean; quote?: Shown; quoteName: string; face?: Profile; hand: React.RefObject<Hand> };
/** Une ligne de la discussion. Redessinée seulement si son message change, pas à chaque événement. */
const Line_ = memo(function Line_({ day, hand, first, ...b }: LineProps) {
  const c = useTheme(), { m } = b; // liste inversée : le jour s'affiche au-dessus
  return <View style={{ gap: 6, marginTop: first && !day ? 8 : 0 }}>{!!day && <View style={{ alignSelf: 'center', backgroundColor: c.bg2, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 3, marginVertical: 8 }}><Txt dim style={{ fontSize: 13 }}>{day}</Txt></View>}<Bubble {...b} onCall={(v) => hand.current.call(v)} onMenu={() => hand.current.menu(m)} onView={() => hand.current.view(m)} onReact={(e) => hand.current.react(m, e)} /></View>;
});
/** Réactions d'un canal : le total vient de la base ; la mienne compte tout de suite, avant sa réponse. */
function counted(m: Shown, me: string): [string, number][] {
  const mine = m.message_reactions.find((r) => r.user_id === me)?.emoji, { emojis } = tallyOf(m.tally); return mine && !emojis.some(([e]) => e === mine) ? [...emojis, [mine, 1]] : emojis;
}
/** Bas d'un canal pour ses abonnés : couper ou remettre ses alertes. */
function Quiet({ me, conv, off, ready }: { me: string; conv: string; off: boolean; ready: boolean }) {
  const c = useTheme(), I = off ? BellRing : BellOff;
  return <Pressable accessibilityRole="button" disabled={!ready} onPress={() => void attempt(async () => { await setState(me, conv, { muted_until: off ? null : '2099-01-01' }); await reload('channels'); }, off ? 'Alertes réactivées' : 'Alertes coupées')} style={({ pressed }) => ({ minHeight: 54, flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center', borderTopWidth: 1, borderColor: c.line, opacity: pressed ? 0.6 : 1 })}><I size={19} color={c.main} /><Txt bold style={{ color: c.main }}>{off ? 'Activer les alertes' : 'Couper les alertes'}</Txt></Pressable>;
}
/** Lu : la pastille disparaît tout de suite, le serveur suit. Plusieurs messages arrivés ensemble ne font qu'une demande. */
const reading = new Set<string>();
async function markRead(id: string) {
  alertes?.clear(id); readAll(id); if (reading.has(id)) return; reading.add(id);
  await new Promise((r) => setTimeout(r, 250)); reading.delete(id); await supabase.rpc('mark_read', { c: id }); readAll(id);
}
/** Appel sans réponse, écrit par la base. Un appui rappelle. */
function MissedCall({ m, mine, on }: { m: Shown; mine: boolean; on: (video: boolean) => void }) {
  const c = useTheme(), video = !!m.payload.video, I = video ? Video : PhoneMissed, kind = video ? 'vidéo' : 'audio', t = mine ? `Appel ${kind} sans réponse` : `Appel ${kind} manqué`;
  return <Pressable accessibilityRole="button" accessibilityLabel={`${t}, ${mine ? 'réessayer' : 'rappeler'}`} onPress={() => on(video)} style={({ pressed }) => ({ alignSelf: mine ? 'flex-end' : 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: c.bg2, borderRadius: 18, paddingVertical: 10, paddingHorizontal: 14, opacity: pressed ? 0.6 : 1 })}>
    <View style={{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: c.bg }}><I size={19} color={mine ? c.dim : c.danger} /></View>
    <View><Txt bold style={{ fontSize: 15 }}>{t}</Txt><Txt dim style={{ fontSize: 13 }}>{`${hour(m.created_at)}, ${mine ? 'appuyez pour réessayer' : 'appuyez pour rappeler'}`}</Txt></View>
  </Pressable>;
}
function Bubble({ canal, lang, m, me, name, quote, quoteName, onCall, onMenu, onView, onReact, tail, face }: { canal?: boolean; lang?: string; face?: Profile; tail: boolean; m: Shown; me: string; name: string; quote?: Shown; quoteName: string; onCall: (video: boolean) => void; onMenu: () => void; onView: () => void; onReact: (e: string) => void }) {
  const auto = useTranslated(m, me, lang), up = useUp((s) => s[m.id]), once = !!m.payload.once, canTranslate = useTranslate(), c = useTheme(), mine = !canal && m.sender_id === me, fg = mine ? '#FFFFFF' : c.text, big = m.kind === 'sticker' && !m.deleted_at, uri = m.out?.file?.uri, media = (m.kind === 'image' || m.kind === 'video') && !m.deleted_at && !once, over = media && !m.body && !m.payload.fwd, soft = over ? '#FFFFFF' : fg;
  const got = m.message_receipts.length, read = got > 0 && m.message_receipts.every((r) => r.read_at), S = m.out ? (m.out.failed ? CircleAlert : Clock) : got ? CheckCheck : Check, groups = canal ? counted(m, me) : Object.entries(m.message_reactions.reduce<Record<string, number>>((a, r) => ({ ...a, [r.emoji]: (a[r.emoji] ?? 0) + 1 }), {}));
  if (m.kind === 'system' && m.payload.call) return <MissedCall m={m} mine={mine} on={onCall} />;
  if (m.kind === 'system') return <Txt dim style={{ alignSelf: 'center', fontSize: 14 }}>{m.body}</Txt>;
  const meta = <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-end', ...(over ? { position: 'absolute' as const, right: 9, bottom: 9, backgroundColor: 'rgba(0,0,0,0.55)', borderRadius: 10, paddingHorizontal: 7, paddingVertical: 2 } : { marginTop: 2 }) }}>{!!m.pinned_at && <Pin size={11} color={big ? c.dim : fg} />}{!!m.expires_at && <Clock size={11} color={big ? c.dim : fg} />}<Txt style={{ color: big ? c.dim : soft, fontSize: 12, lineHeight: 16, opacity: 0.85 }}>{(m.edited_at ? 'Modifié, ' : '') + hour(m.created_at)}</Txt>{mine && !m.deleted_at && <View accessibilityLabel={m.out ? (m.out.failed ? 'Échec d\'envoi' : 'En attente') : read ? 'Lu' : got ? 'Distribué' : 'Envoyé'}><S size={15} color={m.out?.failed ? c.danger : read ? (big ? c.main : '#8FE3FF') : big ? c.dim : soft} strokeWidth={2.4} /></View>}</View>;
  return (
    <View style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: canal ? '94%' : mine ? '84%' : '90%', flexDirection: 'row', alignItems: 'flex-end', gap: 7 }}>
      {/* Sa photo à côté de chacun de ses messages */}
      {!mine && !canal && <Avatar p={face ?? { id: m.sender_id ?? '', name: name || 'Utilisateur' }} size={30} />}
      <View style={{ flexShrink: 1, alignItems: mine ? 'flex-end' : 'flex-start' }}>
      {!!name && <Txt bold style={{ fontSize: 13, color: c.main, marginLeft: 12, marginBottom: 2 }}>{name}</Txt>}
      <Pressable accessibilityRole="button" accessibilityHint="Appui long pour les actions" onLongPress={onMenu} delayLongPress={280} onPress={m.out?.failed ? onMenu : undefined} style={{ borderRadius: 18, borderBottomRightRadius: mine && tail ? 5 : 18, borderBottomLeftRadius: !mine && tail ? 5 : 18, paddingHorizontal: big ? 0 : media ? 3 : 12, paddingVertical: big ? 0 : media ? 3 : 8, backgroundColor: big ? 'transparent' : mine ? c.bub : c.field, opacity: m.out && !m.out.failed && !media ? 0.75 : 1 }}>
        {m.payload.fwd && <Txt style={{ color: fg, fontSize: 13, opacity: 0.8 }}>Transféré</Txt>}
        {!!m.reply_to && <View style={{ borderLeftWidth: 3, borderColor: fg, backgroundColor: 'rgba(128,128,150,0.2)', borderRadius: 9, paddingHorizontal: 10, paddingVertical: 5, marginBottom: 5 }}>{quote ? <><Txt bold style={{ color: fg, fontSize: 13 }}>{quoteName}</Txt><Txt n={2} style={{ color: fg, fontSize: 14 }}>{preview(quote.kind, quote.body, !!quote.deleted_at)}</Txt></> : <Txt style={{ color: fg, fontSize: 14 }}>Message plus ancien</Txt>}</View>}
        {m.deleted_at ? <Txt style={{ color: fg, opacity: 0.75 }}>Message supprimé</Txt> : big ? (STICKERS[m.payload.st ?? ''] ? <Image source={STICKERS[m.payload.st!][1]} accessibilityLabel={`Autocollant ${m.body}`} fadeDuration={0} style={{ width: 168, height: 168 }} /> : <Txt style={{ fontSize: 70, lineHeight: 86 }}>{m.body}</Txt>) : once ? <Once m={m} me={me} fg={fg} pending={!!m.out} /> : m.kind === 'image' || m.kind === 'gif' ? <Photo m={m} uri={uri} onOpen={onView} onHold={onMenu} /> : m.kind === 'video' ? <Clip m={m} me={me} uri={uri} onOpen={onView} onHold={onMenu} /> : m.kind === 'voice' ? <Voice m={m} fg={fg} uri={uri} /> : m.kind === 'file' ? <Doc m={m} fg={fg} /> : m.kind === 'location' ? (m.payload.live ? <LivePlace m={m} me={me} fg={fg} /> : <Place m={m} fg={fg} />) : m.kind === 'contact' ? <ContactCard m={m} fg={fg} /> : m.kind === 'poll' ? <Poll m={m} fg={fg} me={me} /> : null}
        {!m.deleted_at && !!m.body && ['text', 'image', 'video', 'file', 'voice'].includes(m.kind) && <Txt style={{ color: fg, paddingHorizontal: media ? 8 : 0, paddingTop: m.kind === 'text' ? 0 : 5 }}>{m.body}</Txt>}
        {!!auto && auto !== m.body && <View style={{ marginTop: 6, paddingTop: 6, borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.line }}><Txt style={{ color: fg }}>{auto}</Txt><Txt style={{ color: c.main, fontSize: 12, marginTop: 2 }}>{`Traduit en ${lang}`}</Txt></View>}
        {over ? meta : <View style={{ paddingHorizontal: media ? 8 : 0 }}>{meta}</View>}
      </Pressable>
      {!!groups.length && <View style={{ flexDirection: 'row', gap: 4, marginTop: -7, marginHorizontal: 10 }}>{groups.map(([e, k]) => <Pressable key={e} accessibilityRole="button" accessibilityLabel={`${e}, ${k}`} onPress={() => onReact(e)} style={{ flexDirection: 'row', backgroundColor: c.bg, borderRadius: 13, borderWidth: 1, borderColor: c.line, paddingHorizontal: 7, minHeight: 26, alignItems: 'center' }}><Txt style={{ fontSize: 14, lineHeight: 20 }}>{k > 1 ? `${e} ${k}` : e}</Txt></Pressable>)}</View>}
      {!auto && canTranslate && m.sender_id !== me && !m.deleted_at && m.kind === 'text' && /\p{L}/u.test(m.body) && <Pressable accessibilityRole="button" accessibilityLabel="Traduire ce message" onPress={() => translate(m.body)} hitSlop={8} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 4, marginLeft: 10, marginTop: 3, opacity: pressed ? 0.5 : 1 })}><Languages size={13} color={c.main} /><Txt style={{ color: c.main, fontSize: 12 }}>Traduire</Txt></Pressable>}
      {m.out && !m.out.failed && up !== undefined && <Txt dim style={{ fontSize: 13 }}>{`Envoi ${up} %`}</Txt>}
      {!!m.out?.failed && <Txt style={{ color: c.danger, fontSize: 13 }}>{`${m.out.failed} Touchez pour réessayer.`}</Txt>}
      </View>
    </View>
  );
}
