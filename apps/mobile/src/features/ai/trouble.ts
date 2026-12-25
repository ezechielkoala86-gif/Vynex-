import * as Device from 'expo-device';
import { supabase } from '../../core/supabase';

let sent = 0;
/** Panne du mode vocal : envoie l'étape et l'erreur technique à l'équipe Vynex, jamais la voix ni le texte. Trois fois au plus par ouverture. */
export async function trouble(at: string, e: unknown) {
  if (sent++ >= 3) return; const x = e as { code?: string; message?: string };
  await supabase.from('reports').insert({ target_type: 'bug', target_id: null, reason: `Automatique, mode vocal IA, ${at} : ${[x?.code, x?.message].filter(Boolean).join(' ').slice(0, 300)} (${Device.modelName}, Android ${Device.osVersion})` }).then(() => {}, () => {});
}
