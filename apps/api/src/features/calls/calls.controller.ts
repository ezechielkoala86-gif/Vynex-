import { Body, Controller, GoneException, Inject, Param, ParseUUIDPipe, Post, ServiceUnavailableException, UseGuards } from '@nestjs/common';
import { AccessToken } from 'livekit-server-sdk';
import { z } from 'zod';
import { CONFIG, type Config } from '../../common/config.js';
import { AuthGuard, check, Me, parse, Supabase, type User } from '../../common/supabase.js';
import { Push } from './push.js';

const people = z.array(z.uuid()).min(1).max(11);

@Controller('calls')
@UseGuards(AuthGuard)
export class CallsController {
  constructor(@Inject(Supabase) private readonly db: Supabase, @Inject(CONFIG) private readonly config: Config, @Inject(Push) private readonly push: Push) {}

  @Post()
  async start(@Me() me: User, @Body() body: unknown) {
    const { userIds, video } = parse(z.object({ userIds: people, video: z.boolean() }), body);
    this.ready();
    const { data: callId, error } = await this.db.as(me.token).rpc('start_call', { p_users: userIds, p_video: video });
    check(error);
    const { data } = await this.db.admin.from('call_participants').select('user_id').eq('call_id', callId).neq('user_id', me.id);
    await this.push.call((data ?? []).map((x) => x.user_id), callId, video, me.id);
    return this.access(callId, me);
  }
  @Post(':id/join')
  async join(@Me() me: User, @Param('id', ParseUUIDPipe) id: string) {
    this.ready(); await this.current(me, id);
    return this.access(id, me);
  }
  @Post(':id/invite')
  async invite(@Me() me: User, @Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    const { userIds } = parse(z.object({ userIds: people }), body), call = await this.current(me, id);
    const { data: added, error } = await this.db.as(me.token).rpc('invite_to_call', { c: id, p_users: userIds });
    check(error);
    await this.push.call(added, id, call.video, me.id);
    return { added };
  }

  private ready() { const c = this.config; if (!c.LIVEKIT_URL || !c.LIVEKIT_API_KEY || !c.LIVEKIT_API_SECRET) throw new ServiceUnavailableException('Les appels ne sont pas encore configurés sur le serveur.'); }
  private async current(me: User, id: string) {
    const { data, error } = await this.db.as(me.token).from('calls').select('video, ended_at').eq('id', id).maybeSingle();
    check(error);
    if (!data || data.ended_at) throw new GoneException('Cet appel est terminé.');
    return data as { video: boolean };
  }
  private async access(callId: string, me: User) {
    const { data } = await this.db.admin.from('profiles').select('name').eq('id', me.id).single();
    const t = new AccessToken(this.config.LIVEKIT_API_KEY, this.config.LIVEKIT_API_SECRET, { identity: me.id, name: data?.name ?? '', ttl: '2h' });
    t.addGrant({ room: callId, roomJoin: true, canPublish: true, canSubscribe: true });
    return { callId, url: this.config.LIVEKIT_URL, token: await t.toJwt() };
  }
}
