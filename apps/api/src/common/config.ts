import { z } from 'zod';

const optional = z.string().optional().transform((v) => v || undefined);
const schema = z.object({
  PORT: z.coerce.number().default(3000),
  SUPABASE_URL: z.url(), SUPABASE_ANON_KEY: z.string().min(1), SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
  LIVEKIT_URL: optional, LIVEKIT_API_KEY: optional, LIVEKIT_API_SECRET: optional,
  ALLOWED_ORIGINS: z.string().default('').transform((v) => v.split(',').map((x) => x.trim()).filter(Boolean)),
});
export type Config = z.infer<typeof schema>;
export const CONFIG = Symbol('CONFIG');

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const r = schema.safeParse(env);
  if (!r.success) throw new Error('Configuration incomplète. Vérifie .env : ' + r.error.issues.map((i) => i.path.join('.')).join(', '));
  return r.data;
}
