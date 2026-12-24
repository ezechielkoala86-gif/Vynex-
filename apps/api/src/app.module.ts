import { Module, type DynamicModule } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { CONFIG, type Config } from './common/config.js';
import { AuthGuard, Supabase } from './common/supabase.js';
import { AccountController } from './features/account/account.controller.js';
import { CallsController } from './features/calls/calls.controller.js';
import { Push } from './features/calls/push.js';
import { HealthController } from './features/health/health.controller.js';

@Module({})
export class AppModule {
  static with(config: Config): DynamicModule {
    return {
      module: AppModule,
      imports: [ThrottlerModule.forRoot([{ ttl: 60_000, limit: 60 }])],
      controllers: [HealthController, AccountController, CallsController],
      providers: [{ provide: CONFIG, useValue: config }, Supabase, AuthGuard, Push, { provide: APP_GUARD, useClass: ThrottlerGuard }],
    };
  }
}
