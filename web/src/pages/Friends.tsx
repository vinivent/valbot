import { ChevronRight, MessageSquare } from "lucide-react";
import { motion } from "motion/react";
import { type CSSProperties, useState } from "react";
import { Avatar, PeakInline, RankInline, statusLabel } from "../components/Player";
import { ErrorPanel, PageTitle, RiotDisconnected, SectionHeader, Skeleton } from "../components/ui";
import { type Disconnected, type Friend, type FriendsList, useApi, useElapsed, usePolling } from "../lib/api";
import { openChat } from "../lib/chat";
import { formatElapsed, formatNumber, timeAgo } from "../lib/format";
import { Link } from "../lib/router";

const POLL_MS = 30_000;

function Activity({ friend }: { friend: Friend }) {
  const elapsed = useElapsed(friend.activity?.since);
  if (friend.status === "offline") return <>{friend.lastOnline ? `Visto ${timeAgo(friend.lastOnline)}` : "Offline"}</>;
  if (!friend.activity) return <>{friend.game ? `${statusLabel(friend.status)} · ${friend.game}` : statusLabel(friend.status)}</>;
  return (
    <>
      <span className="text-bone">{friend.activity.label}</span>
      {friend.activity.detail && <span className="num"> · {friend.activity.detail}</span>}
      {elapsed !== null && <span className="num text-bone"> · {formatElapsed(elapsed)}</span>}
    </>
  );
}

function FriendRow({ friend, index }: { friend: Friend; index: number }) {
  const offline = friend.status === "offline";
  return (
    <motion.li
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, delay: Math.min(index, 10) * 0.04, ease: [0.16, 1, 0.3, 1] }}
      className="group relative flex items-center gap-4 px-4 py-3 transition-colors hover:bg-night-800 sm:px-5"
    >
      <Avatar src={friend.card} name={friend.name} status={friend.status} />
      <div className="min-w-0 flex-1">
        <Link href={`/jogador/${friend.puuid}`} className="block truncate text-[16px] font-600 after:absolute after:inset-0">
          {friend.name}
          <span className="font-400 text-bone-dim">#{friend.tag}</span>
        </Link>
        <p className={`truncate text-[14px] ${offline ? "text-bone-dim" : "text-bone-soft"}`}>
          <Activity friend={friend} />
        </p>
      </div>
      {!offline && friend.rank?.icon && (
        <span className="flex shrink-0 flex-col items-center sm:hidden" title={friend.rank.name}>
          <img src={friend.rank.icon} alt={friend.rank.name} className="size-7" />
          <span className="num text-[12px] text-bone-dim">{friend.rank.rr} RR</span>
        </span>
      )}
      {!offline && friend.rank !== null && (
        <div className="hidden w-[170px] shrink-0 sm:block">
          <RankInline rank={friend.rank} />
        </div>
      )}
      {!offline && friend.peak !== null && (
        <div className="hidden w-[150px] shrink-0 lg:block">
          <PeakInline peak={friend.peak} />
        </div>
      )}
      <button
        type="button"
        onClick={() => openChat(friend)}
        className="relative z-10 grid size-10 shrink-0 place-items-center rounded-sm text-bone-soft transition-colors hover:bg-bone/8 hover:text-bone active:scale-[0.94]"
        aria-label={`Mandar mensagem para ${friend.name}`}
        title="Mensagem"
      >
        <MessageSquare className="size-[18px]" aria-hidden />
      </button>
      <ChevronRight className="hidden size-4 shrink-0 text-bone-dim transition-transform duration-300 ease-out-expo group-hover:translate-x-0.5 sm:block" aria-hidden />
    </motion.li>
  );
}

function Group({ title, friends, id }: { title: string; friends: Friend[]; id: string }) {
  if (!friends.length) return null;
  return (
    <section aria-labelledby={id} className="mt-10 first:mt-0">
      <SectionHeader title={title} id={id} aside={<span className="num font-display text-[22px] font-600 text-bone-dim">{friends.length}</span>} />
      <ul className="chamfer divide-y divide-bone/6 bg-night-850 ring-1 ring-bone/8 ring-inset" style={{ "--cut": "14px" } as CSSProperties}>
        {friends.map((f, i) => (
          <FriendRow key={f.puuid} friend={f} index={i} />
        ))}
      </ul>
    </section>
  );
}

function FriendsSkeleton() {
  return (
    <div className="flex flex-col gap-3" aria-busy="true" aria-label="Carregando amigos">
      {Array.from({ length: 6 }, (_, i) => (
        <Skeleton key={i} className="h-[68px]" />
      ))}
    </div>
  );
}

export function FriendsPage() {
  const { data, error, loading, reload } = useApi<FriendsList | Disconnected>("/api/friends", POLL_MS);
  usePolling(reload, POLL_MS);
  const [showOffline, setShowOffline] = useState(false);
  const friends = data?.connected ? data.friends : [];
  const playing = friends.filter((f) => f.status === "playing");
  const online = friends.filter((f) => f.status === "online" || f.status === "away");
  const offline = friends.filter((f) => f.status === "offline");
  const onlineCount = playing.length + online.length;

  return (
    <div>
      <PageTitle title="Amigos">
        {data?.connected && (
          <p className="flex items-baseline gap-2.5">
            <span className="num font-display text-[40px] leading-none font-700">{formatNumber(onlineCount)}</span>
            <span className="text-[13px] font-600 tracking-[0.1em] text-bone-soft uppercase">online de {formatNumber(friends.length)}</span>
          </p>
        )}
      </PageTitle>

      {loading ? (
        <FriendsSkeleton />
      ) : error ? (
        <ErrorPanel message={error.message} onRetry={reload} />
      ) : data && !data.connected ? (
        <RiotDisconnected state={data} />
      ) : !friends.length ? (
        <p className="border border-dashed border-bone/12 px-6 py-8 text-[15px] text-bone-soft">Sua lista de amigos da Riot está vazia.</p>
      ) : (
        <>
          {!onlineCount && <p className="mb-10 border border-dashed border-bone/12 px-6 py-6 text-[15px] text-bone-soft">Ninguém online agora.</p>}
          <Group title="Em partida" friends={playing} id="em-partida" />
          <Group title="Online" friends={online} id="online" />
          {offline.length > 0 &&
            (showOffline ? (
              <Group title="Offline" friends={offline} id="offline" />
            ) : (
              <button
                type="button"
                onClick={() => setShowOffline(true)}
                className="mt-10 flex h-12 w-full items-center justify-center gap-2 border border-dashed border-bone/12 font-display text-[15px] font-600 tracking-[0.06em] text-bone-soft uppercase transition-colors hover:border-bone/25 hover:text-bone"
              >
                Mostrar offline
                <span className="num text-bone-dim">{offline.length}</span>
              </button>
            ))}
        </>
      )}
    </div>
  );
}
