import { timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { createApp } from "./app.ts";
import { config } from "./config.ts";
import { kvGet, kvSet } from "./db.ts";
import { addFav, listFavs, removeFav, searchSkins } from "./favs.ts";
import { analyzePregame, type MatchReport } from "./match.ts";
import { sendOpenBotEvent } from "./openbot.ts";
import { type RiotApi, RiotHttpError } from "./riot/api.ts";
import { AuthExpiredError } from "./riot/auth.ts";

const app = createApp();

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
  const got = Buffer.from(req.headers.authorization ?? "");
  const expected = Buffer.from(`Bearer ${config.apiToken}`);
  return got.length === expected.length && timingSafeEqual(got, expected);
}

function toHttpError(error: unknown): HttpError {
  if (error instanceof HttpError) return error;
  if (error instanceof AuthExpiredError) return new HttpError(503, `${error.message}. Peça /login no chat pra reconectar sua conta da Riot.`);
  if (error instanceof RiotHttpError) return new HttpError(502, `A Riot respondeu com erro: ${error.message}`);
  return new HttpError(500, (error as Error).message ?? String(error));
}

// Estado do login pedido pelo chat. Em memória: zera num redeploy, tudo bem.
type LoginState = { status: "idle" | "pending"; since: number; account?: string; error?: string };
let loginState: LoginState = { status: "idle", since: 0 };

const LOGIN_URL =
  "https://auth.riotgames.com/authorize?redirect_uri=https%3A%2F%2Fplayvalorant.com%2Fopt_in" +
  "&client_id=play-valorant-web-prod&response_type=token%20id_token&nonce=1&scope=account%20openid";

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

async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const route = `${req.method} ${new URL(req.url ?? "/", "http://localhost").pathname}`;
  if (route === "GET /health") return send(res, 200, { ok: true });
  if (!authorized(req)) return send(res, 401, { error: "token inválido" });

  switch (route) {
    case "GET /store":
      return send(res, 200, await app.store());

    case "GET /favs":
      return send(res, 200, { favs: listFavs(app.db) });

    case "POST /favs": {
      const query = requireString(await readJson(req), "query");
      const found = searchSkins((await app.content.skins()).all, query);
      if (!found.length) throw new HttpError(404, `Nenhuma skin encontrada pra "${query}"`);
      if (found.length > 1) return send(res, 200, { added: null, candidates: found.slice(0, 15).map((s) => s.name), total: found.length });
      addFav(app.db, found[0]!);
      return send(res, 200, { added: found[0]!.name, favs: listFavs(app.db) });
    }

    case "DELETE /favs": {
      const query = requireString(await readJson(req), "query");
      const favs = new Set(listFavs(app.db).map((f) => f.skinUuid));
      const found = searchSkins((await app.content.skins()).all.filter((s) => favs.has(s.uuid)), query);
      if (!found.length) throw new HttpError(404, `"${query}" não está nas favoritas`);
      if (found.length > 1) return send(res, 200, { removed: null, candidates: found.map((f) => f.name) });
      removeFav(app.db, found[0]!.uuid);
      return send(res, 200, { removed: found[0]!.name, favs: listFavs(app.db) });
    }

    // Pedido do chat: analisa a seleção de agentes atual com a sessão da VPS.
    case "GET /match": {
      const api = await app.vpsApi();
      return send(res, 200, await analyzePregame({ api, db: app.db, content: app.content }, await pregameMatchId(api)));
    }

    // A extensão do navegador manda o cookie depois do login; a gente confirma reautenticando.
    case "POST /cookie": {
      const cookie = requireString(await readJson(req), "cookie");
      app.auth.setCookies(cookie);
      try {
        const account = await app.auth.accountName();
        loginState = { status: "idle", since: Date.now(), account };
        return send(res, 200, { account });
      } catch (error) {
        loginState = { status: "idle", since: Date.now(), error: (error as Error).message };
        throw error;
      }
    }

    // Chat pediu /login: devolve o link. A extensão do navegador manda o cookie pra /cookie depois do login.
    case "POST /login/request": {
      loginState = { status: "pending", since: Date.now() };
      return send(res, 200, { link: LOGIN_URL });
    }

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
      return send(res, 200, loginState);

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
