import { motion } from "motion/react";
import { useMemo, useState } from "react";
import { rarityText } from "../components/Mesh";
import { SkinTile } from "../components/SkinCard";
import { ErrorPanel, PageTitle, RiotDisconnected, Skeleton } from "../components/ui";
import { type Collection, type Disconnected, useApi } from "../lib/api";
import { CATEGORY_PT } from "../lib/format";

const RARITY_ORDER = ["Ultra", "Exclusive", "Premium", "Deluxe", "Select"];

export function CollectionPage() {
  const { data, error, loading, reload } = useApi<Collection | Disconnected>("/api/collection", 5 * 60_000);
  const [category, setCategory] = useState<string | null>(null);
  const [rarity, setRarity] = useState<string | null>(null);

  const all = data?.connected ? data.weapons : [];
  const categories = useMemo(() => [...new Set(all.map((w) => w.category))], [all]);
  const rarities = useMemo(() => {
    const counts = new Map<string, { color: string; icon: string; n: number }>();
    for (const w of all) for (const s of w.skins) if (s.rarity) counts.set(s.rarity.name, { color: s.rarity.color, icon: s.rarity.icon, n: (counts.get(s.rarity.name)?.n ?? 0) + 1 });
    return RARITY_ORDER.filter((r) => counts.has(r)).map((r) => ({ name: r, ...counts.get(r)! }));
  }, [all]);
  const weapons = all
    .filter((w) => !category || w.category === category)
    .map((w) => ({ ...w, skins: w.skins.filter((s) => !rarity || s.rarity?.name === rarity) }))
    .filter((w) => w.skins.length);

  if (loading)
    return (
      <div>
        <Skeleton className="mb-10 h-14 w-64" />
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4 xl:grid-cols-6">
          {Array.from({ length: 12 }, (_, i) => (
            <Skeleton key={i} className="chamfer aspect-[16/12]" />
          ))}
        </div>
      </div>
    );
  if (error) return <ErrorPanel message={error.message} onRetry={reload} />;
  if (!data?.connected) return <RiotDisconnected state={data as Disconnected} />;

  const chip = (active: boolean) =>
    `inline-flex h-9 shrink-0 items-center gap-2 px-3.5 text-[14px] font-500 transition-colors duration-150 ${active ? "bg-bone text-night-950" : "bg-night-800 text-bone-soft hover:bg-night-700 hover:text-bone"}`;

  return (
    <div>
      <PageTitle title="Coleção">
        <p className="text-[15px] text-bone">
          <span className="num font-display text-[28px] font-700 text-bone">{data.total}</span> skins na conta
        </p>
      </PageTitle>

      <div className="sticky top-16 z-20 -mx-4 mb-8 flex flex-col gap-3 border-b border-bone/8 bg-night-900 px-4 py-3 sm:-mx-8 sm:px-8">
        <div className="flex gap-2 overflow-x-auto [scrollbar-width:none]" role="group" aria-label="Tipo de arma">
          <button type="button" className={chip(!category)} aria-pressed={!category} onClick={() => setCategory(null)}>
            Todas
          </button>
          {categories.map((c) => (
            <button key={c} type="button" className={chip(category === c)} aria-pressed={category === c} onClick={() => setCategory(category === c ? null : c)}>
              {CATEGORY_PT[c] ?? c}
            </button>
          ))}
        </div>
        <div className="flex gap-2 overflow-x-auto [scrollbar-width:none]" role="group" aria-label="Raridade">
          {rarities.map((r) => (
            <button
              key={r.name}
              type="button"
              aria-pressed={rarity === r.name}
              onClick={() => setRarity(rarity === r.name ? null : r.name)}
              className={`inline-flex h-8 shrink-0 items-center gap-1.5 px-3 text-[13px] font-500 tracking-[0.04em] uppercase transition-colors ${rarity === r.name ? "text-night-950" : "bg-night-850 hover:bg-night-800"}`}
              style={rarity === r.name ? { background: r.color } : { color: rarityText(r.color) }}
            >
              <img src={r.icon} alt="" className="size-4" />
              {r.name}
              <span className="num opacity-70">{r.n}</span>
            </button>
          ))}
        </div>
      </div>

      {weapons.length === 0 ? (
        <p className="border border-dashed border-bone/12 px-6 py-8 text-[15px] text-bone-soft">Nenhuma skin com esse filtro.</p>
      ) : (
        <div className="flex flex-col gap-12">
          {weapons.map((w) => (
            <motion.section
              key={w.weapon}
              aria-labelledby={`arma-${w.weapon}`}
              initial={{ opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-60px" }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            >
              <div className="mb-4 flex items-baseline gap-3 border-b border-bone/8 pb-2">
                <h2 id={`arma-${w.weapon}`} className="font-display text-[26px] leading-none font-700 tracking-[0.02em] uppercase">
                  {w.weapon}
                </h2>
                <span className="num text-[15px] text-bone-dim">{w.skins.length}</span>
              </div>
              <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-6">
                {w.skins.map((s) => (
                  <SkinTile
                    key={s.uuid}
                    {...s}
                    weapon={null}
                    corner={s.equipped ? <span className="chamfer-sm bg-bone px-2 py-0.5 text-[11px] font-600 tracking-[0.08em] text-night-950 uppercase">Equipada</span> : undefined}
                  />
                ))}
              </div>
            </motion.section>
          ))}
        </div>
      )}
    </div>
  );
}
