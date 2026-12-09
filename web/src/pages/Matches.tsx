import { CircleCheck, EyeOff, ShieldAlert, ShieldQuestion, TriangleAlert } from "lucide-react";
import { motion } from "motion/react";
import type { CSSProperties } from "react";
import { ErrorPanel, PageTitle, Skeleton } from "../components/ui";
import { type MatchReport, type PlayerReport, useApi } from "../lib/api";
import { timeAgo } from "../lib/format";
import { Link } from "../lib/router";

type Level = "danger" | "warn" | "ok" | "unknown" | "hidden";

const LEVELS: Record<Level, { label: string; color: string; icon: typeof CircleCheck; hint: string }> = {
  danger: { label: "Risco", color: "#ff4655", icon: ShieldAlert, hint: "partida recente de troll ou feeder, saiu no meio, penalidade de AFK" },
  warn: { label: "Atenção", color: "#f5b544", icon: TriangleAlert, hint: "subiu de elo agora, sequência de derrotas, possível smurf" },
  ok: { label: "Ok", color: "#3fd08f", icon: CircleCheck, hint: "nenhum alerta no histórico recente" },
  unknown: { label: "Sem dados", color: "#959891", icon: ShieldQuestion, hint: "a Riot não devolveu o histórico" },
  hidden: { label: "Oculto", color: "#959891", icon: EyeOff, hint: "modo anônimo: o VALBOT nunca consulta" },
};

function levelOf(p: PlayerReport): Level {
  if (p.hidden) return "hidden";
  if (p.error) return "unknown";
  if (p.flags.some((f) => f.severity === "danger")) return "danger";
  if (p.flags.some((f) => f.severity === "warn")) return "warn";
  return "ok";
}

function Marker({ level, className = "" }: { level: Level; className?: string }) {
  const l = LEVELS[level];
  const Icon = l.icon;
  return (
    <span className={`inline-flex h-7 shrink-0 ${className} items-center gap-1.5 px-2 text-[12px] font-600 tracking-[0.08em] whitespace-nowrap uppercase`} style={{ color: l.color, background: `color-mix(in oklab, ${l.color} 14%, transparent)` }}>
      <Icon className="size-4" aria-hidden />
      {l.label}
    </span>
  );
}

function Verdict({ players }: { players: PlayerReport[] }) {
  const levels = players.map(levelOf);
  const danger = levels.filter((l) => l === "danger").length;
  const warn = levels.filter((l) => l === "warn").length;
  const [text, color] = danger
    ? [`${danger} ${danger === 1 ? "aliado de risco" : "aliados de risco"}`, "#ff4655"]
    : warn
      ? [`${warn} ${warn === 1 ? "aliado pede atenção" : "aliados pedem atenção"}`, "#f5b544"]
      : ["Fila limpa", "#3fd08f"];
  return (
    <span className="chamfer-sm inline-flex items-center px-3 py-1.5 font-display text-[16px] font-700 tracking-[0.04em] text-night-950 uppercase" style={{ background: color }}>
      {text}
    </span>
  );
}

function MatchCard({ match, index }: { match: MatchReport; index: number }) {
  return (
    <motion.article
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay: index * 0.05, ease: [0.16, 1, 0.3, 1] }}
      className="chamfer overflow-hidden bg-night-850 ring-1 ring-bone/8 ring-inset"
      style={{ "--cut": "20px" } as CSSProperties}
    >
      <header className="relative flex min-h-[112px] flex-col items-start justify-end gap-3 overflow-hidden px-5 py-4 sm:flex-row sm:items-end sm:justify-between sm:px-6">
        {match.mapImage && <img src={match.mapImage} alt="" className="absolute inset-0 size-full object-cover opacity-60" />}
        <div className="absolute inset-0 bg-linear-to-r from-night-850 via-night-850/70 to-night-850/20" />
        <div className="relative">
          <h2 className="font-display text-[36px] leading-none font-700 tracking-[0.02em] uppercase">{match.map}</h2>
          <p className="mt-1.5 text-[14px] text-bone-soft">
            {match.queue}
            {match.analyzedAt && <span className="text-bone-dim"> · {timeAgo(match.analyzedAt)}</span>}
          </p>
        </div>
        <div className="relative">
          <Verdict players={match.players} />
        </div>
      </header>
      <ul className="divide-y divide-bone/6">
        {match.players.map((p, i) => {
          const level = levelOf(p);
          return (
            <li key={i} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 px-5 py-3.5 sm:flex sm:gap-5 sm:px-6">
              <Marker level={level} className="order-2 sm:order-last sm:w-[116px]" />
              {p.hidden ? (
                <span className="order-1 flex items-center gap-3 text-[15px] text-bone-dim sm:order-none sm:flex-1">
                  <span className="size-8 shrink-0" aria-hidden />
                  Jogador oculto · modo anônimo, sem análise
                </span>
              ) : (
                <>
                  <div className="order-1 flex min-w-0 items-center gap-3 sm:order-none sm:w-[280px] sm:shrink-0">
                    {p.tierIcon ? <img src={p.tierIcon} alt="" className="size-8 shrink-0" /> : <span className="size-8 shrink-0" />}
                    <div className="min-w-0">
                      <p className="truncate text-[15px] font-600">{p.name}</p>
                      <p className="num text-[13px] text-bone-dim">
                        {p.tier}
                        {p.rr !== null && ` · ${p.rr} RR`}
                        {p.wins + p.losses > 0 && ` · ${p.wins}V/${p.losses}D`}
                      </p>
                    </div>
                  </div>
                  <p className="order-3 col-span-2 flex-1 text-[14px] leading-snug text-bone-soft sm:order-none">
                    {p.error ?? (p.flags.length ? p.flags.map((f) => f.text).join(" · ") : "Estável")}
                  </p>
                </>
              )}
            </li>
          );
        })}
      </ul>
    </motion.article>
  );
}

export function MatchesPage() {
  const { data, error, loading, reload } = useApi<{ owner: boolean; matches: MatchReport[] }>("/api/matches", 30_000);

  return (
    <div>
      <PageTitle title="Partidas">
        <p className="max-w-[52ch] text-[15px] leading-relaxed text-bone">
          Na seleção de agentes, o VALBOT olha o histórico de cada aliado e marca quem merece atenção. A decisão de jogar é sua.
        </p>
      </PageTitle>

      {loading ? (
        <div className="flex flex-col gap-6">
          <Skeleton className="chamfer h-[340px]" />
          <Skeleton className="chamfer h-[340px]" />
        </div>
      ) : error ? (
        <ErrorPanel message={error.message} onRetry={reload} />
      ) : data && !data.owner ? (
        <div className="border border-dashed border-bone/12 px-6 py-8">
          <h2 className="font-display text-[24px] leading-tight font-700 uppercase">Análise de pré-jogo é do dono do bot</h2>
          <p className="mt-2 max-w-[60ch] text-[15px] leading-relaxed text-bone-soft">
            Ela depende do valbot-agent rodando no PC de quem joga. Seu histórico de partidas, com placar e line up, está no{" "}
            <Link href="/perfil" className="text-bone underline decoration-bone/30 underline-offset-4 transition-colors hover:decoration-bone">
              seu perfil
            </Link>
            .
          </p>
        </div>
      ) : data?.matches.length ? (
        <div className="flex flex-col gap-6">
          {data.matches.map((m, i) => (
            <MatchCard key={m.matchId} match={m} index={i} />
          ))}
        </div>
      ) : (
        <div className="border border-dashed border-bone/12 px-6 py-8">
          <h2 className="font-display text-[24px] leading-tight font-700 uppercase">Nenhuma partida analisada ainda</h2>
          <p className="mt-2 max-w-[60ch] text-[15px] leading-relaxed text-bone-soft">
            Deixe o <span className="text-bone">valbot-agent</span> aberto no PC. Quando você entrar na seleção de agentes, a análise chega no chat e fica guardada aqui.
            Pelo chat também dá: “analisa minha partida”.
          </p>
        </div>
      )}

      <section aria-labelledby="legenda" className="mt-12">
        <h2 id="legenda" className="mb-4 text-[13px] font-600 tracking-[0.1em] text-bone-dim uppercase">
          Como ler
        </h2>
        <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
          {(Object.keys(LEVELS) as Level[]).map((l) => (
            <div key={l} className="flex items-start gap-3">
              <dt>
                <Marker level={l} className="w-[116px]" />
              </dt>
              <dd className="pt-1 text-[14px] leading-snug text-bone-soft">{LEVELS[l].hint}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}
