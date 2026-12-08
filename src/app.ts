import { config } from "./config.ts";
import { Content } from "./content.ts";
import { openDb } from "./db.ts";
import { listFavs } from "./favs.ts";
import { createRiotApi } from "./riot/api.ts";
import { RiotAuth, type Session } from "./riot/auth.ts";
import { buildStoreView, type StoreView } from "./store.ts";

export function createApp() {
  const db = openDb(config.dbPath);
  const auth = new RiotAuth(db);
  const content = new Content(config.language);

  const apiFor = async (session: Session) => createRiotApi(session, await content.clientVersion(), config.region, config.shard);
  /** API com a sessão da VPS (cookie salvo). Funciona com o PC desligado. */
  const vpsApi = async () => apiFor(await auth.getSession());

  async function store(): Promise<StoreView> {
    const [api, skins] = await Promise.all([vpsApi(), content.skins()]);
    const favs = new Set(listFavs(db).map((f) => f.skinUuid));
    return buildStoreView(await api.storefront(), skins.byLevel, favs);
  }

  return { db, auth, content, apiFor, vpsApi, store };
}

export type App = ReturnType<typeof createApp>;
