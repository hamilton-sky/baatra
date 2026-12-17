import { categories, type City, type SearchFilters, type SearchResult } from '../../shared/discovery';

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function city(value: unknown): value is City {
  return record(value) && typeof value.id === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value.id)
    && typeof value.name === 'string' && value.name.trim().length > 0;
}

function time(value: unknown) {
  return value === null || (typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value));
}

function result(value: unknown): value is SearchResult {
  return record(value)
    && ['id', 'name', 'neighborhood', 'cityName'].every(key => typeof value[key] === 'string' && value[key].length > 0)
    && typeof value.phone === 'string' && /^\+\d{7,15}$/.test(value.phone)
    && categories.some(category => category === value.category)
    && categories.some(category => category === value.illustration)
    && (value.status === 'open' || value.status === 'closed' || value.status === 'unavailable')
    && record(value.hours) && time(value.hours.opens) && time(value.hours.closes)
    && (value.hours.fridayClosingAvailable === null || typeof value.hours.fridayClosingAvailable === 'boolean');
}

async function read(path: string, signal: AbortSignal): Promise<unknown> {
  const response = await fetch(path, { signal });
  if (!response.ok) throw new Error('Directory request failed');
  return response.json();
}

export async function getCities(signal: AbortSignal) {
  const data = await read('/api/cities', signal);
  if (!record(data) || !Array.isArray(data.cities) || !data.cities.every(city)
    || new Set(data.cities.map(entry => entry.id)).size !== data.cities.length) {
    throw new Error('Invalid city response');
  }
  return data.cities;
}

export async function searchDirectory(filters: SearchFilters, signal: AbortSignal) {
  const query = new URLSearchParams({ city: filters.city });
  if (filters.category) query.set('category', filters.category);
  if (filters.q) query.set('q', filters.q);
  if (filters.openNow) query.set('openNow', 'true');

  const data = await read(`/api/search?${query}`, signal);
  if (!record(data) || !Array.isArray(data.results) || !data.results.every(result)
    || new Set(data.results.map(entry => entry.id)).size !== data.results.length) {
    throw new Error('Invalid search response');
  }
  return data.results;
}
