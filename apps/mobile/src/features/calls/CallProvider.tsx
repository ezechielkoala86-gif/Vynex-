import { useAudioPlayer } from 'expo-audio';
import * as Notifications from 'expo-notifications';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Alert, AppState, Linking, PermissionsAndroid, Platform, Vibration } from 'react-native';
import { alertes, onLive, onOpened, readyCall } from '../../core/alertes';
import { fetchProfiles, type Profile } from '../../core/profiles';
import { supabase } from '../../core/supabase';
import { pushOn, tell } from '../../core/push';
import { callSound } from '../../core/sons';
import { usePrefs } from '../../core/theme';
import * as api from './api';
import { callText } from './mots';

export type Phase = 'idle' | 'outgoing' | 'incoming' | 'connecting' | 'live' | 'ended';
export type Call = {
  phase: Phase; id?: string; video: boolean; group: boolean; people: Profile[]; access?: api.Access;
  ringing?: boolean; mic: boolean; cam: boolean; startedAt?: number; seconds?: number; reason?: string; missed?: boolean;
};
/** Second appel reçu pendant une conversation. */
export type Second = { id: string; video: boolean; group: boolean; people: Profile[] };
type Ctx = {
  second: Second | null; takeSecond: () => void; dropSecond: () => void;
  me: string; call: Call; minimized: boolean; setMinimized: (v: boolean) => void;
  start: (people: Profile[], video: boolean) => void; accept: () => void; decline: () => void; replyByMessage: () => void;
  hangUp: (reason?: string) => void; connected: () => void; dismiss: () => void; again: () => void; openChat: () => void; add: (p: Profile[]) => Promise<void>;
};
const IDLE: Call = { phase: 'idle', video: false, group: false, people: [], mic: false, cam: false };
const RING_MS = 40_000;
const Context = createContext<Ctx | null>(null);
export const useCalls = () => {
  const c = useContext(Context);
  if (!c) throw new Error('useCalls doit être utilisé dans CallProvider');
  return c;
};

/** Demande micro et caméra au moment de l'appel seulement. Sans caméra, l'appel continue en audio. */
async function askPermissions(video: boolean) {
  if (Platform.OS !== 'android') return { mic: true, cam: video }; // iOS pose la question à l'ouverture du micro
  const P = PermissionsAndroid.PERMISSIONS;
  const wanted = [P.RECORD_AUDIO, ...(video ? [P.CAMERA] : []), ...(Number(Platform.Version) >= 31 ? [P.BLUETOOTH_CONNECT] : [])];
  const r = await PermissionsAndroid.requestMultiple(wanted);
  const mic = r[P.RECORD_AUDIO] === 'granted';
  if (!mic) Alert.alert('Micro bloqué', "Autorisez le micro pour parler pendant l'appel.", [{ text: 'Plus tard' }, { text: 'Ouvrir les réglages', onPress: () => void Linking.openSettings() }]);
  return { mic, cam: video && r[P.CAMERA] === 'granted' };
}

export function CallProvider({ me, onOpenChat, children }: { me: string; onOpenChat: (p: Profile, draft?: string) => void; children: ReactNode }) {
  const [call, setCall] = useState<Call>(IDLE);
  const [minimized, setMinimized] = useState(false);
  const ref = useRef(call);
  const update = useCallback((c: Call) => { ref.current = c; setCall(c); }, []);
  const patch = useCallback((p: Partial<Call>) => update({ ...ref.current, ...p }), [update]);
  const seen = useRef(new Set<string>());
  const [second, setSecond_] = useState<Second | null>(null), other = useRef<Second | null>(null), setSecond = useCallback((s: Second | null) => { other.current = s; setSecond_(s); }, []);

  /* Sonnerie, tonalité et vibration */
  const ringTone = usePrefs((s) => s.ringTone), ring = useAudioPlayer(callSound(ringTone, false)), ringVideo = useAudioPlayer(callSound(ringTone, true));
  const back = useAudioPlayer(require('../../../assets/tonalite.wav'));
  useEffect(() => {
    const tel = call.phase === 'incoming' && !!alertes && usePrefs.getState().ringTone === 'tel', p = call.phase === 'incoming' ? (call.video ? ringVideo : ring) : call.phase === 'outgoing' ? back : null;
    // Ne pas déranger, ou alertes d'appel coupées : l'écran s'affiche, sans sonner
    const { notif } = usePrefs.getState(); if (!p || (call.phase === 'incoming' && (notif.dnd || !notif.calls))) return;
    // Celui qui appelle entend la tonalité jusqu'à la réponse. Android la joue sur le canal des appels, sinon l'appel la couperait
    if (call.phase === 'outgoing' && alertes?.dialing(true)) return () => { alertes!.dialing(false); };
    let on = false; const { id } = call;
    const play = () => { if (on) return; on = true; if (id) alertes?.endCall(id); if (tel) alertes!.ring(true); else { p.loop = true; void p.seekTo(0); p.play(); } if (call.phase === 'incoming') alertes?.flash?.(true); if (call.phase === 'incoming') Vibration.vibrate([0, 500, 600], true); };
    // App derrière une autre : l'alerte Android sonne déjà, l'app prend le relais quand on l'ouvre
    if (call.phase === 'outgoing' || AppState.currentState === 'active' || !pushOn() || !alertes) play();
    const s = AppState.addEventListener('change', (x) => { if (x === 'active') play(); });
    return () => { s.remove(); if (!on) return; alertes?.flash?.(false); if (tel) alertes!.hush(); else p.pause(); Vibration.cancel(); };
  }, [call.phase, call.video, ring, ringVideo, back]);

  const finish = useCallback((reason: string, silent = false, missed = false) => {
    const c = ref.current;
    if (c.phase === 'idle' || c.phase === 'ended') return;
    if (c.id) seen.current.add(c.id);
    setMinimized(false);
    // Démonter la salle LiveKit relâche la caméra et le micro
    update(silent ? IDLE : { ...c, phase: 'ended', access: undefined, reason, missed, seconds: c.startedAt ? Math.round((Date.now() - c.startedAt) / 1000) : 0 });
  }, [update]);

  const hangUp = useCallback((reason?: string) => {
    const c = ref.current;
    // Pas encore décroché : les autres téléphones doivent cesser de sonner
    if (c.id) { const id = c.id; void api.setStatus(id, 'left').then(() => { if (!c.startedAt) void tell('fin', id); }); }
    finish(reason ?? (c.startedAt ? 'Appel terminé' : 'Appel annulé'));
  }, [finish]);

  const start = useCallback(async (people: Profile[], video: boolean) => {
    if (!people.length || !['idle', 'ended'].includes(ref.current.phase)) return;
    const mine: Call = { phase: 'outgoing', video, group: people.length > 1, people, mic: false, cam: false };
    update(mine);
    const perms = await askPermissions(video);
    if (ref.current !== mine) return;
    patch(perms);
    const waiting = ref.current;
    try {
      const access = await api.startCall(people.map((p) => p.id), video);
      if (ref.current !== waiting) return void api.setStatus(access.callId, 'left'); // annulé entre-temps
      patch({ id: access.callId, access });
    } catch (e) {
      if (ref.current === waiting) finish((e as Error).message);
    }
  }, [finish, patch, update]);

  /* Appel entrant, par temps réel ou par notification */
  const pre = useRef<{ id: string; access: Promise<api.Access | null> } | null>(null), asking = useRef(new Map<string, Promise<void>>());
  const load = useCallback(async (id: string) => {
    if (seen.current.has(id) || ref.current.id === id || other.current?.id === id) return;
    const c = await api.loadCall(id, me);
    if (!c || c.ended || c.age > RING_MS || !['calling', 'ringing'].includes(c.status ?? '') || seen.current.has(id) || ref.current.id === id) return;
    const first = c.caller ? [c.caller, ...c.people.filter((p) => p.id !== c.caller?.id)] : c.people;
    // Déjà en conversation : le second appel s'affiche en haut, sans couper le premier. Un troisième entend « occupé »
    if (ref.current.phase === 'live' && !other.current) { setSecond({ id, video: c.video, group: c.group, people: first }); void api.setStatus(id, 'ringing'); return; }
    if (!['idle', 'ended'].includes(ref.current.phase)) { seen.current.add(id); return void api.setStatus(id, 'busy'); }
    update({ phase: 'incoming', id, video: c.video, group: c.group, people: first, mic: false, cam: false });
    void api.setStatus(id, 'ringing');
    pre.current = { id, access: api.joinCall(id).catch(() => null) }; // prêt avant qu'on décroche
    // App en arrière-plan : son écran d'appel ne se voit pas, le téléphone sonne par une notification
    const { notif } = usePrefs.getState(); if (AppState.currentState !== 'active' && !pushOn() && notif.calls && !notif.dnd) void Notifications.scheduleNotificationAsync({ identifier: id, content: { title: first[0]?.name ?? 'Vynex', body: c.video ? 'Appel vidéo entrant' : 'Appel audio entrant', categoryIdentifier: 'appel', sound: 'sonnerie.wav', data: { kind: 'appel', callId: id } }, trigger: { channelId: 'appel-audio' } as never }).catch(() => {});
  }, [me, update, setSecond]);

  /** Le même appel arrive par plusieurs chemins : une seule lecture. */
  const incoming = useCallback((id: string) => {
    let p = asking.current.get(id); if (!p) { p = load(id).finally(() => asking.current.delete(id)); asking.current.set(id, p); } return p;
  }, [load]);
  /** Ouvert par l'alerte : elle connaît déjà l'appel. Le serveur est vérifié pendant ce temps. */
  const fromAlert = useCallback((id: string) => {
    const r = readyCall(id); if (!r || !['idle', 'ended'].includes(ref.current.phase)) return false;
    pre.current = r.acces ? { id, access: Promise.resolve(r.acces) } : null;
    update({ phase: 'incoming', id, video: r.video, group: r.group, people: [{ id: r.from, name: r.name, avatar_url: r.photo ?? null } as Profile], mic: false, cam: false });
    void api.loadCall(id, me).then((c) => {
      if (!c || ref.current.id !== id || ref.current.phase === 'ended') return;
      if (c.ended && !ref.current.startedAt) return finish(callText(c.video, 'manque'), false, true);
      const first = c.caller ? [c.caller, ...c.people.filter((p) => p.id !== c.caller?.id)] : c.people; if (first.length) patch({ people: first, group: c.group });
    }).catch(() => {});
    return true;
  }, [me, update, patch, finish]);

  /** Entre dans un appel déjà affiché « Connexion… ». */
  const enter = useCallback(async (c: Call) => {
    if (!c.id) return;
    const perms = await askPermissions(c.video);
    if (ref.current.id !== c.id || ref.current.phase !== 'connecting') return;
    try {
      const access = (pre.current?.id === c.id ? await pre.current.access : null) ?? await api.joinCall(c.id);
      if (ref.current.id !== c.id || ref.current.phase !== 'connecting') return;
      patch({ ...perms, access });
      await api.setStatus(c.id, 'accepted');
    } catch (e) {
      if (ref.current.id === c.id) finish((e as Error).message);
    }
  }, [finish, patch]);
  const accept = useCallback(async () => {
    const c = ref.current;
    if (c.phase !== 'incoming' || !c.id) return;
    patch({ phase: 'connecting' });
    await enter(c);
  }, [enter, patch]);

  /* Second appel : raccrocher et répondre, ou refuser. Il disparaît seul si l'autre raccroche ou après le délai */
  const dropSecond = useCallback((status: api.Status = 'declined') => { const s = other.current; if (!s) return; seen.current.add(s.id); setSecond(null); alertes?.endCall(s.id); void api.setStatus(s.id, status); }, [setSecond]);
  const takeSecond = useCallback(async () => {
    const s = other.current, c = ref.current; if (!s) return;
    if (c.id) { seen.current.add(c.id); void api.setStatus(c.id, 'left'); }
    setSecond(null); setMinimized(false);
    // L'ancienne salle doit rendre le micro et la caméra avant que la nouvelle les prenne
    update({ ...IDLE, phase: 'connecting', video: s.video, group: s.group, people: s.people }); await new Promise((r) => setTimeout(r, 450));
    const next: Call = { phase: 'connecting', id: s.id, video: s.video, group: s.group, people: s.people, mic: false, cam: false }; if (ref.current.phase !== 'connecting') return void api.setStatus(s.id, 'declined');
    update(next); await enter(next);
  }, [enter, setSecond, update]);
  useEffect(() => {
    if (!second) return; const { id } = second;
    if (usePrefs.getState().notif.calls && !usePrefs.getState().notif.dnd) Vibration.vibrate([0, 220, 160, 220]);
    const t = setTimeout(() => dropSecond('missed'), RING_MS), ch = supabase.channel(`second-${id}`).on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'calls', filter: `id=eq.${id}` }, (p) => { if (p.new.ended_at && other.current?.id === id) { seen.current.add(id); setSecond(null); } }).subscribe();
    return () => { clearTimeout(t); void supabase.removeChannel(ch); };
  }, [second?.id, dropSecond, setSecond]);
  // Le premier appel se termine pendant que le second sonne : il prend toute la place
  useEffect(() => { const s = other.current; if (!s || !['idle', 'ended'].includes(call.phase)) return; setSecond(null); update({ phase: 'incoming', id: s.id, video: s.video, group: s.group, people: s.people, mic: false, cam: false }); }, [call.phase, setSecond, update]);

  /* Appel gardé en vie hors de l'écran. Redemandé au retour de l'app, car Android ne l'accepte que visible */
  const on = ['outgoing', 'connecting', 'live'].includes(call.phase), title = call.people.map((p) => p.name).join(', ') || 'Vynex';
  useEffect(() => {
    if (!on) { alertes?.ongoingEnd?.(); return; }
    if (!call.mic) return; const go = () => alertes?.ongoing?.(title, call.cam, call.startedAt ?? 0); go();
    const s = AppState.addEventListener('change', (x) => { if (x === 'active') go(); }); return () => s.remove();
  }, [on, call.mic, call.cam, call.startedAt, title]);

  const decline = useCallback(() => {
    const { id } = ref.current;
    if (id) void api.setStatus(id, 'declined');
    finish('', true);
  }, [finish]);

  /* L'alerte disparaît dès qu'on répond, refuse, ou que ça ne sonne plus */
  useEffect(() => { const { id } = call; if (id && call.phase !== 'incoming') { alertes?.endCall(id); alertes?.flash?.(false); void Notifications.dismissNotificationAsync(id).catch(() => {}); } return () => { if (id && call.phase === 'incoming') void Notifications.dismissNotificationAsync(id).catch(() => {}); }; }, [call.id, call.phase]);

  /* Délais : on n'attend jamais sans fin */
  useEffect(() => {
    if (!['outgoing', 'incoming', 'connecting'].includes(call.phase)) return;
    const { phase, id } = call;
    const t = setTimeout(() => {
      if (ref.current.phase !== phase) return;
      if (phase === 'incoming') { if (id) void api.setStatus(id, 'missed'); finish(callText(ref.current.video, 'manque'), false, true); }
      else hangUp(phase === 'outgoing' ? 'Pas de réponse' : "La connexion n'a pas abouti");
    }, phase === 'connecting' ? 20_000 : RING_MS);
    return () => clearTimeout(t);
  }, [call.phase, call.id, finish, hangUp]);

  /* Écoute permanente des appels entrants */
  useEffect(() => {
    const check = async () => {
      const { data } = await supabase.from('call_participants').select('call_id').eq('user_id', me).in('status', ['calling', 'ringing'])
        .gte('updated_at', new Date(Date.now() - RING_MS).toISOString()).order('updated_at', { ascending: false }).limit(1);
      if (data?.[0]) void incoming(data[0].call_id);
    };
    // Abonnement refusé ou coupé : on recommence, sinon plus aucun appel ne sonnerait
    let ch: ReturnType<typeof supabase.channel> | undefined, again: ReturnType<typeof setTimeout> | undefined, on = true, n = 0;
    // L'identité d'abord : un abonnement ouvert avant elle est refusé, et les appels attendraient cinq secondes de plus
    const listen = () => void supabase.realtime.setAuth().catch(() => {}).then(() => {
      if (!on) return;
      const mine = supabase.channel(`appels-${me}-${n++}`); ch = mine;
      mine.on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'call_participants', filter: `user_id=eq.${me}` }, (p) => {
        if (p.new.status === 'calling') void incoming(p.new.call_id);
      }).subscribe((s) => { if (s === 'SUBSCRIBED') return void check(); if (s === 'CHANNEL_ERROR' && on && ch === mine && !again) again = setTimeout(() => { again = undefined; if (!on) return; void supabase.removeChannel(mine); listen(); }, 5000); });
    });
    listen();
    const app = AppState.addEventListener('change', (s) => { if (s === 'active') void check(); });
    return () => { on = false; clearTimeout(again); if (ch) void supabase.removeChannel(ch); app.remove(); };
  }, [me, incoming]);

  /* Suivi de l'appel en cours : ça sonne, refusé, occupé, terminé */
  useEffect(() => {
    const id = call.id;
    if (!id || call.phase === 'ended') return;
    const ch = supabase.channel(`appel-${id}`)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'call_participants', filter: `call_id=eq.${id}` }, (p) => {
        const c = ref.current, { user_id, status } = p.new;
        if (c.id !== id) return;
        if (user_id === me) { if (c.phase === 'incoming' && ['accepted', 'declined'].includes(status)) finish('', true); return; } // répondu sur un autre appareil
        if (c.phase !== 'outgoing') return;
        if (status === 'ringing') patch({ ringing: true });
        if (!c.group && status === 'declined') finish('Appel refusé');
        if (!c.group && status === 'busy') finish('Déjà en appel');
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'calls', filter: `id=eq.${id}` }, (p) => {
        const c = ref.current;
        if (c.id !== id) return;
        if (p.new.is_group !== c.group) patch({ group: p.new.is_group });
        if (p.new.ended_at) finish(c.startedAt ? 'Appel terminé' : c.phase === 'incoming' ? callText(c.video, 'manque') : 'Pas de réponse', false, c.phase === 'incoming');
      }).subscribe(async (s) => {
        if (s !== 'SUBSCRIBED') return; // rattrape ce qui a changé avant l'abonnement
        const { data } = await supabase.from('call_participants').select('user_id, status').eq('call_id', id);
        if (ref.current.id === id && ref.current.phase === 'outgoing' && data?.some((x) => x.user_id !== me && x.status === 'ringing')) patch({ ringing: true });
      });
    return () => { void supabase.removeChannel(ch); };
  }, [call.id, call.phase === 'ended', me, finish, patch]);

  /* Alerte Android : appel à prendre, à voir ou à lancer. L'écran d'appel passe par-dessus le verrouillage, seulement le temps de l'appel. */
  const above = useRef(false);
  useEffect(() => { if (above.current && ['idle', 'ended'].includes(call.phase)) { above.current = false; alertes?.overLock(false); } }, [call.phase]);
  useEffect(() => {
    const off = onOpened('appels', (o) => void (async () => {
      if (o.type === 'appel' && o.call && !seen.current.has(o.call)) {
        if (alertes?.locked()) { above.current = true; alertes.overLock(true); }
        if (ref.current.id !== o.call && !fromAlert(o.call)) await incoming(o.call); if (ref.current.id !== o.call) { above.current = false; alertes?.overLock(false); alertes?.endCall(o.call); return; } if (o.accept) void accept();
      } else if (o.type === 'retour') setMinimized(false);
      else if (o.type === 'appeler' && o.user) { if (o.conv) alertes?.clear(o.conv); const p = (await fetchProfiles([o.user]).catch(() => null))?.get(o.user); if (p?.username) void start([p], !!o.video); else Alert.alert('Appel impossible', 'Vérifiez votre connexion puis réessayez.'); }
    })());
    const live = onLive((l) => { if (l.type === 'appel' && l.call) void incoming(l.call); else if (l.type === 'raccrocher') hangUp(); });
    return () => { off(); live(); };
  }, [incoming, fromAlert, accept, start, hangUp]);

  /* Boutons de la notification */
  useEffect(() => {
    const open = async (r: Notifications.NotificationResponse | null) => {
      const id = r?.notification.request.content.data?.callId;
      if (typeof id !== 'string' || seen.current.has(id)) return;
      if (r!.actionIdentifier === 'refuser') { seen.current.add(id); void api.setStatus(id, 'declined'); if (ref.current.id === id) finish('', true); return; }
      await incoming(id);
      if (r!.actionIdentifier === 'accepter' && ref.current.id === id) void accept();
    };
    void open(Notifications.getLastNotificationResponse());
    const sub = Notifications.addNotificationResponseReceivedListener((r) => void open(r));
    return () => sub.remove();
  }, [incoming, accept, finish]);

  const value = useMemo<Ctx>(() => ({
    second, takeSecond: () => void takeSecond(), dropSecond: () => dropSecond(), me, call, minimized, setMinimized, start: (p, v) => void start(p, v), accept: () => void accept(), decline, hangUp,
    replyByMessage: () => { const p = ref.current.people[0]; decline(); if (p) onOpenChat(p, 'Je ne peux pas répondre, je te rappelle.'); },
    connected: () => { if (['outgoing', 'connecting'].includes(ref.current.phase)) patch({ phase: 'live', startedAt: Date.now() }); },
    dismiss: () => update(IDLE),
    again: () => { const c = ref.current; void start(c.people, c.video); },
    openChat: () => { const p = ref.current.people[0]; if (ref.current.phase === 'ended') update(IDLE); else setMinimized(true); if (p) onOpenChat(p); },
    add: async (p) => { const { id, people } = ref.current; if (!id) return; const { added } = await api.invite(id, p.map((x) => x.id)); if (!added.length) throw new Error("Cette personne n'accepte pas vos appels."); patch({ group: true, people: [...people, ...p.filter((x) => added.includes(x.id))] }); },
  }), [me, call, second, takeSecond, dropSecond, minimized, start, accept, decline, hangUp, onOpenChat, patch, update]);

  return <Context.Provider value={value}>{children}</Context.Provider>;
}
