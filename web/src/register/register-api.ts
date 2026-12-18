import type { RegistrationFieldErrors } from '../../../shared/moderation';

export type SubmitOutcome =
  | { kind: 'created' }
  | { kind: 'fields'; fields: RegistrationFieldErrors }
  | { kind: 'image'; problem: 'type' | 'size' }
  | { kind: 'failed' };

const keys = ['name', 'category', 'city', 'neighborhood', 'phone', 'submitterPhone', 'opens', 'closes', 'fridayOffsetMinutes'] as const;

function fieldErrors(value: unknown): RegistrationFieldErrors {
  const fields: RegistrationFieldErrors = {};
  if (typeof value !== 'object' || value === null) return fields;
  const source = value as Record<string, unknown>;
  for (const key of keys) {
    if (source[key] === 'required' || source[key] === 'invalid') fields[key] = source[key];
  }
  return fields;
}

/** The server is the authority: every status it can answer maps to one outcome. */
export async function submitListing(body: FormData): Promise<SubmitOutcome> {
  let response: Response;
  try {
    response = await fetch('/api/listings', { method: 'POST', body });
  } catch {
    return { kind: 'failed' };
  }
  if (response.status !== 400) {
    // Chromium never completes an unread no-store response, so finish reading it.
    await response.text().catch(() => '');
    if (response.status === 201) return { kind: 'created' };
    if (response.status === 413) return { kind: 'image', problem: 'size' };
    if (response.status === 415) return { kind: 'image', problem: 'type' };
    return { kind: 'failed' };
  }
  const data: unknown = await response.json().catch(() => null);
  const fields = fieldErrors(typeof data === 'object' && data !== null ? (data as { fields?: unknown }).fields : null);
  if (Object.keys(fields).length > 0) return { kind: 'fields', fields };
  return { kind: 'failed' };
}
