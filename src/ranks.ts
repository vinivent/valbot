import type { Act, Tier, TierTables } from "./content.ts";
import type { SeasonalInfo } from "./riot/api.ts";

export type Translate = (seasonId: string, tier: number) => Tier | null;
export type Peak = { tier: Tier; seasonId: string };
export type SeasonWins = { seasonId: string; start: number; winsByTier: Record<string, number> | null };

const normalize = (name: string) => name.toLocaleLowerCase("pt-BR").replace(/\s+/g, " ").trim();

export function createTierTranslator(tiers: TierTables, acts: Map<string, Act>): Translate {
  const latest = tiers.tables.get(tiers.latest) ?? new Map<number, Tier>();
  const byName = new Map([...latest.values()].map((t) => [normalize(t.name), t]));
  return (seasonId, tier) => {
    if (!tier) return null;
    const table = tiers.tables.get(acts.get(seasonId)?.tiers ?? "") ?? latest;
    const name = table.get(tier)?.name;
    if (!name) return null;
    return byName.get(normalize(name)) ?? byName.get(normalize(`${name} 1`)) ?? null;
  };
}

export function lifetimePeak(seasons: SeasonWins[], translate: Translate): Peak | null {
  let peak: Peak | null = null;
  for (const season of [...seasons].sort((a, b) => a.start - b.start)) {
    for (const [key, wins] of Object.entries(season.winsByTier ?? {})) {
      if (!wins) continue;
      const tier = translate(season.seasonId, Number(key));
      if (tier && (!peak || tier.tier >= peak.tier.tier)) peak = { tier, seasonId: season.seasonId };
    }
  }
  return peak;
}

export function competitiveTotals(seasons: SeasonalInfo[]): { games: number; wins: number } {
  return seasons.reduce((sum, s) => ({ games: sum.games + (s.NumberOfGames || 0), wins: sum.wins + (s.NumberOfWins || 0) }), { games: 0, wins: 0 });
}
