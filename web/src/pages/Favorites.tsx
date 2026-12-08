import { Search, Star, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { rarityText } from "../components/Mesh";
import { SkinTile, StoreSkinCard } from "../components/SkinCard";
import { ErrorPanel, PageTitle, Skeleton, StarBurst } from "../components/ui";
import { type Catalog, type CatalogSkin, type Favorite, type Swatch, useApi } from "../lib/api";
import { setFavorite } from "../lib/favorites";

const normalize = (t: string) => t.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();
const IN_STORE = { daily: "Na loja hoje", night: "No Mercado Noturno", bundle: "No pacote em destaque" };

const COLORS: [string, string][] = [
  ["Preto", "#1b1d21"],
  ["Cinza", "#8a8f96"],
  ["Branco", "#ece8e1"],
  ["Vermelho", "#e0303e"],
  ["Rosa", "#e85aa8"],
  ["Roxo", "#8a4ad8"],
  ["Azul", "#3a6ee8"],
  ["Ciano", "#2ec8d0"],
  ["Verde", "#3fb860"],
  ["Amarelo", "#f2d43a"],
  ["Dourado", "#d4a640"],
  ["Laranja", "#f07a28"],
  ["Marrom", "#8a5a34"],
];
const COLOR_HEX = new Map(COLORS);
const COLOR_ORDER = COLORS.map(([c]) => c);
const NEUTRAL = new Set(["Preto", "Cinza", "Branco"]);

function paletteKey(p: Swatch[] | null): string | null {
  if (!p?.length) return null;
  const [main, ...rest] = p;
  const accent = (NEUTRAL.has(main!.name) ? rest.find((s) => !NEUTRAL.has(s.name)) : undefined) ?? rest[0];
  if (!accent) return main!.name;
  return [main!.name, accent.name].sort((a, b) => COLOR_ORDER.indexOf(a) - COLOR_ORDER.indexOf(b)).join("+");
}
function hasColor(p: Swatch[] | null, color: string): boolean {
  const swatch = p?.find((s) => s.name === color);
  if (!swatch) return false;
  if (NEUTRAL.has(color)) return swatch.share >= 0.3;
  return swatch.share >= 0.2 || (swatch.share >= 0.12 && p!.find((s) => !NEUTRAL.has(s.name)) === swatch);
}

const paletteLabel = (key: string) => {
  const [a, b] = key.split("+");
  return b ? `${a} e ${b.toLowerCase()}` : `Só ${a!.toLowerCase()}`;
};

const WEAPON_POPULARITY = ["Vandal", "Phantom", "Melee", "Operator", "Sheriff", "Classic", "Spectre", "Ghost", "Marshal", "Outlaw", "Guardian", "Bulldog", "Warden", "Judge", "Stinger", "Frenzy", "Shorty", "Bucky", "Bandit", "Odin", "Ares"];
const WEAPON_PT: Record<string, string> = { Melee: "Faca" };
const popularity = (w: string | null) => {
  const i = WEAPON_POPULARITY.indexOf(w ?? "");
  return i < 0 ? 99 : i;
};
const SORTS = {
  usadas: { label: "Mais usadas", compare: (a: CatalogSkin, b: CatalogSkin) => popularity(a.weapon) - popularity(b.weapon) || (b.rarity?.rank ?? 0) - (a.rarity?.rank ?? 0) || a.name.localeCompare(b.name) },
  raridade: { label: "Raridade", compare: (a: CatalogSkin, b: CatalogSkin) => (b.rarity?.rank ?? 0) - (a.rarity?.rank ?? 0) || popularity(a.weapon) - popularity(b.weapon) || a.name.localeCompare(b.name) },
  nome: { label: "A–Z", compare: (a: CatalogSkin, b: CatalogSkin) => a.name.localeCompare(b.name) },
};
type SortKey = keyof typeof SORTS;
const PAGE = 48;

const sticky = new Map<string, unknown>();
function useSticky<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => (sticky.has(key) ? (sticky.get(key) as T) : initial));
  useEffect(() => {
    sticky.set(key, value);
  }, [key, value]);
  return [value, setValue] as const;
}

function StarToggle({ skin, favorite }: { skin: { uuid: string; name: string }; favorite: boolean }) {
  const [busy, setBusy] = useState(false);
  const [burst, setBurst] = useState(0);
  async function toggle() {
    setBusy(true);
    try {
      await setFavorite(skin, !favorite);
      if (!favorite) setBurst((n) => n + 1);
    } catch {
    } finally {
      setBusy(false);
    }
  }
  return (
    <button
      type="button"
      onClick={toggle}
      disabled={busy}
      aria-pressed={favorite}
      aria-label={favorite ? `Tirar ${skin.name} das favoritas` : `Favoritar ${skin.name}`}
      className={`relative grid size-9 shrink-0 place-items-center transition-[color,background-color,transform] duration-150 ease-out-expo active:scale-90 disabled:opacity-60 ${favorite ? "bg-red/14 text-red hover:bg-red/24" : "bg-night-700 text-bone-soft hover:bg-night-600 hover:text-bone"}`}
    >
      <motion.span key={String(favorite)} initial={{ scale: 0.5 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 500, damping: 18 }}>
        <Star className={`size-[18px] ${favorite ? "fill-current" : ""}`} aria-hidden />
      </motion.span>
      <StarBurst play={burst} />
    </button>
  );
}

function PaletteStrip({ palette }: { palette: Swatch[] | null }) {
  if (!palette?.length) return null;
  return (
    <span className="mt-2 flex h-1.5 w-full gap-px overflow-hidden" title={palette.map((s) => s.name).join(", ")}>
      {palette.map((s) => (
        <span key={s.name} className="h-full ring-1 ring-bone/10 ring-inset" style={{ flexGrow: s.share, background: s.hex }} />
      ))}
    </span>
  );
}

const chip = (active: boolean) =>
  `inline-flex h-9 shrink-0 items-center gap-2 px-3 text-[14px] font-500 transition-[color,background-color,transform] duration-150 ease-out-expo active:scale-[0.96] ${active ? "bg-bone text-night-950" : "bg-night-800 text-bone-soft hover:bg-night-700 hover:text-bone"}`;

function Catalog({ favSet }: { favSet: Set<string> }) {
  const catalog = useApi<Catalog>(`/api/skins?v=${__BUILD_ID__}`, 60 * 60_000);
  const [query, setQuery] = useSticky("query", "");
  const [sort, setSort] = useSticky<SortKey>("sort", "usadas");
  const [rarity, setRarity] = useSticky<string | null>("rarity", null);
  const [colors, setColors] = useSticky<string[]>("colors", []);
  const [palette, setPalette] = useSticky<string | null>("palette", null);
  const [weapons, setWeapons] = useSticky<string[]>("weapons", []);
  const [limit, setLimit] = useSticky("limit", PAGE);
  const deferred = useDeferredValue(query);
  const sentinel = useRef<HTMLDivElement>(null);
  const skins = catalog.data?.skins;
  const pending = catalog.data?.pending ?? 0;

  const { reload } = catalog;
  useEffect(() => {
    if (!pending) return;
    const id = setInterval(reload, 8000);
    return () => clearInterval(id);
  }, [pending, reload]);

  const searched = useMemo(() => {
    if (!skins) return [];
    const words = normalize(deferred).split(/\s+/).filter(Boolean);
    return skins.filter(
      (s) => (!rarity || s.rarity?.name === rarity) && (!words.length || [s.name, s.localName ?? ""].some((n) => words.every((w) => normalize(n).includes(w)))),
    );
  }, [skins, deferred, rarity]);

  const weaponList = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of skins ?? []) if (s.weapon) counts.set(s.weapon, 0);
    for (const s of searched) if (s.weapon) counts.set(s.weapon, (counts.get(s.weapon) ?? 0) + 1);
    return [...counts].sort((a, b) => popularity(a[0]) - popularity(b[0]));
  }, [skins, searched]);

  const base = useMemo(() => (weapons.length ? searched.filter((s) => weapons.includes(s.weapon ?? "")) : searched), [searched, weapons]);

  const withColors = useMemo(() => base.filter((s) => colors.every((c) => hasColor(s.palette, c))), [base, colors]);

  const colorCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of base) for (const [c] of COLORS) if (hasColor(s.palette, c)) counts.set(c, (counts.get(c) ?? 0) + 1);
    return counts;
  }, [base]);

  const palettes = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of withColors) {
      const key = paletteKey(s.palette);
      if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const top = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 14);
    if (palette && !top.some(([k]) => k === palette)) top.unshift([palette, counts.get(palette) ?? 0]);
    return top;
  }, [withColors, palette]);

  const results = useMemo(
    () => withColors.filter((s) => !palette || paletteKey(s.palette) === palette).sort(SORTS[sort].compare),
    [withColors, palette, sort],
  );

  const rarities = useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of skins ?? []) if (s.rarity) counts.set(s.rarity.name, (counts.get(s.rarity.name) ?? 0) + 1);
    return (catalog.data?.rarities ?? []).map((r) => ({ ...r, n: counts.get(r.name) ?? 0 })).reverse();
  }, [skins, catalog.data]);

  const filterKey = JSON.stringify([deferred, rarity, weapons, colors, palette, sort]);
  const lastKey = useRef(filterKey);
  useEffect(() => {
    if (lastKey.current === filterKey) return;
    lastKey.current = filterKey;
    setLimit(PAGE);
  }, [filterKey, setLimit]);

  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const io = new IntersectionObserver((entries) => entries[0]?.isIntersecting && setLimit((l) => l + PAGE), { rootMargin: "900px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [results.length, limit]);

  const filtered = !!(query || rarity || weapons.length || colors.length || palette);
  const clear = () => {
    setQuery("");
    setRarity(null);
    setWeapons([]);
    setColors([]);
    setPalette(null);
  };
  const toggleColor = (c: string) => setColors((cs) => (cs.includes(c) ? cs.filter((x) => x !== c) : [...cs, c]));
  const toggleWeapon = (w: string) => setWeapons((ws) => (ws.includes(w) ? ws.filter((x) => x !== w) : [...ws, w]));

  return (
    <section aria-labelledby="catalogo">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <h2 id="catalogo" className="font-display text-[28px] leading-none font-700 tracking-[0.02em] uppercase sm:text-[32px]">
          Todas as skins
        </h2>
        {skins && (
          <p className="text-[14px] text-bone-dim">
            <span className="num text-bone">{skins.length}</span> Premium pra cima que ainda podem cair na sua loja
          </p>
        )}
      </div>

      <div className="mb-6 flex flex-col gap-4 border-b border-bone/8 bg-night-900 pb-5 lg:sticky lg:top-16 lg:z-20 lg:-mx-8 lg:px-8 lg:pt-4">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="chamfer-sm relative flex h-12 shrink-0 items-center bg-night-800 sm:flex-1 ring-1 ring-bone/10 transition-shadow ring-inset focus-within:ring-2 focus-within:ring-red">
            <Search className="ml-4 size-5 shrink-0 text-bone-dim" aria-hidden />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar: reaver, prime vandal, karambit..."
              aria-label="Buscar skin"
              className="h-full min-w-0 flex-1 bg-transparent px-3 text-[16px] text-bone outline-none placeholder:text-bone-dim [&::-webkit-search-cancel-button]:hidden"
            />
            {query && (
              <button type="button" onClick={() => setQuery("")} className="mr-1 grid size-10 place-items-center text-bone-dim transition-colors hover:text-bone" aria-label="Limpar busca">
                <X className="size-5" aria-hidden />
              </button>
            )}
          </div>
          <div className="flex h-12 shrink-0 bg-night-800 p-1" role="radiogroup" aria-label="Ordenar">
            {(Object.keys(SORTS) as SortKey[]).map((k) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={sort === k}
                onClick={() => setSort(k)}
                className={`relative flex-1 px-3.5 text-[14px] font-500 whitespace-nowrap transition-colors sm:flex-none ${sort === k ? "text-night-950" : "text-bone-soft hover:text-bone"}`}
              >
                {sort === k && <motion.span layoutId="sort-active" className="absolute inset-0 bg-bone" transition={{ type: "spring", stiffness: 500, damping: 40 }} />}
                <span className="relative">{SORTS[k].label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span className="w-14 shrink-0 text-[13px] font-600 tracking-[0.08em] text-bone-dim uppercase xl:w-auto">Arma</span>
          <div className="flex gap-2 overflow-x-auto [scrollbar-width:none]" role="group" aria-label="Arma">
            {weaponList.map(([w, n]) => {
              const on = weapons.includes(w);
              return (
                <button key={w} type="button" aria-pressed={on} disabled={!n && !on} onClick={() => toggleWeapon(w)} className={`${chip(on)} disabled:opacity-35`}>
                  {WEAPON_PT[w] ?? w}
                  <span className="num opacity-60">{n}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:gap-8">
          <div className="flex items-center gap-3">
            <span className="w-14 shrink-0 text-[13px] font-600 tracking-[0.08em] text-bone-dim uppercase xl:w-auto">Raridade</span>
            <div className="flex gap-2 overflow-x-auto [scrollbar-width:none]" role="group" aria-label="Raridade">
              {rarities.map((r) => (
                <button
                  key={r.name}
                  type="button"
                  aria-pressed={rarity === r.name}
                  onClick={() => setRarity(rarity === r.name ? null : r.name)}
                  className={`inline-flex h-9 shrink-0 items-center gap-1.5 px-3 text-[13px] font-500 tracking-[0.04em] uppercase transition-[color,background-color,transform] duration-150 active:scale-[0.96] ${rarity === r.name ? "text-night-950" : "bg-night-800 hover:bg-night-700"}`}
                  style={rarity === r.name ? { background: r.color } : { color: rarityText(r.color) }}
                >
                  <img src={r.icon} alt="" className="size-4" />
                  {r.name}
                  <span className="num opacity-70">{r.n}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="w-14 shrink-0 text-[13px] font-600 tracking-[0.08em] text-bone-dim uppercase xl:w-auto">Cor</span>
            <div className="-my-1 flex gap-1.5 overflow-x-auto py-1 pl-1 [scrollbar-width:none]" role="group" aria-label="Cor">
              {COLORS.map(([name, hex]) => {
                const n = colorCounts.get(name) ?? 0;
                const on = colors.includes(name);
                return (
                  <button
                    key={name}
                    type="button"
                    aria-pressed={on}
                    disabled={!n && !on}
                    onClick={() => toggleColor(name)}
                    aria-label={`${name}, ${n} skins`}
                    title={`${name} · ${n}`}
                    className={`relative grid size-8 shrink-0 place-items-center transition-[transform,opacity] duration-150 ease-out-expo hover:-translate-y-0.5 active:scale-90 disabled:opacity-25 disabled:hover:translate-y-0 ${on ? "ring-2 ring-bone ring-offset-2 ring-offset-night-900" : "ring-1 ring-bone/15 ring-inset"}`}
                    style={{ background: hex }}
                  >
                    {on && <span className="size-1.5 bg-night-950 ring-1 ring-bone/60" aria-hidden />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {palettes.length > 0 && (
          <div className="flex items-center gap-3">
            <span className="w-14 shrink-0 text-[13px] font-600 tracking-[0.08em] text-bone-dim uppercase xl:w-auto">Paleta</span>
            <div className="flex gap-2 overflow-x-auto [scrollbar-width:none]" role="group" aria-label="Paleta de cores">
              {palettes.map(([key, n]) => (
                <button key={key} type="button" aria-pressed={palette === key} onClick={() => setPalette(palette === key ? null : key)} className={chip(palette === key)}>
                  <span className="flex" aria-hidden>
                    {key.split("+").map((c) => (
                      <span key={c} className="size-3.5 ring-1 ring-night-950/40 first:z-10 [&+&]:-ml-1" style={{ background: COLOR_HEX.get(c) }} />
                    ))}
                  </span>
                  {paletteLabel(key)}
                  <span className="num opacity-60">{n}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {catalog.loading ? (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-6">
          {Array.from({ length: 12 }, (_, i) => (
            <Skeleton key={i} className="chamfer aspect-[16/13]" />
          ))}
        </div>
      ) : catalog.error ? (
        <ErrorPanel message={catalog.error.message} onRetry={catalog.reload} />
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-[14px] text-bone-dim" aria-live="polite">
            <p>
              <span className="num text-bone">{results.length}</span> {results.length === 1 ? "skin" : "skins"}
              {sort === "usadas" && <span> · ordem pelas armas mais usadas (Vandal, Phantom, faca...): a Riot não divulga vendas por skin</span>}
            </p>
            {filtered && (
              <button type="button" onClick={clear} className="inline-flex items-center gap-1.5 text-bone-soft underline decoration-bone/30 underline-offset-4 transition-colors hover:text-bone hover:decoration-bone">
                <X className="size-4" aria-hidden />
                Limpar filtros
              </button>
            )}
          </div>
          {pending > 0 && (
            <p className="mb-4 flex items-center gap-2 text-[14px] text-bone-soft">
              <span className="size-2 animate-pulse bg-red" aria-hidden />
              Lendo as cores de {pending} skins. Os filtros de cor e paleta completam sozinhos.
            </p>
          )}
          {results.length ? (
            <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-6">
              {results.slice(0, limit).map((s, i) => (
                <div key={s.uuid} className={i % PAGE < 12 ? "animate-enter" : undefined} style={{ animationDelay: `${(i % PAGE) * 18}ms` }}>
                  <SkinTile
                    {...s}
                    highlight={favSet.has(s.uuid)}
                    action={<StarToggle skin={s} favorite={favSet.has(s.uuid)} />}
                    footer={<PaletteStrip palette={s.palette} />}
                  />
                </div>
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-start gap-3 border border-dashed border-bone/12 px-6 py-8">
              <p className="text-[15px] text-bone">Nenhuma skin com esses filtros.</p>
              <button type="button" onClick={clear} className={chip(false)}>
                Limpar filtros
              </button>
            </div>
          )}
          {limit < results.length && <div ref={sentinel} className="h-px" aria-hidden />}
        </>
      )}
    </section>
  );
}

export function FavoritesPage() {
  const favs = useApi<{ favorites: Favorite[] }>("/api/favs");
  const favSet = useMemo(() => new Set(favs.data?.favorites.map((f) => f.uuid)), [favs.data]);
  const list = favs.data?.favorites ?? [];
  const today = list.filter((f) => f.inStore);

  return (
    <div>
      <PageTitle title="Favoritas">
        <p className="max-w-[46ch] text-[15px] leading-relaxed text-bone">
          {list.length ? `${list.length} ${list.length === 1 ? "skin" : "skins"} na mira. ` : ""}O bot avisa no chat quando uma delas aparecer na sua loja.
        </p>
      </PageTitle>

      <AnimatePresence>
        {today.length > 0 && (
          <motion.section initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} aria-labelledby="na-loja" className="mb-12">
            <h2 id="na-loja" className="mb-5 font-display text-[28px] leading-none font-700 uppercase sm:text-[32px]">
              <span className="text-red">Na loja</span> agora
            </h2>
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
              {today.map((f, i) => (
                <StoreSkinCard
                  key={f.uuid}
                  index={i}
                  uuid={f.uuid}
                  name={f.name}
                  weapon={f.weapon}
                  rarity={f.rarity}
                  icon={f.icon}
                  favorite
                  badge={<span className="chamfer-sm bg-night-950/80 px-2.5 py-1 text-[12px] font-600 tracking-[0.08em] uppercase">{IN_STORE[f.inStore!]}</span>}
                  price={null}
                />
              ))}
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      <section aria-labelledby="suas" className="mb-14">
        <h2 id="suas" className="mb-5 font-display text-[28px] leading-none font-700 tracking-[0.02em] uppercase sm:text-[32px]">
          Suas favoritas
        </h2>
        {favs.loading ? (
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-6">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="chamfer aspect-[16/12]" />
            ))}
          </div>
        ) : favs.error ? (
          <ErrorPanel message={favs.error.message} onRetry={favs.reload} />
        ) : list.length ? (
          <motion.div layout className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-6">
            <AnimatePresence initial={false}>
              {list.map((f) => (
                <motion.div key={f.uuid} layout initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.94 }} transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}>
                  <SkinTile {...f} highlight={!!f.inStore} action={<StarToggle skin={f} favorite />} />
                </motion.div>
              ))}
            </AnimatePresence>
          </motion.div>
        ) : (
          <div className="flex items-center gap-4 border border-dashed border-bone/12 px-5 py-6">
            <Star className="size-6 shrink-0 text-red" aria-hidden />
            <p className="max-w-[60ch] text-[15px] leading-relaxed text-bone">
              Nenhuma favorita ainda. Toque na estrela de qualquer skin aqui embaixo. Pelo chat também dá: <span className="font-600">/fav reaver vandal</span>.
            </p>
          </div>
        )}
      </section>

      <Catalog favSet={favSet} />
    </div>
  );
}
