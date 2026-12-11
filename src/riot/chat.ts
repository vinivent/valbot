import { randomBytes } from "node:crypto";
import { RiotHttpError } from "./api.ts";
import type { Session } from "./auth.ts";
import { escapeXml, type XmlElement } from "./xml.ts";
import { type XmppEndpoint, XmppConnection } from "./xmpp.ts";

export type Contact = { puuid: string; jid: string; name: string; tag: string; note: string | null; lastOnline: number | null };
export type GamePresence = { product: string; status: string | null; since: number | null; message: string | null; payload: string | null };
export type ContactPresence = { show: string; games: GamePresence[] };
export type ChatMessage = { id: string; from: string; to: string; body: string; at: number };
export type ChatSnapshot = { me: string; contacts: (Contact & { presence: ContactPresence | null })[] };
type SelfListener = (presence: ContactPresence | null) => void;

const PAS_URL = "https://riot-geo.pas.si.riotgames.com/pas/v1/service/chat";
const CONFIG_URL = "https://clientconfig.rpg.riotgames.com/api/v1/config/player?app=Riot%20Client";
const RESOURCE = "RC-valbot";
const IDLE_MS = 3 * 60_000;
const PRESENCE_SETTLE_MS = 700;
const PRESENCE_MAX_WAIT_MS = 2_500;
const HISTORY_SIZE = 60;
const RECONNECT_MIN_MS = 5_000;
const RECONNECT_MAX_MS = 10 * 60_000;

const bareId = (jid: string | undefined): string => (jid ?? "").split("/")[0]!.split("@")[0]!;

function parseStamp(stamp: string | undefined): number {
  const ms = stamp ? Date.parse(`${stamp.replace(" ", "T")}Z`) : NaN;
  return Number.isFinite(ms) ? ms : Date.now();
}

function parseContact(item: XmlElement): Contact | null {
  if (item.attrs.subscription !== "both") return null;
  const puuid = item.attrs.puuid ?? bareId(item.attrs.jid);
  const id = item.child("id");
  if (!puuid || !item.attrs.jid) return null;
  const lastOnline = item.childText("last_online");
  return {
    puuid,
    jid: item.attrs.jid,
    name: id?.attrs.name ?? "?",
    tag: id?.attrs.tagline ?? "",
    note: item.childText("note") || null,
    lastOnline: lastOnline ? parseStamp(lastOnline) : null,
  };
}

function parsePresence(el: XmlElement): ContactPresence {
  const games = (el.child("games")?.children ?? []).map((game) => ({
    product: game.name,
    status: game.childText("st"),
    since: Number(game.childText("s.t")) || null,
    message: game.childText("m") || null,
    payload: game.childText("p") || null,
  }));
  return { show: el.childText("show") ?? "chat", games };
}

function parseMessage(el: XmlElement): ChatMessage | null {
  const body = el.childText("body");
  if (!body) return null;
  const from = bareId(el.attrs.from);
  const at = parseStamp(el.attrs.stamp);
  return { id: el.attrs.id ?? `${from}-${at}`, from, to: bareId(el.attrs.to), body, at };
}

function mergePresences(resources: Map<string, ContactPresence> | undefined): ContactPresence | null {
  if (!resources?.size) return null;
  const games = new Map<string, GamePresence>();
  let show = "offline";
  for (const presence of resources.values()) {
    if (presence.games.length) show = presence.show;
    for (const game of presence.games) {
      const known = games.get(game.product);
      if (!known || (game.since ?? 0) > (known.since ?? 0)) games.set(game.product, game);
    }
  }
  return games.size ? { show, games: [...games.values()] } : null;
}

async function resolveChat(session: Session): Promise<{ endpoint: XmppEndpoint; pasToken: string }> {
  const auth = { Authorization: `Bearer ${session.accessToken}` };
  const pas = await fetch(PAS_URL, { headers: auth, signal: AbortSignal.timeout(10_000) });
  if (!pas.ok) throw new RiotHttpError(pas.status, `PAS do chat → HTTP ${pas.status}`);
  const pasToken = (await pas.text()).trim();
  const affinity = (JSON.parse(Buffer.from(pasToken.split(".")[1] ?? "", "base64url").toString("utf8")) as { affinity?: string }).affinity ?? "";
  const res = await fetch(CONFIG_URL, { headers: { ...auth, "X-Riot-Entitlements-JWT": session.entitlementsToken }, signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new RiotHttpError(res.status, `configuração do chat → HTTP ${res.status}`);
  const config = (await res.json()) as Record<string, unknown>;
  const host = (config["chat.affinities"] as Record<string, string> | undefined)?.[affinity];
  const domain = (config["chat.affinity_domains"] as Record<string, string> | undefined)?.[affinity] ?? affinity;
  if (!host) throw new Error(`Servidor de chat desconhecido pra região "${affinity}"`);
  return { endpoint: { host, port: Number(config["chat.port"] ?? 5223), domain }, pasToken };
}

class ChatState {
  me = "";
  contacts = new Map<string, Contact>();
  presences = new Map<string, Map<string, ContactPresence>>();
  conversations = new Map<string, ChatMessage[]>();
  lastPresenceAt = 0;

  applyRoster(query: XmlElement | undefined): void {
    for (const item of query?.all("item") ?? []) {
      const contact = parseContact(item);
      const puuid = item.attrs.puuid ?? bareId(item.attrs.jid);
      if (contact) this.contacts.set(contact.puuid, contact);
      else if (item.attrs.subscription === "remove") this.contacts.delete(puuid);
    }
  }

  applyPresence(el: XmlElement): void {
    const [bare, resource = ""] = (el.attrs.from ?? "").split("/");
    const puuid = bareId(bare);
    if (!puuid) return;
    this.lastPresenceAt = Date.now();
    const resources = this.presences.get(puuid) ?? new Map<string, ContactPresence>();
    if (el.attrs.type === "unavailable") resources.delete(resource);
    else if (!el.attrs.type || el.attrs.type === "available") resources.set(resource, parsePresence(el));
    else return;
    this.presences.set(puuid, resources);
  }

  record(message: ChatMessage): void {
    const other = message.from === this.me ? message.to : message.from;
    const list = this.conversations.get(other);
    if (list && !list.some((m) => m.id === message.id)) list.push(message);
  }
}

export class RiotChat {
  #session: () => Promise<Session>;
  #connection: XmppConnection | null = null;
  #connecting: Promise<XmppConnection> | null = null;
  #state = new ChatState();
  #idle: NodeJS.Timeout | null = null;
  #selfListeners = new Set<SelfListener>();
  #retry: NodeJS.Timeout | null = null;
  #backoff = RECONNECT_MIN_MS;

  constructor(session: () => Promise<Session>) {
    this.#session = session;
  }

  async snapshot(): Promise<ChatSnapshot> {
    await this.#ready();
    const state = this.#state;
    return {
      me: state.me,
      contacts: [...state.contacts.values()].map((c) => ({ ...c, presence: mergePresences(state.presences.get(c.puuid)) })),
    };
  }

  async contact(puuid: string): Promise<Contact | null> {
    await this.#ready();
    return this.#state.contacts.get(puuid) ?? null;
  }

  async history(puuid: string): Promise<ChatMessage[]> {
    const connection = await this.#ready();
    const state = this.#state;
    const contact = state.contacts.get(puuid);
    if (!contact) return [];
    let list = state.conversations.get(puuid);
    if (!list) {
      const reply = await connection.iq("get", `<query xmlns="jabber:iq:riotgames:archive"><with>${escapeXml(contact.jid)}</with><max>${HISTORY_SIZE}</max></query>`);
      const archived = [...reply.all("message"), ...(reply.child("query")?.all("message") ?? [])].flatMap((el) => parseMessage(el) ?? []);
      list = state.conversations.get(puuid) ?? [];
      for (const message of archived) if (!list.some((m) => m.id === message.id)) list.push(message);
      state.conversations.set(puuid, list);
    }
    return [...list].sort((a, b) => a.at - b.at).slice(-HISTORY_SIZE);
  }

  async send(puuid: string, body: string): Promise<ChatMessage> {
    const connection = await this.#ready();
    const contact = this.#state.contacts.get(puuid);
    if (!contact) throw new Error("Essa pessoa não está na sua lista de amigos");
    const id = `vb-${Date.now().toString(36)}-${randomBytes(4).toString("hex")}`;
    connection.send(`<message id="${id}" to="${escapeXml(contact.jid)}" type="chat"><body>${escapeXml(body)}</body></message>`);
    const message = { id, from: this.#state.me, to: puuid, body, at: Date.now() };
    this.#state.record(message);
    return message;
  }

  close(): void {
    this.#connection?.close();
  }

  watchSelf(listener: SelfListener): void {
    this.#selfListeners.add(listener);
    if (this.#idle) clearTimeout(this.#idle);
    this.#stay();
  }

  unwatchSelf(): void {
    this.#selfListeners.clear();
    if (this.#retry) clearTimeout(this.#retry);
    this.#retry = null;
    this.close();
  }

  #stay(): void {
    if (!this.#selfListeners.size || this.#retry) return;
    this.#ready()
      .then(() => (this.#backoff = RECONNECT_MIN_MS))
      .catch((error: Error) => {
        console.error("[chat]", error.message);
        this.#retry = setTimeout(() => {
          this.#retry = null;
          this.#stay();
        }, this.#backoff);
        this.#retry.unref();
        this.#backoff = Math.min(this.#backoff * 2, RECONNECT_MAX_MS);
      });
  }

  #emitSelf(state: ChatState): void {
    const presence = mergePresences(state.presences.get(state.me));
    for (const listener of this.#selfListeners) listener(presence);
  }

  async #ready(): Promise<XmppConnection> {
    this.#touch();
    if (this.#connection && !this.#connection.closed) return this.#connection;
    this.#connecting ??= this.#connect().finally(() => (this.#connecting = null));
    return this.#connecting;
  }

  #touch(): void {
    if (this.#idle) clearTimeout(this.#idle);
    if (this.#selfListeners.size) return;
    this.#idle = setTimeout(() => this.close(), IDLE_MS);
    this.#idle.unref();
  }

  async #connect(): Promise<XmppConnection> {
    const session = await this.#session();
    const { endpoint, pasToken } = await resolveChat(session);
    const connection = await XmppConnection.open(endpoint, { accessToken: session.accessToken, pasToken, entitlementsToken: session.entitlementsToken }, RESOURCE);
    const state = new ChatState();
    state.me = bareId(connection.jid) || session.puuid;
    connection.onStanza((el) => this.#receive(connection, state, el));
    connection.onClose(() => {
      if (this.#connection !== connection) return;
      this.#connection = null;
      if (!this.#selfListeners.size) return;
      for (const listener of this.#selfListeners) listener(null);
      this.#retry ??= setTimeout(() => {
        this.#retry = null;
        this.#stay();
      }, RECONNECT_MIN_MS);
      this.#retry.unref();
    });
    try {
      const roster = await connection.iq("get", `<query xmlns="jabber:iq:riotgames:roster" last_state="true"/>`);
      state.applyRoster(roster.child("query"));
      connection.send("<presence><show>offline</show></presence>");
      await this.#settlePresences(state);
    } catch (error) {
      connection.close();
      throw error;
    }
    this.#state = state;
    this.#connection = connection;
    this.#emitSelf(state);
    return connection;
  }

  #receive(connection: XmppConnection, state: ChatState, el: XmlElement): void {
    if (el.name === "presence") {
      state.applyPresence(el);
      if (this.#state === state && bareId(el.attrs.from) === state.me) this.#emitSelf(state);
    }
    else if (el.name === "message") {
      const message = parseMessage(el);
      if (message) state.record(message);
    } else if (el.name === "iq" && el.attrs.type === "set") {
      state.applyRoster(el.child("query"));
      if (el.attrs.id) connection.send(`<iq type="result" id="${escapeXml(el.attrs.id)}"/>`);
    }
  }

  async #settlePresences(state: ChatState): Promise<void> {
    const started = Date.now();
    state.lastPresenceAt = started;
    while (Date.now() - started < PRESENCE_MAX_WAIT_MS && Date.now() - state.lastPresenceAt < PRESENCE_SETTLE_MS) {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
}
