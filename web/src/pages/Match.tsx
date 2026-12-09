import { ArrowLeft, Bomb, CircleQuestionMark, EyeOff, Flag, Skull, Timer, Users, Wrench } from "lucide-react";
import { motion } from "motion/react";
import type { CSSProperties, MouseEvent, ReactNode } from "react";
import { RESULT } from "../components/PlayerProfile";
import { ErrorPanel, RiotDisconnected, SectionHeader, Skeleton } from "../components/ui";
import { type Disconnected, type MatchDetail, matchApi, type RoundEnd, type RoundScore, type ScoreRow, type Side, type TeamScore, useApi } from "../lib/api";
import { formatDateTime, formatDuration } from "../lib/format";
import { goBackTo, Link } from "../lib/router";

const ENDS: Record<RoundEnd, { label: string; icon: typeof Skull }> = {
  elimination: { label: "Eliminação", icon: Skull },
  detonate: { label: "Spike explodiu", icon: Bomb },
  defuse: { label: "Spike desarmada", icon: Wrench },
  time: { label: "Tempo esgotado", icon: Timer },
  surrender: { label: "Rendição", icon: Flag },
  other: { label: "Outro fim", icon: CircleQuestionMark },
};
const SIDES: Record<Side, string> = { attack: "Ataque", defense: "Defesa" };
const HALVES = ["1º tempo", "2º tempo", "Prorrogação"];

const rise = (index: number) => ({
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.5, delay: index * 0.05, ease: [0.16, 1, 0.3, 1] as const },
});

function BackLink({ href }: { href: string }) {
  const handle = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    goBackTo(href);
  };
  return (
    <a
      href={href}
      onClick={handle}
      className="-ml-2 mb-4 inline-flex h-10 items-center gap-2 rounded-sm px-2 font-display text-[15px] font-600 tracking-[0.06em] text-bone-soft uppercase transition-colors duration-150 hover:bg-bone/6 hover:text-bone"
    >
      <ArrowLeft className="size-4" aria-hidden />
      Voltar ao perfil
    </a>
  );
}

function Outcome({ match }: { match: MatchDetail }) {
  const result = match.result ? RESULT[match.result] : null;
  const label = result && (
    <p className={`font-display text-[16px] leading-none font-700 tracking-[0.06em] uppercase ${result.text}`}>
      {match.placement && match.result !== "win" ? "Colocação" : result.label}
    </p>
  );
  if (match.placement) {
    return (
      <div className="shrink-0 sm:text-right">
        {label}
        <p className="num mt-2 font-display text-[56px] leading-[0.85] font-700 sm:text-[72px]">
          {match.placement.position}º<span className="text-[28px] text-bone-dim sm:text-[32px]"> de {match.placement.of}</span>
        </p>
      </div>
    );
  }
  if (!match.score) return label ? <div className="shrink-0">{label}</div> : null;
  return (
    <div className="shrink-0 sm:text-right">
      {label}
      <p className="num mt-2 font-display text-[56px] leading-[0.85] font-700 tracking-[0.02em] sm:text-[72px]">
        {match.score[0]}
        <span className="text-bone-dim">–</span>
        {match.score[1]}
      </p>
    </div>
  );
}

function Hero({ match }: { match: MatchDetail }) {
  return (
    <header className="chamfer relative overflow-hidden bg-night-850" style={{ "--cut": "24px" } as CSSProperties}>
      {match.map.splash && <img src={match.map.splash} alt="" className="absolute inset-0 size-full object-cover opacity-55" />}
      <div className="absolute inset-0 bg-linear-to-r from-night-900/90 via-night-900/55 to-night-900/10" />
      <div className="absolute inset-0 bg-linear-to-t from-night-900/85 via-night-900/20 to-transparent" />
      <div className="relative flex min-h-[200px] flex-col justify-end gap-5 px-5 py-6 sm:min-h-[240px] sm:flex-row sm:items-end sm:justify-between sm:px-8 sm:py-7">
        <div className="min-w-0">
          <p className="text-[14px] text-bone-soft [text-shadow:0_1px_8px_rgb(7_12_17/0.9)]">
            {match.queue} · {formatDateTime(match.startedAt)}
            {match.lengthMs > 0 && ` · ${formatDuration(match.lengthMs)}`}
          </p>
          <h1 className="mt-2 font-display text-[44px] leading-[0.9] font-700 tracking-[0.01em] break-words uppercase sm:text-[64px]">{match.map.name}</h1>
        </div>
        <Outcome match={match} />
      </div>
    </header>
  );
}

type Half = { label: string; side: Side | null; first: number; rounds: RoundScore[] };

function halves(rounds: RoundScore[]): Half[] {
  const out: Half[] = [];
  rounds.forEach((round, i) => {
    const last = out.at(-1);
    if (last && (out.length === HALVES.length || round.side === null || round.side === last.side)) last.rounds.push(round);
    else out.push({ label: HALVES[out.length]!, side: out.length < 2 ? round.side : null, first: i + 1, rounds: [round] });
  });
  return out;
}

function whose(viewer: ScoreRow | null): string {
  if (!viewer) return "time 1";
  if (viewer.owner) return "seu time";
  return viewer.account ? `time de ${viewer.account.name}` : "time do jogador";
}

function RoundCell({ number, round, team }: { number: number; round: RoundScore; team: string }) {
  const won = round.winner === 0;
  const end = ENDS[round.end];
  const Icon = end.icon;
  return (
    <li
      title={`Round ${number}: ${won ? team : "adversários"} · ${end.label}`}
      className={`flex h-12 w-[25px] flex-col items-center justify-center gap-1.5 sm:w-[30px] ${won ? "bg-ok/14 text-ok" : "bg-night-800 text-bone-dim"}`}
    >
      <span className="num text-[11px] leading-none font-600" aria-hidden>
        {number}
      </span>
      <Icon className="size-3.5" aria-hidden />
      <span className="sr-only">
        Round {number}: {won ? team : "adversários"}, {end.label}
      </span>
    </li>
  );
}

function Rounds({ rounds, viewer }: { rounds: RoundScore[]; viewer: ScoreRow | null }) {
  const team = whose(viewer);
  const ends = [...new Set(rounds.map((r) => r.end))];
  return (
    <section aria-labelledby="rounds" className="mt-12">
      <SectionHeader title="Rounds" id="rounds" />
      <div className="chamfer bg-night-850 px-4 py-5 ring-1 ring-bone/8 ring-inset sm:px-6" style={{ "--cut": "14px" } as CSSProperties}>
        <div className="flex flex-wrap gap-x-8 gap-y-5">
          {halves(rounds).map((half) => (
            <div key={half.first}>
              <p className="mb-2 text-[12px] font-600 tracking-[0.1em] text-bone-dim uppercase">
                {half.label}
                {half.side && <span className="text-bone-soft"> · {SIDES[half.side]}</span>}
              </p>
              <ol className="flex gap-[3px] sm:gap-1">
                {half.rounds.map((round, i) => (
                  <RoundCell key={i} number={half.first + i} round={round} team={team} />
                ))}
              </ol>
            </div>
          ))}
        </div>
        <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-2 border-t border-bone/8 pt-4 text-[13px] text-bone-soft" aria-label="Legenda">
          <li className="flex items-center gap-2">
            <span className="size-3.5 bg-ok/14 ring-1 ring-ok/40 ring-inset" aria-hidden />
            Round do {team}
          </li>
          {ends.map((e) => {
            const Icon = ENDS[e].icon;
            return (
              <li key={e} className="flex items-center gap-1.5">
                <Icon className="size-3.5 text-bone-dim" aria-hidden />
                {ENDS[e].label}
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

function Tag({ children, strong, className = "" }: { children: ReactNode; strong?: boolean; className?: string }) {
  return (
    <span
      className={`shrink-0 px-1.5 py-0.5 text-[11px] leading-none font-600 tracking-[0.06em] uppercase ${strong ? "bg-bone text-night-950" : "bg-bone/8 text-bone-soft"} ${className}`}
    >
      {children}
    </span>
  );
}

function Name({ row }: { row: ScoreRow }) {
  const href = row.puuid && !row.viewer ? (row.owner ? "/perfil" : `/jogador/${row.puuid}`) : null;
  const style = `min-w-0 truncate text-[15px] font-600 ${row.account ? "text-bone" : "text-bone-soft"}`;
  const label = row.account ? (
    <>
      {row.account.name}
      <span className="hidden font-400 text-bone-dim sm:inline">#{row.account.tag}</span>
    </>
  ) : (
    (row.agent?.name ?? "Jogador")
  );
  if (!href) return <span className={style}>{label}</span>;
  return (
    <Link href={href} className={`${style} decoration-bone/40 underline-offset-4 hover:underline`}>
      {label}
    </Link>
  );
}

function PlayerRow({ row, position, rounds }: { row: ScoreRow; position: number | null; rounds: boolean }) {
  const rankText = row.rank?.name ?? (rounds ? "Sem rank" : null);
  const agentText = row.account ? row.agent?.name : null;
  const cell = "py-2.5 text-right num text-[14px] font-600 last:pr-3 sm:text-[15px] sm:last:pr-5";
  return (
    <tr className={`border-t border-bone/6 ${row.viewer ? "bg-bone/[0.06] [&>td:first-child]:shadow-[inset_3px_0_0_var(--color-bone)]" : ""}`}>
      {position !== null && <td className="num pl-3 text-[14px] font-600 text-bone-dim sm:pl-5 sm:text-[15px]">{position}</td>}
      <td className={`py-2.5 ${position === null ? "pl-3 sm:pl-5" : ""}`}>
        <span className="grid size-8 place-items-center bg-night-800 sm:size-10">
          {row.agent?.icon ? <img src={row.agent.icon} alt={row.agent.name} className="size-8 sm:size-10" loading="lazy" /> : <span className="text-[12px] text-bone-dim">?</span>}
        </span>
      </td>
      <td className="py-2.5 pr-2 pl-3">
        <div className="flex min-w-0 items-center gap-2">
          <Name row={row} />
          {row.party && (
            <span className="shrink-0 text-bone-dim" title="No mesmo grupo">
              <Users className="size-3.5" aria-hidden />
              <span className="sr-only">No mesmo grupo</span>
            </span>
          )}
          {row.owner && !row.viewer && <Tag className="hidden sm:inline">Você</Tag>}
          {row.mvp === "match" && (
            <Tag strong>
              MVP<span className="hidden sm:inline"> da partida</span>
            </Tag>
          )}
          {row.mvp === "team" && <Tag className="hidden sm:inline">MVP do time</Tag>}
        </div>
        {(rankText || agentText) && (
          <p className="mt-1 flex min-w-0 items-center gap-1.5 text-[13px] leading-tight text-bone-dim">
            {row.rank?.icon && <img src={row.rank.icon} alt="" className="size-4 shrink-0" loading="lazy" />}
            <span className="truncate">
              {rankText}
              {agentText && <span className={rankText ? "hidden sm:inline" : ""}>{rankText ? ` · ${agentText}` : agentText}</span>}
            </span>
          </p>
        )}
      </td>
      {rounds && <td className={cell}>{row.acs ?? "–"}</td>}
      <td className={cell}>
        {row.kills}
        <span className="text-bone-dim">/</span>
        {row.deaths}
        <span className="text-bone-dim">/</span>
        {row.assists}
      </td>
      {rounds && <td className={cell}>{row.adr ?? "–"}</td>}
      {rounds && <td className={cell}>{row.hs === null ? "–" : `${row.hs}%`}</td>}
    </tr>
  );
}

function TeamTable({ team, label, outcome, mode, index }: { team: TeamScore; label: string; outcome: keyof typeof RESULT | null; mode: MatchDetail["mode"]; index: number }) {
  const rounds = mode === "rounds";
  const solo = mode === "solo";
  const result = outcome ? RESULT[outcome] : null;
  const head = "py-2.5 text-right last:pr-3 sm:last:pr-5";
  return (
    <motion.section
      {...rise(index)}
      aria-label={label}
      className="chamfer overflow-hidden bg-night-850 ring-1 ring-bone/8 ring-inset"
      style={{ "--cut": "14px" } as CSSProperties}
    >
      {!solo && (
        <header className="flex items-center justify-between gap-4 px-4 pt-4 pb-2 sm:px-5">
          <h3 className="min-w-0 truncate font-display text-[22px] leading-none font-700 tracking-[0.02em] uppercase">{label}</h3>
          <p className="flex shrink-0 items-baseline gap-3">
            {result && <span className={`font-display text-[15px] font-700 tracking-[0.06em] uppercase ${result.text}`}>{result.label}</span>}
            {team.score !== null && <span className="num font-display text-[28px] leading-none font-700">{team.score}</span>}
          </p>
        </header>
      )}
      <table className="w-full table-fixed border-collapse">
        <thead>
          <tr className="text-[12px] font-600 tracking-[0.1em] text-bone-dim uppercase">
            {solo && <th className="w-9 py-2.5 pl-3 text-left sm:w-12 sm:pl-5">#</th>}
            <th className={solo ? "w-8 sm:w-10" : "w-[44px] pl-3 sm:w-[60px] sm:pl-5"}>
              <span className="sr-only">Agente</span>
            </th>
            <th className="py-2.5 pl-3 text-left">Jogador</th>
            {rounds && <th className={`w-[36px] sm:w-[64px] ${head}`}>ACS</th>}
            <th className={`w-[68px] sm:w-[104px] ${head}`}>K/D/A</th>
            {rounds && <th className={`w-[36px] sm:w-[64px] ${head}`}>ADR</th>}
            {rounds && <th className={`w-[46px] sm:w-[84px] ${head}`}>HS</th>}
          </tr>
        </thead>
        <tbody>
          {team.players.map((row, i) => (
            <PlayerRow key={row.key} row={row} position={solo ? i + 1 : null} rounds={rounds} />
          ))}
        </tbody>
      </table>
    </motion.section>
  );
}

function teamLabel(team: TeamScore, index: number, viewer: ScoreRow | null): string {
  if (!viewer) return `Time ${index + 1}`;
  if (!team.mine) return "Adversários";
  if (viewer.owner) return "Seu time";
  return viewer.account ? `Time de ${viewer.account.name}` : "Time do jogador";
}

function Board({ match, viewer }: { match: MatchDetail; viewer: ScoreRow | null }) {
  const draw = match.teams.every((t) => t.won === false);
  return (
    <section aria-labelledby="placar" className="mt-12">
      <SectionHeader title={match.mode === "solo" ? "Classificação" : "Placar"} id="placar" />
      <div className={`grid items-start gap-5 ${match.teams.length > 1 ? "xl:grid-cols-2" : ""}`}>
        {match.teams.map((team, i) => (
          <TeamTable
            key={i}
            index={i}
            team={team}
            mode={match.mode}
            label={teamLabel(team, i, viewer)}
            outcome={team.won === null ? null : team.won ? "win" : draw ? "draw" : "loss"}
          />
        ))}
      </div>
      <p className="mt-4 flex max-w-[72ch] gap-2 text-[13px] leading-snug text-bone-dim">
        <EyeOff className="mt-px size-3.5 shrink-0" aria-hidden />
        Os nomes aparecem só pra você, pra quem estava no grupo e pros seus amigos. O resto aparece pelo agente, como no jogo.
      </p>
    </section>
  );
}

function MatchSkeleton() {
  return (
    <div aria-busy="true" aria-label="Carregando partida">
      <Skeleton className="chamfer h-[200px] sm:h-[240px]" />
      <Skeleton className="chamfer mt-12 h-[150px]" />
      <div className="mt-12 grid gap-5 xl:grid-cols-2">
        <Skeleton className="chamfer h-[400px]" />
        <Skeleton className="chamfer h-[400px]" />
      </div>
    </div>
  );
}

export function MatchPage({ id, puuid }: { id: string; puuid?: string }) {
  const { data, error, loading, reload } = useApi<MatchDetail | Disconnected>(matchApi(id, puuid), 10 * 60_000);
  const viewer = data?.connected ? (data.teams.flatMap((t) => t.players).find((p) => p.viewer) ?? null) : null;
  return (
    <div>
      <BackLink href={puuid ? `/jogador/${puuid}` : "/perfil"} />
      {loading ? (
        <MatchSkeleton />
      ) : error ? (
        <ErrorPanel message={error.message} onRetry={reload} />
      ) : !data ? null : !data.connected ? (
        <RiotDisconnected state={data} />
      ) : (
        <div className="animate-enter">
          <Hero match={data} />
          {data.rounds && data.rounds.length > 0 && <Rounds rounds={data.rounds} viewer={viewer} />}
          <Board match={data} viewer={viewer} />
        </div>
      )}
    </div>
  );
}
