import 'reflect-metadata';
import { fileURLToPath } from 'node:url';
import { HttpException } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import type { DirectoryOptions } from './directory.service.js';
import { AdminGuard, type Reply } from './moderation/admin.guard.js';
import { Registry } from './moderation/registry.js';
import { ResubmitGuard } from './moderation/resubmit.guard.js';

type BodyRequest = { method: string; headers: { authorization?: string } };
type EarlyReply = Reply & { status(code: number): { json(body: unknown): unknown } };

/** Runs a guard's check before the body is read. */
function authenticateFirst(guard: { authenticate(request: BodyRequest, response: Reply): void }) {
  return (request: BodyRequest, response: EarlyReply, next: () => void) => {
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
  };
}

/** The address from BAATRA_PUBLIC_URL without a final slash. Empty means unset, as in BAATRA_ADMINS. */
function publicAddress(text: string): string | undefined {
  if (text.trim() === '') return undefined;
  const url = URL.canParse(text) ? new URL(text) : undefined;
  // The pages load their files from the root, so an address with a path would give links that don't open.
  if (!url || !/^https?:$/.test(url.protocol) || url.href !== `${url.origin}/`) {
    throw new Error('BAATRA_PUBLIC_URL must be an address such as https://baatra.example, with no path');
  }
  return url.origin;
}

export async function createDirectoryApp(options: DirectoryOptions): Promise<NestExpressApplication> {
  const publicUrl = typeof options.publicUrl === 'string' ? publicAddress(options.publicUrl) : options.publicUrl;
  // Nest's default parsers run before any guard, so a malformed body would be rejected before
  // authentication. Turn them off and add them back after the authentication of /api/admin and /api/resubmit.
  const app: NestExpressApplication = await NestFactory.create<NestExpressApplication>(
    // The port isn't known yet, so the address of this server is asked for when a link is sent.
    AppModule.configure({ ...options, publicUrl: publicUrl ?? (() => app.getUrl()) }), { bodyParser: false },
  );
  app.use('/api/admin', authenticateFirst(app.get(AdminGuard)));
  app.use('/api/resubmit', authenticateFirst(new ResubmitGuard(app.get(Registry))));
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
