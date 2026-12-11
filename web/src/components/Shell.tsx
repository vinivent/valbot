import { LayoutGrid, ShoppingBag, Star, Swords, Users } from "lucide-react";
import { LayoutGroup, motion } from "motion/react";
import { type CSSProperties, type ReactNode, useEffect, useState } from "react";
import { type Disconnected, inPregame, type Overview, useApi, useLive } from "../lib/api";
import { formatNumber } from "../lib/format";
import { Link } from "../lib/router";
import markUrl from "../assets/valbot-mark.png";
import { AccountMenu } from "./AccountMenu";
import { ChatPanel } from "./ChatPanel";
import { GrainField } from "./GrainField";
import { PartyButton } from "./PartyDialog";

export const NAV = [
  { href: "/", label: "Loja", icon: ShoppingBag, match: (p: string) => p === "/" || p.startsWith("/loja") },
  { href: "/favoritas", label: "Favoritas", icon: Star, match: (p: string) => p.startsWith("/favoritas") },
  { href: "/colecao", label: "Coleção", icon: LayoutGrid, match: (p: string) => p.startsWith("/colecao") },
  { href: "/partidas", label: "Partidas", icon: Swords, match: (p: string) => p.startsWith("/partidas") },
  { href: "/amigos", label: "Amigos", icon: Users, match: (p: string) => p.startsWith("/amigos") || p.startsWith("/jogador/") },
];

export function Mark({ className = "size-8" }: { className?: string }) {
  return <img src={markUrl} alt="" width={192} height={192} className={`shrink-0 ${className}`} draggable={false} />;
}

function Wordmark() {
  return (
    <Link href="/" className="group flex items-center gap-2.5" aria-label="VALBOT, ir pra loja">
      <Mark className="size-8 transition-transform duration-500 ease-out-expo group-hover:-rotate-6 group-hover:scale-105" />
      <span className="font-display text-[24px] leading-none font-700 tracking-[0.08em] uppercase">VALBOT</span>
    </Link>
  );
}

function Wallet({ overview, compact }: { overview: Overview; compact?: boolean }) {
  const items = (overview.wallet ?? []).filter((w) => w.id !== "kc" && (!compact || w.id === "vp"));
  return (
    <div className="flex items-center gap-4">
      {items.map((w) => (
        <span key={w.id} className="num inline-flex items-center gap-1.5 font-display text-[18px] font-600" title={w.name}>
          <img src={w.icon} alt="" className="size-[18px]" />
          {formatNumber(w.amount)}
          <span className="sr-only">{w.name}</span>
        </span>
      ))}
    </div>
  );
}

function useScrolled(): boolean {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 8);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);
  return scrolled;
}

function LiveDot({ className = "" }: { className?: string }) {
  return (
    <span className={`relative flex size-2 ${className}`}>
      <span className="absolute inset-0 bg-red opacity-70 motion-safe:animate-ping" />
      <span className="relative size-2 bg-red" />
      <span className="sr-only">: análise da partida rolando agora</span>
    </span>
  );
}

export function Shell({ path, children }: { path: string; children: ReactNode }) {
  const { data } = useApi<Overview | Disconnected>("/api/overview", 5 * 60_000);
  const live = inPregame(useLive());
  const overview = data?.connected ? data : null;
  const scrolled = useScrolled();

  return (
    <div className="relative isolate min-h-dvh pb-24 md:pb-0">
      <GrainField />
      <a href="#conteudo" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:bg-red focus:px-3 focus:py-2 focus:text-night-950">
        Pular pro conteúdo
      </a>
      <header
        className={`sticky top-0 z-30 border-b transition-[background-color,border-color,box-shadow] duration-300 ${scrolled ? "border-bone/10 bg-night-900/80 shadow-[0_10px_30px_-14px_rgb(0_0_0/0.75)] backdrop-blur-xl backdrop-saturate-150" : "border-bone/8 bg-night-900"}`}
        style={{ viewTransitionName: "site-header" } as CSSProperties}
      >
        <div className="mx-auto flex h-16 max-w-[1440px] items-center gap-8 px-4 sm:px-8">
          <Wordmark />
          <LayoutGroup id="nav">
            <nav aria-label="Principal" className="hidden h-full items-stretch md:flex">
              {NAV.map((item) => {
                const active = item.match(path);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={`relative flex items-center px-4 font-display text-[16px] font-600 tracking-[0.08em] uppercase transition-colors duration-150 ${active ? "text-bone" : "text-bone-dim hover:text-bone"}`}
                  >
                    {item.label}
                    {live && item.href === "/partidas" && <LiveDot className="ml-2" />}
                    {active && (
                      <motion.span layoutId="nav-active" className="absolute inset-x-4 bottom-0 h-[3px] bg-red" transition={{ type: "spring", stiffness: 500, damping: 40 }} />
                    )}
                  </Link>
                );
              })}
            </nav>
          </LayoutGroup>
          <div className="ml-auto flex items-center gap-5">
            {overview && (
              <>
                <div className="hidden sm:block">
                  <Wallet overview={overview} />
                </div>
                <div className="sm:hidden">
                  <Wallet overview={overview} compact />
                </div>
                {overview.account && (
                  <Link
                    href="/perfil"
                    aria-current={path.startsWith("/perfil") ? "page" : undefined}
                    className={`hidden items-center gap-2.5 border-l border-bone/10 pl-5 transition-colors lg:flex ${path.startsWith("/perfil") ? "text-bone" : "text-bone-soft hover:text-bone"}`}
                    title="Ver seu perfil"
                  >
                    {overview.rank?.icon && <img src={overview.rank.icon} alt="" className="size-7" />}
                    <span className="text-[15px] font-500">
                      {overview.account.name}
                      <span className="text-bone-dim">#{overview.account.tag}</span>
                    </span>
                  </Link>
                )}
              </>
            )}
            <PartyButton />
            <AccountMenu />
          </div>
        </div>
      </header>

      <main id="conteudo" className="mx-auto max-w-[1440px] px-4 pt-6 pb-16 sm:px-8 sm:pt-8">
        {children}
      </main>

      <LayoutGroup id="tabbar">
        <nav
          aria-label="Principal"
          className="fixed inset-x-0 bottom-0 z-30 border-t border-bone/10 bg-night-900/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden"
          style={{ viewTransitionName: "site-tabbar" } as CSSProperties}
        >
          <div className="grid grid-cols-5">
            {NAV.map((item) => {
              const active = item.match(path);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`relative flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-500 tracking-[0.04em] uppercase min-[400px]:text-[12px] ${active ? "text-bone" : "text-bone-dim"}`}
                >
                  {active && <motion.span layoutId="tab-active" className="absolute inset-x-4 top-0 h-[3px] bg-red" transition={{ type: "spring", stiffness: 500, damping: 40 }} />}
                  <span className="relative">
                    <Icon className={`size-5 ${active ? "text-red" : ""}`} aria-hidden />
                    {live && item.href === "/partidas" && <LiveDot className="absolute -top-1 -right-2" />}
                  </span>
                  {item.label}
                </Link>
              );
            })}
          </div>
        </nav>
      </LayoutGroup>
      <ChatPanel />
    </div>
  );
}
