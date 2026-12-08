// Dados estáticos (nomes, imagens, elos, mapas) da valorant-api.com: grátis e sem chave.
const BASE = "https://valorant-api.com/v1";

export type Skin = { uuid: string; name: string; englishName?: string; icon: string | null; levelUuids: string[] };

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

export class Content {
  #language: string;

  constructor(language: string) {
    this.#language = language;
  }

  async #get<T>(path: string, language: string | null = this.#language): Promise<T> {
    const url = `${BASE}${path}${language ? `?language=${language}` : ""}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
    if (!res.ok) throw new Error(`valorant-api.com ${path} → HTTP ${res.status}`);
    return ((await res.json()) as { data: T }).data;
  }

  clientVersion = memo(60 * 60_000, async () => (await this.#get<{ riotClientVersion: string }>("/version", null)).riotClientVersion);

  skins = memo(12 * 60 * 60_000, async () => {
    type Raw = { uuid: string; displayName: string; displayIcon: string | null; levels: { uuid: string; displayIcon: string | null }[] };
    // Nome em inglês também, porque muita gente conhece a skin assim (Reaver = Saqueador).
    const [raw, english] = await Promise.all([
      this.#get<Raw[]>("/weapons/skins"),
      this.#language === "en-US" ? Promise.resolve([]) : this.#get<Raw[]>("/weapons/skins", "en-US"),
    ]);
    const englishNames = new Map(english.map((s) => [s.uuid, s.displayName]));
    const all: Skin[] = raw.map((s) => ({
      uuid: s.uuid,
      name: s.displayName,
      englishName: englishNames.get(s.uuid),
      icon: s.levels[0]?.displayIcon ?? s.displayIcon,
      levelUuids: s.levels.map((l) => l.uuid),
    }));
    // A loja devolve o UUID do nível da skin, não da skin.
    const byLevel = new Map<string, Skin>();
    for (const skin of all) for (const level of skin.levelUuids) byLevel.set(level, skin);
    return { all, byLevel };
  });

  tiers = memo(12 * 60 * 60_000, async () => {
    const episodes = await this.#get<{ tiers: { tier: number; tierName: string }[] }[]>("/competitivetiers");
    const latest = episodes.at(-1)?.tiers ?? [];
    return new Map(latest.map((t) => [t.tier, titleCase(t.tierName)]));
  });

  maps = memo(12 * 60 * 60_000, async () => {
    const maps = await this.#get<{ mapUrl: string; displayName: string }[]>("/maps");
    return new Map(maps.map((m) => [m.mapUrl, m.displayName]));
  });
}
