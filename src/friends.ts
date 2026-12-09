import { mapLimit } from "./async.ts";
import type { Content, MapInfo } from "./content.ts";
import { AppError } from "./errors.ts";
import { createLimiter } from "./limiter.ts";
import type { CurrentRank, PeakRank, Profiles } from "./profile.ts";
import { queueLabel } from "./queues.ts";
import type { ChatMessage, ContactPresence, RiotChat } from "./riot/chat.ts";
import { decodeValorantPresence, type ValorantPresence } from "./riot/presence.ts";
import { currentViewer } from "./viewer.ts";

export type FriendStatus = "playing" | "online" | "away" | "offline";
export type Activity = { label: string; detail: string | null; since: number | null };
export type FriendView = {
  puuid: string;
  name: string;
  tag: string;
  note: string | null;
  status: FriendStatus;
  game: string | null;
  activity: Activity | null;
  card: string | null;
  level: number | null;
  rank: CurrentRank | null;
  peak: PeakRank | null;
  lastOnline: number | null;
};
export type MessageView = { id: string; mine: boolean; body: string; at: number };

type Deps = { chat: () => RiotChat; profiles: Profiles; content: Content };

const PRODUCTS: Record<string, string> = {
  valorant: "VALORANT",
  keystone: "Riot Client",
  league_of_legends: "League of Legends",
  bacon: "Legends of Runeterra",
  lion: "2XKO",
};
const STATUS_ORDER: FriendStatus[] = ["playing", "online", "away", "offline"];
const MAX_MESSAGE = 500;
const SEND_WINDOW_MS = 60_000;
const SEND_LIMIT = 10;

function valorantActivity(p: ValorantPresence, maps: Map<string, MapInfo>): Activity {
  const queue = queueLabel(p.queueId);
  if (p.state === "INGAME") {
    const map = p.mapUrl ? maps.get(p.mapUrl)?.name : undefined;
    const mode = p.provisioning === "CustomGame" ? "Personalizada" : queue;
    return { label: map ? `${mode} · ${map}` : mode, detail: p.score ? `${p.score.ally}–${p.score.enemy}` : null, since: null };
  }
  if (p.state === "PREGAME") return { label: "Seleção de agente", detail: queue, since: null };
  if (p.partyState === "MATCHMAKING") return { label: "Na fila", detail: queue, since: p.queueEnteredAt };
  const party = p.partySize && p.partySize > 1 ? `grupo de ${p.partySize}` : null;
  return { label: "No menu", detail: party ? `${queue} · ${party}` : queue, since: null };
}

function statusOf(presence: ContactPresence | null, valorant: ValorantPresence | null): FriendStatus {
  if (!presence) return "offline";
  const game = presence.games.find((g) => g.product === "valorant") ?? presence.games[0];
  if (valorant?.state === "INGAME" || valorant?.state === "PREGAME" || game?.status === "dnd") return "playing";
  if (valorant?.idle || game?.status === "away") return "away";
  return "online";
}

export function createFriends({ chat, profiles, content }: Deps) {
  const sent = createLimiter(SEND_LIMIT, Number.POSITIVE_INFINITY, SEND_WINDOW_MS);

  async function requireContact(puuid: string) {
    const contact = await chat().contact(puuid);
    if (!contact) throw new AppError("not_found", "Essa pessoa não está na sua lista de amigos.");
    return contact;
  }

  const toView = (puuid: string) => (m: ChatMessage): MessageView => ({ id: m.id, mine: m.from !== puuid, body: m.body, at: m.at });

  return {
    async list(): Promise<{ friends: FriendView[] }> {
      const [snapshot, maps] = await Promise.all([chat().snapshot(), content.maps()]);
      const friends = await mapLimit(snapshot.contacts, 4, async (contact): Promise<FriendView> => {
        const presence = contact.presence;
        const valorantGame = presence?.games.find((g) => g.product === "valorant");
        const valorant = decodeValorantPresence(valorantGame?.payload);
        const otherGame = presence?.games.find((g) => g.product !== "valorant" && g.product !== "keystone") ?? presence?.games[0];
        const status = statusOf(presence, valorant);
        const [standing, card] = await Promise.all([
          valorant ? profiles.standing(contact.puuid) : null,
          valorant?.cardId ? content.playerCard(valorant.cardId) : null,
        ]);
        return {
          puuid: contact.puuid,
          name: contact.name,
          tag: contact.tag,
          note: contact.note,
          status,
          game: valorant ? PRODUCTS.valorant! : otherGame ? (PRODUCTS[otherGame.product] ?? otherGame.product) : null,
          activity: valorant ? valorantActivity(valorant, maps) : null,
          card: card?.small ?? null,
          level: valorant?.accountLevel ?? null,
          rank: standing?.rank ?? null,
          peak: standing?.peak ?? null,
          lastOnline: contact.lastOnline,
        };
      });
      friends.sort(
        (a, b) =>
          STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status) ||
          (a.status === "offline" ? (b.lastOnline ?? 0) - (a.lastOnline ?? 0) : 0) ||
          a.name.localeCompare(b.name, "pt-BR"),
      );
      return { friends };
    },

    async roster(): Promise<Map<string, { name: string; tag: string }>> {
      const snapshot = await chat().snapshot();
      return new Map(snapshot.contacts.map((c) => [c.puuid, { name: c.name, tag: c.tag }]));
    },

    async conversation(puuid: string): Promise<{ friend: { puuid: string; name: string; tag: string }; messages: MessageView[] }> {
      const contact = await requireContact(puuid);
      const messages = await chat().history(puuid);
      return { friend: { puuid, name: contact.name, tag: contact.tag }, messages: messages.map(toView(puuid)) };
    },

    async send(puuid: string, text: string): Promise<MessageView> {
      const body = text.trim();
      if (!body) throw new AppError("invalid", "Escreva alguma coisa.");
      if ([...body].length > MAX_MESSAGE) throw new AppError("invalid", `Mensagem longa demais (máximo de ${MAX_MESSAGE} caracteres).`);
      const sender = currentViewer()?.puuid ?? "bot";
      if (sent.full(sender)) throw new AppError("too_many", "Muitas mensagens seguidas. Espere um minuto.");
      await requireContact(puuid);
      sent.hit(sender);
      return toView(puuid)(await chat().send(puuid, body));
    },
  };
}

export type Friends = ReturnType<typeof createFriends>;
