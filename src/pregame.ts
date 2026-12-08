import type { App } from "./app.ts";
import { config } from "./config.ts";
import { kvGet, kvSet, saveMatch } from "./db.ts";
import { AppError } from "./errors.ts";
import { analyzePregame, type MatchReport } from "./match.ts";
import { sendOpenBotEvent } from "./openbot.ts";
import { type RiotApi, RiotHttpError } from "./riot/api.ts";

type Webhook = { url: string; secret: string };
type Delivery = { report: MatchReport; pushed: boolean; pushError?: string };

const WEBHOOK_KEY = "openbot_webhook";
const JOB_TTL_MS = 15 * 60_000;

export function createPregame(app: App) {
  const jobs = new Map<string, Promise<Delivery>>();

  function webhook(): Webhook | null {
    const saved = kvGet(app.db, WEBHOOK_KEY);
    if (saved) return JSON.parse(saved) as Webhook;
    if (config.openbotWebhookUrl && config.openbotWebhookSecret) return { url: config.openbotWebhookUrl, secret: config.openbotWebhookSecret };
    return null;
  }

  async function analyze(api: RiotApi, matchId: string): Promise<MatchReport> {
    const report = await analyzePregame({ api, db: app.db, content: app.content }, matchId);
    saveMatch(app.db, report);
    return report;
  }

  async function deliver(api: RiotApi, matchId: string): Promise<Delivery> {
    const report = await analyze(api, matchId);
    const target = webhook();
    if (!target) return { report, pushed: false };
    try {
      await sendOpenBotEvent(target.url, target.secret, "valorant.pregame", report);
      return { report, pushed: true };
    } catch (error) {
      console.error("[openbot]", error);
      return { report, pushed: false, pushError: (error as Error).message };
    }
  }

  return {
    async currentMatchId(api: RiotApi): Promise<string> {
      try {
        return (await api.pregamePlayer()).MatchID;
      } catch (error) {
        if (error instanceof RiotHttpError && error.status === 404) throw new AppError("not_found", "Você não está na seleção de agentes agora");
        throw error;
      }
    },

    analyze,

    analyzeAndPush(api: RiotApi, matchId: string): Promise<Delivery> {
      let job = jobs.get(matchId);
      if (job) return job;
      job = deliver(api, matchId);
      jobs.set(matchId, job);
      job.catch(() => jobs.delete(matchId));
      setTimeout(() => jobs.delete(matchId), JOB_TTL_MS).unref();
      return job;
    },

    async setWebhook(url: string, secret: string): Promise<{ saved: true; test: string }> {
      if (!url.startsWith("https://")) throw new AppError("invalid", "a URL do webhook precisa ser https");
      if (!secret.startsWith("whsec_")) throw new AppError("invalid", "o segredo do OpenBot começa com whsec_");
      kvSet(app.db, WEBHOOK_KEY, JSON.stringify({ url, secret }));
      try {
        await sendOpenBotEvent(url, secret, "valorant.pregame", { text: "✅ Teste do valbot: os avisos de partida vão chegar neste chat." });
        return { saved: true, test: "enviado" };
      } catch (error) {
        return { saved: true, test: `falhou: ${(error as Error).message}` };
      }
    },
  };
}

export type Pregame = ReturnType<typeof createPregame>;
