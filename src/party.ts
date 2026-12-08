import { mapLimit } from "./async.ts";
import type { Content } from "./content.ts";
import { AppError } from "./errors.ts";
import type { CurrentRank, PeakRank, Profiles, RankBadge } from "./profile.ts";
import { queueLabel } from "./queues.ts";
import { type Party, RiotHttpError, type RiotApi } from "./riot/api.ts";
import { parseRiotTime } from "./riot/presence.ts";

export type Phase = "lobby" | "queue" | "pregame" | "ingame";
export type QueueOption = { id: string; label: string };
export type PartyMemberView = {
  puuid: string;
  name: string | null;
  tag: string | null;
  self: boolean;
  owner: boolean;
  ready: boolean;
  level: number | null;
  card: string | null;
  tier: RankBadge | null;
  rank: CurrentRank | null;
  peak: PeakRank | null;
};
export type PartyView =
  | { open: false }
  | {
      open: true;
      id: string;
      phase: Phase;
      queue: QueueOption | null;
      queues: QueueOption[];
      queueEnteredAt: number | null;
      leader: boolean;
      members: PartyMemberView[];
    };

type Deps = { api: () => Promise<RiotApi>; content: Content; profiles: Profiles };

const option = (id: string): QueueOption => ({ id, label: queueLabel(id) });

async function exists(request: Promise<unknown>): Promise<boolean> {
  try {
    await request;
    return true;
  } catch (error) {
    if (error instanceof RiotHttpError && error.status === 404) return false;
    throw error;
  }
}

export function createParty({ api, content, profiles }: Deps) {
  async function current(riot: RiotApi): Promise<Party | null> {
    try {
      return await riot.party((await riot.currentParty()).CurrentPartyID);
    } catch (error) {
      if (error instanceof RiotHttpError && error.status === 404) return null;
      throw error;
    }
  }

  async function phaseOf(riot: RiotApi, party: Party): Promise<Phase> {
    if (party.State === "MATCHMAKING") return "queue";
    const [pregame, ingame] = await Promise.all([exists(riot.pregamePlayer()), exists(riot.coreGamePlayer())]);
    if (ingame) return "ingame";
    if (pregame || party.State === "MATCHMADE_GAME_STARTING") return "pregame";
    return "lobby";
  }

  async function view(riot: RiotApi, party: Party): Promise<PartyView> {
    const [phase, tiers] = await Promise.all([phaseOf(riot, party), content.tiers()]);
    const members = await mapLimit(party.Members, 3, async (m): Promise<PartyMemberView> => {
      const [account, standing, card] = await Promise.all([
        profiles.name(m.Subject),
        profiles.standing(m.Subject),
        m.PlayerIdentity?.PlayerCardID ? content.playerCard(m.PlayerIdentity.PlayerCardID) : null,
      ]);
      const tier = tiers.get(m.CompetitiveTier);
      return {
        puuid: m.Subject,
        name: account?.name ?? null,
        tag: account?.tag ?? null,
        self: m.Subject === riot.puuid,
        owner: !!m.IsOwner,
        ready: !!m.IsReady,
        level: m.PlayerIdentity && !m.PlayerIdentity.HideAccountLevel ? m.PlayerIdentity.AccountLevel : null,
        card: card?.small ?? null,
        tier: tier && tier.tier > 0 ? { tier: tier.tier, name: tier.name, icon: tier.icon, color: tier.color } : null,
        rank: standing?.rank ?? null,
        peak: standing?.peak ?? null,
      };
    });
    const queueId = party.MatchmakingData?.QueueID;
    return {
      open: true,
      id: party.ID,
      phase,
      queue: queueId === undefined ? null : option(queueId),
      queues: (party.EligibleQueues ?? []).map(option),
      queueEnteredAt: phase === "queue" ? parseRiotTime(party.QueueEntryTime) : null,
      leader: party.Members.some((m) => m.Subject === riot.puuid && m.IsOwner),
      members: members.sort((a, b) => Number(b.self) - Number(a.self) || Number(b.owner) - Number(a.owner)),
    };
  }

  async function asLeader(): Promise<{ riot: RiotApi; party: Party }> {
    const riot = await api();
    const party = await current(riot);
    if (!party) throw new AppError("conflict", "O VALORANT não está aberto no seu PC.");
    if (!party.Members.some((m) => m.Subject === riot.puuid && m.IsOwner)) throw new AppError("forbidden", "Só o dono do grupo pode mexer na fila.");
    return { riot, party };
  }

  return {
    async state(): Promise<PartyView> {
      const riot = await api();
      const party = await current(riot);
      return party ? view(riot, party) : { open: false };
    },

    async startQueue(): Promise<PartyView> {
      const { riot, party } = await asLeader();
      if (party.State === "MATCHMAKING") return view(riot, party);
      if ((await phaseOf(riot, party)) !== "lobby") throw new AppError("conflict", "Você já está numa partida.");
      await riot.startMatchmaking(party.ID);
      return view(riot, (await current(riot)) ?? party);
    },

    async stopQueue(): Promise<PartyView> {
      const { riot, party } = await asLeader();
      if (party.State === "MATCHMAKING") await riot.stopMatchmaking(party.ID);
      return view(riot, (await current(riot)) ?? party);
    },

    async setQueue(queueId: string): Promise<PartyView> {
      const { riot, party } = await asLeader();
      if (!(party.EligibleQueues ?? []).includes(queueId)) throw new AppError("invalid", "Esse modo não está disponível pro seu grupo.");
      if (party.State === "MATCHMAKING") throw new AppError("conflict", "Saia da fila antes de trocar o modo.");
      await riot.setQueue(party.ID, queueId);
      return view(riot, (await current(riot)) ?? party);
    },
  };
}

export type PartyService = ReturnType<typeof createParty>;
