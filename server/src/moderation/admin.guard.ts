import { createHash, timingSafeEqual } from 'node:crypto';
import {
  HttpException, HttpStatus, Inject, Injectable, type CanActivate, type ExecutionContext,
} from '@nestjs/common';
import { ADMINS, type AdminEntry } from './admin.config.js';

export interface AdminRequest {
  headers: { authorization?: string };
  adminId?: string;
}

export interface Reply {
  setHeader(name: string, value: string): unknown;
}

@Injectable()
export class AdminGuard implements CanActivate {
  constructor(@Inject(ADMINS) private readonly admins: AdminEntry[]) {}

  canActivate(context: ExecutionContext): boolean {
    const http = context.switchToHttp();
    this.authenticate(http.getRequest<AdminRequest>(), http.getResponse<Reply>());
    return true;
  }

  /** Throws a 401 or 403 HttpException unless the request carries a configured admin's token. */
  authenticate(request: AdminRequest, response: Reply): void {
    // Set here so every admin answer, including the errors below and not found, is uncached.
    response.setHeader('Cache-Control', 'no-store');

    const header = request.headers.authorization;
    const token = header && /^Bearer +(\S+)$/i.exec(header)?.[1];
    if (!token) {
      response.setHeader('WWW-Authenticate', 'Bearer');
      throw new HttpException({ error: 'unauthorized' }, HttpStatus.UNAUTHORIZED);
    }

    const digest = createHash('sha256').update(token).digest();
    let match: AdminEntry | undefined;
    // Every configured digest is compared: no early return.
    for (const admin of this.admins) {
      if (timingSafeEqual(digest, admin.digest)) match = admin;
    }
    if (!match) throw new HttpException({ error: 'forbidden' }, HttpStatus.FORBIDDEN);
    request.adminId = match.id;
  }
}
