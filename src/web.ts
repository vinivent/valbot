// Plataforma web: sessão por cookie, link de acesso único e os arquivos do site (web/dist).
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { existsSync, readFileSync, statSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { extname, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";

const COOKIE = "vb_session";
const SESSION_DAYS = 30;

export function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Sessão sem estado: validade + HMAC com uma chave derivada do VALBOT_TOKEN. Trocar o token derruba todas. */
export function createSessions(apiToken: string) {
  const key = createHmac("sha256", apiToken).update("valbot web session v1").digest();
  const sign = (exp: string) => createHmac("sha256", key).update(exp).digest("base64url");

  function issue(): string {
    const exp = String(Date.now() + SESSION_DAYS * 86_400_000);
    return `${exp}.${sign(exp)}`;
  }

  function valid(value: string | undefined): boolean {
    if (!value) return false;
    const [exp, mac] = value.split(".");
    if (!exp || !mac || !/^\d+$/.test(exp) || Number(exp) < Date.now()) return false;
    return safeEqual(mac, sign(exp));
  }

  // Links de acesso único que o bot manda no chat (/painel). Em memória, valem 10 min, uma vez só.
  const codes = new Map<string, number>();
  function newCode(): string {
    const now = Date.now();
    for (const [code, exp] of codes) if (exp < now) codes.delete(code);
    const code = randomBytes(24).toString("base64url");
    codes.set(code, now + 10 * 60_000);
    return code;
  }
  function useCode(code: string): boolean {
    const exp = codes.get(code);
    codes.delete(code);
    return exp !== undefined && exp > Date.now();
  }

  return { issue, valid, newCode, useCode };
}

export type Sessions = ReturnType<typeof createSessions>;

export function readCookie(req: IncomingMessage, name: string): string | undefined {
  for (const part of (req.headers.cookie ?? "").split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return v.join("=");
  }
  return undefined;
}

export function sessionCookie(value: string, secure: boolean): string {
  return `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DAYS * 86_400}${secure ? "; Secure" : ""}`;
}

export function clearSessionCookie(secure: boolean): string {
  return `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure ? "; Secure" : ""}`;
}

export const hasSession = (req: IncomingMessage, sessions: Sessions) => sessions.valid(readCookie(req, COOKIE));

/** Atrás do Caddy a conexão chega em http, mas o site é https. */
export function publicOrigin(req: IncomingMessage, configured?: string): string {
  if (configured) return configured.replace(/\/$/, "");
  const proto = (req.headers["x-forwarded-proto"] as string | undefined)?.split(",")[0]?.trim() ?? "http";
  return `${proto}://${req.headers.host ?? "localhost"}`;
}

/** Contra CSRF: pedido que muda algo e vem com cookie precisa ser do próprio site. */
export function sameOrigin(req: IncomingMessage): boolean {
  const origin = req.headers.origin;
  if (!origin) return req.headers["sec-fetch-site"] === undefined || req.headers["sec-fetch-site"] === "same-origin";
  try {
    return new URL(origin).host === req.headers.host;
  } catch {
    return false;
  }
}

// Tentativas erradas de token: no máximo 10 a cada 15 min.
const failures: number[] = [];
export function tooManyFailures(): boolean {
  const since = Date.now() - 15 * 60_000;
  while (failures.length && failures[0]! < since) failures.shift();
  return failures.length >= 10;
}
export const recordFailure = () => failures.push(Date.now());

const DIST = fileURLToPath(new URL("../web/dist/", import.meta.url));
const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json",
  ".txt": "text/plain; charset=utf-8",
};

const CSP = [
  "default-src 'self'",
  "img-src 'self' data: https://media.valorant-api.com",
  "media-src https://valorant.dyn.riotcdn.net https://media.valorant-api.com",
  "style-src 'self' 'unsafe-inline'",
  "script-src 'self'",
  "font-src 'self'",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "form-action 'self'",
].join("; ");

/** Rotas do site (o React cuida delas). Ficam fora do caminho das rotas do bot. */
const PAGES = /^\/(?:|loja|favoritas|colecao|partidas|skin\/[\w-]+|entrar)\/?$/;

/** Serve um arquivo de web/dist, ou o index.html pras páginas do site. Devolve false se não for do site. */
export function serveWeb(req: IncomingMessage, res: ServerResponse, pathname: string): boolean {
  if (req.method !== "GET" && req.method !== "HEAD") return false;
  let file: string | null = null;
  if (PAGES.test(pathname)) file = `${DIST}index.html`;
  else if (pathname.startsWith("/assets/") || /^\/[\w.-]+\.(?:svg|png|ico|webmanifest|txt)$/.test(pathname)) {
    const resolved = normalize(`${DIST}${decodeURIComponent(pathname.slice(1))}`);
    if (resolved.startsWith(DIST) && !resolved.slice(DIST.length).split(sep).includes("..")) file = resolved;
  }
  if (!file || !existsSync(file) || !statSync(file).isFile()) {
    if (file && PAGES.test(pathname)) {
      res.writeHead(503, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("O site ainda não foi gerado (npm run web:build).");
      return true;
    }
    return false;
  }
  const isHtml = file.endsWith(".html");
  res.writeHead(200, {
    "Content-Type": TYPES[extname(file)] ?? "application/octet-stream",
    "Cache-Control": file.includes(`${sep}assets${sep}`) ? "public, max-age=31536000, immutable" : "no-cache",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    ...(isHtml ? { "Content-Security-Policy": CSP, "X-Frame-Options": "DENY" } : {}),
  });
  res.end(req.method === "HEAD" ? undefined : readFileSync(file));
  return true;
}
