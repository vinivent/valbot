import type { Session } from "./auth.ts";

// Base64 fixo da doc da comunidade (techchrism/valorant-api-docs): PC, Windows 10.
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

export type MatchDetails = {
  matchInfo: { matchId: string; queueID: string; gameStartMillis: number };
  players: {
    subject: string;
    teamId: string;
    stats: { score: number; roundsPlayed: number; kills: number; deaths: number; assists: number } | null;
  }[];
  teams: { teamId: string; won: boolean; roundsPlayed: number }[] | null;
  roundResults: unknown[] | null;
};

export type NameEntry = { Subject: string; GameName: string; TagLine: string };

export type Loadout = {
  Guns: { ID: string; SkinID: string; SkinLevelID: string; ChromaID: string }[];
  Identity: { PlayerCardID: string; PlayerTitleID: string; AccountLevel: number; HideAccountLevel: boolean };
};

/** Tipos de item da loja (ItemTypeID). */
export const ITEM_TYPES = { skinLevel: "e7c63390-eda7-46e0-bb7a-a6abdacd2433", skinChroma: "3ad1b2b2-acdb-4524-852f-954a76ddae0a" };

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
    return (await res.json()) as T;
  }

  return {
    puuid,
    async storefront(): Promise<Storefront> {
      try {
        return await call<Storefront>("POST", `${pd}/store/v3/storefront/${puuid}`, {});
      } catch (error) {
        // Rota antiga, caso a Riot volte atrás.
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
    /** Itens que a conta tem, de um tipo (skins, chromas...). */
    entitlements: (itemType: string) =>
      call<{ Entitlements: { TypeID: string; ItemID: string }[] | null }>("GET", `${pd}/store/v1/entitlements/${puuid}/${itemType}`),
    /** Preço de tudo que a loja vende. */
    offers: () => call<{ Offers: Offer[] }>("GET", `${pd}/store/v1/offers/`),
  };
}

export type RiotApi = ReturnType<typeof createRiotApi>;
