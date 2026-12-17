import 'reflect-metadata';
import { fileURLToPath } from 'node:url';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import type { DirectoryOptions } from './directory.service.js';

export async function createDirectoryApp(options: DirectoryOptions): Promise<NestExpressApplication> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule.configure(options));
  const webDist = fileURLToPath(new URL('../../../../web/dist/', import.meta.url));
  app.useStaticAssets(webDist, { redirect: false });
  return app;
}
