// Agente do PC (Windows). Fica de olho na API local do Valorant e avisa a VPS quando
// você entra na seleção de agentes. Só conversa com 127.0.0.1 e com a sua VPS: nada de polling na Riot.
// Também atende o pedido de /login vindo do chat, abrindo o navegador pra você logar na Riot.
import { existsSync, readFileSync } from "node:fs";
import https from "node:https";
import { dirname, join } from "node:path";
import { type AgentConfig, runLogin } from "./login.ts";
import { type Lockfile, type Presence, parseLockfile, sessionLoopState } from "./presence.ts";

function loadConfig(): AgentConfig & { intervalSeconds?: number } {
  const candidates = [
    process.env.VALBOT_AGENT_CONFIG,
    join(dirname(process.execPath), "valbot-agent.json"),
    join(process.cwd(), "valbot-agent.json"),
  ].filter((p): p is string => !!p);
  const path = candidates.find((p) => existsSync(p));
  if (!path) throw new Error(`Não achei o valbot-agent.json. Procurei em:\n  ${candidates.join("\n  ")}`);
  const config = JSON.parse(readFileSync(path, "utf8")) as AgentConfig & { intervalSeconds?: number };
  if (!config.url || !config.token) throw new Error(`${path} precisa de "url" e "token"`);
  return config;
}

const LOCKFILE = process.env.VALBOT_LOCKFILE ?? join(process.env.LOCALAPPDATA ?? "", "Riot Games", "Riot Client", "Config", "lockfile");

/** GET na API local do client. O certificado é autoassinado, então só aqui a verificação fica desligada. */
function local<T>(lock: Lockfile, path: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const req = https.get(
      {
        host: "127.0.0.1",
        port: lock.port,
        path,
        rejectUnauthorized: false,
        headers: { Authorization: `Basic ${Buffer.from(`riot:${lock.password}`).toString("base64")}` },
        timeout: 5_000,
      },
      (res) => {
        let data = "";
        res.setEncoding("utf8");
        res.on("data", (c: string) => (data += c));
        res.on("end", () => (res.statusCode === 200 ? resolve(JSON.parse(data) as T) : reject(new Error(`${path} → HTTP ${res.statusCode}`))));
      },
    );
    req.on("timeout", () => req.destroy(new Error(`timeout em ${path}`)));
    req.on("error", reject);
  });
}

type LocalTokens = { accessToken: string; token: string; subject: string };

const log = (msg: string) => console.log(`[${new Date().toLocaleTimeString("pt-BR")}] ${msg}`);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const base = (config: AgentConfig) => config.url.replace(/\/$/, "");

async function reportPregame(config: AgentConfig, lock: Lockfile): Promise<void> {
  const tokens = await local<LocalTokens>(lock, "/entitlements/v1/token");
  const res = await fetch(`${base(config)}/pregame`, {
    method: "POST",
    headers: { Authorization: `Bearer ${config.token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ puuid: tokens.subject, accessToken: tokens.accessToken, entitlementsToken: tokens.token }),
    signal: AbortSignal.timeout(90_000),
  });
  const body = (await res.json().catch(() => ({}))) as { text?: string; error?: string; pushed?: boolean; pushError?: string };
  if (!res.ok) throw new Error(`VPS respondeu ${res.status}: ${body.error ?? "sem detalhe"}`);
  log(`Análise enviada${body.pushed ? " pro OpenBot" : ` (sem OpenBot: ${body.pushError ?? "webhook não configurado"})`}:\n${body.text}`);
}

/** Se o chat pediu /login, a VPS marca o pedido; aqui a gente pega e abre o navegador. */
async function handleLoginRequest(config: AgentConfig): Promise<void> {
  try {
    const res = await fetch(`${base(config)}/login/pending`, { headers: { Authorization: `Bearer ${config.token}` }, signal: AbortSignal.timeout(8_000) });
    if (!res.ok) return;
    const { pending } = (await res.json()) as { pending: boolean };
    if (!pending) return;
    log("Pedido de login recebido do chat.");
    await runLogin(config, log);
  } catch (error) {
    if (!(error instanceof Error && /fetch|timeout|ECONN/i.test(error.message))) log(`Login falhou: ${(error as Error).message}`);
  }
}

async function watch(config: AgentConfig & { intervalSeconds?: number }): Promise<void> {
  const interval = (config.intervalSeconds ?? 3) * 1000;
  log(`valbot-agent ligado. VPS: ${config.url}`);

  let last: string | null = null;
  let puuid: { port: number; value: string } | undefined;
  for (;;) {
    await handleLoginRequest(config); // funciona mesmo com o jogo fechado

    if (!existsSync(LOCKFILE)) {
      if (last !== "OFFLINE") log("Riot Client fechado. Esperando...");
      last = "OFFLINE";
      await sleep(10_000);
      continue;
    }
    try {
      const lock = parseLockfile(readFileSync(LOCKFILE, "utf8"));
      if (puuid?.port !== lock.port) puuid = { port: lock.port, value: (await local<LocalTokens>(lock, "/entitlements/v1/token")).subject };
      const { presences } = await local<{ presences: Presence[] }>(lock, "/chat/v4/presences");
      const state = sessionLoopState(presences, puuid.value) ?? "SEM_VALORANT";
      if (state !== last) log(`Estado: ${state}`);
      if (state === "PREGAME" && last !== "PREGAME") {
        reportPregame(config, lock).catch((e: Error) => log(`Falhou ao avisar a VPS: ${e.message}`));
      }
      last = state;
    } catch (error) {
      log(`Erro lendo o client: ${(error as Error).message}`);
      last = null;
      puuid = undefined;
      await sleep(5_000);
    }
    await sleep(interval);
  }
}

async function main(): Promise<void> {
  const config = loadConfig();
  // `valbot-agent login`: abre o navegador agora, pro primeiro login ou pra reconectar na mão.
  if (process.argv[2] === "login") {
    await runLogin(config, log);
    return;
  }
  await watch(config);
}

main().catch(async (error: Error) => {
  console.error(error.message);
  process.exitCode = 1;
  await sleep(60_000); // dá tempo de ler o erro antes da janela fechar
});
