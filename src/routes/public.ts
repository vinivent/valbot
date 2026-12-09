import type { IncomingMessage } from "node:http";
import type { Accounts } from "../accounts.ts";
import { config } from "../config.ts";
import { AppError } from "../errors.ts";
import { readJson, requireString } from "../http/io.ts";
import { Router } from "../http/router.ts";
import { clearCookies, clientIp, publicOrigin, safeEqual, type Sessions, sessionCookie } from "../http/sessions.ts";
import { createLimiter } from "../limiter.ts";
import { serveWeb } from "../http/static.ts";

export const isSecure = (req: IncomingMessage) => publicOrigin(req, config.publicUrl).startsWith("https:");

export function publicRoutes(sessions: Sessions, accounts: Accounts): Router {
  const failures = createLimiter(5, 30, 15 * 60_000);
  return new Router()
    .get("/health", () => ({ ok: true }))
    .post("/api/session", async ({ req, res }) => {
      const ip = clientIp(req);
      if (failures.full(ip)) throw new AppError("too_many", "Muitas tentativas. Espere uns minutos.");
      const token = requireString(await readJson(req), "token");
      if (!safeEqual(token, config.apiToken)) {
        failures.hit(ip);
        throw new AppError("unauthorized", "Token errado.");
      }
      res.setHeader("Set-Cookie", sessionCookie(sessions.issue(accounts.ownerId(), null), isSecure(req)));
      return { ok: true };
    })
    .delete("/api/session", ({ req, res }) => {
      res.setHeader("Set-Cookie", clearCookies(isSecure(req)));
      return { ok: true };
    })
    .get("/entrar", ({ req, res, url }) => {
      if (!url.searchParams.has("code")) return void serveWeb(req, res, url.pathname);
      const ok = sessions.useCode(url.searchParams.get("code") ?? "");
      res.writeHead(302, {
        Location: ok ? "/" : "/entrar?expirado=1",
        "Referrer-Policy": "no-referrer",
        ...(ok ? { "Set-Cookie": sessionCookie(sessions.issue(accounts.ownerId(), null), isSecure(req)) } : {}),
      });
      res.end();
    });
}
