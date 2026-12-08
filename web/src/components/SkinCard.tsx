import { Star } from "lucide-react";
import { motion, useMotionValue, useSpring } from "motion/react";
import { type CSSProperties, type PointerEvent, type ReactNode, useRef, useState } from "react";
import { prefetch, type Rarity, rememberSkin, type SkinPreview } from "../lib/api";
import { Link, morphOnNextNavigation } from "../lib/router";
import { Mesh, rarityMesh, rarityText } from "./Mesh";

/** A imagem da arma entra com um fade quando carrega. */
export function WeaponImage({ src, alt, className = "", eager }: { src: string | null; alt: string; className?: string; eager?: boolean }) {
  const [loaded, setLoaded] = useState(false);
  if (!src) return <div className={`grid place-items-center text-[13px] text-bone-dim ${className}`}>Sem imagem</div>;
  return (
    <img
      src={src}
      alt={alt}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      onLoad={() => setLoaded(true)}
      className={`object-contain transition-[opacity,filter] duration-500 ease-out-expo [filter:drop-shadow(0_18px_24px_rgb(7_12_17/0.55))] ${loaded ? "opacity-100" : "opacity-0"} ${className}`}
    />
  );
}

export function RarityTag({ rarity, className = "" }: { rarity: Rarity | null; className?: string }) {
  if (!rarity) return null;
  return (
    <span className={`inline-flex items-center gap-1.5 text-[13px] font-500 tracking-[0.06em] uppercase ${className}`} style={{ color: rarityText(rarity.color) }}>
      <img src={rarity.icon} alt="" className="size-4" />
      {rarity.name}
    </span>
  );
}

const finePointer = typeof window !== "undefined" ? window.matchMedia("(hover: hover) and (pointer: fine)") : null;
const reduceMotion = typeof window !== "undefined" ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
const canTilt = () => !!finePointer?.matches && !reduceMotion?.matches;

/** Brilho que segue o ponteiro por cima do palco. */
function Sheen() {
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute inset-0 opacity-0 mix-blend-soft-light transition-opacity duration-300 group-hover:opacity-100"
      style={{ background: "radial-gradient(circle at var(--mx, 50%) var(--my, 30%), rgb(255 255 255 / 0.55), transparent 55%)" }}
    />
  );
}

const trackSheen = (e: PointerEvent<HTMLElement>) => {
  if (!canTilt()) return;
  const r = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty("--mx", `${((e.clientX - r.left) / r.width) * 100}%`);
  e.currentTarget.style.setProperty("--my", `${((e.clientY - r.top) / r.height) * 100}%`);
};

/** Ligações de um card com a página da skin: guarda o que já sabe, busca antes do clique e marca o palco pra transição. */
function skinLink(skin: SkinPreview, stage: { current: HTMLElement | null }) {
  const warm = () => {
    rememberSkin(skin);
    prefetch(`/api/skins/${skin.uuid}`);
  };
  return {
    onPointerEnter: warm,
    onFocus: warm,
    onClick: () => {
      rememberSkin(skin);
      morphOnNextNavigation(stage.current, null);
    },
  };
}

/** Card de skin da loja: palco com a malha da raridade, arma no centro, nome e preço embaixo. */
export function StoreSkinCard({
  uuid,
  name,
  weapon,
  rarity,
  icon,
  favorite,
  price,
  badge,
  index = 0,
  size = "lg",
  animateIn = true,
}: {
  uuid: string | null;
  name: string;
  weapon: string | null;
  rarity: Rarity | null;
  icon: string | null;
  favorite: boolean;
  price: ReactNode;
  badge?: ReactNode;
  index?: number;
  size?: "lg" | "md";
  /** Entrada em cascata só quando os dados acabaram de chegar; vindo do cache, a troca de página já anima. */
  animateIn?: boolean;
}) {
  const mesh = rarityMesh(rarity?.color);
  const stage = useRef<HTMLDivElement>(null);
  // Inclinação 3D leve seguindo o ponteiro (só mouse, e nunca com movimento reduzido).
  const rx = useSpring(useMotionValue(0), { stiffness: 260, damping: 26 });
  const ry = useSpring(useMotionValue(0), { stiffness: 260, damping: 26 });
  const tilt = (e: PointerEvent<HTMLElement>) => {
    trackSheen(e);
    if (!canTilt()) return;
    const r = e.currentTarget.getBoundingClientRect();
    rx.set((0.5 - (e.clientY - r.top) / r.height) * 5);
    ry.set(((e.clientX - r.left) / r.width - 0.5) * 7);
  };
  const untilt = () => {
    rx.set(0);
    ry.set(0);
  };
  const body = (
    <motion.article
      initial={animateIn ? { opacity: 0, y: 14 } : false}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay: index * 0.05, ease: [0.16, 1, 0.3, 1] }}
      whileHover="hover"
      onPointerMove={tilt}
      onPointerLeave={untilt}
      className="group chamfer relative flex h-full flex-col bg-night-850"
      style={{ "--cut": size === "lg" ? "18px" : "12px", rotateX: rx, rotateY: ry, transformPerspective: 1100 } as CSSProperties}
    >
      <div ref={stage} data-morph={uuid ?? undefined} className={`relative overflow-hidden ${size === "lg" ? "aspect-[16/10] sm:aspect-[4/3]" : "aspect-[16/10]"}`}>
        <motion.div className="absolute inset-0" variants={{ hover: { scale: 1.06, filter: "saturate(1.25) brightness(1.12)" } }} transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}>
          <Mesh colors={mesh.colors} base={mesh.base} />
        </motion.div>
        <motion.div
          className="absolute inset-0 flex items-center justify-center px-[9%]"
          variants={{ hover: { x: 6, rotate: -2, scale: 1.04 } }}
          transition={{ type: "spring", stiffness: 220, damping: 22 }}
        >
          <WeaponImage src={icon} alt={name} className="max-h-[62%] w-full" eager={index < 4} />
        </motion.div>
        <Sheen />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-linear-to-t from-night-850/90 to-transparent" />
        <div className="absolute top-3 left-3 flex flex-wrap gap-2">
          {favorite && (
            <span className="chamfer-sm inline-flex items-center gap-1.5 bg-red px-2.5 py-1 text-[12px] font-600 tracking-[0.08em] text-night-950 uppercase">
              <Star className="size-3.5 fill-current" aria-hidden />
              Favorita
            </span>
          )}
          {badge}
        </div>
      </div>
      <div className="relative flex flex-1 items-start justify-between gap-4 px-4 pt-3 pb-4">
        <div className="min-w-0">
          <h3 className={`line-clamp-2 font-display leading-[1.02] font-700 tracking-[0.02em] text-balance uppercase ${size === "lg" ? "text-[24px]" : "text-[20px]"}`} title={name}>
            {name}
          </h3>
          <div className="mt-1.5 flex items-center gap-3 text-[14px] text-bone-dim">
            {weapon && <span>{weapon}</span>}
            <RarityTag rarity={rarity} />
          </div>
        </div>
        <div className={`shrink-0 pt-0.5 font-display leading-none font-600 ${size === "lg" ? "text-[22px]" : "text-[19px]"}`}>{price}</div>
      </div>
      <span className="pointer-events-none absolute inset-0 ring-1 ring-bone/8 ring-inset transition-colors duration-300 group-hover:ring-bone/20" />
    </motion.article>
  );
  if (!uuid) return body;
  return (
    <Link href={`/skin/${uuid}`} className="block h-full focus-visible:outline-offset-4" aria-label={`${name}, ver detalhes`} {...skinLink({ uuid, name, weapon, rarity, icon }, stage)}>
      {body}
    </Link>
  );
}

/** Peça menor, pra coleção e busca: sem animação de malha (são muitas na tela). */
export function SkinTile({
  uuid,
  name,
  weapon,
  rarity,
  icon,
  corner,
  action,
  highlight,
  footer,
}: {
  uuid: string;
  name: string;
  weapon?: string | null;
  rarity: Rarity | null;
  icon: string | null;
  corner?: ReactNode;
  action?: ReactNode;
  highlight?: boolean;
  /** Linha extra embaixo do nome (ex.: as cores da skin). */
  footer?: ReactNode;
}) {
  const stage = useRef<HTMLAnchorElement>(null);
  return (
    <div className="group chamfer relative flex h-full flex-col bg-night-850" style={{ "--cut": "12px" } as CSSProperties} onPointerMove={trackSheen}>
      <Link
        ref={stage}
        href={`/skin/${uuid}`}
        data-morph={uuid}
        className="relative block aspect-[16/9] overflow-hidden"
        aria-label={`${name}, ver detalhes`}
        {...skinLink({ uuid, name, weapon: weapon ?? null, rarity, icon }, stage)}
      >
        <div className="absolute inset-0 transition-[transform,filter] duration-500 ease-out-expo group-hover:scale-105 group-hover:brightness-110 group-hover:saturate-125">
          <Mesh {...rarityMesh(rarity?.color)} animated={false} />
        </div>
        <div className="absolute inset-0 flex items-center justify-center px-[10%] transition-transform duration-500 ease-out-expo group-hover:translate-x-1 group-hover:-rotate-2">
          <WeaponImage src={icon} alt={name} className="max-h-[66%] w-full" />
        </div>
        <Sheen />
        {corner && <div className="absolute top-2 left-2">{corner}</div>}
      </Link>
      <div className="flex items-start justify-between gap-2 px-3 pt-2.5 pb-3">
        <div className="min-w-0">
          <p className="line-clamp-2 font-display text-[17px] leading-[1.05] font-600 tracking-[0.02em] break-words uppercase" title={name}>
            {name}
          </p>
          <p className="mt-1 flex flex-wrap gap-x-1.5 text-[13px] leading-tight text-bone-dim">
            {weapon && <span>{weapon}</span>}
            <span style={{ color: rarityText(rarity?.color) }}>
              {weapon && <span className="text-bone-dim">· </span>}
              {rarity?.name ?? "Sem raridade"}
            </span>
          </p>
          {footer}
        </div>
        {action}
      </div>
      <span className={`pointer-events-none absolute inset-0 ring-inset transition-colors duration-300 ${highlight ? "ring-2 ring-red" : "ring-1 ring-bone/8 group-hover:ring-bone/20"}`} />
    </div>
  );
}
