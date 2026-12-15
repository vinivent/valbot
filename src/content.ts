const BASE = "https://valorant-api.com/v1";

export type Chroma = { uuid: string; name: string; render: string | null; swatch: string | null; video: string | null };
export type Level = { uuid: string; name: string; icon: string | null; video: string | null; kind: string | null };
export type Rarity = { uuid: string; name: string; color: string; icon: string; rank: number };

export type Skin = {
  uuid: string;
  name: string;
  localName?: string;
  weapon?: string;
  weaponUuid?: string;
  category?: string;
  rarity?: string | null;
  theme?: string | null;
  icon: string | null;
  levelUuids: string[];
  chromas?: Chroma[];
  levels?: Level[];
};

export type Tier = { tier: number; name: string; icon: string | null; color: string | null };
export type TierTables = { tables: Map<string, Map<number, Tier>>; latest: string };
export type Act = { uuid: string; label: string; start: number; end: number; tiers: string | null };
export type Agent = { uuid: string; name: string; icon: string | null; role: string | null };
export type MapInfo = { name: string; splash: string | null; icon: string | null };
export type Bundle = { uuid: string; name: string; image: string | null };
export type WeaponInfo = { uuid: string; name: string; icon: string | null };
export type AccessoryKind = "spray" | "buddy" | "card" | "title" | "flex";
export type Accessory = { kind: AccessoryKind; name: string; icon: string | null; text: string | null };

type RawAccessory = { displayName: string; displayIcon?: string | null; fullTransparentIcon?: string | null; largeArt?: string | null; titleText?: string | null };
const ACCESSORY_PATHS: Record<AccessoryKind, string> = { spray: "sprays", buddy: "buddies/levels", card: "playercards", title: "playertitles", flex: "flex" };

const CATEGORIES: Record<string, string> = {
  "EEquippableCategory::Sidearm": "Sidearm",
  "EEquippableCategory::SMG": "SMG",
  "EEquippableCategory::Shotgun": "Shotgun",
  "EEquippableCategory::Rifle": "Rifle",
  "EEquippableCategory::Sniper": "Sniper",
  "EEquippableCategory::Heavy": "Heavy",
  "EEquippableCategory::Melee": "Melee",
};

function memo<T>(ttlMs: number, load: () => Promise<T>): () => Promise<T> {
  let entry: { at: number; value: Promise<T> } | undefined;
  return () => {
    if (!entry || Date.now() - entry.at > ttlMs) {
      const value = load();
      entry = { at: Date.now(), value };
      value.catch(() => (entry = undefined));
    }
    return entry.value;
  };
}

function titleCase(text: string): string {
  return text.toLocaleLowerCase("pt-BR").replace(/(^|\s)\p{L}/gu, (c) => c.toLocaleUpperCase("pt-BR"));
}

function seasonName(text: string): string {
  return text
    .split(/(\s+)/)
    .map((word) => (/^(?:[ivx]+|v\d+)$/i.test(word) ? word.toUpperCase() : titleCase(word)))
    .join("");
}

type RawBundle = { displayName: string; extraDescription: string | null; promoDescription: string | null };
type RawReward = { type: string; uuid: string } | null;
type RawContract = { content: { chapters: { levels: { reward: RawReward }[] | null; freeRewards: RawReward[] | null }[] | null } | null };

const LIMITED_TEXT = /limited edition|won.t return|team capsules/i;

export function isLimitedBundle(bundle: RawBundle): boolean {
  return /^Champions \d{4}$/i.test(bundle.displayName) || LIMITED_TEXT.test(`${bundle.extraDescription ?? ""} ${bundle.promoDescription ?? ""}`);
}

function isDefaultSkin(name: string, rarity: string | null): boolean {
  return !rarity && (/^Standard /.test(name) || name === "Random Favorite Skin" || name === "Melee");
}

export class Content {
  #language: string;

  constructor(language: string) {
    this.#language = language;
  }

  async #get<T>(path: string, language: string | null = this.#language): Promise<T> {
    const url = `${BASE}${path}${language ? `${path.includes("?") ? "&" : "?"}language=${language}` : ""}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
    if (!res.ok) throw new Error(`valorant-api.com ${path} → HTTP ${res.status}`);
    return ((await res.json()) as { data: T }).data;
  }

  clientVersion = memo(60 * 60_000, async () => (await this.#get<{ riotClientVersion: string }>("/version", null)).riotClientVersion);

  rarities = memo(12 * 60 * 60_000, async () => {
    type Raw = { uuid: string; devName: string; highlightColor: string; displayIcon: string; rank: number };
    const raw = await this.#get<Raw[]>("/contenttiers", "en-US");
    return new Map<string, Rarity>(
      raw.map((t) => [t.uuid, { uuid: t.uuid, name: t.devName, color: `#${t.highlightColor.slice(0, 6)}`, icon: t.displayIcon, rank: t.rank }]),
    );
  });

  skins = memo(12 * 60 * 60_000, async () => {
    type RawSkin = {
      uuid: string;
      displayName: string;
      contentTierUuid: string | null;
      themeUuid: string | null;
      displayIcon: string | null;
      chromas: { uuid: string; displayName: string; fullRender: string | null; displayIcon: string | null; swatch: string | null; streamedVideo: string | null }[];
      levels: { uuid: string; displayName: string; displayIcon: string | null; streamedVideo: string | null; levelItem: string | null }[];
    };
    type RawWeapon = { uuid: string; displayName: string; category: string; skins: RawSkin[] };
    const [weapons, local] = await Promise.all([
      this.#get<RawWeapon[]>("/weapons", "en-US"),
      this.#get<{ uuid: string; displayName: string }[]>("/weapons/skins", "pt-BR").catch(() => []),
    ]);
    const localNames = new Map(local.map((s) => [s.uuid, s.displayName]));
    const all: Skin[] = [];
    for (const w of weapons) {
      for (const s of w.skins) {
        if (isDefaultSkin(s.displayName, s.contentTierUuid)) continue;
        const localName = localNames.get(s.uuid);
        all.push({
          uuid: s.uuid,
          name: s.displayName,
          localName: localName && localName !== s.displayName ? localName : undefined,
          weapon: w.displayName,
          weaponUuid: w.uuid,
          category: CATEGORIES[w.category] ?? "Other",
          rarity: s.contentTierUuid,
          theme: s.themeUuid,
          icon: s.levels[0]?.displayIcon ?? s.displayIcon ?? s.chromas[0]?.fullRender ?? null,
          levelUuids: s.levels.map((l) => l.uuid),
          chromas: s.chromas.map((c) => ({
            uuid: c.uuid,
            name: c.displayName,
            render: c.fullRender ?? c.displayIcon,
            swatch: c.swatch,
            video: c.streamedVideo,
          })),
          levels: s.levels.map((l) => ({
            uuid: l.uuid,
            name: l.displayName,
            icon: l.displayIcon,
            video: l.streamedVideo,
            kind: l.levelItem?.replace("EEquippableSkinLevelItem::", "") ?? null,
          })),
        });
      }
    }
    const byLevel = new Map<string, Skin>();
    const byUuid = new Map<string, Skin>();
    const byChroma = new Map<string, Skin>();
    for (const skin of all) {
      byUuid.set(skin.uuid, skin);
      for (const level of skin.levelUuids) byLevel.set(level, skin);
      for (const chroma of skin.chromas ?? []) byChroma.set(chroma.uuid, skin);
    }
    return { all, byLevel, byUuid, byChroma };
  });

  limitedSkins = memo(12 * 60 * 60_000, async (): Promise<Set<string>> => {
    const [bundles, themes, contracts, { all, byLevel }] = await Promise.all([
      this.#get<RawBundle[]>("/bundles", "en-US"),
      this.#get<{ uuid: string; displayName: string }[]>("/themes", "en-US"),
      this.#get<RawContract[]>("/contracts", "en-US"),
      this.skins(),
    ]);
    const limitedNames = new Set(bundles.filter(isLimitedBundle).map((b) => b.displayName.toLowerCase()));
    const limitedThemes = new Set(themes.filter((t) => limitedNames.has(t.displayName.toLowerCase())).map((t) => t.uuid));
    const limited = new Set(all.filter((s) => s.theme && limitedThemes.has(s.theme)).map((s) => s.uuid));
    for (const contract of contracts) {
      for (const chapter of contract.content?.chapters ?? []) {
        for (const reward of [...(chapter.levels ?? []).map((l) => l.reward), ...(chapter.freeRewards ?? [])]) {
          const skin = reward?.type === "EquippableSkinLevel" ? byLevel.get(reward.uuid) : undefined;
          if (skin) limited.add(skin.uuid);
        }
      }
    }
    return limited;
  });

  tierTables = memo(12 * 60 * 60_000, async (): Promise<TierTables> => {
    type Raw = { tier: number; tierName: string; smallIcon: string | null; largeIcon: string | null; color: string | null };
    const episodes = await this.#get<{ uuid: string; tiers: Raw[] }[]>("/competitivetiers");
    const tables = new Map(
      episodes.map((e) => [
        e.uuid,
        new Map<number, Tier>(
          e.tiers.map((t) => [t.tier, { tier: t.tier, name: titleCase(t.tierName), icon: t.largeIcon ?? t.smallIcon, color: t.color ? `#${t.color.slice(0, 6)}` : null }]),
        ),
      ]),
    );
    return { tables, latest: episodes.at(-1)?.uuid ?? "" };
  });

  async tiers(): Promise<Map<number, Tier>> {
    const { tables, latest } = await this.tierTables();
    return tables.get(latest) ?? new Map();
  }

  acts = memo(12 * 60 * 60_000, async () => {
    type RawSeason = { uuid: string; displayName: string; title: string | null; type: string | null; startTime: string; endTime: string; parentUuid: string | null };
    const [seasons, competitive] = await Promise.all([
      this.#get<RawSeason[]>("/seasons"),
      this.#get<{ seasonUuid: string; competitiveTiersUuid: string }[]>("/seasons/competitive", null),
    ]);
    const byUuid = new Map(seasons.map((s) => [s.uuid, s]));
    const tables = new Map(competitive.map((c) => [c.seasonUuid, c.competitiveTiersUuid]));
    const label = (s: RawSeason) => {
      if (s.title) return seasonName(s.title.replace(/\s*\/\/\s*/, " · "));
      const parent = byUuid.get(s.parentUuid ?? "");
      return parent ? `${seasonName(parent.displayName)} · ${seasonName(s.displayName)}` : seasonName(s.displayName);
    };
    return new Map<string, Act>(
      seasons
        .filter((s) => s.type === "EAresSeasonType::Act")
        .map((s) => [s.uuid, { uuid: s.uuid, label: label(s), start: Date.parse(s.startTime), end: Date.parse(s.endTime), tiers: tables.get(s.uuid) ?? null }]),
    );
  });

  weapons = memo(12 * 60 * 60_000, async () => {
    const raw = await this.#get<{ uuid: string; displayName: string; displayIcon: string | null }[]>("/weapons");
    return new Map<string, WeaponInfo>(raw.map((w) => [w.uuid.toLowerCase(), { uuid: w.uuid, name: w.displayName, icon: w.displayIcon }]));
  });

  agents = memo(12 * 60 * 60_000, async () => {
    type Raw = { uuid: string; displayName: string; displayIcon: string | null; displayIconSmall: string | null; role: { displayName: string } | null };
    const agents = await this.#get<Raw[]>("/agents?isPlayableCharacter=true");
    return new Map<string, Agent>(agents.map((a) => [a.uuid, { uuid: a.uuid, name: a.displayName, icon: a.displayIconSmall ?? a.displayIcon, role: a.role?.displayName ?? null }]));
  });

  maps = memo(12 * 60 * 60_000, async () => {
    const maps = await this.#get<{ mapUrl: string; displayName: string; splash: string | null; listViewIcon: string | null }[]>("/maps");
    return new Map<string, MapInfo>(maps.map((m) => [m.mapUrl, { name: m.displayName, splash: m.splash, icon: m.listViewIcon }]));
  });

  #bundles = new Map<string, Promise<Bundle | null>>();
  bundle(uuid: string): Promise<Bundle | null> {
    let found = this.#bundles.get(uuid);
    if (!found) {
      found = this.#get<{ displayName: string; displayIcon: string | null; displayIcon2: string | null }>(`/bundles/${uuid}`, "en-US")
        .then((b) => ({ uuid, name: b.displayName, image: b.displayIcon2 ?? b.displayIcon }))
        .catch(() => null);
      this.#bundles.set(uuid, found);
    }
    return found;
  }

  #cards = new Map<string, Promise<{ wide: string | null; small: string | null; large: string | null } | null>>();
  playerCard(uuid: string) {
    let found = this.#cards.get(uuid);
    if (!found) {
      found = this.#get<{ wideArt: string | null; smallArt: string | null; largeArt: string | null }>(`/playercards/${uuid}`, null)
        .then((c) => ({ wide: c.wideArt, small: c.smallArt, large: c.largeArt }))
        .catch(() => null);
      this.#cards.set(uuid, found);
    }
    return found;
  }

  #accessories = new Map<string, Promise<Accessory | null>>();
  accessory(kind: AccessoryKind, uuid: string): Promise<Accessory | null> {
    const key = `${kind}:${uuid}`;
    let found = this.#accessories.get(key);
    if (!found) {
      found = this.#get<RawAccessory>(`/${ACCESSORY_PATHS[kind]}/${uuid}`)
        .then((a) => ({ kind, name: a.displayName, icon: a.largeArt ?? a.fullTransparentIcon ?? a.displayIcon ?? null, text: a.titleText ?? null }))
        .catch(() => null);
      this.#accessories.set(key, found);
    }
    return found;
  }

  #titles = new Map<string, Promise<string | null>>();
  playerTitle(uuid: string): Promise<string | null> {
    let found = this.#titles.get(uuid);
    if (!found) {
      found = this.#get<{ titleText: string | null }>(`/playertitles/${uuid}`, this.#language)
        .then((t) => t.titleText)
        .catch(() => null);
      this.#titles.set(uuid, found);
    }
    return found;
  }
}
