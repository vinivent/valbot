import { mapLimit, settle, within } from "./async.ts";
import type { Content } from "./content.ts";
import { cached, type Db } from "./db.ts";
import { AppError } from "./errors.ts";
import type { Friends } from "./friends.ts";
import { type Account, type Board, boardOf, type MatchDetail, matchDetail, revealed } from "./lineup.ts";
import { badge, isUuid, type Profiles } from "./profile.ts";
import { createTierTranslator } from "./ranks.ts";
import { RiotHttpError, type RiotApi } from "./riot/api.ts";

type Deps = { db: Db; content: Content; api: () => Promise<RiotApi>; profiles: Profiles; friends: Friends };

const ROSTER_WAIT_MS = 4_000;

export function createScoreboard({ db, content, api, profiles, friends }: Deps) {
  async function boardFor(riot: RiotApi, id: string): Promise<Board> {
    try {
      return await cached(db, `board:v1:${id}`, null, async () => boardOf(await riot.matchDetails(id)));
    } catch (error) {
      if (error instanceof RiotHttpError && (error.status === 400 || error.status === 404)) throw new AppError("not_found", "Partida não encontrada.");
      throw error;
    }
  }

  async function namesOf(visible: Set<string>, roster: Map<string, Account> | null): Promise<Map<string, Account>> {
    const names = new Map([...(roster ?? [])].filter(([puuid]) => visible.has(puuid)));
    const missing = [...visible].filter((puuid) => !names.has(puuid));
    await mapLimit(missing, 3, async (puuid) => {
      const account = await profiles.name(puuid);
      if (account) names.set(puuid, account);
    });
    return names;
  }

  return {
    async match(id: string, player: string | null): Promise<MatchDetail> {
      if (!isUuid(id)) throw new AppError("invalid", "Partida inválida.");
      if (player !== null && !isUuid(player)) throw new AppError("invalid", "Jogador inválido.");
      const riot = await api();
      const wanted = (player ?? riot.puuid).toLowerCase();
      const [board, roster, maps, agents, tiers, acts] = await Promise.all([
        boardFor(riot, id.toLowerCase()),
        settle(within(friends.roster(), ROSTER_WAIT_MS), "partida"),
        content.maps(),
        content.agents(),
        content.tierTables(),
        content.acts(),
      ]);
      const viewer = board.players.some((p) => p.puuid === wanted) ? wanted : null;
      const visible = revealed(board, viewer, riot.puuid, new Set(roster?.keys()));
      const translate = createTierTranslator(tiers, acts);
      return matchDetail(board, {
        viewer,
        owner: riot.puuid,
        visible,
        names: await namesOf(visible, roster),
        agents,
        map: maps.get(board.mapUrl),
        rank: (tier) => {
          const found = translate(board.seasonId ?? "", tier);
          return found ? badge(found) : null;
        },
      });
    },
  };
}

export type Scoreboard = ReturnType<typeof createScoreboard>;
