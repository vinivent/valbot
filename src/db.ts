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
    CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, owner INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS accounts (puuid TEXT PRIMARY KEY, user_id TEXT NOT NULL, name TEXT NOT NULL, tag TEXT NOT NULL, secret TEXT NOT NULL, added_at INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS accounts_by_user ON accounts (user_id, added_at);
    CREATE TABLE IF NOT EXISTS cache (key TEXT PRIMARY KEY, value TEXT NOT NULL, expires_at INTEGER);
    CREATE TABLE IF NOT EXISTS matches (match_id TEXT PRIMARY KEY, analyzed_at INTEGER NOT NULL, report TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS palettes (skin_uuid TEXT PRIMARY KEY, icon TEXT NOT NULL, palette TEXT NOT NULL);
  `);
  migrateFavs(db);
  return db;
}

function migrateFavs(db: Db): void {
  const columns = db.prepare("PRAGMA table_info(favs)").all() as { name: string }[];
  if (columns.some((c) => c.name === "puuid")) return;
  db.exec(`
    BEGIN;
    ${columns.length ? "ALTER TABLE favs RENAME TO favs_old;" : ""}
    CREATE TABLE favs (puuid TEXT NOT NULL, skin_uuid TEXT NOT NULL, name TEXT NOT NULL, added_at INTEGER NOT NULL, PRIMARY KEY (puuid, skin_uuid));
    ${columns.length ? "INSERT INTO favs (puuid, skin_uuid, name, added_at) SELECT '', skin_uuid, name, added_at FROM favs_old; DROP TABLE favs_old;" : ""}
    COMMIT;
  `);
}

export function kvDelete(db: Db, key: string): void {
  db.prepare("DELETE FROM kv WHERE key = ?").run(key);
}

export function kvGet(db: Db, key: string): string | undefined {
  const row = db.prepare("SELECT value FROM kv WHERE key = ?").get(key) as { value: string } | undefined;
  return row?.value;
}

export function kvSet(db: Db, key: string, value: string): void {
  db.prepare("INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(key, value);
}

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

export function saveMatch(db: Db, report: { matchId: string; analyzedAt?: number }): void {
  db.prepare(
    "INSERT INTO matches (match_id, analyzed_at, report) VALUES (?, ?, ?) ON CONFLICT(match_id) DO UPDATE SET analyzed_at = excluded.analyzed_at, report = excluded.report",
  ).run(report.matchId, report.analyzedAt ?? Date.now(), JSON.stringify(report));
  db.prepare("DELETE FROM matches WHERE match_id != ?").run(report.matchId);
}

export function getMatch<T>(db: Db, matchId: string): T | null {
  const row = db.prepare("SELECT report FROM matches WHERE match_id = ?").get(matchId) as { report: string } | undefined;
  return row ? (JSON.parse(row.report) as T) : null;
}

export function latestMatch<T>(db: Db): T | null {
  const row = db.prepare("SELECT report FROM matches ORDER BY analyzed_at DESC LIMIT 1").get() as { report: string } | undefined;
  return row ? (JSON.parse(row.report) as T) : null;
}
