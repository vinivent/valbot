import type { App } from "../app.ts";
import type { Dashboard } from "../dashboard.ts";
import type { Pregame } from "../pregame.ts";
import { AppError } from "../errors.ts";
import { addFav, removeFav } from "../favs.ts";
import { readJson, requireString } from "../http/io.ts";
import { type Guard, Router } from "../http/router.ts";
import { currentViewer } from "../viewer.ts";

export function platformRoutes(app: App, dashboard: Dashboard, pregame: Pregame, guard: Guard): Router {
  const me = () => {
    const puuid = app.currentPuuid();
    if (!puuid) throw new AppError("invalid", "Entre com uma conta da Riot primeiro.");
    return puuid;
  };

  return new Router(guard)
    .get("/api/overview", () => dashboard.overview())
    .get("/api/store", () => dashboard.store())
    .get("/api/skins", async ({ res }) => {
      const catalog = await dashboard.catalog();
      res.setHeader("Cache-Control", catalog.pending ? "no-store" : "private, max-age=3600");
      return catalog;
    })
    .get("/api/skins/:uuid", async ({ params }) => {
      const skin = await dashboard.skin(params.uuid!);
      if (!skin) throw new AppError("not_found", "Skin não encontrada.");
      return skin;
    })
    .get("/api/favs", () => dashboard.favorites())
    .post("/api/favs", async ({ req }) => {
      const uuid = requireString(await readJson(req), "uuid");
      const skin = (await app.content.skins()).byUuid.get(uuid);
      if (!skin) throw new AppError("not_found", "Skin não encontrada.");
      addFav(app.db, me(), skin);
      return dashboard.favorites();
    })
    .delete("/api/favs/:uuid", ({ params }) => {
      removeFav(app.db, me(), params.uuid!);
      return dashboard.favorites();
    })
    .get("/api/collection", () => dashboard.collection())
    .get("/api/matches", async () => (currentViewer()?.owner ? { ...(await dashboard.matches()), live: pregame.current() } : { owner: false, matches: [], live: null }))
    .get("/api/live", () => ({ live: currentViewer()?.owner ? pregame.current() : null }));
}
