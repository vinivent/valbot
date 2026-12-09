import type { LoginState } from "../app.ts";
import { whenConnected } from "../connection.ts";
import type { Friends } from "../friends.ts";
import { readJson, requireString } from "../http/io.ts";
import { type Guard, Router } from "../http/router.ts";
import type { PartyService } from "../party.ts";
import type { Profiles } from "../profile.ts";
import type { Scoreboard } from "../scoreboard.ts";

type Deps = { profiles: Profiles; friends: Friends; party: PartyService; scoreboard: Scoreboard; login: () => LoginState };

export function socialRoutes({ profiles, friends, party, scoreboard, login }: Deps, guard: Guard): Router {
  const connected = <T extends object>(load: () => Promise<T>) => whenConnected(login, load);

  return new Router(guard)
    .get("/api/profile", () => connected(() => profiles.profile()))
    .get("/api/players/:puuid", ({ params }) => connected(() => profiles.profile(params.puuid)))
    .get("/api/match/:id", ({ params, url }) => connected(() => scoreboard.match(params.id!, url.searchParams.get("player"))))
    .get("/api/friends", () => connected(() => friends.list()))
    .get("/api/friends/:puuid/messages", ({ params }) => connected(() => friends.conversation(params.puuid!)))
    .post("/api/friends/:puuid/messages", async ({ req, params }) => friends.send(params.puuid!, requireString(await readJson(req), "text")))
    .get("/api/party", () => connected(() => party.state()))
    .post("/api/party/queue/start", () => party.startQueue())
    .post("/api/party/queue/stop", () => party.stopQueue())
    .put("/api/party/queue", async ({ req }) => party.setQueue(requireString(await readJson(req), "queueId")));
}
