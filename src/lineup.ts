import type { Agent, MapInfo } from "./content.ts";
import { NO_SHOTS, type Rates, type Result, rates, type Shots, shotsBySubject } from "./history.ts";
import { isRoundBased, queueLabel } from "./queues.ts";
import type { MatchDetails } from "./riot/api.ts";

export type Mode = "rounds" | "teams" | "solo";
export type RoundEnd = "elimination" | "detonate" | "defuse" | "time" | "surrender" | "other";
export type Side = "attack" | "defense";
export type Account = { name: string; tag: string };
export type Badge = { tier: number; name: string; icon: string | null; color: string | null };

export type BoardPlayer = Shots & {
  puuid: string;
  party: string | null;
  team: string;
  agent: string | null;
  tier: number;
  kills: number;
  deaths: number;
  assists: number;
  score: number;
  rounds: number;
};
export type BoardTeam = { id: string; won: boolean; rounds: number; points: number; mvp: string | null };
export type BoardRound = { winner: string; end: RoundEnd; winnerSide: Side | null };
export type Board = {
  id: string;
  mapUrl: string;
  queueId: string;
  seasonId: string | null;
  mode: Mode;
  startedAt: number;
  lengthMs: number;
  completed: boolean;
  mvp: string | null;
  teams: BoardTeam[];
  players: BoardPlayer[];
  rounds: BoardRound[];
};

export type ScoreRow = Rates & {
  key: string;
  puuid: string | null;
  account: Account | null;
  viewer: boolean;
  owner: boolean;
  party: boolean;
  agent: { name: string; icon: string | null } | null;
  rank: Badge | null;
  kills: number;
  deaths: number;
  assists: number;
  mvp: "match" | "team" | null;
};
export type TeamView = { mine: boolean; won: boolean | null; score: number | null; players: ScoreRow[] };
export type RoundView = { winner: number; end: RoundEnd; side: Side | null };
export type MatchDetail = {
  id: string;
  queue: string;
  mode: Mode;
  map: { name: string; image: string | null; splash: string | null };
  startedAt: number;
  lengthMs: number;
  completed: boolean;
  result: Result | null;
  score: [number, number] | null;
  placement: { position: number; of: number } | null;
  teams: TeamView[];
  rounds: RoundView[] | null;
};

export type ViewContext = {
  viewer: string | null;
  owner: string;
  visible: ReadonlySet<string>;
  names: ReadonlyMap<string, Account>;
  agents: ReadonlyMap<string, Agent>;
  map: MapInfo | undefined;
  rank: (tier: number) => Badge | null;
};

const ENDS: Record<string, RoundEnd> = {
  Elimination: "elimination",
  Eliminated: "elimination",
  Detonate: "detonate",
  "Bomb detonated": "detonate",
  Defuse: "defuse",
  "Bomb defused": "defuse",
  "Round timer expired": "time",
  Surrendered: "surrender",
};
const SIDES: Record<string, Side> = { Attacker: "attack", Defender: "defense" };
const OTHER_SIDE: Record<Side, Side> = { attack: "defense", defense: "attack" };

export const roundEnd = (code: string | undefined, text: string | undefined): RoundEnd => ENDS[code ?? ""] ?? ENDS[text ?? ""] ?? "other";

function modeOf(queueId: string, gameMode: string, teams: number): Mode {
  if (teams > 2) return "solo";
  const roundBased = queueId ? isRoundBased(queueId) : /bomb/i.test(gameMode);
  return roundBased ? "rounds" : "teams";
}

export function boardOf(details: MatchDetails): Board {
  const info = details.matchInfo;
  const shots = shotsBySubject(details);
  const teams = (details.teams ?? []).map((t) => ({ id: t.teamId, won: t.won, rounds: t.roundsWon, points: t.numPoints, mvp: t.mvp || null }));
  const mode = modeOf(info.queueID, info.gameMode ?? "", teams.length);
  return {
    id: info.matchId,
    mapUrl: info.mapId,
    queueId: info.queueID,
    seasonId: info.seasonId || null,
    mode,
    startedAt: info.gameStartMillis,
    lengthMs: info.gameLengthMillis ?? 0,
    completed: info.isCompleted,
    mvp: details.matchMvp || null,
    teams,
    players: details.players
      .filter((p) => !p.isObserver)
      .map((p) => ({
        puuid: p.subject,
        party: p.partyId || null,
        team: p.teamId,
        agent: p.characterId?.toLowerCase() || null,
        tier: p.competitiveTier || 0,
        kills: p.stats?.kills ?? 0,
        deaths: p.stats?.deaths ?? 0,
        assists: p.stats?.assists ?? 0,
        score: p.stats?.score ?? 0,
        rounds: p.stats?.roundsPlayed ?? 0,
        ...(shots.get(p.subject) ?? NO_SHOTS),
      })),
    rounds:
      mode === "rounds"
        ? (details.roundResults ?? []).flatMap((r) =>
            r.winningTeam ? [{ winner: r.winningTeam, end: roundEnd(r.roundResultCode, r.roundResult), winnerSide: SIDES[r.winningTeamRole ?? ""] ?? null }] : [],
          )
        : [],
  };
}

export function revealed(board: Board, viewer: string | null, owner: string, friends: ReadonlySet<string>): Set<string> {
  const anchors = new Set([viewer, owner].filter((p): p is string => p !== null));
  const parties = new Set(board.players.flatMap((p) => (anchors.has(p.puuid) && p.party ? [p.party] : [])));
  return new Set(
    board.players.filter((p) => anchors.has(p.puuid) || (p.party !== null && parties.has(p.party)) || friends.has(p.puuid)).map((p) => p.puuid),
  );
}

function resultOf(teams: BoardTeam[], mine: string): Result {
  if (teams.find((t) => t.id === mine)?.won) return "win";
  return teams.some((t) => t.id !== mine && t.won) ? "loss" : "draw";
}

export function matchDetail(board: Board, ctx: ViewContext): MatchDetail {
  const roundBased = board.mode === "rounds";
  const solo = board.mode === "solo";
  const me = ctx.viewer ? board.players.find((p) => p.puuid === ctx.viewer) : undefined;
  const teamOf = new Map(board.teams.map((t) => [t.id, t]));

  const rows = board.players.map((p, index) => {
    const shown = ctx.visible.has(p.puuid);
    const agent = p.agent ? ctx.agents.get(p.agent) : undefined;
    const row: ScoreRow = {
      key: `p${index}`,
      puuid: shown ? p.puuid : null,
      account: shown ? (ctx.names.get(p.puuid) ?? null) : null,
      viewer: p === me,
      owner: p.puuid === ctx.owner,
      party: !!me?.party && p !== me && p.party === me.party,
      agent: agent ? { name: agent.name, icon: agent.icon } : null,
      rank: ctx.rank(p.tier),
      kills: p.kills,
      deaths: p.deaths,
      assists: p.assists,
      ...rates(p, roundBased),
      mvp: board.mvp === p.puuid ? "match" : !solo && teamOf.get(p.team)?.mvp === p.puuid ? "team" : null,
    };
    return { team: p.team, row };
  });
  const ranked = (list: typeof rows) =>
    list
      .map((r) => r.row)
      .sort((a, b) => (roundBased ? (b.acs ?? 0) - (a.acs ?? 0) : 0) || b.kills - a.kills || a.deaths - b.deaths);

  const ordered = [...board.teams].sort((a, b) => Number(b.id === me?.team) - Number(a.id === me?.team));
  const teams: TeamView[] = solo
    ? [{ mine: true, won: null, score: null, players: ranked(rows) }]
    : ordered.map((t) => ({
        mine: t.id === me?.team,
        won: t.won,
        score: roundBased ? t.rounds : t.points,
        players: ranked(rows.filter((r) => r.team === t.id)),
      }));
  const scores = solo ? [] : teams.map((t) => t.score ?? 0);
  const reference = ordered[0]?.id;
  const sideOf = (r: BoardRound): Side | null => (r.winnerSide === null ? null : r.winner === reference ? r.winnerSide : OTHER_SIDE[r.winnerSide]);
  const position = solo && me ? teams[0]!.players.findIndex((r) => r.viewer) + 1 : 0;

  return {
    id: board.id,
    queue: queueLabel(board.queueId),
    mode: board.mode,
    map: { name: ctx.map?.name ?? "Mapa desconhecido", image: ctx.map?.icon ?? null, splash: ctx.map?.splash ?? null },
    startedAt: board.startedAt,
    lengthMs: board.lengthMs,
    completed: board.completed,
    result: me ? resultOf(board.teams, me.team) : null,
    score: scores.length === 2 && scores.some((n) => n > 0) ? [scores[0]!, scores[1]!] : null,
    placement: position ? { position, of: board.players.length } : null,
    teams,
    rounds: roundBased
      ? board.rounds.map((r) => ({ winner: ordered.findIndex((t) => t.id === r.winner), end: r.end, side: sideOf(r) }))
      : null,
  };
}
