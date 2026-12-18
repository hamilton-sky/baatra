export interface AdminEntry {
  id: string;
  digest: Buffer;
}

export const ADMINS = 'ADMINS';

const entryPattern = /^([a-z0-9]+(?:-[a-z0-9]+)*):([0-9a-f]{64})$/;

/** Parses `id:sha256hex[,id:sha256hex]`. Unset or empty means no admin. Errors name the position only, never the entry. */
export function parseAdmins(text: string | undefined): AdminEntry[] {
  if (text === undefined || text.trim() === '') return [];
  const admins: AdminEntry[] = [];
  for (const [index, raw] of text.split(',').entries()) {
    const match = entryPattern.exec(raw);
    if (!match) throw new Error(`BAATRA_ADMINS entry ${index + 1} is malformed`);
    const [, id, hex] = match as unknown as [string, string, string];
    const digest = Buffer.from(hex, 'hex');
    if (admins.some((admin) => admin.id === id || admin.digest.equals(digest))) {
      throw new Error(`BAATRA_ADMINS entry ${index + 1} is a duplicate`);
    }
    admins.push({ id, digest });
  }
  return admins;
}
