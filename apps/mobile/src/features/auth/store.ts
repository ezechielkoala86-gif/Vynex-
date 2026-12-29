import { forgetFiles } from '../messages/save';
import { forgetRecent } from '../messages/direct';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Session } from '@supabase/supabase-js';
import * as Device from 'expo-device';
import { Platform } from 'react-native';
import { create } from 'zustand';
import { alertes } from '../../core/alertes';
import { keepFor, restore, wipe } from '../../core/cache';
import { refreshOld } from '../../core/db';
import { unregisterPush } from '../../core/push';
import { savedSession, supabase } from '../../core/supabase';

export type AuthStatus = 'loading' | 'signedOut' | 'mfa' | 'recovering' | 'onboarding' | 'suspended' | 'ready' | 'offline';
type State = { status: AuthStatus; session: Session | null; recovering: boolean; start: () => () => void; refresh: () => Promise<void>; setRecovering: (v: boolean) => void; signOut: () => Promise<void> };
const device = () => [Device.manufacturer && !Device.modelName?.toLowerCase().startsWith(Device.manufacturer.toLowerCase()) ? Device.manufacturer : '', Device.modelName ?? 'Appareil', Platform.OS === 'android' ? `, Android ${Device.osVersion ?? ''}` : Device.osName ? `, ${Device.osName} ${Device.osVersion ?? ''}` : ''].filter(Boolean).join(' ').replace(' ,', ',').trim();
const READY = 'vynex.ready'; // dernier compte entré dans l'app sur ce téléphone
let again: ReturnType<typeof setTimeout> | undefined, checked = '', filling = false;
/** Ouverte pour décrocher : l'appel d'abord, le reste de l'app ensuite. */
export const forCall = { on: false };

export const useAuth = create<State>()((set, get) => {
  /** Ouvre l'app avec ce que le téléphone connaît déjà. Le serveur est vérifié juste après. */
  const quick = async () => {
    const [s, last] = await Promise.all([savedSession(), AsyncStorage.getItem(READY).catch(() => null)]);
    if (!s || s.user.id !== last) return;
    try { forCall.on = !!alertes?.calling(); } catch { /* ancien service */ }
    if (forCall.on && get().status === 'loading') {
      filling = true; set({ session: s, status: 'ready' });
      setTimeout(() => void restore(last).then((f) => { if (get().session?.user.id === last) { f?.(); keepFor(last); } filling = false; }), 2500);
      return;
    }
    const fill = await restore(last); if (get().status !== 'loading') return;
    fill?.(); keepFor(last); set({ session: s, status: 'ready' });
  };
  const later = () => { clearTimeout(again); again = setTimeout(() => void get().refresh(), 5000); };
  return {
    status: 'loading', session: null, recovering: false,
    /** Restaure la session gardée dans le téléphone, puis suit les changements. */
    start: () => {
      void quick();
      const { data } = supabase.auth.onAuthStateChange((event, session) => {
        // Sans réseau, Supabase annonce « pas de session » alors qu'elle est toujours là : on ne déconnecte personne pour ça
        if (!session && event !== 'SIGNED_OUT') return void savedSession().then((s) => { if (!s) return set({ session: null, status: 'signedOut', recovering: false }); if (get().status === 'loading') set({ session: s, status: 'offline' }); later(); });
        if (!session) { checked = ''; void AsyncStorage.removeItem(READY).catch(() => {}); void wipe(); forgetFiles(); forgetRecent(); return set({ session: null, status: 'signedOut', recovering: false }); }
        set({ session });
        // Jeton renouvelé : ce qui a échoué en l'attendant est redemandé tout de suite
        if (event === 'TOKEN_REFRESHED') setTimeout(() => void refreshOld(), 0);
        // Supabase interdit de l'appeler dans ce rappel : on sort d'abord de la pile
        if (session.user.id !== checked) setTimeout(() => void get().refresh(), 0);
      });
      return () => data.subscription.unsubscribe();
    },
    refresh: async () => {
      clearTimeout(again);
      const { session, recovering } = get();
      if (!session) return set({ status: 'signedOut' });
      if (recovering) return set({ status: 'recovering' });
      const id = session.user.id, { data: live } = await supabase.auth.getSession(); // renouvelle le jeton s'il est périmé
      const level = live.session ? (await supabase.auth.mfa.getAuthenticatorAssuranceLevel()).data : null;
      if (level?.nextLevel === 'aal2' && level.currentLevel !== 'aal2') return set({ status: 'mfa' });
      const { data, error } = live.session ? await supabase.from('accounts_private').select('onboarded_at, suspended_until').eq('user_id', id).maybeSingle() : { data: null, error: true };
      if (get().session?.user.id !== id) return;
      if ((error as { hint?: string } | null)?.hint === 'mfa') return set({ status: 'mfa' }); // activée depuis un autre appareil
      if (error) { if (get().status !== 'ready') set({ status: 'offline' }); return later(); } // l'app ouverte reste utilisable
      if (!data) return void get().signOut(); // compte supprimé
      const status = data.suspended_until && Date.parse(data.suspended_until) > Date.now() ? 'suspended' : data.onboarded_at ? 'ready' : 'onboarding', was = get().status;
      checked = id; if (status === 'ready') void supabase.rpc('note_login', { p_device: device() }).then(() => {});
      if (status === 'ready') { if (!filling) keepFor(id); void AsyncStorage.setItem(READY, id).catch(() => {}); if (was === 'ready') void refreshOld(); }
      if (live.session) await supabase.realtime.setAuth().catch(() => {}); // sans cela, juste après une connexion, stories et appels n'arrivaient pas en direct
      set({ status });
    },
    setRecovering: (recovering) => set({ recovering }),
    signOut: async () => { clearTimeout(again); checked = ''; await unregisterPush().catch(() => {}); await AsyncStorage.removeItem(READY).catch(() => {}); await wipe(); forgetFiles(); forgetRecent(); await supabase.auth.signOut({ scope: 'local' }); set({ session: null, status: 'signedOut' }); },
  };
});
