import { immediate, type Database } from './db.js';

/** Ordered schema steps. Append only: a step that has been applied is never edited. */
const MIGRATIONS: readonly string[] = [
  `
  CREATE TABLE listings (
    id TEXT PRIMARY KEY,
    business_name TEXT NOT NULL,
    category TEXT NOT NULL,
    city TEXT NOT NULL,
    neighborhood TEXT NOT NULL,
    phone TEXT NOT NULL,
    hours_open TEXT NOT NULL,
    hours_close TEXT NOT NULL,
    erev_shabbat_offset_minutes INTEGER NOT NULL DEFAULT 60,
    status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'rejected')),
    rejection_reason TEXT,
    submitter_phone TEXT NOT NULL,
    reviewed_by TEXT,
    reviewed_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX listings_status_created_at ON listings (status, created_at);
  CREATE TABLE listing_images (
    listing_id TEXT PRIMARY KEY REFERENCES listings (id),
    content_type TEXT NOT NULL CHECK (content_type IN ('image/jpeg', 'image/png')),
    bytes BLOB NOT NULL
  );
  CREATE TABLE notification_outbox (
    id TEXT PRIMARY KEY,
    kind TEXT NOT NULL CHECK (kind IN ('submitted', 'approved', 'rejected')),
    listing_id TEXT NOT NULL REFERENCES listings (id),
    recipient TEXT NOT NULL,
    payload TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('pending', 'sent', 'failed')),
    attempts INTEGER NOT NULL DEFAULT 0,
    next_attempt_at TEXT NOT NULL,
    last_error TEXT,
    created_at TEXT NOT NULL,
    sent_at TEXT
  );
  CREATE TABLE captured_notifications (
    id TEXT PRIMARY KEY,
    outbox_id TEXT NOT NULL UNIQUE REFERENCES notification_outbox (id),
    channel TEXT NOT NULL CHECK (channel = 'local-capture'),
    recipient TEXT NOT NULL,
    body TEXT NOT NULL,
    captured_at TEXT NOT NULL
  );
  `,
  // A row is a private link that still works: a rejection adds it, a resubmission deletes it.
  `
  CREATE TABLE resubmit_links (
    listing_id TEXT PRIMARY KEY REFERENCES listings (id),
    token TEXT NOT NULL UNIQUE
  );
  `,
  `
  CREATE TABLE zero_result_searches (
    id INTEGER PRIMARY KEY,
    category TEXT,
    city TEXT NOT NULL,
    searched_at TEXT NOT NULL
  );
  CREATE INDEX zero_result_searches_city_category ON zero_result_searches (city, category);
  `,
];

/** Applies every step not yet recorded in `schema_migrations`, each in its own transaction. */
export function migrate(db: Database, now: Date): void {
  db.exec('CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL)');
  MIGRATIONS.forEach((sql, index) => {
    const version = index + 1;
    immediate(db, () => {
      // Checked inside the write lock so two processes opening together apply a step once.
      if (db.prepare('SELECT 1 FROM schema_migrations WHERE version = ?').get(version)) return;
      db.exec(sql);
      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(
        version,
        now.toISOString(),
      );
    });
  });
}
