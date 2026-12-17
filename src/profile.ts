import { type AccoladeView, accoladesByMatch, lifetimeAccolades } from "./accolades.ts";
import { mapLimit, settle } from "./async.ts";
import type { Content, Tier } from "./content.ts";
import { cached, type Db, kvGet, kvSet } from "./db.ts";
import { AppError } from "./errors.ts";
import { lineFor, type MatchSummary, type Performance, performance, type Result, rates, summarizeMatch, sumWeapons, type WeaponLine, type WeaponStats, weaponsBySubject } from "./history.ts";
import { competitiveHistory, LIMITS } from "./match.ts";
import { isRoundBased, queueLabel } from "./queues.ts";
import { competitiveTotals, createTierTranslator, lifetimePeak } from "./ranks.ts";
import type { Accolades, Mmr, RiotApi } from "./riot/api.ts";

export type Card = { wide: string | null; small: string | null; large: string | null };
export type RankBadge = { tier: number; name: string; icon: string | null; color: string | null };
export type CurrentRank = RankBadge & { rr: number; act: string | null; thisAct: boolean };
export type PeakRank = RankBadge & { act: string | null };
export type Standing = {
  rank: CurrentRank | null;
  peak: PeakRank | null;
  competitive: { games: number; wins: number };
  act: { label: string; games: number; wins: number } | null;
};
export type MasteryView = { agent: { uuid: string; name: string; icon: string | null; role: string | null }; level: number; actLevel: number; points: number };
export type MatchView = {
  id: string;
  startedAt: number;
  lengthMs: number;
  queue: string;
  map: { name: string; image: string | null };
  agent: { name: string; icon: string | null } | null;
  result: Result;
  scoreline: [number, number] | null;
  kills: number;
  deaths: number;
  assists: number;
  acs: number | null;
  adr: number | null;
  hs: number | null;
  accolades: string[];
};
export type WeaponView = { uuid: string; name: string; icon: string | null; kills: number; deaths: number; kd: number; hs: number | null };
export type Arsenal = { matches: number; since: number | null; filling: boolean; lifetime: number | null };
type ArsenalLog = Record<string, { at: number; queue?: string; lines: Record<string, WeaponLine> }>;
export type Profile = {
  puuid: string;
  self: boolean;
  account: { name: string; tag: string } | null;
  level: number | null;
  title: string | null;
  card: Card | null;
  rank: CurrentRank | null;
  peak: PeakRank | null;
  career: { competitive: Standing["competitive"] | null; act: Standing["act"]; recent: Performance | null };
  accolades: AccoladeView[] | null;
  mastery: MasteryView[] | null;
  weapons: WeaponView[] | null;
  arsenal: Arsenal | null;
  matches: MatchView[] | null;
};

export type ScoutGame = MatchView & { rr: number | null };
export type Scout = {
  puuid: string;
  account: Profile["account"];
  level: number | null;
  card: Card | null;
  rank: CurrentRank | null;
  peak: PeakRank | null;
  act: Standing["act"];
  games: ScoutGame[] | null;
};

type Deps = { db: Db; content: Content; api: () => Promise<RiotApi> };

const TTL = { names: 60 * 60_000, mmr: 3 * 60_000, accolades: 10 * 60_000, mastery: 10 * 60_000, history: 2 * 60_000, loadout: 5 * 60_000, xp: 10 * 60_000 };
const RECENT_MATCHES = 8;
const TOP_AGENTS = 6;
const TOP_WEAPONS = 6;
const HISTORY_PAGE = 25;
const ARSENAL_REFILL_MS = 30 * 60_000;
const LIFETIME_QUEUES = ["competitive", "unrated", "premier", "swiftplay"];
const QUEUE_WEIGHT: Record<string, number> = { competitive: 1, unrated: 1, premier: 1, newmap: 1, swiftplay: 0.4, spikerush: 0.35 };
const MIN_SAMPLE = 10;

const weightOf = (queue: string | undefined) => QUEUE_WEIGHT[queue ?? "competitive"] ?? 1;

export function lifetimeGames(mmr: Mmr): { games: number; weight: number } {
  let games = 0;
  let weight = 0;
  for (const queue of LIFETIME_QUEUES) {
    for (const season of Object.values(mmr.QueueSkills?.[queue]?.SeasonalInfoBySeasonID ?? {})) {
      games += season.NumberOfGames ?? 0;
      weight += (season.NumberOfGames ?? 0) * weightOf(queue);
    }
  }
  return { games, weight };
}

export function arsenalScale(lifetimeWeight: number, archived: (string | undefined)[]): number | null {
  const sample = archived.reduce((sum, queue) => sum + weightOf(queue), 0);
  return sample >= MIN_SAMPLE && lifetimeWeight > sample ? lifetimeWeight / sample : null;
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const isUuid = (value: string): boolean => UUID.test(value);

export const badge = (t: Tier): RankBadge => ({ tier: t.tier, name: t.name, icon: t.icon, color: t.color });

export function createProfiles({ db, content, api }: Deps) {
  async function account(riot: RiotApi, puuid: string): Promise<Profile["account"]> {
    const [entry] = await cached(db, `name:${puuid}`, TTL.names, () => riot.names([puuid]));
    return entry?.GameName ? { name: entry.GameName, tag: entry.TagLine } : null;
  }

  async function standingFrom(mmr: Mmr): Promise<Standing> {
    const [tiers, acts] = await Promise.all([content.tierTables(), content.acts()]);
    const translate = createTierTranslator(tiers, acts);
    const seasons = Object.entries(mmr.QueueSkills?.competitive?.SeasonalInfoBySeasonID ?? {});
    const now = Date.now();
    const currentAct = [...acts.values()].find((a) => a.start <= now && now < a.end) ?? null;
    const latest = mmr.LatestCompetitiveUpdate;
    const latestTier = latest?.SeasonID ? translate(latest.SeasonID, latest.TierAfterUpdate) : null;
    const peak = lifetimePeak(
      seasons.map(([seasonId, info]) => ({ seasonId, start: acts.get(seasonId)?.start ?? 0, winsByTier: info.WinsByTier })),
      translate,
    );
    const actInfo = currentAct ? mmr.QueueSkills?.competitive?.SeasonalInfoBySeasonID?.[currentAct.uuid] : undefined;
    const totals = competitiveTotals(seasons.map(([, info]) => info));
    return {
      rank:
        latest && latestTier
          ? { ...badge(latestTier), rr: latest.RankedRatingAfterUpdate, act: acts.get(latest.SeasonID)?.label ?? null, thisAct: latest.SeasonID === currentAct?.uuid }
          : null,
      peak: peak ? { ...badge(peak.tier), act: acts.get(peak.seasonId)?.label ?? null } : null,
      competitive: totals,
      act: currentAct && actInfo ? { label: currentAct.label, games: actInfo.NumberOfGames, wins: actInfo.NumberOfWins } : null,
    };
  }

  async function standingOf(riot: RiotApi, puuid: string): Promise<Standing> {
    return standingFrom(await cached(db, `mmr:full:${puuid}`, TTL.mmr, () => riot.mmr(puuid)));
  }

  const summaryOf = (riot: RiotApi, id: string) =>
    settle(
      cached(db, `summary:v1:${id}`, null, async () => {
        const details = await riot.matchDetails(id);
        await cached(db, `weapons:v1:${id}`, null, async () => weaponsBySubject(details));
        return summarizeMatch(details);
      }),
      "profile",
    );
  const weaponsOf = (riot: RiotApi, id: string) => settle(cached(db, `weapons:v1:${id}`, null, async () => weaponsBySubject(await riot.matchDetails(id))), "profile");

  const filling = new Set<string>();
  const logKey = (puuid: string) => `arsenal:v1:${puuid}`;
  const readLog = (puuid: string): ArsenalLog => JSON.parse(kvGet(db, logKey(puuid)) ?? "{}") as ArsenalLog;

  function remember(puuid: string, found: { id: string; at: number; queue: string; stats: WeaponStats | null }[]): void {
    const log = readLog(puuid);
    const fresh = found.filter((f) => f.stats && !log[f.id]);
    if (!fresh.length) return;
    for (const f of fresh) log[f.id] = { at: f.at, queue: f.queue, lines: f.stats?.[puuid] ?? {} };
    kvSet(db, logKey(puuid), JSON.stringify(log));
  }

  async function fillArsenal(riot: RiotApi, puuid: string): Promise<void> {
    for (let start = 0; ; start += HISTORY_PAGE) {
      const page = await riot.matchHistory(puuid, HISTORY_PAGE, start);
      const seen = readLog(puuid);
      const missing = (page.History ?? []).filter((h) => isRoundBased(h.QueueID) && !seen[h.MatchID]);
      await mapLimit(missing, 2, async (h) => remember(puuid, [{ id: h.MatchID, at: h.GameStartTime, queue: h.QueueID, stats: await weaponsOf(riot, h.MatchID) }]));
      if (!page.History?.length || start + HISTORY_PAGE >= (page.Total ?? 0)) return;
    }
  }

  function refill(riot: RiotApi, puuid: string): Promise<void> | undefined {
    const key = `arsenal:filled:${puuid}`;
    if (filling.has(puuid) || Date.now() - Number(kvGet(db, key) ?? 0) < ARSENAL_REFILL_MS) return;
    kvSet(db, key, String(Date.now()));
    filling.add(puuid);
    return fillArsenal(riot, puuid)
      .catch((e) => console.error("[armas]", (e as Error).message))
      .finally(() => filling.delete(puuid));
  }

  async function arsenalOf(riot: RiotApi, puuid: string, recent: MatchSummary[]): Promise<{ weapons: WeaponView[] | null; arsenal: Arsenal }> {
    const [stats, weapons, mmr] = await Promise.all([
      mapLimit(recent, 3, (s) => weaponsOf(riot, s.id)),
      content.weapons(),
      settle(cached(db, `mmr:full:${puuid}`, TTL.mmr, () => riot.mmr(puuid)), "profile"),
    ]);
    remember(puuid, recent.map((s, i) => ({ id: s.id, at: s.startedAt, queue: s.queueId, stats: stats[i] ?? null })));
    refill(riot, puuid);
    const log = Object.values(readLog(puuid));
    const lifetime = mmr ? lifetimeGames(mmr) : null;
    const scale = lifetime && !filling.has(puuid) ? arsenalScale(lifetime.weight, log.map((e) => e.queue)) : null;
    const arsenal = { matches: log.length, since: log.length ? Math.min(...log.map((e) => e.at)) : null, filling: filling.has(puuid), lifetime: scale && lifetime ? lifetime.games : null };
    if (!log.length && recent.length && stats.every((s) => s === null)) return { weapons: null, arsenal };
    const list = [...sumWeapons(log.map((e) => e.lines))]
      .flatMap(([uuid, t]) => {
        const weapon = weapons.get(uuid);
        const shots = t.head + t.body + t.leg;
        return weapon && t.kills
          ? [{ uuid, name: weapon.name, icon: weapon.icon, kills: Math.round(t.kills * (scale ?? 1)), deaths: t.deaths, kd: t.kills / Math.max(1, t.deaths), hs: shots ? t.head / shots : null }]
          : [];
      })
      .sort((a, b) => b.kills - a.kills || b.kd - a.kd)
      .slice(0, TOP_WEAPONS);
    return { weapons: list, arsenal };
  }

  async function summaries(riot: RiotApi, puuid: string): Promise<MatchSummary[]> {
    const history = await cached(db, `history:${puuid}`, TTL.history, () => riot.matchHistory(puuid, RECENT_MATCHES));
    const loaded = await mapLimit((history.History ?? []).map((h) => h.MatchID), 3, (id) => summaryOf(riot, id));
    return loaded.filter((s): s is MatchSummary => s !== null);
  }

  async function competitive(riot: RiotApi, puuid: string) {
    const updates = (await competitiveHistory(db, riot, puuid)).Matches.slice(0, LIMITS.lastGames);
    const loaded = await mapLimit(updates, 3, (u) => summaryOf(riot, u.MatchID));
    return { list: loaded.filter((s): s is MatchSummary => s !== null), rr: new Map(updates.map((u) => [u.MatchID, u.RankedRatingEarned ?? null])) };
  }

  async function matchViews(puuid: string, list: MatchSummary[], accolades: Accolades | null): Promise<MatchView[]> {
    const [maps, agents] = await Promise.all([content.maps(), content.agents()]);
    const earned = accolades ? accoladesByMatch(accolades, puuid) : new Map<string, string[]>();
    return list.flatMap((summary) => {
      const line = lineFor(summary, puuid);
      if (!line) return [];
      const map = maps.get(summary.mapUrl);
      const agent = line.agent ? agents.get(line.agent) : undefined;
      const roundBased = isRoundBased(summary.queueId);
      return [
        {
          id: summary.id,
          startedAt: summary.startedAt,
          lengthMs: summary.lengthMs,
          queue: queueLabel(summary.queueId),
          map: { name: map?.name ?? "Mapa desconhecido", image: map?.icon ?? null },
          agent: agent ? { name: agent.name, icon: agent.icon } : null,
          result: line.result,
          scoreline: roundBased && line.rounds ? line.scoreline : null,
          kills: line.kills,
          deaths: line.deaths,
          assists: line.assists,
          ...rates(line, roundBased),
          accolades: earned.get(summary.id) ?? [],
        },
      ];
    });
  }

  async function masteryOf(riot: RiotApi, puuid: string): Promise<MasteryView[]> {
    const [raw, agents] = await Promise.all([cached(db, `mastery:${puuid}`, TTL.mastery, () => riot.mastery(puuid)), content.agents()]);
    return (raw.Bonsais ?? [])
      .flatMap((b) => {
        const agent = agents.get(b.BonsaiID.toLowerCase());
        const level = b.Flourish?.LongLevel ?? b.TrackProgressList?.[0]?.TrackLevel ?? 0;
        const points = b.Flourish?.Points ?? 0;
        return agent && (level > 0 || points > 0) ? [{ agent, level, actLevel: b.Flourish?.ShortLevel ?? 0, points }] : [];
      })
      .sort((a, b) => b.level - a.level || b.points - a.points)
      .slice(0, TOP_AGENTS);
  }

  async function identity(riot: RiotApi, puuid: string, latest: MatchSummary | undefined) {
    if (puuid === riot.puuid) {
      const [loadout, xp] = await Promise.all([
        settle(cached(db, `loadout:${puuid}`, TTL.loadout, () => riot.loadout()), "profile"),
        settle(cached(db, `xp:${puuid}`, TTL.xp, () => riot.accountXp()), "profile"),
      ]);
      const id = loadout?.Identity;
      return { cardId: id?.PlayerCardID ?? null, titleId: id?.PlayerTitleID ?? null, level: xp?.Progress.Level ?? id?.AccountLevel ?? null };
    }
    const line = latest?.players.find((p) => p.puuid === puuid);
    return { cardId: line?.card ?? null, titleId: line?.title ?? null, level: line?.level || null };
  }

  return {
    async standing(puuid: string, riot?: RiotApi): Promise<Standing | null> {
      return settle(standingOf(riot ?? (await api()), puuid), "profile");
    },

    async keepArsenal(): Promise<void> {
      const riot = await api();
      await refill(riot, riot.puuid);
    },

    async name(puuid: string): Promise<Profile["account"]> {
      return settle(account(await api(), puuid), "profile");
    },

    async scout(puuid: string): Promise<Scout> {
      if (!isUuid(puuid)) throw new AppError("invalid", "Jogador inválido.");
      const riot = await api();
      const target = puuid.toLowerCase();
      const [name, standing, recent] = await Promise.all([
        settle(account(riot, target), "profile"),
        settle(standingOf(riot, target), "profile"),
        settle(competitive(riot, target), "profile"),
      ]);
      const who = await identity(riot, target, recent?.list[0]);
      const [card, games] = await Promise.all([who.cardId ? content.playerCard(who.cardId) : null, recent ? matchViews(target, recent.list, null) : null]);
      return {
        puuid: target,
        account: name,
        level: who.level,
        card,
        rank: standing?.rank ?? null,
        peak: standing?.peak ?? null,
        act: standing?.act ?? null,
        games: games && games.map((g) => ({ ...g, rr: recent?.rr.get(g.id) ?? null })),
      };
    },

    async profile(puuid?: string): Promise<Profile> {
      if (puuid !== undefined && !isUuid(puuid)) throw new AppError("invalid", "Jogador inválido.");
      const riot = await api();
      const target = puuid?.toLowerCase() ?? riot.puuid;
      const [name, standing, accolades, mastery, recent] = await Promise.all([
        settle(account(riot, target), "profile"),
        settle(standingOf(riot, target), "profile"),
        settle(cached(db, `accolades:${target}`, TTL.accolades, () => riot.accolades(target)), "profile"),
        settle(masteryOf(riot, target), "profile"),
        settle(summaries(riot, target), "profile"),
      ]);
      const who = await identity(riot, target, recent?.[0]);
      const roundBased = (recent ?? []).filter((s) => isRoundBased(s.queueId));
      const [card, title, matches, arms] = await Promise.all([
        who.cardId ? content.playerCard(who.cardId) : null,
        who.titleId ? content.playerTitle(who.titleId) : null,
        recent ? matchViews(target, recent, accolades) : null,
        recent ? arsenalOf(riot, target, roundBased) : null,
      ]);
      const lines = roundBased.flatMap((s) => lineFor(s, target) ?? []);
      return {
        puuid: target,
        self: target === riot.puuid,
        account: name,
        level: who.level,
        title,
        card,
        rank: standing?.rank ?? null,
        peak: standing?.peak ?? null,
        career: { competitive: standing?.competitive ?? null, act: standing?.act ?? null, recent: performance(lines) },
        accolades: accolades ? lifetimeAccolades(accolades) : null,
        mastery,
        weapons: arms?.weapons ?? null,
        arsenal: arms?.arsenal ?? null,
        matches,
      };
    },
  };
}

export type Profiles = ReturnType<typeof createProfiles>;
