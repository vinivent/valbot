import type { App } from "./app.ts";
import { kvSet, saveMatch } from "./db.ts";
import { AppError } from "./errors.ts";
import { analyzePregame, type MatchReport } from "./match.ts";
import { sendOpenBotEvent } from "./openbot.ts";
import { type RiotApi, RiotHttpError } from "./riot/api.ts";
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

export function createPregame(app: App, chatFor: (puuid: string) => RiotChat) {
  const jobs = new Map<string, Promise<MatchReport>>();
  const live = new Map<string, LiveMatch>();
  const watched = new Set<string>();

  async function currentMatchId(api: RiotApi): Promise<string> {
    try {
      return (await api.pregamePlayer()).MatchID;
    } catch (error) {
      if (error instanceof RiotHttpError && error.status === 404) throw new AppError("not_found", "Você não está na seleção de agentes agora");
      throw error;
    }
  }

  function analyzeOnce(api: RiotApi, matchId: string): Promise<MatchReport> {
    let job = jobs.get(matchId);
    if (job) return job;
    job = analyzePregame({ api, db: app.db, content: app.content }, matchId).then((report) => {
      saveMatch(app.db, report);
      return report;
    });
    jobs.set(matchId, job);
    job.catch(() => jobs.delete(matchId));
    setTimeout(() => jobs.delete(matchId), JOB_TTL_MS).unref();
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
      let matchId: string | null = null;
      for (let i = 0; !matchId; i++) {
        try {
          matchId = await currentMatchId(api);
        } catch (error) {
          if (i + 1 >= MATCH_ID_TRIES || !(error instanceof AppError)) throw error;
          await sleep(MATCH_ID_WAIT_MS);
        }
      }
      update(puuid, { matchId });
      await analyzeOnce(api, matchId);
      update(puuid, { analyzing: false });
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
      const puuid = playing?.state === "PREGAME" ? playing.puuid : app.accounts.botPuuid();
      if (!puuid) throw new AppError("not_found", "Nenhuma conta da Riot conectada");
      const api = await app.apiFor(await app.accounts.session(puuid));
      return analyzeOnce(api, playing?.state === "PREGAME" && playing.matchId ? playing.matchId : await currentMatchId(api));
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
