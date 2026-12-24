import { Inject, Injectable, Logger } from '@nestjs/common';
import { Supabase } from '../../common/supabase.js';

/** Notifications par le service Expo, qui transmet à FCM (Android) et APNs (iPhone). */
@Injectable()
export class Push {
  private readonly log = new Logger('Push');
  constructor(@Inject(Supabase) private readonly db: Supabase) {}
  async call(userIds: string[], callId: string, video: boolean, from: string) {
    if (!userIds.length) return;
    try {
      const [{ data: tokens }, { data: who }] = await Promise.all([this.db.admin.from('device_tokens').select('token').in('user_id', userIds), this.db.admin.from('profiles').select('name').eq('id', from).single()]);
      const all = (tokens ?? []).map(({ token }) => ({ to: token, title: who?.name || 'Vynex', body: video ? 'Appel vidéo entrant' : 'Appel audio entrant', sound: 'sonnerie.wav', priority: 'high', ttl: 35, channelId: 'appels', categoryId: 'appel', interruptionLevel: 'time-sensitive', data: { callId } }));
      for (let i = 0; i < all.length; i += 100) {
        const r = await fetch('https://exp.host/--/api/v2/push/send', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(all.slice(i, i + 100)), signal: AbortSignal.timeout(8000) });
        const { data } = (await r.json()) as { data?: { status: string; details?: { error?: string } }[] };
        const dead = (data ?? []).flatMap((x, j) => (x.details?.error === 'DeviceNotRegistered' ? [all[i + j].to] : []));
        if (dead.length) await this.db.admin.from('device_tokens').delete().in('token', dead);
      }
    } catch (e) { this.log.warn(`Notification non envoyée : ${(e as Error).message}`); } // l'appel continue : l'app ouverte sonne par le temps réel
  }
}
