import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";
import { type Db, kvDelete, kvGet } from "./db.ts";
import { adoptLegacyFavs } from "./favs.ts";
import { type Credentials, type RiotAccount, RiotAuth, type Session, signIn } from "./riot/auth.ts";

const LEGACY_COOKIES_KEY = "riot_cookies";

export type Account = { puuid: string; userId: string; name: string; tag: string; addedAt: number; expiresAt: number | null };
type Row = { puuid: string; user_id: string; name: string; tag: string; secret: string; added_at: number };

export function createAccounts(db: Db, secret: string) {
  const key = createHmac("sha256", secret).update("valbot riot credentials v1").digest();
  const auths = new Map<string, RiotAuth>();

  function seal(credentials: Credentials): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", key, iv);
    const body = Buffer.concat([cipher.update(JSON.stringify(credentials), "utf8"), cipher.final()]);
    return ["v1", iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), body.toString("base64url")].join(".");
  }

  function unseal(sealed: string): Credentials | null {
    const [version, iv, tag, body] = sealed.split(".");
    if (version !== "v1" || !iv || !tag || !body) return null;
    try {
      const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64url"));
      decipher.setAuthTag(Buffer.from(tag, "base64url"));
      return JSON.parse(Buffer.concat([decipher.update(Buffer.from(body, "base64url")), decipher.final()]).toString("utf8")) as Credentials;
    } catch {
      return null;
    }
  }

  const toAccount = (r: Row): Account => {
    const credentials = unseal(r.secret);
    return { puuid: r.puuid, userId: r.user_id, name: r.name, tag: r.tag, addedAt: r.added_at, expiresAt: credentials && "token" in credentials ? credentials.token.expiresAt : null };
  };
  const row = (puuid: string) => db.prepare("SELECT * FROM accounts WHERE puuid = ?").get(puuid) as Row | undefined;
  const newId = () => randomBytes(16).toString("base64url");

  function ownerId(): string {
    const found = db.prepare("SELECT id FROM users WHERE owner = 1").get() as { id: string } | undefined;
    if (found) return found.id;
    const id = newId();
    db.prepare("INSERT INTO users (id, owner, created_at) VALUES (?, 1, ?)").run(id, Date.now());
    return id;
  }

  function list(userId: string): Account[] {
    return (db.prepare("SELECT * FROM accounts WHERE user_id = ? ORDER BY added_at, puuid").all(userId) as Row[]).map(toAccount);
  }

  function dropIfEmpty(userId: string): void {
    db.prepare("DELETE FROM users WHERE id = ? AND owner = 0 AND NOT EXISTS (SELECT 1 FROM accounts WHERE user_id = ?)").run(userId, userId);
  }

  function botPuuid(): string | null {
    return list(ownerId())[0]?.puuid ?? null;
  }

  function link(userId: string, puuid: string, account: RiotAccount, credentials?: Credentials): void {
    const before = row(puuid);
    const firstOfOwner = userId === ownerId() && !botPuuid();
    if (!credentials && before?.user_id !== userId) throw new Error("Conta sem credenciais");
    const sealed = credentials ? seal(credentials) : before!.secret;
    db.prepare(
      "INSERT INTO accounts (puuid, user_id, name, tag, secret, added_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(puuid) DO UPDATE SET user_id = excluded.user_id, name = excluded.name, tag = excluded.tag, secret = excluded.secret",
    ).run(puuid, userId, account.name, account.tag, sealed, Date.now());
    if (credentials) auths.delete(puuid);
    if (before && before.user_id !== userId) dropIfEmpty(before.user_id);
    if (firstOfOwner) {
      adoptLegacyFavs(db, puuid);
      kvDelete(db, LEGACY_COOKIES_KEY);
    }
  }

  function authFor(puuid: string): RiotAuth {
    let auth = auths.get(puuid);
    if (!auth) {
      auth = new RiotAuth({
        load: () => {
          const found = row(puuid);
          return found ? unseal(found.secret) : null;
        },
        save: (credentials) => void db.prepare("UPDATE accounts SET secret = ? WHERE puuid = ?").run(seal(credentials), puuid),
      });
      auths.set(puuid, auth);
    }
    return auth;
  }

  return {
    ownerId,
    list,
    botPuuid,
    link,
    createUser(): string {
      const id = newId();
      db.prepare("INSERT INTO users (id, owner, created_at) VALUES (?, 0, ?)").run(id, Date.now());
      return id;
    },
    hasUser: (id: string) => !!db.prepare("SELECT 1 FROM users WHERE id = ?").get(id),
    isOwner: (id: string) => !!db.prepare("SELECT 1 FROM users WHERE id = ? AND owner = 1").get(id),
    find: (puuid: string): Account | null => {
      const found = row(puuid);
      return found ? toAccount(found) : null;
    },
    remove(userId: string, puuid: string): Account[] {
      if (db.prepare("DELETE FROM accounts WHERE puuid = ? AND user_id = ?").run(puuid, userId).changes) auths.delete(puuid);
      dropIfEmpty(userId);
      return list(userId);
    },
    session: (puuid: string): Promise<Session> => authFor(puuid).getSession(),
    async migrateLegacy(): Promise<string | null> {
      const saved = kvGet(db, LEGACY_COOKIES_KEY);
      if (!saved || botPuuid()) return null;
      const signed = await signIn({ jar: JSON.parse(saved) as Record<string, string> });
      if (botPuuid()) return null;
      link(ownerId(), signed.session.puuid, signed.account, signed.credentials);
      return `${signed.account.name}#${signed.account.tag}`;
    },
  };
}

export type Accounts = ReturnType<typeof createAccounts>;
