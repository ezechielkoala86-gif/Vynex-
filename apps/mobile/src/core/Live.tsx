import * as Notifications from 'expo-notifications';
import { useEffect, useRef } from 'react';
import { AppState, Linking, Vibration } from 'react-native';
import { join } from '../features/communities/Communities';
import { opened } from '../features/messages/Chat';
import { isMuted, preview, type Msg, type Row } from '../features/messages/data';
import { flush } from '../features/messages/outbox';
import { ding } from '../features/messages/parts';
import { alertes, onLive, onOpened } from './alertes';
import { client, refreshOld, usePerson, usePulse } from './db';
import type { InfiniteData } from '@tanstack/react-query';
import { nav } from './nav';
import { msgChannel, pushOn } from './push';
import { fetchProfiles, searchProfiles } from './profiles';
import { supabase } from './supabase';
import { pickPrefs, usePlus, usePrefs } from './theme';

/** Au démarrage, la navigation met un instant à être prête. */
const go = (f: () => void, n = 0) => { if (nav.isReady()) f(); else if (n < 50) setTimeout(() => go(f, n + 1), 100); };
let joined = false; // liaison directe active : inutile de redemander les messages en boucle
/** Signe de vie : c'est lui qui affiche « En ligne » chez les amis. Seulement app visible. */
const beat = (me: string) => { if (AppState.currentState === 'active') void supabase.from('profiles').update({ last_seen_at: new Date().toISOString() }).eq('id', me).then(() => {}); };
/** Un message reçu s'affiche tout de suite, avant même la vérification auprès du serveur. */
function show(m: Msg) {
  if (!m.id || !m.conversation_id || !m.created_at) return;
  client.setQueriesData<InfiniteData<Msg[]>>({ queryKey: ['msgs', m.conversation_id] }, (d) => (!d?.pages.length || d.pages.some((p) => p.some((x) => x.id === m.id)) || (d.pages[0][0]?.created_at ?? '') > m.created_at ? d : { ...d, pages: [[{ ...m, payload: m.payload ?? {}, message_reactions: [], message_receipts: [], poll_votes: [] }, ...d.pages[0]], ...d.pages.slice(1)] }));
}
/** Aperçu ajouté, texte modifié, message supprimé ou épinglé : la discussion gardée sur le téléphone suit, même fermée. */
function change(m: Msg) {
  if (!m.id || !m.conversation_id) return;
  const known = Object.fromEntries(Object.entries(m).filter(([k, v]) => v !== undefined && !(v === null && ['thumb', 'payload', 'body'].includes(k))));
  client.setQueriesData<InfiniteData<Msg[]>>({ queryKey: ['msgs', m.conversation_id] }, (d) => (!d?.pages.some((p) => p.some((x) => x.id === m.id)) ? d : { ...d, pages: d.pages.map((p) => p.map((x) => (x.id === m.id ? { ...x, ...known, ...(m.deleted_at && { thumb: null }) } : x))) }));
}
/** Temps réel : la base n'envoie que ce que j'ai le droit de lire. Les écrans ouverts se rechargent. */
export function Live({ me }: { me: string }) {
  const wait = useRef(new Map<string, ReturnType<typeof setTimeout>>()), plus = usePerson(me)?.plus;
  useEffect(() => { if (plus !== undefined) usePlus.setState({ on: plus }); }, [plus]);
  useEffect(() => {
    const soon = (k: string, key: unknown[]) => { if (wait.current.has(k)) return; wait.current.set(k, setTimeout(() => { wait.current.delete(k); void client.invalidateQueries({ queryKey: key }); }, 250)); };
    const t = (table: string, keys: string[], event: '*' | 'INSERT' = '*') => ch.on('postgres_changes', { event, schema: 'public', table }, () => keys.forEach((k) => soon(k, [k])));
    const ch = supabase.channel(`vynex-${me}`);
    ch.on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, (p) => { const m = (p.new ?? {}) as Partial<Msg>; if (p.eventType === 'INSERT') show(m as Msg); else if (p.eventType === 'UPDATE') change(m as Msg); if (m.conversation_id) soon('m' + m.conversation_id, ['msgs', m.conversation_id]); else soon('msgs', ['msgs']); soon('inbox', ['inbox']); if (p.eventType === 'INSERT' && m.sender_id && m.sender_id !== me) void arrived(m as Msg); });
    t('message_receipts', ['msgs', 'inbox']); t('message_reactions', ['msgs']); t('poll_votes', ['msgs']); t('conversations', ['inbox', 'conv']); t('conversation_members', ['inbox', 'conv']); t('friend_requests', ['requests']); t('friendships', ['friends', 'requests', 'search', 'people']); t('notifications', ['notices']); t('story_views', ['stories']); t('story_reactions', ['stories']);
    ch.on('postgres_changes', { event: '*', schema: 'public', table: 'stories' }, (p) => { soon('stories', ['stories']); const s = p.new as { user_id?: string }; if (p.eventType === 'INSERT' && s.user_id && s.user_id !== me && usePrefs.getState().notif.stories) void fetchProfiles([s.user_id]).then((x) => alertUser(x.get(s.user_id!)?.name ?? 'Vynex', 'a publié une story', { story: s.user_id! }, true)); });
    ch.subscribe((s) => { joined = s === 'SUBSCRIBED'; if (joined) { beat(me); for (const k of ['inbox', 'msgs']) soon(k, [k]); void refreshOld(['requests', 'stories', 'notices']); void flush(); } });
    return () => { void supabase.removeChannel(ch); wait.current.forEach(clearTimeout); wait.current.clear(); };
  }, [me]);

  /* Alertes : ce qui est arrivé app fermée est déjà sur le téléphone, on le montre avant même d'être reconnecté */
  useEffect(() => {
    const take = () => { for (const m of JSON.parse(alertes?.recents() ?? '[]') as Msg[]) { show(m); void client.invalidateQueries({ queryKey: ['msgs', m.conversation_id] }); void client.invalidateQueries({ queryKey: ['inbox'] }); } };
    take(); const off = onLive((l) => { if (l.type === 'message') take(); }), s = AppState.addEventListener('change', (x) => { if (x === 'active') { take(); void refreshOld(['inbox', 'msgs'], 0); if (!supabase.realtime.isConnected()) supabase.realtime.connect(); } });
    const open = onOpened('ouvrir', (o) => { if (o.type === 'discussion' && o.conv) go(() => nav.navigate('Chat', { id: o.conv! })); else if (o.person) go(() => nav.navigate('Person', { id: o.person! })); });
    return () => { off(); s.remove(); open(); };
  }, [me]);

  /* Présence : un signe de vie toutes les 30 secondes, app visible seulement, et dès le retour du réseau */
  useEffect(() => {
    let n = 0;
    const tick = () => {
      if (AppState.currentState !== 'active') return;
      beat(me); usePulse.setState((x) => x + 1, true);
      // Les amis sont relus à chaque fois ; les messages seulement une fois par minute, et si la liaison directe est coupée
      for (const k of !joined && n++ % 2 ? ['people', 'friends', 'inbox', 'msgs', 'requests'] : ['people', 'friends']) void client.invalidateQueries({ queryKey: [k] });
    };
    beat(me); const i = setInterval(tick, 30_000), s = AppState.addEventListener('change', (x) => { if (x === 'active') { beat(me); void refreshOld(['people', 'friends', 'inbox', 'stories', 'notices'], 3000); } });
    return () => { clearInterval(i); s.remove(); };
  }, [me]);

  /* Préférences : la version la plus récente gagne, puis suit le compte */
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>, off = () => {}, on = true;
    void supabase.from('user_settings').select('prefs').eq('user_id', me).single().then(({ data }) => {
      if (!on) return;
      const r = data?.prefs as { at?: number } | undefined, l = usePrefs.getState();
      if (r?.at && r.at > l.at) usePrefs.setState({ ...pickPrefs(r as object), mode: l.mode, at: r.at }); // sombre ou clair : le choix reste sur ce téléphone
      off = usePrefs.subscribe((s, old) => { if (s.at === old.at) return; clearTimeout(timer); timer = setTimeout(() => void supabase.from('user_settings').update({ prefs: { ...pickPrefs(s), at: s.at }, updated_at: new Date().toISOString() }).eq('user_id', me).then(() => {}), 1200); });
    });
    return () => { on = false; off(); clearTimeout(timer); };
  }, [me]);

  /* Liens vynex:// et notifications touchées */
  useEffect(() => {
    const url = (u?: string | null) => { const m = /vynex:\/\/(u|c)\/([a-z0-9_.]{3,64})/i.exec(u ?? ''); if (!m) return; if (m[1] === 'c') void join(m[2], (id) => nav.navigate('Community', { id })); else void searchProfiles(m[2]).then((l) => { const x = l.find((p) => p.username === m[2].toLowerCase()); if (x) nav.navigate('Person', { id: x.id }); }).catch(() => {}); };
    void Linking.getInitialURL().then(url); const a = Linking.addEventListener('url', (e) => url(e.url));
    const b = Notifications.addNotificationResponseReceivedListener((r) => { const d = r.notification.request.content.data as { conv?: string; story?: string; person?: string }; if (d?.conv) nav.navigate('Chat', { id: d.conv }); else if (d?.person) nav.navigate('Person', { id: d.person }); else if (d?.story) nav.navigate('StoryView', { user: d.story }); });
    return () => { a.remove(); b.remove(); };
  }, []);
  return null;
}
async function alertUser(title: string, body: string, data: Record<string, string>, local = false, id?: string) {
  if (usePrefs.getState().notif.dnd) return; // Ne pas déranger
  const front = AppState.currentState === 'active'; if (!front && !local && pushOn()) return; // le serveur prévient déjà
  const { notif: n } = usePrefs.getState();
  if (front) { ding(); if (n.vibrate && !n.silent) Vibration.vibrate(70); }
  await Notifications.scheduleNotificationAsync({ identifier: id, content: { title, body: n.preview ? body : 'Nouveau contenu', data: { ...data, kind: 'message' } }, trigger: { channelId: msgChannel() } as never }).catch(() => {});
}
async function arrived(m: Msg) {
  void supabase.rpc('mark_delivered', { c: m.conversation_id }).then(() => {});
  if (opened.id === m.conversation_id && AppState.currentState === 'active') return;
  await client.invalidateQueries({ queryKey: ['inbox'] });
  const r = client.getQueryData<Row[]>(['inbox'])?.find((x) => x.id === m.conversation_id), { notif: n } = usePrefs.getState();
  if (!r || isMuted(r) || (r.type === 'group' ? !n.groups : !n.messages)) return; // les salons de communauté n'alertent pas
  const who = (await fetchProfiles([m.sender_id!]).catch(() => null))?.get(m.sender_id!)?.name ?? 'Vynex';
  await alertUser(r.type === 'group' ? `${who}, ${r.title}` : who, preview(m.kind, m.body), { conv: m.conversation_id }, false, m.id);
}
