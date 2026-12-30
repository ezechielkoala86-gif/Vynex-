import { requireOptionalNativeModule } from 'expo';
import { AppRegistry, AppState, Platform } from 'react-native';
import { usePrefs } from './theme';

/** Consigne d'une alerte touchée : discussion à montrer, appel à prendre ou à lancer. */
export type Opened = { type: 'discussion' | 'appel' | 'appeler' | 'retour' | 'autre'; page?: string; conv?: string; call?: string; accept?: boolean; user?: string; video?: boolean; person?: string };
export type Live = { type: 'message' | 'appel' | 'fin' | 'raccrocher'; conv?: string; call?: string };
type Sub = { remove(): void };
type Native = { configure(url: string, key: string, msgTone: string, callTone: string): void; journal(): string; age(): number; opened(): string | null; calling(): boolean; ready(id: string): string | null; recents(): string; flash?(on: boolean): void; flashPref?(on: boolean): void; onScreen(on: boolean): void; clear(conv: string): void; endCall(id: string): void; forget(): void; overLock(on: boolean): void; locked(): boolean; ring(call: boolean): void; hush(): void; dialing(on: boolean): boolean; link?(): string; fresh?(hard: boolean): void; later?(on: boolean): void; unsent?(): string; ongoing?(name: string, video: boolean, since: number): void; ongoingEnd?(): void; pip?(on: boolean): void; addListener(e: 'alerte' | 'ouvert' | 'reseau', f: (x: { json: string }) => void): Sub };
// Tâche vide, tenue par le service d'appel : tant qu'elle dure, les minuteries de l'app continuent même hors de l'écran. Le service la termine avec l'appel
if (Platform.OS === 'android') AppRegistry.registerHeadlessTask('VynexAppel', () => () => new Promise<void>(() => {}));
export type Ready = { video: boolean; group: boolean; name: string; from: string; photo?: string; acces?: { callId: string; url: string; token: string } };
/** Service Android de Vynex. Absent sur iPhone et dans le navigateur. */
export const alertes = requireOptionalNativeModule<Native>('VynexAlertes');
/** Appel dont l'alerte connaît déjà tout : l'écran s'affiche sans attendre le serveur. */
export const readyCall = (id: string): Ready | null => { try { return JSON.parse(alertes?.ready(id) ?? 'null') as Ready | null; } catch { return null; } };
const flashPref = () => { const n = usePrefs.getState().notif; alertes?.flashPref?.(n.flash && !n.dnd && !n.silent); };
usePrefs.subscribe((s, old) => { if (s.notif !== old.notif) flashPref(); });
export function configureAlertes() {
  flashPref();
  const { ringTone, msgTone } = usePrefs.getState(); alertes?.configure(process.env.EXPO_PUBLIC_SUPABASE_URL ?? '', process.env.EXPO_PUBLIC_SUPABASE_ANON_JWT ?? '', msgTone, ringTone);
}
let last: { o: Opened; n: number } | null = null, n = 0, wired = false;
const seen = new Map<string, number>(), hands = new Map<string, (o: Opened) => void>();
const tell = () => { if (last) for (const [k, f] of hands) if ((seen.get(k) ?? 0) < last.n) { seen.set(k, last.n); f(last.o); } };
/** Prévient à chaque ouverture par une alerte, celle du démarrage comprise. Chaque écoute, nommée, la reçoit une seule fois. */
export function onOpened(key: string, f: (o: Opened) => void): () => void {
  if (!alertes) return () => {};
  if (!wired) {
    wired = true;
    // L'écran a pu être recréé par l'alerte sans que l'app redémarre : on relit la consigne à chaque retour
    const read = () => { const x = alertes!.opened(); if (x) { last = { o: JSON.parse(x), n: ++n }; tell(); } }, front = AppState.currentState === 'active';
    alertes.onScreen(front); AppState.addEventListener('change', (s) => { alertes!.onScreen(s === 'active'); if (s === 'active') setTimeout(read, 150); }); read();
    alertes.addListener('ouvert', ({ json }) => { alertes!.opened(); last = { o: JSON.parse(json), n: ++n }; tell(); });
  }
  hands.set(key, f); tell(); return () => { if (hands.get(key) === f) hands.delete(key); };
}
export function onLive(f: (l: Live) => void): () => void { if (!alertes) return () => {}; const s = alertes.addListener('alerte', ({ json }) => f(JSON.parse(json))); return () => s.remove(); }
