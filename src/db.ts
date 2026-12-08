import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";

export type Db = DatabaseSync;

export function openDb(path: string): Db {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS favs (skin_uuid TEXT PRIMARY KEY, name TEXT NOT NULL, added_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS cache (key TEXT PRIMARY KEY, value TEXT NOT NULL, expires_at INTEGER);
  `);
  return db;
}

export function kvGet(db: Db, key: string): string | undefined {
  const row = db.prepare("SELECT value FROM kv WHERE key = ?").get(key) as { value: string } | undefined;
  return row?.value;
}

export function kvSet(db: Db, key: string, value: string): void {
  db.prepare("INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(key, value);
}

/** Cache em SQLite. ttlMs null = para sempre (detalhes de partida antiga nunca mudam). */
export async function cached<T>(db: Db, key: string, ttlMs: number | null, load: () => Promise<T>): Promise<T> {
  const row = db.prepare("SELECT value, expires_at FROM cache WHERE key = ?").get(key) as
    | { value: string; expires_at: number | null }
    | undefined;
  if (row && (row.expires_at === null || row.expires_at > Date.now())) return JSON.parse(row.value) as T;
  const value = await load();
  db.prepare(
    "INSERT INTO cache (key, value, expires_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, expires_at = excluded.expires_at",
  ).run(key, JSON.stringify(value), ttlMs === null ? null : Date.now() + ttlMs);
  return value;
}
