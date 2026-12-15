import { createServer } from "node:http";
import { createApp } from "./app.ts";
import { config } from "./config.ts";
import { createDashboard } from "./dashboard.ts";
import { createFriends } from "./friends.ts";
import { bearerOnly, createViewers, platformAccess } from "./http/access.ts";
import { createLogins } from "./http/logins.ts";
import { createHandler } from "./http/server.ts";
import { createSessions } from "./http/sessions.ts";
import { serveWeb } from "./http/static.ts";
import { createParty } from "./party.ts";
import { createPregame } from "./pregame.ts";
import { createProfiles } from "./profile.ts";
import { AuthExpiredError } from "./riot/auth.ts";
import { RiotChat } from "./riot/chat.ts";
import { accountRoutes, loginRoutes } from "./routes/accounts.ts";
import { botRoutes } from "./routes/bot.ts";
import { platformRoutes } from "./routes/platform.ts";
import { publicRoutes } from "./routes/public.ts";
import { socialRoutes } from "./routes/social.ts";
import { createScoreboard } from "./scoreboard.ts";

const PALETTE_WARMUP_DELAY_MS = 5_000;
const ARSENAL_KEEP_MS = 6 * 60 * 60_000;

const app = createApp();
const dashboard = createDashboard(app);
const sessions = createSessions(config.apiToken);
const logins = createLogins(config.apiToken);
const chats = new Map<string, RiotChat>();
const chatFor = (puuid: string) => {
  let found = chats.get(puuid);
  if (!found) chats.set(puuid, (found = new RiotChat(() => app.accounts.session(puuid))));
  return found;
};
const chat = () => {
  const puuid = app.currentPuuid();
  if (!puuid) throw new AuthExpiredError("Nenhuma conta da Riot conectada");
  return chatFor(puuid);
};
const profiles = createProfiles({ db: app.db, content: app.content, api: app.api });
const friends = createFriends({ chat, profiles, content: app.content });
const party = createParty({ api: app.api, content: app.content, profiles });
const scoreboard = createScoreboard({ db: app.db, content: app.content, api: app.api, profiles, friends });
const pregame = createPregame(app, chatFor, profiles);
const platformGuard = platformAccess(config.apiToken);

const handler = createHandler(
  [
    publicRoutes(sessions, app.accounts),
    loginRoutes({ app, sessions, logins }),
    accountRoutes({ app, sessions, logins }, platformGuard),
    platformRoutes(app, dashboard, pregame, profiles, platformGuard),
    socialRoutes({ profiles, friends, party, scoreboard, login: app.login.get }, platformGuard),
    botRoutes(app, sessions, pregame, bearerOnly(config.apiToken)),
  ],
  (req, res, url) => serveWeb(req, res, url.pathname),
  createViewers(config.apiToken, sessions, app.accounts),
);

app.accounts
  .migrateLegacy()
  .then((account) => account && console.log(`[contas] cookie antigo virou a conta ${account}`))
  .catch((e) => console.error("[contas] não deu pra migrar o cookie antigo:", (e as Error).message));

pregame.watch();

const keepArsenal = () => profiles.keepArsenal().catch(() => {});
setTimeout(keepArsenal, 60_000).unref();
setInterval(keepArsenal, ARSENAL_KEEP_MS).unref();

setTimeout(() => dashboard.warmPalettes().catch((e) => console.error("[palette]", (e as Error).message)), PALETTE_WARMUP_DELAY_MS).unref();

createServer(handler).listen(config.port, () => console.log(`valbot ouvindo na porta ${config.port}`));
