import type { IncomingMessage } from "node:http";
import type { Accounts } from "../accounts.ts";
import { AppError } from "../errors.ts";
import { canSee, currentViewer, type Viewer } from "../viewer.ts";
import type { Guard } from "./router.ts";
import { ACCOUNT_COOKIE, LEGACY_OWNER, readCookie, safeEqual, sameOrigin, type Sessions, sessionOf } from "./sessions.ts";

export const hasBearer = (req: IncomingMessage, token: string): boolean => safeEqual(req.headers.authorization ?? "", `Bearer ${token}`);

export function bearerOnly(token: string): Guard {
  return ({ req }) => {
    if (!hasBearer(req, token)) throw new AppError("unauthorized", "token inválido");
  };
}

export function platformAccess(token: string): Guard {
  return ({ req }) => {
    if (hasBearer(req, token)) return;
    if (!currentViewer()) throw new AppError("unauthorized", "Entre na plataforma primeiro.");
    if (req.method !== "GET" && !sameOrigin(req)) throw new AppError("forbidden", "Origem não permitida.");
  };
}

export function createViewers(token: string, sessions: Sessions, accounts: Accounts) {
  return (req: IncomingMessage): Viewer | null => {
    if (hasBearer(req, token)) return { userId: accounts.ownerId(), owner: true, puuid: accounts.botPuuid(), scope: null };
    const found = sessionOf(req, sessions);
    if (!found) return null;
    const userId = found.userId === LEGACY_OWNER ? accounts.ownerId() : found.userId;
    if (!accounts.hasUser(userId)) return null;
    const viewer: Viewer = { userId, owner: found.scope === null && accounts.isOwner(userId), puuid: null, scope: found.scope };
    const list = accounts.list(userId).filter((a) => canSee(viewer, a.puuid));
    const wanted = readCookie(req, ACCOUNT_COOKIE);
    viewer.puuid = (list.find((a) => a.puuid === wanted) ?? list[0])?.puuid ?? null;
    if (found.scope !== null && !list.length) return null;
    return viewer;
  };
}
