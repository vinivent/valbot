import https from "node:https";

const REAUTH_URL =
  "https://auth.riotgames.com/authorize?redirect_uri=https%3A%2F%2Fplayvalorant.com%2Fopt_in" +
  "&client_id=play-valorant-web-prod&response_type=token%20id_token&nonce=1&scope=account%20openid";

export const authorizeUrl = (state: string, fresh: boolean) => `${REAUTH_URL}&state=${encodeURIComponent(state)}${fresh ? "&prompt=login" : ""}`;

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
const TOKEN_TTL_MS = 55 * 60_000;
const TOKEN_MARGIN_MS = 60_000;

export class AuthExpiredError extends Error {}

export type Session = { accessToken: string; entitlementsToken: string; puuid: string };
export type CookieJar = Record<string, string>;
export type Credentials = { jar: CookieJar } | { token: Session & { expiresAt: number } };
export type CredentialStore = { load(): Credentials | null; save(credentials: Credentials): void };
export type RiotAccount = { name: string; tag: string };
type RawResponse = { status: number; headers: Record<string, string | string[] | undefined>; body: string };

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

export function parsePastedRedirect(input: string): { accessToken: string; expiresInSeconds: number } {
  const text = input.trim();
  const fragment = text.includes("#") ? text.slice(text.indexOf("#") + 1) : text.includes("?") ? text.slice(text.indexOf("?") + 1) : text;
  const params = new URLSearchParams(fragment);
  const accessToken = params.get("access_token");
  if (!accessToken) throw new Error("Esse endereço não tem o access_token. Copie o endereço inteiro da página em que a Riot parou, começando com https://playvalorant.com/opt_in#");
  const expires = Number(params.get("expires_in"));
  return { accessToken, expiresInSeconds: Number.isFinite(expires) && expires > 0 ? Math.min(expires, 3600) : 3600 };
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

async function sessionFor(accessToken: string): Promise<Session> {
  const [{ entitlements_token }, { sub }] = await Promise.all([
    authJson<{ entitlements_token: string }>("POST", "https://entitlements.auth.riotgames.com/api/token/v1", accessToken),
    authJson<{ sub: string }>("GET", "https://auth.riotgames.com/userinfo", accessToken),
  ]);
  return { accessToken, entitlementsToken: entitlements_token, puuid: sub };
}

export async function accountOf(session: Session): Promise<RiotAccount> {
  const info = await authJson<{ acct?: { game_name?: string; tag_line?: string } }>("GET", "https://auth.riotgames.com/userinfo", session.accessToken);
  return { name: info.acct?.game_name ?? "?", tag: info.acct?.tag_line ?? "?" };
}

export async function sessionFromToken(accessToken: string, expiresInSeconds: number): Promise<Session & { expiresAt: number }> {
  try {
    return { ...(await sessionFor(accessToken)), expiresAt: Date.now() + expiresInSeconds * 1000 - TOKEN_MARGIN_MS };
  } catch {
    throw new AuthExpiredError("A Riot não aceitou esse endereço. Ele vale só 1 hora: faça o login de novo e cole o endereço novo.");
  }
}

export function memoryStore(initial: Credentials): CredentialStore & { current(): Credentials } {
  let value = initial;
  return { load: () => value, save: (next) => (value = next), current: () => value };
}

export class RiotAuth {
  #store: CredentialStore;
  #session?: Session & { expiresAt: number };
  #pending?: Promise<Session>;

  constructor(store: CredentialStore) {
    this.#store = store;
  }

  async getSession(): Promise<Session> {
    if (this.#session && this.#session.expiresAt > Date.now()) return this.#session;
    this.#pending ??= this.#refresh().finally(() => (this.#pending = undefined));
    return this.#pending;
  }

  async #refresh(): Promise<Session> {
    const saved = this.#store.load();
    if (!saved) throw new AuthExpiredError("Nenhuma conta da Riot conectada");
    if ("token" in saved) {
      if (saved.token.expiresAt <= Date.now()) throw new AuthExpiredError("O login colado vale 1 hora e já passou");
      this.#session = saved.token;
      return saved.token;
    }
    const jar = { ...saved.jar };
    const cookie = Object.entries(jar).map(([k, v]) => `${k}=${v}`).join("; ");

    const res = await riotAuthRequest("GET", REAUTH_URL, { Cookie: cookie });
    if (res.status === 403) throw new Error("auth.riotgames.com recusou a conexão (403). Provável bloqueio de TLS ou do IP da VPS.");
    if (res.status < 300 || res.status >= 400) throw new Error(`Reauth inesperado: HTTP ${res.status}`);
    const accessToken = parseTokenRedirect(res.headers.location as string | undefined);

    applySetCookie(jar, res.headers["set-cookie"] as string[] | undefined);
    this.#store.save({ jar });

    this.#session = { ...(await sessionFor(accessToken)), expiresAt: Date.now() + TOKEN_TTL_MS };
    return this.#session;
  }
}

export type SignedIn = { session: Session; account: RiotAccount; credentials: Credentials };

export async function signIn(credentials: Credentials): Promise<SignedIn> {
  const store = memoryStore(credentials);
  const session = await new RiotAuth(store).getSession();
  return { session, account: await accountOf(session), credentials: store.current() };
}
