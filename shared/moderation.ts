import { categories, type Category, type ListingHours, type OpenStatus } from './discovery.js';

export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
export const OFFSETS = [40, 60, 90] as const;

export type ModerationStatus = 'pending' | 'approved' | 'rejected';

export interface RegistrationFields {
  name: string;
  category: Category;
  city: string;
  neighborhood: string;
  phone: string;
  submitterPhone: string;
  opens: string;
  closes: string;
  fridayOffsetMinutes: (typeof OFFSETS)[number];
}

export type RegistrationFieldErrors = Partial<Record<keyof RegistrationFields, 'required' | 'invalid'>>;

export interface ListingDetail {
  id: string;
  name: string;
  category: Category;
  cityName: string;
  neighborhood: string;
  phone: string;
  status: OpenStatus;
  hours: ListingHours;
  schedule: { day: number; opens: string; closes: string }[];
  fridayOffsetMinutes: number;
  imageUrl: string | null;
}

export interface AdminQueueItem {
  id: string;
  name: string;
  category: Category;
  cityName: string;
  createdAt: string;
  hasImage: boolean;
}

export interface AdminListing extends AdminQueueItem {
  city: string;
  neighborhood: string;
  phone: string;
  submitterPhone: string;
  opens: string;
  closes: string;
  fridayOffsetMinutes: number;
  status: ModerationStatus;
  rejectionReason: string | null;
  updatedAt: string;
  imageUrl: string | null;
}

/** What the private link in a rejection message shows its owner. */
export interface RejectedListing extends RegistrationFields {
  rejectionReason: string;
  hasImage: boolean;
}

/** How many searches for a category in a city found nothing. The category is null when none was chosen. */
export interface ZeroResultItem {
  category: Category | null;
  city: string;
  cityName: string;
  count: number;
}

export type RegistrationResult =
  | { ok: true; value: RegistrationFields }
  | { ok: false; fields: RegistrationFieldErrors };

type Parsed<T> = { value: T; error?: undefined } | { value?: undefined; error: 'required' | 'invalid' };

const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const time = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const controlCharacter = /\p{Cc}/u;

function text(raw: unknown): Parsed<string> {
  if (raw === undefined) return { error: 'required' };
  if (typeof raw !== 'string') return { error: 'invalid' };
  const value = raw.trim();
  return value === '' ? { error: 'required' } : { value };
}

function limited(raw: unknown, max: number): Parsed<string> {
  const parsed = text(raw);
  if (parsed.error) return parsed;
  return [...parsed.value].length > max || controlCharacter.test(parsed.value) ? { error: 'invalid' } : parsed;
}

function matching(raw: unknown, accept: (value: string) => boolean): Parsed<string> {
  const parsed = text(raw);
  return parsed.error || accept(parsed.value) ? parsed : { error: 'invalid' };
}

function phone(raw: unknown): Parsed<string> {
  const parsed = text(raw);
  if (parsed.error) return parsed;
  const digits = parsed.value.replace(/[\s\-()]/g, '');
  if (/^\+\d{7,15}$/.test(digits)) return { value: digits };
  if (/^0\d{8,9}$/.test(digits)) return { value: '+972' + digits.slice(1) };
  return { error: 'invalid' };
}

function offset(raw: unknown): Parsed<RegistrationFields['fridayOffsetMinutes']> {
  if (raw === undefined || (typeof raw === 'string' && raw.trim() === '')) return { value: 60 };
  const number = typeof raw === 'string' ? Number(raw) : raw;
  const found = OFFSETS.find((candidate) => candidate === number);
  return found === undefined ? { error: 'invalid' } : { value: found };
}

/** Shared by the registration endpoint and the form so the two cannot drift. */
export function validateRegistration(input: Record<string, unknown>): RegistrationResult {
  const parsed = {
    name: limited(input.name, 100),
    category: matching(input.category, (value) => (categories as readonly string[]).includes(value)),
    city: matching(input.city, (value) => slug.test(value)),
    neighborhood: limited(input.neighborhood, 60),
    phone: phone(input.phone),
    submitterPhone: phone(input.submitterPhone),
    opens: matching(input.opens, (value) => time.test(value)),
    closes: matching(input.closes, (value) => time.test(value)),
    fridayOffsetMinutes: offset(input.fridayOffsetMinutes),
  };
  const fields: RegistrationFieldErrors = {};
  for (const [key, result] of Object.entries(parsed)) {
    if (result.error) fields[key as keyof RegistrationFields] = result.error;
  }
  if (!fields.opens && !fields.closes && parsed.opens.value! >= parsed.closes.value!) fields.closes = 'invalid';
  if (Object.keys(fields).length > 0) return { ok: false, fields };
  const value = Object.fromEntries(Object.entries(parsed).map(([key, result]) => [key, result.value]));
  return { ok: true, value: value as unknown as RegistrationFields };
}
