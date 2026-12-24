import { randomBytes } from 'node:crypto';
import type { SQLInputValue } from 'node:sqlite';
import { immediate, openDatabase, type Database } from './db.js';
import { migrate } from './migrations.js';

export type ImageType = 'image/jpeg' | 'image/png';
export type StoredImage = { type: ImageType; bytes: Buffer };
export type ListingStatus = 'pending' | 'approved' | 'rejected';
export type Decision = 'ok' | 'not_found' | 'not_pending';

export type NewListing = {
  name: string;
  category: string;
  city: string;
  neighborhood: string;
  phone: string;
  submitterPhone: string;
  opens: string;
  closes: string;
  fridayOffsetMinutes: number;
};

export type StoredListing = Omit<NewListing, 'fridayOffsetMinutes'> & {
  id: string;
  fridayOffsetMinutes: 40 | 60 | 90;
  status: ListingStatus;
  rejectionReason: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
  hasImage: boolean;
};

export type OutboxIntent = {
  id: string;
  kind: 'submitted' | 'approved' | 'rejected';
  listingId: string;
  recipient: string;
  payload: { name: string; reason?: string };
  attempts: number;
  createdAt: string;
};

export type ZeroResultCount = { category: string | null; city: string; count: number };

type Row = Record<string, SQLInputValue>;

// The blob column is never selected here: hasImage comes from an EXISTS subquery.
const LISTING_SELECT = `
  SELECT l.id, l.business_name, l.category, l.city, l.neighborhood, l.phone, l.submitter_phone,
         l.hours_open, l.hours_close, l.erev_shabbat_offset_minutes, l.status, l.rejection_reason,
         l.reviewed_by, l.reviewed_at, l.created_at, l.updated_at,
         EXISTS (SELECT 1 FROM listing_images i WHERE i.listing_id = l.id) AS has_image
  FROM listings l`;

function newId(prefix: string): string {
  return `${prefix}-${randomBytes(8).toString('hex')}`;
}

// `updated_at` is also the version that an admin approves, so every change gets a later one, even
// when the clock gives the same time twice or steps back.
function nextVersion(previous: string, now: Date): string {
  return new Date(Math.max(now.getTime(), Date.parse(previous) + 1)).toISOString();
}

let lastOutboxMs = 0;
let lastOutboxSeq = 0;

// Fixed-width hex of the wall clock plus a per-process counter, so the string order is the creation
// order. The clock never steps back inside a process, and a restart begins at a later millisecond.
function newOutboxId(): string {
  const ms = Math.max(Date.now(), lastOutboxMs);
  lastOutboxSeq = ms === lastOutboxMs ? lastOutboxSeq + 1 : 0;
  lastOutboxMs = ms;
  return `out-${ms.toString(16).padStart(12, '0')}${lastOutboxSeq.toString(16).padStart(6, '0')}`;
}

function toListing(row: Row): StoredListing {
  return {
    id: row.id as string,
    name: row.business_name as string,
    category: row.category as string,
    city: row.city as string,
    neighborhood: row.neighborhood as string,
    phone: row.phone as string,
    submitterPhone: row.submitter_phone as string,
    opens: row.hours_open as string,
    closes: row.hours_close as string,
    fridayOffsetMinutes: row.erev_shabbat_offset_minutes as 40 | 60 | 90,
    status: row.status as ListingStatus,
    rejectionReason: row.rejection_reason as string | null,
    reviewedBy: row.reviewed_by as string | null,
    reviewedAt: row.reviewed_at as string | null,
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
    hasImage: row.has_image === 1,
  };
}

/** The persistent store of listings, notifications and searches that found nothing. The only place that writes SQL. */
export class Registry {
  private constructor(private readonly db: Database) {}

  /** Opens (and migrates) the store at a file path or `:memory:`. */
  static open(file: string): Registry {
    const db = openDatabase(file);
    try {
      migrate(db, new Date());
    } catch (error) {
      db.close();
      throw error;
    }
    return new Registry(db);
  }

  close(): void {
    this.db.close();
  }

  /** Stores a pending listing, its optional image and its `submitted` intent in one transaction. */
  create(input: NewListing, image: StoredImage | null, now: Date): string {
    const id = newId('reg');
    const at = now.toISOString();
    immediate(this.db, () => {
      this.db
        .prepare(
          `INSERT INTO listings (id, business_name, category, city, neighborhood, phone, hours_open,
             hours_close, erev_shabbat_offset_minutes, status, submitter_phone, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?)`,
        )
        .run(
          id, input.name, input.category, input.city, input.neighborhood, input.phone,
          input.opens, input.closes, input.fridayOffsetMinutes, input.submitterPhone, at, at,
        );
      if (image) this.addImage(id, image);
      this.queue(id, 'submitted', input.submitterPhone, { name: input.name }, at);
    });
    return id;
  }

  /**
   * Gives the rejected listing behind a private link its corrected values and puts it back in the
   * queue, at its first submission time. Without a new `image` the old one stays, and `null` removes it.
   * The code is checked and used up in one transaction, so it works once. False means it isn't valid.
   */
  resubmit(code: string, input: NewListing, image: StoredImage | null | undefined, now: Date): boolean {
    return immediate(this.db, () => {
      const rejected = this.rejectedByCode(code);
      if (!rejected) return false;
      const { id } = rejected;
      this.db
        .prepare(
          `UPDATE listings SET business_name = ?, category = ?, city = ?, neighborhood = ?, phone = ?, hours_open = ?,
             hours_close = ?, erev_shabbat_offset_minutes = ?, submitter_phone = ?, status = 'pending', updated_at = ?
           WHERE id = ?`,
        )
        .run(
          input.name, input.category, input.city, input.neighborhood, input.phone, input.opens,
          input.closes, input.fridayOffsetMinutes, input.submitterPhone, nextVersion(rejected.updatedAt, now), id,
        );
      if (image !== undefined) this.db.prepare('DELETE FROM listing_images WHERE listing_id = ?').run(id);
      if (image) this.addImage(id, image);
      this.db.prepare('DELETE FROM resubmit_links WHERE listing_id = ?').run(id);
      this.queue(id, 'submitted', input.submitterPhone, { name: input.name }, now.toISOString());
      return true;
    });
  }

  /** The listing that a private link opens, while the link still works. */
  rejectedByCode(code: string): StoredListing | undefined {
    const row = this.db
      .prepare(
        `${LISTING_SELECT} JOIN resubmit_links r ON r.listing_id = l.id WHERE r.token = ? AND l.status = 'rejected'`,
      )
      .get(code) as Row | undefined;
    return row && toListing(row);
  }

  /** The code of a listing's private link. A listing that was rejected before links existed has none. */
  resubmitCode(id: string): string | undefined {
    const row = this.db.prepare('SELECT token FROM resubmit_links WHERE listing_id = ?').get(id) as
      { token: string } | undefined;
    return row?.token;
  }

  get(id: string): StoredListing | undefined {
    const row = this.db.prepare(`${LISTING_SELECT} WHERE l.id = ?`).get(id) as Row | undefined;
    return row && toListing(row);
  }

  pending(): StoredListing[] {
    return this.list('pending', 'l.created_at, l.id');
  }

  approved(): StoredListing[] {
    return this.list('approved', 'l.reviewed_at, l.id');
  }

  image(id: string): StoredImage | undefined {
    const row = this.db
      .prepare('SELECT content_type, bytes FROM listing_images WHERE listing_id = ?')
      .get(id) as { content_type: ImageType; bytes: Uint8Array } | undefined;
    return row && { type: row.content_type, bytes: Buffer.from(row.bytes) };
  }

  /** With a `version`, the `updatedAt` the admin saw, a listing that changed since then is not approved. */
  approve(id: string, adminId: string, now: Date, version?: unknown): Decision {
    return this.decide(id, 'approved', null, adminId, now, version);
  }

  reject(id: string, reason: string, adminId: string, now: Date): Decision {
    return this.decide(id, 'rejected', reason, adminId, now);
  }

  /** Pending intents whose next attempt time has come, oldest id first. */
  due(now: Date, limit: number): OutboxIntent[] {
    const rows = this.db
      .prepare(
        `SELECT id, kind, listing_id, recipient, payload, attempts, created_at FROM notification_outbox
         WHERE status = 'pending' AND next_attempt_at <= ? ORDER BY id LIMIT ?`,
      )
      .all(now.toISOString(), limit) as Row[];
    return rows.map((row) => ({
      id: row.id as string,
      kind: row.kind as OutboxIntent['kind'],
      listingId: row.listing_id as string,
      recipient: row.recipient as string,
      payload: JSON.parse(row.payload as string) as OutboxIntent['payload'],
      attempts: row.attempts as number,
      createdAt: row.created_at as string,
    }));
  }

  /** True while any intent is still pending, whatever its next attempt time. */
  hasUndelivered(): boolean {
    return this.db.prepare("SELECT 1 FROM notification_outbox WHERE status = 'pending' LIMIT 1").get() !== undefined;
  }

  markSent(id: string, now: Date): void {
    this.db
      .prepare("UPDATE notification_outbox SET status = 'sent', sent_at = ? WHERE id = ?")
      .run(now.toISOString(), id);
  }

  /** Records a failed attempt; `giveUp` retires the intent, otherwise it is retried at `nextAttemptAt`. */
  markFailed(id: string, error: string, now: Date, nextAttemptAt: Date, giveUp: boolean): void {
    this.db
      .prepare(
        `UPDATE notification_outbox
         SET attempts = attempts + 1, last_error = ?, next_attempt_at = ?,
             status = CASE WHEN ? THEN 'failed' ELSE status END
         WHERE id = ?`,
      )
      .run(error, nextAttemptAt.toISOString(), giveUp ? 1 : 0, id);
  }

  /** Stores the local-capture copy of a delivered message; one per intent. */
  capture(outboxId: string, recipient: string, body: string, now: Date): void {
    this.db
      .prepare(
        `INSERT INTO captured_notifications (id, outbox_id, channel, recipient, body, captured_at)
         VALUES (?, ?, 'local-capture', ?, ?, ?)`,
      )
      .run(newId('cap'), outboxId, recipient, body, now.toISOString());
  }

  /** Stores a search that found nothing. The category is null when the searcher chose none. */
  recordZeroResult(category: string | null, city: string, now: Date): void {
    this.db
      .prepare('INSERT INTO zero_result_searches (category, city, searched_at) VALUES (?, ?, ?)')
      .run(category, city, now.toISOString());
  }

  /** The searches that found nothing, counted by city and category, highest count first. */
  zeroResults(): ZeroResultCount[] {
    // SQLite sorts NULL first, so the row without a category leads the equal counts of its city.
    const rows = this.db
      .prepare(
        `SELECT category, city, count(*) AS searches FROM zero_result_searches
         GROUP BY city, category ORDER BY searches DESC, city, category`,
      )
      .all() as Row[];
    return rows.map((row) => ({
      category: row.category as string | null,
      city: row.city as string,
      count: row.searches as number,
    }));
  }

  private list(status: ListingStatus, order: string): StoredListing[] {
    const rows = this.db.prepare(`${LISTING_SELECT} WHERE l.status = ? ORDER BY ${order}`).all(status) as Row[];
    return rows.map(toListing);
  }

  private addImage(listingId: string, image: StoredImage): void {
    this.db
      .prepare('INSERT INTO listing_images (listing_id, content_type, bytes) VALUES (?, ?, ?)')
      .run(listingId, image.type, image.bytes);
  }

  private queue(
    listingId: string,
    kind: OutboxIntent['kind'],
    recipient: string,
    payload: OutboxIntent['payload'],
    at: string,
  ): void {
    this.db
      .prepare(
        `INSERT INTO notification_outbox (id, kind, listing_id, recipient, payload, status, attempts,
           next_attempt_at, created_at) VALUES (?, ?, ?, ?, ?, 'pending', 0, ?, ?)`,
      )
      .run(newOutboxId(), kind, listingId, recipient, JSON.stringify(payload), at, at);
  }

  private decide(
    id: string,
    status: 'approved' | 'rejected',
    reason: string | null,
    adminId: string,
    now: Date,
    version?: unknown,
  ): Decision {
    const at = now.toISOString();
    return immediate(this.db, () => {
      const row = this.db
        .prepare('SELECT status, business_name, submitter_phone, updated_at FROM listings WHERE id = ?')
        .get(id) as
          { status: ListingStatus; business_name: string; submitter_phone: string; updated_at: string } | undefined;
      if (!row) return 'not_found';
      if (row.status !== 'pending') return 'not_pending';
      if (version !== undefined && version !== row.updated_at) return 'not_pending';
      this.db
        .prepare(
          `UPDATE listings SET status = ?, rejection_reason = ?, reviewed_by = ?, reviewed_at = ?, updated_at = ?
           WHERE id = ?`,
        )
        .run(status, reason, adminId, at, nextVersion(row.updated_at, now), id);
      if (status === 'rejected') {
        this.db
          .prepare('INSERT INTO resubmit_links (listing_id, token) VALUES (?, ?)')
          .run(id, randomBytes(32).toString('hex'));
      }
      const payload = reason === null ? { name: row.business_name } : { name: row.business_name, reason };
      this.queue(id, status, row.submitter_phone, payload, at);
      return 'ok';
    });
  }
}
