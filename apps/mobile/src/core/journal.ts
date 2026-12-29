import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import { alertes } from './alertes';
import { supabase } from './supabase';

/** Rapport technique : fermetures de l'app, erreurs d'affichage et temps d'ouverture. Jamais de message ni de contact. */
type Entry = { at: number; reason: number; text?: string; status?: number; front?: boolean; ko?: number };
const SENT = 'vynex.journal.envoye', ERRORS = 'vynex.journal.erreurs';
/** Erreur d'affichage rattrapée : gardée sur le téléphone jusqu'au prochain envoi. */
export async function noteError(e: unknown) {
  const x = e as { message?: string; stack?: string }, old = JSON.parse((await AsyncStorage.getItem(ERRORS).catch(() => null)) ?? '[]') as Entry[];
  await AsyncStorage.setItem(ERRORS, JSON.stringify([...old, { at: Date.now(), reason: 101, text: `${x?.message ?? String(e)}\n${x?.stack ?? ''}`.slice(0, 900) }].slice(-5))).catch(() => {});
}
const phone = () => `${Device.modelName ?? ''}, Android ${Device.osVersion ?? ''}`.slice(0, 80);
const note = async (reason: number, text: string) => { try { await supabase.from('app_journal').insert({ version: Constants.expoConfig?.version ?? '', device: phone(), entries: [{ at: Date.now(), reason, text }] }); } catch { /* sans réseau : tant pis */ } };
/** Résultat de l'IA vidéo sur ce téléphone, pour savoir à distance si elle tourne : état, durée par image, taille traitée. */
export const noteImage = (text: string) => note(102, text);
/** Discussion vocale terminée : temps d'ouverture et de réponse, nombre de coupures. Jamais un mot de ce qui s'est dit. */
export const noteVoice = (text: string) => note(103, text);
let opened = -1, done = false;
/** À appeler quand le premier écran est là. Au-delà de 30 s, l'app avait été lancée par une alerte : ce n'est pas une ouverture. */
export function noteStart() { if (opened >= 0) return; try { const ms = alertes?.age?.() ?? -1; opened = ms > 0 && ms < 30_000 ? Math.round(ms) : 0; } catch { opened = 0; } }
export async function sendJournal() {
  if (done) return; done = true;
  try {
    const since = Number((await AsyncStorage.getItem(SENT)) ?? 0), errors = JSON.parse((await AsyncStorage.getItem(ERRORS)) ?? '[]') as Entry[];
    const entries = [...(JSON.parse(alertes?.journal?.() ?? '[]') as Entry[]), ...errors].filter((x) => x.at > since).sort((a, b) => a.at - b.at).slice(-12).map((x) => ({ ...x, text: x.text?.slice(0, 900) }));
    if (!entries.length && opened <= 0) return;
    const { error } = await supabase.from('app_journal').insert({ version: Constants.expoConfig?.version ?? '', device: phone(), start_ms: opened > 0 ? opened : null, entries });
    if (error) return;
    await AsyncStorage.setItem(SENT, String(entries.at(-1)?.at ?? since)); await AsyncStorage.removeItem(ERRORS);
  } catch { /* le prochain démarrage réessaiera */ }
}
