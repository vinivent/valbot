import { createAccounts } from "./accounts.ts";
import { config } from "./config.ts";
import { Content } from "./content.ts";
import { cached, openDb } from "./db.ts";
import { listFavs } from "./favs.ts";
import { createRiotApi, type Storefront } from "./riot/api.ts";
import { AuthExpiredError, type Session } from "./riot/auth.ts";
import { buildStoreView, type StoreView } from "./store.ts";
import { currentViewer } from "./viewer.ts";

export type LoginState = { status: "idle" | "pending"; since: number; account?: string; error?: string };

function ageStorefront(sf: Storefront, seconds: number): Storefront {
  if (seconds <= 0) return sf;
  const minus = (n: number) => Math.max(0, n - seconds);
  const panel = sf.SkinsPanelLayout;
  return {
    ...sf,
    SkinsPanelLayout: { ...panel, SingleItemOffersRemainingDurationInSeconds: minus(panel.SingleItemOffersRemainingDurationInSeconds) },
    BonusStore: sf.BonusStore && { ...sf.BonusStore, BonusStoreRemainingDurationInSeconds: minus(sf.BonusStore.BonusStoreRemainingDurationInSeconds) },
    AccessoryStore: sf.AccessoryStore && { ...sf.AccessoryStore, AccessoryStoreRemainingDurationInSeconds: minus(sf.AccessoryStore.AccessoryStoreRemainingDurationInSeconds) },
    FeaturedBundle: sf.FeaturedBundle && {
      ...sf.FeaturedBundle,
      Bundles: sf.FeaturedBundle.Bundles?.map((b) => ({ ...b, DurationRemainingInSeconds: minus(b.DurationRemainingInSeconds) })),
      Bundle: sf.FeaturedBundle.Bundle && { ...sf.FeaturedBundle.Bundle, DurationRemainingInSeconds: minus(sf.FeaturedBundle.Bundle.DurationRemainingInSeconds) },
    },
  };
}

export function createApp() {
  const db = openDb(config.dbPath);
  const accounts = createAccounts(db, config.apiToken);
  const content = new Content(config.language);
  let login: LoginState = { status: "idle", since: 0 };

  const currentPuuid = (): string | null => {
    const viewer = currentViewer();
    return viewer ? viewer.puuid : accounts.botPuuid();
  };
  const apiFor = async (session: Session) => createRiotApi(session, await content.clientVersion(), config.region, config.shard);
  const api = async () => {
    const puuid = currentPuuid();
    if (!puuid) throw new AuthExpiredError("Nenhuma conta da Riot conectada");
    return apiFor(await accounts.session(puuid));
  };

  async function store(): Promise<StoreView> {
    const [riot, skins] = await Promise.all([api(), content.skins()]);
    const { at, sf } = await cached(db, `storefront:${riot.puuid}`, 60_000, async () => ({ at: Date.now(), sf: await riot.storefront() }));
    const favs = new Set(listFavs(db, riot.puuid).map((f) => f.skinUuid));
    return buildStoreView(ageStorefront(sf, Math.floor((Date.now() - at) / 1000)), skins.byLevel, favs);
  }

  return {
    db,
    accounts,
    content,
    apiFor,
    api,
    currentPuuid,
    store,
    login: {
      get: (): LoginState => (currentViewer()?.owner === false ? { status: "idle", since: 0 } : login),
      request: (link: string) => {
        login = { status: "pending", since: Date.now() };
        return link;
      },
      done: (account: string) => (login = { status: "idle", since: Date.now(), account }),
      fail: (error: string) => (login = { status: "idle", since: Date.now(), error }),
    },
  };
}

export type App = ReturnType<typeof createApp>;
