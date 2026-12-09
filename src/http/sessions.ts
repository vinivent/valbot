import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { IncomingMessage } from "node:http";

const COOKIE = "vb_session";
const SESSION_DAYS = 30;
export const ACCOUNT_COOKIE = "vb_conta";
export const LOGIN_COOKIE = "vb_login";
export const LEGACY_OWNER = "owner";
const FULL = "all";
const MAX_SCOPE = 12;

export type Scope = string[] | null;
export type SessionInfo = { userId: string; scope: Scope };

export function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function createSessions(apiToken: string) {
  const key = createHmac("sha256", apiToken).update("valbot web session v1").digest();
  const sign = (payload: string) => createHmac("sha256", key).update(payload).digest("base64url");
  const fresh = (exp: string) => /^\d+$/.test(exp) && Number(exp) >= Date.now();

  function issue(userId: string, scope: Scope): string {
    const exp = String(Date.now() + SESSION_DAYS * 86_400_000);
    const body = `${userId}.${scope ? [...new Set(scope)].slice(-MAX_SCOPE).join("~") : FULL}.${exp}`;
    return `${body}.${sign(body)}`;
  }

  function read(value: string | undefined): SessionInfo | null {
    const parts = value?.split(".") ?? [];
    if (parts.length === 2) {
      const [exp, mac] = parts as [string, string];
      return fresh(exp) && safeEqual(mac, sign(exp)) ? { userId: LEGACY_OWNER, scope: null } : null;
    }
    if (parts.length !== 4) return null;
    const [user, scope, exp, mac] = parts as [string, string, string, string];
    if (!/^[\w-]+$/.test(user) || !/^[\w~-]+$/.test(scope) || !fresh(exp)) return null;
    if (!safeEqual(mac, sign(`${user}.${scope}.${exp}`))) return null;
    return { userId: user, scope: scope === FULL ? null : scope.split("~") };
  }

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

  return { issue, read, newCode, useCode };
}

export type Sessions = ReturnType<typeof createSessions>;

export function readCookie(req: IncomingMessage, name: string): string | undefined {
  for (const part of (req.headers.cookie ?? "").split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return v.join("=");
  }
  return undefined;
}

export function cookie(name: string, value: string, maxAgeSeconds: number, secure: boolean): string {
  return `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeconds}${secure ? "; Secure" : ""}`;
}

export const sessionCookie = (value: string, secure: boolean) => cookie(COOKIE, value, SESSION_DAYS * 86_400, secure);
export const accountCookie = (puuid: string, secure: boolean) => cookie(ACCOUNT_COOKIE, puuid, SESSION_DAYS * 86_400, secure);
export const clearCookies = (secure: boolean) => [COOKIE, ACCOUNT_COOKIE, LOGIN_COOKIE].map((name) => cookie(name, "", 0, secure));

export const sessionOf = (req: IncomingMessage, sessions: Sessions) => sessions.read(readCookie(req, COOKIE));

export function publicOrigin(req: IncomingMessage, configured?: string): string {
  if (configured) return configured.replace(/\/$/, "");
  const proto = (req.headers["x-forwarded-proto"] as string | undefined)?.split(",")[0]?.trim() ?? "http";
  return `${proto}://${req.headers.host ?? "localhost"}`;
}

export function sameOrigin(req: IncomingMessage): boolean {
  const origin = req.headers.origin;
  if (!origin) return req.headers["sec-fetch-site"] === undefined || req.headers["sec-fetch-site"] === "same-origin";
  try {
    return new URL(origin).host === req.headers.host;
  } catch {
    return false;
  }
}

export function clientIp(req: IncomingMessage): string {
  const forwarded = (req.headers["x-forwarded-for"] as string | undefined)?.split(",").pop()?.trim();
  return forwarded || req.socket.remoteAddress || "?";
}
