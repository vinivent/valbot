import { ArrowLeft, Check, Play, Star, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { type CSSProperties, useEffect, useState } from "react";
import { Mesh, rarityMesh } from "../components/Mesh";
import { RarityTag, WeaponImage } from "../components/SkinCard";
import { Button, ErrorPanel, Price, Skeleton, StarBurst } from "../components/ui";
import { type SkinDetail, skinPreview, useApi } from "../lib/api";
import { setFavorite } from "../lib/favorites";
import { CATEGORY_PT, LEVEL_KIND_PT } from "../lib/format";
import { Link, morphOnNextNavigation } from "../lib/router";

/** "Prelude to Chaos Stinger Level 4\n(Variant 1 Green)" → Variante 1 · Green */
function chromaLabel(name: string): { title: string; detail: string } {
  const m = name.match(/Variant\s*(\d+)\s*([^)\n]*)/i);
  if (m) return { title: `Variante ${m[1]}`, detail: m[2]!.trim() };
  return { title: "Variante", detail: name.replace(/\s+/g, " ").trim() };
}

const IN_STORE = { daily: "Na loja hoje", night: "No Mercado Noturno", bundle: "No pacote em destaque" };
const EASE = [0.16, 1, 0.3, 1] as const;

export function FavoriteButton({ skin }: { skin: { uuid: string; name: string; favorite: boolean } }) {
  const [busy, setBusy] = useState(false);
  const [burst, setBurst] = useState(0);
  async function toggle() {
    setBusy(true);
    try {
      await setFavorite(skin, !skin.favorite);
      if (!skin.favorite) setBurst((n) => n + 1);
    } catch {
      // o aviso de erro já aparece no rodapé
    } finally {
      setBusy(false);
    }
  }
  return (
    <Button
      variant={skin.favorite ? "ghost" : "primary"}
      onClick={toggle}
      loading={busy}
      aria-pressed={skin.favorite}
      icon={
        <span className="relative grid place-items-center">
          <motion.span key={String(skin.favorite)} initial={{ scale: 0.4, rotate: -40 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 500, damping: 18 }}>
            <Star className={`size-4 ${skin.favorite ? "fill-red text-red" : "fill-current"}`} aria-hidden />
          </motion.span>
          <StarBurst play={burst} />
        </span>
      }
      className="h-12 px-6 text-[16px]"
    >
      {skin.favorite ? "Favorita" : "Favoritar"}
    </Button>
  );
}

/** Três barrinhas que pulam: o vídeo deste botão é o que está tocando. */
function Playing() {
  return (
    <span className="flex h-4 items-end gap-[3px]" aria-hidden>
      {[0, 0.18, 0.36].map((d) => (
        <span key={d} className="eq-bar w-[3px] bg-current" style={{ animationDelay: `${d}s` }} />
      ))}
    </span>
  );
}

type Video = { key: string; title: string; detail: string; src: string; swatch?: string | null };

export function SkinPage({ uuid }: { uuid: string }) {
  const { data, error, loading, reload } = useApi<SkinDetail>(`/api/skins/${uuid}`, 5 * 60_000);
  const preview = skinPreview(uuid);
  const [chroma, setChroma] = useState(0);
  const [video, setVideo] = useState<Video | null>(null);

  useEffect(() => {
    setChroma(0);
    setVideo(null);
    // Saindo daqui, o palco volta pro card desta skin (se a próxima tela tiver um).
    morphOnNextNavigation(null, uuid);
  }, [uuid]);

  const base = data ?? (loading ? preview : undefined);
  if (!base) {
    if (loading)
      return (
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_400px]">
          <Skeleton className="chamfer aspect-[16/10]" />
          <div className="flex flex-col gap-4">
            <Skeleton className="h-14 w-3/4" />
            <Skeleton className="h-6 w-1/2" />
            <Skeleton className="h-12 w-40" />
          </div>
        </div>
      );
    return <ErrorPanel message={error?.message ?? "Skin não encontrada."} onRetry={reload} />;
  }

  const mesh = rarityMesh(base.rarity?.color);
  // A variante original usa a mesma imagem do card: a transição de página casa as duas.
  const image = chroma === 0 || !data ? base.icon : (data.chromas[chroma]?.render ?? base.icon);
  const videos: Video[] = data
    ? [
        ...data.levels
          .filter((l) => l.video)
          .map((l, i) => ({
            key: l.uuid,
            title: `Nível ${data.levels.indexOf(l) + 1}`,
            detail: l.kind ? (LEVEL_KIND_PT[l.kind] ?? l.kind) : i === 0 ? "Visual básico" : "",
            src: l.video!,
          })),
        ...data.chromas.filter((c, i) => i > 0 && c.video).map((c) => ({ key: c.uuid, ...chromaLabel(c.name), src: c.video!, swatch: c.swatch })),
      ]
    : [];
  const chromaName = data && chroma > 0 ? chromaLabel(data.chromas[chroma]?.name ?? "") : null;

  return (
    <div>
      <Link
        href="/"
        onClick={(e) => {
          if (window.history.length > 1) {
            e.preventDefault();
            window.history.back();
          }
        }}
        className="group mb-6 inline-flex items-center gap-2 text-[15px] text-bone-soft transition-colors hover:text-bone"
      >
        <ArrowLeft className="size-4 transition-transform duration-200 ease-out-expo group-hover:-translate-x-1" aria-hidden />
        Voltar
      </Link>

      <div className="grid items-start gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1fr)_400px]">
        {/* Palco: a malha da raridade com a arma, ou o vídeo escolhido. */}
        <div
          className="chamfer relative aspect-[16/10] overflow-hidden bg-night-850 lg:col-start-1 lg:row-start-1"
          style={{ "--cut": "28px", viewTransitionName: "skin-stage" } as CSSProperties}
        >
          <Mesh colors={mesh.colors} base={mesh.base} />
          <AnimatePresence mode="wait" initial={false}>
            {video ? (
              <motion.div key={video.src} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }} className="absolute inset-0 bg-night-950">
                <video src={video.src} className="size-full object-contain" autoPlay controls playsInline loop aria-label={`${video.title}: ${video.detail}`} />
                <button
                  type="button"
                  onClick={() => setVideo(null)}
                  className="absolute top-3 right-3 grid size-10 place-items-center bg-night-950/80 text-bone transition-[background-color,transform] hover:bg-night-800 active:scale-95"
                  aria-label="Fechar vídeo"
                >
                  <X className="size-5" aria-hidden />
                </button>
              </motion.div>
            ) : (
              <motion.div
                key={`variante-${chroma}`}
                initial={{ opacity: 0, x: 24, filter: "blur(6px)" }}
                animate={{ opacity: 1, x: 0, filter: "blur(0px)" }}
                exit={{ opacity: 0, x: -24, filter: "blur(6px)" }}
                transition={{ duration: 0.45, ease: EASE }}
                className="absolute inset-0 flex items-center justify-center p-[8%]"
              >
                {/* As imagens da valorant-api têm 512 px: maior que isso fica borrado. */}
                <WeaponImage src={image} alt={chromaName ? `${base.name}, ${chromaName.title} ${chromaName.detail}` : base.name} className="max-h-full w-full max-w-[512px]" eager />
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <div className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <h1 className="font-display text-[44px] leading-[0.92] font-700 tracking-[0.01em] text-balance uppercase sm:text-[56px]">{base.name}</h1>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-[15px] text-bone-soft">
            {base.weapon && <span>{base.weapon}</span>}
            {data?.category && <span className="text-bone-dim">{CATEGORY_PT[data.category] ?? data.category}</span>}
            <RarityTag rarity={base.rarity} />
          </div>
          {data?.localName && <p className="mt-2 text-[14px] text-bone-dim">Em português: {data.localName}</p>}

          {!data ? (
            <div className="mt-7 flex flex-col gap-5 border-t border-bone/8 pt-5">
              <Skeleton className="h-10 w-44" />
              <Skeleton className="h-12 w-40" />
            </div>
          ) : (
            <div className="animate-enter">
              <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-4 border-y border-bone/8 py-5">
                {data.price !== null ? (
                  <Price amount={data.price} icon={data.vpIcon} className="font-display text-[34px] font-700" />
                ) : (
                  <p className="max-w-[30ch] text-[14px] leading-snug text-bone-dim">{data.owned ? "Já está na sua conta." : "O preço aparece quando ela estiver na sua loja."}</p>
                )}
                <div className="flex flex-wrap gap-2">
                  {data.inStore && <span className="chamfer-sm bg-bone px-2.5 py-1 text-[13px] font-600 tracking-[0.06em] text-night-950 uppercase">{IN_STORE[data.inStore]}</span>}
                  {data.owned && (
                    <span className="inline-flex items-center gap-1.5 bg-ok/12 px-2.5 py-1 text-[13px] font-600 tracking-[0.06em] text-ok uppercase">
                      <Check className="size-3.5" aria-hidden />
                      Você tem
                    </span>
                  )}
                </div>
              </div>

              {data.chromas.length > 1 && (
                <div className="mt-6">
                  <div className="mb-3 flex items-baseline justify-between gap-4">
                    <h2 className="text-[13px] font-600 tracking-[0.1em] text-bone-dim uppercase">Variantes</h2>
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.span
                        key={chroma}
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        transition={{ duration: 0.2 }}
                        className="truncate text-[14px] text-bone-soft"
                      >
                        {chromaName ? `${chromaName.title} · ${chromaName.detail}` : "Original"}
                      </motion.span>
                    </AnimatePresence>
                  </div>
                  <div className="flex flex-wrap gap-3" role="radiogroup" aria-label="Variantes">
                    {data.chromas.map((c, i) => (
                      <button
                        key={c.uuid}
                        type="button"
                        role="radio"
                        aria-checked={i === chroma}
                        aria-label={i === 0 ? "Original" : `${chromaLabel(c.name).title} ${chromaLabel(c.name).detail}`}
                        onClick={() => {
                          setChroma(i);
                          setVideo(null);
                        }}
                        className={`chamfer-sm relative size-14 overflow-hidden bg-night-800 transition-[transform,opacity] duration-200 ease-out-expo after:absolute after:inset-0 after:ring-inset hover:-translate-y-0.5 active:scale-95 ${i === chroma ? "after:ring-2 after:ring-red" : "opacity-70 after:ring-1 after:ring-bone/12 hover:opacity-100"}`}
                      >
                        {c.swatch ? <img src={c.swatch} alt="" className="size-full object-cover" /> : <span className="text-[13px] font-600">{i + 1}</span>}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="mt-7">
                <FavoriteButton skin={data} />
                <p className="mt-3 max-w-[44ch] text-[14px] leading-relaxed text-bone-dim">
                  {data.favorite ? "O bot avisa no chat quando ela aparecer na sua loja." : "Favorite pra receber um aviso no chat quando ela aparecer na sua loja."}
                </p>
              </div>
            </div>
          )}
        </div>

        {videos.length > 0 && (
          <section aria-labelledby="previa" className="animate-enter min-w-0 lg:col-start-1 lg:row-start-2">
            <h2 id="previa" className="mb-3 text-[13px] font-600 tracking-[0.1em] text-bone-dim uppercase">
              Prévia em vídeo
            </h2>
            <div className="-mx-4 flex snap-x scroll-px-4 gap-2.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-[repeat(auto-fill,minmax(172px,1fr))] sm:overflow-visible sm:px-0 sm:pb-0">
              {videos.map((v) => {
                const active = video?.src === v.src;
                return (
                  <button
                    key={v.key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setVideo(active ? null : v)}
                    className={`group chamfer-sm relative flex h-[60px] shrink-0 snap-start items-center gap-3 pr-5 pl-2 text-left transition-[background-color,transform] duration-200 ease-out-expo active:scale-[0.97] ${active ? "bg-night-700" : "bg-night-850 hover:bg-night-800"}`}
                  >
                    <span className={`relative grid size-11 shrink-0 place-items-center overflow-hidden transition-colors duration-200 ${active ? "bg-red text-night-950" : "bg-night-700 text-bone group-hover:bg-night-600"}`}>
                      {v.swatch && !active && <img src={v.swatch} alt="" className="absolute inset-0 size-full object-cover opacity-60 transition-opacity group-hover:opacity-80" />}
                      <span className="relative">{active ? <Playing /> : <Play className="size-4 fill-current transition-transform duration-200 ease-out-expo group-hover:scale-110" aria-hidden />}</span>
                    </span>
                    <span className="min-w-0">
                      <span className={`block font-display text-[17px] leading-tight font-600 tracking-[0.02em] uppercase ${active ? "text-bone" : "text-bone-soft group-hover:text-bone"}`}>{v.title}</span>
                      {v.detail && <span className="block max-w-[22ch] truncate text-[13px] text-bone-dim">{v.detail}</span>}
                    </span>
                    <span className={`pointer-events-none absolute inset-0 ring-inset transition-[box-shadow] duration-200 ${active ? "ring-1 ring-red/70" : "ring-1 ring-bone/8 group-hover:ring-bone/18"}`} />
                  </button>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
