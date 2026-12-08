import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { navigate } from "./router";

export type Rarity = { uuid: string; name: string; color: string; icon: string; rank: number };
export type LoginState = { status: "idle" | "pending"; since: number; account?: string; error?: string };
export type Disconnected = { connected: false; login: LoginState };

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
export type PlayerReport =
  | { hidden: true }
  | { hidden: false; name: string; tier: string; tierId?: number; tierIcon?: string | null; rr: number | null; wins: number; losses: number; flags: Flag[]; error?: string };
export type MatchReport = { matchId: string; map: string; queue: string; players: PlayerReport[]; mapImage: string | null; analyzedAt?: number };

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

// Cache simples por chave: a página mostra o que já tem e atualiza por baixo.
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

/** Começa a buscar antes do clique (hover no card): a página abre já com os dados. */
export function prefetch(path: string): void {
  if (!cache.has(path)) void load(path);
}

/** O que o card já sabe da skin: a página dela abre com isso enquanto os detalhes chegam. */
export type SkinPreview = Pick<SkinSummary, "uuid" | "name" | "weapon" | "rarity" | "icon">;
const previews = new Map<string, SkinPreview>();
export const rememberSkin = (skin: SkinPreview) => previews.set(skin.uuid, skin);
export const skinPreview = (uuid: string) => previews.get(uuid);

/** Atualiza o que está no cache sem refazer a busca (ex.: depois de favoritar). */
export function setCached<T>(path: string, update: (old: T | undefined) => T | undefined): void {
  const entry = cache.get(path);
  cache.set(path, { ...entry, at: entry?.at ?? Date.now(), data: update(entry?.data as T | undefined) });
  emit();
}

export const invalidate = (prefix: string) => {
  for (const key of cache.keys()) if (key.startsWith(prefix)) cache.delete(key);
  emit();
};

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

/** Segundos restantes que andam sozinhos a partir de um valor do servidor. */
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
