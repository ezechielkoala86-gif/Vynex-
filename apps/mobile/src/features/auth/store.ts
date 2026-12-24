import type { Session } from '@supabase/supabase-js';
import { create } from 'zustand';
import { unregisterPush } from '../../core/push';
import { supabase } from '../../core/supabase';

export type AuthStatus = 'loading' | 'signedOut' | 'recovering' | 'onboarding' | 'suspended' | 'ready' | 'offline';
type State = { status: AuthStatus; session: Session | null; recovering: boolean; start: () => () => void; refresh: () => Promise<void>; setRecovering: (v: boolean) => void; signOut: () => Promise<void> };

export const useAuth = create<State>()((set, get) => ({
  status: 'loading', session: null, recovering: false,
  /** Restaure la session gardée dans le téléphone, puis suit les changements. */
  start: () => {
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      const before = get().session?.user.id;
      set({ session });
      if (!session) return set({ status: 'signedOut', recovering: false });
      // Supabase interdit de l'appeler dans ce rappel : on sort d'abord de la pile
      if (session.user.id !== before || event === 'INITIAL_SESSION') setTimeout(() => void get().refresh(), 0);
    });
    return () => data.subscription.unsubscribe();
  },
  refresh: async () => {
    const { session, recovering } = get();
    if (!session) return set({ status: 'signedOut' });
    if (recovering) return set({ status: 'recovering' });
    const { data, error } = await supabase.from('accounts_private').select('onboarded_at, suspended_until').eq('user_id', session.user.id).maybeSingle();
    if (get().session?.user.id !== session.user.id) return;
    if (error) return set({ status: 'offline' });
    if (!data) return void get().signOut(); // compte supprimé
    set({ status: data.suspended_until && Date.parse(data.suspended_until) > Date.now() ? 'suspended' : data.onboarded_at ? 'ready' : 'onboarding' });
  },
  setRecovering: (recovering) => set({ recovering }),
  signOut: async () => { await unregisterPush().catch(() => {}); await supabase.auth.signOut({ scope: 'local' }); set({ session: null, status: 'signedOut' }); },
}));
