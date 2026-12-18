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
  // The pages are client-rendered: a direct visit or reload gets the shell. Raw routes added
  // before listen() run after the static handler and ahead of Nest's controllers.
  const http = app.getHttpAdapter();
  const shell = (_request: unknown, response: { sendFile(path: string): void }) => response.sendFile(webDist + 'index.html');
  for (const pattern of ['/register', '/admin{/*splat}', '/listing/:id']) http.get(pattern, shell);
  return app;
}
