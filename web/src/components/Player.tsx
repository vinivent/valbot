import { motion } from "motion/react";
import type { CurrentRank, FriendStatus, PeakRank, RankBadge } from "../lib/api";

export function RrBar({ rr, color, delay = 0.2 }: { rr: number; color: string | null; delay?: number }) {
  return (
    <div className="flex items-center gap-3">
      <div className="h-[5px] flex-1 overflow-hidden bg-night-950/60">
        <motion.div
          className="h-full"
          style={{ background: color ?? "#ece8e1" }}
          initial={{ width: 0 }}
          animate={{ width: `${Math.min(100, rr)}%` }}
          transition={{ duration: 1.1, delay, ease: [0.16, 1, 0.3, 1] }}
        />
      </div>
      <span className="num text-[15px] font-600">{rr} RR</span>
    </div>
  );
}

function RankIcon({ badge, className }: { badge: RankBadge | null; className: string }) {
  if (badge?.icon) return <img src={badge.icon} alt="" className={`shrink-0 drop-shadow-[0_6px_16px_rgb(7_12_17/0.6)] ${className}`} />;
  return <span aria-hidden className={`shrink-0 ${className}`} />;
}

export function RankPlate({ label, rank, peak }: { label?: string; rank?: CurrentRank | null; peak?: PeakRank | null }) {
  const badge = rank ?? peak ?? null;
  const note = rank ? (rank.thisAct ? null : rank.act && `no ${rank.act}`) : peak?.act;
  return (
    <div className="flex min-w-0 items-center gap-4">
      <RankIcon badge={badge} className="size-16 sm:size-20" />
      <div className="min-w-0 flex-1">
        {label && <p className="text-[13px] font-600 tracking-[0.1em] text-bone-soft uppercase [text-shadow:0_1px_8px_rgb(7_12_17/0.9)]">{label}</p>}
        <p className="font-display text-[26px] leading-none font-700 tracking-[0.02em] uppercase">{badge?.name ?? "Sem rank"}</p>
        {rank && (
          <div className="mt-2.5">
            <RrBar rr={rank.rr} color={rank.color} />
          </div>
        )}
        {note && <p className="mt-1.5 truncate text-[13px] text-bone-soft [text-shadow:0_1px_8px_rgb(7_12_17/0.9)]">{note}</p>}
      </div>
    </div>
  );
}

export function RankInline({ rank, size = "md" }: { rank: CurrentRank | RankBadge | null; size?: "sm" | "md" }) {
  if (!rank) return <span className="text-[14px] text-bone-dim">Sem rank</span>;
  return (
    <span className="inline-flex min-w-0 items-center gap-2">
      <RankIcon badge={rank} className={size === "sm" ? "size-6" : "size-8"} />
      <span className="min-w-0 leading-tight">
        <span className="block truncate text-[14px] font-600">{rank.name}</span>
        {"rr" in rank && <span className="num block text-[13px] text-bone-dim">{rank.rr} RR</span>}
      </span>
    </span>
  );
}

export function PeakInline({ peak }: { peak: PeakRank | null }) {
  if (!peak) return null;
  return (
    <span className="inline-flex min-w-0 items-center gap-2" title={peak.act ? `Pico no ${peak.act}` : undefined}>
      <RankIcon badge={peak} className="size-6" />
      <span className="min-w-0 leading-tight">
        <span className="block text-[12px] font-600 tracking-[0.1em] text-bone-dim uppercase">Pico</span>
        <span className="block truncate text-[14px] font-600">{peak.name}</span>
      </span>
    </span>
  );
}

const STATUS: Record<FriendStatus, { label: string; dot: string }> = {
  playing: { label: "Em partida", dot: "bg-ok" },
  online: { label: "Online", dot: "bg-ok" },
  away: { label: "Ausente", dot: "bg-warn" },
  offline: { label: "Offline", dot: "bg-bone-dim/50" },
};

export const statusLabel = (status: FriendStatus) => STATUS[status].label;

export function StatusDot({ status }: { status: FriendStatus }) {
  return (
    <span className="relative flex size-2.5" role="img" aria-label={STATUS[status].label}>
      {status === "playing" && <span className="absolute inset-0 animate-ping rounded-full bg-ok/60" />}
      <span className={`relative size-2.5 rounded-full ring-2 ring-night-850 ${STATUS[status].dot}`} />
    </span>
  );
}

export function Avatar({ src, name, status, size = "md" }: { src: string | null; name: string | null; status?: FriendStatus; size?: "sm" | "md" | "lg" }) {
  const box = { sm: "size-10", md: "size-12", lg: "size-16" }[size];
  return (
    <span className={`relative shrink-0 ${box}`}>
      <span className={`chamfer-sm grid overflow-hidden bg-night-700 ${box}`}>
        {src ? (
          <img src={src} alt="" className="size-full object-cover" loading="lazy" />
        ) : (
          <span aria-hidden className="grid place-items-center font-display text-[20px] font-700 text-bone-dim uppercase">
            {name?.[0] ?? "?"}
          </span>
        )}
      </span>
      {status && (
        <span className="absolute -right-1 -bottom-1">
          <StatusDot status={status} />
        </span>
      )}
    </span>
  );
}
