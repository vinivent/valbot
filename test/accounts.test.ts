import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import type { IncomingMessage } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { createAccounts } from "../src/accounts.ts";
import { kvGet, kvSet, openDb } from "../src/db.ts";
import { addFav, listFavs } from "../src/favs.ts";
import { createLogins } from "../src/http/logins.ts";
import { createViewers } from "../src/http/access.ts";
import { createSessions, LEGACY_OWNER } from "../src/http/sessions.ts";
import { authorizeUrl, parsePastedRedirect } from "../src/riot/auth.ts";

const skin = (uuid: string) => ({ uuid, name: uuid, icon: null, levelUuids: [] });
const token = (puuid: string, expiresAt = Date.now() + 3_600_000) => ({ token: { accessToken: `a-${puuid}`, entitlementsToken: "e", puuid, expiresAt } });

test("contas: guarda as credenciais criptografadas e entrega a sessão da conta", async () => {
  const db = openDb(":memory:");
  const accounts = createAccounts(db, "segredo");
  const user = accounts.createUser();
  accounts.link(user, "p1", { name: "fini", tag: "vini" }, token("p1"));
  const raw = (db.prepare("SELECT secret FROM accounts").get() as { secret: string }).secret;
  assert.ok(!raw.includes("a-p1"), "o token não fica em texto puro");
  assert.equal((await accounts.session("p1")).accessToken, "a-p1");
  await assert.rejects(createAccounts(db, "outro-segredo").session("p1"), "com outra chave não abre");
  assert.equal(accounts.list(user)[0]!.expiresAt !== null, true, "login colado é temporário");
});

test("contas: login colado expira e cookies não", async () => {
  const db = openDb(":memory:");
  const accounts = createAccounts(db, "segredo");
  const user = accounts.createUser();
  accounts.link(user, "velha", { name: "a", tag: "1" }, token("velha", Date.now() - 1));
  await assert.rejects(accounts.session("velha"), /1 hora/);
  accounts.link(user, "nova", { name: "b", tag: "2" }, { jar: { ssid: "x" } });
  assert.equal(accounts.find("nova")!.expiresAt, null);
});

test("contas: smurf entra no mesmo usuário, troca de dono e usuário vazio some", () => {
  const db = openDb(":memory:");
  const accounts = createAccounts(db, "segredo");
  const a = accounts.createUser();
  const b = accounts.createUser();
  accounts.link(a, "main", { name: "main", tag: "1" }, token("main"));
  accounts.link(a, "smurf", { name: "smurf", tag: "2" }, token("smurf"));
  accounts.link(b, "outra", { name: "outra", tag: "3" }, token("outra"));
  assert.deepEqual(accounts.list(a).map((x) => x.puuid), ["main", "smurf"]);
  accounts.link(a, "outra", { name: "outra", tag: "3" }, token("outra"));
  assert.equal(accounts.find("outra")!.userId, a, "quem prova a conta leva ela, com as próprias credenciais");
  assert.ok(!accounts.hasUser(b), "usuário sem conta é apagado");
  assert.deepEqual(accounts.remove(a, "smurf").map((x) => x.puuid), ["main", "outra"]);
  assert.deepEqual(accounts.remove(b, "main").map((x) => x.puuid), [], "não remove conta de outro usuário");
  assert.ok(accounts.find("main"));
});

test("contas: a primeira conta do dono vira a do bot e herda as favoritas antigas", () => {
  const dir = mkdtempSync(join(tmpdir(), "valbot-"));
  const path = join(dir, "v.db");
  const old = openDb(path);
  old.exec("DROP TABLE favs; CREATE TABLE favs (skin_uuid TEXT PRIMARY KEY, name TEXT NOT NULL, added_at INTEGER NOT NULL); INSERT INTO favs VALUES ('reaver', 'Reaver', 1);");
  kvSet(old, "riot_cookies", "{}");
  old.close();
  const migrated = openDb(path);
  assert.deepEqual(listFavs(migrated, ""), [{ skinUuid: "reaver", name: "Reaver" }], "favoritas antigas ficam esperando a conta do dono");
  const accounts = createAccounts(migrated, "segredo");
  const owner = accounts.ownerId();
  assert.equal(accounts.ownerId(), owner);
  assert.equal(accounts.botPuuid(), null);
  accounts.link(owner, "dono", { name: "dono", tag: "1" }, token("dono"));
  accounts.link(owner, "smurf", { name: "smurf", tag: "2" }, token("smurf"));
  assert.equal(accounts.botPuuid(), "dono");
  assert.deepEqual(listFavs(migrated, "dono").map((f) => f.skinUuid), ["reaver"]);
  assert.deepEqual(listFavs(migrated, "smurf"), []);
  assert.equal(kvGet(migrated, "riot_cookies"), undefined, "o cookie antigo sai do kv");
  addFav(migrated, "smurf", skin("prime"));
  assert.deepEqual(listFavs(migrated, "smurf").map((f) => f.skinUuid), ["prime"]);
  migrated.close();
  rmSync(dir, { recursive: true, force: true });
});

test("login: o state é assinado e o ticket só vale no navegador que começou o login", () => {
  const logins = createLogins("segredo");
  const state = logins.start();
  assert.match(state, /^vb1\./);
  assert.ok(logins.valid(state));
  assert.ok(!logins.valid("vb1.inventado"));
  assert.ok(!createLogins("outro").valid(state), "state de outra chave não vale");
  const [, nonce, , mac] = state.split(".");
  assert.ok(!logins.valid(`vb1.${nonce}.${(Date.now() + 9e9).toString(36)}.${mac}`), "não dá pra esticar a validade");
  const signed = { session: { accessToken: "a", entitlementsToken: "e", puuid: "p" }, account: { name: "n", tag: "t" }, credentials: { jar: { ssid: "s" } } };
  const stolen = logins.ticket(state, signed);
  assert.equal(logins.redeem(stolen, undefined), null, "sem o cookie do login não entra");
  const other = logins.start();
  const t2 = logins.ticket(state, signed);
  assert.equal(logins.redeem(t2, other), null, "cookie de outro login não serve");
  const t3 = logins.ticket(state, signed);
  assert.equal(logins.redeem(t3, state)?.session.puuid, "p");
  assert.equal(logins.redeem(t3, state), null, "o ticket vale uma vez só");
});

test("login: tentativas contam por IP", () => {
  const logins = createLogins("segredo");
  for (let i = 0; i < 8; i++) logins.attempt("1.1.1.1");
  assert.throws(() => logins.attempt("1.1.1.1"), /Muitas tentativas/);
  assert.doesNotThrow(() => logins.attempt("2.2.2.2"), "um IP não trava o login dos outros");
});

test("login: sessão da Riot só enxerga as contas provadas naquele navegador", () => {
  const accounts = createAccounts(openDb(":memory:"), "segredo");
  const sessions = createSessions("tok");
  const viewerOf = createViewers("tok", sessions, accounts);
  const owner = accounts.ownerId();
  accounts.link(owner, "dono", { name: "dono", tag: "1" }, token("dono"));
  accounts.link(owner, "smurf", { name: "smurf", tag: "2" }, { jar: { ssid: "x" } });
  const req = (session: string, conta?: string) => ({ headers: { cookie: `vb_session=${session}${conta ? `; vb_conta=${conta}` : ""}` } }) as IncomingMessage;
  const scoped = viewerOf(req(sessions.issue(owner, ["dono"]), "smurf"))!;
  assert.equal(scoped.owner, false, "entrar pela Riot não vira dono");
  assert.equal(scoped.puuid, "dono", "não troca pra uma conta que não provou");
  const full = viewerOf(req(sessions.issue(owner, null), "smurf"))!;
  assert.equal(full.owner, true);
  assert.equal(full.puuid, "smurf");
  assert.equal(viewerOf(req(sessions.issue(owner, ["sumiu"]))), null, "sessão sem conta visível não entra");
  assert.throws(() => accounts.link(accounts.createUser(), "smurf", { name: "smurf", tag: "2" }), /credenciais/, "não leva os cookies de outra pessoa");
  assert.equal(accounts.find("smurf")!.userId, owner);
});

test("login: sessão antiga do dono continua valendo", () => {
  const sessions = createSessions("token-a");
  const exp = String(Date.now() + 60_000);
  const key = createHmac("sha256", "token-a").update("valbot web session v1").digest();
  const legacy = `${exp}.${createHmac("sha256", key).update(exp).digest("base64url")}`;
  assert.deepEqual(sessions.read(legacy), { userId: LEGACY_OWNER, scope: null });
});

test("login: link da Riot com state e endereço colado", () => {
  const url = new URL(authorizeUrl("vb1.abc", true));
  assert.equal(url.searchParams.get("state"), "vb1.abc");
  assert.equal(url.searchParams.get("prompt"), "login");
  assert.equal(new URL(authorizeUrl("vb1.abc", false)).searchParams.get("prompt"), null);
  assert.deepEqual(parsePastedRedirect("https://playvalorant.com/opt_in#access_token=eyJ.x.y&scope=openid&expires_in=3600&state=vb1.abc"), { accessToken: "eyJ.x.y", expiresInSeconds: 3600 });
  assert.deepEqual(parsePastedRedirect("  https://playvalorant.com/opt_in#access_token=t  "), { accessToken: "t", expiresInSeconds: 3600 });
  assert.equal(parsePastedRedirect("https://playvalorant.com/opt_in#access_token=t&expires_in=999999999").expiresInSeconds, 3600, "não aceita token que nunca vence");
  assert.throws(() => parsePastedRedirect("https://playvalorant.com/pt-br/"), /access_token/);
});
