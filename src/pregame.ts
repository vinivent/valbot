import type { App } from "./app.ts";
import { getMatch, kvSet, saveMatch } from "./db.ts";
import { AppError } from "./errors.ts";
import { analyzeGame, analyzePregame, type MatchReport } from "./match.ts";
import { sendOpenBotEvent } from "./openbot.ts";
import { type RiotApi, RiotHttpError } from "./riot/api.ts";
import type { Profiles } from "./profile.ts";
import type { RiotChat } from "./riot/chat.ts";
import { decodeValorantPresence } from "./riot/presence.ts";

export type LiveMatch = { puuid: string; account: string; state: string | null; matchId: string | null; analyzing: boolean; error: string | null; since: number };

const WEBHOOK_KEY = "openbot_webhook";
const JOB_TTL_MS = 15 * 60_000;
const SYNC_MS = 60_000;
const MATCH_ID_TRIES = 4;
const MATCH_ID_WAIT_MS = 1_500;
const PRIORITY: Record<string, number> = { PREGAME: 3, INGAME: 2, MENUS: 1 };

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const missing = (error: unknown): null => {
  if (error instanceof AppError && error.problem === "not_found") return null;
  throw error;
};

type Phase = "pregame" | "game";

export function createPregame(app: App, chatFor: (puuid: string) => RiotChat, profiles: Pick<Profiles, "standing">) {
  const depsFor = (api: RiotApi) => ({ api, db: app.db, content: app.content, standing: (puuid: string) => profiles.standing(puuid, api) });

  const jobs = new Map<string, Promise<MatchReport>>();
  const games = new Map<string, Promise<MatchReport | null>>();
  const live = new Map<string, LiveMatch>();
  const watched = new Set<string>();

  async function matchIdOf(api: RiotApi, phase: Phase): Promise<string> {
    try {
      return (await (phase === "pregame" ? api.pregamePlayer() : api.coreGamePlayer())).MatchID;
    } catch (error) {
      if (error instanceof RiotHttpError && error.status === 404) throw new AppError("not_found", phase === "pregame" ? "Você não está na seleção de agentes agora" : "Você não está em partida agora");
      throw error;
    }
  }

  const currentMatchId = (api: RiotApi) => matchIdOf(api, "pregame");

  async function waitMatchId(api: RiotApi, phase: Phase): Promise<string> {
    for (let i = 0; ; i++) {
      try {
        return await matchIdOf(api, phase);
      } catch (error) {
        if (i + 1 >= MATCH_ID_TRIES || !(error instanceof AppError)) throw error;
        await sleep(MATCH_ID_WAIT_MS);
      }
    }
  }

  function analyzeOnce(api: RiotApi, matchId: string): Promise<MatchReport> {
    let job = jobs.get(matchId);
    if (job) return job;
    job = analyzePregame(depsFor(api), matchId).then((report) => {
      saveMatch(app.db, report);
      return report;
    });
    jobs.set(matchId, job);
    job.catch(() => jobs.delete(matchId));
    setTimeout(() => jobs.delete(matchId), JOB_TTL_MS).unref();
    return job;
  }

  function analyzeGameOnce(api: RiotApi, matchId: string, pregameId: string | null): Promise<MatchReport | null> {
    let job = games.get(matchId);
    if (job) return job;
    job = (async () => {
      const pending = jobs.get(matchId) ?? (pregameId ? jobs.get(pregameId) : undefined);
      const base = (await pending?.catch(() => null)) ?? getMatch<MatchReport>(app.db, matchId) ?? (pregameId ? getMatch<MatchReport>(app.db, pregameId) : null);
      if (base?.enemies?.length) return base;
      const report = await analyzeGame(depsFor(api), matchId, base);
      if (report) saveMatch(app.db, report);
      return report;
    })();
    games.set(matchId, job);
    job.catch(() => games.delete(matchId));
    setTimeout(() => games.delete(matchId), JOB_TTL_MS).unref();
    return job;
  }

  function update(puuid: string, change: Partial<LiveMatch>): void {
    const before = live.get(puuid);
    if (before) live.set(puuid, { ...before, ...change });
  }

  async function detect(puuid: string): Promise<void> {
    update(puuid, { analyzing: true, error: null, matchId: null });
    try {
      const api = await app.apiFor(await app.accounts.session(puuid));
      const matchId = await waitMatchId(api, "pregame");
      update(puuid, { matchId });
      await analyzeOnce(api, matchId);
      update(puuid, { analyzing: false });
    } catch (error) {
      update(puuid, { analyzing: false, error: (error as Error).message });
      console.error("[partida]", (error as Error).message);
    }
  }

  async function detectGame(puuid: string): Promise<void> {
    const pregameId = live.get(puuid)?.matchId ?? null;
    update(puuid, { analyzing: true, error: null });
    try {
      const api = await app.apiFor(await app.accounts.session(puuid));
      const matchId = await waitMatchId(api, "game");
      const report = await analyzeGameOnce(api, matchId, pregameId);
      update(puuid, { analyzing: false, matchId: report?.matchId ?? pregameId, error: report ? null : "a partida não tem dois times" });
    } catch (error) {
      update(puuid, { analyzing: false, error: (error as Error).message });
      console.error("[partida]", (error as Error).message);
    }
  }

  function follow(puuid: string, account: string): void {
    watched.add(puuid);
    live.set(puuid, { puuid, account, state: null, matchId: null, analyzing: false, error: null, since: Date.now() });
    chatFor(puuid).watchSelf((presence) => {
      const game = presence?.games.find((g) => g.product === "valorant");
      const state = decodeValorantPresence(game?.payload)?.state ?? null;
      const before = live.get(puuid);
      if (!before || before.state === state) return;
      live.set(puuid, { ...before, state, since: Date.now() });
      console.log(`[partida] ${account}: ${state ?? "fora do jogo"}`);
      if (state === "PREGAME") void detect(puuid);
      if (state === "INGAME") void detectGame(puuid);
    });
  }

  function sync(): void {
    const accounts = app.accounts.list(app.accounts.ownerId());
    const current = new Set(accounts.map((a) => a.puuid));
    for (const account of accounts) if (!watched.has(account.puuid)) follow(account.puuid, `${account.name}#${account.tag}`);
    for (const puuid of watched) {
      if (current.has(puuid)) continue;
      chatFor(puuid).unwatchSelf();
      watched.delete(puuid);
      live.delete(puuid);
    }
  }

  function current(): LiveMatch | null {
    let best: LiveMatch | null = null;
    for (const entry of live.values()) {
      const rank = (e: LiveMatch) => (e.analyzing ? 4 : (PRIORITY[e.state ?? ""] ?? 0));
      if (!best || rank(entry) > rank(best) || (rank(entry) === rank(best) && entry.since > best.since)) best = entry;
    }
    return best;
  }

  return {
    currentMatchId,
    analyzeOnce,
    current,

    watch(): void {
      sync();
      setInterval(sync, SYNC_MS).unref();
    },

    async forBot(): Promise<MatchReport> {
      const playing = current();
      const active = playing?.state === "PREGAME" || playing?.state === "INGAME" ? playing : null;
      const puuid = active?.puuid ?? app.accounts.botPuuid();
      if (!puuid) throw new AppError("not_found", "Nenhuma conta da Riot conectada");
      const api = await app.apiFor(await app.accounts.session(puuid));
      if (active?.state === "PREGAME" && active.matchId) return analyzeOnce(api, active.matchId);
      const pregameId = await matchIdOf(api, "pregame").catch(missing);
      if (pregameId) return analyzeOnce(api, pregameId);
      const gameId = await matchIdOf(api, "game").catch(missing);
      const report = gameId ? await analyzeGameOnce(api, gameId, active?.matchId ?? null) : null;
      if (report) return report;
      throw new AppError("not_found", "Você não está na seleção de agentes nem numa partida com dois times agora");
    },

    async setWebhook(url: string, secret: string): Promise<{ saved: true; test: string }> {
      if (!url.startsWith("https://")) throw new AppError("invalid", "a URL do webhook precisa ser https");
      if (!secret.startsWith("whsec_")) throw new AppError("invalid", "o segredo do OpenBot começa com whsec_");
      kvSet(app.db, WEBHOOK_KEY, JSON.stringify({ url, secret }));
      try {
        await sendOpenBotEvent(url, secret, "valorant.pregame", { text: "✅ Teste do VALBOT: o chat está ligado." });
        return { saved: true, test: "enviado" };
      } catch (error) {
        return { saved: true, test: `falhou: ${(error as Error).message}` };
      }
    },
  };
}

export type Pregame = ReturnType<typeof createPregame>;
