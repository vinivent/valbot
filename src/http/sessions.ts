import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { IncomingMessage } from "node:http";

const COOKIE = "vb_session";
const SESSION_DAYS = 30;

export function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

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

const failures: number[] = [];
export function tooManyFailures(): boolean {
  const since = Date.now() - 15 * 60_000;
  while (failures.length && failures[0]! < since) failures.shift();
  return failures.length >= 10;
}
export const recordFailure = () => failures.push(Date.now());
