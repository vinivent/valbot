import type { Skin } from "./content.ts";
import type { Db } from "./db.ts";

export type Fav = { skinUuid: string; name: string };

export function normalize(text: string): string {
  return text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();
}

export function searchSkins<T extends { name: string; localName?: string }>(all: T[], query: string): T[] {
  const q = normalize(query);
  if (!q) return [];
  const names = (s: T) => [s.name, s.localName ?? ""].map(normalize);
  const exact = all.filter((s) => names(s).includes(q));
  if (exact.length) return exact;
  const words = q.split(/\s+/);
  return all
    .filter((s) => names(s).some((name) => words.every((w) => name.includes(w))))
    .sort((a, b) => a.name.length - b.name.length || a.name.localeCompare(b.name));
}

export function listFavs(db: Db, puuid: string, catalog?: Map<string, { name: string }>): Fav[] {
  const rows = db.prepare("SELECT skin_uuid AS skinUuid, name FROM favs WHERE puuid = ?").all(puuid) as Fav[];
  return rows
    .map((r) => ({ skinUuid: r.skinUuid, name: catalog?.get(r.skinUuid)?.name ?? r.name }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function addFav(db: Db, puuid: string, skin: Skin): void {
  db.prepare("INSERT INTO favs (puuid, skin_uuid, name, added_at) VALUES (?, ?, ?, ?) ON CONFLICT(puuid, skin_uuid) DO NOTHING").run(puuid, skin.uuid, skin.name, Date.now());
}

export function removeFav(db: Db, puuid: string, skinUuid: string): void {
  db.prepare("DELETE FROM favs WHERE puuid = ? AND skin_uuid = ?").run(puuid, skinUuid);
}

export function adoptLegacyFavs(db: Db, puuid: string): void {
  db.prepare("UPDATE OR IGNORE favs SET puuid = ? WHERE puuid = ''").run(puuid);
  db.prepare("DELETE FROM favs WHERE puuid = ''").run();
}
