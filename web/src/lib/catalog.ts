import type { CatalogSkin, Swatch } from "./api";

export const COLORS: [string, string][] = [
  ["Preto", "#1b1d21"],
  ["Cinza", "#8a8f96"],
  ["Branco", "#ece8e1"],
  ["Vermelho", "#e0303e"],
  ["Rosa", "#e85aa8"],
  ["Roxo", "#8a4ad8"],
  ["Azul", "#3a6ee8"],
  ["Ciano", "#2ec8d0"],
  ["Verde", "#3fb860"],
  ["Amarelo", "#f2d43a"],
  ["Dourado", "#d4a640"],
  ["Laranja", "#f07a28"],
  ["Marrom", "#8a5a34"],
];
export const COLOR_HEX = new Map(COLORS);

const MIN_SHARE: Record<string, number> = { Preto: 0.3, Cinza: 0.25, Branco: 0.15, Marrom: 0.15 };
export const hasColor = (palette: Swatch[] | null, color: string) => (palette?.find((s) => s.name === color)?.share ?? 0) >= (MIN_SHARE[color] ?? 0.1);

const WEAPON_POPULARITY = ["Vandal", "Phantom", "Melee", "Operator", "Sheriff", "Classic", "Spectre", "Ghost", "Marshal", "Outlaw", "Guardian", "Bulldog", "Warden", "Judge", "Stinger", "Frenzy", "Shorty", "Bucky", "Bandit", "Odin", "Ares"];
export const popularity = (weapon: string | null) => {
  const i = WEAPON_POPULARITY.indexOf(weapon ?? "");
  return i < 0 ? 99 : i;
};
export const weaponLabel = (weapon: string) => (weapon === "Melee" ? "Faca" : weapon);

export const WEAPON_GROUPS: [string, string][] = [
  ["Rifle", "Rifles"],
  ["Melee", "Corpo a corpo"],
  ["Sidearm", "Pistolas"],
  ["Sniper", "Snipers"],
  ["SMG", "Submetralhadoras"],
  ["Shotgun", "Escopetas"],
  ["Heavy", "Metralhadoras"],
];

export const SORTS = {
  usadas: {
    label: "Mais usadas",
    hint: "Vandal, Phantom e faca primeiro: a Riot não divulga vendas por skin",
    compare: (a: CatalogSkin, b: CatalogSkin) => popularity(a.weapon) - popularity(b.weapon) || (b.rarity?.rank ?? 0) - (a.rarity?.rank ?? 0) || a.name.localeCompare(b.name),
  },
  raridade: {
    label: "Raridade",
    hint: "Ultra, Exclusive e Premium",
    compare: (a: CatalogSkin, b: CatalogSkin) => (b.rarity?.rank ?? 0) - (a.rarity?.rank ?? 0) || popularity(a.weapon) - popularity(b.weapon) || a.name.localeCompare(b.name),
  },
  nome: { label: "A–Z", hint: "Ordem alfabética", compare: (a: CatalogSkin, b: CatalogSkin) => a.name.localeCompare(b.name) },
};
export type SortKey = keyof typeof SORTS;

export type Filters = { query: string; weapons: string[]; rarities: string[]; colors: string[]; hideOwned: boolean };
export const NO_FILTERS: Filters = { query: "", weapons: [], rarities: [], colors: [], hideOwned: true };
type Facet = "weapons" | "rarities";

const normalize = (text: string) => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();
const wordsOf = (query: string) => normalize(query).split(/\s+/).filter(Boolean);

function passes(skin: CatalogSkin, f: Filters, owned: Set<string>, words: string[], skip?: Facet): boolean {
  if (f.hideOwned && owned.has(skin.uuid)) return false;
  if (words.length && ![skin.name, skin.localName ?? ""].some((n) => words.every((w) => normalize(n).includes(w)))) return false;
  if (skip !== "weapons" && f.weapons.length && !f.weapons.includes(skin.weapon ?? "")) return false;
  if (skip !== "rarities" && f.rarities.length && !f.rarities.includes(skin.rarity?.name ?? "")) return false;
  return f.colors.every((c) => hasColor(skin.palette, c));
}

export function filterSkins(skins: CatalogSkin[], f: Filters, owned: Set<string>): CatalogSkin[] {
  const words = wordsOf(f.query);
  return skins.filter((s) => passes(s, f, owned, words));
}

export type FacetCounts = { weapons: Map<string, number>; rarities: Map<string, number>; colors: Map<string, number> };

export function facetCounts(skins: CatalogSkin[], f: Filters, owned: Set<string>): FacetCounts {
  const words = wordsOf(f.query);
  const counts: FacetCounts = { weapons: new Map(), rarities: new Map(), colors: new Map() };
  const add = (map: Map<string, number>, key: string) => map.set(key, (map.get(key) ?? 0) + 1);
  for (const s of skins) {
    if (s.weapon && passes(s, f, owned, words, "weapons")) add(counts.weapons, s.weapon);
    if (s.rarity && passes(s, f, owned, words, "rarities")) add(counts.rarities, s.rarity.name);
    if (passes(s, f, owned, words)) for (const [c] of COLORS) if (hasColor(s.palette, c)) add(counts.colors, c);
  }
  return counts;
}

export const activeCount = (f: Filters) => f.weapons.length + f.rarities.length + f.colors.length;
