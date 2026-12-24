import { Controller, Get, Inject } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { CONFIG, type Config } from '../../common/config.js';
import { Supabase } from '../../common/supabase.js';

@Controller('health')
@SkipThrottle()
export class HealthController {
  constructor(@Inject(Supabase) private readonly db: Supabase, @Inject(CONFIG) private readonly config: Config) {}
  @Get()
  async get() {
    const { error } = await this.db.admin.from('plans').select('id').limit(1);
    return { status: error ? 'degraded' : 'ok', database: !error, calls: !!(this.config.LIVEKIT_URL && this.config.LIVEKIT_API_KEY && this.config.LIVEKIT_API_SECRET) };
  }
}
