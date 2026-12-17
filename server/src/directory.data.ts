import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { categories, type Category, type City } from '../../shared/discovery.js';

export const directoryFile = process.env.DIRECTORY_FILE ??
  fileURLToPath(new URL('../../../data/directory.json', import.meta.url));

export interface DirectoryCity extends City {
  latitude: number;
  longitude: number;
}

interface Interval {
  opens: string;
  closes: string;
}

export interface DirectoryListing {
  id: string;
  name: string;
  category: Category;
  city: string;
  neighborhood: string;
  phone: string;
  illustration: Category;
  approval: 'approved' | 'pending' | 'rejected';
  hours: Partial<Record<number, Interval>>;
  fridayOffsetMinutes?: 40 | 60 | 90;
}

interface DirectorySnapshot {
  cities: DirectoryCity[];
  listings: DirectoryListing[];
}

export class DirectoryDataError extends Error {}

const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const time = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isCoordinate(value: unknown, limit: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= limit;
}

function isCategory(value: unknown): value is Category {
  return categories.some(category => category === value);
}

function isCity(value: unknown): value is DirectoryCity {
  return isObject(value) &&
    typeof value.id === 'string' && slug.test(value.id) && isText(value.name) &&
    isCoordinate(value.latitude, 90) && isCoordinate(value.longitude, 180);
}

function isHours(value: unknown) {
  return isObject(value) && Object.entries(value).every(([day, interval]) =>
    /^[1-7]$/.test(day) && isObject(interval) &&
    typeof interval.opens === 'string' && time.test(interval.opens) &&
    typeof interval.closes === 'string' && time.test(interval.closes) &&
    interval.opens < interval.closes,
  );
}

function isListing(value: unknown): value is DirectoryListing {
  return isObject(value) &&
    typeof value.id === 'string' && slug.test(value.id) && isText(value.name) &&
    typeof value.city === 'string' && isText(value.neighborhood) &&
    isCategory(value.category) && isCategory(value.illustration) &&
    typeof value.phone === 'string' && /^\+1555010\d{4}$/.test(value.phone) &&
    (value.approval === 'approved' || value.approval === 'pending' || value.approval === 'rejected') &&
    isHours(value.hours) &&
    (value.fridayOffsetMinutes === undefined || value.fridayOffsetMinutes === 40 ||
      value.fridayOffsetMinutes === 60 || value.fridayOffsetMinutes === 90);
}

function validateSnapshot(value: unknown): DirectorySnapshot {
  if (!isObject(value) || !Array.isArray(value.cities) || !Array.isArray(value.listings)) {
    throw new DirectoryDataError('Directory snapshot requires city and listing arrays');
  }

  const cities: DirectoryCity[] = [];
  const cityIds = new Set<string>();
  for (const [index, city] of value.cities.entries()) {
    if (!isCity(city)) throw new DirectoryDataError(`Invalid city at index ${index}`);
    if (cityIds.has(city.id)) throw new DirectoryDataError(`Duplicate city at index ${index}`);
    cityIds.add(city.id);
    cities.push(city);
  }

  const listings: DirectoryListing[] = [];
  const listingIds = new Set<string>();
  for (const [index, listing] of value.listings.entries()) {
    if (!isListing(listing)) throw new DirectoryDataError(`Invalid listing at index ${index}`);
    if (listingIds.has(listing.id)) throw new DirectoryDataError(`Duplicate listing at index ${index}`);
    if (!cityIds.has(listing.city)) throw new DirectoryDataError(`Unknown city for listing at index ${index}`);
    listingIds.add(listing.id);
    listings.push(listing);
  }
  return { cities, listings };
}

export async function loadDirectory(path: string = directoryFile): Promise<DirectorySnapshot> {
  let value: unknown;
  try {
    const bytes = await readFile(path);
    const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
    value = JSON.parse(decoder.decode(bytes));
  } catch (cause) {
    throw new DirectoryDataError('Unable to read or parse the directory snapshot', { cause });
  }
  return validateSnapshot(value);
}
