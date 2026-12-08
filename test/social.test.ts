import assert from "node:assert/strict";
import { test } from "node:test";
import { accoladesByMatch, lifetimeAccolades } from "../src/accolades.ts";
import type { Act, Tier, TierTables } from "../src/content.ts";
import { lineFor, performance, summarizeMatch } from "../src/history.ts";
import { competitiveTotals, createTierTranslator, lifetimePeak } from "../src/ranks.ts";
import type { MatchDetails, SeasonalInfo } from "../src/riot/api.ts";
import { decodeValorantPresence, parseRiotTime } from "../src/riot/presence.ts";
import { escapeXml, StanzaReader, unescapeXml } from "../src/riot/xml.ts";

test("xml: junta stanzas quebradas entre pacotes e ignora o cabeçalho", () => {
  const reader = new StanzaReader();
  const opening = reader.push(`<?xml version='1.0'?><stream:stream from='br1.pvp.net' id='1'><stream:features><mechanisms>`);
  assert.deepEqual(
    opening.map((el) => el.name),
    ["stream:stream"],
  );
  const [features] = reader.push(`<mechanism>X-Riot-RSO-PAS</mechanism></mechanisms></stream:features><presence from='a@br1.pvp.net/RC-1'><games><valo`);
  assert.equal(features?.name, "stream:features");
  assert.equal(features?.child("mechanisms")?.childText("mechanism"), "X-Riot-RSO-PAS");
  const [presence] = reader.push(`rant><st>dnd</st><p>e30=</p></valorant><pty/></games></presence>`);
  assert.equal(presence?.attrs.from, "a@br1.pvp.net/RC-1");
  assert.equal(presence?.child("games")?.child("valorant")?.childText("st"), "dnd");
  assert.equal(presence?.child("games")?.children.length, 2);
  assert.equal(reader.push("</stream:stream>")[0]?.name, "stream:end");
});

test("xml: escapa e desescapa texto e atributos", () => {
  assert.equal(escapeXml(`<b>"oi" & 'tchau'</b>`), "&lt;b&gt;&quot;oi&quot; &amp; &apos;tchau&apos;&lt;/b&gt;");
  assert.equal(unescapeXml("a &lt; b &amp;&amp; c &#233; &#x1F600; &bogus;"), "a < b && c é 😀 &bogus;");
  const [message] = new StanzaReader().push(`<message from="x" stamp='2026-11-11 03:13:28.629'><body>1 &lt; 2 &amp; ok</body></message>`);
  assert.equal(message?.childText("body"), "1 < 2 & ok");
  assert.equal(message?.attrs.stamp, "2026-11-11 03:13:28.629");
});

test("presença: lê fila, mapa, placar e grupo", () => {
  const payload = Buffer.from(
    JSON.stringify({
      isIdle: false,
      matchPresenceData: { sessionLoopState: "INGAME", queueId: "competitive", matchMap: "/Game/Maps/Ascent/Ascent", provisioningFlow: "Matchmaking" },
      partyPresenceData: { partySize: 3, isPartyOwner: true, partyState: "DEFAULT", partyOwnerMatchScoreAllyTeam: 7, partyOwnerMatchScoreEnemyTeam: 5, queueEntryTime: "2026.12.08-13.50.13" },
      playerPresenceData: { competitiveTier: 22, accountLevel: 179, playerCardId: "card" },
    }),
  ).toString("base64");
  const p = decodeValorantPresence(payload);
  assert.equal(p?.state, "INGAME");
  assert.equal(p?.queueId, "competitive");
  assert.equal(p?.mapUrl, "/Game/Maps/Ascent/Ascent");
  assert.deepEqual(p?.score, { ally: 7, enemy: 5 });
  assert.equal(p?.partySize, 3);
  assert.equal(p?.partyOwner, true);
  assert.equal(p?.tier, 22);
  assert.equal(p?.queueEnteredAt, Date.UTC(2026, 11, 8, 13, 50, 13));
  assert.equal(decodeValorantPresence("não é base64 de json"), null);
  assert.equal(parseRiotTime("0001.01.01-00.00.00"), null);
});

const tier = (n: number, name: string): Tier => ({ tier: n, name, icon: null, color: null });
const OLD = new Map([21, 22, 23, 24].map((n) => [n, tier(n, ["Imortal 1", "Imortal 2", "Imortal 3", "Radiante"][n - 21]!)]));
const SINGLE = new Map([tier(21, "Imortal"), tier(24, "Radiante")].map((t) => [t.tier, t]));
const NEW = new Map(
  ["Ascendente 1", "Ascendente 2", "Ascendente 3", "Imortal 1", "Imortal 2", "Imortal 3", "Radiante"].map((name, i) => [21 + i, tier(21 + i, name)]),
);
const tables: TierTables = { tables: new Map([["old", OLD], ["single", SINGLE], ["new", NEW]]), latest: "new" };
const act = (uuid: string, start: number, tiers: string): Act => ({ uuid, label: uuid, start, end: start + 1, tiers });
const acts = new Map([act("e1", 1, "old"), act("e2", 2, "single"), act("e5", 5, "new"), act("e6", 6, "new")].map((a) => [a.uuid, a]));

test("pico: traduz o número do elo pela tabela do episódio", () => {
  const translate = createTierTranslator(tables, acts);
  assert.equal(translate("e1", 22)?.name, "Imortal 2");
  assert.equal(translate("e1", 22)?.tier, 25);
  assert.equal(translate("e2", 21)?.name, "Imortal 1");
  assert.equal(translate("e5", 22)?.name, "Ascendente 2");
  assert.equal(translate("e5", 0), null);
  const peak = lifetimePeak(
    [
      { seasonId: "e6", start: 6, winsByTier: { "22": 9, "24": 1 } },
      { seasonId: "e1", start: 1, winsByTier: { "21": 4, "0": 2 } },
      { seasonId: "e5", start: 5, winsByTier: { "24": 3, "23": 0 } },
    ],
    translate,
  );
  assert.equal(peak?.tier.name, "Imortal 1");
  assert.equal(peak?.seasonId, "e6");
  assert.equal(lifetimePeak([{ seasonId: "e5", start: 5, winsByTier: null }], translate), null);
});

test("carreira: soma partidas competitivas de todos os atos", () => {
  const info = (games: number, wins: number) => ({ NumberOfGames: games, NumberOfWins: wins }) as SeasonalInfo;
  assert.deepEqual(competitiveTotals([info(100, 52), info(40, 18), info(0, 0)]), { games: 140, wins: 70 });
});

test("partidas: resume dano, headshots e placar de quem jogou", () => {
  const player = (subject: string, teamId: string, kills: number, deaths: number) => ({
    subject,
    teamId,
    characterId: "AGENT",
    competitiveTier: 20,
    playerCard: "card",
    playerTitle: "",
    accountLevel: 50,
    stats: { score: 4000, roundsPlayed: 20, kills, deaths, assists: 3 },
  });
  const details: MatchDetails = {
    matchInfo: { matchId: "m1", mapId: "/Game/Maps/Ascent/Ascent", queueID: "competitive", gameStartMillis: 10, gameLengthMillis: 2000, isCompleted: true },
    players: [player("me", "Red", 20, 10), player("them", "Blue", 10, 20)],
    teams: [
      { teamId: "Red", won: true, roundsPlayed: 20, roundsWon: 13, numPoints: 13 },
      { teamId: "Blue", won: false, roundsPlayed: 20, roundsWon: 7, numPoints: 7 },
    ],
    roundResults: [
      { playerStats: [{ subject: "me", damage: [{ legshots: 0, bodyshots: 2, headshots: 2, damage: 150 }] }] },
      { playerStats: [{ subject: "me", damage: [{ legshots: 1, bodyshots: 3, headshots: 0, damage: 90 }] }] },
    ],
  };
  const summary = summarizeMatch(details);
  const mine = lineFor(summary, "me");
  assert.equal(mine?.result, "win");
  assert.deepEqual(mine?.scoreline, [13, 7]);
  assert.equal(mine?.damage, 240);
  assert.equal(mine?.agent, "agent");
  assert.equal(lineFor(summary, "them")?.result, "loss");
  assert.equal(lineFor(summary, "ninguém"), null);
  const perf = performance([mine!]);
  assert.equal(perf?.kd, 2);
  assert.equal(perf?.acs, 200);
  assert.equal(perf?.adr, 12);
  assert.equal(perf?.hs, 0.25);
  assert.equal(perf?.winRate, 1);
});

test("accolades: total da vida e os ganhos em cada partida", () => {
  const MVP = "745b27f0-4bc2-13a4-4ee7-77be323155c2";
  const HS = "2c8b6129-4384-230d-c7e5-cda12019533c";
  const raw = {
    tempS: { "00000000-0000-0000-0000-000000000000": { tempA: { [HS]: { id: HS, tempC: 61, tempB: 1 }, [MVP]: { id: MVP, tempC: 42, tempB: 500 }, desconhecido: { id: "x", tempC: 9, tempB: 1 } } } },
    tempM: [{ id: "m1", tempG: 1, tempP: { me: { tempA: { [MVP]: { id: MVP, tempV: 1 } } } } }],
  };
  assert.deepEqual(lifetimeAccolades(raw), [
    { id: MVP, label: "MVP da partida", count: 42, record: null },
    { id: HS, label: "Headshots", count: 61, record: "100% HS" },
  ]);
  assert.deepEqual([...accoladesByMatch(raw, "me")], [["m1", ["MVP da partida"]]]);
  assert.equal(accoladesByMatch(raw, "outro").size, 0);
});
