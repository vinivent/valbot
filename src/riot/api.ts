import type { Session } from "./auth.ts";

const CLIENT_PLATFORM =
  "ew0KCSJwbGF0Zm9ybVR5cGUiOiAiUEMiLA0KCSJwbGF0Zm9ybU9TIjogIldpbmRvd3MiLA0KCSJwbGF0Zm9ybU9TVmVyc2lvbiI6ICIxMC4wLjE5MDQyLjEuMjU2LjY0Yml0IiwNCgkicGxhdGZvcm1DaGlwc2V0IjogIlVua25vd24iDQp9";

export class RiotHttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export type Offer = {
  OfferID: string;
  Cost: Record<string, number>;
  Rewards?: { ItemTypeID: string; ItemID: string; Quantity: number }[];
};

export type BundleItem = {
  Item: { ItemTypeID: string; ItemID: string; Amount: number };
  BasePrice: number;
  DiscountedPrice: number;
  DiscountPercent: number;
};

export type FeaturedBundle = {
  ID: string;
  DataAssetID: string;
  CurrencyID: string;
  Items: BundleItem[];
  TotalBaseCost?: Record<string, number> | null;
  TotalDiscountedCost?: Record<string, number> | null;
  TotalDiscountPercent?: number;
  DurationRemainingInSeconds: number;
};

export type Storefront = {
  FeaturedBundle?: { Bundle?: FeaturedBundle; Bundles?: FeaturedBundle[]; BundleRemainingDurationInSeconds?: number };
  SkinsPanelLayout: {
    SingleItemOffers: string[];
    SingleItemStoreOffers?: Offer[];
    SingleItemOffersRemainingDurationInSeconds: number;
  };
  BonusStore?: {
    BonusStoreOffers: { BonusOfferID: string; Offer: Offer; DiscountPercent: number; DiscountCosts: Record<string, number> }[];
    BonusStoreRemainingDurationInSeconds: number;
  };
  AccessoryStore?: { AccessoryStoreOffers: { Offer: Offer; ContractID?: string }[]; AccessoryStoreRemainingDurationInSeconds: number };
};

export type PregamePlayer = {
  Subject: string;
  CharacterID: string;
  CompetitiveTier: number;
  PlayerIdentity?: { Subject: string; AccountLevel: number; Incognito: boolean; HideAccountLevel: boolean };
};

export type PregameTeam = { TeamID: string; Players: PregamePlayer[] };

export type PregameMatch = {
  ID: string;
  MapID: string;
  QueueID: string;
  IsRanked: boolean;
  Teams: PregameTeam[];
  AllyTeam: PregameTeam | null;
};

export type CoreGamePlayer = {
  Subject: string;
  TeamID: string;
  CharacterID: string;
  IsCoach?: boolean;
  SeasonalBadgeInfo?: { Rank: number } | null;
  PlayerIdentity?: { Subject: string; AccountLevel: number; Incognito: boolean; HideAccountLevel: boolean };
};

export type CoreGameMatch = {
  MatchID: string;
  MapID: string;
  Players: CoreGamePlayer[];
  MatchmakingData?: { QueueID: string; IsRanked: boolean } | null;
};

export type CompetitiveUpdate = {
  MatchID: string;
  MapID: string;
  MatchStartTime: number;
  TierBeforeUpdate: number;
  TierAfterUpdate: number;
  RankedRatingAfterUpdate: number;
  RankedRatingEarned: number;
  AFKPenalty: number;
};

export type MatchPlayer = {
  subject: string;
  teamId: string;
  partyId?: string;
  isObserver?: boolean;
  characterId: string;
  competitiveTier: number;
  playerCard: string;
  playerTitle: string;
  accountLevel: number;
  stats: { score: number; roundsPlayed: number; kills: number; deaths: number; assists: number } | null;
};

export type RoundDamage = { legshots: number; bodyshots: number; headshots: number; damage: number };

export type MatchRound = {
  roundNum?: number;
  roundResult?: string;
  roundResultCode?: string;
  winningTeam?: string;
  winningTeamRole?: string;
  playerStats:
    | {
        subject: string;
        damage: RoundDamage[] | null;
        kills?: { victim: string; finishingDamage?: { damageType: string; damageItem: string } | null }[] | null;
        economy?: { weapon?: string | null } | null;
      }[]
    | null;
};

export type MatchDetails = {
  matchInfo: {
    matchId: string;
    mapId: string;
    queueID: string;
    gameMode?: string;
    seasonId?: string;
    gameStartMillis: number;
    gameLengthMillis: number | null;
    isCompleted: boolean;
  };
  players: MatchPlayer[];
  teams: { teamId: string; won: boolean; roundsPlayed: number; roundsWon: number; numPoints: number; mvp?: string }[] | null;
  roundResults: MatchRound[] | null;
  matchMvp?: string;
};

export type SeasonalInfo = {
  SeasonID: string;
  NumberOfWins: number;
  NumberOfGames: number;
  Rank: number;
  CompetitiveTier: number;
  RankedRating: number;
  WinsByTier: Record<string, number> | null;
};

export type Mmr = {
  LatestCompetitiveUpdate: (CompetitiveUpdate & { SeasonID: string; QueueID: string }) | null;
  QueueSkills: Record<string, { SeasonalInfoBySeasonID: Record<string, SeasonalInfo> | null } | undefined> | null;
};

export type MatchHistory = { Total?: number; History: { MatchID: string; GameStartTime: number; QueueID: string }[] | null };

export type AccoladeRecord = { id: string; tempC: number; tempB: number };
export type Accolades = {
  tempS: Record<string, { tempA: Record<string, AccoladeRecord> | null }> | null;
  tempM: { id: string; tempG: number; tempP: Record<string, { tempA: Record<string, { id: string; tempV: number }> | null }> | null }[] | null;
};

export type Mastery = {
  Bonsais: { BonsaiID: string; Flourish: { ShortLevel?: number; LongLevel?: number; Points?: number } | null; TrackProgressList: { TrackLevel?: number }[] | null }[] | null;
};

export type PartyMember = {
  Subject: string;
  CompetitiveTier: number;
  IsOwner?: boolean;
  IsReady?: boolean;
  PlayerIdentity: { PlayerCardID: string; PlayerTitleID: string; AccountLevel: number; Incognito?: boolean; HideAccountLevel?: boolean } | null;
};

export type Party = {
  ID: string;
  State: string;
  Accessibility: string;
  MatchmakingData: { QueueID: string } | null;
  EligibleQueues: string[] | null;
  QueueEntryTime: string | null;
  Members: PartyMember[];
};

export type NameEntry = { Subject: string; GameName: string; TagLine: string };

export type Loadout = {
  Guns: { ID: string; SkinID: string; SkinLevelID: string; ChromaID: string }[];
  Identity: { PlayerCardID: string; PlayerTitleID: string; AccountLevel: number; HideAccountLevel: boolean };
};

export const ITEM_TYPES = {
  skinLevel: "e7c63390-eda7-46e0-bb7a-a6abdacd2433",
  skinChroma: "3ad1b2b2-acdb-4524-852f-954a76ddae0a",
  spray: "d5f120f8-ff8c-4aac-92ea-f2b5acbe9475",
  buddy: "dd3bf334-87f3-40bd-b043-682a57a8dc3a",
  card: "3f296c07-64c3-494c-923b-fe692a4fa1bd",
  title: "de7caa6b-adf7-4588-bbd1-143831e786c6",
  flex: "03a572de-4234-31ed-d344-ababa488f981",
};

export function createRiotApi(session: Session, clientVersion: string, region: string, shard: string) {
  const pd = `https://pd.${shard}.a.pvp.net`;
  const glz = `https://glz-${region}-1.${shard}.a.pvp.net`;
  const { puuid } = session;

  async function call<T>(method: string, url: string, body?: unknown): Promise<T> {
    const res = await fetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${session.accessToken}`,
        "X-Riot-Entitlements-JWT": session.entitlementsToken,
        "X-Riot-ClientPlatform": CLIENT_PLATFORM,
        "X-Riot-ClientVersion": clientVersion,
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) throw new RiotHttpError(res.status, `${method} ${new URL(url).pathname} → HTTP ${res.status}`);
    const text = await res.text();
    return (text ? JSON.parse(text) : null) as T;
  }

  return {
    puuid,
    async storefront(): Promise<Storefront> {
      try {
        return await call<Storefront>("POST", `${pd}/store/v3/storefront/${puuid}`, {});
      } catch (error) {
        if (error instanceof RiotHttpError && (error.status === 404 || error.status === 405)) {
          return call<Storefront>("GET", `${pd}/store/v2/storefront/${puuid}`);
        }
        throw error;
      }
    },
    pregamePlayer: () => call<{ MatchID: string }>("GET", `${glz}/pregame/v1/players/${puuid}`),
    pregameMatch: (matchId: string) => call<PregameMatch>("GET", `${glz}/pregame/v1/matches/${matchId}`),
    competitiveUpdates: (player: string, count: number) =>
      call<{ Matches: CompetitiveUpdate[] }>(
        "GET",
        `${pd}/mmr/v1/players/${player}/competitiveupdates?startIndex=0&endIndex=${count}&queue=competitive`,
      ),
    matchDetails: (matchId: string) => call<MatchDetails>("GET", `${pd}/match-details/v1/matches/${matchId}`),
    names: (puuids: string[]) => call<NameEntry[]>("PUT", `${pd}/name-service/v2/players`, puuids),
    wallet: () => call<{ Balances: Record<string, number> }>("GET", `${pd}/store/v1/wallet/${puuid}`),
    loadout: () => call<Loadout>("GET", `${pd}/personalization/v3/players/${puuid}/playerloadout`),
    accountXp: () => call<{ Progress: { Level: number; XP: number } }>("GET", `${pd}/account-xp/v1/players/${puuid}`),
    entitlements: (itemType: string) =>
      call<{ Entitlements: { TypeID: string; ItemID: string }[] | null }>("GET", `${pd}/store/v1/entitlements/${puuid}/${itemType}`),
    mmr: (player: string) => call<Mmr>("GET", `${pd}/mmr/v1/players/${player}`),
    matchHistory: (player: string, count: number, start = 0) =>
      call<MatchHistory>("GET", `${pd}/match-history/v1/history/${player}?startIndex=${start}&endIndex=${start + count}`),
    accolades: (player: string) => call<Accolades>("GET", `${pd}/accolades/v1/players/${player}`),
    mastery: (player: string) => call<Mastery>("GET", `${pd}/bloomline/v0/players/${player}`),
    currentParty: () => call<{ CurrentPartyID: string }>("GET", `${glz}/parties/v1/players/${puuid}`),
    party: (partyId: string) => call<Party>("GET", `${glz}/parties/v1/parties/${partyId}`),
    startMatchmaking: (partyId: string) => call<Party>("POST", `${glz}/parties/v1/parties/${partyId}/matchmaking/join`),
    stopMatchmaking: (partyId: string) => call<Party>("POST", `${glz}/parties/v1/parties/${partyId}/matchmaking/leave`),
    setQueue: (partyId: string, queueId: string) => call<Party>("POST", `${glz}/parties/v1/parties/${partyId}/queue`, { queueID: queueId }),
    coreGamePlayer: () => call<{ MatchID: string }>("GET", `${glz}/core-game/v1/players/${puuid}`),
    coreGameMatch: (matchId: string) => call<CoreGameMatch>("GET", `${glz}/core-game/v1/matches/${matchId}`),
  };
}

export type RiotApi = ReturnType<typeof createRiotApi>;
