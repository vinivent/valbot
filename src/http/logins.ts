import { createHmac, randomBytes } from "node:crypto";
import { AppError } from "../errors.ts";
import type { SignedIn } from "../riot/auth.ts";
import { createLimiter } from "../limiter.ts";
import { safeEqual } from "./sessions.ts";

const STATE_TTL_MS = 15 * 60_000;
const TICKET_TTL_MS = 10 * 60_000;
const MAX_TICKETS = 200;

export function createLogins(secret: string) {
  const key = createHmac("sha256", secret).update("valbot login state v1").digest();
  const sign = (body: string) => createHmac("sha256", key).update(body).digest("base64url").slice(0, 22);
  const tickets = new Map<string, SignedIn & { exp: number; state: string }>();
  const attempts = createLimiter(8, 60, 60_000);

  return {
    start(): string {
      const body = `vb1.${randomBytes(12).toString("base64url")}.${(Date.now() + STATE_TTL_MS).toString(36)}`;
      return `${body}.${sign(body)}`;
    },
    valid(state: string): boolean {
      const parts = state.split(".");
      if (parts.length !== 4 || parts[0] !== "vb1") return false;
      const exp = parseInt(parts[2]!, 36);
      return Number.isFinite(exp) && exp > Date.now() && safeEqual(parts[3]!, sign(parts.slice(0, 3).join(".")));
    },
    attempt(ip: string): void {
      if (attempts.full(ip)) throw new AppError("too_many", "Muitas tentativas de login. Espere um minuto e tente de novo.");
      attempts.hit(ip);
    },
    ticket(state: string, signed: SignedIn): string {
      const now = Date.now();
      for (const [k, v] of tickets) if (v.exp < now) tickets.delete(k);
      if (tickets.size >= MAX_TICKETS) tickets.delete(tickets.keys().next().value!);
      const ticket = randomBytes(24).toString("base64url");
      tickets.set(ticket, { ...signed, state, exp: now + TICKET_TTL_MS });
      return ticket;
    },
    redeem(ticket: string, state: string | undefined): SignedIn | null {
      const found = tickets.get(ticket);
      tickets.delete(ticket);
      if (!found || found.exp < Date.now() || !state || !safeEqual(found.state, state)) return null;
      return { session: found.session, account: found.account, credentials: found.credentials };
    },
  };
}

export type Logins = ReturnType<typeof createLogins>;
