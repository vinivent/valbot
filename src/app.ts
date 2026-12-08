import { config } from "./config.ts";
import { Content } from "./content.ts";
import { cached, openDb } from "./db.ts";
import { listFavs } from "./favs.ts";
import { createRiotApi, type Storefront } from "./riot/api.ts";
import { RiotAuth, type Session } from "./riot/auth.ts";
import { buildStoreView, type StoreView } from "./store.ts";

/** Login da Riot pedido pelo chat ou pela plataforma. Em memória: zera num redeploy, tudo bem. */
export type LoginState = { status: "idle" | "pending"; since: number; account?: string; error?: string };

export const LOGIN_URL =
  "https://auth.riotgames.com/authorize?redirect_uri=https%3A%2F%2Fplayvalorant.com%2Fopt_in" +
  "&client_id=play-valorant-web-prod&response_type=token%20id_token&nonce=1&scope=account%20openid";

/** Desconta dos contadores o tempo que a loja passou no cache. */
function ageStorefront(sf: Storefront, seconds: number): Storefront {
  if (seconds <= 0) return sf;
  const minus = (n: number) => Math.max(0, n - seconds);
  const panel = sf.SkinsPanelLayout;
  return {
    ...sf,
    SkinsPanelLayout: { ...panel, SingleItemOffersRemainingDurationInSeconds: minus(panel.SingleItemOffersRemainingDurationInSeconds) },
    BonusStore: sf.BonusStore && { ...sf.BonusStore, BonusStoreRemainingDurationInSeconds: minus(sf.BonusStore.BonusStoreRemainingDurationInSeconds) },
    FeaturedBundle: sf.FeaturedBundle && {
      ...sf.FeaturedBundle,
      Bundles: sf.FeaturedBundle.Bundles?.map((b) => ({ ...b, DurationRemainingInSeconds: minus(b.DurationRemainingInSeconds) })),
      Bundle: sf.FeaturedBundle.Bundle && { ...sf.FeaturedBundle.Bundle, DurationRemainingInSeconds: minus(sf.FeaturedBundle.Bundle.DurationRemainingInSeconds) },
    },
  };
}

export function createApp() {
  const db = openDb(config.dbPath);
  const auth = new RiotAuth(db);
  const content = new Content(config.language);
  let login: LoginState = { status: "idle", since: 0 };

  const apiFor = async (session: Session) => createRiotApi(session, await content.clientVersion(), config.region, config.shard);
  /** API com a sessão da VPS (cookie salvo). Funciona com o PC desligado. */
  const vpsApi = async () => apiFor(await auth.getSession());

  async function store(): Promise<StoreView> {
    const [api, skins] = await Promise.all([vpsApi(), content.skins()]);
    // Cache curto: a plataforma e o chat podem pedir a loja várias vezes seguidas.
    const { at, sf } = await cached(db, `storefront:${api.puuid}`, 60_000, async () => ({ at: Date.now(), sf: await api.storefront() }));
    const favs = new Set(listFavs(db).map((f) => f.skinUuid));
    return buildStoreView(ageStorefront(sf, Math.floor((Date.now() - at) / 1000)), skins.byLevel, favs);
  }

  return {
    db,
    auth,
    content,
    apiFor,
    vpsApi,
    store,
    login: {
      get: () => login,
      request: () => {
        login = { status: "pending", since: Date.now() };
        return LOGIN_URL;
      },
      done: (account: string) => (login = { status: "idle", since: Date.now(), account }),
      fail: (error: string) => (login = { status: "idle", since: Date.now(), error }),
    },
  };
}

export type App = ReturnType<typeof createApp>;
