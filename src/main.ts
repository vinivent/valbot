import { createServer } from "node:http";
import { createApp } from "./app.ts";
import { config } from "./config.ts";
import { createDashboard } from "./dashboard.ts";
import { createFriends } from "./friends.ts";
import { bearerOnly, platformAccess } from "./http/access.ts";
import { createHandler } from "./http/server.ts";
import { createSessions } from "./http/sessions.ts";
import { serveWeb } from "./http/static.ts";
import { createParty } from "./party.ts";
import { createPregame } from "./pregame.ts";
import { createProfiles } from "./profile.ts";
import { RiotChat } from "./riot/chat.ts";
import { botRoutes } from "./routes/bot.ts";
import { platformRoutes } from "./routes/platform.ts";
import { publicRoutes } from "./routes/public.ts";
import { socialRoutes } from "./routes/social.ts";
import { createScoreboard } from "./scoreboard.ts";

const PALETTE_WARMUP_DELAY_MS = 5_000;

const app = createApp();
const dashboard = createDashboard(app);
const sessions = createSessions(config.apiToken);
const chat = new RiotChat(() => app.auth.getSession());
const profiles = createProfiles({ db: app.db, content: app.content, api: app.vpsApi });
const friends = createFriends({ chat, profiles, content: app.content });
const party = createParty({ api: app.vpsApi, content: app.content, profiles });
const scoreboard = createScoreboard({ db: app.db, content: app.content, api: app.vpsApi, profiles, friends });
const pregame = createPregame(app);
const platformGuard = platformAccess(config.apiToken, sessions);

const handler = createHandler(
  [
    publicRoutes(sessions),
    platformRoutes(app, dashboard, platformGuard),
    socialRoutes({ profiles, friends, party, scoreboard, login: app.login.get }, platformGuard),
    botRoutes(app, sessions, pregame, bearerOnly(config.apiToken)),
  ],
  (req, res, url) => serveWeb(req, res, url.pathname),
);

setTimeout(() => dashboard.warmPalettes().catch((e) => console.error("[palette]", (e as Error).message)), PALETTE_WARMUP_DELAY_MS).unref();

createServer(handler).listen(config.port, () => console.log(`valbot ouvindo na porta ${config.port}`));
