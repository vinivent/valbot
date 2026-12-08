import tls from "node:tls";
import { escapeXml, StanzaReader, type XmlElement } from "./xml.ts";

export type XmppEndpoint = { host: string; port: number; domain: string };
export type XmppCredentials = { accessToken: string; pasToken: string; entitlementsToken: string };

type Waiter = { match: (el: XmlElement) => boolean; resolve: (el: XmlElement) => void; reject: (error: Error) => void; timer: NodeJS.Timeout };

const TIMEOUT_MS = 10_000;
const KEEPALIVE_MS = 60_000;

function connectTls(endpoint: XmppEndpoint): Promise<tls.TLSSocket> {
  return new Promise((resolve, reject) => {
    const socket = tls.connect({ host: endpoint.host, port: endpoint.port, servername: endpoint.host });
    const timer = setTimeout(() => socket.destroy(new Error("O chat da Riot não respondeu")), TIMEOUT_MS);
    socket.once("secureConnect", () => {
      clearTimeout(timer);
      resolve(socket);
    });
    socket.once("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
  });
}

export class XmppConnection {
  jid = "";
  #socket: tls.TLSSocket;
  #reader = new StanzaReader();
  #waiters = new Set<Waiter>();
  #listeners = new Set<(el: XmlElement) => void>();
  #closeListeners = new Set<() => void>();
  #keepalive: NodeJS.Timeout;
  #closed = false;
  #ids = 0;

  constructor(socket: tls.TLSSocket) {
    this.#socket = socket;
    socket.setEncoding("utf8");
    socket.on("data", (chunk: string) => this.#receive(chunk));
    socket.on("error", () => this.close());
    socket.on("close", () => this.close());
    this.#keepalive = setInterval(() => this.send(" "), KEEPALIVE_MS);
    this.#keepalive.unref();
  }

  static async open(endpoint: XmppEndpoint, credentials: XmppCredentials, resource: string): Promise<XmppConnection> {
    const connection = new XmppConnection(await connectTls(endpoint));
    try {
      await connection.#handshake(endpoint.domain, credentials, resource);
      return connection;
    } catch (error) {
      connection.close();
      throw error;
    }
  }

  get closed(): boolean {
    return this.#closed;
  }

  onStanza(listener: (el: XmlElement) => void): void {
    this.#listeners.add(listener);
  }

  onClose(listener: () => void): void {
    this.#closeListeners.add(listener);
  }

  send(xml: string): void {
    if (!this.#closed) this.#socket.write(xml);
  }

  waitFor(match: (el: XmlElement) => boolean, timeoutMs = TIMEOUT_MS): Promise<XmlElement> {
    if (this.#closed) return Promise.reject(new Error("O chat da Riot desconectou"));
    return new Promise((resolve, reject) => {
      const waiter: Waiter = {
        match,
        resolve,
        reject,
        timer: setTimeout(() => {
          this.#waiters.delete(waiter);
          reject(new Error("O chat da Riot demorou pra responder"));
        }, timeoutMs),
      };
      this.#waiters.add(waiter);
    });
  }

  async iq(type: "get" | "set", payload: string, timeoutMs = TIMEOUT_MS): Promise<XmlElement> {
    const id = `vb_${++this.#ids}`;
    const reply = this.waitFor((el) => el.name === "iq" && el.attrs.id === id && (el.attrs.type === "result" || el.attrs.type === "error"), timeoutMs);
    this.send(`<iq type="${type}" id="${id}">${payload}</iq>`);
    const el = await reply;
    if (el.attrs.type === "error") throw new Error(`O chat da Riot recusou o pedido (${el.child("error")?.children[0]?.name ?? "erro"})`);
    return el;
  }

  close(): void {
    if (this.#closed) return;
    this.#closed = true;
    if (this.#socket.writable) this.#socket.write('<presence type="unavailable"/></stream:stream>');
    clearInterval(this.#keepalive);
    this.#socket.end();
    setTimeout(() => this.#socket.destroy(), 1_000).unref();
    for (const waiter of this.#waiters) {
      clearTimeout(waiter.timer);
      waiter.reject(new Error("O chat da Riot desconectou"));
    }
    this.#waiters.clear();
    for (const listener of this.#closeListeners) listener();
  }

  async #handshake(domain: string, credentials: XmppCredentials, resource: string): Promise<void> {
    const header = `<?xml version="1.0"?><stream:stream to="${escapeXml(domain)}.pvp.net" version="1.0" xmlns:stream="http://etherx.jabber.org/streams">`;
    const openStream = async () => {
      const features = this.waitFor((el) => el.name === "stream:features");
      this.send(header);
      await features;
    };

    await openStream();
    const auth = this.waitFor((el) => el.name === "success" || el.name === "failure");
    this.send(
      `<auth mechanism="X-Riot-RSO-PAS" xmlns="urn:ietf:params:xml:ns:xmpp-sasl"><rso_token>${escapeXml(credentials.accessToken)}</rso_token><pas_token>${escapeXml(credentials.pasToken)}</pas_token></auth>`,
    );
    if ((await auth).name === "failure") throw new Error("O chat da Riot recusou o login");
    await openStream();

    const bound = await this.iq(
      "set",
      `<bind xmlns="urn:ietf:params:xml:ns:xmpp-bind"><puuid-mode xmlns="urn:riotgames:bind" enabled="true"/><resource>${escapeXml(resource)}</resource></bind>`,
    );
    this.jid = bound.child("bind")?.childText("jid") ?? "";
    await this.iq("set", `<entitlements xmlns="urn:riotgames:entitlements"><token xmlns="">${escapeXml(credentials.entitlementsToken)}</token></entitlements>`);
    await this.iq("set", `<session xmlns="urn:ietf:params:xml:ns:xmpp-session"><platform>riot</platform></session>`);
  }

  #receive(chunk: string): void {
    let stanzas: XmlElement[];
    try {
      stanzas = this.#reader.push(chunk);
    } catch (error) {
      console.error("[chat]", (error as Error).message);
      this.close();
      return;
    }
    for (const el of stanzas) this.#dispatch(el);
  }

  #dispatch(el: XmlElement): void {
    if (el.name === "stream:end") return this.close();
    for (const waiter of this.#waiters) {
      if (!waiter.match(el)) continue;
      this.#waiters.delete(waiter);
      clearTimeout(waiter.timer);
      waiter.resolve(el);
      return;
    }
    for (const listener of this.#listeners) listener(el);
  }
}
