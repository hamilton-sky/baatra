import { HttpException, HttpStatus } from '@nestjs/common';
import { categories, type CitiesResponse, type DirectoryError, type SearchResponse } from '../../shared/discovery.js';
import { DirectoryDataError, loadDirectory } from './directory.data.js';
import type { Registry } from './moderation/registry.js';
import { hoursForSearch, israelSunset, type Sunset } from './israel-hours.js';

export interface DirectoryOptions {
  directoryFile: string;
  now?: () => Date;
  sunset?: Sunset;
  dbFile?: string;
  admins?: string;
  notifyOutage?: () => boolean;
  dispatchIntervalMs?: number;
}

function invalidSearch(): never {
  const body: DirectoryError = { error: 'invalid_search' };
  throw new HttpException(body, HttpStatus.BAD_REQUEST);
}

function foldSearchText(text: string): string {
  let folded = '';
  for (const character of text.normalize('NFKC')) {
    // Default case folding preserves dotless i and uses uppercase for Cherokee.
    if (character === 'ı') {
      folded += character;
    } else if (/\p{Script=Cherokee}/u.test(character)) {
      folded += character.toUpperCase();
    } else {
      // Case each code point independently to expand sharp s and avoid contextual final sigma.
      folded += character.toLowerCase().toUpperCase().toLowerCase();
    }
  }
  // Case folding can leave canonically equivalent combining sequences in different forms.
  return folded.normalize('NFC');
}

function parseSearch(url: string) {
  const queryStart = url.indexOf('?');
  if (queryStart === -1) invalidSearch();
  const raw = url.slice(queryStart + 1);
  for (const pair of raw.split('&')) {
    if (!pair.includes('=')) invalidSearch();
    try {
      // URLSearchParams replaces malformed UTF-8 and leaves incomplete percent escapes intact.
      decodeURIComponent(pair);
    } catch {
      invalidSearch();
    }
  }

  // Include the delimiter so URLSearchParams preserves any leading question mark in a key.
  const query = new URLSearchParams(url.slice(queryStart));
  const seen = new Set<string>();
  for (const [key, value] of query) {
    if (!['city', 'category', 'q', 'openNow'].includes(key) || seen.has(key) || !value) invalidSearch();
    seen.add(key);
  }

  const city = query.get('city');
  const category = query.get('category');
  const q = query.get('q');
  const openNow = query.get('openNow');
  const keyword = q?.trim();
  if (!city || (category !== null && !categories.some(value => value === category)) ||
      (openNow !== null && openNow !== 'true' && openNow !== 'false') ||
      (q !== null && (!keyword || [...keyword].length > 100 || /\p{Cc}/u.test(q)))) {
    invalidSearch();
  }
  return { city, category, keyword, openNow: openNow === 'true' };
}

export class DirectoryService {
  constructor(
    private readonly options: DirectoryOptions,
    private readonly registry: Registry,
  ) {}

  private async snapshot() {
    try {
      return await loadDirectory(this.options.directoryFile);
    } catch (error) {
      if (!(error instanceof DirectoryDataError)) throw error;
      const body: DirectoryError = { error: 'directory_unavailable' };
      throw new HttpException(body, HttpStatus.SERVICE_UNAVAILABLE, { cause: error });
    }
  }

  async cities(): Promise<CitiesResponse> {
    const { cities } = await this.snapshot();
    return { cities: cities.map(({ id, name }) => ({ id, name })) };
  }

  async search(url: string): Promise<SearchResponse> {
    const { city, category: filterCategory, keyword, openNow } = parseSearch(url);
    const now = this.options.now?.() ?? new Date();
    const snapshot = await this.snapshot();
    const location = snapshot.cities.find(({ id }) => id === city);
    if (!location) invalidSearch();

    const foldedKeyword = keyword && foldSearchText(keyword);
    const getHours = hoursForSearch(now, location, this.options.sunset ?? israelSunset);
    const results: SearchResponse['results'] = [];
    for (const listing of snapshot.listings) {
      if (listing.approval !== 'approved' || listing.city !== city ||
          (filterCategory !== null && listing.category !== filterCategory) ||
          (foldedKeyword && !foldSearchText(listing.name).includes(foldedKeyword) &&
            !foldSearchText(listing.neighborhood).includes(foldedKeyword))) {
        continue;
      }

      const { status, hours } = getHours(listing);
      if (openNow && status !== 'open') continue;
      const { id, name, category, neighborhood, phone, illustration } = listing;
      results.push({ id, name, category, neighborhood, cityName: location.name, phone, illustration, status, hours });
    }
    return { results };
  }
}
