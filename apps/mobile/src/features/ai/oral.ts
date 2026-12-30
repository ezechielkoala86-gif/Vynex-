import { AudioSession } from '@livekit/react-native';
import { mediaDevices, RTCPeerConnection, type MediaStreamTrack } from '@livekit/react-native-webrtc';
import { AppState, PermissionsAndroid, Platform } from 'react-native';
import { api } from '../../core/api';
import { langue } from '../../core/langue';
import { level, onBack } from '../../core/reseau';
import { usePrefs } from '../../core/theme';
import { hush } from '../messages/voice';
import { aiAllowed } from './api';
import { begin, read, tapped, type Do, type Line, type State } from './oralPlan';
import { quiet } from './speech';

/**
 * Discussion en direct avec Vynex AI. Le téléphone est relié à OpenAI comme pour un appel : rien à enregistrer, à envoyer ni à télécharger.
 * Notre serveur règle la discussion et garde la clé ; il ne rend au téléphone que de quoi ouvrir cette liaison.
 */
/** Pourquoi la discussion s'arrête sans que la personne l'ait demandé. « repli » : le direct n'est pas possible, l'ancien mode vocal prend la suite. */
export type Lost = 'micro' | 'repli' | 'coupure' | 'refus' | 'veille' | 'longue';
type Opts = {
  /** Fin de la discussion précédente, quand la liaison est rétablie. */
  before?: Line[];
  /** Phrase dite en ouvrant, pour entendre une voix. */
  hello?: string;
  /** Faux : seulement écouter, sans ouvrir le micro. */
  mic?: boolean; voice?: string;
};
type On = { state: (s: State) => void; lost: (why: Lost, e?: unknown) => void; bad?: (why: 'quota' | 'panne', code: string) => void; note?: (code: string) => void; loud?: (on: boolean) => void; weak?: (on: boolean) => void };
/** « brief » : cette liaison s'est ouverte par le chemin court. S'il échoue, la suivante prend le chemin ordinaire. */
export type Talk = { stop: () => void; tap: () => void; mute: (on: boolean) => void; aloud: (on: boolean) => Promise<void>; ready: () => number; brief: boolean };

type Timer = ReturnType<typeof setTimeout> | undefined;
const LONG = 30 * 60_000, SLEEP = 60_000, HOLE = 7000, TAIL = 350;
/* ── Le micro : demandé une seule fois. Android met l'app en pause pendant la question. ── */
let asked = false;
export const asking = () => asked;
async function allowed() {
  if (Platform.OS !== 'android') return true;
  const P = PermissionsAndroid.PERMISSIONS.RECORD_AUDIO; if (await PermissionsAndroid.check(P)) return true;
  asked = true; try { return (await PermissionsAndroid.request(P)) === 'granted'; } finally { setTimeout(() => { asked = false; }, 600); }
}
/* ── Le son : comme un appel vidéo, sur le haut-parleur, ou dans les écouteurs s'il y en a. Fermé un peu après la fin : rouvrir aussitôt une liaison ne doit pas le couper. ── */
let up = false, closing: Timer;
async function soundOn() {
  clearTimeout(closing); closing = undefined; if (up) return; up = true;
  await AudioSession.configureAudio({ android: { preferredOutputList: ['bluetooth', 'headset', 'speaker'], audioTypeOptions: { manageAudioFocus: true, audioMode: 'inCommunication' } }, ios: { defaultOutput: 'speaker' } });
  await AudioSession.startAudioSession();
}
const soundOff = () => { clearTimeout(closing); if (up) closing = setTimeout(() => { up = false; closing = undefined; void AudioSession.stopAudioSession(); }, 300); };
/** Un appel arrive : il prend le son tout de suite. */
export const giveSound = () => { clearTimeout(closing); closing = undefined; if (up) { up = false; void AudioSession.stopAudioSession(); } };
const worn = async () => (await AudioSession.getAudioOutputs()).find((x) => x === 'bluetooth' || x === 'headset');

/* ── La liaison, préparée d'avance : au toucher, il ne reste qu'à demander la discussion. ── */
/** Numéro du canal de texte, convenu d'avance avec OpenAI : il est prêt dès que la liaison l'est, trois allers-retours plus tôt. */
const CANAL = 4;
type Wire = { pc: RTCPeerConnection; both: ReturnType<RTCPeerConnection['addTransceiver']>; line: ReturnType<RTCPeerConnection['createDataChannel']>; offer: Promise<{ type: string; sdp: string }>; brief: boolean };
let brief = true, spare: Wire | undefined, unused: Timer;
/** Faux dès qu'une ouverture par le chemin court a échoué. */
export const briefly = () => brief;
function wire(): Wire {
  const pc = new RTCPeerConnection({ bundlePolicy: 'max-bundle', ...(brief && { enableSctpSnap: true }) } as never), both = pc.addTransceiver('audio', { direction: 'sendrecv' }), line = pc.createDataChannel('oai-events', brief ? { negotiated: true, id: CANAL } : {}), offer = pc.createOffer({}) as Wire['offer'];
  offer.catch(() => {}); return { pc, both, line, offer, brief };
}
const unspare = () => { clearTimeout(unused); const w = spare; spare = undefined; if (w) { try { w.line.close(); } catch { /* jamais ouverte */ } try { w.pc.close(); } catch { /* idem */ } } };
/** Page de l'IA ouverte : le téléphone prépare une liaison. Rien n'est envoyé, le micro reste fermé. Elle est rendue si personne ne s'en sert. */
export function prepare() { if (spare || AppState.currentState !== 'active') return; try { spare = wire(); unused = setTimeout(unspare, 180_000); } catch { /* elle se préparera au toucher */ } }
AppState.addEventListener('change', (x) => { if (x === 'background') unspare(); });
onBack((neuf) => { if (neuf) unspare(); });

export function talk(o: Opts, on: On): Talk {
  const prefs = usePrefs.getState(), born = Date.now(), open = o.mic !== false;
  let s = begin(open && !prefs.cutIn, o.before), over = false, muted = false, deaf = false, ready = 0, mic: MediaStreamTrack | undefined;
  let sleep: Timer, hole: Timer, tail: Timer, opening: Timer, route: Timer;
  const w = spare ?? wire(), { pc, both, line } = w; clearTimeout(unused); spare = undefined;
  const send = (x: object) => { const now = () => { try { line.send(JSON.stringify(x)); } catch { /* la liaison vient de tomber */ } }; if (line.readyState === 'open') now(); else if (line.readyState === 'connecting') line.addEventListener('open', now); };
  const ears = () => { if (mic) mic.enabled = !muted && !deaf; };
  const stop = () => {
    if (over) return; over = true; for (const t of [sleep, hole, tail, opening, route, long]) clearTimeout(t);
    try { mic?.stop(); } catch { /* déjà fermé */ } try { line.close(); } catch { /* idem */ } try { pc.close(); } catch { /* idem */ } soundOff();
  };
  const lost = (why: Lost, e?: unknown) => { if (over) return; stop(); on.lost(why, e); };
  /** La liaison est là, mais le canal convenu ne répond pas : les prochaines s'ouvriront par le chemin ordinaire. */
  const longWay = () => { if (over || ready) return; brief = false; lost('coupure', new Error('canal convenu sans réponse')); };
  const long = setTimeout(() => lost('longue'), LONG);
  const act = (list: Do[]) => {
    for (const x of list) {
      if (x === 'hush' || x === 'loud') { const voice = both.receiver.track; if (voice) voice.enabled = x === 'loud'; continue; }
      clearTimeout(tail); if (x === 'deaf') { deaf = true; ears(); } else tail = setTimeout(() => { deaf = false; ears(); }, TAIL); // la fin de sa phrase sort encore du haut-parleur
    }
  };
  /** Pendant une recherche sur internet, la réponse met plus longtemps à venir. */
  let looking = 0;
  const lookUp = async (e: any) => {
    let question = ''; try { question = String(JSON.parse(e.arguments).question ?? ''); } catch { /* demande illisible */ }
    looking++; show({ ...s, step: 'think' });
    const output = await api<{ texte: string }>('POST', '/ai/chercher', { question }, 25_000).then((r) => r.texte).catch(() => 'La recherche a échoué. Dis-le simplement.');
    looking--; if (over) return;
    send({ type: 'conversation.item.create', item: { type: 'function_call_output', call_id: e.call_id, output } });
    if (s.step !== 'hear') send({ type: 'response.create' }); // si la personne parle, la réponse suivra sa phrase
  };
  const show = (next: State) => {
    const moved = next.step !== s.step || next.guard !== s.guard || next.lines !== s.lines; s = next;
    // Personne ne parle depuis une minute : le micro ne reste pas ouvert pour rien
    clearTimeout(sleep); if (s.step === 'listen') sleep = setTimeout(() => lost('veille'), muted ? SLEEP * 3 : SLEEP);
    // Une question restée sans suite : on le dit et on écoute de nouveau
    if (s.step === 'think') sleep = setTimeout(() => { act(['ears']); show({ ...s, step: 'listen', held: false }); on.bad?.('panne', 'sans réponse'); }, looking ? 30_000 : 12_000);
    if (moved) on.state(s);
  };
  const hear = (e: any) => {
    if (over) return; const r = read(s, e, Date.now(), prefs.keepText); act(r.act);
    if (e?.type === 'session.created' && !ready) { ready = Date.now() - born; clearTimeout(opening); if (o.hello) send({ type: 'response.create', response: { instructions: `Dis seulement cette phrase, sans rien ajouter : « ${o.hello} »` } }); }
    if (e?.type === 'response.function_call_arguments.done' && e.name === 'chercher_sur_internet') void lookUp(e);
    show(r.s); if (r.bad) on.bad?.(r.bad, r.code ?? ''); else if (r.code) on.note?.(r.code);
  };
  line.addEventListener('message', (m: any) => { let e: unknown; try { e = JSON.parse(String(m.data)); } catch { return; } hear(e); });
  line.addEventListener('close', () => lost('coupure'));
  pc.addEventListener('connectionstatechange', () => {
    clearTimeout(hole); on.weak?.(pc.connectionState === 'disconnected'); if (pc.connectionState === 'failed' || pc.connectionState === 'closed') return lost('coupure', new Error(`liaison ${pc.connectionState}`));
    if (pc.connectionState === 'disconnected') hole = setTimeout(() => lost('coupure'), HOLE); // le réseau revient souvent tout seul
    if (pc.connectionState === 'connected' && w.brief && !ready) hole = setTimeout(longWay, level() ? 4000 : 2500);
  });
  const go = async () => {
    aiAllowed();
    if (open && !(await allowed())) return lost('micro');
    if (over) return; hush(); quiet();
    // Le son, le micro et la demande au serveur partent ensemble : personne n'attend l'autre
    const sound = soundOn().then(() => { if (over && !up) void AudioSession.stopAudioSession(); }); sound.catch(() => {});
    // Écho et bruit sont retirés par défaut, comme pendant un appel
    const mine = open ? mediaDevices.getUserMedia({ audio: true }).then(async (st: any) => { mic = st.getAudioTracks()[0] as MediaStreamTrack; if (over) return mic.stop(); ears(); await both.sender.replaceTrack(mic); }) : Promise.resolve();
    mine.catch(() => {}); // l'erreur est lue plus bas
    if (open) route = setTimeout(() => void worn().then((x) => { if (!over) on.loud?.(!x); }).catch(() => {}), 700); // le temps qu'Android trouve les écouteurs
    const offer = await w.offer, local = pc.setLocalDescription(offer as never); local.catch(() => {}); if (over) return;
    const r = await api<{ sdp?: string; repli?: boolean; canal?: boolean }>('POST', '/ai/direct', { sdp: offer.sdp, web: true, ...(w.brief && { canal: CANAL }), voix: (o.voice ?? prefs.lvoice) || undefined, vitesse: prefs.rate, sens: prefs.sens, langue, anglais: langue === 'en', texte: open && prefs.keepText, ...(o.before?.length && { avant: o.before.filter((x) => x.text).slice(-12).map((x) => ({ role: x.role, content: x.text })) }) }, 12_000);
    if (over) return; if (r.canal === false) return longWay(); if (!r.sdp) return lost('repli');
    await Promise.all([sound, local]); if (over) return;
    opening = setTimeout(() => lost('coupure', new Error(`liaison sans réponse, ${pc.connectionState}, ${pc.iceConnectionState}`)), level() ? 10_000 : 7000);
    await pc.setRemoteDescription({ type: 'answer', sdp: r.sdp }); await mine.catch((e) => { throw Object.assign(new Error(String(e?.message ?? e)), { mic: true }); });
  };
  go().catch((e) => lost(e?.mic ? 'micro' : 'refus', e));
  return {
    stop, ready: () => ready, brief: w.brief,
    tap: () => { if (over) return; const r = tapped(s); act(r.act); r.send.forEach(send); show(r.s); },
    mute: (x) => { muted = x; ears(); if (s.step === 'listen') show(s); },
    aloud: async (x) => { await AudioSession.selectAudioOutput(x ? 'speaker' : (await worn()) ?? 'earpiece'); },
  };
}
