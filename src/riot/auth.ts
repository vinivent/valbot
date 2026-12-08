import https from "node:https";
import { type Db, kvGet, kvSet } from "../db.ts";

const REAUTH_URL =
  "https://auth.riotgames.com/authorize?redirect_uri=https%3A%2F%2Fplayvalorant.com%2Fopt_in" +
  "&client_id=play-valorant-web-prod&response_type=token%20id_token&nonce=1&scope=account%20openid";

// O auth.riotgames.com costuma devolver 403 pra impressão TLS padrão do Node; essa lista de cifras imita o client.
const tlsAgent = new https.Agent({
  ciphers: [
    "TLS_CHACHA20_POLY1305_SHA256",
    "TLS_AES_128_GCM_SHA256",
    "TLS_AES_256_GCM_SHA384",
    "TLS_ECDHE_ECDSA_WITH_CHACHA20_POLY1305_SHA256",
  ].join(":"),
  honorCipherOrder: true,
  minVersion: "TLSv1.2",
});
const USER_AGENT = "RiotClient/99.0.0.0000000.0000000 rso-auth (Windows;10;;Professional, x64)";
const COOKIES_KEY = "riot_cookies";
const TOKEN_TTL_MS = 55 * 60_000; // o access_token dura 1h

export class AuthExpiredError extends Error {}

export type Session = { accessToken: string; entitlementsToken: string; puuid: string };
type CookieJar = Record<string, string>;
type RawResponse = { status: number; headers: Record<string, string | string[] | undefined>; body: string };

/** Aceita só o valor do ssid, "ssid=...", ou o header Cookie inteiro (melhor: dura mais). */
export function parseCookieInput(input: string): CookieJar {
  const text = input.trim().replace(/^cookie:\s*/i, "");
  if (!text.includes("=")) return { ssid: text };
  const jar: CookieJar = {};
  for (const part of text.split(";")) {
    const i = part.indexOf("=");
    if (i > 0) jar[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  }
  if (!jar.ssid) throw new Error("O cookie colado não tem ssid");
  return jar;
}

/** A Riot gira os cookies a cada reauth; guardar os novos estende a sessão. */
export function applySetCookie(jar: CookieJar, setCookie: string[] | undefined): void {
  for (const line of setCookie ?? []) {
    const pair = line.split(";")[0] ?? "";
    const i = pair.indexOf("=");
    if (i <= 0) continue;
    const name = pair.slice(0, i).trim();
    const value = pair.slice(i + 1).trim();
    if (value) jar[name] = value;
  }
}

export function parseTokenRedirect(location: string | undefined): string {
  if (!location) throw new AuthExpiredError("A Riot não devolveu redirect no reauth");
  const url = new URL(location);
  const token = new URLSearchParams(url.hash.slice(1)).get("access_token");
  if (!token) throw new AuthExpiredError(`Cookie da Riot expirou (redirect para ${url.host})`);
  return token;
}

function riotAuthRequest(method: string, url: string, headers: Record<string, string>, body?: string): Promise<RawResponse> {
  return new Promise((resolve, reject) => {
    const req = https.request(url, { method, agent: tlsAgent, headers: { "User-Agent": USER_AGENT, ...headers }, timeout: 15_000 }, (res) => {
      let data = "";
      res.setEncoding("utf8");
      res.on("data", (chunk: string) => (data += chunk));
      res.on("end", () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body: data }));
    });
    req.on("timeout", () => req.destroy(new Error(`Timeout em ${url}`)));
    req.on("error", reject);
    req.end(body);
  });
}

async function authJson<T>(method: string, url: string, accessToken: string): Promise<T> {
  const res = await riotAuthRequest(method, url, { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" }, method === "POST" ? "{}" : undefined);
  if (res.status !== 200) throw new Error(`${method} ${new URL(url).host}${new URL(url).pathname} → HTTP ${res.status}`);
  return JSON.parse(res.body) as T;
}

/** Sessão da Riot na VPS a partir do cookie salvo. Não guarda senha em lugar nenhum. */
export class RiotAuth {
  #db: Db;
  #session?: Session & { expiresAt: number };
  #pending?: Promise<Session>;

  constructor(db: Db) {
    this.#db = db;
  }

  setCookies(input: string): void {
    kvSet(this.#db, COOKIES_KEY, JSON.stringify(parseCookieInput(input)));
    this.#session = undefined;
  }

  async getSession(): Promise<Session> {
    if (this.#session && this.#session.expiresAt > Date.now()) return this.#session;
    this.#pending ??= this.#reauth().finally(() => (this.#pending = undefined));
    return this.#pending;
  }

  async accountName(): Promise<string> {
    const { accessToken } = await this.getSession();
    const info = await authJson<{ acct?: { game_name?: string; tag_line?: string } }>("GET", "https://auth.riotgames.com/userinfo", accessToken);
    return `${info.acct?.game_name ?? "?"}#${info.acct?.tag_line ?? "?"}`;
  }

  async #reauth(): Promise<Session> {
    const saved = kvGet(this.#db, COOKIES_KEY);
    if (!saved) throw new AuthExpiredError("Nenhum cookie da Riot salvo");
    const jar = JSON.parse(saved) as CookieJar;
    const cookie = Object.entries(jar).map(([k, v]) => `${k}=${v}`).join("; ");

    const res = await riotAuthRequest("GET", REAUTH_URL, { Cookie: cookie });
    if (res.status === 403) throw new Error("auth.riotgames.com recusou a conexão (403). Provável bloqueio de TLS ou do IP da VPS.");
    if (res.status < 300 || res.status >= 400) throw new Error(`Reauth inesperado: HTTP ${res.status}`);
    const accessToken = parseTokenRedirect(res.headers.location as string | undefined);

    applySetCookie(jar, res.headers["set-cookie"] as string[] | undefined);
    kvSet(this.#db, COOKIES_KEY, JSON.stringify(jar));

    const { entitlements_token } = await authJson<{ entitlements_token: string }>("POST", "https://entitlements.auth.riotgames.com/api/token/v1", accessToken);
    const { sub } = await authJson<{ sub: string }>("GET", "https://auth.riotgames.com/userinfo", accessToken);
    this.#session = { accessToken, entitlementsToken: entitlements_token, puuid: sub, expiresAt: Date.now() + TOKEN_TTL_MS };
    return this.#session;
  }
}
