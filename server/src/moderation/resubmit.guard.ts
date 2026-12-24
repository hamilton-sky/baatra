import { HttpException, HttpStatus, Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import type { Reply } from './admin.guard.js';
import { Registry, type StoredListing } from './registry.js';

export interface ResubmitRequest {
  headers: { authorization?: string };
  resubmit?: { token: string; listing: StoredListing };
}

export function forbidden(): never {
  throw new HttpException({ error: 'forbidden' }, HttpStatus.FORBIDDEN);
}

/** Lets a request through only with the token of a rejected listing. Guards run before the upload is read. */
@Injectable()
export class ResubmitGuard implements CanActivate {
  constructor(private readonly registry: Registry) {}

  canActivate(context: ExecutionContext): boolean {
    const http = context.switchToHttp();
    // Set here so every answer, including the errors, is uncached.
    http.getResponse<Reply>().setHeader('Cache-Control', 'no-store');
    const request = http.getRequest<ResubmitRequest>();
    const token = /^Bearer +(\S+)$/i.exec(request.headers.authorization ?? '')?.[1];
    const listing = token && this.registry.byResubmitToken(token);
    if (!listing) forbidden();
    request.resubmit = { token, listing };
    return true;
  }
}
