import { config } from "../config.ts";
import { AppError } from "../errors.ts";
import { readJson, requireString } from "../http/io.ts";
import { Router } from "../http/router.ts";
import { clearSessionCookie, publicOrigin, recordFailure, safeEqual, type Sessions, sessionCookie, tooManyFailures } from "../http/sessions.ts";
import { serveWeb } from "../http/static.ts";

export function publicRoutes(sessions: Sessions): Router {
  const secure = (req: Parameters<typeof publicOrigin>[0]) => publicOrigin(req, config.publicUrl).startsWith("https:");

  return new Router()
    .get("/health", () => ({ ok: true }))
    .post("/api/session", async ({ req, res }) => {
      if (tooManyFailures()) throw new AppError("too_many", "Muitas tentativas. Espere uns minutos.");
      const token = requireString(await readJson(req), "token");
      if (!safeEqual(token, config.apiToken)) {
        recordFailure();
        throw new AppError("unauthorized", "Token errado.");
      }
      res.setHeader("Set-Cookie", sessionCookie(sessions.issue(), secure(req)));
      return { ok: true };
    })
    .delete("/api/session", ({ req, res }) => {
      res.setHeader("Set-Cookie", clearSessionCookie(secure(req)));
      return { ok: true };
    })
    .get("/entrar", ({ req, res, url }) => {
      if (!url.searchParams.has("code")) return void serveWeb(req, res, url.pathname);
      const ok = sessions.useCode(url.searchParams.get("code") ?? "");
      res.writeHead(302, {
        Location: ok ? "/" : "/entrar?expirado=1",
        "Referrer-Policy": "no-referrer",
        ...(ok ? { "Set-Cookie": sessionCookie(sessions.issue(), secure(req)) } : {}),
      });
      res.end();
    });
}
