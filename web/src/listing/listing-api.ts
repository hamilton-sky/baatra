import { categories } from '../../../shared/discovery';
import type { ListingDetail } from '../../../shared/moderation';

export type ListingOutcome =
  | { kind: 'ok'; listing: ListingDetail }
  | { kind: 'notFound' }
  | { kind: 'failed' };

const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function time(value: unknown) {
  return value === null || (typeof value === 'string' && timePattern.test(value));
}

function listing(value: unknown): value is ListingDetail {
  return record(value)
    && ['id', 'name', 'neighborhood', 'cityName'].every(key => typeof value[key] === 'string' && value[key].length > 0)
    && typeof value.phone === 'string' && /^\+\d{7,15}$/.test(value.phone)
    && categories.some(category => category === value.category)
    && (value.status === 'open' || value.status === 'closed' || value.status === 'unavailable')
    && record(value.hours) && time(value.hours.opens) && time(value.hours.closes)
    && (value.hours.fridayClosingAvailable === null || typeof value.hours.fridayClosingAvailable === 'boolean')
    && Array.isArray(value.schedule) && value.schedule.every(entry => record(entry)
      && Number.isInteger(entry.day) && typeof entry.opens === 'string' && timePattern.test(entry.opens)
      && typeof entry.closes === 'string' && timePattern.test(entry.closes))
    && typeof value.fridayOffsetMinutes === 'number' && Number.isInteger(value.fridayOffsetMinutes)
    && (value.imageUrl === null || typeof value.imageUrl === 'string');
}

/** The server is the authority: a 404 is "not found", anything unreadable is a retryable failure. */
export async function getListing(id: string, signal: AbortSignal): Promise<ListingOutcome> {
  try {
    const response = await fetch(`/api/listings/${encodeURIComponent(id)}`, { signal });
    if (response.status === 404) return { kind: 'notFound' };
    if (!response.ok) return { kind: 'failed' };
    const data: unknown = await response.json();
    return listing(data) ? { kind: 'ok', listing: data } : { kind: 'failed' };
  } catch {
    return { kind: 'failed' };
  }
}
