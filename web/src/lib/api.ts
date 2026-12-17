import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { navigate } from "./router";

export type Rarity = { uuid: string; name: string; color: string; icon: string; rank: number };
export type LoginState = { status: "idle" | "pending"; since: number; account?: string; error?: string };
export type Disconnected = { connected: false; login: LoginState };
export type AccountInfo = { puuid: string; name: string; tag: string; expiresAt: number | null };
export type Me = { owner: boolean; active: string | null; accounts: AccountInfo[]; loggedOut?: boolean };

export type LiveMatch = { puuid: string; account: string; state: string | null; matchId: string | null; analyzing: boolean; error: string | null; since: number };

export type Swatch = { name: string; hex: string; share: number };

export type SkinSummary = {
  uuid: string;
  name: string;
  localName: string | null;
  weapon: string | null;
  category: string | null;
  rarity: Rarity | null;
  icon: string | null;
};

export type CatalogSkin = SkinSummary & { palette: Swatch[] | null };
export type Catalog = { rarities: Rarity[]; skins: CatalogSkin[]; pending: number };

export type StoreItem = {
  skinUuid: string | null;
  name: string;
  weapon: string | null;
  rarity: Rarity | null;
  icon: string | null;
  price: number | null;
  favorite: boolean;
};
export type NightItem = StoreItem & { discountPercent: number; discountedPrice: number | null };
export type Bundle = {
  uuid: string;
  name: string;
  image: string | null;
  price: number | null;
  basePrice: number | null;
  discountPercent: number;
  endsInSeconds: number;
  skins: StoreItem[];
  otherItems: number;
};

export type Store = {
  connected: true;
  vpIcon: string;
  bundles: Bundle[];
  daily: StoreItem[];
  dailyResetsInSeconds: number;
  nightMarket: NightItem[] | null;
  nightMarketEndsInSeconds: number | null;
  kcIcon: string;
  accessories: AccessoryItem[] | null;
  accessoriesEndInSeconds: number | null;
};
export type AccessoryItem = {
  uuid: string;
  kind: "spray" | "buddy" | "card" | "title" | "flex" | null;
  name: string;
  icon: string | null;
  text: string | null;
  quantity: number;
  price: number | null;
};

export type Overview = {
  connected: true;
  login: LoginState;
  account: { name: string; tag: string } | null;
  level: number | null;
  title: string | null;
  card: { wide: string | null; small: string | null; large: string | null } | null;
  rank: { tier: number; name: string; icon: string | null; color: string | null; rr: number } | null;
  wallet: { id: string; name: string; amount: number; icon: string }[] | null;
};

export type SkinDetail = SkinSummary & {
  chromas: { uuid: string; name: string; render: string | null; swatch: string | null; video: string | null }[];
  levels: { uuid: string; name: string; icon: string | null; video: string | null; kind: string | null }[];
  favorite: boolean;
  price: number | null;
  owned: boolean | null;
  inStore: "daily" | "night" | "bundle" | null;
  vpIcon: string;
};

export type Favorite = SkinSummary & { inStore: "daily" | "night" | "bundle" | null };
export type OwnedSkin = SkinSummary & { equipped: boolean };
export type Collection = { connected: true; total: number; weapons: { weapon: string; category: string; skins: OwnedSkin[] }[] };

export type Flag = { severity: "info" | "warn" | "danger"; text: string };
export type GameResult = { result: "win" | "loss" | "draw"; rr: number | null; kills: number; deaths: number; assists: number };
export type AgentBadge = { name: string; icon: string | null };
export type PlayerReport =
  | { hidden: true; agent?: AgentBadge | null }
  | {
      hidden: false;
      puuid?: string;
      agent?: AgentBadge | null;
      level?: number | null;
      name: string;
      tier: string;
      tierId?: number;
      tierIcon?: string | null;
      rr: number | null;
      wins: number;
      losses: number;
      last?: GameResult[];
      peak?: { name: string; icon: string | null; act: string | null } | null;
      flags: Flag[];
      error?: string;
    };
export type MatchReport = {
  matchId: string;
  map: string;
  queue: string;
  players: PlayerReport[];
  enemies: PlayerReport[] | null;
  mapImage: string | null;
  analyzedAt?: number;
  average?: { allies: AgentBadge | null; enemies: AgentBadge | null };
};

export type RankBadge = { tier: number; name: string; icon: string | null; color: string | null };
export type CurrentRank = RankBadge & { rr: number; act: string | null; thisAct: boolean };
export type PeakRank = RankBadge & { act: string | null };
export type PlayerCard = { wide: string | null; small: string | null; large: string | null };
export type Performance = { matches: number; winRate: number; kd: number; acs: number; adr: number; hs: number | null };
export type Accolade = { id: string; label: string; count: number; record: string | null };
export type MasteryEntry = { agent: { uuid: string; name: string; icon: string | null; role: string | null }; level: number; actLevel: number; points: number };
export type PlayerMatch = {
  id: string;
  startedAt: number;
  lengthMs: number;
  queue: string;
  map: { name: string; image: string | null };
  agent: { name: string; icon: string | null } | null;
  result: "win" | "loss" | "draw";
  scoreline: [number, number] | null;
  kills: number;
  deaths: number;
  assists: number;
  acs: number | null;
  adr: number | null;
  hs: number | null;
  accolades: string[];
};
export type ScoutGame = PlayerMatch & { rr: number | null };
export type Scout = {
  puuid: string;
  account: { name: string; tag: string } | null;
  level: number | null;
  card: PlayerCard | null;
  rank: CurrentRank | null;
  peak: PeakRank | null;
  act: { label: string; games: number; wins: number } | null;
  games: ScoutGame[] | null;
};
export type Arsenal = { matches: number; since: number | null; filling: boolean; lifetime: number | null };
export type WeaponEntry = { uuid: string; name: string; icon: string | null; kills: number; deaths: number; kd: number; hs: number | null };
export type Profile = {
  connected: true;
  puuid: string;
  self: boolean;
  account: { name: string; tag: string } | null;
  level: number | null;
  title: string | null;
  card: PlayerCard | null;
  rank: CurrentRank | null;
  peak: PeakRank | null;
  career: {
    competitive: { games: number; wins: number } | null;
    act: { label: string; games: number; wins: number } | null;
    recent: Performance | null;
  };
  accolades: Accolade[] | null;
  mastery: MasteryEntry[] | null;
  weapons?: WeaponEntry[] | null;
  arsenal?: Arsenal | null;
  matches: PlayerMatch[] | null;
};

export type RoundEnd = "elimination" | "detonate" | "defuse" | "time" | "surrender" | "other";
export type Side = "attack" | "defense";
export type ScoreRow = {
  key: string;
  puuid: string | null;
  account: { name: string; tag: string } | null;
  viewer: boolean;
  owner: boolean;
  party: boolean;
  agent: { name: string; icon: string | null } | null;
  rank: RankBadge | null;
  kills: number;
  deaths: number;
  assists: number;
  acs: number | null;
  adr: number | null;
  hs: number | null;
  mvp: "match" | "team" | null;
};
export type TeamScore = { mine: boolean; won: boolean | null; score: number | null; players: ScoreRow[] };
export type RoundScore = { winner: number; end: RoundEnd; side: Side | null };
export type MatchDetail = {
  connected: true;
  id: string;
  queue: string;
  mode: "rounds" | "teams" | "solo";
  map: { name: string; image: string | null; splash: string | null };
  startedAt: number;
  lengthMs: number;
  completed: boolean;
  result: "win" | "loss" | "draw" | null;
  score: [number, number] | null;
  placement: { position: number; of: number } | null;
  teams: TeamScore[];
  rounds: RoundScore[] | null;
};

export const matchApi = (id: string, puuid?: string) => `/api/match/${id}${puuid ? `?player=${puuid}` : ""}`;

export type FriendStatus = "playing" | "online" | "away" | "offline";
export type Friend = {
  puuid: string;
  name: string;
  tag: string;
  note: string | null;
  status: FriendStatus;
  game: string | null;
  activity: { label: string; detail: string | null; since: number | null } | null;
  card: string | null;
  level: number | null;
  rank: CurrentRank | null;
  peak: PeakRank | null;
  lastOnline: number | null;
};
export type FriendsList = { connected: true; friends: Friend[] };
export type ChatMessage = { id: string; mine: boolean; body: string; at: number };
export type Conversation = { connected: true; friend: { puuid: string; name: string; tag: string }; messages: ChatMessage[] };

export type QueueOption = { id: string; label: string };
export type PartyMember = {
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
export type PartyPhase = "lobby" | "queue" | "pregame" | "ingame";
export type PartyState =
  | { open: false }
  | { open: true; id: string; phase: PartyPhase; queue: QueueOption | null; queues: QueueOption[]; queueEnteredAt: number | null; leader: boolean; members: PartyMember[] };
export type Party = PartyState & { connected: true };

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function request<T>(path: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const res = await fetch(path, {
    ...init,
    credentials: "same-origin",
    headers: init?.json === undefined ? init?.headers : { "Content-Type": "application/json", ...init?.headers },
    body: init?.json === undefined ? init?.body : JSON.stringify(init.json),
  });
  const body = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (res.status === 401 && path !== "/api/session") {
    cache.clear();
    navigate("/entrar");
  }
  if (!res.ok) throw new ApiError(res.status, body.error ?? `Erro ${res.status}`);
  return body;
}

type Entry = { data?: unknown; error?: ApiError; at: number; promise?: Promise<void> };
const cache = new Map<string, Entry>();
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

function load(path: string): Promise<void> {
  const existing = cache.get(path);
  if (existing?.promise) return existing.promise;
  const promise = request<unknown>(path)
    .then((data) => {
      cache.set(path, { data, at: Date.now() });
    })
    .catch((error: ApiError) => {
      cache.set(path, { ...cache.get(path), error, at: Date.now(), promise: undefined });
    })
    .finally(emit);
  cache.set(path, { ...existing, at: existing?.at ?? 0, promise });
  emit();
  return promise;
}

export function prefetch(path: string): void {
  if (!cache.has(path)) void load(path);
}

export type SkinPreview = Pick<SkinSummary, "uuid" | "name" | "weapon" | "rarity" | "icon">;
const previews = new Map<string, SkinPreview>();
export const rememberSkin = (skin: SkinPreview) => previews.set(skin.uuid, skin);
export const skinPreview = (uuid: string) => previews.get(uuid);

export function setCached<T>(path: string, update: (old: T | undefined) => T | undefined): void {
  const entry = cache.get(path);
  cache.set(path, { ...entry, at: entry?.at ?? Date.now(), data: update(entry?.data as T | undefined) });
  emit();
}

export const invalidate = (prefix: string) => {
  for (const key of cache.keys()) if (key.startsWith(prefix)) cache.delete(key);
  emit();
};

export const isOwner = () => (cache.get("/api/me")?.data as Me | undefined)?.owner ?? false;
export const extensionVersion = () => document.documentElement.dataset.valbotExtensao ?? null;

export async function startRiotLogin(add: boolean): Promise<string> {
  const { url } = await request<{ url: string }>("/api/login/start", { method: "POST", json: { add } });
  return url;
}

export async function switchAccount(puuid: string): Promise<Me> {
  const me = await request<Me>("/api/accounts/active", { method: "PUT", json: { puuid } });
  invalidate("/api/");
  setCached<Me>("/api/me", () => me);
  return me;
}

export async function removeAccount(puuid: string): Promise<Me> {
  const me = await request<Me>(`/api/accounts/${puuid}`, { method: "DELETE" });
  if (me.loggedOut) {
    cache.clear();
    navigate("/entrar");
    return me;
  }
  invalidate("/api/");
  setCached<Me>("/api/me", () => me);
  return me;
}

export function useApi<T>(path: string | null, maxAgeMs = 60_000) {
  const entry = useSyncExternalStore(subscribe, () => (path ? cache.get(path) : undefined));
  useEffect(() => {
    if (!path) return;
    const e = cache.get(path);
    if (!e || (!e.promise && Date.now() - e.at > maxAgeMs)) void load(path);
  }, [path, maxAgeMs, entry]);
  const reload = useCallback(() => (path ? load(path) : Promise.resolve()), [path]);
  return {
    data: entry?.data as T | undefined,
    error: entry?.data === undefined ? entry?.error : undefined,
    loading: !entry || (entry.data === undefined && !entry.error),
    refreshing: !!entry?.promise,
    reload,
  };
}

export function usePolling(run: () => unknown, intervalMs: number, enabled = true): void {
  useEffect(() => {
    if (!enabled) return;
    const tick = () => {
      if (document.visibilityState === "visible") void run();
    };
    const id = setInterval(tick, intervalMs);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [run, intervalMs, enabled]);
}

const LIVE_POLL_MS = 8_000;

export function useLive(): LiveMatch | null {
  const { data: me } = useApi<Me>("/api/me");
  const { data, reload } = useApi<{ live: LiveMatch | null }>(me?.owner ? "/api/live" : null, LIVE_POLL_MS);
  usePolling(reload, LIVE_POLL_MS, !!me?.owner);
  return data?.live ?? null;
}

export const inPregame = (live: LiveMatch | null | undefined): boolean => !!live && (live.state === "PREGAME" || live.analyzing);

export function useElapsed(since: number | null | undefined): number | null {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!since) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [since]);
  return since ? Math.max(0, Math.floor((now - since) / 1000)) : null;
}

export function useCountdown(seconds: number | null | undefined): number | null {
  const [base] = useState(() => ({ at: Date.now() }));
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    base.at = Date.now();
  }, [seconds, base]);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  if (seconds === null || seconds === undefined) return null;
  return Math.max(0, seconds - Math.floor((now - base.at) / 1000));
}
