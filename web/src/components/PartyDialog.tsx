import { Crown, Play, Square, Users, X } from "lucide-react";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { type Disconnected, type Party, type PartyMember, type PartyPhase, request, setCached, useApi, useElapsed, usePolling } from "../lib/api";
import { formatElapsed } from "../lib/format";
import { Link } from "../lib/router";
import { toast } from "../lib/toast";
import { Avatar, PeakInline, RankInline } from "./Player";
import { Button, ErrorPanel, Skeleton } from "./ui";

const PATH = "/api/party";
const POLL_MS = 4_000;

const PHASES: Record<PartyPhase, string> = {
  lobby: "No lobby",
  queue: "Procurando partida",
  pregame: "Seleção de agente",
  ingame: "Em partida",
};

function QueueClock({ since }: { since: number | null }) {
  const elapsed = useElapsed(since);
  return (
    <span className="num font-display text-[26px] leading-none font-600 tracking-[0.04em] text-red" aria-label="Tempo na fila">
      {formatElapsed(elapsed ?? 0)}
    </span>
  );
}

function Member({ member, onNavigate }: { member: PartyMember; onNavigate: () => void }) {
  const name = member.name ?? "Jogador";
  const badge = member.rank ?? member.tier;
  return (
    <li className="group relative flex items-center gap-3 px-4 py-3 transition-colors hover:bg-night-800">
      <Avatar src={member.card} name={member.name} size="sm" />
      <div className="min-w-0 flex-1">
        <Link href={member.self ? "/perfil" : `/jogador/${member.puuid}`} onClick={onNavigate} className="block truncate text-[15px] font-600 after:absolute after:inset-0">
          {name}
          {member.tag && <span className="font-400 text-bone-dim">#{member.tag}</span>}
        </Link>
        <p className="flex items-center gap-2 text-[13px] text-bone-dim">
          {member.owner && (
            <span className="inline-flex items-center gap-1 text-bone-soft">
              <Crown className="size-3.5" aria-hidden />
              Dono
            </span>
          )}
          {member.self && <span>Você</span>}
          {!member.ready && <span className="text-warn">Não está pronto</span>}
          {member.level !== null && <span className="num">Nível {member.level}</span>}
        </p>
      </div>
      {badge?.icon && (
        <span className="flex shrink-0 flex-col items-center sm:hidden">
          <img src={badge.icon} alt={badge.name} className="size-7" />
          {member.rank && <span className="num text-[12px] text-bone-dim">{member.rank.rr} RR</span>}
        </span>
      )}
      <div className="hidden w-[150px] shrink-0 sm:block">
        <RankInline rank={badge} />
      </div>
      <div className="hidden w-[120px] shrink-0 md:block">
        <PeakInline peak={member.peak} />
      </div>
    </li>
  );
}

function PartyBody({ party, onNavigate }: { party: Party; onNavigate: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);

  async function act(key: string, path: string, init: { method: string; json?: unknown }) {
    setBusy(key);
    try {
      const next = await request<Exclude<Party, { open: false }>>(path, init);
      setCached<Party | Disconnected>(PATH, () => ({ ...next, connected: true }));
    } catch (error) {
      toast((error as Error).message, { tone: "error" });
    } finally {
      setBusy(null);
    }
  }

  if (!party.open) {
    return (
      <div className="px-5 pb-6 sm:px-6">
        <p className="font-display text-[22px] leading-tight font-700 uppercase">O VALORANT está fechado</p>
        <p className="mt-2 max-w-[48ch] text-[15px] leading-relaxed text-bone-soft">
          O grupo só existe com o jogo aberto no seu PC. Abra o VALORANT e esta janela mostra quem está com você, a fila e o botão pra começar a procurar partida.
        </p>
      </div>
    );
  }

  const canPickQueue = party.leader && party.phase === "lobby" && party.queues.length > 1;
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4 px-5 pb-5 sm:px-6">
        <div>
          <p className="text-[13px] font-600 tracking-[0.1em] text-bone-dim uppercase">{PHASES[party.phase]}</p>
          <p className="mt-1 font-display text-[26px] leading-none font-700 tracking-[0.02em] uppercase">{party.queue?.label ?? "Sem fila"}</p>
        </div>
        {party.phase === "queue" && <QueueClock since={party.queueEnteredAt} />}
      </div>

      {canPickQueue && (
        <div className="px-5 pb-5 sm:px-6">
          <p id="modo" className="mb-2 text-[13px] font-600 tracking-[0.1em] text-bone-dim uppercase">
            Modo
          </p>
          <div role="radiogroup" aria-labelledby="modo" className="flex flex-wrap gap-1.5">
            {party.queues.map((q) => {
              const active = q.id === party.queue?.id;
              return (
                <button
                  key={q.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  disabled={busy !== null}
                  onClick={() => !active && act(`queue:${q.id}`, `${PATH}/queue`, { method: "PUT", json: { queueId: q.id } })}
                  className={`h-9 px-3.5 text-[14px] font-500 transition-[background-color,color,transform] duration-150 active:scale-[0.97] disabled:cursor-wait ${active ? "bg-bone text-night-950" : "bg-night-800 text-bone-soft hover:bg-night-700 hover:text-bone"}`}
                >
                  {q.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <ul className="divide-y divide-bone/6 border-y border-bone/8" aria-label="Membros do grupo">
        {party.members.map((m) => (
          <Member key={m.puuid} member={m} onNavigate={onNavigate} />
        ))}
      </ul>

      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-5 sm:px-6">
        <p className="text-[14px] text-bone-dim">
          {party.members.length} de 5 no grupo
          {!party.leader && party.phase !== "ingame" && " · só o dono inicia a fila"}
        </p>
        {party.leader && party.phase === "lobby" && (
          <Button icon={<Play className="size-4" aria-hidden />} loading={busy === "start"} disabled={busy !== null} onClick={() => act("start", `${PATH}/queue/start`, { method: "POST" })}>
            Procurar partida
          </Button>
        )}
        {party.leader && party.phase === "queue" && (
          <Button variant="ghost" icon={<Square className="size-4" aria-hidden />} loading={busy === "stop"} disabled={busy !== null} onClick={() => act("stop", `${PATH}/queue/stop`, { method: "POST" })}>
            Sair da fila
          </Button>
        )}
      </div>
    </>
  );
}

function PartyContent({ open, onNavigate }: { open: boolean; onNavigate: () => void }) {
  const { data, error, loading, reload } = useApi<Party | Disconnected>(open ? PATH : null, POLL_MS);
  usePolling(reload, POLL_MS, open);
  if (loading)
    return (
      <div className="flex flex-col gap-3 px-5 pb-6 sm:px-6" aria-busy="true">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-[64px]" />
        <Skeleton className="h-[64px]" />
      </div>
    );
  if (error)
    return (
      <div className="px-5 pb-6 sm:px-6">
        <ErrorPanel message={error.message} onRetry={reload} />
      </div>
    );
  if (!data) return null;
  if (!data.connected) return <p className="px-5 pb-6 text-[15px] text-bone-soft sm:px-6">Conecte a conta da Riot pela loja pra ver o grupo.</p>;
  return <PartyBody party={data} onNavigate={onNavigate} />;
}

export function PartyButton() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex h-9 items-center gap-2 rounded-sm px-2 text-bone-dim transition-colors hover:bg-bone/6 hover:text-bone lg:px-3"
        aria-haspopup="dialog"
        title="Grupo"
      >
        <Users className="size-[18px]" aria-hidden />
        <span className="hidden font-display text-[15px] font-600 tracking-[0.06em] uppercase lg:inline">Grupo</span>
        <span className="sr-only lg:hidden">Abrir grupo</span>
      </button>
      <dialog
        ref={dialog}
        onClose={() => setOpen(false)}
        onClick={(e) => e.target === e.currentTarget && setOpen(false)}
        aria-labelledby="grupo-titulo"
        className="chamfer m-auto w-[min(640px,calc(100vw-32px))] bg-night-850 p-0 text-bone ring-1 ring-bone/10 ring-inset backdrop:bg-night-950/70 backdrop:backdrop-blur-sm open:animate-enter"
        style={{ "--cut": "20px" } as CSSProperties}
      >
        <header className="flex items-center justify-between gap-4 px-5 pt-5 pb-4 sm:px-6">
          <h2 id="grupo-titulo" className="font-display text-[32px] leading-none font-700 tracking-[0.02em] uppercase">
            Grupo
          </h2>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="grid size-10 place-items-center rounded-sm text-bone-dim transition-colors hover:bg-bone/6 hover:text-bone"
            aria-label="Fechar"
          >
            <X className="size-5" aria-hidden />
          </button>
        </header>
        {open && <PartyContent open={open} onNavigate={() => setOpen(false)} />}
      </dialog>
    </>
  );
}
