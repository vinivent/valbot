import type { Skin } from "./content.ts";
import type { Db } from "./db.ts";

export type Fav = { skinUuid: string; name: string };

export function normalize(text: string): string {
  return text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();
}

/** Busca aproximada, em português ou inglês: nome exato primeiro; senão, skins que contêm todas as palavras. */
export function searchSkins<T extends { name: string; englishName?: string }>(all: T[], query: string): T[] {
  const q = normalize(query);
  if (!q) return [];
  const names = (s: T) => [s.name, s.englishName ?? ""].map(normalize);
  const exact = all.filter((s) => names(s).includes(q));
  if (exact.length) return exact;
  const words = q.split(/\s+/);
  return all
    .filter((s) => names(s).some((name) => words.every((w) => name.includes(w))))
    .sort((a, b) => a.name.length - b.name.length || a.name.localeCompare(b.name));
}

export function listFavs(db: Db): Fav[] {
  return (db.prepare("SELECT skin_uuid AS skinUuid, name FROM favs ORDER BY name").all() as Fav[]).map((r) => ({ ...r }));
}

export function addFav(db: Db, skin: Skin): void {
  db.prepare("INSERT INTO favs (skin_uuid, name, added_at) VALUES (?, ?, ?) ON CONFLICT(skin_uuid) DO NOTHING").run(skin.uuid, skin.name, Date.now());
}

export function removeFav(db: Db, skinUuid: string): void {
  db.prepare("DELETE FROM favs WHERE skin_uuid = ?").run(skinUuid);
}
