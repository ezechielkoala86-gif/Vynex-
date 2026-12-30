import * as Notifications from 'expo-notifications';
import { useEffect, useRef } from 'react';
import { AppState, Linking, Vibration } from 'react-native';
import { openInvite } from '../features/groups/invite';
import { chanOf, type Chan } from '../features/channels/data';
import { opened } from '../features/messages/Chat';
import { isMuted, preview, type Conv, type Msg, type Row } from '../features/messages/data';
import { arrive, change, gone, reaction, receipt, rowOf, vote } from '../features/messages/direct';
import { flush } from '../features/messages/outbox';
import { myDevice, openAll, openChange, sealReady } from '../features/messages/scelle';
import { FERME } from '../features/messages/scellePlan';
import { ding } from './sons';
import { alertes, onLive, onOpened } from './alertes';
import { client, known, refreshOld, usePerson, usePulse } from './db';
import { nav } from './nav';
import { msgChannel, pushOn } from './push';
import { fetchProfiles, searchProfiles } from './profiles';
import { calm, level, onBack } from './reseau';
import { supabase } from './supabase';
import { useBackgroundAsk } from '../features/settings/fond';
import { pickPrefs, usePlus, usePrefs } from './theme';

/** Au démarrage, la navigation met un instant à être prête. */
const go = (f: () => void, n = 0) => { if (nav.isReady()) f(); else if (n < 50) setTimeout(() => go(f, n + 1), 100); };
let joined = false; // liaison directe active : inutile de redemander les messages en boucle
/** Signe de vie : c'est lui qui affiche « En ligne » chez les amis. Seulement app visible. */
const beat = (me: string) => { if (AppState.currentState === 'active') void supabase.from('profiles').update({ last_seen_at: new Date().toISOString() }).eq('id', me).then(() => {}); };
/** Attente avant une relecture de contrôle, selon la connexion : tout est déjà appliqué en direct, elle ne fait que vérifier. */
const CHECK = [12_000, 60_000, 180_000];
/** Seule l'heure du dernier message a changé : rien à relire. C'est le cas à chaque message envoyé. */
function sameConv(n: Partial<Conv>): boolean {
  const v = client.getQueryData<Conv | null>(['conv', n.id]), r = n.id ? rowOf(n.id) : undefined, eq = (o: object, l: string[]) => l.every((k) => (o as Record<string, unknown>)[k] === (n as Record<string, unknown>)[k]);
  return (!!v || !!r) && (!v || eq(v, ['title', 'description', 'avatar_path', 'only_admins_send', 'only_admins_add', 'ttl_seconds', 'e2e_at'])) && (!r || eq(r, ['title', 'avatar_path', 'ttl_seconds']));
}
/** Temps réel : la base n'envoie que ce que j'ai le droit de lire. Les écrans ouverts se rechargent. */
export function Live({ me }: { me: string }) {
  const wait = useRef(new Map<string, ReturnType<typeof setTimeout>>()), plus = usePerson(me)?.plus;
  useEffect(() => { if (plus !== undefined) usePlus.setState({ on: plus }); }, [plus]);
  useBackgroundAsk();
  useEffect(() => {
    // Une lecture déjà en route n'est pas coupée : sur une connexion lente, elle ne finirait jamais. On relit juste après
    const soon = (k: string, key: unknown[], ms = 250) => { if (wait.current.has(k)) return; wait.current.set(k, setTimeout(() => { wait.current.delete(k); if (client.isFetching({ queryKey: key })) soon(k, key, 1500); else void client.invalidateQueries({ queryKey: key }); }, ms)); };
    const check = (key: unknown[]) => { const k = 'c' + key.join(); if (!wait.current.has(k)) wait.current.set(k, setTimeout(() => { wait.current.delete(k); void client.invalidateQueries({ queryKey: key }, { cancelRefetch: false }); }, CHECK[level()])); };
    const t = (table: string, keys: string[], event: '*' | 'INSERT' = '*') => ch.on('postgres_changes', { event, schema: 'public', table }, () => keys.forEach((k) => soon(k, [k])));
    const on = <T extends object>(table: string, f: (kind: string, now: T, old: Partial<T>) => void) => ch.on('postgres_changes', { event: '*', schema: 'public', table }, (p) => f(p.eventType, p.new as T, p.old as Partial<T>));
    const ch = supabase.channel(`vynex-${me}`), strangers = new Set<string>(); // salons de communauté : jamais dans la liste d'accueil
    // Un message fermé s'ouvre d'abord. Ce qui le suit attend son tour : l'ordre est gardé
    let line = Promise.resolve(), queued = 0; const inTurn = (f: () => Promise<void> | void) => { queued++; line = line.then(f).catch(() => {}).finally(() => { queued--; }); };
    on<Msg>('messages', (kind, m, old) => {
      if (kind === 'DELETE') { if (old.id) { const last = client.getQueryData<Row[]>(['inbox'])?.some((r) => r.last_id === old.id); gone(old.id); if (last) soon('inbox', ['inbox']); } return; }
      if (m.sealed || m.body === FERME) inTurn(async () => { try { moved(kind, await openChange(me, m)); } catch { soon('msgs', ['msgs', m.conversation_id], 2000); soon('inbox', ['inbox'], 2000); } }); else if (queued) inTurn(() => moved(kind, m)); else moved(kind, m);
    });
    const moved = (kind: string, m: Msg) => {
      const canal = chanOf(m.conversation_id); if (kind === 'UPDATE') { change(m); return canal ? undefined : check(['msgs', m.conversation_id]); }
      const front = opened.id === m.conversation_id && AppState.currentState === 'active'; arrive(m, me, front);
      if (canal) { check(['msgs', m.conversation_id]); check(['channels']); if (m.sender_id !== me) void published(canal, m, front); return; }
      if (!rowOf(m.conversation_id) && !strangers.has(m.conversation_id)) { strangers.add(m.conversation_id); soon('inbox', ['inbox']); soon('channels', ['channels']); }
      check(['msgs', m.conversation_id]); check(['inbox']); if (m.sender_id && m.sender_id !== me) void arrived(m, front);
    };
    on<Parameters<typeof receipt>[0]>('message_receipts', (kind, x) => { if (kind !== 'DELETE') receipt(x, me); });
    on<{ message_id: string; user_id: string; emoji: string }>('message_reactions', (kind, x, o) => { if (kind !== 'DELETE') reaction(x.message_id, x.user_id, x.emoji); else if (o.message_id && o.user_id) reaction(o.message_id, o.user_id, null); });
    on<{ message_id: string; user_id: string; choice: number }>('poll_votes', (kind, x, o) => { if (kind !== 'DELETE') vote(x.message_id, x.user_id, x.choice); else if (o.message_id && o.user_id) vote(o.message_id, o.user_id, null); });
    on<Conv>('conversations', (kind, n) => { if (kind === 'UPDATE' && sameConv(n)) return; for (const k of ['inbox', 'conv']) soon(k, [k]); });
    t('conversation_members', ['inbox', 'conv']); t('friend_requests', ['requests']); t('friendships', ['friends', 'requests', 'search', 'people']); t('notifications', ['notices']); t('story_views', ['stories']); t('story_reactions', ['stories']);
    ch.on('postgres_changes', { event: '*', schema: 'public', table: 'stories' }, (p) => { soon('stories', ['stories']); const s = p.new as { user_id?: string }; if (p.eventType === 'INSERT' && s.user_id && s.user_id !== me && usePrefs.getState().notif.stories) void fetchProfiles([s.user_id]).then((x) => alertUser(x.get(s.user_id!)?.name ?? 'Vynex', 'a publié une story', { story: s.user_id! }, true)); });
    ch.subscribe((s) => { joined = s === 'SUBSCRIBED'; if (joined) { beat(me); for (const k of ['inbox', 'channels', 'msgs']) soon(k, [k]); void calm().then(() => refreshOld(['requests', 'stories', 'notices'])); void flush(); } });
    return () => { void supabase.removeChannel(ch); wait.current.forEach(clearTimeout); wait.current.clear(); };
  }, [me]);

  /* Chiffrement : ce téléphone fait connaître ses clés publiques, puis les discussions prêtes passent en chiffré si le responsable l'a décidé */
  useEffect(() => { const go = () => void calm().then(() => myDevice(me)).then((d) => (d ? sealReady(me) : undefined)).catch(() => {}); const t = setTimeout(go, 2500), off = onBack(go); return () => { clearTimeout(t); off(); }; }, [me]);

  /* Le réseau revient : ce qui n'avait pas pu se charger est redemandé */
  useEffect(() => onBack(() => { if (AppState.currentState === 'active') void client.invalidateQueries({ predicate: (q) => q.state.status === 'error' && q.state.fetchStatus !== 'fetching' }); }), []);

  /* Alertes : ce qui est arrivé app fermée est déjà sur le téléphone, on le montre avant même d'être reconnecté */
  useEffect(() => {
    const take = async () => { const l = JSON.parse(alertes?.recents() ?? '[]') as Msg[]; for (const m of l.some((x) => x.sealed) ? await openAll(me, l).catch(() => []) : l) { arrive(m, me, opened.id === m.conversation_id); if (chanOf(m.conversation_id)) void client.invalidateQueries({ queryKey: ['channels'] }); else if (!rowOf(m.conversation_id)) void client.invalidateQueries({ queryKey: ['inbox'] }); } };
    void take(); const off = onLive((l) => { if (l.type === 'message') void take(); }), s = AppState.addEventListener('change', (x) => { if (x === 'active') { void take(); void refreshOld(['inbox', 'msgs'], 0); if (!supabase.realtime.isConnected()) supabase.realtime.connect(); } });
    const open = onOpened('ouvrir', (o) => { if (o.type === 'discussion' && o.conv) go(() => nav.navigate('Chat', { id: o.conv! })); else if (o.page) go(() => nav.navigate('Settings', { page: o.page! })); else if (o.person) go(() => nav.navigate('Person', { id: o.person! })); });
    return () => { off(); s.remove(); open(); };
  }, [me]);

  /* Présence : un signe de vie toutes les 30 secondes, app visible seulement, et dès le retour du réseau */
  useEffect(() => {
    let n = 0;
    const tick = () => {
      if (AppState.currentState !== 'active') return;
      beat(me); usePulse.setState((x) => x + 1, true);
      // Les amis sont relus à chaque fois, deux fois moins souvent si la connexion est lente ; les messages une fois par minute, et seulement si la liaison directe est coupée
      n++; const keys = [...(level() && n % 2 ? [] : ['people', 'friends']), ...(!joined && n % 2 === 0 ? ['inbox', 'msgs', ...(level() ? [] : ['requests'])] : [])];
      for (const k of keys) void client.invalidateQueries({ queryKey: [k] }, { cancelRefetch: false });
    };
    beat(me); const i = setInterval(tick, 30_000), s = AppState.addEventListener('change', (x) => { if (x === 'active') { beat(me); void refreshOld(['people', 'friends', 'inbox', 'channels', 'stories', 'notices'], 3000); } });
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
    const url = (u?: string | null) => { const m = /vynex:\/\/(u|c|g)\/([a-z0-9_.]{3,64})/i.exec(u ?? ''); if (!m) return; if (m[1].toLowerCase() !== 'u') void openInvite(m[2]); else void searchProfiles(m[2]).then((l) => { const x = l.find((p) => p.username === m[2].toLowerCase()); if (x) nav.navigate('Person', { id: x.id }); }).catch(() => {}); };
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
/** Publication d'un canal suivi, sauf si ses alertes sont coupées. */
async function published(x: Chan, m: Msg, front: boolean) { const { notif: n } = usePrefs.getState(); if (!front && !isMuted(x) && n.channels) await alertUser(x.name, preview(m.kind, m.body), { conv: m.conversation_id }, false, m.id); }
const telling = new Map<string, ReturnType<typeof setTimeout>>();
/** « Distribué » : une seule demande pour plusieurs messages arrivés ensemble. */
const delivered = (c: string) => { if (!telling.has(c)) telling.set(c, setTimeout(() => { telling.delete(c); void supabase.rpc('mark_delivered', { c }).then(() => {}); }, level() ? 1500 : 400)); };
async function arrived(m: Msg, front: boolean) {
  if (front) return; // la discussion est à l'écran : « lu » suffit
  delivered(m.conversation_id);
  if (!rowOf(m.conversation_id)) await client.invalidateQueries({ queryKey: ['inbox'] });
  const r = rowOf(m.conversation_id), { notif: n } = usePrefs.getState();
  if (!r || isMuted(r) || (r.type === 'group' ? !n.groups : !n.messages)) return; // les salons de communauté n'alertent pas
  const who = (known([m.sender_id!]) ?? (await fetchProfiles([m.sender_id!]).catch(() => null)))?.get(m.sender_id!)?.name ?? 'Vynex';
  await alertUser(r.type === 'group' ? `${who}, ${r.title}` : who, preview(m.kind, m.locked ? null : m.body), { conv: m.conversation_id }, false, m.id);
}
