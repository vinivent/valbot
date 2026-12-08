import type { App } from "../app.ts";
import type { Dashboard } from "../dashboard.ts";
import { AppError } from "../errors.ts";
import { addFav, removeFav } from "../favs.ts";
import { readJson, requireString } from "../http/io.ts";
import { type Guard, Router } from "../http/router.ts";

export function platformRoutes(app: App, dashboard: Dashboard, guard: Guard): Router {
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
      addFav(app.db, skin);
      return dashboard.favorites();
    })
    .delete("/api/favs/:uuid", ({ params }) => {
      removeFav(app.db, params.uuid!);
      return dashboard.favorites();
    })
    .get("/api/collection", () => dashboard.collection())
    .get("/api/matches", () => dashboard.matches())
    .get("/api/riot/status", () => app.login.get())
    .post("/api/riot/login", () => ({ link: app.login.request() }));
}
