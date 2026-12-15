import { mapLimit, settle } from "./async.ts";
import type { Content } from "./content.ts";
import { cached, type Db } from "./db.ts";
import { lineFor, type Result, summarizeMatch } from "./history.ts";
import type { Standing } from "./profile.ts";
import { queueLabel } from "./queues.ts";
import type { CompetitiveUpdate, CoreGamePlayer, PregamePlayer, RiotApi } from "./riot/api.ts";

export const LIMITS = {
  updatesWindow: 15,
  recentMatches: 3,
  lastGames: 5,
  trollAcs: 100,
  trollKd: 0.4,
  trollMinDeaths: 8,
  leftRoundsRatio: 0.7,
  fewGamesInTier: 5,
  smurfMaxLevel: 40,
  smurfMinWinRate: 0.65,
  smurfMinGames: 5,
  streak: 4,
};

export type Severity = "info" | "warn" | "danger";
export type Flag = { severity: Severity; text: string };
export type RecentGame = { kills: number; deaths: number; assists: number; acs: number; roundsPlayed: number; totalRounds: number };
export type GameResult = { result: Result; rr: number | null; kills: number; deaths: number; assists: number };
export type PeakView = { name: string; icon: string | null; act: string | null };

export type PlayerReport =
  | { hidden: true; agentId?: string | null }
  | {
      hidden: false;
      puuid?: string;
      agentId?: string | null;
      level?: number | null;
      name: string;
      tier: string;
      tierId?: number;
      rr: number | null;
      wins: number;
      losses: number;
      last?: GameResult[];
      peak?: PeakView | null;
      flags: Flag[];
      error?: string;
    };

export type MatchReport = {
  matchId: string;
  map: string;
  queue: string;
  players: PlayerReport[];
  enemies?: PlayerReport[];
  text: string;
  mapUrl?: string;
  analyzedAt?: number;
};

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function computeSignals(
  input: { accountLevel: number | null; updates: CompetitiveUpdate[]; recent: RecentGame[] },
  tierName: (tier: number) => string,
): { flags: Flag[]; wins: number; losses: number } {
  const flags: Flag[] = [];
  const { updates, recent } = input;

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

  const change = updates.findIndex((u) => u.TierBeforeUpdate > 0 && u.TierAfterUpdate !== u.TierBeforeUpdate);
  if (change !== -1 && change < LIMITS.fewGamesInTier) {
    const u = updates[change]!;
    const up = u.TierAfterUpdate > u.TierBeforeUpdate;
    const when = change === 0 ? "na última partida" : `há ${change + 1} partidas`;
    flags.push({ severity: "warn", text: `${up ? "subiu" : "caiu"} pra ${tierName(u.TierAfterUpdate)} ${when}, ${plural(change, "jogo", "jogos")} no elo` });
  }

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

export function lastRecord(last: GameResult[]): string {
  const count = (r: Result) => last.filter((g) => g.result === r).length;
  const draws = count("draw");
  return `${count("win")}V/${count("loss")}D${draws ? `/${draws}E` : ""}`;
}

function formatPlayer(p: PlayerReport): string {
  if (p.hidden) return `${marker(p)} Jogador oculto · modo anônimo, sem análise`;
  const peak = p.peak && p.peak.name !== p.tier ? `, pico ${p.peak.name}` : "";
  const tier = (p.rr === null ? p.tier : `${p.tier} (${p.rr} RR)`) + peak;
  const record = p.last?.length ? ` · ${lastRecord(p.last)} nas últimas ${p.last.length}` : p.wins + p.losses ? ` · ${p.wins}V/${p.losses}D` : "";
  const details = p.error ? [p.error] : p.flags.map((f) => f.text);
  return `${marker(p)} ${p.name} · ${tier}${record}${details.length ? ` · ${details.join("; ")}` : " · estável"}`;
}

export function formatMatch(map: string, queue: string, players: PlayerReport[], enemies?: PlayerReport[]): string {
  const lines = [`Partida encontrada: ${map} (${queue})`, ...players.map(formatPlayer)];
  if (enemies?.length) lines.push("", "Time inimigo:", ...enemies.map(formatPlayer));
  return lines.join("\n");
}

export const competitiveHistory = (db: Db, api: RiotApi, puuid: string) => cached(db, `cu:${puuid}`, 5 * 60_000, () => api.competitiveUpdates(puuid, LIMITS.updatesWindow));

type Deps = { api: RiotApi; db: Db; content: Content; standing?: (puuid: string) => Promise<Standing | null> };
type Seat = Pick<PregamePlayer, "Subject" | "CharacterID" | "CompetitiveTier" | "PlayerIdentity">;

const agentOf = (p: Seat) => p.CharacterID?.toLowerCase() || null;

const mapName = (maps: Map<string, { name: string }>, mapId: string) => maps.get(mapId)?.name ?? mapId.split("/").at(-1) ?? "?";

async function analyzeSeats(deps: Deps, seats: Seat[]): Promise<PlayerReport[]> {
  const { api, db, content } = deps;
  const visible = seats.filter((p) => !p.PlayerIdentity?.Incognito);
  const names = new Map((visible.length ? await api.names(visible.map((p) => p.Subject)) : []).map((n) => [n.Subject, `${n.GameName}#${n.TagLine}`]));
  const tiers = await content.tiers();
  const tierName = (t: number) => tiers.get(t)?.name ?? (t ? `Tier ${t}` : "Sem elo");

  const report = async (p: Seat): Promise<PlayerReport> => {
    if (p.PlayerIdentity?.Incognito) return { hidden: true, agentId: agentOf(p) };
    const name = names.get(p.Subject) ?? "Jogador";
    const level = p.PlayerIdentity && !p.PlayerIdentity.HideAccountLevel ? p.PlayerIdentity.AccountLevel : null;
    try {
      const [{ Matches: updates }, standing] = await Promise.all([
        competitiveHistory(db, api, p.Subject),
        deps.standing ? deps.standing(p.Subject) : null,
      ]);
      const games = await mapLimit(updates.slice(0, LIMITS.lastGames), 2, async (u) => {
        const summary = await settle(cached(db, `summary:v1:${u.MatchID}`, null, async () => summarizeMatch(await api.matchDetails(u.MatchID))), "partida");
        const line = summary && lineFor(summary, p.Subject);
        return line ? { line, rr: u.RankedRatingEarned ?? null, totalRounds: summary.teams.reduce((n, t) => n + t.rounds, 0) } : null;
      });
      const recent: RecentGame[] = games
        .slice(0, LIMITS.recentMatches)
        .flatMap((g) => (g && g.line.rounds ? [{ kills: g.line.kills, deaths: g.line.deaths, assists: g.line.assists, acs: Math.round(g.line.score / g.line.rounds), roundsPlayed: g.line.rounds, totalRounds: g.totalRounds }] : []));
      const last: GameResult[] = games.flatMap((g) => (g ? [{ result: g.line.result, rr: g.rr, kills: g.line.kills, deaths: g.line.deaths, assists: g.line.assists }] : []));
      const peak = standing?.peak ? { name: standing.peak.name, icon: standing.peak.icon, act: standing.peak.act } : null;
      const { flags, wins, losses } = computeSignals({ accountLevel: level, updates, recent }, tierName);
      const tier = p.CompetitiveTier || updates[0]?.TierAfterUpdate || 0;
      return { hidden: false, puuid: p.Subject, agentId: agentOf(p), level, name, tier: tierName(tier), tierId: tier, rr: updates[0]?.RankedRatingAfterUpdate ?? null, wins, losses, last, peak, flags };
    } catch (error) {
      return { hidden: false, puuid: p.Subject, agentId: agentOf(p), level, name, tier: tierName(p.CompetitiveTier), tierId: p.CompetitiveTier, rr: null, wins: 0, losses: 0, flags: [], error: `erro ao buscar histórico (${(error as Error).message})` };
    }
  };

  return mapLimit(seats, 2, report);
}

export async function analyzePregame(deps: Deps, matchId?: string): Promise<MatchReport> {
  const { api, content } = deps;
  const id = matchId ?? (await api.pregamePlayer()).MatchID;
  const match = await api.pregameMatch(id);
  const ally = match.AllyTeam ?? match.Teams.find((t) => t.Players.some((p) => p.Subject === api.puuid));
  const others = (ally?.Players ?? []).filter((p) => p.Subject !== api.puuid);
  const [players, maps] = await Promise.all([analyzeSeats(deps, others), content.maps()]);
  const map = mapName(maps, match.MapID);
  const queue = queueLabel(match.QueueID);
  return { matchId: id, map, queue, players, text: formatMatch(map, queue, players), mapUrl: match.MapID, analyzedAt: Date.now() };
}

const seatOf = (p: CoreGamePlayer): Seat => ({ Subject: p.Subject, CharacterID: p.CharacterID, CompetitiveTier: p.SeasonalBadgeInfo?.Rank ?? 0, PlayerIdentity: p.PlayerIdentity });

function withAgents(players: PlayerReport[], seats: Seat[]): PlayerReport[] {
  const bySubject = new Map(seats.map((s) => [s.Subject, agentOf(s)]));
  const hidden = seats.filter((s) => s.PlayerIdentity?.Incognito).map(agentOf);
  return players.map((p) => (p.hidden ? { ...p, agentId: hidden.shift() ?? p.agentId ?? null } : { ...p, agentId: (p.puuid && bySubject.get(p.puuid)) || p.agentId || null }));
}

export async function analyzeGame(deps: Deps, matchId: string, base: MatchReport | null): Promise<MatchReport | null> {
  const { api, content } = deps;
  const match = await api.coreGameMatch(matchId);
  const seats = match.Players.filter((p) => !p.IsCoach);
  const team = seats.find((p) => p.Subject === api.puuid)?.TeamID;
  if (!team || new Set(seats.map((p) => p.TeamID)).size !== 2) return null;
  const teammates = seats.filter((p) => p.TeamID === team && p.Subject !== api.puuid).map(seatOf);
  const allies = base ? [] : teammates;
  const rivals = seats.filter((p) => p.TeamID !== team).map(seatOf);
  const [reports, maps] = await Promise.all([analyzeSeats(deps, [...allies, ...rivals]), content.maps()]);
  const enemies = reports.slice(allies.length);
  if (base) return { ...base, players: withAgents(base.players, teammates), enemies, text: formatMatch(base.map, base.queue, base.players, enemies) };
  const players = reports.slice(0, allies.length);
  const map = mapName(maps, match.MapID);
  const queue = queueLabel(match.MatchmakingData?.QueueID ?? "");
  return { matchId: match.MatchID, map, queue, players, enemies, text: formatMatch(map, queue, players, enemies), mapUrl: match.MapID, analyzedAt: Date.now() };
}
