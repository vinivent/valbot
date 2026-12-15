import { Star } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { ActiveFilters, FacetSection, FilterPanel, FilterSheet, FiltersButton, SearchField, SortControl } from "../components/CatalogFilters";
import { SkinTile, StoreSkinCard } from "../components/SkinCard";
import { Button, ErrorPanel, PageTitle, Skeleton, StarBurst } from "../components/ui";
import { type Catalog, type Collection, type Disconnected, type Favorite, type Me, type Swatch, useApi } from "../lib/api";
import { activeCount, facetCounts, type Filters, filterSkins, NO_FILTERS, popularity, SORTS, type SortKey } from "../lib/catalog";
import { setFavorite } from "../lib/favorites";

const IN_STORE = { daily: "Na loja hoje", night: "No Mercado Noturno", bundle: "No pacote em destaque" };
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

function Catalog({ favSet }: { favSet: Set<string> }) {
  const catalog = useApi<Catalog>(`/api/skins?v=${__BUILD_ID__}`, 60 * 60_000);
  const collection = useApi<Collection | Disconnected>("/api/collection", 5 * 60_000);
  const [filters, setFilters] = useSticky<Filters>("filters", NO_FILTERS);
  const [sort, setSort] = useSticky<SortKey>("sort", "usadas");
  const [limit, setLimit] = useSticky("limit", PAGE);
  const [sheet, setSheet] = useState(false);
  const deferred = useDeferredValue(filters);
  const sentinel = useRef<HTMLDivElement>(null);
  const skins = catalog.data?.skins;
  const pending = catalog.data?.pending ?? 0;

  const { reload } = catalog;
  useEffect(() => {
    if (!pending) return;
    const id = setInterval(reload, 8000);
    return () => clearInterval(id);
  }, [pending, reload]);

  const owned = useMemo(() => new Set(collection.data?.connected ? collection.data.weapons.flatMap((w) => w.skins.map((s) => s.uuid)) : []), [collection.data]);
  const ownedCount = useMemo(() => (collection.data?.connected ? (skins ?? []).filter((s) => owned.has(s.uuid)).length : null), [collection.data, skins, owned]);

  const weapons = useMemo(() => {
    const seen = new Map<string, string>();
    for (const s of skins ?? []) if (s.weapon) seen.set(s.weapon, s.category ?? "Other");
    return [...seen].map(([weapon, category]) => ({ weapon, category })).sort((a, b) => popularity(a.weapon) - popularity(b.weapon));
  }, [skins]);

  const rarities = useMemo(() => [...(catalog.data?.rarities ?? [])].reverse(), [catalog.data]);
  const counts = useMemo(() => facetCounts(skins ?? [], deferred, owned), [skins, deferred, owned]);
  const results = useMemo(() => filterSkins(skins ?? [], deferred, owned).sort(SORTS[sort].compare), [skins, deferred, owned, sort]);

  const filterKey = JSON.stringify([deferred, sort]);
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

  const patch = (p: Partial<Filters>) => setFilters((f) => ({ ...f, ...p }));
  const clearFacets = () => patch({ weapons: [], rarities: [], colors: [] });
  const clearAll = () => patch({ query: "", weapons: [], rarities: [], colors: [] });
  const active = activeCount(filters);

  const panel = <FilterPanel filters={filters} onChange={patch} counts={counts} rarities={rarities} weapons={weapons} ownedCount={ownedCount} />;

  return (
    <section aria-labelledby="catalogo">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <h2 id="catalogo" className="font-display text-[28px] leading-none font-700 tracking-[0.02em] uppercase sm:text-[32px]">
          Todas as skins
        </h2>
        {skins && (
          <p className="text-[14px] text-bone-dim">
            <span className="num text-bone">{skins.length}</span> Premium pra cima que ainda podem cair na sua loja
          </p>
        )}
      </div>

      <div className="lg:grid lg:grid-cols-[264px_minmax(0,1fr)] lg:items-start lg:gap-10">
        <aside aria-label="Filtros" className="hidden lg:sticky lg:top-24 lg:block lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto lg:overscroll-contain lg:pr-3 lg:[scrollbar-width:thin]">
          {catalog.loading ? <Skeleton className="h-[480px]" /> : panel}
        </aside>

        <div className="min-w-0">
          <div className="mb-4 flex gap-3">
            <SearchField value={filters.query} onChange={(query) => patch({ query })} />
            <div className="lg:hidden">
              <FiltersButton count={active} onClick={() => setSheet(true)} />
            </div>
          </div>

          <div className="mb-4 flex min-h-12 flex-wrap items-center justify-between gap-x-6 gap-y-3">
            <p className="text-[15px] text-bone-soft" aria-live="polite">
              {catalog.loading ? "Carregando..." : (
                <>
                  <span className="num font-600 text-bone">{results.length}</span> {results.length === 1 ? "skin" : "skins"}
                </>
              )}
            </p>
            <SortControl sort={sort} onChange={setSort} className="max-sm:hidden" />
          </div>

          {active > 0 && (
            <div className="mb-5">
              <ActiveFilters filters={filters} onChange={patch} onClear={clearFacets} />
            </div>
          )}

          {pending > 0 && (
            <p className="mb-4 flex items-center gap-2 text-[14px] text-bone-soft">
              <span className="size-2 animate-pulse bg-red" aria-hidden />
              Lendo as cores de {pending} skins. O filtro de cor completa sozinho.
            </p>
          )}

          {catalog.loading ? (
            <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
              {Array.from({ length: 12 }, (_, i) => (
                <Skeleton key={i} className="chamfer aspect-[16/13]" />
              ))}
            </div>
          ) : catalog.error ? (
            <ErrorPanel message={catalog.error.message} onRetry={catalog.reload} />
          ) : results.length ? (
            <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
              {results.slice(0, limit).map((s, i) => (
                <div key={s.uuid} className={i % PAGE < 12 ? "animate-enter" : undefined} style={{ animationDelay: `${(i % PAGE) * 18}ms` }}>
                  <SkinTile {...s} highlight={favSet.has(s.uuid)} action={<StarToggle skin={s} favorite={favSet.has(s.uuid)} />} footer={<PaletteStrip palette={s.palette} />} />
                </div>
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-start gap-4 border border-dashed border-bone/12 px-6 py-8">
              <p className="text-[15px] text-bone">Nenhuma skin com esses filtros.</p>
              <Button variant="ghost" onClick={clearAll}>
                Limpar filtros
              </Button>
            </div>
          )}
          {limit < results.length && <div ref={sentinel} className="h-px" aria-hidden />}
        </div>
      </div>

      <FilterSheet open={sheet} onClose={() => setSheet(false)} onClear={clearFacets} results={results.length}>
        <div className="mb-5 border-b border-bone/8 sm:hidden">
          <FacetSection title="Ordenar">
            <SortControl sort={sort} onChange={setSort} className="w-full" />
          </FacetSection>
        </div>
        {panel}
      </FilterSheet>
    </section>
  );
}

export function FavoritesPage() {
  const favs = useApi<{ favorites: Favorite[] }>("/api/favs");
  const me = useApi<Me>("/api/me", 60_000);
  const favSet = useMemo(() => new Set(favs.data?.favorites.map((f) => f.uuid)), [favs.data]);
  const list = favs.data?.favorites ?? [];
  const today = list.filter((f) => f.inStore);

  return (
    <div>
      <PageTitle title="Favoritas">
        {list.length > 0 && (
          <>
            <span className="num font-600 text-bone">{list.length}</span> {list.length === 1 ? "skin" : "skins"} na mira.{" "}
          </>
        )}
        {me.data?.owner ? "O bot avisa no chat quando uma delas aparecer na sua loja." : "Quando uma delas cair na sua loja, ela aparece em destaque aqui em cima."}
      </PageTitle>

      <AnimatePresence>
        {today.length > 0 && (
          <motion.section initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} aria-labelledby="na-loja" className="mb-12">
            <h2 id="na-loja" className="mb-5 text-[22px] leading-tight font-600 tracking-[-0.02em] sm:text-[24px]">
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
              Nenhuma favorita ainda. Toque na estrela de qualquer skin aqui embaixo.
              {me.data?.owner && (
                <>
                  {" "}Pelo chat também dá: <span className="font-600">/fav reaver vandal</span>.
                </>
              )}
            </p>
          </div>
        )}
      </section>

      <Catalog favSet={favSet} />
    </div>
  );
}
