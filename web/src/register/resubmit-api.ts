import { categories } from '../../../shared/discovery';
import { OFFSETS, type ResubmitListing } from '../../../shared/moderation';
import { readOutcome, type SubmitOutcome } from './register-api';

export type RejectedOutcome =
  | { kind: 'ok'; listing: ResubmitListing }
  | { kind: 'badLink' }
  | { kind: 'failed' };

// The token goes in a header, never in an address.
const bearer = (token: string) => ({ authorization: `Bearer ${token}` });

function rejectedListing(value: unknown): value is ResubmitListing {
  if (typeof value !== 'object' || value === null) return false;
  const source = value as Record<string, unknown>;
  return ['name', 'city', 'neighborhood', 'phone', 'submitterPhone', 'opens', 'closes', 'rejectionReason']
    .every(key => typeof source[key] === 'string')
    && categories.some(category => category === source.category)
    && OFFSETS.some(offset => offset === source.fridayOffsetMinutes)
    && typeof source.hasImage === 'boolean';
}

export async function getRejected(token: string, signal: AbortSignal): Promise<RejectedOutcome> {
  try {
    const response = await fetch('/api/resubmit', { headers: bearer(token), signal });
    // Chromium never completes an unread no-store response, so read it whatever the status.
    const body = await response.text();
    if (response.status === 403) return { kind: 'badLink' };
    if (!response.ok) return { kind: 'failed' };
    const data: unknown = JSON.parse(body);
    return rejectedListing(data) ? { kind: 'ok', listing: data } : { kind: 'failed' };
  } catch {
    return { kind: 'failed' };
  }
}

export async function getRejectedImage(token: string, signal: AbortSignal): Promise<Blob> {
  const response = await fetch('/api/resubmit/image', { headers: bearer(token), signal });
  const blob = await response.blob();
  if (!response.ok) throw new Error('Image request failed');
  return blob;
}

export async function resubmitListing(token: string, body: FormData): Promise<SubmitOutcome | { kind: 'badLink' }> {
  try {
    const response = await fetch('/api/resubmit', { method: 'POST', headers: bearer(token), body });
    const outcome = await readOutcome(response, 200);
    return response.status === 403 ? { kind: 'badLink' } : outcome;
  } catch {
    return { kind: 'failed' };
  }
}
