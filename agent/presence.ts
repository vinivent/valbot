export type Presence = { puuid: string; product: string; private: string | null };

export type Lockfile = { port: number; password: string };

/** Formato do lockfile: name:pid:port:password:protocol */
export function parseLockfile(text: string): Lockfile {
  const [, , port, password] = text.trim().split(":");
  if (!port || !password) throw new Error("lockfile em formato inesperado");
  return { port: Number(port), password };
}

/** Estado do jogo ("MENUS", "PREGAME", "INGAME") a partir da presença do próprio jogador. */
export function sessionLoopState(presences: Presence[], puuid: string): string | null {
  const mine = presences.find((p) => p.puuid === puuid && p.product === "valorant");
  if (!mine?.private) return null;
  try {
    const data = JSON.parse(Buffer.from(mine.private, "base64").toString("utf8")) as {
      sessionLoopState?: string;
      matchPresenceData?: { sessionLoopState?: string };
    };
    // Formato novo guarda dentro de matchPresenceData; o antigo, na raiz.
    return data.matchPresenceData?.sessionLoopState ?? data.sessionLoopState ?? null;
  } catch {
    return null;
  }
}
