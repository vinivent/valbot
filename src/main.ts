import { timingSafeEqual } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { createApp } from "./app.ts";
import { config } from "./config.ts";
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
  if (error instanceof AuthExpiredError) return new HttpError(503, `${error.message}. Refaça o login da Riot na VPS: docker compose exec valbot node src/cli.ts login`);
  if (error instanceof RiotHttpError) return new HttpError(502, `A Riot respondeu com erro: ${error.message}`);
  return new HttpError(500, (error as Error).message ?? String(error));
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
    if (!config.openbotWebhookUrl || !config.openbotWebhookSecret) return { report, pushed: false };
    try {
      await sendOpenBotEvent(config.openbotWebhookUrl, config.openbotWebhookSecret, "valorant.pregame", report);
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
