import assert from "node:assert/strict";
import { test } from "node:test";
import type { Agent } from "../src/content.ts";
import { type Board, boardOf, matchDetail, revealed, roundEnd, type ViewContext } from "../src/lineup.ts";
import type { MatchDetails, MatchPlayer } from "../src/riot/api.ts";

const player = (subject: string, teamId: string, partyId: string, score: number, kills: number, extra: Partial<MatchPlayer> = {}): MatchPlayer => ({
  subject,
  teamId,
  partyId,
  characterId: `AGENT-${subject}`,
  competitiveTier: 20,
  playerCard: "",
  playerTitle: "",
  accountLevel: 10,
  stats: { score, roundsPlayed: 4, kills, deaths: 2, assists: 1 },
  ...extra,
});

const round = (winningTeam: string, winningTeamRole: string, roundResultCode: string, roundResult = "") => ({
  winningTeam,
  winningTeamRole,
  roundResultCode,
  roundResult,
  playerStats: [{ subject: "me", damage: [{ legshots: 0, bodyshots: 3, headshots: 1, damage: 100 }] }],
});

const competitive: MatchDetails = {
  matchInfo: { matchId: "m1", mapId: "/Game/Maps/Ascent/Ascent", queueID: "competitive", gameMode: "/Game/GameModes/Bomb/BombGameMode.BombGameMode_C", seasonId: "s1", gameStartMillis: 1, gameLengthMillis: 60_000, isCompleted: true },
  players: [
    player("me", "Red", "pa", 800, 8),
    player("duo", "Red", "pa", 1000, 10),
    player("solo", "Red", "pb", 400, 4),
    player("enemy", "Blue", "pc", 1200, 12),
    player("friend", "Blue", "pd", 600, 6),
    player("caster", "Neutral", "pe", 0, 0, { isObserver: true }),
  ],
  teams: [
    { teamId: "Blue", won: false, roundsPlayed: 4, roundsWon: 1, numPoints: 1, mvp: "enemy" },
    { teamId: "Red", won: true, roundsPlayed: 4, roundsWon: 3, numPoints: 3, mvp: "duo" },
  ],
  roundResults: [
    round("Red", "Attacker", "Elimination"),
    round("Blue", "Defender", "Defuse"),
    round("Red", "Defender", "Detonate"),
    round("Red", "Defender", "", "Round timer expired"),
  ],
  matchMvp: "duo",
};

const agents = new Map<string, Agent>(["me", "duo", "solo", "enemy", "friend"].map((s) => [`agent-${s}`, { uuid: `agent-${s}`, name: `Agente ${s}`, icon: null, role: null }]));
const context = (board: Board, viewer: string | null, friends: string[] = []): ViewContext => {
  const visible = revealed(board, viewer, "me", new Set(friends));
  return {
    viewer,
    owner: "me",
    visible,
    names: new Map([...visible].map((p) => [p, { name: p.toUpperCase(), tag: "BR1" }])),
    agents,
    map: { name: "Ascent", splash: "splash.png", icon: "list.png" },
    rank: (tier) => (tier ? { tier, name: `Elo ${tier}`, icon: null, color: null } : null),
  };
};

test("placar: lê modo, rounds e como cada round acabou", () => {
  const board = boardOf(competitive);
  assert.equal(board.mode, "rounds");
  assert.equal(board.players.length, 5);
  assert.deepEqual(
    board.rounds.map((r) => r.end),
    ["elimination", "defuse", "detonate", "time"],
  );
  assert.equal(roundEnd("Surrendered", ""), "surrender");
  assert.equal(roundEnd("", "Bomb detonated"), "detonate");
  assert.equal(roundEnd("", "algo novo"), "other");
  const custom = boardOf({ ...competitive, matchInfo: { ...competitive.matchInfo, queueID: "" } });
  assert.equal(custom.mode, "rounds");
  const tdm = boardOf({ ...competitive, matchInfo: { ...competitive.matchInfo, queueID: "hurm", gameMode: "/Game/GameModes/HURM/HURMGameMode" } });
  assert.equal(tdm.mode, "teams");
  assert.deepEqual(tdm.rounds, []);
});

test("placar: só mostra nome de quem é você, do grupo ou amigo", () => {
  const board = boardOf(competitive);
  assert.deepEqual([...revealed(board, "me", "me", new Set())].sort(), ["duo", "me"]);
  assert.deepEqual([...revealed(board, "me", "me", new Set(["friend", "desconhecido"]))].sort(), ["duo", "friend", "me"]);
  assert.deepEqual([...revealed(board, "enemy", "me", new Set())].sort(), ["duo", "enemy", "me"]);
  assert.deepEqual([...revealed(board, null, "ninguém", new Set())], []);

  const view = matchDetail(board, context(board, "me"));
  const rows = view.teams.flatMap((t) => t.players);
  const hidden = rows.filter((r) => r.account === null);
  assert.deepEqual(hidden.map((r) => r.agent?.name).sort(), ["Agente enemy", "Agente friend", "Agente solo"]);
  assert.ok(hidden.every((r) => r.puuid === null));
  const json = JSON.stringify(view);
  for (const stranger of ["solo", "enemy", "friend"]) assert.ok(!json.includes(`"${stranger}"`), stranger);
});

test("placar: time de quem abriu primeiro, ordenado por ACS, com rounds do ponto de vista dele", () => {
  const board = boardOf(competitive);
  const view = matchDetail(board, context(board, "me"));
  assert.equal(view.result, "win");
  assert.deepEqual(view.score, [3, 1]);
  assert.deepEqual(view.map, { name: "Ascent", image: "list.png", splash: "splash.png" });
  const [mine, theirs] = view.teams;
  assert.equal(mine?.mine, true);
  assert.equal(theirs?.won, false);
  assert.deepEqual(
    mine?.players.map((p) => [p.account?.name ?? null, p.acs, p.viewer, p.party, p.mvp]),
    [
      ["DUO", 250, false, true, "match"],
      ["ME", 200, true, false, null],
      [null, 100, false, false, null],
    ],
  );
  assert.equal(theirs?.players[0]?.mvp, "team");
  const me = mine?.players[1];
  assert.equal(me?.adr, 100);
  assert.equal(me?.hs, 25);
  assert.deepEqual(me?.rank, { tier: 20, name: "Elo 20", icon: null, color: null });
  assert.deepEqual(
    view.rounds?.map((r) => [r.winner, r.side, r.end]),
    [
      [0, "attack", "elimination"],
      [1, "attack", "defuse"],
      [0, "defense", "detonate"],
      [0, "defense", "time"],
    ],
  );

  const theirView = matchDetail(board, context(board, "enemy"));
  assert.equal(theirView.result, "loss");
  assert.deepEqual(theirView.score, [1, 3]);
  assert.equal(theirView.teams[0]?.players[0]?.viewer, true);
  assert.equal(theirView.rounds?.[0]?.winner, 1);
  assert.equal(theirView.rounds?.[0]?.side, "defense");
});

test("placar: mata-mata vira classificação sem stats de round", () => {
  const dm: MatchDetails = {
    matchInfo: { matchId: "m2", mapId: "/Game/Maps/Infinity/Infinity", queueID: "deathmatch", gameStartMillis: 1, gameLengthMillis: 1, isCompleted: true },
    players: ["a", "me", "b"].map((s, i) => player(s, s, `party-${s}`, 0, [40, 31, 12][i]!)),
    teams: [
      { teamId: "a", won: true, roundsPlayed: 1, roundsWon: 1, numPoints: 40, mvp: "a" },
      { teamId: "me", won: false, roundsPlayed: 1, roundsWon: 0, numPoints: 31, mvp: "me" },
      { teamId: "b", won: false, roundsPlayed: 1, roundsWon: 0, numPoints: 12, mvp: "b" },
    ],
    roundResults: [round("a", "FreeForAll", "Elimination")],
    matchMvp: "a",
  };
  const board = boardOf(dm);
  assert.equal(board.mode, "solo");
  const view = matchDetail(board, context(board, "me"));
  assert.equal(view.result, "loss");
  assert.equal(view.score, null);
  assert.equal(view.rounds, null);
  assert.deepEqual(view.placement, { position: 2, of: 3 });
  assert.equal(view.teams.length, 1);
  const rows = view.teams[0]!.players;
  assert.deepEqual(
    rows.map((r) => [r.kills, r.acs, r.adr, r.hs, r.mvp]),
    [
      [40, null, null, null, "match"],
      [31, null, null, null, null],
      [12, null, null, null, null],
    ],
  );
  assert.deepEqual(
    rows.map((r) => r.account?.name ?? null),
    [null, "ME", null],
  );
});
