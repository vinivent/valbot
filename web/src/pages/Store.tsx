import { Moon } from "lucide-react";
import { motion } from "motion/react";
import { type CSSProperties, useState } from "react";
import { rarityText } from "../components/Mesh";
import { RankPlate } from "../components/Player";
import { StoreSkinCard, WeaponImage } from "../components/SkinCard";
import { Countdown, ErrorPanel, Price, RiotDisconnected, SectionHeader, Skeleton } from "../components/ui";
import { type AccessoryItem, type Bundle, type Disconnected, type Overview, prefetch, rememberSkin, type Store, type StoreItem, useApi, useCountdown } from "../lib/api";
import { formatClock, formatNumber } from "../lib/format";
import { Link } from "../lib/router";

function AccountBanner({ overview }: { overview: Overview }) {
  const rank = overview.rank;
  return (
    <motion.section
      aria-label="Sua conta"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.6 }}
      className="chamfer relative mb-12 overflow-hidden bg-night-850 ring-1 ring-bone/8 ring-inset"
      style={{ "--cut": "28px" } as CSSProperties}
    >
      {overview.card?.wide && (
        <img
          src={overview.card.wide}
          alt=""
          className="absolute inset-y-0 right-0 h-full w-full object-cover object-right opacity-80 [mask-image:linear-gradient(to_left,black_25%,transparent_75%)] sm:w-2/3"
        />
      )}
      <div className="absolute inset-0 bg-linear-to-r from-night-900/80 via-night-900/30 to-transparent" />
      <div className="relative flex flex-col gap-6 px-5 py-6 sm:flex-row sm:items-end sm:justify-between sm:px-8 sm:py-8">
        <div className="min-w-0">
          {overview.account ? (
            <h1 className="font-display text-[44px] leading-[0.9] font-700 tracking-[0.01em] uppercase sm:text-[64px]">
              <Link href="/perfil" className="decoration-bone/40 decoration-2 underline-offset-[6px] transition-colors hover:underline" title="Ver seu perfil">
                {overview.account.name}
                <span className="text-bone/55">#{overview.account.tag}</span>
              </Link>
            </h1>
          ) : (
            <h1 className="font-display text-[44px] leading-[0.9] font-700 uppercase">Sua conta</h1>
          )}
          <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[15px] text-bone-soft">
            {overview.level !== null && (
              <span>
                Nível <span className="num font-600 text-bone">{formatNumber(overview.level)}</span>
              </span>
            )}
            {overview.title && <span>{overview.title}</span>}
            <span className="inline-flex items-center gap-2">
              <span className="relative flex size-2">
                <span className="absolute inset-0 animate-ping rounded-full bg-ok/60" />
                <span className="relative size-2 rounded-full bg-ok" />
              </span>
              Riot conectada
            </span>
          </p>
        </div>
        {rank && (
          <div className="sm:min-w-[260px]">
            <RankPlate rank={{ ...rank, act: null, thisAct: true }} />
          </div>
        )}
      </div>
    </motion.section>
  );
}

function BundleFeature({ bundle, vpIcon }: { bundle: Bundle; vpIcon: string }) {
  const left = useCountdown(bundle.endsInSeconds);
  return (
    <motion.article
      initial={{ opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-80px" }}
      transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
      className="chamfer relative overflow-hidden bg-night-850"
      style={{ "--cut": "24px" } as CSSProperties}
    >
      <div className="relative min-h-[300px] sm:min-h-[380px]">
        {bundle.image && <img src={bundle.image} alt="" className="absolute inset-0 size-full object-cover" />}
        <div className="absolute inset-0 bg-linear-to-r from-night-900 via-night-900/80 to-night-900/10" />
        <div className="absolute inset-0 bg-linear-to-t from-night-850 via-transparent to-transparent" />
        <div className="relative flex h-full min-h-[300px] flex-col justify-end p-5 sm:min-h-[380px] sm:p-8">
          <h3 className="font-display text-[48px] leading-[0.9] font-700 tracking-[0.01em] uppercase sm:text-[72px]">{bundle.name}</h3>
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3">
            <Price amount={bundle.price} icon={vpIcon} className="font-display text-[30px] font-700" />
            {bundle.basePrice !== null && bundle.basePrice !== bundle.price && <Price amount={bundle.basePrice} icon={vpIcon} strike className="text-[18px]" />}
            {bundle.discountPercent > 0 && <span className="chamfer-sm bg-bone px-2.5 py-1 font-display text-[16px] font-700 text-night-950">-{bundle.discountPercent}%</span>}
            {left !== null && (
              <span className="num text-[15px] text-bone-soft">
                Sai em <span className="font-600 text-bone">{formatClock(left)}</span>
              </span>
            )}
          </div>
        </div>
      </div>
      {bundle.skins.length > 0 && (
        <ul className="relative grid grid-cols-2 gap-px border-t border-bone/8 bg-bone/8 max-sm:[&>li:last-child:nth-child(odd)]:col-span-2 sm:grid-cols-[repeat(auto-fit,minmax(170px,1fr))]">
          {bundle.skins.map((s) => (
            <li key={s.skinUuid ?? s.name} className="bg-night-850">
              <Link href={s.skinUuid ? `/skin/${s.skinUuid}` : "#"} {...warmSkin(s)} className="group flex h-full flex-col gap-2 p-4 transition-colors hover:bg-night-800">
                <div className="flex h-16 items-center justify-center">
                  <WeaponImage src={s.icon} alt={s.name} className="max-h-full w-full transition-transform duration-500 ease-out-expo group-hover:scale-105" />
                </div>
                <p className="truncate font-display text-[16px] font-600 tracking-[0.02em] uppercase" title={s.name}>
                  {s.name}
                </p>
                <p className="-mt-1.5 text-[13px]" style={{ color: rarityText(s.rarity?.color) }}>
                  {s.weapon}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {bundle.otherItems > 0 && (
        <p className="relative border-t border-bone/8 px-5 py-3 text-[14px] text-bone-dim sm:px-8">
          Mais {bundle.otherItems} {bundle.otherItems === 1 ? "item" : "itens"} no pacote (chaveiros, cards, sprays).
        </p>
      )}
    </motion.article>
  );
}

const KINDS: Record<NonNullable<AccessoryItem["kind"]>, string> = { spray: "Spray", buddy: "Chaveiro", card: "Card", title: "Título", flex: "Flex" };

function AccessoryCard({ item, kcIcon, index, animateIn }: { item: AccessoryItem; kcIcon: string; index: number; animateIn: boolean }) {
  return (
    <motion.article
      initial={animateIn ? { opacity: 0, y: 14 } : false}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay: index * 0.06, ease: [0.16, 1, 0.3, 1] }}
      className="chamfer group flex flex-col overflow-hidden bg-night-850 ring-1 ring-bone/8 ring-inset"
      style={{ "--cut": "16px" } as CSSProperties}
    >
      <div className="relative grid h-[200px] place-items-center overflow-hidden bg-[radial-gradient(ellipse_at_center,rgb(236_232_225/0.07),transparent_70%)] px-5 py-4">
        {item.kind === "title" || !item.icon ? (
          <p className="text-center font-display text-[26px] leading-tight font-700 tracking-[0.02em] uppercase">{item.text ?? item.name}</p>
        ) : (
          <img
            src={item.icon}
            alt=""
            loading="lazy"
            className={`w-auto object-contain drop-shadow-[0_10px_24px_rgb(7_12_17/0.6)] transition-transform duration-500 ease-out-expo group-hover:scale-[1.04] ${item.kind === "card" ? "h-[168px] ring-1 ring-bone/10" : item.kind === "buddy" ? "max-h-[112px]" : "max-h-[150px]"}`}
          />
        )}
        {item.quantity > 1 && (
          <span className="num absolute top-3 right-3 bg-night-950/70 px-2 py-0.5 text-[13px] font-600 text-bone-soft" title={`Vem ${item.quantity} unidades`}>
            ×{item.quantity}
          </span>
        )}
      </div>
      <div className="flex items-end justify-between gap-3 border-t border-bone/8 px-4 py-3.5">
        <div className="min-w-0">
          <p className="text-[12px] font-600 tracking-[0.1em] text-bone-dim uppercase">{item.kind ? KINDS[item.kind] : "Item"}</p>
          <p className="truncate font-display text-[18px] leading-tight font-600 tracking-[0.02em] uppercase" title={item.name}>
            {item.name}
          </p>
        </div>
        <Price amount={item.price} icon={kcIcon} unit="Kingdom Credits" className="shrink-0 font-display text-[18px] font-600" />
      </div>
    </motion.article>
  );
}

function warmSkin(s: StoreItem) {
  if (!s.skinUuid) return {};
  const skin = { uuid: s.skinUuid, name: s.name, weapon: s.weapon, rarity: s.rarity, icon: s.icon };
  const warm = () => {
    rememberSkin(skin);
    prefetch(`/api/skins/${skin.uuid}`);
  };
  return { onPointerEnter: warm, onFocus: warm, onClick: () => rememberSkin(skin) };
}

function StoreSkeleton() {
  return (
    <div>
      <Skeleton className="chamfer mb-12 h-[200px]" />
      <Skeleton className="mb-5 h-8 w-56" />
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="chamfer aspect-[4/3.9]" />
        ))}
      </div>
    </div>
  );
}

export function StorePage() {
  const overview = useApi<Overview | Disconnected>("/api/overview", 5 * 60_000);
  const store = useApi<Store | Disconnected>("/api/store");
  const [fresh] = useState(store.loading);
  const daily = useCountdown(store.data?.connected ? store.data.dailyResetsInSeconds : null);
  const night = useCountdown(store.data?.connected ? store.data.nightMarketEndsInSeconds : null);
  const accessories = useCountdown(store.data?.connected ? store.data.accessoriesEndInSeconds : null);

  if (store.loading) return <StoreSkeleton />;
  if (store.error) return <ErrorPanel message={store.error.message} onRetry={store.reload} />;
  const data = store.data!;
  if (!data.connected) return <RiotDisconnected state={data} />;

  return (
    <div className={fresh ? "animate-enter" : undefined}>
      {overview.data?.connected && <AccountBanner overview={overview.data} />}

      <section aria-labelledby="loja-do-dia" className="mb-16">
        <SectionHeader id="loja-do-dia" title="Loja do dia" aside={<Countdown seconds={daily} total={86_400} label="Vira em" />} />
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
          {data.daily.map((item, i) => (
            <StoreSkinCard
              key={item.skinUuid ?? i}
              index={i}
              animateIn={fresh}
              uuid={item.skinUuid}
              name={item.name}
              weapon={item.weapon}
              rarity={item.rarity}
              icon={item.icon}
              favorite={item.favorite}
              price={<Price amount={item.price} icon={data.vpIcon} />}
            />
          ))}
        </div>
      </section>

      {data.bundles.length > 0 && (
        <section aria-labelledby="destaque" className="mb-16">
          <SectionHeader id="destaque" title={data.bundles.length > 1 ? "Pacotes em destaque" : "Pacote em destaque"} />
          <div className="flex flex-col gap-6">
            {data.bundles.map((b) => (
              <BundleFeature key={b.uuid} bundle={b} vpIcon={data.vpIcon} />
            ))}
          </div>
        </section>
      )}

      <section aria-labelledby="mercado" className="mb-8">
        <SectionHeader
          id="mercado"
          title="Mercado Noturno"
          aside={data.nightMarket ? <Countdown seconds={night} total={14 * 86_400} label="Acaba em" /> : undefined}
        />
        {data.nightMarket ? (
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {data.nightMarket.map((item, i) => (
              <StoreSkinCard
                key={item.skinUuid ?? i}
                index={i}
                animateIn={fresh}
                size="md"
                uuid={item.skinUuid}
                name={item.name}
                weapon={item.weapon}
                rarity={item.rarity}
                icon={item.icon}
                favorite={item.favorite}
                badge={<span className="chamfer-sm bg-bone px-2.5 py-1 font-display text-[14px] font-700 text-night-950">-{item.discountPercent}%</span>}
                price={
                  <span className="flex flex-col items-end leading-none">
                    <Price amount={item.discountedPrice} icon={data.vpIcon} />
                    <Price amount={item.price} icon={data.vpIcon} strike className="mt-1 text-[14px] font-500" />
                  </span>
                }
              />
            ))}
          </div>
        ) : (
          <div className="flex items-center gap-4 border border-dashed border-bone/12 px-5 py-6 text-[15px] text-bone-soft">
            <Moon className="size-5 shrink-0 text-bone-dim" aria-hidden />
            Fechado agora. Quando a Riot abrir o Mercado Noturno, as 6 ofertas com desconto aparecem aqui.
          </div>
        )}
      </section>

      {data.accessories && data.accessories.length > 0 && (
        <section aria-labelledby="acessorios" className="mt-16 mb-8">
          <SectionHeader id="acessorios" title="Loja de acessórios" aside={<Countdown seconds={accessories} total={7 * 86_400} label="Vira em" />} />
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
            {data.accessories.map((item, i) => (
              <AccessoryCard key={`${item.uuid}-${i}`} item={item} kcIcon={data.kcIcon} index={i} animateIn={fresh} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
