import type { App } from "./app.ts";
import { settle } from "./async.ts";
import { favoritableSkins, MIN_RARITY_RANK } from "./catalog.ts";
import { whenConnected } from "./connection.ts";
import type { AccessoryKind, Rarity, Skin } from "./content.ts";
import { cached, latestMatch } from "./db.ts";
import { listFavs } from "./favs.ts";
import type { MatchReport, PlayerReport } from "./match.ts";
import { createPaletteStore } from "./palette.ts";
import { ITEM_TYPES } from "./riot/api.ts";
import { AuthExpiredError } from "./riot/auth.ts";
import type { StoreItem } from "./store.ts";

const CURRENCY = { vp: "85ad13f7-3d1b-5128-9eb2-7cd8ee0b5741", rp: "e59aa87c-4cbf-517a-5983-6e81511be9b7", kc: "85ca954a-41f2-ce94-9b45-8ca3dd39a00d" };
const ACCESSORY_KINDS = new Set<string>(["spray", "buddy", "card", "title", "flex"] satisfies AccessoryKind[]);
const VP_ICON = `https://media.valorant-api.com/currencies/${CURRENCY.vp}/displayicon.png`;
const RP_ICON = `https://media.valorant-api.com/currencies/${CURRENCY.rp}/displayicon.png`;
const KC_ICON = `https://media.valorant-api.com/currencies/${CURRENCY.kc}/displayicon.png`;

const CATEGORY_ORDER = ["Sidearm", "SMG", "Shotgun", "Rifle", "Sniper", "Heavy", "Melee", "Other"];
const WEAPON_ORDER = ["Classic", "Shorty", "Frenzy", "Ghost", "Bandit", "Sheriff", "Stinger", "Spectre", "Bucky", "Judge", "Bulldog", "Guardian", "Warden", "Phantom", "Vandal", "Marshal", "Outlaw", "Operator", "Ares", "Odin", "Melee"];
const weaponRank = (w: { category?: string | null; weapon?: string | null }) =>
  CATEGORY_ORDER.indexOf(w.category ?? "Other") * 100 + (WEAPON_ORDER.indexOf(w.weapon ?? "") + 1 || 99);

export function createDashboard(app: App) {
  const { db, content } = app;
  const palettes = createPaletteStore(db);

  function slim(skin: Skin, rarities: Map<string, Rarity>) {
    return {
      uuid: skin.uuid,
      name: skin.name,
      localName: skin.localName ?? null,
      weapon: skin.weapon ?? null,
      category: skin.category ?? null,
      rarity: (skin.rarity && rarities.get(skin.rarity)) || null,
      icon: skin.icon,
    };
  }

  async function owned(api: Awaited<ReturnType<App["api"]>>): Promise<Set<string>> {
    const levels = await cached(db, `owned:${api.puuid}`, 10 * 60_000, async () =>
      ((await api.entitlements(ITEM_TYPES.skinLevel)).Entitlements ?? []).map((e) => e.ItemID),
    );
    const { byLevel } = await content.skins();
    return new Set(levels.flatMap((l) => byLevel.get(l)?.uuid ?? []));
  }

  return {
    overview: () =>
      whenConnected(app.login.get, async () => {
        const api = await app.api();
        const me = api.puuid;
        const [names, wallet, loadout, xp, mmr, tiers] = await Promise.all([
          settle(cached(db, `name:${me}`, 60 * 60_000, () => api.names([me]))),
          settle(cached(db, `wallet:${me}`, 60_000, () => api.wallet())),
          settle(cached(db, `loadout:${me}`, 5 * 60_000, () => api.loadout())),
          settle(cached(db, `xp:${me}`, 10 * 60_000, () => api.accountXp())),
          settle(cached(db, `mmr:${me}`, 5 * 60_000, () => api.competitiveUpdates(me, 1))),
          content.tiers(),
        ]);
        const identity = loadout?.Identity;
        const [card, title] = await Promise.all([
          identity ? content.playerCard(identity.PlayerCardID) : null,
          identity?.PlayerTitleID ? content.playerTitle(identity.PlayerTitleID) : null,
        ]);
        const last = mmr?.Matches[0];
        const tier = last ? tiers.get(last.TierAfterUpdate) : undefined;
        const name = names?.[0];
        return {
          connected: true as const,
          login: app.login.get(),
          account: name ? { name: name.GameName, tag: name.TagLine } : null,
          level: xp?.Progress.Level ?? identity?.AccountLevel ?? null,
          title,
          card,
          rank: tier && last ? { tier: tier.tier, name: tier.name, icon: tier.icon, color: tier.color, rr: last.RankedRatingAfterUpdate } : null,
          wallet: wallet
            ? [
                { id: "vp", name: "VP", amount: wallet.Balances[CURRENCY.vp] ?? 0, icon: VP_ICON },
                { id: "rp", name: "Radianita", amount: wallet.Balances[CURRENCY.rp] ?? 0, icon: RP_ICON },
                { id: "kc", name: "Kingdom Credits", amount: wallet.Balances[CURRENCY.kc] ?? 0, icon: KC_ICON },
              ]
            : null,
        };
      }),

    store: () =>
      whenConnected(app.login.get, async () => {
        const [view, rarities] = await Promise.all([app.store(), content.rarities()]);
        const item = <T extends StoreItem>(i: T) => ({ ...i, rarity: (i.rarity && rarities.get(i.rarity)) || null });
        const bundles = await Promise.all(
          view.bundles.map(async (b) => ({ ...b, ...((await content.bundle(b.uuid)) ?? { name: "Pacote em destaque", image: null }), skins: b.skins.map(item) })),
        );
        const kinds = Object.entries(ITEM_TYPES).filter((e): e is [AccessoryKind, string] => ACCESSORY_KINDS.has(e[0]));
        const accessories =
          view.accessories &&
          (await Promise.all(
            view.accessories.map(async (a) => {
              const kind = kinds.find(([, id]) => id === a.type)?.[0];
              const found = kind ? await content.accessory(kind, a.itemId) : null;
              return { uuid: a.itemId, kind: kind ?? null, name: found?.name ?? "Item desconhecido", icon: found?.icon ?? null, text: found?.text ?? null, quantity: a.quantity, price: a.price };
            }),
          ));
        return {
          connected: true as const,
          vpIcon: VP_ICON,
          bundles,
          daily: view.daily.map(item),
          dailyResetsInSeconds: view.dailyResetsInSeconds,
          nightMarket: view.nightMarket?.map(item) ?? null,
          nightMarketEndsInSeconds: view.nightMarketEndsInSeconds,
          kcIcon: KC_ICON,
          accessories,
          accessoriesEndInSeconds: view.accessoriesEndInSeconds,
        };
      }),

    async catalog() {
      const { skins, rarities } = await favoritableSkins(content);
      const list = skins
        .map((s) => ({ ...slim(s, rarities), palette: palettes.get(s.uuid, s.icon) }))
        .sort((a, b) => weaponRank(a) - weaponRank(b) || a.name.localeCompare(b.name));
      const pending = list.filter((s) => !s.palette && s.icon).length;
      if (pending) void palettes.warm(skins);
      return { rarities: [...rarities.values()].filter((r) => r.rank >= MIN_RARITY_RANK).sort((a, b) => a.rank - b.rank), skins: list, pending };
    },

    async warmPalettes() {
      await palettes.warm((await favoritableSkins(content)).skins);
    },

    async skin(uuid: string) {
      const [{ byUuid }, rarities] = await Promise.all([content.skins(), content.rarities()]);
      const skin = byUuid.get(uuid);
      if (!skin) return null;
      const me = app.currentPuuid();
      const favorite = !!me && listFavs(db, me).some((f) => f.skinUuid === uuid);
      let price: number | null = null;
      let isOwned: boolean | null = null;
      let inStore: "daily" | "night" | "bundle" | null = null;
      try {
        const api = await app.api();
        const [o, view] = await Promise.all([settle(owned(api)), settle(app.store())]);
        isOwned = o ? o.has(uuid) : null;
        const daily = view?.daily.find((i) => i.skinUuid === uuid);
        const night = view?.nightMarket?.find((i) => i.skinUuid === uuid);
        const bundled = view?.bundles.flatMap((b) => b.skins).find((i) => i.skinUuid === uuid);
        if (daily) [inStore, price] = ["daily", daily.price];
        else if (night) [inStore, price] = ["night", night.discountedPrice];
        else if (bundled) [inStore, price] = ["bundle", bundled.price || null];
      } catch (error) {
        if (!(error instanceof AuthExpiredError)) throw error;
      }
      return { ...slim(skin, rarities), chromas: skin.chromas ?? [], levels: skin.levels ?? [], favorite, price, owned: isOwned, inStore, vpIcon: VP_ICON };
    },

    async favorites() {
      const [{ byUuid }, rarities] = await Promise.all([content.skins(), content.rarities()]);
      const me = app.currentPuuid();
      const favs = me ? listFavs(db, me, byUuid) : [];
      let today = new Map<string, "daily" | "night" | "bundle">();
      try {
        const view = await app.store();
        for (const b of view.bundles) for (const i of b.skins) if (i.skinUuid) today.set(i.skinUuid, "bundle");
        for (const i of view.nightMarket ?? []) if (i.skinUuid) today.set(i.skinUuid, "night");
        for (const i of view.daily) if (i.skinUuid) today.set(i.skinUuid, "daily");
      } catch (error) {
        if (!(error instanceof AuthExpiredError)) console.error("[favorites]", (error as Error).message);
        today = new Map();
      }
      return {
        favorites: favs.map((f) => {
          const skin = byUuid.get(f.skinUuid);
          return skin ? { ...slim(skin, rarities), inStore: today.get(skin.uuid) ?? null } : { uuid: f.skinUuid, name: f.name, localName: null, weapon: null, category: null, rarity: null, icon: null, inStore: null };
        }),
      };
    },

    collection: () =>
      whenConnected(app.login.get, async () => {
        const api = await app.api();
        const [mine, loadout, { byUuid }, rarities] = await Promise.all([
          owned(api),
          settle(cached(db, `loadout:${api.puuid}`, 5 * 60_000, () => api.loadout())),
          content.skins(),
          content.rarities(),
        ]);
        const equipped = new Set(loadout?.Guns.map((g) => g.SkinID) ?? []);
        type Owned = ReturnType<typeof slim> & { equipped: boolean };
        const groups = new Map<string, { weapon: string; category: string; skins: Owned[] }>();
        for (const uuid of mine) {
          const skin = byUuid.get(uuid);
          if (!skin) continue;
          const key = skin.weapon ?? "Other";
          const group = groups.get(key) ?? { weapon: key, category: skin.category ?? "Other", skins: [] };
          group.skins.push({ ...slim(skin, rarities), equipped: equipped.has(uuid) });
          groups.set(key, group);
        }
        const weapons = [...groups.values()]
          .sort((a, b) => weaponRank(a) - weaponRank(b))
          .map((g) => ({ ...g, skins: g.skins.sort((a, b) => (b.rarity?.rank ?? -1) - (a.rarity?.rank ?? -1) || a.name.localeCompare(b.name)) }));
        return { connected: true as const, total: mine.size, weapons };
      }),

    async matches() {
      const [maps, tiers, agents] = await Promise.all([content.maps(), content.tiers(), content.agents()]);
      const m = latestMatch<MatchReport>(db);
      const agent = (id?: string | null) => {
        const a = id ? agents.get(id) : undefined;
        return a ? { name: a.name, icon: a.icon } : null;
      };
      const decorate = (players: PlayerReport[]) =>
        players.map((p) => (p.hidden ? { ...p, agent: agent(p.agentId) } : { ...p, agent: agent(p.agentId), tierIcon: (p.tierId && tiers.get(p.tierId)?.icon) || null }));
      const average = (players: PlayerReport[] | undefined) => {
        const ids = (players ?? []).flatMap((p) => (!p.hidden && p.tierId ? [p.tierId] : []));
        const tier = ids.length ? tiers.get(Math.round(ids.reduce((a, b) => a + b, 0) / ids.length)) : undefined;
        return tier ? { name: tier.name, icon: tier.icon } : null;
      };
      return {
        owner: true,
        match: m && {
          ...m,
          mapImage: (m.mapUrl && maps.get(m.mapUrl)?.icon) || null,
          players: decorate(m.players),
          enemies: m.enemies ? decorate(m.enemies) : null,
          average: { allies: average(m.players), enemies: average(m.enemies) },
        },
      };
    },

    inMatch(puuid: string): boolean {
      const m = latestMatch<MatchReport>(db);
      return !!m && [...m.players, ...(m.enemies ?? [])].some((p) => !p.hidden && p.puuid === puuid);
    },
  };
}
export type Dashboard = ReturnType<typeof createDashboard>;
