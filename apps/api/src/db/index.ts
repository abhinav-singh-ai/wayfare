import { DatabaseSync } from 'node:sqlite';
import { randomBytes } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export type Db = DatabaseSync;

const here = dirname(fileURLToPath(import.meta.url));
export const API_ROOT = resolve(here, '../..');
export const MIGRATIONS_DIR = join(API_ROOT, 'migrations');

export function defaultDbPath(): string {
  // DATABASE_PATH is relative to the repo root when not absolute.
  const p = process.env.DATABASE_PATH ?? 'apps/api/data/wayfare.db';
  return resolve(API_ROOT, '../..', p);
}

export function openDb(path: string = defaultDbPath()): Db {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec('PRAGMA foreign_keys = ON;');
  if (path !== ':memory:') db.exec('PRAGMA journal_mode = WAL;');
  return db;
}

/** Apply every migrations/NNN_*.sql not yet recorded in _migrations. Returns the names applied. */
export function migrate(db: Db): string[] {
  db.exec('CREATE TABLE IF NOT EXISTS _migrations (name TEXT PRIMARY KEY, appliedAt TEXT NOT NULL)');
  const done = new Set((db.prepare('SELECT name FROM _migrations').all() as { name: string }[]).map((r) => r.name));
  const files = readdirSync(MIGRATIONS_DIR)
    .filter((f) => /^\d{3}_.+\.sql$/.test(f))
    .sort();
  const applied: string[] = [];
  for (const file of files) {
    if (done.has(file)) continue;
    const sql = readFileSync(join(MIGRATIONS_DIR, file), 'utf8');
    tx(db, () => {
      db.exec(sql);
      db.prepare('INSERT INTO _migrations (name, appliedAt) VALUES (?, ?)').run(file, nowIso());
    });
    applied.push(file);
  }
  return applied;
}

/** Names of migration files on disk that have not been applied. */
export function pendingMigrations(db: Db): string[] {
  db.exec('CREATE TABLE IF NOT EXISTS _migrations (name TEXT PRIMARY KEY, appliedAt TEXT NOT NULL)');
  const done = new Set((db.prepare('SELECT name FROM _migrations').all() as { name: string }[]).map((r) => r.name));
  return readdirSync(MIGRATIONS_DIR)
    .filter((f) => /^\d{3}_.+\.sql$/.test(f) && !done.has(f))
    .sort();
}

/** Run fn inside a transaction. Nested calls join the outer transaction. */
let depth = 0;
export function tx<T>(db: Db, fn: () => T): T {
  if (depth > 0) return fn();
  depth++;
  db.exec('BEGIN');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  } finally {
    depth--;
  }
}

const ALPHABET = '0123456789abcdefghijkmnopqrstuvwxyz';
/** Short prefixed id, e.g. newId('trp') → "trp_k3j9x0q2mz". */
export function newId(prefix: string, length = 10): string {
  const bytes = randomBytes(length);
  let out = '';
  for (const b of bytes) out += ALPHABET[b % ALPHABET.length];
  return `${prefix}_${out}`;
}

export function nowIso(): string {
  return new Date().toISOString();
}
