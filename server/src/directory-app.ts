import 'reflect-metadata';
import { fileURLToPath } from 'node:url';
import { HttpException } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import type { DirectoryOptions } from './directory.service.js';
import { AdminGuard, type AdminRequest, type Reply } from './moderation/admin.guard.js';

type AdminResponse = Reply & { status(code: number): { json(body: unknown): unknown } };

export async function createDirectoryApp(options: DirectoryOptions): Promise<NestExpressApplication> {
  // Nest's default parsers run before any guard, so a malformed body would be rejected before
  // authentication. Turn them off and add them back after the /api/admin authentication.
  const app = await NestFactory.create<NestExpressApplication>(AppModule.configure(options), { bodyParser: false });
  const guard = app.get(AdminGuard);
  app.use('/api/admin', (request: AdminRequest & { method: string }, response: AdminResponse, next: () => void) => {
    // Bodiless reads need no early answer: the controller guard covers real routes, and an unknown
    // GET path keeps its 404 (spa-shell.test.ts).
    if (request.method === 'GET' || request.method === 'HEAD') {
      next();
      return;
    }
    try {
      guard.authenticate(request, response);
    } catch (error) {
      if (!(error instanceof HttpException)) throw error;
      response.status(error.getStatus()).json(error.getResponse());
      return;
    }
    next();
  });
  app.useBodyParser('json');
  app.useBodyParser('urlencoded', { extended: true });
  const webDist = fileURLToPath(new URL('../../../../web/dist/', import.meta.url));
  app.useStaticAssets(webDist, { redirect: false });
  // The pages are client-rendered: a direct visit or reload gets the shell. Raw routes added
  // before listen() run after the static handler and ahead of Nest's controllers.
  const http = app.getHttpAdapter();
  const shell = (_request: unknown, response: { sendFile(path: string): void }) => response.sendFile(webDist + 'index.html');
  for (const pattern of ['/register', '/resubmit', '/admin{/*splat}', '/listing/:id']) http.get(pattern, shell);
  return app;
}
