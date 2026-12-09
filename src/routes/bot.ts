import { readFileSync } from "node:fs";
import type { App } from "../app.ts";
import { favoritableSkins } from "../catalog.ts";
import { config } from "../config.ts";
import { AppError } from "../errors.ts";
import { addFav, listFavs, removeFav, searchSkins } from "../favs.ts";
import { optionalString, readJson, requireString } from "../http/io.ts";
import { type Guard, Router } from "../http/router.ts";
import { publicOrigin, type Sessions } from "../http/sessions.ts";
import type { Pregame } from "../pregame.ts";
import { AuthExpiredError, parseCookieInput, signIn } from "../riot/auth.ts";

const SKILL = new URL("../../openbot/SKILL.md", import.meta.url);

export function botRoutes(app: App, sessions: Sessions, pregame: Pregame, guard: Guard): Router {
  const catalog = async () => (await app.content.skins()).byUuid;
  const bot = () => {
    const puuid = app.accounts.botPuuid();
    if (!puuid) throw new AuthExpiredError("Nenhuma conta da Riot conectada");
    return puuid;
  };

  return new Router(guard)
    .get("/store", () => app.store())
    .get("/favs", async () => ({ favs: listFavs(app.db, bot(), await catalog()) }))
    .post("/favs", async ({ req }) => {
      const query = requireString(await readJson(req), "query");
      const found = searchSkins((await favoritableSkins(app.content)).skins, query);
      if (!found.length) {
        const other = searchSkins((await app.content.skins()).all, query)[0];
        throw new AppError("not_found", other ? `${other.name} não cai mais na loja (edição limitada, passe, Select ou Deluxe)` : `Nenhuma skin encontrada pra "${query}"`);
      }
      if (found.length > 1) return { added: null, candidates: found.slice(0, 15).map((s) => s.name), total: found.length };
      addFav(app.db, bot(), found[0]!);
      return { added: found[0]!.name, favs: listFavs(app.db, bot(), await catalog()) };
    })
    .delete("/favs", async ({ req }) => {
      const query = requireString(await readJson(req), "query");
      const favs = new Set(listFavs(app.db, bot()).map((f) => f.skinUuid));
      const found = searchSkins((await app.content.skins()).all.filter((s) => favs.has(s.uuid)), query);
      if (!found.length) throw new AppError("not_found", `"${query}" não está nas favoritas`);
      if (found.length > 1) return { removed: null, candidates: found.map((f) => f.name) };
      removeFav(app.db, bot(), found[0]!.uuid);
      return { removed: found[0]!.name, favs: listFavs(app.db, bot(), await catalog()) };
    })
    .get("/match", async () => {
      const api = await app.api();
      return pregame.analyze(api, await pregame.currentMatchId(api));
    })
    .post("/panel/link", ({ req }) => ({ link: `${publicOrigin(req, config.publicUrl)}/entrar?code=${sessions.newCode()}`, expiresInMinutes: 10 }))
    .post("/cookie", async ({ req }) => {
      try {
        const signed = await signIn({ jar: parseCookieInput(requireString(await readJson(req), "cookie")) });
        app.accounts.link(app.accounts.ownerId(), signed.session.puuid, signed.account, signed.credentials);
        const account = `${signed.account.name}#${signed.account.tag}`;
        app.login.done(account);
        return { account };
      } catch (error) {
        app.login.fail((error as Error).message);
        throw error;
      }
    })
    .post("/login/request", ({ req }) => ({ link: app.login.request(`${publicOrigin(req, config.publicUrl)}/entrar?renovar`) }))
    .get("/login/status", () => app.login.get())
    .get("/skill", ({ res }) => {
      res.writeHead(200, { "Content-Type": "text/markdown; charset=utf-8" });
      res.end(readFileSync(SKILL));
    })
    .put("/openbot/webhook", async ({ req }) => {
      const body = await readJson(req);
      return pregame.setWebhook(requireString(body, "url"), requireString(body, "secret"));
    })
    .post("/pregame", async ({ req }) => {
      const body = await readJson(req);
      const api = await app.apiFor({
        puuid: requireString(body, "puuid"),
        accessToken: requireString(body, "accessToken"),
        entitlementsToken: requireString(body, "entitlementsToken"),
      });
      const matchId = optionalString(body, "matchId") ?? (await pregame.currentMatchId(api));
      const { report, pushed, pushError } = await pregame.analyzeAndPush(api, matchId);
      return { text: report.text, pushed, pushError };
    });
}
