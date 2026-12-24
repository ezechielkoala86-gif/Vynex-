import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { pathToFileURL } from 'node:url';
import { AppModule } from './app.module.js';
import { loadConfig, type Config } from './common/config.js';

export async function createApp(config: Config, quiet = false) {
  const app = await NestFactory.create<NestExpressApplication>(AppModule.with(config), quiet ? { logger: false } : {});
  app.use(helmet());
  app.set('trust proxy', 1); // derrière un hébergeur : la limite de requêtes suit la vraie adresse
  app.enableCors({ origin: config.ALLOWED_ORIGINS });
  app.enableShutdownHooks();
  return app;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const config = loadConfig();
  await (await createApp(config)).listen(config.PORT);
}
