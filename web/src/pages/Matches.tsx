import { ArrowUpRight, ChevronRight, CircleCheck, EyeOff, LoaderCircle, ShieldAlert, ShieldQuestion, Swords, TriangleAlert, X } from "lucide-react";
import { motion } from "motion/react";
import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from "react";
import { RankPlate } from "../components/Player";
import { ErrorPanel, PageTitle, Skeleton } from "../components/ui";
import { type GameResult, inPregame, type LiveMatch, type MatchReport, type PlayerReport, type Scout, type ScoutGame, useApi, usePolling } from "../lib/api";
import { formatPercent, formatRatio, timeAgo } from "../lib/format";
import { Link } from "../lib/router";

type Target = { puuid: string; name: string };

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

const SAMPLE_GAMES: GameResult[] = [
  { result: "win", rr: 19, kills: 22, deaths: 15, assists: 4 },
  { result: "win", rr: 17, kills: 18, deaths: 12, assists: 9 },
  { result: "loss", rr: -15, kills: 11, deaths: 17, assists: 5 },
];

const FAST_POLL_MS = 3_000;
const SLOW_POLL_MS = 10_000;

function LiveTag({ state }: { state: string }) {
  return (
    <span className="inline-flex h-6 items-center gap-1.5 bg-red px-2 text-[12px] font-700 tracking-[0.1em] text-night-950 uppercase">
      <span className="size-1.5 bg-night-950 motion-safe:animate-pulse" aria-hidden />
      {state === "INGAME" ? "Em jogo" : "Agora"}
    </span>
  );
}

function LivePanel({ live }: { live: LiveMatch }) {
  const ingame = live.state === "INGAME";
  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
      aria-live="polite"
      className="chamfer relative overflow-hidden bg-night-850 px-5 py-6 ring-1 ring-red/30 ring-inset sm:px-6"
      style={{ "--cut": "20px" } as CSSProperties}
    >
      <div className="pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-linear-to-r from-red/12 to-transparent motion-safe:animate-pulse" aria-hidden />
      <div className="relative flex items-start gap-4">
        {live.error ? (
          <TriangleAlert className="mt-1 size-6 shrink-0 text-[#f5b544]" aria-hidden />
        ) : (
          <LoaderCircle className="mt-1 size-6 shrink-0 animate-spin text-red" aria-hidden />
        )}
        <div className="min-w-0">
          <p className="text-[13px] font-600 tracking-[0.1em] text-bone-dim uppercase">
            {ingame ? "Partida carregando" : "Seleção de agentes"} · {live.account}
          </p>
          <h2 className="mt-1 font-display text-[28px] leading-tight font-700 uppercase">{live.error ? "Não deu pra analisar" : ingame ? "Analisando os dois times" : "Analisando os aliados"}</h2>
          <p className="mt-1 text-[15px] text-bone-soft">{live.error ?? `Elo e histórico recente de ${ingame ? "aliados e inimigos" : "cada um"}. Fica pronto em alguns segundos.`}</p>
        </div>
      </div>
    </motion.section>
  );
}

const RESULTS: Record<GameResult["result"], { label: string; short: string; color: string }> = {
  win: { label: "Vitória", short: "V", color: "#3fd08f" },
  loss: { label: "Derrota", short: "D", color: "#ff4655" },
  draw: { label: "Empate", short: "E", color: "#959891" },
};

const trackerUrl = (name: string) => `https://tracker.gg/valorant/profile/riot/${encodeURIComponent(name)}/overview`;

function LastGames({ games, count: showCount = true }: { games: GameResult[]; count?: boolean }) {
  const count = (r: GameResult["result"]) => games.filter((g) => g.result === r).length;
  const draws = count("draw");
  return (
    <div className="flex items-center gap-2.5">
      <ol className="flex gap-[3px]" aria-label={`Últimas ${games.length} competitivas, da mais recente pra mais antiga`}>
        {games.map((g, i) => {
          const r = RESULTS[g.result];
          const detail = `${r.label}${g.rr !== null && g.rr !== 0 ? ` · ${g.rr > 0 ? "+" : ""}${g.rr} RR` : ""} · ${g.kills}/${g.deaths}/${g.assists}`;
          return (
            <li key={i} title={detail} className="grid size-[18px] place-items-center text-[11px] leading-none font-700 text-night-950" style={{ background: r.color }}>
              <span aria-hidden>{r.short}</span>
              <span className="sr-only">{detail}</span>
            </li>
          );
        })}
      </ol>
      {showCount && (
        <span className="num text-[13px] whitespace-nowrap text-bone-soft">
          {count("win")}V {count("loss")}D{draws ? ` ${draws}E` : ""}
        </span>
      )}
    </div>
  );
}

function GameRow({ game }: { game: ScoutGame }) {
  const r = RESULTS[game.result];
  return (
    <li className="relative grid grid-cols-[40px_minmax(0,1fr)_auto] items-center gap-x-3 py-2.5 pr-4 pl-4">
      <span aria-hidden className="absolute inset-y-0 left-0 w-[3px]" style={{ background: r.color }} />
      <span className="grid size-10 place-items-center bg-night-800">{game.agent?.icon && <img src={game.agent.icon} alt={game.agent.name} className="size-10" loading="lazy" />}</span>
      <div className="min-w-0">
        <p className="truncate font-display text-[18px] leading-tight font-700 tracking-[0.02em] uppercase">{game.map.name}</p>
        <p className="num text-[13px] text-bone-dim">
          {timeAgo(game.startedAt)} · <span className="whitespace-nowrap">{game.kills}/{game.deaths}/{game.assists}</span>
          {game.acs !== null && <span className="hidden sm:inline"> · ACS {game.acs}</span>}
        </p>
      </div>
      <div className="text-right">
        <p className="font-display text-[15px] leading-tight font-700 tracking-[0.06em] whitespace-nowrap uppercase" style={{ color: r.color }}>
          {r.label}
          {game.scoreline && (
            <span className="num ml-1.5 text-bone">
              {game.scoreline[0]}
              <span className="text-bone-dim">–</span>
              {game.scoreline[1]}
            </span>
          )}
        </p>
        {game.rr !== null && (
          <p className="num text-[13px] text-bone-soft">
            {game.rr > 0 ? "+" : ""}
            {game.rr} RR
          </p>
        )}
      </div>
    </li>
  );
}

function RecentGames({ games }: { games: ScoutGame[] | null }) {
  if (!games) return <p className="border border-dashed border-bone/12 px-4 py-5 text-[15px] text-bone-soft">A Riot não devolveu o histórico agora. Tente de novo em instantes.</p>;
  if (!games.length) return <p className="border border-dashed border-bone/12 px-4 py-5 text-[15px] text-bone-soft">Nenhuma competitiva recente.</p>;
  const wins = games.filter((g) => g.result === "win").length;
  const kills = games.reduce((n, g) => n + g.kills, 0);
  const deaths = games.reduce((n, g) => n + g.deaths, 0);
  return (
    <>
      <div className="mb-3 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="flex items-end gap-3">
          <p className="num font-display text-[44px] leading-[0.85] font-700">
            <span style={{ color: RESULTS.win.color }}>{wins}</span>
            <span className="text-[26px] text-bone-dim">/{games.length}</span>
          </p>
          <p className="pb-0.5 text-[13px] leading-tight font-600 tracking-[0.1em] text-bone-dim uppercase">
            vitórias nas
            <br />
            últimas {games.length}
          </p>
        </div>
        <div className="flex items-center gap-4">
          <LastGames games={games} count={false} />
          <p className="num text-[13px] whitespace-nowrap text-bone-soft">K/D {formatRatio(deaths ? kills / deaths : kills)}</p>
        </div>
      </div>
      <ol className="divide-y divide-bone/6 bg-night-900/60 ring-1 ring-bone/6 ring-inset">
        {games.map((g) => (
          <GameRow key={g.id} game={g} />
        ))}
      </ol>
    </>
  );
}

function ScoutBody({ target, onClose }: { target: Target; onClose: () => void }) {
  const { data, error, loading, reload } = useApi<Scout>(`/api/matches/players/${target.puuid}`, 2 * 60_000);
  const [game, tag] = data?.account ? [data.account.name, data.account.tag] : target.name.split("#");
  const name = data?.account ? `${data.account.name}#${data.account.tag}` : target.name;
  return (
    <>
      <header className="relative overflow-hidden px-5 pt-5 pb-6 sm:px-6">
        {data?.card?.wide && <img src={data.card.wide} alt="" className="absolute inset-y-0 right-0 h-full w-full object-cover object-right opacity-70 [mask-image:linear-gradient(to_left,black_25%,transparent_85%)] sm:w-3/4" />}
        <div className="absolute inset-0 bg-linear-to-r from-night-850 via-night-850/75 to-night-850/10" />
        <div className="relative flex items-start justify-between gap-4">
          <div className="min-w-0 pt-1">
            <h2 id="jogador-titulo" className="font-display text-[34px] leading-[0.95] font-700 tracking-[0.01em] break-words uppercase sm:text-[40px]">
              {game}
              {tag && <span className="text-bone/55">#{tag}</span>}
            </h2>
            <p className="num mt-2 min-h-5 text-[14px] text-bone-soft">{data?.level ? `Nível ${data.level}` : ""}</p>
          </div>
          <button type="button" onClick={onClose} className="grid size-10 shrink-0 place-items-center rounded-sm text-bone-dim transition-colors hover:bg-bone/6 hover:text-bone" aria-label="Fechar">
            <X className="size-5" aria-hidden />
          </button>
        </div>
      </header>
      <div className="px-5 pb-6 sm:px-6">
        {loading ? (
          <div className="flex flex-col gap-5" aria-busy="true" aria-label="Carregando jogador">
            <div className="grid gap-5 sm:grid-cols-2">
              <Skeleton className="h-20" />
              <Skeleton className="h-20" />
            </div>
            <Skeleton className="h-12 w-60" />
            <Skeleton className="h-[300px]" />
          </div>
        ) : error ? (
          <ErrorPanel message={error.message} onRetry={reload} />
        ) : (
          data && (
            <>
              <div className="grid gap-5 sm:grid-cols-2">
                <RankPlate label="Rank atual" rank={data.rank} />
                <RankPlate label="Pico da carreira" peak={data.peak} />
              </div>
              {data.act && data.act.games > 0 && (
                <p className="num mt-4 text-[14px] text-bone-soft">
                  {data.act.label}: {data.act.games} {data.act.games === 1 ? "partida" : "partidas"}, {formatPercent(data.act.wins / data.act.games)} de vitórias
                </p>
              )}
              <section aria-labelledby="jogador-ultimas" className="mt-7">
                <h3 id="jogador-ultimas" className="mb-3 text-[13px] font-600 tracking-[0.1em] text-bone-dim uppercase">
                  Últimas competitivas
                </h3>
                <RecentGames games={data.games} />
              </section>
            </>
          )
        )}
        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href={`/jogador/${target.puuid}`}
            onClick={onClose}
            className="chamfer-sm inline-flex h-10 items-center gap-2 bg-night-700/70 px-4 font-display text-[15px] font-600 tracking-[0.06em] text-bone uppercase ring-1 ring-bone/12 transition-colors ring-inset hover:bg-night-600"
          >
            Perfil completo
            <ChevronRight className="size-4" aria-hidden />
          </Link>
          <a
            href={trackerUrl(name)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-10 items-center gap-2 rounded-sm px-3 font-display text-[15px] font-600 tracking-[0.06em] text-bone-soft uppercase transition-colors hover:bg-bone/6 hover:text-bone"
          >
            tracker.gg
            <ArrowUpRight className="size-4" aria-hidden />
            <span className="sr-only">(nova aba)</span>
          </a>
        </div>
      </div>
    </>
  );
}

function PlayerDialog({ target, onClose }: { target: Target | null; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (target && !el.open) el.showModal();
    if (!target && el.open) el.close();
  }, [target]);
  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      aria-labelledby="jogador-titulo"
      className="chamfer m-auto max-h-[calc(100dvh-32px)] w-[min(680px,calc(100vw-32px))] overflow-y-auto overscroll-contain bg-night-850 p-0 text-bone ring-1 ring-bone/10 ring-inset backdrop:bg-night-950/70 backdrop:backdrop-blur-sm open:animate-enter"
      style={{ "--cut": "20px" } as CSSProperties}
    >
      {target && <ScoutBody key={target.puuid} target={target} onClose={onClose} />}
    </dialog>
  );
}

function TrackerLink({ name }: { name: string }) {
  return (
    <a
      href={trackerUrl(name)}
      target="_blank"
      rel="noopener noreferrer"
      title="Ver no tracker.gg"
      aria-label={`Abrir ${name} no tracker.gg (nova aba)`}
      className="grid size-7 shrink-0 place-items-center text-bone-dim ring-1 ring-bone/12 transition-colors ring-inset hover:bg-bone/8 hover:text-bone focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red"
    >
      <ArrowUpRight className="size-4" aria-hidden />
    </a>
  );
}

function PlayerRow({ player, onOpen }: { player: PlayerReport; onOpen: (target: Target) => void }) {
  const level = levelOf(player);
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2.5 px-5 py-3.5 lg:flex lg:gap-5 lg:px-6">
      <div className="order-2 flex items-center gap-2 lg:order-last">
        <Marker level={level} className="lg:w-[116px]" />
        {player.hidden ? <span className="size-7 shrink-0" aria-hidden /> : <TrackerLink name={player.name} />}
      </div>
      {player.hidden ? (
        <span className="order-1 flex items-center gap-3 text-[15px] text-bone-dim lg:order-none lg:flex-1">
          <span className="size-8 shrink-0" aria-hidden />
          Jogador oculto · modo anônimo, sem análise
        </span>
      ) : (
        <>
          <div className="order-1 flex min-w-0 items-center gap-3 lg:order-none lg:w-[290px] lg:shrink-0">
            {player.tierIcon ? <img src={player.tierIcon} alt="" className="size-8 shrink-0" /> : <span className="size-8 shrink-0" />}
            <div className="min-w-0">
              {player.puuid ? (
                <button
                  type="button"
                  onClick={() => onOpen({ puuid: player.puuid!, name: player.name })}
                  aria-haspopup="dialog"
                  title="Ver últimas partidas e pico"
                  className="block max-w-full truncate text-left text-[15px] font-600 underline decoration-bone/30 underline-offset-4 transition-colors hover:text-white hover:decoration-bone focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red"
                >
                  {player.name}
                </button>
              ) : (
                <p className="truncate text-[15px] font-600">{player.name}</p>
              )}
              <p className="num text-[13px] text-bone-dim">
                {player.tier}
                {player.rr !== null && ` · ${player.rr} RR`}
                {!player.last && player.wins + player.losses > 0 && ` · ${player.wins}V/${player.losses}D`}
              </p>
              {player.peak && (
                <p className="mt-0.5 flex items-center gap-1.5 text-[13px] text-bone-dim" title={player.peak.act ? `Pico em ${player.peak.act}` : "Maior elo que já pegou"}>
                  {player.peak.icon && <img src={player.peak.icon} alt="" className="size-4 shrink-0" />}
                  <span className="truncate">
                    Pico <span className="text-bone-soft">{player.peak.name}</span>
                  </span>
                </p>
              )}
            </div>
          </div>
          {player.last?.length ? (
            <div className="order-3 col-span-2 lg:order-none lg:w-[160px] lg:shrink-0">
              <LastGames games={player.last} />
            </div>
          ) : (
            <span className="hidden lg:block lg:w-[160px] lg:shrink-0" aria-hidden />
          )}
          <p className="order-4 col-span-2 flex-1 text-[14px] leading-snug text-bone-soft lg:order-none">
            {player.error ?? (player.flags.length ? player.flags.map((f) => f.text).join(" · ") : "Estável")}
          </p>
        </>
      )}
    </li>
  );
}

function TeamLabel({ id, children }: { id: string; children: ReactNode }) {
  return (
    <h3 id={id} className="border-y border-bone/6 bg-night-900/50 px-5 py-2.5 text-[13px] font-600 tracking-[0.1em] text-bone-dim uppercase sm:px-6">
      {children}
    </h3>
  );
}

function EnemyPending({ now, error }: { now: string; error: string | null }) {
  const [Icon, text] =
    now === "PREGAME"
      ? [Swords, "Aparece aqui quando a partida carregar."]
      : error
        ? [TriangleAlert, `Não deu pra analisar o time inimigo: ${error}`]
        : [LoaderCircle, "Analisando o time inimigo. Fica pronto em alguns segundos."];
  return (
    <p className="flex items-center gap-3 px-5 py-4 text-[15px] text-bone-soft sm:px-6" aria-live="polite">
      <Icon className={`size-5 shrink-0 ${Icon === LoaderCircle ? "animate-spin text-red" : Icon === TriangleAlert ? "text-[#f5b544]" : "text-bone-dim"}`} aria-hidden />
      {text}
    </p>
  );
}

function MatchCard({ match, now, error, onOpen }: { match: MatchReport; now: string | null; error: string | null; onOpen: (target: Target) => void }) {
  const enemies = match.enemies?.length ? match.enemies : null;
  const split = !!enemies || !!now;
  return (
    <motion.article
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
      className="chamfer overflow-hidden bg-night-850 ring-1 ring-bone/8 ring-inset"
      style={{ "--cut": "20px" } as CSSProperties}
    >
      <header className="relative flex min-h-[112px] flex-col items-start justify-end gap-3 overflow-hidden px-5 py-4 sm:flex-row sm:items-end sm:justify-between sm:px-6">
        {match.mapImage && <img src={match.mapImage} alt="" className="absolute inset-0 size-full object-cover opacity-60" />}
        <div className="absolute inset-0 bg-linear-to-r from-night-850 via-night-850/70 to-night-850/20" />
        <div className="relative">
          {now && (
            <div className="mb-2">
              <LiveTag state={now} />
            </div>
          )}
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
      <section aria-labelledby={split ? `${match.matchId}-allies` : undefined}>
        {split && <TeamLabel id={`${match.matchId}-allies`}>Seu time</TeamLabel>}
        <ul className="divide-y divide-bone/6">
          {match.players.map((p, i) => (
            <PlayerRow key={i} player={p} onOpen={onOpen} />
          ))}
        </ul>
      </section>
      {split && (
        <section aria-labelledby={`${match.matchId}-enemies`}>
          <TeamLabel id={`${match.matchId}-enemies`}>Time inimigo</TeamLabel>
          {enemies ? (
            <ul className="divide-y divide-bone/6">
              {enemies.map((p, i) => (
                <PlayerRow key={i} player={p} onOpen={onOpen} />
              ))}
            </ul>
          ) : (
            now && <EnemyPending now={now} error={error} />
          )}
        </section>
      )}
    </motion.article>
  );
}

export function MatchesPage() {
  const { data, error, loading, reload } = useApi<{ owner: boolean; match: MatchReport | null; live: LiveMatch | null }>("/api/matches", 30_000);
  const [target, setTarget] = useState<Target | null>(null);
  const live = data?.live ?? null;
  const match = data?.match ?? null;
  usePolling(reload, inPregame(live) ? FAST_POLL_MS : SLOW_POLL_MS, !!data?.owner);
  const pending = live && inPregame(live) && (!match || match.matchId !== live.matchId) ? live : null;
  const now = match && live && live.matchId === match.matchId && (live.state === "PREGAME" || live.state === "INGAME") ? live.state : null;

  return (
    <div>
      <PageTitle title="Partidas">
        <p className="max-w-[52ch] text-[15px] leading-relaxed text-bone">
          Na seleção de agentes, o VALBOT olha o histórico de cada aliado e marca quem merece atenção. Quando a partida carrega, entra o time inimigo. Fica só a partida atual: a próxima substitui. A decisão de jogar é sua.
        </p>
      </PageTitle>

      {loading ? (
        <Skeleton className="chamfer h-[420px]" />
      ) : error ? (
        <ErrorPanel message={error.message} onRetry={reload} />
      ) : data && !data.owner ? (
        <div className="border border-dashed border-bone/12 px-6 py-8">
          <h2 className="font-display text-[24px] leading-tight font-700 uppercase">Análise de pré-jogo é do dono do bot</h2>
          <p className="mt-2 max-w-[60ch] text-[15px] leading-relaxed text-bone-soft">
            Ela roda nas contas do dono do VALBOT. Seu histórico de partidas, com placar e line up, está no{" "}
            <Link href="/perfil" className="text-bone underline decoration-bone/30 underline-offset-4 transition-colors hover:decoration-bone">
              seu perfil
            </Link>
            .
          </p>
        </div>
      ) : pending ? (
        <LivePanel live={pending} />
      ) : match ? (
        <MatchCard key={match.matchId} match={match} now={now} error={now ? (live?.error ?? null) : null} onOpen={setTarget} />
      ) : (
        <div className="border border-dashed border-bone/12 px-6 py-8">
          <h2 className="font-display text-[24px] leading-tight font-700 uppercase">Nenhuma partida analisada ainda</h2>
          <p className="mt-2 max-w-[60ch] text-[15px] leading-relaxed text-bone-soft">
            Quando você entrar na seleção de agentes, a análise aparece aqui sozinha, em alguns segundos, e o time inimigo entra quando a partida carrega. Pelo chat também dá: “analisa minha partida”.
          </p>
        </div>
      )}

      <PlayerDialog target={target} onClose={() => setTarget(null)} />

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
          <div className="flex items-start gap-3">
            <dt className="flex h-7 w-[116px] shrink-0 items-center">
              <LastGames games={SAMPLE_GAMES} />
            </dt>
            <dd className="pt-1 text-[14px] leading-snug text-bone-soft">últimas 5 competitivas, a mais recente primeiro. Passe o mouse pra ver RR e K/D/A</dd>
          </div>
          <div className="flex items-start gap-3">
            <dt className="flex h-7 w-[116px] shrink-0 items-center">
              <span className="grid size-7 place-items-center text-bone-dim ring-1 ring-bone/12 ring-inset">
                <ArrowUpRight className="size-4" aria-hidden />
                <span className="sr-only">Botão com seta</span>
              </span>
            </dt>
            <dd className="pt-1 text-[14px] leading-snug text-bone-soft">abre o perfil do jogador no tracker.gg, numa aba nova</dd>
          </div>
          <div className="flex items-start gap-3">
            <dt className="flex h-7 w-[116px] shrink-0 items-center">
              <span className="truncate text-[15px] font-600 underline decoration-bone/30 underline-offset-4">Nome#TAG</span>
            </dt>
            <dd className="pt-1 text-[14px] leading-snug text-bone-soft">clique no nome pra ver as últimas competitivas com mapa, placar e RR, o rank e o pico da carreira</dd>
          </div>
        </dl>
      </section>
    </div>
  );
}
