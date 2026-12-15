import type { MatchDetails } from "./riot/api.ts";

export type PlayerLine = {
  puuid: string;
  team: string;
  agent: string | null;
  tier: number;
  card: string | null;
  title: string | null;
  level: number | null;
  kills: number;
  deaths: number;
  assists: number;
  score: number;
  rounds: number;
  damage: number;
  head: number;
  body: number;
  leg: number;
};

export type MatchSummary = {
  id: string;
  mapUrl: string;
  queueId: string;
  startedAt: number;
  lengthMs: number;
  completed: boolean;
  teams: { id: string; won: boolean; rounds: number }[];
  players: PlayerLine[];
};

export type Result = "win" | "loss" | "draw";
export type MatchLine = PlayerLine & { result: Result; scoreline: [number, number] | null };

export type Performance = { matches: number; winRate: number; kd: number; acs: number; adr: number; hs: number | null };

export type Shots = { damage: number; head: number; body: number; leg: number };
export type Rates = { acs: number | null; adr: number | null; hs: number | null };

export const NO_SHOTS: Shots = { damage: 0, head: 0, body: 0, leg: 0 };

export type WeaponLine = { kills: number; deaths: number; head: number; body: number; leg: number };
export type WeaponStats = Record<string, Record<string, WeaponLine>>;

export function weaponsBySubject(details: MatchDetails): WeaponStats {
  const out: WeaponStats = {};
  const line = (puuid: string, weapon: string) => ((out[puuid] ??= {})[weapon] ??= { kills: 0, deaths: 0, head: 0, body: 0, leg: 0 });
  for (const round of details.roundResults ?? []) {
    const held = new Map((round.playerStats ?? []).map((s) => [s.subject, s.economy?.weapon?.toLowerCase() || null]));
    for (const stat of round.playerStats ?? []) {
      const weapon = held.get(stat.subject);
      if (weapon) {
        for (const hit of stat.damage ?? []) {
          const l = line(stat.subject, weapon);
          l.head += hit.headshots;
          l.body += hit.bodyshots;
          l.leg += hit.legshots;
        }
      }
      for (const kill of stat.kills ?? []) {
        const item = kill.finishingDamage?.damageType === "Weapon" ? kill.finishingDamage.damageItem?.toLowerCase() : null;
        if (item) line(stat.subject, item).kills++;
        const lost = held.get(kill.victim);
        if (lost) line(kill.victim, lost).deaths++;
      }
    }
  }
  return out;
}

export function sumWeapons(matches: Record<string, WeaponLine>[]): Map<string, WeaponLine> {
  const totals = new Map<string, WeaponLine>();
  for (const match of matches) {
    for (const [uuid, l] of Object.entries(match)) {
      const t = totals.get(uuid) ?? { kills: 0, deaths: 0, head: 0, body: 0, leg: 0 };
      t.kills += l.kills;
      t.deaths += l.deaths;
      t.head += l.head;
      t.body += l.body;
      t.leg += l.leg;
      totals.set(uuid, t);
    }
  }
  return totals;
}

export function shotsBySubject(details: MatchDetails): Map<string, Shots> {
  const shots = new Map<string, Shots>();
  for (const round of details.roundResults ?? []) {
    for (const stat of round.playerStats ?? []) {
      const total = shots.get(stat.subject) ?? { ...NO_SHOTS };
      for (const hit of stat.damage ?? []) {
        total.damage += hit.damage;
        total.head += hit.headshots;
        total.body += hit.bodyshots;
        total.leg += hit.legshots;
      }
      shots.set(stat.subject, total);
    }
  }
  return shots;
}

export function rates(line: Shots & { score: number; rounds: number }, roundBased: boolean): Rates {
  const rounds = roundBased ? line.rounds : 0;
  const shots = rounds ? line.head + line.body + line.leg : 0;
  return {
    acs: rounds ? Math.round(line.score / rounds) : null,
    adr: rounds ? Math.round(line.damage / rounds) : null,
    hs: shots ? Math.round((line.head / shots) * 100) : null,
  };
}

export function summarizeMatch(details: MatchDetails): MatchSummary {
  const shots = shotsBySubject(details);
  const info = details.matchInfo;
  return {
    id: info.matchId,
    mapUrl: info.mapId,
    queueId: info.queueID,
    startedAt: info.gameStartMillis,
    lengthMs: info.gameLengthMillis ?? 0,
    completed: info.isCompleted,
    teams: (details.teams ?? []).map((t) => ({ id: t.teamId, won: t.won, rounds: t.roundsWon })),
    players: details.players.map((p) => ({
      puuid: p.subject,
      team: p.teamId,
      agent: p.characterId?.toLowerCase() || null,
      tier: p.competitiveTier || 0,
      card: p.playerCard || null,
      title: p.playerTitle || null,
      level: p.accountLevel ?? null,
      kills: p.stats?.kills ?? 0,
      deaths: p.stats?.deaths ?? 0,
      assists: p.stats?.assists ?? 0,
      score: p.stats?.score ?? 0,
      rounds: p.stats?.roundsPlayed ?? 0,
      ...(shots.get(p.subject) ?? NO_SHOTS),
    })),
  };
}

export function lineFor(summary: MatchSummary, puuid: string): MatchLine | null {
  const player = summary.players.find((p) => p.puuid === puuid);
  if (!player) return null;
  const mine = summary.teams.find((t) => t.id === player.team);
  const others = summary.teams.filter((t) => t.id !== player.team);
  const result: Result = mine?.won ? "win" : others.some((t) => t.won) ? "loss" : "draw";
  const scoreline: [number, number] | null = mine && others.length ? [mine.rounds, Math.max(...others.map((t) => t.rounds))] : null;
  return { ...player, result, scoreline };
}

export function performance(lines: MatchLine[]): Performance | null {
  const played = lines.filter((l) => l.rounds > 0);
  if (!played.length) return null;
  const sum = (pick: (l: MatchLine) => number) => played.reduce((total, l) => total + pick(l), 0);
  const rounds = sum((l) => l.rounds);
  const shots = sum((l) => l.head + l.body + l.leg);
  return {
    matches: played.length,
    winRate: played.filter((l) => l.result === "win").length / played.length,
    kd: sum((l) => l.kills) / Math.max(1, sum((l) => l.deaths)),
    acs: sum((l) => l.score) / rounds,
    adr: sum((l) => l.damage) / rounds,
    hs: shots ? sum((l) => l.head) / shots : null,
  };
}
