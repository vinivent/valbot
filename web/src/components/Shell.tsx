import { LayoutGrid, LogOut, ShoppingBag, Star, Swords } from "lucide-react";
import { LayoutGroup, motion } from "motion/react";
import type { ReactNode } from "react";
import { type Disconnected, type Overview, request, useApi } from "../lib/api";
import { formatNumber } from "../lib/format";
import { Link, navigate } from "../lib/router";

export const NAV = [
  { href: "/", label: "Loja", icon: ShoppingBag, match: (p: string) => p === "/" || p.startsWith("/loja") },
  { href: "/favoritas", label: "Favoritas", icon: Star, match: (p: string) => p.startsWith("/favoritas") },
  { href: "/colecao", label: "Coleção", icon: LayoutGrid, match: (p: string) => p.startsWith("/colecao") },
  { href: "/partidas", label: "Partidas", icon: Swords, match: (p: string) => p.startsWith("/partidas") },
];

/** Marca do valbot: placa vermelha de canto cortado com uma mira. */
export function Mark({ className = "size-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <path d="M0 0h24l8 8v24H0z" fill="#ff4655" />
      <path d="M15 7h2v6h-2zM15 19h2v6h-2zM7 15h6v2H7zM19 15h6v2h-6z" fill="#0b131a" />
      <rect x="15" y="15" width="2" height="2" fill="#0b131a" />
    </svg>
  );
}

function Wordmark() {
  return (
    <Link href="/" className="flex items-center gap-2.5" aria-label="valbot, ir pra loja">
      <Mark />
      <span className="font-display text-[24px] leading-none font-700 tracking-[0.08em] uppercase">valbot</span>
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

async function logout() {
  await request("/api/session", { method: "DELETE" }).catch(() => {});
  navigate("/entrar");
}

export function Shell({ path, children }: { path: string; children: ReactNode }) {
  const { data } = useApi<Overview | Disconnected>("/api/overview", 5 * 60_000);
  const overview = data?.connected ? data : null;

  return (
    <div className="min-h-dvh pb-24 md:pb-0">
      <a href="#conteudo" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:bg-red focus:px-3 focus:py-2 focus:text-night-950">
        Pular pro conteúdo
      </a>
      <header className="sticky top-0 z-30 border-b border-bone/8 bg-night-900">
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
                  <div className="hidden items-center gap-2.5 border-l border-bone/10 pl-5 lg:flex">
                    {overview.rank?.icon && <img src={overview.rank.icon} alt="" className="size-7" />}
                    <span className="text-[15px] font-500">
                      {overview.account.name}
                      <span className="text-bone-dim">#{overview.account.tag}</span>
                    </span>
                  </div>
                )}
              </>
            )}
            <button
              type="button"
              onClick={logout}
              className="grid size-9 place-items-center rounded-sm text-bone-dim transition-colors hover:bg-bone/6 hover:text-bone"
              aria-label="Sair da plataforma"
              title="Sair"
            >
              <LogOut className="size-[18px]" aria-hidden />
            </button>
          </div>
        </div>
      </header>

      <main id="conteudo" className="mx-auto max-w-[1440px] px-4 pt-6 pb-16 sm:px-8 sm:pt-8">
        {children}
      </main>

      {/* Celular: abas embaixo, no alcance do polegar. */}
      <LayoutGroup id="tabbar">
        <nav aria-label="Principal" className="fixed inset-x-0 bottom-0 z-30 border-t border-bone/10 bg-night-900 pb-[env(safe-area-inset-bottom)] md:hidden">
          <div className="grid grid-cols-4">
            {NAV.map((item) => {
              const active = item.match(path);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`relative flex h-16 flex-col items-center justify-center gap-1 text-[12px] font-500 tracking-[0.04em] uppercase ${active ? "text-bone" : "text-bone-dim"}`}
                >
                  {active && <motion.span layoutId="tab-active" className="absolute inset-x-6 top-0 h-[3px] bg-red" transition={{ type: "spring", stiffness: 500, damping: 40 }} />}
                  <Icon className={`size-5 ${active ? "text-red" : ""}`} aria-hidden />
                  {item.label}
                </Link>
              );
            })}
          </div>
        </nav>
      </LayoutGroup>
    </div>
  );
}
