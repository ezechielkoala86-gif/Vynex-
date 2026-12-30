import { useQuery } from '@tanstack/react-query';
import { useFocusEffect } from '@react-navigation/native';
import { setStringAsync } from 'expo-clipboard';
import { ArrowLeft, BellOff, BellRing, Check, CheckCheck, ChevronDown, CircleAlert, Copy, Share2, Trash2, X, Clock, EllipsisVertical, Lock, Phone, PhoneMissed, Pin, Video, Languages } from '../../core/icones';
import { memo, useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { AppState, BackHandler, FlatList, Image, KeyboardAvoidingView, Platform, Pressable, StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { create, type StoreApi, type UseBoundStore } from 'zustand';
import { useShallow } from 'zustand/react/shallow';
import { alertes } from '../../core/alertes';
import { client, reload, rpc, usePicture, usePeople, usePulse } from '../../core/db';
import { attempt, confirm, sheet, toast } from '../../core/dialog';
import { useNav, type S } from '../../core/nav';
import { NetLine } from '../../core/NetLine';
import { dayName, hour, isOnline, seenText, type Profile } from '../../core/profiles';
import { supabase } from '../../core/supabase';
import { usePrefs, useTheme } from '../../core/theme';
import { Button, Calm, Empty, Ico, Motif, SearchBar, Txt } from '../../core/ui';
import { showAi, transcribe, translate, useTranslate, withChat } from '../ai/tools';
import { PROMPTS } from '../ai/api';
import { pickAuto, useAutoLang, useAutoTranslate, useTranslated } from '../ai/auto';
import { useCalls } from '../calls/CallProvider';
import { Avatar, PlusMark } from '../calls/ui';
import { shareChannel } from '../channels/Channel';
import { subs, useChan, type Chan } from '../channels/data';
import { tallyOf } from '../channels/plan';
import { usePerms } from '../communities/data';
import { askUnblock, block, blockedQ, report } from '../people/actions';
import { proofOf } from './media';
import { Composer, type Send } from './Composer';
import { isMuted, preview, setState, titleOf, TTL, useConv, useMessages, useRow, quickMsg, type Conv, type Msg } from './data';
import { asMsg, retry, useOutbox, useUp, type Out } from './outbox';
import { gone, readAll, rowOf } from './direct';
import { clearFile, keepFile, readyFilms } from './save';
import { LivePlace } from './live';
import { useStars } from './extras';
import { linked, Swipe } from './links';
import { Once } from './once';
import { Clip, ContactCard, Doc, openView, Photo, Place, Poll, Voice } from './parts';
import { ChangeLine, SealLine } from './Secret';
import { shutMsg, useSealed, withKey } from './scelle';
import { fold } from './scellePlan';
import { STICKERS } from './stickers';
import { hush, readyVoices, voiceFile } from './voice';
import { callText } from '../calls/mots';

/** Discussion ouverte : pas de notification pour elle. */
export const opened: { id: string | null } = { id: null };
type Shown = Msg & { out?: Out };

const newFlag = <T,>(x: T) => create<T>()(() => x);
type Flag<T> = UseBoundStore<StoreApi<T>>;

export function Chat({ navigation: n, route: { params: { id, draft } } }: S<'Chat'>) {
  const c = useTheme(), { me, start } = useCalls(), row = useRow(id), conv = useConv(id, me, row), v = conv.data;
  const msgs = useMessages(id, (v ? v.cleared_at : row?.cleared_at) ?? null, !!v || !!row), queue = useOutbox(useShallow((s) => s.list.filter((x) => x.conv === id && x.me === me)));
  const joined = v?.type === 'group' ? v.members.find((m) => m.user_id === me)?.joined_at : undefined, server = useMemo(() => fold(msgs.data?.pages.flat() ?? [], joined), [msgs.data, joined]);
  const all: Shown[] = useMemo(() => { if (!queue.length) return server; const known = new Set(server.map((m) => m.id)); return [...queue.filter((o) => !known.has(o.id)).map(asMsg).reverse(), ...server]; }, [queue, server]);
  const who = useMemo(() => [...(v?.members.map((m) => m.user_id) ?? []), ...server.flatMap((m) => (m.sender_id ? [m.sender_id] : []))], [v?.members, server]), people = usePeople(who).data, other = v?.type === 'direct' ? v.members.find((m) => m.user_id !== me)?.user_id : undefined, p = other ? people?.get(other) : undefined;
  const blocked = useQuery({ ...blockedQ(), enabled: v?.type === 'direct' }).data?.find((b) => b.id === other), face = useMemo(() => (blocked ? ({ id: blocked.id, name: blocked.name } as Profile) : undefined), [blocked?.id, blocked?.name]);
  const title = blocked?.name ?? titleOf(v, me, people), role = v?.members.find((m) => m.user_id === me)?.role, admin = role === 'owner' || role === 'admin', perms = usePerms(v?.channel?.canal ? undefined : v?.channel?.community_id, me);
  // Canal : ses responsables publient, ses abonnés lisent et réagissent
  const canal = !!v?.channel?.canal, chan = useChan(canal ? v!.channel!.community_id : undefined);
  const sealed = useSealed(id), lang = useAutoLang(id), top = server[0]; useAutoTranslate(lang, server, me);
  const [picked, setPicked] = useState<string[] | null>(null);
  // Ce qui n'était pas lu à l'ouverture : un repère le montre, et reste jusqu'à ce qu'on quitte la discussion
  const [unread] = useState(() => { const r = rowOf(id); return r?.unread && r.last_id ? { n: r.unread, last: r.last_id } : null; });
  const mark = useMemo(() => { if (!unread) return undefined; let i = server.findIndex((m) => m.id === unread.last), left = unread.n; if (i < 0) return undefined; for (; i < server.length; i++) if (server[i].sender_id !== me && !--left) return server[i].id; return undefined; }, [unread, server, me]);
  const tags = v?.type === 'group' ? v.members.flatMap((m) => (m.user_id !== me && people?.get(m.user_id) ? [people.get(m.user_id)!.name] : [])).join('\n') : '';
  const [reply, setReply] = useState<Msg | null>(null), [edit, setEdit] = useState<Msg | null>(null), [find, setFind] = useState<string | null>(null), list = useRef<FlatList>(null);
  // Tenus à part : ils changent souvent, et ne doivent redessiner ni la liste ni le champ
  const [typing] = useState(() => newFlag<string[]>([])), [far] = useState(() => newFlag(false));
  const canWrite = !v ? false : v.type === 'direct' ? true : v.type === 'group' ? !v.only_admins_send || admin : canal ? !!chan?.staff : perms.has(v.channel?.kind === 'announcement' ? 'announce' : 'send');

  const seen = useCallback(() => { if (AppState.currentState === 'active' && opened.id === id) void markRead(id); }, [id]);
  useFocusEffect(useCallback(() => { opened.id = id; seen(); const a = AppState.addEventListener('change', (s) => { if (s === 'active') seen(); }); return () => { opened.id = null; a.remove(); }; }, [id, seen]));
  useEffect(() => hush, []);
  // Un message arrivé : la personne n'est plus en train de l'écrire
  const newest = server[0]?.id; useEffect(() => { if (!newest) return; const m = server[0]; if (m.sender_id !== me && !m.message_receipts.some((r) => r.user_id === me && r.read_at)) seen(); const u = server[0]?.sender_id ?? ''; if (writers.current.has(u)) { clearTimeout(writers.current.get(u)); writers.current.delete(u); typing.setState([...writers.current.keys()], true); } }, [newest, seen]);
  // Les vocaux se préparent sur une bonne connexion, les vidéos en Wi-Fi seulement : tout part dès qu'on touche
  useEffect(() => { const { autoPhotos, saver } = usePrefs.getState(); if (!newest || !autoPhotos || saver) return; const t = setTimeout(() => { void readyVoices(server.filter((m) => m.kind === 'voice' && m.payload.path && !m.deleted_at).slice(0, 8).map((m) => ({ id: m.id, path: m.payload.path!, fk: m.payload.fk }))); readyFilms(server); }, 900); return () => clearTimeout(t); }, [newest]);

  /* « Écrit… » sur un canal privé réservé aux membres */
  const ch = useRef<ReturnType<typeof supabase.channel> | null>(null), last = useRef(0), writers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  useEffect(() => {
    const now = writers.current, show = () => typing.setState([...now.keys()], true);
    const x = supabase.channel(`conv:${id}`, { config: { private: true } }).on('broadcast', { event: 'typing' }, ({ payload }) => { const u = payload?.u as string; if (!u || u === me) return; const first = !now.has(u); clearTimeout(now.get(u)); now.set(u, setTimeout(() => { now.delete(u); show(); }, 4000)); if (first) show(); }).subscribe();
    ch.current = x; return () => { ch.current = null; void supabase.removeChannel(x); now.forEach(clearTimeout); now.clear(); };
  }, [id, me]);
  const onType = async () => { if (Date.now() - last.current < 2500) return; last.current = Date.now(); if ((await typingAllowed(me)) && ch.current) void ch.current.send({ type: 'broadcast', event: 'typing', payload: { u: me } }); };

  const [back, setBack] = useState<{ text: string } | null>(null);
  const cancel = (mid: string) => { const o = useOutbox.getState().list.find((x) => x.id === mid); if (!o?.after || o.after <= Date.now()) return toast('Trop tard : le message est parti.'); useOutbox.getState().drop(mid); setBack({ text: o.body }); };
  const send: Send = (kind, body, payload, file, wait) => { const x = useOutbox.getState().add({ me, conv: id, kind, body, payload, file, reply: reply?.id, ttl: v?.ttl_seconds, ...(wait && { wait }), ...(!file && kind === 'text' && usePrefs.getState().undo && { after: Date.now() + 5000 }) }); if (reply) setReply(null); list.current?.scrollToOffset({ offset: 0, animated: true }); return x; };
  const refresh = () => client.invalidateQueries({ queryKey: ['msgs', id] });
  const context = () => server.filter((m) => !m.deleted_at && m.kind === 'text' && !m.locked).slice(0, 60).reverse().map((m) => `${m.sender_id === me ? 'Moi' : people?.get(m.sender_id ?? '')?.name ?? 'Quelqu\'un'} : ${m.body}`).join('\n').slice(-14000);
  const pick = (mid: string) => setPicked((l) => { if (!l) return l; const next = l.includes(mid) ? l.filter((x) => x !== mid) : [...l, mid]; return next.length ? next : null; });
  const chosen = picked ? server.filter((m) => picked.includes(m.id)).reverse() : [], sendable = chosen.filter((m) => !m.deleted_at && !m.locked && !m.payload.once && m.kind !== 'poll' && m.kind !== 'system');
  const hideAll = () => confirm('Supprimer ces messages pour vous ?', 'Ils disparaissent chez vous seulement. Les autres les gardent.', 'Supprimer', () => attempt(async () => { const ids = chosen.map((m) => m.id); setPicked(null); ids.forEach(gone); try { for (const x of ids) await rpc('hide_message', { m: x }); } catch (e) { await reload('msgs'); throw e; } await reload('inbox', 'channels'); }));
  useEffect(() => { if (!picked) return; const b = BackHandler.addEventListener('hardwareBackPress', () => { setPicked(null); return true; }); return () => b.remove(); }, [!!picked]);
  const react = (m: Msg, emoji: string) => { const old = m.message_reactions.find((r) => r.user_id === me)?.emoji, rest = m.message_reactions.filter((r) => r.user_id !== me), off = old === emoji; return attempt(() => quickMsg(m, { message_reactions: off ? rest : [...rest, { user_id: me, emoji }] }, async () => { const t = supabase.from('message_reactions'), r = off ? await t.delete().eq('message_id', m.id).eq('user_id', me) : old ? await t.update({ emoji }).eq('message_id', m.id).eq('user_id', me) : await t.insert({ message_id: m.id, user_id: me, emoji }); if (r.error) throw r.error; })); };

  /** Discussion chiffrée : la modération ne peut rien ouvrir. La personne joint elle-même ce qu'elle a lu : ce message et, au plus, les quatre précédents du même auteur. */
  const readBefore = (m: Msg) => Object.fromEntries(server.slice(server.findIndex((x) => x.id === m.id)).filter((x) => x.sender_id === m.sender_id && !x.deleted_at).slice(0, 5).map((x) => [x.id, { kind: x.kind, body: x.body.slice(0, 2000), ...(x.payload.name && { name: x.payload.name }) }]));
  // Chez moi seulement : le message s'en va tout de suite, et revient si le serveur refuse
  const hide = (m: Msg) => confirm('Supprimer ce message pour vous ?', 'Il disparaît chez vous seulement. Les autres le gardent.', 'Supprimer', () => attempt(async () => { gone(m.id); try { await rpc('hide_message', { m: m.id }); } catch (e) { await reload('msgs'); throw e; } await reload('inbox', 'channels'); }));
  const stars = useStars();
  const star = (m: Msg, on: boolean) => attempt(async () => { const now = client.getQueryData<string[]>(['stars']) ?? []; client.setQueryData(['stars'], on ? [...now, m.id] : now.filter((x) => x !== m.id)); try { await rpc('star_message', { m: m.id, starred: on }); } catch (e) { client.setQueryData(['stars'], now); throw e; } void client.invalidateQueries({ queryKey: ['starred'] }); }, on ? 'Ajouté aux messages importants' : 'Retiré des messages importants');
  const menu = (m: Shown) => {
    if (m.out) return sheet({ title: m.out.failed ? 'Message non envoyé' : 'En attente d\'envoi', text: m.out.failed ?? 'Il partira dès que la connexion reviendra.', actions: [{ label: 'Réessayer maintenant', on: () => retry(m.id) }, { label: 'Supprimer', danger: true, on: () => useOutbox.getState().drop(m.id) }] });
    if (m.deleted_at) return sheet({ title: 'Message supprimé', actions: [{ label: 'Supprimer pour moi', danger: true, on: () => hide(m) }] });
    const mine = m.sender_id === me, mod = v?.type === 'group' ? admin : canal ? !!chan?.staff : perms.has('moderate'), canPin = v?.type === 'direct' || mod, fresh = Date.now() - Date.parse(m.created_at) < 9e5;
    sheet({
      body: (close) => <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>{['👍', '❤️', '😂', '😮', '😢', '🙏'].map((e) => <Pressable key={e} accessibilityRole="button" accessibilityLabel={`Réagir ${e}`} onPress={() => { close(); void react(m, e); }} style={{ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: m.message_reactions.some((r) => r.user_id === me && r.emoji === e) ? c.fill : c.bg2 }}><Txt style={{ fontSize: 25, lineHeight: 33 }}>{e}</Txt></Pressable>)}</View>,
      actions: [
        ...(canWrite && !m.locked ? [{ label: 'Répondre', on: () => setReply(m) }] : []), ...(m.kind === 'text' && !m.locked ? [{ label: 'Copier', on: () => { void setStringAsync(m.body); toast('Copié'); } }] : []),
        ...(['video', 'image', 'gif'].includes(m.kind) && m.payload.path && !m.payload.once ? [{ label: 'Enregistrer dans la galerie', on: () => keepFile(m, 'save') }] : []),
        ...(m.kind !== 'poll' && !m.payload.once && !m.locked ? [{ label: 'Transférer', on: () => n.navigate('Forward', { ids: [m.id], from: id }) }] : []), ...(mine && m.kind === 'text' && fresh && !m.locked ? [{ label: 'Modifier', on: () => setEdit(m) }] : []),
        ...(!mine && m.kind === 'text' && !m.locked && usePrefs.getState().ai && usePrefs.getState().translate ? [{ label: 'Traduire', on: () => translate(m.body) }] : []), ...(m.kind === 'voice' && m.payload.path ? [{ label: 'Transcrire', on: () => confirm('Envoyer ce vocal à l\'IA ?', 'Il sera envoyé à OpenAI pour être écrit, pour cette demande seulement.', 'Transcrire', () => transcribe(m.payload.path!, m.payload.fk ? () => voiceFile(m.id, m.payload.path!, m.payload.fk) : undefined), false) }] : []),
        { label: 'Sélectionner', on: () => setPicked([m.id]) },
        ...(!m.locked && !m.payload.once ? [{ label: stars?.includes(m.id) ? 'Retirer des importants' : 'Marquer comme important', on: () => star(m, !stars?.includes(m.id)) }] : []),
        ...(canPin ? [{ label: m.pinned_at ? 'Ne plus épingler' : 'Épingler', on: () => attempt(() => quickMsg(m, { pinned_at: m.pinned_at ? null : new Date().toISOString() }, () => rpc('pin_message', { m: m.id, pinned: !m.pinned_at }))) }] : []),
        ...(mine && v?.type === 'group' ? [{ label: 'Voir qui a lu', on: () => sheet({ title: 'Lu par', text: m.message_receipts.filter((r) => r.read_at).map((r) => people?.get(r.user_id)?.name).filter(Boolean).join(', ') || 'Personne pour le moment, ou les confirmations sont désactivées.' }) }] : []),
        ...(!mine ? [{ label: 'Signaler', on: () => report('message', m.id, m.kind === 'image' && m.payload.path && !m.payload.once ? () => proofOf('attachments', m.payload.path!, m.payload.fk ? () => clearFile(m) : undefined) : undefined, m.e2e ? () => readBefore(m) : undefined) }] : []),
        { label: 'Supprimer pour moi', danger: true, on: () => hide(m) },
        ...(mine || mod ? [{ label: 'Supprimer pour tous', danger: true, on: () => confirm('Supprimer ce message ?', 'Il disparaîtra pour tout le monde.', 'Supprimer', () => attempt(() => quickMsg(m, { deleted_at: new Date().toISOString() }, () => rpc(mine || v?.type === 'group' ? 'delete_message' : 'moderate_message', { m: m.id })))) }] : []),
      ],
    });
  };
  const more = () => sheet({ title, actions: [
    ...(canal ? [{ label: 'Infos du canal', on: () => n.navigate('Channel', { id: v!.channel!.community_id }) }, ...(chan && (chan.is_public || chan.staff) ? [{ label: 'Partager le canal', on: () => shareChannel(chan) }] : [])] : v?.type === 'channel' ? [{ label: 'Voir la communauté', on: () => n.navigate('Community', { id: v.channel!.community_id }) }] : [{ label: v?.type === 'group' ? 'Infos du groupe' : 'Voir le contact', on: () => (other ? n.navigate('Person', { id: other }) : n.navigate('ConvInfo', { id })) }]),
    { label: 'Rechercher', on: () => setFind('') }, { label: 'Médias, liens et documents', on: () => n.navigate('Shared', { id, since: row?.cleared_at ?? v?.cleared_at ?? null }) }, { label: 'Messages importants', on: () => n.navigate('Starred') }, { label: 'Résumer avec Vynex AI', on: () => withChat('Résumé', PROMPTS.summary, context) }, { label: lang ? `Traduction automatique : ${lang}` : 'Traduction automatique', on: () => pickAuto(id) },
    ...(v?.type === 'group' ? [{ label: 'Tontine', on: () => n.navigate('Tontine', { id }) }] : []),
    ...(v && v.type !== 'channel' ? [
      ...(v.type === 'direct' || admin ? [{ label: 'Messages temporaires', on: () => sheet({ title: 'Messages temporaires', text: 'Les prochains messages disparaîtront après ce délai, pour tout le monde.', actions: TTL.map(([s, l]) => ({ label: (v.ttl_seconds ?? 0) === s ? `${l} ✓` : l, on: () => attempt(async () => { await rpc('set_ttl', { c: id, seconds: s || null }); await reload('conv', 'inbox'); }, 'Enregistré') })) }) }] : []),
      { label: row && isMuted(row) ? 'Réactiver les alertes' : 'Mettre en sourdine', on: () => attempt(() => setState(me, id, { muted_until: row && isMuted(row) ? null : '2099-01-01' })) },
      { label: 'Vider la discussion pour moi', danger: true, on: () => confirm('Vider cette discussion ?', 'Les messages disparaissent chez vous seulement.', 'Vider', () => attempt(async () => { await setState(me, id, { cleared_at: new Date().toISOString() }); await reload('conv', 'msgs'); })) }] : []),
    ...(p ? [{ label: 'Signaler', on: () => report('user', p.id) }, { label: 'Bloquer', danger: true, on: () => block(me, p.id, p.name, () => n.popToTop()) }] : []),
    ...(blocked ? [{ label: 'Débloquer', on: () => askUnblock(blocked.id, blocked.name) }] : [])] });
  const found = find !== null && find.trim().length > 1 ? all.filter((m) => !m.deleted_at && m.body.toLowerCase().includes(find.trim().toLowerCase())) : null, data = found ?? all, pinned = server.find((m) => m.pinned_at && !m.deleted_at);
  const calling = (video: boolean) => { const who2 = v!.members.filter((m) => m.user_id !== me).map((m) => people?.get(m.user_id)).filter(Boolean) as Profile[]; if (who2.length > 11) return toast('Un appel réunit 12 personnes au maximum.'); if (who2.length) return start(who2, video);
    if (v!.type === 'direct') return toast('Cette personne n\'est pas disponible.');
    if (v!.members.length > 1 || conv.isPlaceholderData) return toast('Les membres du groupe arrivent. Réessayez dans un instant.');
    sheet({ title: 'Personne à appeler', text: 'Vous êtes seul dans ce groupe. Ajoutez des membres pour lancer un appel.', actions: [{ label: 'Ajouter des membres', main: true, on: () => n.navigate('ConvInfo', { id }) }] }); };
  const lines = useLines(data, all, people, me, canal, v?.type === 'group' || (v?.type === 'channel' && !canal), title, sealed && !found, !!msgs.hasNextPage, stars, picked, mark, unread?.n, tags);
  // Les actions passent par ici : toujours à jour, sans que les lignes ni le champ aient à changer
  const hand = useRef<Hand>(null!); hand.current = { menu, cancel, pick, reply: (m) => { if (canWrite && !m.locked && !m.deleted_at && !m.out) setReply(m); }, react: (m, e) => void react(m, e), call: calling, more: () => { if (msgs.hasNextPage && !msgs.isFetchingNextPage) void msgs.fetchNextPage(); }, info: () => (other ? n.navigate('Person', { id: other }) : canal ? n.navigate('Channel', { id: v!.channel!.community_id }) : v?.type === 'channel' ? n.navigate('Community', { id: v.channel!.community_id }) : n.navigate('ConvInfo', { id })), options: more, back: () => n.goBack(), send, onType: () => void onType(), context,
    saveEdit: (t) => attempt(() => quickMsg(edit!, { body: t, edited_at: new Date().toISOString() }, () => (edit!.e2e ? withKey(me, id, async (kid) => rpc('edit_sealed', { m: edit!.id, p_sealed: await shutMsg(me, id, kid, edit!.id, { k: 'text', b: t, p: edit!.payload as Record<string, unknown> }) })) : rpc('edit_message', { m: edit!.id, p_body: t })))).then((good) => { if (good) setEdit(null); return good; }) };
  const box = useMemo(() => ({ send: ((...a) => hand.current.send(...a)) as Send, onType: () => hand.current.onType(), context: () => hand.current.context(), saveEdit: (t: string) => hand.current.saveEdit(t), clearReply: () => setReply(null), clearEdit: () => setEdit(null) }), []);
  if (!v) return <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}><View style={{ padding: 12 }}><Ico icon={ArrowLeft} label="Retour" on={() => n.goBack()} /></View><Empty q={conv} title="Discussion indisponible" text="Vous n'en faites plus partie, ou elle a été supprimée." /></SafeAreaView>;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        {picked ? <PickBar n={picked.length} close={() => setPicked(null)} copy={sendable.some((m) => !!m.body) ? () => { void setStringAsync(sendable.filter((m) => !!m.body).map((m) => m.body).join('\n')); toast('Copié'); setPicked(null); } : undefined} forward={sendable.length && sendable.length === chosen.length ? () => { const ids = sendable.map((m) => m.id); setPicked(null); n.navigate('Forward', { ids, from: id }); } : undefined} remove={hideAll} /> : <Top id={id} v={v} p={face ?? p} shut={!!blocked} title={title} canal={canal} chan={chan} count={conv.isPlaceholderData ? row?.member_count ?? 1 : v.members.length} people={people} typing={typing} hand={hand} />}
        <NetLine />
        {!!v.members.length && v.type !== 'channel' && <ChangeLine id={id} me={me} ids={v.members.map((m) => m.user_id)} people={people} />}
        {find !== null && <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 8 }}><View style={{ flex: 1 }}><SearchBar value={find} on={setFind} placeholder="Rechercher dans la discussion" /></View><Pressable accessibilityRole="button" onPress={() => setFind(null)} style={{ minHeight: 44, justifyContent: 'center', paddingRight: 18 }}><Txt bold style={{ color: c.main }}>Fermer</Txt></Pressable></View>}
        {pinned && find === null && <Pressable accessibilityRole="button" accessibilityLabel="Message épinglé" onPress={() => { const i = all.findIndex((m) => m.id === pinned.id); if (i >= 0) list.current?.scrollToIndex({ index: i, viewPosition: 0.5 }); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 18, minHeight: 44, backgroundColor: c.bg2 }}><Pin size={16} color={c.main} /><Txt n={1} style={{ flex: 1, fontSize: 14 }}>{preview(pinned.kind, pinned.locked ? null : pinned.body)}</Txt></Pressable>}
        <View style={{ flex: 1, backgroundColor: c.wall }}>
          {c.motif && <Motif dark={c.isDark} />}
          {msgs.isPending && !all.length ? <View style={{ flex: 1, justifyContent: 'center' }}><Calm /></View> : msgs.isError && !all.length ? <Empty q={msgs} title="" /> : data.length ? <Feed lines={lines} list={list} hand={hand} me={me} canal={canal} lang={lang} far={far} seal={sealed && !found && !server.some((m) => m.e2e) ? id : undefined} />
            : <View style={{ flex: 1, justifyContent: 'center' }}><Empty title={found ? 'Aucun résultat' : canal ? (canWrite ? 'Publiez votre premier message' : 'Aucune publication pour le moment') : 'Écrivez le premier message'} text={found ? 'La recherche porte sur les messages déjà chargés.' : canal ? 'Texte, photos, vidéos, vocaux, documents et sondages.' : v.ttl_seconds ? 'Les messages temporaires sont activés ici.' : undefined} /></View>}
          <Down far={far} list={list} />
        </View>
        {blocked ? <View style={{ alignItems: 'center', gap: 4, padding: 14 }}><Txt dim style={{ textAlign: 'center' }}>Vous avez bloqué cette personne.</Txt><Button label="Débloquer" kind="link" onPress={() => askUnblock(blocked.id, blocked.name)} /></View> : canWrite ? <Composer key={id} me={me} conv={id} {...box} names={tags} back={back} reply={reply} edit={edit} draft={draft} suggest={top && !top.deleted_at && !top.locked && top.kind === 'text' && top.sender_id && top.sender_id !== me && !canal ? top.id : undefined} /> : canal ? <Quiet me={me} conv={id} off={!!chan && isMuted(chan)} ready={!!chan} /> : <Txt dim style={{ textAlign: 'center', padding: 18 }}>{v.type === 'channel' ? 'Vous pouvez lire ce salon, sans y écrire.' : 'Seuls les administrateurs peuvent écrire ici.'}</Txt>}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
/** Haut de la discussion. À part : « En ligne » et « écrit… » changent souvent, sans que les messages bougent. */
const Top = memo(function Top({ id, v, p, shut, title, canal, chan, count, people, typing: writers, hand }: { id: string; v: Conv; p?: Profile; shut?: boolean; title: string; canal: boolean; chan?: Chan; count: number; people?: Map<string, Profile>; typing: Flag<string[]>; hand: RefObject<Hand> }) {
  usePulse(); const c = useTheme(), typing = writers(), on = isOnline(p);
  const status = typing.length ? (v.type === 'direct' ? 'écrit…' : `${people?.get(typing[0])?.name?.split(' ')[0] ?? 'Quelqu\'un'} écrit…`) : v.type === 'direct' ? seenText(p) : v.type === 'group' ? many(count) : canal ? (chan ? subs(chan.members) : 'Canal') : v.channel?.kind === 'announcement' ? 'Annonces' : 'Salon';
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 6, minHeight: 60, borderBottomWidth: 1, borderColor: c.line }}>
      <Ico icon={ArrowLeft} label="Retour" on={() => hand.current.back()} bg="transparent" size={42} />
      <Pressable accessibilityRole="button" accessibilityLabel={`Infos, ${title}`} onPress={() => hand.current.info()} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }}>{p ? <Avatar p={p} size={42} online={on} /> : <GroupAvatar id={canal ? v.channel!.community_id : id} name={title} path={v.avatar_path} size={42} />}<View style={{ flex: 1 }}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Txt bold n={1} style={{ flexShrink: 1 }}>{title}</Txt><PlusMark p={p} size={13} /></View>{!!status && <Txt n={1} style={{ fontSize: 13, color: typing.length || on ? c.ok : c.dim }}>{status}</Txt>}</View></Pressable>
      {v.type !== 'channel' && !shut && <><Ico icon={Phone} label="Appel audio" on={() => hand.current.call(false)} bg="transparent" size={42} /><Ico icon={Video} label="Appel vidéo" on={() => hand.current.call(true)} bg="transparent" size={42} /></>}<Ico icon={EllipsisVertical} label="Plus d'options" on={() => hand.current.options()} bg="transparent" size={42} />
    </View>
  );
});
const GAP = { padding: 12, gap: 3 }, idOf = (x: Line) => x.m.id;
/** Les messages. Redessinée seulement si une ligne change, et alors seulement cette ligne. */
const Feed = memo(function Feed({ lines, list, hand, me, canal, lang, far, seal }: { lines: Line[]; list: RefObject<FlatList | null>; hand: RefObject<Hand>; me: string; canal: boolean; lang?: string; far: Flag<boolean>; seal?: string }) {
  const draw = useCallback(({ item }: { item: Line }) => <Line_ x={item} hand={hand} me={me} canal={canal} lang={lang} />, [me, canal, lang]), more = useCallback(() => hand.current.more(), []);
  const scroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => { const x = e.nativeEvent.contentOffset.y > 500; if (x !== far.getState()) far.setState(x, true); }, []), miss = useCallback((i: { averageItemLength: number; index: number }) => list.current?.scrollToOffset({ offset: i.averageItemLength * i.index }), []);
  return <FlatList ref={list} inverted data={lines} keyExtractor={idOf} contentContainerStyle={GAP} keyboardShouldPersistTaps="handled" onEndReachedThreshold={2} onEndReached={more} onScroll={scroll} scrollEventThrottle={120} onScrollToIndexFailed={miss} renderItem={draw} initialNumToRender={13} maxToRenderPerBatch={8} windowSize={7} ListHeaderComponent={seal ? <SealLine id={seal} /> : undefined} />;
});
function Down({ far, list }: { far: Flag<boolean>; list: RefObject<FlatList | null> }) {
  const c = useTheme(); return far() ? <View style={{ position: 'absolute', right: 14, bottom: 14 }}><Ico icon={ChevronDown} label="Aller au dernier message" on={() => list.current?.scrollToOffset({ offset: 0, animated: true })} bg={c.bg2} /></View> : null;
}
/** Barre du haut pendant une sélection. */
function PickBar({ n, close, copy, forward, remove }: { n: number; close: () => void; copy?: () => void; forward?: () => void; remove: () => void }) {
  const c = useTheme();
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 6, minHeight: 60, borderBottomWidth: 1, borderColor: c.line }}>
    <Ico icon={X} label="Annuler la sélection" on={close} bg="transparent" size={42} />
    <Txt bold style={{ flex: 1, fontSize: 17 }}>{n > 1 ? `${n} sélectionnés` : '1 sélectionné'}</Txt>
    {!!copy && <Ico icon={Copy} label="Copier la sélection" on={copy} bg="transparent" size={42} />}
    {!!forward && <Ico icon={Share2} label="Transférer la sélection" on={forward} bg="transparent" size={42} />}
    <Ico icon={Trash2} label="Supprimer la sélection pour moi" on={remove} bg="transparent" size={42} />
  </View>;
}
/** « Annuler l'envoi », le temps que le message est retenu. */
function Undo({ until, on }: { until: number; on: () => void }) {
  const c = useTheme(), [open, setOpen] = useState(() => until > Date.now());
  useEffect(() => { if (!open) return; const t = setTimeout(() => setOpen(false), until - Date.now()); return () => clearTimeout(t); }, [open, until]);
  return open ? <Pressable accessibilityRole="button" onPress={on} hitSlop={8} style={{ alignSelf: 'flex-end', minHeight: 36, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 18, backgroundColor: c.bg2 }}><Txt bold style={{ fontSize: 14, color: c.main }}>Annuler l'envoi</Txt></Pressable> : null;
}
const faces = new Map<string, Profile>();
/** Nom et photo seulement : l'heure de sa dernière connexion change sans cesse, et ses messages n'ont pas à être redessinés pour ça. */
const faceOf = (p?: Profile) => { if (!p) return undefined; const o = faces.get(p.id); if (o && o.name === p.name && o.avatar_url === p.avatar_url) return o; faces.set(p.id, p); return p; };
/** Message reçu que je viens de lire : sa ligne ne montre pas ma propre lecture, elle n'a pas à changer. */
const sameShown = (a: Shown, b: Shown) => a.out === b.out && (Object.keys(b) as (keyof Shown)[]).every((k) => k === 'message_receipts' || a[k] === b[k]);
/** Ce que chaque ligne doit savoir de ses voisines. Une ligne inchangée garde le même objet : elle n'est pas redessinée. */
function useLines(data: Shown[], all: Shown[], people: Map<string, Profile> | undefined, me: string, canal: boolean, many: boolean, title: string, sealed: boolean, more: boolean, stars?: string[], picked?: string[] | null, mark?: string, news?: number, tags = ''): Line[] {
  const old = useRef(new Map<string, Line>()), last = useRef<Line[]>([]);
  return useMemo(() => {
    const now = new Map<string, Line>(), quoted = data.some((m) => m.reply_to) ? new Map(all.map((m) => [m.id, m])) : undefined, days = data.map((m) => dayName(m.created_at));
    // Là où le chiffrement commence : avant lui, les messages étaient lisibles par le serveur, on ne prétend pas le contraire
    let oldest = -1; if (sealed) data.forEach((m, i) => { if (m.e2e) oldest = i; }); const began = oldest === data.length - 1 && more ? -1 : oldest;
    const out = data.map((m, i): Line => {
      const prev = data[i + 1], next = data[i - 1], day = days[i + 1] !== days[i], theirs = !canal && !!m.sender_id && m.sender_id !== me, quote = m.reply_to ? quoted?.get(m.reply_to) : undefined;
      const x: Line = { picked: picked && m.kind !== 'system' && !m.out && !m.deleted_at ? picked.includes(m.id) : undefined, news: m.id === mark ? news! : 0, tags, star: !!stars?.includes(m.id), m, day: day ? days[i] : '', first: prev?.sender_id !== m.sender_id, tail: !next || next.sender_id !== m.sender_id || next.kind === 'system' || days[i - 1] !== days[i], seal: i === began, plain: i < oldest && !m.e2e && !m.out && !m.deleted_at && m.kind !== 'system', face: theirs ? faceOf(people?.get(m.sender_id!)) : undefined, name: many && m.sender_id !== me && (day || prev?.sender_id !== m.sender_id) ? people?.get(m.sender_id ?? '')?.name ?? 'Utilisateur' : '', quote, quoteName: !quote ? '' : canal ? title : quote.sender_id === me ? 'Vous' : people?.get(quote.sender_id ?? '')?.name ?? 'Utilisateur' };
      const o = old.current.get(m.id), kept = o && (Object.keys(x) as (keyof Line)[]).every((k) => o[k] === x[k] || (k === 'm' && (canal || m.sender_id !== me) && sameShown(o.m, m))) ? o : x; now.set(m.id, kept); return kept;
    });
    old.current = now; const l = last.current; return (last.current = l.length === out.length && l.every((x, i) => x === out[i]) ? l : out);
  }, [data, all, people, me, canal, many, title, sealed, more, stars, picked, mark, news, tags]);
}
const typingAllowed = (me: string) => client.fetchQuery({ queryKey: ['typing-ok'], staleTime: 300_000, queryFn: async () => (await supabase.from('privacy_settings').select('typing').eq('user_id', me).single()).data?.typing !== false });
export const GroupAvatar = ({ id, name, path, size }: { id: string; name: string; path: string | null; size: number }) => <Avatar p={{ id, name, avatar_url: usePicture('avatars', path).data ?? null }} size={size} />;

const many = (n: number) => `${n} membre${n > 1 ? 's' : ''}`;
type Hand = { menu: (m: Shown) => void; cancel: (id: string) => void; pick: (id: string) => void; reply: (m: Shown) => void; react: (m: Shown, e: string) => void; call: (video: boolean) => void; more: () => void; info: () => void; options: () => void; back: () => void; send: Send; onType: () => void; context: () => string; saveEdit: (t: string) => Promise<boolean> };
type Line = { m: Shown; star: boolean; picked?: boolean; news: number; tags: string; name: string; day: string; tail: boolean; first: boolean; seal: boolean; plain: boolean; quote?: Shown; quoteName: string; face?: Profile };
/** Une ligne de la discussion. Redessinée seulement si son message change, pas à chaque événement. */
const Line_ = memo(function Line_({ x: { day, first, seal, news, picked, ...b }, hand, me, canal, lang }: { x: Line; hand: RefObject<Hand>; me: string; canal: boolean; lang?: string }) {
  const c = useTheme(), { m } = b; // liste inversée : le jour s'affiche au-dessus
  return <View style={{ gap: 6, marginTop: first && !day ? 8 : 0 }}>{seal && <SealLine id={m.conversation_id} />}{!!day && <View style={{ alignSelf: 'center', backgroundColor: c.bg2, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 3, marginVertical: 8 }}><Txt dim style={{ fontSize: 13 }}>{day}</Txt></View>}{news > 0 && <View style={{ alignSelf: 'stretch', alignItems: 'center', backgroundColor: c.bg2, borderRadius: 10, paddingVertical: 5 }}><Txt bold style={{ fontSize: 13, color: c.main }}>{news > 1 ? `${news} messages non lus` : '1 message non lu'}</Txt></View>}<Swipe on={() => hand.current.reply(m)}><Bubble {...b} me={me} canal={canal} lang={lang} onCall={(v) => hand.current.call(v)} onMenu={() => hand.current.menu(m)} onView={() => openView(m, m.out?.file?.uri)} onReact={(e) => hand.current.react(m, e)} /></Swipe>{!!m.out?.after && <Undo until={m.out.after} on={() => hand.current.cancel(m.id)} />}{picked !== undefined && <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: picked }} accessibilityLabel={picked ? 'Retirer de la sélection' : 'Sélectionner ce message'} onPress={() => hand.current.pick(m.id)} style={{ position: 'absolute', top: 0, bottom: 0, left: -8, right: -8, borderRadius: 10, backgroundColor: picked ? 'rgba(46,111,255,0.28)' : 'transparent' }} />}</View>;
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
  const c = useTheme(), video = !!m.payload.video, I = video ? Video : PhoneMissed, t = callText(video, mine ? 'attente' : 'manque');
  return <Pressable accessibilityRole="button" accessibilityLabel={`${t}, ${mine ? 'réessayer' : 'rappeler'}`} onPress={() => on(video)} style={({ pressed }) => ({ alignSelf: mine ? 'flex-end' : 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: c.bg2, borderRadius: 18, paddingVertical: 10, paddingHorizontal: 14, opacity: pressed ? 0.6 : 1 })}>
    <View style={{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: c.bg }}><I size={19} color={mine ? c.dim : c.danger} /></View>
    <View><Txt bold style={{ fontSize: 15 }}>{t}</Txt><Txt dim style={{ fontSize: 13 }}>{`${hour(m.created_at)}, ${mine ? 'appuyez pour réessayer' : 'appuyez pour rappeler'}`}</Txt></View>
  </Pressable>;
}
/** Messages fermés que ce téléphone ne peut pas ouvrir : ils datent d'avant sa connexion. Une ligne, et quoi faire. */
function Before({ n: many }: { n: number }) {
  const c = useTheme(), n = useNav();
  return <Pressable accessibilityRole="button" onPress={() => n.navigate('Settings', { page: 'chiffrement' })} style={({ pressed }) => ({ alignSelf: 'center', maxWidth: '88%', flexDirection: 'row', alignItems: 'center', gap: 9, backgroundColor: c.bg2, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 9, marginVertical: 6, opacity: pressed ? 0.6 : 1 })}><Lock size={15} color={c.dim} /><Txt dim style={{ fontSize: 13, flexShrink: 1 }}>{many > 1 ? `${many} messages chiffrés, envoyés avant la connexion de ce téléphone. Touchez pour en savoir plus.` : 'Message chiffré, envoyé avant la connexion de ce téléphone. Touchez pour en savoir plus.'}</Txt></Pressable>;
}
function Bubble({ tags, star, plain, canal, lang, m, me, name, quote, quoteName, onCall, onMenu, onView, onReact, tail, face }: { tags: string; star: boolean; plain: boolean; canal?: boolean; lang?: string; face?: Profile; tail: boolean; m: Shown; me: string; name: string; quote?: Shown; quoteName: string; onCall: (video: boolean) => void; onMenu: () => void; onView: () => void; onReact: (e: string) => void }) {
  const auto = useTranslated(m, me, lang), up = useUp((s) => s[m.id]), once = !!m.payload.once, canTranslate = useTranslate(), c = useTheme(), mine = !canal && m.sender_id === me, fg = mine ? '#FFFFFF' : c.text, big = m.kind === 'sticker' && !m.deleted_at, uri = m.out?.file?.uri, media = (m.kind === 'image' || m.kind === 'video') && !m.deleted_at && !once, over = media && !m.body && !m.payload.fwd, soft = over ? '#FFFFFF' : fg;
  const got = m.message_receipts.length, read = got > 0 && m.message_receipts.every((r) => r.read_at), S = m.out ? (m.out.failed ? CircleAlert : Clock) : got ? CheckCheck : Check, groups = canal ? counted(m, me) : Object.entries(m.message_reactions.reduce<Record<string, number>>((a, r) => ({ ...a, [r.emoji]: (a[r.emoji] ?? 0) + 1 }), {}));
  if (m.kind === 'system' && m.payload.call) return <MissedCall m={m} mine={mine} on={onCall} />;
  if (m.locked === 'cle' || m.locked === 'appareil') return <Before n={m.folded ?? 1} />;
  if (m.kind === 'system') return <Txt dim style={{ alignSelf: 'center', fontSize: 14 }}>{m.body}</Txt>;
  const meta = <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-end', ...(over ? { position: 'absolute' as const, right: 9, bottom: 9, backgroundColor: 'rgba(0,0,0,0.55)', borderRadius: 10, paddingHorizontal: 7, paddingVertical: 2 } : { marginTop: 2 }) }}>{!!m.pinned_at && <Pin size={11} color={big ? c.dim : fg} />}{!!m.expires_at && <Clock size={11} color={big ? c.dim : fg} />}<Txt style={{ color: big ? c.dim : soft, fontSize: 12, lineHeight: 16, opacity: 0.85 }}>{(star ? '★ ' : '') + (plain ? 'Non chiffré, ' : '') + (m.edited_at ? 'Modifié, ' : '') + hour(m.created_at)}</Txt>{mine && !m.deleted_at && <View accessibilityLabel={m.out ? (m.out.failed ? 'Échec d\'envoi' : 'En attente') : read ? 'Lu' : got ? 'Distribué' : 'Envoyé'}><S size={15} color={m.out?.failed ? c.danger : read ? (big ? c.main : '#8FE3FF') : big ? c.dim : soft} strokeWidth={2.4} /></View>}</View>;
  return (
    <View style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: canal ? '94%' : mine ? '84%' : '90%', flexDirection: 'row', alignItems: 'flex-end', gap: 7 }}>
      {/* Sa photo à côté de chacun de ses messages */}
      {!mine && !canal && <Avatar p={face ?? { id: m.sender_id ?? '', name: name || 'Utilisateur' }} size={30} />}
      <View style={{ flexShrink: 1, alignItems: mine ? 'flex-end' : 'flex-start' }}>
      {!!name && <Txt bold style={{ fontSize: 13, color: c.main, marginLeft: 12, marginBottom: 2 }}>{name}</Txt>}
      <Pressable accessibilityRole="button" accessibilityHint="Appui long pour les actions" onLongPress={onMenu} delayLongPress={280} onPress={m.out?.failed ? onMenu : undefined} style={{ borderRadius: 18, borderBottomRightRadius: mine && tail ? 5 : 18, borderBottomLeftRadius: !mine && tail ? 5 : 18, paddingHorizontal: big ? 0 : media ? 3 : 12, paddingVertical: big ? 0 : media ? 3 : 8, backgroundColor: big ? 'transparent' : mine ? c.bub : c.field, opacity: m.out && !m.out.failed && !media ? 0.75 : 1 }}>
        {m.payload.fwd && <Txt style={{ color: fg, fontSize: 13, opacity: 0.8 }}>Transféré</Txt>}
        {!!m.reply_to && <View style={{ borderLeftWidth: 3, borderColor: fg, backgroundColor: 'rgba(128,128,150,0.2)', borderRadius: 9, paddingHorizontal: 10, paddingVertical: 5, marginBottom: 5 }}>{quote ? <><Txt bold style={{ color: fg, fontSize: 13 }}>{quoteName}</Txt><Txt n={2} style={{ color: fg, fontSize: 14 }}>{preview(quote.kind, quote.locked ? null : quote.body, !!quote.deleted_at)}</Txt></> : <Txt style={{ color: fg, fontSize: 14 }}>Message plus ancien</Txt>}</View>}
        {m.deleted_at ? <Txt style={{ color: fg, opacity: 0.75 }}>Message supprimé</Txt> : m.locked ? <Txt style={{ color: fg, opacity: 0.85 }}>{m.locked === 'version' ? 'Installez la dernière version de Vynex pour lire ce message.' : 'Message non vérifié : il a été modifié en route, ou ne vient pas de cette personne.'}</Txt> : big ? (STICKERS[m.payload.st ?? ''] ? <Image source={STICKERS[m.payload.st!][1]} accessibilityLabel={`Autocollant ${m.body}`} fadeDuration={0} style={{ width: 168, height: 168 }} /> : <Txt style={{ fontSize: 70, lineHeight: 86 }}>{m.body}</Txt>) : once ? <Once m={m} me={me} fg={fg} pending={!!m.out} /> : m.kind === 'image' || m.kind === 'gif' ? <Photo m={m} uri={uri} onOpen={onView} onHold={onMenu} /> : m.kind === 'video' ? <Clip m={m} me={me} uri={uri} onOpen={onView} onHold={onMenu} /> : m.kind === 'voice' ? <Voice m={m} fg={fg} uri={m.out?.wait ? '' : uri} /> : m.kind === 'file' ? <Doc m={m} fg={fg} /> : m.kind === 'location' ? (m.payload.live ? <LivePlace m={m} me={me} fg={fg} /> : <Place m={m} fg={fg} />) : m.kind === 'contact' ? <ContactCard m={m} fg={fg} /> : m.kind === 'poll' ? <Poll m={m} fg={fg} me={me} /> : null}
        {!m.deleted_at && !!m.body && ['text', 'image', 'video', 'file', 'voice'].includes(m.kind) && <Txt style={{ color: fg, paddingHorizontal: media ? 8 : 0, paddingTop: m.kind === 'text' ? 0 : 5 }}>{linked(m.body, mine ? '#FFFFFF' : c.main, onMenu, tags)}</Txt>}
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
