import { ArrowLeft, Check, Play, Star, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { type CSSProperties, useEffect, useState } from "react";
import { Mesh, rarityMesh } from "../components/Mesh";
import { RarityTag, WeaponImage } from "../components/SkinCard";
import { Button, ErrorPanel, Price, Skeleton } from "../components/ui";
import { type Favorite, invalidate, request, setCached, type SkinDetail, useApi } from "../lib/api";
import { CATEGORY_PT, LEVEL_KIND_PT } from "../lib/format";
import { Link } from "../lib/router";

/** "Prelude to Chaos Stinger Level 4\n(Variant 1 Green)" → Variante 1 · Green */
function chromaLabel(name: string): { title: string; detail: string } {
  const m = name.match(/Variant\s*(\d+)\s*([^)\n]*)/i);
  if (m) return { title: `Variante ${m[1]}`, detail: m[2]!.trim() };
  return { title: "Variante", detail: name.replace(/\s+/g, " ").trim() };
}

const IN_STORE = { daily: "Na loja hoje", night: "No Mercado Noturno", bundle: "No pacote em destaque" };

export function FavoriteButton({ skin, onChange }: { skin: { uuid: string; favorite: boolean }; onChange: (favorite: boolean) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function toggle() {
    setBusy(true);
    setError(null);
    try {
      const res = skin.favorite
        ? await request<{ favorites: Favorite[] }>(`/api/favs/${skin.uuid}`, { method: "DELETE" })
        : await request<{ favorites: Favorite[] }>("/api/favs", { method: "POST", json: { uuid: skin.uuid } });
      setCached("/api/favs", () => res);
      invalidate("/api/store");
      onChange(!skin.favorite);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div>
      <Button
        variant={skin.favorite ? "ghost" : "primary"}
        onClick={toggle}
        loading={busy}
        aria-pressed={skin.favorite}
        icon={
          <motion.span key={String(skin.favorite)} initial={{ scale: 0.4, rotate: -40 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 500, damping: 18 }}>
            <Star className={`size-4 ${skin.favorite ? "fill-red text-red" : "fill-current"}`} aria-hidden />
          </motion.span>
        }
        className="h-12 px-6 text-[16px]"
      >
        {skin.favorite ? "Favorita" : "Favoritar"}
      </Button>
      {error && <p className="mt-2 text-[14px] text-red">{error}</p>}
    </div>
  );
}

export function SkinPage({ uuid }: { uuid: string }) {
  const { data, error, loading, reload } = useApi<SkinDetail>(`/api/skins/${uuid}`, 5 * 60_000);
  const [chroma, setChroma] = useState(0);
  const [video, setVideo] = useState<{ src: string; label: string } | null>(null);

  useEffect(() => {
    setChroma(0);
    setVideo(null);
  }, [uuid]);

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
  if (error || !data) return <ErrorPanel message={error?.message ?? "Skin não encontrada."} onRetry={reload} />;

  const skin = data;
  const current = skin.chromas[chroma] ?? skin.chromas[0];
  const mesh = rarityMesh(skin.rarity?.color);
  const levelVideos = skin.levels.filter((l) => l.video);
  const chromaVideos = skin.chromas.filter((c, i) => i > 0 && c.video);

  return (
    <div>
      <Link href="/" onClick={(e) => { if (window.history.length > 1) { e.preventDefault(); window.history.back(); } }} className="mb-6 inline-flex items-center gap-2 text-[15px] text-bone-soft transition-colors hover:text-bone">
        <ArrowLeft className="size-4" aria-hidden />
        Voltar
      </Link>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-10">
        {/* Palco: a malha da raridade com a arma, ou o vídeo do nível. */}
        <div>
          <div className="chamfer relative aspect-[16/10] overflow-hidden bg-night-850" style={{ "--cut": "28px" } as CSSProperties}>
            <Mesh colors={mesh.colors} base={mesh.base} />
            <AnimatePresence mode="wait">
              {video ? (
                <motion.div key={video.src} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }} className="absolute inset-0 bg-night-950">
                  <video src={video.src} className="size-full object-contain" autoPlay controls playsInline loop aria-label={video.label} />
                  <button
                    type="button"
                    onClick={() => setVideo(null)}
                    className="absolute top-3 right-3 grid size-10 place-items-center bg-night-950/80 text-bone transition-colors hover:bg-night-800"
                    aria-label="Fechar vídeo"
                  >
                    <X className="size-5" aria-hidden />
                  </button>
                </motion.div>
              ) : (
                <motion.div
                  key={current?.uuid ?? "skin"}
                  initial={{ opacity: 0, x: 24, filter: "blur(6px)" }}
                  animate={{ opacity: 1, x: 0, filter: "blur(0px)" }}
                  exit={{ opacity: 0, x: -24, filter: "blur(6px)" }}
                  transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                  className="absolute inset-0 flex items-center justify-center p-[8%]"
                >
                  {/* As imagens da valorant-api têm 512 px: maior que isso fica borrado. */}
                  <WeaponImage src={current?.render ?? skin.icon} alt={current?.name ?? skin.name} className="max-h-full w-full max-w-[600px]" eager />
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {skin.chromas.length > 1 && (
            <div className="mt-5">
              <h2 className="mb-3 text-[13px] font-600 tracking-[0.1em] text-bone-dim uppercase">Variantes</h2>
              <div className="flex flex-wrap gap-3" role="radiogroup" aria-label="Variantes">
                {skin.chromas.map((c, i) => (
                  <button
                    key={c.uuid}
                    type="button"
                    role="radio"
                    aria-checked={i === chroma}
                    onClick={() => {
                      setChroma(i);
                      setVideo(null);
                    }}
                    title={c.name}
                    className={`chamfer-sm relative size-14 overflow-hidden bg-night-800 transition-[transform,opacity] duration-200 hover:-translate-y-0.5 after:absolute after:inset-0 after:ring-inset ${i === chroma ? "after:ring-2 after:ring-red" : "opacity-70 after:ring-1 after:ring-bone/12 hover:opacity-100"}`}
                  >
                    {c.swatch ? <img src={c.swatch} alt={c.name} className="size-full object-cover" /> : <span className="text-[13px] font-600">{i + 1}</span>}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <div>
          <h1 className="font-display text-[44px] leading-[0.92] font-700 tracking-[0.01em] uppercase sm:text-[56px]">{skin.name}</h1>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-[15px] text-bone-soft">
            {skin.weapon && <span>{skin.weapon}</span>}
            {skin.category && <span className="text-bone-dim">{CATEGORY_PT[skin.category] ?? skin.category}</span>}
            <RarityTag rarity={skin.rarity} />
          </div>
          {skin.localName && <p className="mt-2 text-[14px] text-bone-dim">Em português: {skin.localName}</p>}

          <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-4 border-y border-bone/8 py-5">
            {skin.price !== null ? (
              <Price amount={skin.price} icon={skin.vpIcon} className="font-display text-[34px] font-700" />
            ) : (
              <p className="max-w-[30ch] text-[14px] leading-snug text-bone-dim">{skin.owned ? "Já está na sua conta." : "O preço aparece quando ela estiver na sua loja."}</p>
            )}
            <div className="flex flex-wrap gap-2">
              {skin.inStore && <span className="chamfer-sm bg-bone px-2.5 py-1 text-[13px] font-600 tracking-[0.06em] text-night-950 uppercase">{IN_STORE[skin.inStore]}</span>}
              {skin.owned && (
                <span className="inline-flex items-center gap-1.5 bg-ok/12 px-2.5 py-1 text-[13px] font-600 tracking-[0.06em] text-ok uppercase">
                  <Check className="size-3.5" aria-hidden />
                  Você tem
                </span>
              )}
            </div>
          </div>

          <div className="mt-6">
            <FavoriteButton skin={skin} onChange={(favorite) => setCached<SkinDetail>(`/api/skins/${uuid}`, (old) => old && { ...old, favorite })} />
            <p className="mt-3 max-w-[44ch] text-[14px] leading-relaxed text-bone-dim">
              {skin.favorite ? "O bot avisa no chat quando ela aparecer na sua loja." : "Favorite pra receber um aviso no chat quando ela aparecer na sua loja."}
            </p>
          </div>

          {(levelVideos.length > 0 || chromaVideos.length > 0) && (
            <div className="mt-8">
              <h2 className="mb-3 text-[13px] font-600 tracking-[0.1em] text-bone-dim uppercase">Prévia em vídeo</h2>
              <ul className="flex flex-col">
                {[...levelVideos.map((l, i) => ({ key: l.uuid, title: `Nível ${skin.levels.indexOf(l) + 1}`, detail: l.kind ? (LEVEL_KIND_PT[l.kind] ?? l.kind) : i === 0 ? "Visual básico" : "", src: l.video! })),
                  ...chromaVideos.map((c) => ({ key: c.uuid, ...chromaLabel(c.name), src: c.video! }))].map((v) => (
                  <li key={v.key}>
                    <button
                      type="button"
                      onClick={() => setVideo({ src: v.src, label: `${v.title}: ${v.detail}` })}
                      className={`group flex w-full items-center gap-4 border-b border-bone/8 py-3 text-left transition-colors hover:bg-bone/4 ${video?.src === v.src ? "text-bone" : "text-bone-soft"}`}
                    >
                      <span className={`grid size-9 shrink-0 place-items-center transition-colors ${video?.src === v.src ? "bg-red text-night-950" : "bg-night-700 text-bone group-hover:bg-night-600"}`}>
                        <Play className="size-4 fill-current" aria-hidden />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-display text-[18px] leading-tight font-600 uppercase">{v.title}</span>
                        {v.detail && <span className="block truncate text-[14px] text-bone-dim">{v.detail}</span>}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
