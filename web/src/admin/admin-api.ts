import type { AdminListing, AdminQueueItem, ZeroResultItem } from '../../../shared/moderation';
import { categoryLabels } from '../categories';

export type Failure = { kind: 'unauthorized' | 'forbidden' | 'conflict' | 'failed' };
export type Result<T> = { kind: 'ok'; value: T } | Failure;

type Json = Record<string, unknown>;

function record(value: unknown): Json {
  if (typeof value !== 'object' || value === null) throw new Error('Invalid admin response');
  return value as Json;
}

function text(value: unknown): string {
  if (typeof value !== 'string') throw new Error('Invalid admin response');
  return value;
}

function queueItem(value: unknown): AdminQueueItem {
  const data = record(value);
  const category = text(data.category);
  if (!(category in categoryLabels) || typeof data.hasImage !== 'boolean') throw new Error('Invalid admin response');
  return {
    id: text(data.id), name: text(data.name), category: category as AdminQueueItem['category'],
    cityName: text(data.cityName), createdAt: text(data.createdAt), hasImage: data.hasImage,
  };
}

function listing(value: unknown): AdminListing {
  const data = record(value);
  if (typeof data.fridayOffsetMinutes !== 'number') throw new Error('Invalid admin response');
  return {
    ...queueItem(value), city: text(data.city), neighborhood: text(data.neighborhood), phone: text(data.phone),
    submitterPhone: text(data.submitterPhone), opens: text(data.opens), closes: text(data.closes),
    fridayOffsetMinutes: data.fridayOffsetMinutes, status: text(data.status) as AdminListing['status'],
    rejectionReason: data.rejectionReason === null ? null : text(data.rejectionReason),
    updatedAt: text(data.updatedAt), imageUrl: data.imageUrl === null ? null : text(data.imageUrl),
  };
}

function zeroResultItem(value: unknown): ZeroResultItem {
  const data = record(value);
  const category = data.category === null ? null : text(data.category);
  if ((category !== null && !(category in categoryLabels)) || typeof data.count !== 'number') throw new Error('Invalid admin response');
  return { category: category as ZeroResultItem['category'], city: text(data.city), cityName: text(data.cityName), count: data.count };
}

/** Every status the server can answer maps to one outcome; the token only ever leaves in this header. */
async function request<T>(token: string, path: string, read: (response: Response) => Promise<T>, init: RequestInit = {}): Promise<Result<T>> {
  let response: Response;
  try {
    response = await fetch(path, { ...init, headers: { ...init.headers, Authorization: `Bearer ${token}` } });
  } catch {
    return { kind: 'failed' };
  }
  if (response.status === 401) return { kind: 'unauthorized' };
  if (response.status === 403) return { kind: 'forbidden' };
  if (response.status === 409) return { kind: 'conflict' };
  if (!response.ok) return { kind: 'failed' };
  try {
    return { kind: 'ok', value: await read(response) };
  } catch {
    return { kind: 'failed' };
  }
}

const listingPath = (id: string) => `/api/admin/listings/${encodeURIComponent(id)}`;
const nothing = async () => undefined;

export function getQueue(token: string): Promise<Result<AdminQueueItem[]>> {
  return request(token, '/api/admin/review', async response => {
    const items = record(await response.json()).items;
    if (!Array.isArray(items)) throw new Error('Invalid admin response');
    return items.map(queueItem);
  });
}

export function getZeroResults(token: string): Promise<Result<ZeroResultItem[]>> {
  return request(token, '/api/admin/zero-results', async response => {
    const items = record(await response.json()).items;
    if (!Array.isArray(items)) throw new Error('Invalid admin response');
    return items.map(zeroResultItem);
  });
}

export function getListing(token: string, id: string): Promise<Result<AdminListing>> {
  return request(token, listingPath(id), async response => listing(await response.json()));
}

/** A plain img src cannot send the header, so the bytes are fetched and shown through an object URL. */
export function getImage(token: string, id: string): Promise<Result<string>> {
  return request(token, `${listingPath(id)}/image`, async response => URL.createObjectURL(await response.blob()));
}

/** `updatedAt` names the version the admin saw: the server answers 409 when the owner has changed it since. */
export function approveListing(token: string, id: string, updatedAt: string): Promise<Result<undefined>> {
  return request(token, `${listingPath(id)}/approve`, nothing, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ updatedAt }),
  });
}

export function rejectListing(token: string, id: string, reason: string): Promise<Result<undefined>> {
  return request(token, `${listingPath(id)}/reject`, nothing, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reason }),
  });
}
