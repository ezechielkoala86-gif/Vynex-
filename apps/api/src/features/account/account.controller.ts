import { Controller, Delete, Get, Body, Inject, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';
import { AuthGuard, check, Me, parse, Supabase, type User } from '../../common/supabase.js';

const TABLES = ['profiles', 'user_settings', 'privacy_settings', 'friendships', 'friend_requests', 'blocked_users', 'conversations', 'stories', 'calls', 'subscriptions', 'payments', 'reports', 'ai_conversations'];

@Controller('account')
@UseGuards(AuthGuard)
export class AccountController {
  constructor(@Inject(Supabase) private readonly db: Supabase) {}

  /** Export des données, lu avec les droits de l'utilisateur. */
  @Get('export')
  @Throttle({ default: { limit: 3, ttl: 3_600_000 } })
  async export(@Me() me: User) {
    const c = this.db.as(me.token), out: Record<string, unknown> = { exported_at: new Date().toISOString() };
    for (const t of TABLES) { const { data, error } = await c.from(t).select('*').limit(5000); check(error); out[t] = data; }
    const messages: unknown[] = [];
    for (let from = 0; from < 50_000; from += 1000) {
      const { data, error } = await c.from('messages').select('*').eq('sender_id', me.id).order('created_at').range(from, from + 999);
      check(error); messages.push(...(data ?? []));
      if ((data?.length ?? 0) < 1000) break;
    }
    return { ...out, messages };
  }

  /** Suppression définitive : fichiers, puis compte. La base efface le reste en cascade. */
  @Delete()
  async remove(@Me() me: User, @Body() body: unknown) {
    parse(z.object({ confirm: z.literal('SUPPRIMER') }), body);
    for (const bucket of ['avatars', 'stories']) {
      for (;;) {
        const { data } = await this.db.admin.storage.from(bucket).list(me.id, { limit: 100 });
        if (!data?.length) break;
        const { error } = await this.db.admin.storage.from(bucket).remove(data.map((f) => `${me.id}/${f.name}`));
        if (error) throw error;
      }
    }
    const { data: files } = await this.db.admin.from('attachments').select('path, messages!inner(sender_id)').eq('messages.sender_id', me.id).limit(10_000);
    for (let i = 0; i < (files?.length ?? 0); i += 100) await this.db.admin.storage.from('attachments').remove(files!.slice(i, i + 100).map((f) => f.path as string));
    // Quitter chaque groupe transmet la propriété à un autre membre
    const { data: groups } = await this.db.as(me.token).from('conversations').select('id').eq('type', 'group');
    for (const g of groups ?? []) await this.db.as(me.token).rpc('leave_conversation', { c: g.id });
    check((await this.db.admin.from('messages').delete().eq('sender_id', me.id)).error);
    const { error } = await this.db.admin.auth.admin.deleteUser(me.id);
    if (error) throw error;
    return { deleted: true };
  }
}
