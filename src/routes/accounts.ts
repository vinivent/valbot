import type { IncomingMessage } from "node:http";
import type { App } from "../app.ts";
import { config } from "../config.ts";
import { AppError } from "../errors.ts";
import type { Logins } from "../http/logins.ts";
import { readJson, requireString } from "../http/io.ts";
import { type Guard, Router } from "../http/router.ts";
import {
  accountCookie,
  clearCookies,
  clientIp,
  cookie,
  LOGIN_COOKIE,
  publicOrigin,
  readCookie,
  sameOrigin,
  type Sessions,
  sessionCookie,
} from "../http/sessions.ts";
import { accountOf, AuthExpiredError, authorizeUrl, type Credentials, parseCookieInput, parsePastedRedirect, type SignedIn, sessionFromToken, signIn } from "../riot/auth.ts";
import { canSee, currentViewer } from "../viewer.ts";
import { isSecure } from "./public.ts";

const LOGIN_COOKIE_SECONDS = 15 * 60;

type Deps = { app: App; sessions: Sessions; logins: Logins };

export function loginRoutes({ app, sessions, logins }: Deps): Router {
  const { accounts } = app;
  const label = (s: SignedIn) => `${s.account.name}#${s.account.tag}`;

  function enter(req: IncomingMessage, signed: SignedIn, credentials: Credentials | undefined): string[] {
    const puuid = signed.session.puuid;
    const viewer = currentViewer();
    const existing = accounts.find(puuid);
    const userId = viewer?.userId ?? existing?.userId ?? accounts.createUser();
    if (existing && existing.userId !== userId && accounts.isOwner(existing.userId) && !viewer?.owner) {
      throw new AppError("forbidden", "Essa conta já está ligada a outro valbot.");
    }
    accounts.link(userId, puuid, signed.account, credentials);
    if (accounts.isOwner(userId) && app.login.get().status === "pending") app.login.done(label(signed));
    const secure = isSecure(req);
    const scope = viewer ? viewer.scope && [...viewer.scope, puuid] : [puuid];
    return [sessionCookie(sessions.issue(userId, scope), secure), accountCookie(puuid, secure), cookie(LOGIN_COOKIE, "", 0, secure)];
  }

  return new Router()
    .post("/api/login/start", async ({ req, res }) => {
      const add = (await readJson(req)).add === true;
      if (!sameOrigin(req)) throw new AppError("forbidden", "Origem não permitida.");
      const state = logins.start();
      res.setHeader("Set-Cookie", cookie(LOGIN_COOKIE, state, LOGIN_COOKIE_SECONDS, isSecure(req)));
      return { url: authorizeUrl(state, add) };
    })
    .post("/api/login/riot", async ({ req }) => {
      const body = await readJson(req);
      const state = requireString(body, "state");
      if (!logins.valid(state)) throw new AppError("invalid", "Esse login passou dos 15 minutos. Volte no valbot e clique em entrar de novo.");
      const jar = parseCookieInput(requireString(body, "cookie"));
      logins.attempt(clientIp(req));
      let signed: SignedIn;
      try {
        signed = await signIn({ jar });
      } catch (error) {
        throw error instanceof AuthExpiredError ? new AppError("unauthorized", "A Riot não aceitou essa sessão. Faça o login de novo.") : error;
      }
      const ticket = logins.ticket(state, signed);
      return { account: label(signed), next: `${publicOrigin(req, config.publicUrl)}/entrar/riot?ticket=${ticket}` };
    })
    .get("/entrar/riot", ({ req, res, url }) => {
      const signed = logins.redeem(url.searchParams.get("ticket") ?? "", readCookie(req, LOGIN_COOKIE));
      const secure = isSecure(req);
      const fail = (reason: string) => {
        res.writeHead(302, { Location: `/entrar?${reason}`, "Referrer-Policy": "no-referrer", "Set-Cookie": cookie(LOGIN_COOKIE, "", 0, secure) });
        res.end();
      };
      if (!signed) return fail("falhou=1");
      let cookies: string[];
      try {
        cookies = enter(req, signed, signed.credentials);
      } catch (error) {
        return fail(`erro=${encodeURIComponent((error as Error).message)}`);
      }
      res.writeHead(302, { Location: "/", "Referrer-Policy": "no-referrer", "Set-Cookie": cookies });
      res.end();
    })
    .post("/api/login/token", async ({ req, res }) => {
      const body = await readJson(req);
      if (!sameOrigin(req)) throw new AppError("forbidden", "Origem não permitida.");
      let signed: SignedIn;
      try {
        const { accessToken, expiresInSeconds } = parsePastedRedirect(requireString(body, "url"));
        logins.attempt(clientIp(req));
        const token = await sessionFromToken(accessToken, expiresInSeconds);
        signed = { session: token, account: await accountOf(token), credentials: { token } };
      } catch (error) {
        throw error instanceof AppError ? error : new AppError("invalid", (error as Error).message);
      }
      const puuid = signed.session.puuid;
      const viewer = currentViewer();
      const existing = accounts.find(puuid);
      const ours = !!viewer && existing?.userId === viewer.userId && canSee(viewer, puuid);
      const keepCookies = ours && existing?.expiresAt === null && (await accounts.session(puuid).then(() => true, () => false));
      res.setHeader("Set-Cookie", enter(req, signed, keepCookies ? undefined : signed.credentials));
      return { account: label(signed) };
    });
}

export function accountRoutes({ app }: Deps, guard: Guard): Router {
  const { accounts } = app;
  const viewer = () => {
    const found = currentViewer();
    if (!found) throw new AppError("unauthorized", "Entre na plataforma primeiro.");
    return found;
  };
  const visible = () => {
    const v = viewer();
    return accounts.list(v.userId).filter((a) => canSee(v, a.puuid));
  };
  const me = (active = viewer().puuid) => {
    const list = visible();
    return {
      owner: viewer().owner,
      active: list.some((a) => a.puuid === active) ? active : (list[0]?.puuid ?? null),
      accounts: list.map((a) => ({ puuid: a.puuid, name: a.name, tag: a.tag, expiresAt: a.expiresAt })),
    };
  };

  return new Router(guard)
    .get("/api/me", () => me())
    .put("/api/accounts/active", async ({ req, res }) => {
      const puuid = requireString(await readJson(req), "puuid");
      if (!visible().some((a) => a.puuid === puuid)) throw new AppError("not_found", "Essa conta não está no seu valbot.");
      res.setHeader("Set-Cookie", accountCookie(puuid, isSecure(req)));
      return me(puuid);
    })
    .delete("/api/accounts/:puuid", ({ req, res, params }) => {
      const { userId, owner, puuid: active } = viewer();
      const puuid = params.puuid!;
      if (!visible().some((a) => a.puuid === puuid)) throw new AppError("not_found", "Essa conta não está no seu valbot.");
      accounts.remove(userId, puuid);
      const left = visible().filter((a) => a.puuid !== puuid);
      if (!left.length && !owner) {
        res.setHeader("Set-Cookie", clearCookies(isSecure(req)));
        return { owner, active: null, accounts: [], loggedOut: true };
      }
      return me(puuid === active ? (left[0]?.puuid ?? null) : active);
    });
}
