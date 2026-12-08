import type { IncomingMessage } from "node:http";
import { AppError } from "../errors.ts";
import type { Guard } from "./router.ts";
import { hasSession, safeEqual, sameOrigin, type Sessions } from "./sessions.ts";

export const hasBearer = (req: IncomingMessage, token: string): boolean => safeEqual(req.headers.authorization ?? "", `Bearer ${token}`);

export function bearerOnly(token: string): Guard {
  return ({ req }) => {
    if (!hasBearer(req, token)) throw new AppError("unauthorized", "token inválido");
  };
}

export function platformAccess(token: string, sessions: Sessions): Guard {
  return ({ req }) => {
    if (hasBearer(req, token)) return;
    if (!hasSession(req, sessions)) throw new AppError("unauthorized", "Entre na plataforma primeiro.");
    if (req.method !== "GET" && !sameOrigin(req)) throw new AppError("forbidden", "Origem não permitida.");
  };
}
