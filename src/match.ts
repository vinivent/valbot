import type { Content } from "./content.ts";
import { cached, type Db } from "./db.ts";
import type { CompetitiveUpdate, MatchDetails, PregamePlayer, RiotApi } from "./riot/api.ts";

/** Limites iniciais inventados pra começar. Calibrar com partidas reais. */
export const LIMITS = {
  updatesWindow: 15, // partidas competitivas olhadas pra elo, sequência e taxa de vitória
  recentMatches: 3, // partidas com detalhe (K/D, ACS)
  trollAcs: 100,
  trollKd: 0.4,
  trollMinDeaths: 8,
  leftRoundsRatio: 0.7, // jogou menos que isso dos rounds = saiu ou ficou AFK
  fewGamesInTier: 5,
  smurfMaxLevel: 40,
  smurfMinWinRate: 0.65,
  smurfMinGames: 5,
  streak: 4,
};

export type Severity = "info" | "warn" | "danger";
export type Flag = { severity: Severity; text: string };
export type RecentGame = { kills: number; deaths: number; assists: number; acs: number; roundsPlayed: number; totalRounds: number };

export type PlayerReport =
  | { hidden: true }
  | {
      hidden: false;
      name: string;
      tier: string;
      /** Número do elo (0 = sem elo), pro ícone na plataforma. */
      tierId?: number;
      rr: number | null;
      wins: number;
      losses: number;
      flags: Flag[];
      error?: string;
    };

export type MatchReport = {
  matchId: string;
  map: string;
  queue: string;
  players: PlayerReport[];
  text: string;
  /** Caminho do mapa na Riot (/Game/Maps/...), pra imagem na plataforma. */
  mapUrl?: string;
  analyzedAt?: number;
};

const QUEUES: Record<string, string> = {
  competitive: "Competitivo",
  unrated: "Sem classificação",
  swiftplay: "Frenético",
  premier: "Premier",
  spikerush: "Disputa da Spike",
  deathmatch: "Mata-mata",
};

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Sinais de risco de um jogador. Entrada: atualizações competitivas e partidas recentes, da mais nova pra mais velha. */
export function computeSignals(
  input: { accountLevel: number | null; updates: CompetitiveUpdate[]; recent: RecentGame[] },
  tierName: (tier: number) => string,
): { flags: Flag[]; wins: number; losses: number } {
  const flags: Flag[] = [];
  const { updates, recent } = input;

  // Troll ou feeder: uma partida recente muito ruim, ou saiu no meio.
  for (const [i, g] of recent.entries()) {
    const when = i === 0 ? "última partida" : `partida de ${i + 1} jogos atrás`;
    const kd = g.deaths ? g.kills / g.deaths : g.kills;
    if (g.totalRounds && g.roundsPlayed < g.totalRounds * LIMITS.leftRoundsRatio) {
      flags.push({ severity: "danger", text: `${when}: jogou só ${g.roundsPlayed} de ${g.totalRounds} rounds` });
      break;
    }
    if (g.acs < LIMITS.trollAcs || (g.deaths >= LIMITS.trollMinDeaths && kd < LIMITS.trollKd)) {
      flags.push({ severity: "danger", text: `${when} ${g.kills}/${g.deaths}/${g.assists}, ACS ${g.acs}` });
      break;
    }
  }

  if (updates.some((u) => u.AFKPenalty)) flags.push({ severity: "danger", text: "levou penalidade de AFK recente" });

  // Mudança de elo: quantas partidas desde a última troca de tier.
  const change = updates.findIndex((u) => u.TierBeforeUpdate > 0 && u.TierAfterUpdate !== u.TierBeforeUpdate);
  if (change !== -1 && change < LIMITS.fewGamesInTier) {
    const u = updates[change]!;
    const up = u.TierAfterUpdate > u.TierBeforeUpdate;
    const when = change === 0 ? "na última partida" : `há ${change + 1} partidas`;
    flags.push({ severity: "warn", text: `${up ? "subiu" : "caiu"} pra ${tierName(u.TierAfterUpdate)} ${when}, ${plural(change, "jogo", "jogos")} no elo` });
  }

  // Vitórias e derrotas pelo sinal do RR ganho. Empate (0) não conta.
  const results = updates.map((u) => Math.sign(u.RankedRatingEarned)).filter((s) => s !== 0);
  const wins = results.filter((s) => s > 0).length;
  const losses = results.length - wins;

  let streak = 0;
  while (streak < results.length && results[streak] === results[0]) streak++;
  if (results.length && streak >= LIMITS.streak) {
    flags.push(results[0]! < 0 ? { severity: "warn", text: `${streak} derrotas seguidas` } : { severity: "info", text: `${streak} vitórias seguidas` });
  }

  const games = wins + losses;
  if (
    input.accountLevel !== null &&
    input.accountLevel < LIMITS.smurfMaxLevel &&
    games >= LIMITS.smurfMinGames &&
    wins / games > LIMITS.smurfMinWinRate
  ) {
    flags.push({ severity: "warn", text: `possível smurf: nível ${input.accountLevel}, ${wins}V/${losses}D` });
  }

  if (!updates.length) flags.push({ severity: "info", text: "sem partidas competitivas recentes" });
  return { flags, wins, losses };
}

function marker(report: PlayerReport): string {
  if (report.hidden) return "[?] ";
  if (report.error) return "[?] ";
  if (report.flags.some((f) => f.severity === "danger")) return "[!!]";
  if (report.flags.some((f) => f.severity === "warn")) return "[!] ";
  return "[ok]";
}

export function formatMatch(map: string, queue: string, players: PlayerReport[]): string {
  const lines = [`Partida encontrada: ${map} (${queue})`];
  for (const p of players) {
    if (p.hidden) {
      lines.push(`${marker(p)} Jogador oculto · modo anônimo, sem análise`);
      continue;
    }
    const tier = p.rr === null ? p.tier : `${p.tier} (${p.rr} RR)`;
    const record = p.wins + p.losses ? ` · ${p.wins}V/${p.losses}D` : "";
    const details = p.error ? [p.error] : p.flags.map((f) => f.text);
    lines.push(`${marker(p)} ${p.name} · ${tier}${record}${details.length ? ` · ${details.join("; ")}` : " · estável"}`);
  }
  return lines.join("\n");
}

type SlimMatch = { totalRounds: number; players: { subject: string; stats: MatchDetails["players"][number]["stats"] }[] };

function slimMatch(m: MatchDetails): SlimMatch {
  const totalRounds = m.roundResults?.length ?? Math.max(0, ...(m.teams ?? []).map((t) => t.roundsPlayed));
  return { totalRounds, players: m.players.map((p) => ({ subject: p.subject, stats: p.stats })) };
}

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]!);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

/** Analisa os aliados na seleção de agentes. Jogador em modo anônimo nunca é consultado. */
export async function analyzePregame(deps: { api: RiotApi; db: Db; content: Content }, matchId?: string): Promise<MatchReport> {
  const { api, db, content } = deps;
  const id = matchId ?? (await api.pregamePlayer()).MatchID;
  const match = await api.pregameMatch(id);
  const ally = match.AllyTeam ?? match.Teams.find((t) => t.Players.some((p) => p.Subject === api.puuid));
  const others = (ally?.Players ?? []).filter((p) => p.Subject !== api.puuid);

  const visible = others.filter((p) => !p.PlayerIdentity?.Incognito);
  const names = new Map((visible.length ? await api.names(visible.map((p) => p.Subject)) : []).map((n) => [n.Subject, `${n.GameName}#${n.TagLine}`]));
  const [tiers, maps] = await Promise.all([content.tiers(), content.maps()]);
  const tierName = (t: number) => tiers.get(t)?.name ?? (t ? `Tier ${t}` : "Sem elo");

  const report = async (p: PregamePlayer): Promise<PlayerReport> => {
    if (p.PlayerIdentity?.Incognito) return { hidden: true };
    const name = names.get(p.Subject) ?? "Jogador";
    try {
      const { Matches: updates } = await cached(db, `cu:${p.Subject}`, 5 * 60_000, () => api.competitiveUpdates(p.Subject, LIMITS.updatesWindow));
      const recent: RecentGame[] = [];
      for (const u of updates.slice(0, LIMITS.recentMatches)) {
        const m = await cached(db, `md:${u.MatchID}`, null, async () => slimMatch(await api.matchDetails(u.MatchID)));
        const s = m.players.find((x) => x.subject === p.Subject)?.stats;
        if (!s || !s.roundsPlayed) continue;
        recent.push({ kills: s.kills, deaths: s.deaths, assists: s.assists, acs: Math.round(s.score / s.roundsPlayed), roundsPlayed: s.roundsPlayed, totalRounds: m.totalRounds });
      }
      const level = p.PlayerIdentity && !p.PlayerIdentity.HideAccountLevel ? p.PlayerIdentity.AccountLevel : null;
      const { flags, wins, losses } = computeSignals({ accountLevel: level, updates, recent }, tierName);
      const tier = p.CompetitiveTier || updates[0]?.TierAfterUpdate || 0;
      return { hidden: false, name, tier: tierName(tier), tierId: tier, rr: updates[0]?.RankedRatingAfterUpdate ?? null, wins, losses, flags };
    } catch (error) {
      return { hidden: false, name, tier: tierName(p.CompetitiveTier), tierId: p.CompetitiveTier, rr: null, wins: 0, losses: 0, flags: [], error: `erro ao buscar histórico (${(error as Error).message})` };
    }
  };

  const players = await mapLimit(others, 2, report);
  const map = maps.get(match.MapID)?.name ?? match.MapID.split("/").at(-1) ?? "?";
  const queue = QUEUES[match.QueueID] ?? match.QueueID;
  return { matchId: id, map, queue, players, text: formatMatch(map, queue, players), mapUrl: match.MapID, analyzedAt: Date.now() };
}
