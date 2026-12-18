import { DatabaseSync } from 'node:sqlite';

export type Database = DatabaseSync;

/** Opens a SQLite database (a file path or `:memory:`) with foreign keys on and a busy timeout. */
export function openDatabase(file: string): Database {
  const db = new DatabaseSync(file);
  // Both pragmas are connection settings; foreign_keys cannot change inside a transaction.
  db.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  // An in-memory database answers journal_mode "memory", so WAL is for files only.
  if (file !== ':memory:') db.exec('PRAGMA journal_mode = WAL;');
  return db;
}

/** Runs `fn` in a write transaction: COMMIT when it returns, ROLLBACK when it throws. */
export function immediate<T>(db: Database, fn: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
