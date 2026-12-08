import { decodeValorantPresence } from "../src/riot/presence.ts";

export type Presence = { puuid: string; product: string; private: string | null };

export type Lockfile = { port: number; password: string };

export function parseLockfile(text: string): Lockfile {
  const [, , port, password] = text.trim().split(":");
  if (!port || !password) throw new Error("lockfile em formato inesperado");
  return { port: Number(port), password };
}

export function sessionLoopState(presences: Presence[], puuid: string): string | null {
  const mine = presences.find((p) => p.puuid === puuid && p.product === "valorant");
  return decodeValorantPresence(mine?.private)?.state ?? null;
}
