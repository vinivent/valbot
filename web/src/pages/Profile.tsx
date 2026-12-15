import { MessageSquare } from "lucide-react";
import { PlayerProfile } from "../components/PlayerProfile";
import { Button, ErrorPanel, RiotDisconnected, Skeleton } from "../components/ui";
import { type Disconnected, type FriendsList, type Profile, useApi, usePolling } from "../lib/api";
import { openChat } from "../lib/chat";

function ProfileSkeleton() {
  return (
    <div aria-busy="true" aria-label="Carregando perfil">
      <Skeleton className="chamfer h-[260px] sm:h-[220px]" />
      <Skeleton className="chamfer mt-12 h-[150px]" />
      <div className="mt-12 grid gap-12 lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-10">
        <Skeleton className="chamfer h-[600px]" />
        <Skeleton className="chamfer h-[440px]" />
      </div>
    </div>
  );
}

function MessageButton({ puuid }: { puuid: string }) {
  const { data } = useApi<FriendsList | Disconnected>("/api/friends", 60_000);
  const friend = data?.connected ? data.friends.find((f) => f.puuid === puuid) : undefined;
  if (!friend) return null;
  return (
    <Button variant="ghost" icon={<MessageSquare className="size-4" aria-hidden />} onClick={() => openChat(friend)}>
      Mensagem
    </Button>
  );
}

const ARSENAL_POLL_MS = 5_000;

export function ProfilePage({ puuid }: { puuid?: string }) {
  const { data, error, loading, reload } = useApi<Profile | Disconnected>(puuid ? `/api/players/${puuid}` : "/api/profile", 2 * 60_000);
  usePolling(reload, ARSENAL_POLL_MS, !!data?.connected && !!data.arsenal?.filling);

  if (loading) return <ProfileSkeleton />;
  if (error) return <ErrorPanel message={error.message} onRetry={reload} />;
  if (!data) return null;
  if (!data.connected) return <RiotDisconnected state={data} />;
  return (
    <div className="animate-enter">
      <PlayerProfile profile={data} actions={data.self ? undefined : <MessageButton puuid={data.puuid} />} />
    </div>
  );
}
