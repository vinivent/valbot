import { ChevronRight } from "lucide-react";
import { motion } from "motion/react";
import type { CSSProperties, ReactNode } from "react";
import { type Accolade, type Arsenal, type MasteryEntry, matchApi, type PlayerMatch, type Profile, prefetch, type WeaponEntry } from "../lib/api";
import { formatNumber, formatPercent, formatRatio, plural, timeAgo } from "../lib/format";
import { Link } from "../lib/router";
import { RankPlate } from "./Player";
import { InfoTip, SectionHeader } from "./ui";

export const RESULT = {
  win: { label: "Vitória", text: "text-ok", stripe: "bg-ok" },
  loss: { label: "Derrota", text: "text-bone-soft", stripe: "bg-bone/25" },
  draw: { label: "Empate", text: "text-bone-dim", stripe: "bg-bone/10" },
} as const;

const rise = (index: number) => ({
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.5, delay: index * 0.05, ease: [0.16, 1, 0.3, 1] as const },
});

function Hero({ profile, actions }: { profile: Profile; actions?: ReactNode }) {
  return (
    <motion.section
      aria-label="Perfil"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.6 }}
      className="chamfer relative overflow-hidden bg-night-850 ring-1 ring-bone/8 ring-inset"
      style={{ "--cut": "28px" } as CSSProperties}
    >
      {profile.card?.wide && (
        <img
          src={profile.card.wide}
          alt=""
          className="absolute inset-y-0 right-0 h-full w-full object-cover object-right opacity-75 [mask-image:linear-gradient(to_left,black_20%,transparent_70%)] sm:w-2/3"
        />
      )}
      <div className="absolute inset-0 bg-linear-to-r from-night-900/80 via-night-900/30 to-transparent" />
      <div className="absolute inset-0 bg-linear-to-t from-night-900/55 to-transparent" />
      <div className="relative flex flex-col gap-8 px-5 py-6 sm:px-8 sm:py-8 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <h1 className="font-display text-[44px] leading-[0.9] font-700 tracking-[0.01em] break-words uppercase sm:text-[64px]">
            {profile.account ? (
              <>
                {profile.account.name}
                <span className="text-bone/55">#{profile.account.tag}</span>
              </>
            ) : (
              "Jogador"
            )}
          </h1>
          <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[15px] text-bone-soft">
            {profile.level !== null && (
              <span>
                Nível <span className="num font-600 text-bone">{formatNumber(profile.level)}</span>
              </span>
            )}
            {profile.title && <span>{profile.title}</span>}
          </p>
          {actions && <div className="mt-5 flex flex-wrap gap-3">{actions}</div>}
        </div>
        <div className="grid gap-6 sm:grid-cols-2 lg:min-w-[560px] lg:gap-8">
          <RankPlate label="Rank atual" rank={profile.rank} />
          <RankPlate label="Pico da carreira" peak={profile.peak} />
        </div>
      </div>
    </motion.section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-[13px] font-600 tracking-[0.1em] text-bone-dim uppercase">{label}</dt>
      <dd className="num mt-1 font-display text-[30px] leading-none font-600 tracking-[0.02em]">{value}</dd>
    </div>
  );
}

function StatGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="px-5 py-5 sm:px-6">
      <h3 className="mb-4 truncate text-[14px] font-500 text-bone-soft">{title}</h3>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3 xl:flex xl:gap-8">{children}</dl>
    </div>
  );
}

function Career({ career }: { career: Profile["career"] }) {
  const { competitive, act, recent } = career;
  if (!competitive && !act && !recent) return null;
  return (
    <section aria-labelledby="carreira" className="mt-12">
      <SectionHeader title="Resumo da carreira" id="carreira" />
      <div
        className="chamfer grid divide-y divide-bone/8 bg-night-850 ring-1 ring-bone/8 ring-inset xl:grid-cols-[auto_auto_minmax(0,1fr)] xl:divide-x xl:divide-y-0"
        style={{ "--cut": "14px" } as CSSProperties}
      >
        {competitive && (
          <StatGroup title="Competitivo, todos os atos">
            <Stat label="Partidas" value={formatNumber(competitive.games)} />
            <Stat label="Vitórias" value={competitive.games ? formatPercent(competitive.wins / competitive.games) : "–"} />
          </StatGroup>
        )}
        {act && (
          <StatGroup title={act.label}>
            <Stat label="Partidas" value={formatNumber(act.games)} />
            <Stat label="Vitórias" value={act.games ? formatPercent(act.wins / act.games) : "–"} />
          </StatGroup>
        )}
        {recent && (
          <StatGroup title={`Últimas ${plural(recent.matches, "partida", "partidas")} com rounds`}>
            <Stat label="K/D" value={formatRatio(recent.kd)} />
            <Stat label="ACS" value={formatNumber(Math.round(recent.acs))} />
            <Stat label="ADR" value={formatNumber(Math.round(recent.adr))} />
            <Stat label="HS" value={recent.hs === null ? "–" : formatPercent(recent.hs)} />
            <Stat label="Vitórias" value={formatPercent(recent.winRate)} />
          </StatGroup>
        )}
      </div>
    </section>
  );
}

function MatchRow({ match, index, href, api }: { match: PlayerMatch; index: number; href: string; api: string }) {
  const result = RESULT[match.result];
  const extra = match.accolades.length - 2;
  const warm = () => prefetch(api);
  return (
    <motion.li {...rise(index)} className="group relative isolate overflow-hidden transition-colors duration-150 hover:bg-night-800 has-[:focus-visible]:bg-night-800">
      {match.map.image && (
        <img
          src={match.map.image}
          alt=""
          loading="lazy"
          className="absolute inset-y-0 right-0 -z-10 h-full w-3/5 object-cover opacity-25 [mask-image:linear-gradient(to_left,black,transparent)]"
        />
      )}
      <span aria-hidden className={`absolute inset-y-0 left-0 w-[3px] ${result.stripe}`} />
      <ChevronRight
        className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-bone-dim transition-transform duration-300 ease-out-expo group-hover:translate-x-0.5 sm:right-4"
        aria-hidden
      />
      <Link
        href={href}
        onMouseEnter={warm}
        onFocus={warm}
        className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-3 py-3.5 pr-10 pl-5 focus-visible:outline-offset-[-2px] sm:pr-12 lg:grid-cols-[auto_minmax(0,1fr)_88px_104px_repeat(3,64px)_minmax(0,1fr)]"
      >
        <span className="grid size-11 place-items-center bg-night-800">
          {match.agent?.icon ? <img src={match.agent.icon} alt={match.agent.name} className="size-11" loading="lazy" /> : <span className="text-[12px] text-bone-dim">?</span>}
        </span>
        <div className="min-w-0">
          <p className="truncate font-display text-[20px] leading-tight font-700 tracking-[0.02em] uppercase">{match.map.name}</p>
          <p className="truncate text-[13px] text-bone-dim">
            {match.queue} · {timeAgo(match.startedAt)}
          </p>
        </div>
        <div className="text-right lg:text-left">
          <p className={`font-display text-[15px] leading-tight font-700 tracking-[0.06em] uppercase ${result.text}`}>{result.label}</p>
          {match.scoreline && (
            <p className="num font-display text-[20px] leading-tight font-600">
              {match.scoreline[0]}
              <span className="text-bone-dim">–</span>
              {match.scoreline[1]}
            </p>
          )}
        </div>
        <dl className="col-span-3 grid grid-cols-4 gap-3 lg:contents">
          <div>
            <dt className="text-[12px] font-600 tracking-[0.1em] text-bone-dim uppercase">K/D/A</dt>
            <dd className="num text-[15px] font-600">
              {match.kills}/{match.deaths}/{match.assists}
            </dd>
          </div>
          <div>
            <dt className="text-[12px] font-600 tracking-[0.1em] text-bone-dim uppercase">ACS</dt>
            <dd className="num text-[15px] font-600">{match.acs ?? "–"}</dd>
          </div>
          <div>
            <dt className="text-[12px] font-600 tracking-[0.1em] text-bone-dim uppercase">ADR</dt>
            <dd className="num text-[15px] font-600">{match.adr ?? "–"}</dd>
          </div>
          <div>
            <dt className="text-[12px] font-600 tracking-[0.1em] text-bone-dim uppercase">HS</dt>
            <dd className="num text-[15px] font-600">{match.hs === null ? "–" : `${match.hs}%`}</dd>
          </div>
        </dl>
        {match.accolades.length > 0 && (
          <ul className="col-span-3 flex flex-wrap gap-1.5 lg:col-span-1 lg:justify-end" aria-label="Accolades da partida">
            {match.accolades.slice(0, 2).map((a) => (
              <li key={a} className="bg-bone/8 px-2 py-1 text-[12px] font-600 tracking-[0.06em] text-bone-soft uppercase">
                {a}
              </li>
            ))}
            {extra > 0 && (
              <li className="px-1.5 py-1 text-[12px] font-600 text-bone-dim" title={match.accolades.slice(2).join(", ")}>
                +{extra}
              </li>
            )}
          </ul>
        )}
      </Link>
    </motion.li>
  );
}

function Unavailable({ children }: { children: ReactNode }) {
  return <p className="border border-dashed border-bone/12 px-5 py-6 text-[15px] text-bone-soft">{children}</p>;
}

function Matches({ matches, profile }: { matches: PlayerMatch[] | null; profile: Profile }) {
  const base = profile.self ? "/perfil" : `/jogador/${profile.puuid}`;
  const player = profile.self ? undefined : profile.puuid;
  return (
    <section aria-labelledby="partidas-recentes">
      <SectionHeader title="Últimas partidas" id="partidas-recentes" />
      {!matches ? (
        <Unavailable>A Riot não devolveu o histórico agora. Tente de novo em instantes.</Unavailable>
      ) : !matches.length ? (
        <Unavailable>Nenhuma partida recente.</Unavailable>
      ) : (
        <ol className="chamfer divide-y divide-bone/6 bg-night-850 ring-1 ring-bone/8 ring-inset" style={{ "--cut": "14px" } as CSSProperties}>
          {matches.map((m, i) => (
            <MatchRow key={m.id} match={m} index={i} href={`${base}/partida/${m.id}`} api={matchApi(m.id, player)} />
          ))}
        </ol>
      )}
    </section>
  );
}

function Figure({ label, value, title }: { label: string; value: string; title?: string }) {
  return (
    <div className="min-w-[44px]">
      <dt className="text-[12px] font-600 tracking-[0.1em] text-bone-dim uppercase" title={title}>
        {label}
      </dt>
      <dd className="num font-display text-[24px] leading-none font-600">{value}</dd>
    </div>
  );
}

function Mastery({ mastery }: { mastery: MasteryEntry[] | null }) {
  return (
    <section aria-labelledby="maestria">
      <SectionHeader title="Maestria de agente" id="maestria" aside={<span className="text-[14px] text-bone-dim">desde sempre</span>} />
      {!mastery ? (
        <Unavailable>A maestria não carregou agora.</Unavailable>
      ) : !mastery.length ? (
        <Unavailable>Nenhum agente com maestria ainda.</Unavailable>
      ) : (
        <ol className="chamfer divide-y divide-bone/6 bg-night-850 ring-1 ring-bone/8 ring-inset" style={{ "--cut": "14px" } as CSSProperties}>
          {mastery.map((m, i) => (
            <motion.li key={m.agent.uuid} {...rise(i)} className="flex items-center gap-4 px-4 py-3">
              <span className="grid size-12 shrink-0 place-items-center bg-night-800">
                {m.agent.icon && <img src={m.agent.icon} alt="" className="size-12" loading="lazy" />}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-display text-[20px] leading-tight font-700 tracking-[0.02em] uppercase">{m.agent.name}</p>
                <p className="num truncate text-[13px] text-bone-dim">
                  {m.agent.role ?? "Agente"} · {formatNumber(m.points)} pts
                </p>
              </div>
              <dl className="flex shrink-0 text-right">
                <Figure label="Nível" value={String(m.level)} />
              </dl>
            </motion.li>
          ))}
        </ol>
      )}
    </section>
  );
}

const DAY_MONTH = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit" });

function ArsenalNote({ arsenal }: { arsenal: Arsenal }) {
  const recorded = `${plural(arsenal.matches, "partida registrada", "partidas registradas")}${arsenal.since ? ` desde ${DAY_MONTH.format(arsenal.since)}` : ""}`;
  return (
    <span className="flex items-center gap-2">
      <span className="num text-[14px] text-bone-dim" aria-live="polite">
        {arsenal.filling
          ? `somando o histórico, ${plural(arsenal.matches, "partida", "partidas")}…`
          : arsenal.lifetime
            ? `vida toda, ${plural(arsenal.lifetime, "partida", "partidas")}`
            : `${plural(arsenal.matches, "partida", "partidas")}${arsenal.since ? ` desde ${DAY_MONTH.format(arsenal.since)}` : ""}`}
      </span>
      <InfoTip label="Como as armas são contadas">
        {arsenal.lifetime
          ? `Estimativa. A Riot só libera as últimas ~100 partidas, então os abates da vida toda saem do seu ritmo com cada arma nas ${recorded}, aplicado às ${formatNumber(arsenal.lifetime)} partidas com rounds da conta. HS e K/D vêm só das partidas registradas. Os números podem ser imprecisos.`
          : `Soma das ${recorded}. A Riot só libera as últimas ~100 partidas, e o valbot guarda cada partida nova daqui pra frente. HS e mortes contam pela arma comprada no round, então os números podem ser imprecisos.`}
      </InfoTip>
    </span>
  );
}

function Weapons({ weapons, arsenal }: { weapons: WeaponEntry[] | null; arsenal: Arsenal | null }) {
  const estimated = !!arsenal?.lifetime;
  return (
    <section aria-labelledby="armas">
      <SectionHeader title="Armas" id="armas" aside={arsenal?.matches ? <ArsenalNote arsenal={arsenal} /> : undefined} />
      {!weapons ? (
        <Unavailable>As armas não carregaram agora.</Unavailable>
      ) : !weapons.length ? (
        <Unavailable>Nenhum abate com arma nas partidas recentes.</Unavailable>
      ) : (
        <ol className="chamfer divide-y divide-bone/6 bg-night-850 ring-1 ring-bone/8 ring-inset" style={{ "--cut": "14px" } as CSSProperties}>
          {weapons.map((w, i) => (
            <motion.li key={w.uuid} {...rise(i)} className="flex items-center gap-4 px-4 py-3">
              <span className="grid h-12 w-[92px] shrink-0 place-items-center bg-night-800 px-2.5">
                {w.icon && <img src={w.icon} alt="" className="max-h-8 w-full object-contain" loading="lazy" />}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-display text-[20px] leading-tight font-700 tracking-[0.02em] uppercase">{w.name}</p>
                <p className="num truncate text-[13px] text-bone-dim">
                  <span className="font-600 text-bone-soft">
                    {estimated && <span className="font-400 text-bone-dim">≈</span>}
                    {formatNumber(w.kills)}
                  </span>{" "}
                  {w.kills === 1 ? "abate" : "abates"}
                </p>
              </div>
              <dl className="flex shrink-0 gap-5 text-right">
                <Figure label="HS" title="Headshots com a arma do round" value={w.hs === null ? "–" : formatPercent(w.hs)} />
                <Figure label="K/D" value={formatRatio(w.kd)} />
              </dl>
            </motion.li>
          ))}
        </ol>
      )}
    </section>
  );
}

function Accolades({ accolades }: { accolades: Accolade[] | null }) {
  return (
    <section aria-labelledby="accolades">
      <SectionHeader title="Accolades" id="accolades" aside={<span className="text-[14px] text-bone-dim">desde sempre</span>} />
      {!accolades ? (
        <Unavailable>Os accolades não carregaram agora.</Unavailable>
      ) : !accolades.length ? (
        <Unavailable>Nenhum accolade ainda.</Unavailable>
      ) : (
        <dl className="chamfer grid grid-cols-2 gap-px bg-bone/8 sm:grid-cols-3 lg:grid-cols-6" style={{ "--cut": "14px" } as CSSProperties}>
          {accolades.map((a) => (
            <div key={a.id} className="flex flex-col bg-night-850 px-4 py-3.5">
              <dt className="order-2 text-[14px] font-500 text-bone-soft">{a.label}</dt>
              <dd className="num order-1 font-display text-[28px] leading-none font-600">
                <span className="text-bone-dim">×</span>
                {formatNumber(a.count)}
              </dd>
              {a.record && <dd className="order-3 mt-0.5 text-[13px] text-bone-dim">Recorde: {a.record}</dd>}
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}

export function PlayerProfile({ profile, actions }: { profile: Profile; actions?: ReactNode }) {
  return (
    <div>
      <Hero profile={profile} actions={actions} />
      <Career career={profile.career} />
      <div className="mt-12 flex flex-col gap-12">
        <Matches matches={profile.matches} profile={profile} />
        <div className="grid items-start gap-12 lg:grid-cols-2 lg:gap-10">
          <Mastery mastery={profile.mastery} />
          {profile.weapons !== undefined && <Weapons weapons={profile.weapons} arsenal={profile.arsenal ?? null} />}
        </div>
        <Accolades accolades={profile.accolades} />
      </div>
    </div>
  );
}
