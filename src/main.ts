import { readFileSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { createApp } from "./app.ts";
import { config } from "./config.ts";
import { createDashboard } from "./dashboard.ts";
import { kvGet, kvSet, saveMatch } from "./db.ts";
import { addFav, listFavs, removeFav, searchSkins } from "./favs.ts";
import { analyzePregame, type MatchReport } from "./match.ts";
import { sendOpenBotEvent } from "./openbot.ts";
import { type RiotApi, RiotHttpError } from "./riot/api.ts";
import { AuthExpiredError } from "./riot/auth.ts";
import {
  clearSessionCookie,
  createSessions,
  hasSession,
  publicOrigin,
  recordFailure,
  safeEqual,
  sameOrigin,
  serveWeb,
  sessionCookie,
  tooManyFailures,
} from "./web.ts";

const app = createApp();
const dashboard = createDashboard(app);
const sessions = createSessions(config.apiToken);
setTimeout(() => dashboard.warmPalettes().catch((e) => console.error("[palette]", (e as Error).message)), 5_000).unref();

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function send(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
}

async function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 64_000) throw new HttpError(413, "corpo grande demais");
  }
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed as Record<string, unknown>;
  } catch {}
  throw new HttpError(400, "JSON inválido");
}

function requireString(body: Record<string, unknown>, key: string): string {
  const value = body[key];
  if (typeof value !== "string" || !value.trim()) throw new HttpError(400, `faltou "${key}"`);
  return value.trim();
}

function authorized(req: IncomingMessage): boolean {
  return safeEqual(req.headers.authorization ?? "", `Bearer ${config.apiToken}`);
}

function toHttpError(error: unknown): HttpError {
  if (error instanceof HttpError) return error;
  if (error instanceof AuthExpiredError) return new HttpError(503, `${error.message}. Peça /login no chat pra reconectar sua conta da Riot.`);
  if (error instanceof RiotHttpError) return new HttpError(502, `A Riot respondeu com erro: ${error.message}`);
  return new HttpError(500, (error as Error).message ?? String(error));
}

/** Webhook do OpenBot: o que o agente registrou pela API, ou o .env como reserva. */
function openbotWebhook(): { url: string; secret: string } | null {
  const saved = kvGet(app.db, "openbot_webhook");
  if (saved) return JSON.parse(saved) as { url: string; secret: string };
  if (config.openbotWebhookUrl && config.openbotWebhookSecret) return { url: config.openbotWebhookUrl, secret: config.openbotWebhookSecret };
  return null;
}

// A mesma seleção de agentes pode chegar duas vezes; analisa e avisa uma vez só.
const pregames = new Map<string, Promise<{ report: MatchReport; pushed: boolean; pushError?: string }>>();

async function pregameMatchId(api: RiotApi): Promise<string> {
  try {
    return (await api.pregamePlayer()).MatchID;
  } catch (error) {
    if (error instanceof RiotHttpError && error.status === 404) throw new HttpError(404, "Você não está na seleção de agentes agora");
    throw error;
  }
}

function analyzeAndPush(api: RiotApi, matchId: string) {
  let job = pregames.get(matchId);
  if (job) return job;
  job = (async () => {
    const report = await analyzePregame({ api, db: app.db, content: app.content }, matchId);
    saveMatch(app.db, report);
    const webhook = openbotWebhook();
    if (!webhook) return { report, pushed: false };
    try {
      await sendOpenBotEvent(webhook.url, webhook.secret, "valorant.pregame", report);
      return { report, pushed: true };
    } catch (error) {
      console.error("[openbot]", error);
      return { report, pushed: false, pushError: (error as Error).message };
    }
  })();
  pregames.set(matchId, job);
  job.catch(() => pregames.delete(matchId));
  setTimeout(() => pregames.delete(matchId), 15 * 60_000).unref();
  return job;
}

const catalogNames = async () => (await app.content.skins()).byUuid;

/** Rotas da plataforma web: aceitam o cookie de sessão do site ou o Bearer do bot. */
async function handleApi(req: IncomingMessage, res: ServerResponse, url: URL): Promise<void> {
  const secure = publicOrigin(req, config.publicUrl).startsWith("https:");
  const route = `${req.method} ${url.pathname}`;

  if (route === "POST /api/session") {
    if (tooManyFailures()) throw new HttpError(429, "Muitas tentativas. Espere uns minutos.");
    const token = requireString(await readJson(req), "token");
    if (!safeEqual(token, config.apiToken)) {
      recordFailure();
      throw new HttpError(401, "Token errado.");
    }
    res.setHeader("Set-Cookie", sessionCookie(sessions.issue(), secure));
    return send(res, 200, { ok: true });
  }
  if (route === "DELETE /api/session") {
    res.setHeader("Set-Cookie", clearSessionCookie(secure));
    return send(res, 200, { ok: true });
  }

  const viaCookie = !authorized(req);
  if (viaCookie && !hasSession(req, sessions)) return send(res, 401, { error: "Entre na plataforma primeiro." });
  if (viaCookie && req.method !== "GET" && !sameOrigin(req)) return send(res, 403, { error: "Origem não permitida." });

  const skinMatch = url.pathname.match(/^\/api\/skins\/([\w-]+)$/);
  if (req.method === "GET" && skinMatch) {
    const skin = await dashboard.skin(skinMatch[1]!);
    return skin ? send(res, 200, skin) : send(res, 404, { error: "Skin não encontrada." });
  }
  const favMatch = url.pathname.match(/^\/api\/favs\/([\w-]+)$/);
  if (req.method === "DELETE" && favMatch) {
    removeFav(app.db, favMatch[1]!);
    return send(res, 200, await dashboard.favorites());
  }

  switch (route) {
    case "GET /api/overview":
      return send(res, 200, await dashboard.overview());
    case "GET /api/store":
      return send(res, 200, await dashboard.store());
    case "GET /api/skins": {
      const catalog = await dashboard.catalog();
      // Enquanto as paletas ainda estão sendo lidas, o navegador não guarda a resposta.
      res.setHeader("Cache-Control", catalog.pending ? "no-store" : "private, max-age=3600");
      return send(res, 200, catalog);
    }
    case "GET /api/favs":
      return send(res, 200, await dashboard.favorites());
    case "POST /api/favs": {
      const uuid = requireString(await readJson(req), "uuid");
      const skin = (await catalogNames()).get(uuid);
      if (!skin) throw new HttpError(404, "Skin não encontrada.");
      addFav(app.db, skin);
      return send(res, 200, await dashboard.favorites());
    }
    case "GET /api/collection":
      return send(res, 200, await dashboard.collection());
    case "GET /api/matches":
      return send(res, 200, await dashboard.matches());
    case "GET /api/riot/status":
      return send(res, 200, app.login.get());
    case "POST /api/riot/login":
      return send(res, 200, { link: app.login.request() });
  }
  send(res, 404, { error: "rota não existe" });
}

async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const url = new URL(req.url ?? "/", "http://localhost");
  const route = `${req.method} ${url.pathname}`;
  if (route === "GET /health") return send(res, 200, { ok: true });
  if (url.pathname.startsWith("/api/")) return handleApi(req, res, url);

  // Link de acesso único que o bot mandou no chat: vira o cookie de sessão do site.
  if (route === "GET /entrar" && url.searchParams.has("code")) {
    const ok = sessions.useCode(url.searchParams.get("code") ?? "");
    const secure = publicOrigin(req, config.publicUrl).startsWith("https:");
    res.writeHead(302, { Location: ok ? "/" : "/entrar?expirado=1", "Referrer-Policy": "no-referrer", ...(ok ? { "Set-Cookie": sessionCookie(sessions.issue(), secure) } : {}) });
    return void res.end();
  }
  if (serveWeb(req, res, url.pathname)) return;

  if (!authorized(req)) return send(res, 401, { error: "token inválido" });

  switch (route) {
    case "GET /store":
      return send(res, 200, await app.store());

    case "GET /favs":
      return send(res, 200, { favs: listFavs(app.db, await catalogNames()) });

    case "POST /favs": {
      const query = requireString(await readJson(req), "query");
      const found = searchSkins((await app.content.skins()).all, query);
      if (!found.length) throw new HttpError(404, `Nenhuma skin encontrada pra "${query}"`);
      if (found.length > 1) return send(res, 200, { added: null, candidates: found.slice(0, 15).map((s) => s.name), total: found.length });
      addFav(app.db, found[0]!);
      return send(res, 200, { added: found[0]!.name, favs: listFavs(app.db, await catalogNames()) });
    }

    case "DELETE /favs": {
      const query = requireString(await readJson(req), "query");
      const favs = new Set(listFavs(app.db).map((f) => f.skinUuid));
      const found = searchSkins((await app.content.skins()).all.filter((s) => favs.has(s.uuid)), query);
      if (!found.length) throw new HttpError(404, `"${query}" não está nas favoritas`);
      if (found.length > 1) return send(res, 200, { removed: null, candidates: found.map((f) => f.name) });
      removeFav(app.db, found[0]!.uuid);
      return send(res, 200, { removed: found[0]!.name, favs: listFavs(app.db, await catalogNames()) });
    }

    // Pedido do chat: analisa a seleção de agentes atual com a sessão da VPS.
    case "GET /match": {
      const api = await app.vpsApi();
      const report = await analyzePregame({ api, db: app.db, content: app.content }, await pregameMatchId(api));
      saveMatch(app.db, report);
      return send(res, 200, report);
    }

    // Chat pediu /painel: link de acesso único pra plataforma web, vale 10 minutos.
    case "POST /panel/link":
      return send(res, 200, { link: `${publicOrigin(req, config.publicUrl)}/entrar?code=${sessions.newCode()}`, expiresInMinutes: 10 });

    // A extensão do navegador manda o cookie depois do login; a gente confirma reautenticando.
    case "POST /cookie": {
      const cookie = requireString(await readJson(req), "cookie");
      app.auth.setCookies(cookie);
      try {
        const account = await app.auth.accountName();
        app.login.done(account);
        return send(res, 200, { account });
      } catch (error) {
        app.login.fail((error as Error).message);
        throw error;
      }
    }

    // Chat pediu /login: devolve o link. A extensão do navegador manda o cookie pra /cookie depois do login.
    case "POST /login/request":
      return send(res, 200, { link: app.login.request() });

    // O agente do OpenBot baixa a skill daqui no setup.
    case "GET /skill":
      res.writeHead(200, { "Content-Type": "text/markdown; charset=utf-8" });
      return void res.end(readFileSync(new URL("../openbot/SKILL.md", import.meta.url)));

    // O agente do OpenBot registra a rotina webhook dele (URL + segredo) e a gente manda um teste por ela.
    case "PUT /openbot/webhook": {
      const body = await readJson(req);
      const url = requireString(body, "url");
      const secret = requireString(body, "secret");
      if (!url.startsWith("https://")) throw new HttpError(400, "a URL do webhook precisa ser https");
      if (!secret.startsWith("whsec_")) throw new HttpError(400, "o segredo do OpenBot começa com whsec_");
      kvSet(app.db, "openbot_webhook", JSON.stringify({ url, secret }));
      try {
        await sendOpenBotEvent(url, secret, "valorant.pregame", { text: "✅ Teste do valbot: os avisos de partida vão chegar neste chat." });
        return send(res, 200, { saved: true, test: "enviado" });
      } catch (error) {
        return send(res, 200, { saved: true, test: `falhou: ${(error as Error).message}` });
      }
    }

    // Chat acompanha como foi o login.
    case "GET /login/status":
      return send(res, 200, app.login.get());

    // Agente do PC: chegou na seleção de agentes. Usa os tokens do client, que valem 1h.
    case "POST /pregame": {
      const body = await readJson(req);
      const api = await app.apiFor({
        puuid: requireString(body, "puuid"),
        accessToken: requireString(body, "accessToken"),
        entitlementsToken: requireString(body, "entitlementsToken"),
      });
      const matchId = typeof body.matchId === "string" && body.matchId ? body.matchId : await pregameMatchId(api);
      const { report, pushed, pushError } = await analyzeAndPush(api, matchId);
      return send(res, 200, { text: report.text, pushed, pushError });
    }
  }
  send(res, 404, { error: "rota não existe" });
}

createServer((req, res) => {
  handle(req, res).catch((error: unknown) => {
    const http = toHttpError(error);
    if (http.status >= 500) console.error(`[${req.method} ${req.url}]`, error);
    if (!res.headersSent) send(res, http.status, { error: http.message });
  });
}).listen(config.port, () => console.log(`valbot ouvindo na porta ${config.port}`));
