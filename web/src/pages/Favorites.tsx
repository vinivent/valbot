import { Search, Star, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useDeferredValue, useMemo, useState } from "react";
import { SkinTile, StoreSkinCard } from "../components/SkinCard";
import { ErrorPanel, PageTitle, Skeleton } from "../components/ui";
import { type Favorite, invalidate, request, setCached, type SkinSummary, useApi } from "../lib/api";

const normalize = (t: string) => t.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();
const IN_STORE = { daily: "Na loja hoje", night: "No Mercado Noturno", bundle: "No pacote em destaque" };

function StarToggle({ skin, favorite, onDone }: { skin: SkinSummary; favorite: boolean; onDone?: () => void }) {
  const [busy, setBusy] = useState(false);
  async function toggle() {
    setBusy(true);
    try {
      const res = favorite
        ? await request<{ favorites: Favorite[] }>(`/api/favs/${skin.uuid}`, { method: "DELETE" })
        : await request<{ favorites: Favorite[] }>("/api/favs", { method: "POST", json: { uuid: skin.uuid } });
      setCached("/api/favs", () => res);
      invalidate("/api/store");
      invalidate(`/api/skins/${skin.uuid}`);
      onDone?.();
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
      className={`grid size-9 shrink-0 place-items-center transition-colors duration-150 disabled:opacity-50 ${favorite ? "bg-red/14 text-red hover:bg-red/24" : "bg-night-700 text-bone-soft hover:bg-night-600 hover:text-bone"}`}
    >
      <motion.span key={String(favorite)} initial={{ scale: 0.5 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 500, damping: 18 }}>
        <Star className={`size-[18px] ${favorite ? "fill-current" : ""}`} aria-hidden />
      </motion.span>
    </button>
  );
}

export function FavoritesPage() {
  const favs = useApi<{ favorites: Favorite[] }>("/api/favs");
  const catalog = useApi<{ skins: SkinSummary[] }>("/api/skins", 60 * 60_000);
  const [query, setQuery] = useState("");
  const deferred = useDeferredValue(query);
  const favSet = useMemo(() => new Set(favs.data?.favorites.map((f) => f.uuid)), [favs.data]);

  const results = useMemo(() => {
    const q = normalize(deferred);
    if (q.length < 2 || !catalog.data) return null;
    const words = q.split(/\s+/);
    return catalog.data.skins
      .filter((s) => [s.name, s.localName ?? ""].some((n) => words.every((w) => normalize(n).includes(w))))
      .slice(0, 24);
  }, [deferred, catalog.data]);

  const list = favs.data?.favorites ?? [];
  const today = list.filter((f) => f.inStore);

  return (
    <div>
      <PageTitle title="Favoritas">
        <p className="max-w-[46ch] text-[15px] leading-relaxed text-bone-soft">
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

      <section aria-label="Buscar skin" className="mb-12">
        <div className="chamfer-sm relative flex h-14 items-center bg-night-800 ring-1 ring-bone/10 ring-inset focus-within:ring-2 focus-within:ring-red">
          <Search className="ml-4 size-5 shrink-0 text-bone-dim" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar skin pra favoritar: reaver, prime vandal, saqueador..."
            aria-label="Buscar skin"
            className="h-full flex-1 bg-transparent px-3 text-[16px] text-bone outline-none placeholder:text-bone-dim [&::-webkit-search-cancel-button]:hidden"
          />
          {query && (
            <button type="button" onClick={() => setQuery("")} className="mr-2 grid size-10 place-items-center text-bone-dim hover:text-bone" aria-label="Limpar busca">
              <X className="size-5" aria-hidden />
            </button>
          )}
        </div>

        {catalog.loading && query.length >= 2 && <p className="mt-4 text-[15px] text-bone-dim">Carregando o catálogo de skins...</p>}
        {results && (
          <div className="mt-6">
            <p className="mb-4 text-[14px] text-bone-dim" aria-live="polite">
              {results.length ? `${results.length === 24 ? "Mais de 24" : results.length} ${results.length === 1 ? "resultado" : "resultados"}` : `Nada encontrado pra "${deferred}". Tente o nome da linha (ex.: "reaver") ou da arma.`}
            </p>
            <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-6">
              {results.map((s) => (
                <SkinTile key={s.uuid} {...s} action={<StarToggle skin={s} favorite={favSet.has(s.uuid)} />} highlight={favSet.has(s.uuid)} />
              ))}
            </div>
          </div>
        )}
      </section>

      <section aria-labelledby="todas">
        <h2 id="todas" className="mb-5 font-display text-[28px] leading-none font-700 uppercase sm:text-[32px]">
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
                <motion.div key={f.uuid} layout initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.96 }} transition={{ duration: 0.25 }}>
                  <SkinTile {...f} highlight={!!f.inStore} action={<StarToggle skin={f} favorite />} />
                </motion.div>
              ))}
            </AnimatePresence>
          </motion.div>
        ) : (
          <div className="flex flex-col items-start gap-3 border border-dashed border-bone/12 px-6 py-8">
            <Star className="size-6 text-red" aria-hidden />
            <p className="max-w-[52ch] text-[15px] leading-relaxed text-bone-soft">
              Nenhuma favorita ainda. Busque uma skin aqui em cima e toque na estrela. Também dá pelo chat: <span className="text-bone">/fav reaver vandal</span>.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
