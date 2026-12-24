import { categories } from '../../../shared/discovery';
import { OFFSETS, type RejectedListing } from '../../../shared/moderation';

export type Loaded<T> = { kind: 'ok'; value: T } | { kind: 'invalidLink' } | { kind: 'failed' };

function rejectedListing(value: unknown): RejectedListing {
  const data = typeof value === 'object' && value !== null ? value as Record<string, unknown> : {};
  const texts = ['name', 'city', 'neighborhood', 'phone', 'submitterPhone', 'opens', 'closes', 'rejectionReason'];
  if (!texts.every(key => typeof data[key] === 'string') || typeof data.hasImage !== 'boolean'
    || !categories.some(id => id === data.category) || !OFFSETS.some(minutes => minutes === data.fridayOffsetMinutes)) {
    throw new Error('Invalid resubmit response');
  }
  return value as RejectedListing;
}

/** The code only ever leaves in this header, never in an address. */
async function request<T>(path: string, code: string, signal: AbortSignal, read: (response: Response) => Promise<T>): Promise<Loaded<T>> {
  try {
    const response = await fetch(path, { headers: { Authorization: `Bearer ${code}` }, signal });
    if (response.ok) return { kind: 'ok', value: await read(response) };
    // Chromium never completes an unread no-store response, so finish reading it.
    await response.text();
    return { kind: response.status === 403 ? 'invalidLink' : 'failed' };
  } catch {
    return { kind: 'failed' };
  }
}

export function getRejectedListing(code: string, signal: AbortSignal) {
  return request('/api/resubmit', code, signal, async response => rejectedListing(await response.json()));
}

/** A plain img src cannot send the header, so the bytes are fetched and shown through an object URL. */
export function getRejectedImage(code: string, signal: AbortSignal) {
  return request('/api/resubmit/image', code, signal, response => response.blob());
}
