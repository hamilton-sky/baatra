import { HttpException, HttpStatus, Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import type { Reply } from './admin.guard.js';
import { Registry, type StoredListing } from './registry.js';

export interface ResubmitRequest {
  headers: { authorization?: string };
  resubmit?: { code: string; listing: StoredListing };
}

/** The one answer for a missing, wrong or used code, so it doesn't tell which of them it was. */
export function invalidLink(): never {
  throw new HttpException({ error: 'invalid_link' }, HttpStatus.FORBIDDEN);
}

/** Lets a request through only with the code of a private link that still works. */
@Injectable()
export class ResubmitGuard implements CanActivate {
  constructor(private readonly registry: Registry) {}

  canActivate(context: ExecutionContext): boolean {
    const http = context.switchToHttp();
    this.authenticate(http.getRequest<ResubmitRequest>(), http.getResponse<Reply>());
    return true;
  }

  /** Throws a 403 HttpException unless the request carries a code that works. */
  authenticate(request: ResubmitRequest, response: Reply): void {
    // Set here so every answer about a private link, including the errors, is uncached.
    response.setHeader('Cache-Control', 'no-store');
    const code = /^Bearer +(\S+)$/i.exec(request.headers.authorization ?? '')?.[1];
    const listing = code && this.registry.rejectedByCode(code);
    if (!code || !listing) invalidLink();
    request.resubmit = { code, listing };
  }
}
