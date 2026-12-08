// Login da Riot sem entregar a senha pra ninguém: o agente abre o seu navegador
// (Chrome ou Edge) na tela de login real da Riot, numa janela que ele controla pelo
// DevTools Protocol, e lê o cookie da sessão quando o login termina. A senha vai só pra Riot.
import { type ChildProcess, spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export type AgentConfig = { url: string; token: string };
export type CdpCookie = { name: string; value: string; domain: string };
type Log = (msg: string) => void;

const AUTHORIZE_URL =
  "https://auth.riotgames.com/authorize?redirect_uri=https%3A%2F%2Fplayvalorant.com%2Fopt_in" +
  "&client_id=play-valorant-web-prod&response_type=token%20id_token&nonce=1&scope=account%20openid";

/** Cookies que o reauth manda pra auth.riotgames.com: os de auth.riotgames.com e os de .riotgames.com. */
export function buildCookieString(cookies: CdpCookie[]): string {
  const wanted = cookies
    .map((c) => ({ name: c.name, value: c.value, dom: c.domain.replace(/^\./, "") }))
    .filter((c) => c.dom === "riotgames.com" || c.dom === "auth.riotgames.com")
    .sort((a, b) => b.dom.length - a.dom.length); // host-específico na frente
  const jar = new Map<string, string>();
  for (const c of wanted) if (c.value && !jar.has(c.name)) jar.set(c.name, c.value);
  return [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
}

export function hasSession(cookies: CdpCookie[]): boolean {
  return cookies.some((c) => c.name === "ssid" && c.domain.replace(/^\./, "").endsWith("riotgames.com") && c.value.length > 20);
}

function findBrowser(): { path: string; name: string } {
  const override = process.env.VALBOT_BROWSER;
  if (override) {
    if (!existsSync(override)) throw new Error(`VALBOT_BROWSER aponta pra um arquivo que não existe: ${override}`);
    return { path: override, name: "navegador" };
  }
  const pf = process.env.ProgramFiles ?? "C:\\Program Files";
  const pf86 = process.env["ProgramFiles(x86)"] ?? "C:\\Program Files (x86)";
  const local = process.env.LOCALAPPDATA ?? "";
  const candidates: [string, string][] = [
    [join(pf, "Google\\Chrome\\Application\\chrome.exe"), "Chrome"],
    [join(pf86, "Google\\Chrome\\Application\\chrome.exe"), "Chrome"],
    [join(local, "Google\\Chrome\\Application\\chrome.exe"), "Chrome"],
    [join(pf86, "Microsoft\\Edge\\Application\\msedge.exe"), "Edge"],
    [join(pf, "Microsoft\\Edge\\Application\\msedge.exe"), "Edge"],
    // macOS, pra testar o login fora do PC
    ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "Chrome"],
    ["/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge", "Edge"],
  ];
  const found = candidates.find(([p]) => existsSync(p));
  if (!found) throw new Error("Não achei o Chrome nem o Edge. Instale um, ou aponte VALBOT_BROWSER pro .exe do navegador.");
  return { path: found[0], name: found[1] };
}

/** Cliente mínimo do Chrome DevTools Protocol sobre um WebSocket. */
class Cdp {
  #ws: WebSocket;
  #id = 0;
  #pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();

  constructor(ws: WebSocket) {
    this.#ws = ws;
    ws.addEventListener("message", (event) => {
      const msg = JSON.parse(String((event as MessageEvent).data)) as { id?: number; result?: unknown; error?: { message: string } };
      if (msg.id === undefined) return;
      const waiter = this.#pending.get(msg.id);
      if (!waiter) return;
      this.#pending.delete(msg.id);
      if (msg.error) waiter.reject(new Error(msg.error.message));
      else waiter.resolve(msg.result);
    });
  }

  send<T>(method: string, params: Record<string, unknown> = {}): Promise<T> {
    const id = ++this.#id;
    return new Promise<T>((resolve, reject) => {
      this.#pending.set(id, { resolve: resolve as (v: unknown) => void, reject });
      this.#ws.send(JSON.stringify({ id, method, params }));
    });
  }

  cookies(): Promise<CdpCookie[]> {
    return this.send<{ cookies: CdpCookie[] }>("Storage.getCookies").then((r) => r.cookies);
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function waitForDebugPort(profile: string, child: ChildProcess): Promise<number> {
  const file = join(profile, "DevToolsActivePort");
  for (let i = 0; i < 40; i++) {
    if (child.exitCode !== null) throw new Error("O navegador fechou antes de abrir.");
    if (existsSync(file)) {
      const port = Number(readFileSync(file, "utf8").split("\n")[0]);
      if (port) return port;
    }
    await sleep(500);
  }
  throw new Error("O navegador não habilitou a depuração a tempo.");
}

function openWs(url: string): Promise<WebSocket> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    ws.addEventListener("open", () => resolve(ws), { once: true });
    ws.addEventListener("error", () => reject(new Error("Falha ao conectar no navegador (CDP).")), { once: true });
  });
}

/** O login terminou quando a Riot redireciona com o access_token no endereço (a página de destino dá 404, normal). */
export function loginFinished(pageUrls: string[]): boolean {
  return pageUrls.some((url) => url.includes("access_token="));
}

async function pageUrls(port: number): Promise<string[]> {
  try {
    const pages = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()) as { type: string; url: string }[];
    return pages.filter((p) => p.type === "page").map((p) => p.url);
  } catch {
    return [];
  }
}

async function pollForSession(cdp: Cdp, port: number, child: ChildProcess, log: Log): Promise<string> {
  const deadline = Date.now() + 5 * 60_000;
  let warned = false;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error("A janela do navegador foi fechada antes do login terminar.");
    const cookies = await cdp.cookies().catch(() => [] as CdpCookie[]);
    if (hasSession(cookies) || loginFinished(await pageUrls(port))) {
      log("Login detectado. Lendo o cookie...");
      await sleep(2_000); // deixa o resto dos cookies assentarem
      const final = await cdp.cookies();
      if (!hasSession(final)) {
        const names = [...new Set(final.filter((c) => c.domain.includes("riotgames.com")).map((c) => `${c.name}@${c.domain}`))];
        throw new Error(`O login funcionou, mas a Riot não mandou o cookie ssid. Cookies que vieram: ${names.join(", ") || "nenhum"}`);
      }
      return buildCookieString(final);
    }
    if (!warned) {
      log("Faça o login na janela que abriu (com 2FA/captcha, se pedir). Esperando...");
      warned = true;
    }
    await sleep(1_000);
  }
  throw new Error("Tempo esgotado esperando o login (5 min).");
}

/** Abre o navegador, deixa você logar e devolve o cookie da sessão da Riot. */
export async function captureRiotCookie(log: Log): Promise<string> {
  const browser = findBrowser();
  const profile = mkdtempSync(join(tmpdir(), "valbot-login-"));
  log(`Abrindo o ${browser.name}...`);
  const child = spawn(
    browser.path,
    [
      `--user-data-dir=${profile}`,
      "--no-first-run",
      "--no-default-browser-check",
      "--remote-debugging-port=0",
      "--remote-allow-origins=*",
      "--new-window",
      AUTHORIZE_URL,
    ],
    { stdio: "ignore", windowsHide: false },
  );
  let ws: WebSocket | undefined;
  try {
    const port = await waitForDebugPort(profile, child);
    const { webSocketDebuggerUrl } = (await (await fetch(`http://127.0.0.1:${port}/json/version`)).json()) as { webSocketDebuggerUrl: string };
    ws = await openWs(webSocketDebuggerUrl);
    return await pollForSession(new Cdp(ws), port, child, log);
  } finally {
    ws?.close();
    child.kill();
    try {
      rmSync(profile, { recursive: true, force: true });
    } catch {}
  }
}

/** Fluxo completo: captura o cookie e manda pra VPS, que confirma a conta. */
export async function runLogin(config: AgentConfig, log: Log): Promise<void> {
  const cookie = await captureRiotCookie(log);
  log("Cookie capturado. Mandando pra VPS...");
  const res = await fetch(`${config.url.replace(/\/$/, "")}/cookie`, {
    method: "POST",
    headers: { Authorization: `Bearer ${config.token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ cookie }),
    signal: AbortSignal.timeout(30_000),
  });
  const body = (await res.json().catch(() => ({}))) as { account?: string; error?: string };
  if (!res.ok) throw new Error(`A VPS recusou o cookie: ${body.error ?? `HTTP ${res.status}`}`);
  log(`Pronto! Conectado como ${body.account}.`);
}
