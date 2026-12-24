import { BadRequestException, createParamDecorator, ForbiddenException, HttpException, Inject, Injectable, InternalServerErrorException, Logger, NotFoundException, UnauthorizedException, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { createClient, type PostgrestError, type SupabaseClient } from '@supabase/supabase-js';
import type { ZodType } from 'zod';
import { CONFIG, type Config } from './config.js';

const opts = { auth: { persistSession: false, autoRefreshToken: false } };

@Injectable()
export class Supabase {
  /** Clé de service : contourne la RLS. À réserver à ce que l'utilisateur ne peut pas faire lui-même. */
  readonly admin: SupabaseClient;
  constructor(@Inject(CONFIG) private readonly config: Config) { this.admin = createClient(config.SUPABASE_URL, config.SUPABASE_SERVICE_ROLE_KEY, opts); }
  /** Agit au nom de l'utilisateur : la base applique ses droits. */
  as(token: string): SupabaseClient { return createClient(this.config.SUPABASE_URL, this.config.SUPABASE_ANON_KEY, { ...opts, global: { headers: { Authorization: `Bearer ${token}` } } }); }
  async verify(token: string): Promise<string | null> { const { data, error } = await this.admin.auth.getUser(token); return error ? null : data.user.id; }
}

export type User = { id: string; token: string };
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(@Inject(Supabase) private readonly db: Supabase) {}
  async canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest(), token = /^Bearer (.+)$/.exec(req.headers.authorization ?? '')?.[1];
    const id = token ? await this.db.verify(token) : null;
    if (!token || !id) throw new UnauthorizedException('Connecte-toi pour continuer.');
    req.user = { id, token } satisfies User;
    return true;
  }
}
export const Me = createParamDecorator((_: unknown, ctx: ExecutionContext): User => ctx.switchToHttp().getRequest().user);

export function parse<T>(schema: ZodType<T>, body: unknown): T {
  const r = schema.safeParse(body);
  if (!r.success) throw new BadRequestException('Données invalides : ' + r.error.issues.map((i) => i.path.join('.') || i.message).join(', '));
  return r.data;
}
/** Traduit les erreurs levées par nos fonctions SQL. Les autres restent dans le journal du serveur. */
export function check(error: PostgrestError | null): void {
  if (!error) return;
  if (error.code === '42501') throw new ForbiddenException(error.message);
  if (error.code === 'P0002') throw new NotFoundException(error.message);
  if (error.code === '54000') throw new HttpException(error.message, 429);
  if (['22023', '23505'].includes(error.code)) throw new BadRequestException(error.message);
  new Logger('Base').error(`${error.code} ${error.message}`);
  throw new InternalServerErrorException('Erreur du serveur.');
}
