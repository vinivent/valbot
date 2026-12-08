import type { Content, Rarity, Skin } from "./content.ts";

export const MIN_RARITY_RANK = 2;

export function isFavoritable(skin: Skin, rarities: Map<string, Rarity>, limited: Set<string>): boolean {
  const rank = rarities.get(skin.rarity ?? "")?.rank ?? -1;
  const animated = (skin.levels?.length ?? 0) > 1 || !!skin.levels?.some((l) => l.video);
  return rank >= MIN_RARITY_RANK && animated && !limited.has(skin.uuid);
}

export async function favoritableSkins(content: Content): Promise<{ skins: Skin[]; rarities: Map<string, Rarity> }> {
  const [{ all }, rarities, limited] = await Promise.all([content.skins(), content.rarities(), content.limitedSkins()]);
  return { skins: all.filter((s) => isFavoritable(s, rarities, limited)), rarities };
}
