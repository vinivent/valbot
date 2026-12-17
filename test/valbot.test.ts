import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { test } from "node:test";
import { parseLockfile, sessionLoopState } from "../agent/presence.ts";
import type { Content, Level, Skin } from "../src/content.ts";
import { cached, getMatch, kvDelete, kvGet, latestMatch, openDb, saveMatch } from "../src/db.ts";
import { addFav, listFavs, removeFav, searchSkins } from "../src/favs.ts";
import { sumWeapons, weaponsBySubject } from "../src/history.ts";
import { analyzeGame, computeSignals, formatMatch, lastRecord, type MatchReport, type RecentGame } from "../src/match.ts";
import { signWebhook } from "../src/openbot.ts";
import { arsenalScale, createProfiles, lifetimeGames } from "../src/profile.ts";
import type { CompetitiveUpdate, CoreGameMatch, CoreGamePlayer, MatchDetails, Mmr, RiotApi, Storefront } from "../src/riot/api.ts";
import { applySetCookie, AuthExpiredError, parseCookieInput, parseTokenRedirect } from "../src/riot/auth.ts";
import { buildStoreView, formatDuration } from "../src/store.ts";
import { createSessions } from "../src/http/sessions.ts";

const VP = "85ad13f7-3d1b-5128-9eb2-7cd8ee0b5741";
const tierName = (t: number) => `Tier ${t}`;

function update(partial: Partial<CompetitiveUpdate>): CompetitiveUpdate {
  return { MatchID: "m", MapID: "", MatchStartTime: 0, TierBeforeUpdate: 15, TierAfterUpdate: 15, RankedRatingAfterUpdate: 50, RankedRatingEarned: 20, AFKPenalty: 0, ...partial };
}
const game = (g: Partial<RecentGame>): RecentGame => ({ kills: 15, deaths: 14, assists: 5, acs: 210, roundsPlayed: 22, totalRounds: 22, ...g });

test("cookie: aceita só o ssid, ou o header inteiro", () => {
  assert.deepEqual(parseCookieInput("abc"), { ssid: "abc" });
  assert.deepEqual(parseCookieInput("Cookie: ssid=abc; clid=uw1; tdid=x=y"), { ssid: "abc", clid: "uw1", tdid: "x=y" });
  assert.throws(() => parseCookieInput("clid=uw1"));
});

test("cookie: guarda os cookies girados no reauth", () => {
  const jar = { ssid: "old", clid: "uw1" };
  applySetCookie(jar, ["ssid=new; Path=/; HttpOnly", "sub=puuid; Path=/", "empty=; Max-Age=0"]);
  assert.deepEqual(jar, { ssid: "new", clid: "uw1", sub: "puuid" });
});

test("reauth: tira o access_token do redirect, ou acusa cookie expirado", () => {
  assert.equal(parseTokenRedirect("https://playvalorant.com/opt_in#access_token=TOKEN&scope=openid&expires_in=3600"), "TOKEN");
  assert.throws(() => parseTokenRedirect("https://authenticate.riotgames.com/login?x=1"), AuthExpiredError);
  assert.throws(() => parseTokenRedirect(undefined), AuthExpiredError);
});

test("webhook: assinatura igual à do OpenBot", () => {
  const expected = createHmac("sha256", "whsec_test").update("1700000000.abc.{}").digest("hex");
  assert.equal(signWebhook("whsec_test", "1700000000", "abc", "{}"), `sha256=${expected}`);
});

test("loja: nomes, preços, mercado noturno e favoritas", () => {
  const skin = (uuid: string, name: string): Skin => ({ uuid, name, icon: null, levelUuids: [`${uuid}-l1`] });
  const skins = [skin("a", "Vandal Reaver"), skin("b", "Phantom Oni"), skin("c", "Sheriff Íon")];
  const byLevel = new Map(skins.map((s) => [s.levelUuids[0]!, s]));
  const offer = (id: string, price: number) => ({ OfferID: id, Cost: { [VP]: price }, Rewards: [{ ItemTypeID: "t", ItemID: id, Quantity: 1 }] });
  const sf: Storefront = {
    SkinsPanelLayout: { SingleItemOffers: ["a-l1", "b-l1"], SingleItemStoreOffers: [offer("a-l1", 1775), offer("b-l1", 1275)], SingleItemOffersRemainingDurationInSeconds: 3_900 },
    BonusStore: { BonusStoreOffers: [{ BonusOfferID: "x", Offer: offer("c-l1", 1775), DiscountPercent: 40, DiscountCosts: { [VP]: 1065 } }], BonusStoreRemainingDurationInSeconds: 200_000 },
  };
  const view = buildStoreView(sf, byLevel, new Set(["c"]));
  assert.deepEqual(view.daily.map((i) => [i.name, i.price]), [["Vandal Reaver", 1775], ["Phantom Oni", 1275]]);
  assert.deepEqual(view.favoritesFound, ["Sheriff Íon"]);
  assert.match(view.text, /FAVORITA NA LOJA: Sheriff Íon/);
  assert.match(view.text, /Vandal Reaver: 1\.775 VP/);
  assert.match(view.text, /vira em 1h 5min/);
  assert.match(view.text, /Sheriff Íon: 1\.065 VP \(-40%, era 1\.775 VP\)/);
  assert.equal(formatDuration(200_000), "2d 7h");
});

test("favoritas: busca aproximada sem acento, adicionar e remover", () => {
  const all: Skin[] = ["Vandal Reaver", "Operator Reaver", "Sheriff Íon", "Vandal Prime"].map((name, i) => ({ uuid: `u${i}`, name, icon: null, levelUuids: [] }));
  assert.deepEqual(searchSkins(all, "reaver").map((s) => s.name), ["Vandal Reaver", "Operator Reaver"]);
  assert.deepEqual(searchSkins(all, "sheriff ion").map((s) => s.name), ["Sheriff Íon"]);
  assert.deepEqual(searchSkins(all, "vandal reaver").map((s) => s.name), ["Vandal Reaver"]);
  const db = openDb(":memory:");
  addFav(db, "main", all[2]!);
  addFav(db, "main", all[2]!);
  addFav(db, "smurf", all[0]!);
  assert.deepEqual(listFavs(db, "main"), [{ skinUuid: "u2", name: "Sheriff Íon" }]);
  assert.deepEqual(listFavs(db, "smurf"), [{ skinUuid: "u0", name: "Vandal Reaver" }], "cada conta tem as suas");
  removeFav(db, "main", "u2");
  assert.deepEqual(listFavs(db, "main"), []);
  assert.equal(listFavs(db, "smurf").length, 1);
});

test("favoritas: nome em inglês do catálogo e busca pelo nome em pt-BR", () => {
  const all: Skin[] = [{ uuid: "r", name: "Reaver Vandal", localName: "Vandal Saqueador", icon: null, levelUuids: [] }];
  assert.deepEqual(searchSkins(all, "vandal saqueador").map((s) => s.name), ["Reaver Vandal"]);
  assert.deepEqual(searchSkins(all, "reaver").map((s) => s.name), ["Reaver Vandal"]);
  const db = openDb(":memory:");
  addFav(db, "main", { ...all[0]!, name: "Vandal Saqueador" });
  assert.deepEqual(listFavs(db, "main", new Map([["r", all[0]!]])), [{ skinUuid: "r", name: "Reaver Vandal" }]);
});

test("plataforma: sessão assinada e link de acesso único", () => {
  const sessions = createSessions("token-a");
  const cookie = sessions.issue("user_1", ["p1", "p2"]);
  assert.deepEqual(sessions.read(cookie), { userId: "user_1", scope: ["p1", "p2"] });
  assert.deepEqual(sessions.read(sessions.issue("dono", null)), { userId: "dono", scope: null });
  assert.equal(createSessions("token-b").read(cookie), null, "trocar o token derruba a sessão");
  const [, scope, exp, mac] = cookie.split(".");
  assert.equal(sessions.read(`user_2.${scope}.${exp}.${mac}`), null, "não dá pra trocar o usuário do cookie");
  assert.equal(sessions.read(`user_1.all.${exp}.${mac}`), null, "não dá pra ampliar as contas do cookie");
  assert.equal(sessions.read(`user_1.${scope}.${Date.now() - 1}.${mac}`), null);
  assert.equal(sessions.read("garbage"), null);
  assert.equal(sessions.read(undefined), null);
  const code = sessions.newCode();
  assert.ok(sessions.useCode(code));
  assert.ok(!sessions.useCode(code), "o link vale uma vez só");
});

test("cache: guarda e respeita o ttl", async () => {
  const db = openDb(":memory:");
  let calls = 0;
  const load = async () => ++calls;
  assert.equal(await cached(db, "k", null, load), 1);
  assert.equal(await cached(db, "k", null, load), 1);
  assert.equal(await cached(db, "t", -1, load), 2);
  assert.equal(await cached(db, "t", -1, load), 3);
});

test("sinais: jogador estável não leva alerta", () => {
  const updates = [update({ RankedRatingEarned: 18 }), update({ RankedRatingEarned: -15 }), update({ RankedRatingEarned: 20 })];
  const r = computeSignals({ accountLevel: 120, updates, recent: [game({})] }, tierName);
  assert.deepEqual(r.flags, []);
  assert.equal(r.wins, 2);
  assert.equal(r.losses, 1);
});

test("sinais: feeder, AFK e quem saiu da partida", () => {
  const feeder = computeSignals({ accountLevel: 100, updates: [update({})], recent: [game({ kills: 2, deaths: 18, assists: 1, acs: 87 })] }, tierName);
  assert.deepEqual(feeder.flags, [{ severity: "danger", text: "última partida 2/18/1, ACS 87" }]);
  const left = computeSignals({ accountLevel: 100, updates: [update({})], recent: [game({}), game({ roundsPlayed: 8 })] }, tierName);
  assert.equal(left.flags[0]?.text, "partida de 2 jogos atrás: jogou só 8 de 22 rounds");
  const afk = computeSignals({ accountLevel: 100, updates: [update({ AFKPenalty: -3 })], recent: [] }, tierName);
  assert.equal(afk.flags[0]?.text, "levou penalidade de AFK recente");
});

test("sinais: subiu de elo agora, sequência e smurf", () => {
  const updates = [
    update({ TierBeforeUpdate: 18, TierAfterUpdate: 18 }),
    update({ TierBeforeUpdate: 17, TierAfterUpdate: 18 }),
    update({}),
    update({}),
    update({}),
  ];
  const r = computeSignals({ accountLevel: 22, updates, recent: [] }, tierName);
  assert.deepEqual(r.flags.map((f) => f.text), ["subiu pra Tier 18 há 2 partidas, 1 jogo no elo", "5 vitórias seguidas", "possível smurf: nível 22, 5V/0D"]);
  const tilt = computeSignals({ accountLevel: null, updates: Array.from({ length: 4 }, () => update({ RankedRatingEarned: -17 })), recent: [] }, tierName);
  assert.deepEqual(tilt.flags, [{ severity: "warn", text: "4 derrotas seguidas" }]);
});

test("mensagem da partida no formato do doc", () => {
  const text = formatMatch("Ascent", "Competitivo", [
    { hidden: false, name: "Fulano#BR1", tier: "Platina 2", rr: 45, wins: 6, losses: 4, flags: [] },
    { hidden: false, name: "Beltrano#123", tier: "Platina 3", rr: null, wins: 1, losses: 3, flags: [{ severity: "danger", text: "última partida 2/18/1, ACS 87" }] },
    { hidden: false, name: "Ciclano#000", tier: "Diamante 1", rr: 10, wins: 0, losses: 0, flags: [{ severity: "warn", text: "subiu pra Diamante 1 na última partida, 0 jogos no elo" }] },
    { hidden: true },
  ]);
  assert.equal(
    text,
    [
      "Partida encontrada: Ascent (Competitivo)",
      "[ok] Fulano#BR1 · Platina 2 (45 RR) · 6V/4D · estável",
      "[!!] Beltrano#123 · Platina 3 · 1V/3D · última partida 2/18/1, ACS 87",
      "[!]  Ciclano#000 · Diamante 1 (10 RR) · subiu pra Diamante 1 na última partida, 0 jogos no elo",
      "[?]  Jogador oculto · modo anônimo, sem análise",
    ].join("\n"),
  );
});

test("mensagem da partida com o time inimigo no fim", () => {
  const text = formatMatch("Ascent", "Competitivo", [{ hidden: false, name: "Fulano#BR1", tier: "Platina 2", rr: 45, wins: 6, losses: 4, flags: [] }], [
    { hidden: false, name: "Rival#1", tier: "Ouro 3", rr: null, wins: 0, losses: 0, flags: [{ severity: "info", text: "sem partidas competitivas recentes" }] },
    { hidden: true },
  ]);
  assert.equal(
    text,
    [
      "Partida encontrada: Ascent (Competitivo)",
      "[ok] Fulano#BR1 · Platina 2 (45 RR) · 6V/4D · estável",
      "",
      "Time inimigo:",
      "[ok] Rival#1 · Ouro 3 · sem partidas competitivas recentes",
      "[?]  Jogador oculto · modo anônimo, sem análise",
    ].join("\n"),
  );
});

function details(id: string, winner: string | null, foe: { kills: number; deaths: number; assists: number }): MatchDetails {
  const stats = { score: 4000, roundsPlayed: 20, ...foe };
  return {
    matchInfo: { matchId: id, mapId: "/Game/Maps/Ascent/Ascent", queueID: "competitive", gameStartMillis: 0, gameLengthMillis: 1, isCompleted: true },
    players: [{ subject: "foe", teamId: "Red", characterId: "c", competitiveTier: 12, playerCard: "", playerTitle: "", accountLevel: 80, stats }],
    teams: [
      { teamId: "Red", won: winner === "Red", roundsPlayed: 20, roundsWon: winner === "Red" ? 13 : winner ? 7 : 10, numPoints: 0 },
      { teamId: "Blue", won: winner === "Blue", roundsPlayed: 20, roundsWon: winner === "Blue" ? 13 : winner ? 7 : 10, numPoints: 0 },
    ],
    roundResults: null,
  };
}

function fakeGame(players: Partial<CoreGamePlayer>[], queue = "competitive", history: { id: string; rr: number; winner: string | null }[] = []) {
  const asked: string[] = [];
  const match: CoreGameMatch = {
    MatchID: "g1",
    MapID: "/Game/Maps/Ascent/Ascent",
    MatchmakingData: { QueueID: queue, IsRanked: true },
    Players: players.map((p, i) => ({ Subject: `p${i}`, TeamID: "Blue", CharacterID: "c", ...p })),
  };
  const api = {
    puuid: "me",
    coreGameMatch: async () => match,
    names: async (ids: string[]) => {
      asked.push(...ids);
      return ids.map((id) => ({ Subject: id, GameName: id, TagLine: "BR1" }));
    },
    competitiveUpdates: async (player: string) => ({ Matches: player === "foe" ? history.map((h) => update({ MatchID: h.id, RankedRatingEarned: h.rr })) : [] }),
    matchDetails: async (id: string) => {
      const h = history.find((x) => x.id === id);
      if (!h) throw new Error("sem detalhes");
      return details(id, h.winner, { kills: 20, deaths: 10, assists: 3 });
    },
  } as unknown as RiotApi;
  const content = { tiers: async () => new Map([[12, { name: "Ouro 1" }]]), maps: async () => new Map([["/Game/Maps/Ascent/Ascent", { name: "Ascent" }]]) } as unknown as Content;
  const standing = async (puuid: string) => (puuid === "foe" ? { rank: null, peak: { tier: 24, name: "Imortal 1", icon: "peak.png", color: null, act: "E5 A3" }, competitive: { games: 0, wins: 0 }, act: null } : null);
  return { deps: { api, db: openDb(":memory:"), content, standing }, asked };
}

test("partida carregada: analisa o time inimigo e junta na análise da seleção", async () => {
  const { deps, asked } = fakeGame([
    { Subject: "me" },
    { Subject: "ally" },
    { Subject: "foe", TeamID: "Red", SeasonalBadgeInfo: { Rank: 12 } },
    { Subject: "ghost", TeamID: "Red", PlayerIdentity: { Subject: "ghost", AccountLevel: 90, Incognito: true, HideAccountLevel: false } },
    { Subject: "coach", TeamID: "Red", IsCoach: true },
  ]);
  const base: MatchReport = { matchId: "g1", map: "Ascent", queue: "Competitivo", players: [{ hidden: false, puuid: "ally", name: "ally#BR1", tier: "Ouro 1", rr: 10, wins: 1, losses: 0, flags: [] }], text: "", analyzedAt: 5 };
  const merged = await analyzeGame(deps, "g1", base);
  assert.equal(merged?.analyzedAt, 5);
  assert.deepEqual(merged?.players, [{ ...base.players[0], agentId: "c" }]);
  assert.deepEqual(
    merged?.enemies?.map((p) => (p.hidden ? "oculto" : `${p.name} ${p.tier}`)),
    ["foe#BR1 Ouro 1", "oculto"],
  );
  assert.deepEqual(asked, ["foe"]);
  assert.deepEqual(
    merged?.enemies?.map((p) => (p.hidden ? `oculto ${p.agentId}` : `${p.puuid} ${p.agentId}`)),
    ["foe c", "oculto c"],
  );
  assert.match(merged?.text ?? "", /Time inimigo:\n\[ok\] foe#BR1/);

  const fresh = await analyzeGame(deps, "g1", null);
  assert.deepEqual(fresh?.players.map((p) => !p.hidden && p.name), ["ally#BR1"]);
  assert.equal(fresh?.enemies?.length, 2);
  assert.equal(fresh?.map, "Ascent");
});

test("análise do jogador: últimas 5 com resultado e RR, e o pico da vida", async () => {
  const history = [
    { id: "a", rr: 21, winner: "Red" },
    { id: "b", rr: -14, winner: "Blue" },
    { id: "c", rr: 3, winner: null },
    { id: "d", rr: 18, winner: "Red" },
    { id: "e", rr: 16, winner: "Red" },
    { id: "f", rr: 15, winner: "Red" },
  ];
  const { deps } = fakeGame([{ Subject: "me" }, { Subject: "foe", TeamID: "Red", SeasonalBadgeInfo: { Rank: 12 } }], "competitive", history);
  const report = await analyzeGame(deps, "g1", null);
  const foe = report?.enemies?.[0];
  assert.ok(foe && !foe.hidden);
  assert.deepEqual(
    foe.last?.map((g) => `${g.result} ${g.rr}`),
    ["win 21", "loss -14", "draw 3", "win 18", "win 16"],
  );
  assert.deepEqual(foe.peak, { name: "Imortal 1", icon: "peak.png", act: "E5 A3" });
  assert.equal(lastRecord(foe.last ?? []), "3V/1D/1E");
  assert.match(report?.text ?? "", /foe#BR1 · Ouro 1 \(50 RR\), pico Imortal 1 · 3V\/1D\/1E nas últimas 5/);
});

test("armas: abates pela arma que matou, tiros e mortes pela arma do round", () => {
  const VANDAL = "9C82E19D-4575-0200-1A81-3EACF00CF872";
  const SHERIFF = "E336C6B8-418D-9340-D77F-7A9E4CFE0702";
  const round = (a: string, b: string, kills: { killer: string; victim: string; item: string; type?: string }[], hits: { subject: string; head: number; body: number }[]) => ({
    playerStats: ["a", "b"].map((subject) => ({
      subject,
      economy: { weapon: subject === "a" ? a : b },
      kills: kills.filter((k) => k.killer === subject).map((k) => ({ victim: k.victim, finishingDamage: { damageType: k.type ?? "Weapon", damageItem: k.item } })),
      damage: hits.filter((h) => h.subject === subject).map((h) => ({ legshots: 0, bodyshots: h.body, headshots: h.head, damage: 100 })),
    })),
  });
  const details = {
    roundResults: [
      round(SHERIFF, VANDAL, [{ killer: "a", victim: "b", item: SHERIFF }], [{ subject: "a", head: 1, body: 1 }]),
      round(VANDAL, VANDAL, [{ killer: "b", victim: "a", item: VANDAL }, { killer: "a", victim: "b", item: "Ultimate", type: "Ability" }], [{ subject: "a", head: 2, body: 6 }]),
    ],
  } as unknown as MatchDetails;
  const stats = weaponsBySubject(details);
  assert.deepEqual(stats.a, {
    [SHERIFF.toLowerCase()]: { kills: 1, deaths: 0, head: 1, body: 1, leg: 0 },
    [VANDAL.toLowerCase()]: { kills: 0, deaths: 1, head: 2, body: 6, leg: 0 },
  });
  assert.deepEqual(stats.b, { [VANDAL.toLowerCase()]: { kills: 1, deaths: 2, head: 0, body: 0, leg: 0 } });
});

test("armas: soma todo o histórico da Riot, só modos por round, sem contar a mesma partida duas vezes", async () => {
  const db = openDb(":memory:");
  const VANDAL = "9C82E19D-4575-0200-1A81-3EACF00CF872";
  const history = Array.from({ length: 30 }, (_, i) => ({ MatchID: `m${i}`, GameStartTime: 1_000 + i, QueueID: i % 3 === 0 ? "deathmatch" : "competitive" }));
  let fetched = 0;
  const riot = {
    puuid: "me",
    matchHistory: async (_player: string, count: number, start = 0) => ({ Total: history.length, History: history.slice(start, start + count) }),
    matchDetails: async () => {
      fetched++;
      return { roundResults: [{ playerStats: [{ subject: "me", economy: { weapon: VANDAL }, kills: [{ victim: "x", finishingDamage: { damageType: "Weapon", damageItem: VANDAL } }], damage: [] }] }] };
    },
  } as unknown as RiotApi;
  const profiles = createProfiles({ db, content: {} as Content, api: async () => riot });
  await profiles.keepArsenal();
  kvDelete(db, "arsenal:filled:me");
  await profiles.keepArsenal();
  const log = JSON.parse(kvGet(db, "arsenal:v1:me") ?? "{}") as Record<string, { at: number; lines: Record<string, { kills: number; deaths: number; head: number; body: number; leg: number }> }>;
  assert.equal(Object.keys(log).length, 20);
  assert.equal(fetched, 20);
  assert.equal(log.m0, undefined);
  assert.equal(sumWeapons(Object.values(log).map((e) => e.lines)).get(VANDAL.toLowerCase())?.kills, 20);
});

test("armas: estimativa da vida toda pelas partidas com rounds da Riot, rápida vale menos e filas sem número confiável ficam de fora", () => {
  const seasons = (...games: number[]) => ({ SeasonalInfoBySeasonID: Object.fromEntries(games.map((g, i) => [`s${i}`, { NumberOfGames: g }])) });
  const mmr = { LatestCompetitiveUpdate: null, QueueSkills: { competitive: seasons(100, 50), unrated: seasons(40), swiftplay: seasons(10), deathmatch: seasons(201), spikerush: seasons(201) } } as unknown as Mmr;
  assert.deepEqual(lifetimeGames(mmr), { games: 200, weight: 194 });
  assert.equal(arsenalScale(194, Array.from({ length: 20 }, () => "competitive")), 9.7);
  assert.equal(arsenalScale(194, Array.from({ length: 9 }, () => "competitive")), null);
  assert.equal(arsenalScale(5, Array.from({ length: 20 }, () => "competitive")), null);
  assert.ok(Math.abs((arsenalScale(100, [...Array.from({ length: 10 }, () => undefined), ...Array.from({ length: 10 }, () => "swiftplay")]) ?? 0) - 100 / 14) < 1e-9);
});

test("partidas: guarda só a atual, a próxima substitui", () => {
  const db = openDb(":memory:");
  saveMatch(db, { matchId: "a", analyzedAt: 1 });
  saveMatch(db, { matchId: "b", analyzedAt: 2 });
  assert.equal(getMatch(db, "a"), null);
  assert.deepEqual(latestMatch(db), { matchId: "b", analyzedAt: 2 });
  saveMatch(db, { matchId: "b", analyzedAt: 3 });
  assert.deepEqual(latestMatch(db), { matchId: "b", analyzedAt: 3 });
});

test("partida carregada: sem dois times (Range, mata-mata) não analisa nada", async () => {
  assert.equal(await analyzeGame(fakeGame([{ Subject: "me" }]).deps, "g1", null), null);
  const dm = fakeGame([{ Subject: "me", TeamID: "me" }, { TeamID: "a" }, { TeamID: "b" }], "deathmatch");
  assert.equal(await analyzeGame(dm.deps, "g1", null), null);
  assert.deepEqual(dm.asked, []);
});

test("agente do PC: lockfile e estado da presença (formato novo e antigo)", () => {
  assert.deepEqual(parseLockfile("Riot Client:1234:51234:s3cr3t:https"), { port: 51234, password: "s3cr3t" });
  const enc = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64");
  const presences = [
    { puuid: "me", product: "league_of_legends", private: null },
    { puuid: "other", product: "valorant", private: enc({ sessionLoopState: "INGAME" }) },
    { puuid: "me", product: "valorant", private: enc({ matchPresenceData: { sessionLoopState: "PREGAME" } }) },
  ];
  assert.equal(sessionLoopState(presences, "me"), "PREGAME");
  assert.equal(sessionLoopState([{ puuid: "me", product: "valorant", private: enc({ sessionLoopState: "MENUS" }) }], "me"), "MENUS");
  assert.equal(sessionLoopState([], "me"), null);
});

test("paleta: nomeia as cores e ignora o fundo transparente", async () => {
  const { colorName, paletteOf } = await import("../src/palette.ts");
  assert.equal(colorName(20, 20, 22), "Preto");
  assert.equal(colorName(140, 142, 146), "Cinza");
  assert.equal(colorName(236, 232, 225), "Branco");
  assert.equal(colorName(255, 70, 85), "Vermelho");
  assert.equal(colorName(212, 166, 64), "Dourado");
  assert.equal(colorName(58, 110, 232), "Azul");
  assert.equal(colorName(138, 74, 216), "Roxo");
  assert.equal(colorName(139, 26, 26), "Vermelho");
  assert.equal(colorName(100, 62, 58), "Marrom");
  assert.equal(colorName(214, 150, 160), "Rosa");
  const data = new Uint8Array([0, 0, 0, 0, 255, 70, 85, 255, 255, 70, 85, 255, 250, 60, 80, 255]);
  const palette = paletteOf({ width: 2, height: 2, data });
  assert.deepEqual(palette.map((s) => [s.name, s.share]), [["Vermelho", 1]]);
});

test("catálogo: só Premium pra cima, animadas e que ainda caem na loja", async () => {
  const { isLimitedBundle } = await import("../src/content.ts");
  const { isFavoritable } = await import("../src/catalog.ts");
  const bundle = (displayName: string, extraDescription: string | null = null) => ({ displayName, extraDescription, promoDescription: null });
  assert.equal(isLimitedBundle(bundle("Champions 2021", "Items won't return to the Store or Night.Market.")), true);
  assert.equal(isLimitedBundle(bundle("Arcane", "Items won’t return to the Store")), true);
  assert.equal(isLimitedBundle(bundle("Champions 2022", "CNRerelease_2022Champions_Bundle_Store_Description")), true);
  assert.equal(isLimitedBundle(bundle("VCT x 100T", "Support your favorite team with the VCT Team Capsules.")), true);
  assert.equal(isLimitedBundle(bundle("EX.O", "From January 22 - January 30, 2025, 50% of Riot's proceeds will go to charity.")), false);
  assert.equal(isLimitedBundle(bundle("Reaver")), false);

  const rarities = new Map([
    ["deluxe", { uuid: "deluxe", name: "Deluxe", color: "#000", icon: "", rank: 1 }],
    ["premium", { uuid: "premium", name: "Premium", color: "#000", icon: "", rank: 2 }],
  ]);
  const level: Level = { uuid: "l", name: "", icon: null, video: "v.mp4", kind: null };
  const skin = (uuid: string, rarity: string, levels = [level]): Skin => ({ uuid, name: uuid, rarity, icon: null, levelUuids: [], levels });
  const limited = new Set(["champions"]);
  assert.equal(isFavoritable(skin("reaver", "premium"), rarities, limited), true);
  assert.equal(isFavoritable(skin("champions", "premium"), rarities, limited), false);
  assert.equal(isFavoritable(skin("deluxe", "deluxe"), rarities, limited), false);
  assert.equal(isFavoritable(skin("parada", "premium", [{ ...level, video: null }]), rarities, limited), false);
});

test("png: lê um PNG RGBA com filtro", async () => {
  const { deflateSync } = await import("node:zlib");
  const { decodePng } = await import("../src/png.ts");
  const crc = (await import("node:zlib")).crc32;
  const chunk = (type: string, body: Buffer) => {
    const head = Buffer.alloc(4);
    head.writeUInt32BE(body.length);
    const tail = Buffer.alloc(4);
    tail.writeUInt32BE(crc(Buffer.concat([Buffer.from(type), body])));
    return Buffer.concat([head, Buffer.from(type), body, tail]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(2, 0);
  ihdr.writeUInt32BE(1, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const raw = Buffer.from([1, 10, 20, 30, 255, 5, 5, 5, 0]);
  const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
  const image = decodePng(png);
  assert.deepEqual([...image.data], [10, 20, 30, 255, 15, 25, 35, 255]);
});
