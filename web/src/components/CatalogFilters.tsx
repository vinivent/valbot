import { Search, SlidersHorizontal, X } from "lucide-react";
import { motion } from "motion/react";
import { type CSSProperties, type ReactNode, useEffect, useId, useRef } from "react";
import type { Rarity } from "../lib/api";
import { COLOR_HEX, COLORS, type FacetCounts, type Filters, SORTS, type SortKey, WEAPON_GROUPS, weaponLabel } from "../lib/catalog";
import { rarityText } from "./Mesh";
import { Button } from "./ui";

type Patch = (patch: Partial<Filters>) => void;
const toggle = (list: string[], value: string) => (list.includes(value) ? list.filter((x) => x !== value) : [...list, value]);

export function FacetSection({ title, onClear, children }: { title: string; onClear?: () => void; children: ReactNode }) {
  return (
    <section className="border-t border-bone/8 py-5 first:border-t-0 first:pt-0">
      <div className="mb-3 flex h-6 items-center justify-between gap-3">
        <h3 className="text-[13px] font-600 tracking-[0.1em] text-bone-dim uppercase">{title}</h3>
        {onClear && (
          <button type="button" onClick={onClear} className="text-[13px] text-bone-soft underline decoration-bone/30 underline-offset-4 transition-colors hover:text-bone hover:decoration-bone">
            Limpar
          </button>
        )}
      </div>
      {children}
    </section>
  );
}

function OwnedSwitch({ on, count, onChange }: { on: boolean; count: number; onChange: (on: boolean) => void }) {
  return (
    <section className="pb-5">
      <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className="group flex w-full items-center justify-between gap-4 text-left">
        <span>
          <span className="block text-[15px] text-bone">Esconder as que já tenho</span>
          <span className="block text-[13px] text-bone-dim">
            <span className="num">{count}</span> {count === 1 ? "já é sua" : "já são suas"}
          </span>
        </span>
        <span className={`relative h-6 w-11 shrink-0 ring-1 ring-inset transition-colors duration-150 ${on ? "bg-bone ring-bone" : "bg-night-800 ring-bone/15 group-hover:bg-night-700"}`} aria-hidden>
          <span className={`absolute top-1 left-1 size-4 transition-[translate,background-color] duration-200 ease-out-expo ${on ? "translate-x-5 bg-night-950" : "bg-bone-dim"}`} />
        </span>
      </button>
    </section>
  );
}

export type WeaponEntry = { weapon: string; category: string };

export function FilterPanel({
  filters,
  onChange,
  counts,
  rarities,
  weapons,
  ownedCount,
}: {
  filters: Filters;
  onChange: Patch;
  counts: FacetCounts;
  rarities: Rarity[];
  weapons: WeaponEntry[];
  ownedCount: number | null;
}) {
  const groups = WEAPON_GROUPS.map(([category, label]) => [label, weapons.filter((w) => w.category === category).map((w) => w.weapon)] as const).filter(([, list]) => list.length);

  return (
    <div>
      {ownedCount !== null && <OwnedSwitch on={filters.hideOwned} count={ownedCount} onChange={(hideOwned) => onChange({ hideOwned })} />}

      <FacetSection title="Raridade" onClear={filters.rarities.length ? () => onChange({ rarities: [] }) : undefined}>
        <div className="flex flex-col gap-1" role="group" aria-label="Raridade">
          {rarities.map((r) => {
            const on = filters.rarities.includes(r.name);
            const n = counts.rarities.get(r.name) ?? 0;
            return (
              <button
                key={r.name}
                type="button"
                aria-pressed={on}
                disabled={!n && !on}
                onClick={() => onChange({ rarities: toggle(filters.rarities, r.name) })}
                className={`flex h-9 items-center gap-2.5 px-2.5 text-[13px] font-500 tracking-[0.06em] uppercase transition-[color,background-color,transform] duration-150 active:scale-[0.98] disabled:opacity-35 ${on ? "text-night-950" : "hover:bg-night-800"}`}
                style={on ? { background: r.color } : { color: rarityText(r.color) }}
              >
                <img src={r.icon} alt="" className="size-4" />
                <span className="flex-1 text-left">{r.name}</span>
                <span className="num opacity-70">{n}</span>
              </button>
            );
          })}
        </div>
      </FacetSection>

      <FacetSection title="Cor" onClear={filters.colors.length ? () => onChange({ colors: [] }) : undefined}>
        <div className="grid grid-cols-7 gap-1.5 p-0.5" role="group" aria-label="Cor">
          {COLORS.map(([name, hex]) => {
            const on = filters.colors.includes(name);
            const n = counts.colors.get(name) ?? 0;
            return (
              <button
                key={name}
                type="button"
                aria-pressed={on}
                disabled={!n && !on}
                onClick={() => onChange({ colors: toggle(filters.colors, name) })}
                aria-label={`${name}, ${n} ${n === 1 ? "skin" : "skins"}`}
                title={`${name} · ${n}`}
                className={`relative grid aspect-square place-items-center overflow-hidden transition-[transform,opacity] duration-150 ease-out-expo hover:-translate-y-0.5 active:scale-90 disabled:opacity-40 disabled:hover:translate-y-0 ${on ? "ring-2 ring-bone ring-offset-2 ring-offset-night-900" : "ring-1 ring-bone/15 ring-inset"}`}
                style={{ background: hex }}
              >
                {on && <span className="size-1.5 bg-night-950 ring-1 ring-bone/60" aria-hidden />}
                {!n && !on && <span className="absolute h-0.5 w-[150%] -rotate-45 bg-night-900" aria-hidden />}
              </button>
            );
          })}
        </div>
        <p className="mt-3 text-[13px] leading-snug text-bone-dim">Com duas cores, aparecem só as skins que têm as duas.</p>
      </FacetSection>

      <FacetSection title="Arma" onClear={filters.weapons.length ? () => onChange({ weapons: [] }) : undefined}>
        <div className="flex flex-col gap-4">
          {groups.map(([label, list]) => (
            <div key={label} role="group" aria-label={label}>
              <p className="mb-2 text-[13px] text-bone-soft">{label}</p>
              <div className="flex flex-wrap gap-1.5">
                {list.map((w) => {
                  const on = filters.weapons.includes(w);
                  const n = counts.weapons.get(w) ?? 0;
                  return (
                    <button
                      key={w}
                      type="button"
                      aria-pressed={on}
                      disabled={!n && !on}
                      onClick={() => onChange({ weapons: toggle(filters.weapons, w) })}
                      className={`inline-flex h-8 items-center gap-1.5 px-2.5 text-[13px] font-500 transition-[color,background-color,transform] duration-150 ease-out-expo active:scale-[0.96] disabled:opacity-35 ${on ? "bg-bone text-night-950" : "bg-night-800 text-bone-soft hover:bg-night-700 hover:text-bone"}`}
                    >
                      {weaponLabel(w)}
                      <span className="num opacity-60">{n}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </FacetSection>
    </div>
  );
}

export function ActiveFilters({ filters, onChange, onClear }: { filters: Filters; onChange: Patch; onClear: () => void }) {
  const items = [
    ...filters.weapons.map((w) => ({ key: `w-${w}`, label: weaponLabel(w), swatch: null as string | null, remove: () => onChange({ weapons: filters.weapons.filter((x) => x !== w) }) })),
    ...filters.rarities.map((r) => ({ key: `r-${r}`, label: r, swatch: null, remove: () => onChange({ rarities: filters.rarities.filter((x) => x !== r) }) })),
    ...filters.colors.map((c) => ({ key: `c-${c}`, label: c, swatch: COLOR_HEX.get(c) ?? null, remove: () => onChange({ colors: filters.colors.filter((x) => x !== c) }) })),
  ];
  if (!items.length) return null;
  return (
    <ul className="flex flex-wrap items-center gap-2" aria-label="Filtros ativos">
      {items.map((i) => (
        <li key={i.key}>
          <button
            type="button"
            onClick={i.remove}
            aria-label={`Tirar o filtro ${i.label}`}
            className="group inline-flex h-8 items-center gap-2 bg-night-800 pr-2 pl-3 text-[13px] text-bone transition-[background-color,transform] duration-150 hover:bg-night-700 active:scale-[0.96]"
          >
            {i.swatch && <span className="size-3 ring-1 ring-bone/20 ring-inset" style={{ background: i.swatch }} aria-hidden />}
            {i.label}
            <X className="size-3.5 text-bone-dim transition-colors group-hover:text-bone" aria-hidden />
          </button>
        </li>
      ))}
      <li>
        <button type="button" onClick={onClear} className="h-8 px-2 text-[13px] text-bone-soft underline decoration-bone/30 underline-offset-4 transition-colors hover:text-bone hover:decoration-bone">
          Limpar tudo
        </button>
      </li>
    </ul>
  );
}

export function SortControl({ sort, onChange, className = "" }: { sort: SortKey; onChange: (sort: SortKey) => void; className?: string }) {
  const id = useId();
  return (
    <div className={`flex h-12 shrink-0 bg-night-800 p-1 ${className}`} role="radiogroup" aria-label="Ordenar">
      {(Object.keys(SORTS) as SortKey[]).map((k) => (
        <button
          key={k}
          type="button"
          role="radio"
          aria-checked={sort === k}
          onClick={() => onChange(k)}
          title={SORTS[k].hint}
          className={`relative flex-1 px-3.5 text-[14px] font-500 whitespace-nowrap transition-colors ${sort === k ? "text-night-950" : "text-bone-soft hover:text-bone"}`}
        >
          {sort === k && <motion.span layoutId={`sort-${id}`} className="absolute inset-0 bg-bone" transition={{ type: "spring", stiffness: 500, damping: 40 }} />}
          <span className="relative">{SORTS[k].label}</span>
        </button>
      ))}
    </div>
  );
}

export function SearchField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <div className="chamfer-sm relative flex h-12 min-w-0 flex-1 items-center bg-night-800 ring-1 ring-bone/10 transition-shadow ring-inset focus-within:ring-2 focus-within:ring-red">
      <Search className="ml-4 size-5 shrink-0 text-bone-dim" aria-hidden />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Buscar: reaver, prime vandal, karambit..."
        aria-label="Buscar skin"
        className="h-full min-w-0 flex-1 bg-transparent px-3 text-[16px] text-bone outline-none placeholder:text-bone-dim [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        <button type="button" onClick={() => onChange("")} className="mr-1 grid size-10 shrink-0 place-items-center text-bone-dim transition-colors hover:text-bone" aria-label="Limpar busca">
          <X className="size-5" aria-hidden />
        </button>
      )}
    </div>
  );
}

export function FiltersButton({ count, onClick }: { count: number; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-haspopup="dialog"
      aria-label={count ? `Filtros, ${count} ativos` : "Filtros"}
      className="chamfer-sm inline-flex h-12 shrink-0 items-center justify-center gap-2 bg-night-800 text-[15px] text-bone ring-1 ring-bone/10 ring-inset transition-[background-color,transform] duration-150 hover:bg-night-700 active:scale-[0.97] max-sm:min-w-12 max-sm:px-3.5 sm:px-4"
    >
      <SlidersHorizontal className="size-[18px] text-bone-soft" aria-hidden />
      <span className="max-sm:sr-only">Filtros</span>
      {count > 0 && <span className="num grid h-5 min-w-5 place-items-center bg-bone px-1 text-[12px] font-600 text-night-950">{count}</span>}
    </button>
  );
}

export function FilterSheet({ open, onClose, onClear, results, children }: { open: boolean; onClose: () => void; onClear: () => void; results: number; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
    document.documentElement.style.overflow = open ? "hidden" : "";
    return () => {
      document.documentElement.style.overflow = "";
    };
  }, [open]);

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      aria-labelledby="filtros-titulo"
      className="chamfer inset-x-0 top-auto bottom-0 m-0 mx-auto max-h-[88dvh] w-full max-w-[560px] flex-col bg-night-850 p-0 text-bone ring-1 ring-bone/10 ring-inset backdrop:bg-night-950/70 backdrop:backdrop-blur-sm open:flex open:animate-enter lg:hidden"
      style={{ "--cut": "20px" } as CSSProperties}
    >
      <header className="flex items-center justify-between gap-4 px-4 pt-4 pb-3">
        <h2 id="filtros-titulo" className="font-display text-[28px] leading-none font-700 tracking-[0.02em] uppercase">
          Filtros
        </h2>
        <button type="button" onClick={onClose} className="grid size-10 place-items-center rounded-sm text-bone-dim transition-colors hover:bg-bone/6 hover:text-bone" aria-label="Fechar">
          <X className="size-5" aria-hidden />
        </button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-1 pb-5">{children}</div>
      <footer className="flex items-center gap-3 border-t border-bone/8 px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))]">
        <Button variant="quiet" onClick={onClear}>
          Limpar
        </Button>
        <Button className="flex-1" onClick={onClose}>
          Ver {results} {results === 1 ? "skin" : "skins"}
        </Button>
      </footer>
    </dialog>
  );
}
