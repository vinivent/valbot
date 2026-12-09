const VALBOT_URL = "https://valbot.vinivent.dev";
const RIOT_AUTH = "https://auth.riotgames.com/";
const pending = new Map();
const seen = new Set();

function stateOf(url) {
  const parsed = new URL(url);
  if (!parsed.pathname.startsWith("/opt_in")) return null;
  return new URLSearchParams(parsed.hash.slice(1)).get("state") ?? parsed.searchParams.get("state");
}

async function startedHere(state) {
  const login = await chrome.cookies.get({ url: VALBOT_URL, name: "vb_login" });
  return login?.value === state;
}

async function deliver(tabId, state) {
  try {
    if (!(await startedHere(state))) throw new Error("esse login não começou no valbot deste navegador. Volte no valbot e clique em entrar.");
    const cookies = await chrome.cookies.getAll({ url: RIOT_AUTH });
    if (!cookies.some((c) => c.name === "ssid")) throw new Error("a Riot não mandou o cookie da sessão (ssid). Tente entrar de novo.");
    const res = await fetch(`${VALBOT_URL}/api/login/riot`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ state, cookie: cookies.map((c) => `${c.name}=${c.value}`).join("; ") }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error ?? `o valbot respondeu HTTP ${res.status}`);
    if (body.next) {
      await chrome.tabs.update(tabId, { url: body.next });
      return null;
    }
    return { ok: true, message: `Conectado como ${body.account}. Pode fechar esta aba.` };
  } catch (error) {
    return { ok: false, message: `Não deu certo: ${error.message}` };
  }
}

function track(tabId, url) {
  const state = stateOf(url);
  if (!state?.startsWith("vb1.") || seen.has(state)) return;
  seen.add(state);
  const work = deliver(tabId, state).then((result) => {
    if (!result && pending.get(tabId) === work) pending.delete(tabId);
    return result;
  });
  pending.set(tabId, work);
}

const RIOT_PAGES = { url: [{ hostEquals: "playvalorant.com" }, { hostEquals: "www.playvalorant.com" }] };

chrome.webNavigation.onCommitted.addListener(({ tabId, frameId, url }) => frameId === 0 && track(tabId, url), RIOT_PAGES);

chrome.webNavigation.onCompleted.addListener(async ({ tabId, frameId, url }) => {
  if (frameId !== 0) return;
  track(tabId, url);
  const work = pending.get(tabId);
  if (!work) return;
  const result = await work;
  if (pending.get(tabId) === work) pending.delete(tabId);
  if (result) await chrome.scripting.executeScript({ target: { tabId }, func: showResult, args: [result.message, result.ok] }).catch(() => {});
}, RIOT_PAGES);

function showResult(message, ok) {
  document.title = "valbot";
  document.body.replaceChildren();
  document.body.style.cssText = "margin:0;background:#0f1923;min-height:100vh;display:grid;place-items:center";
  const p = document.createElement("p");
  p.textContent = message;
  p.style.cssText = `font:600 20px system-ui,sans-serif;max-width:560px;padding:0 16px;text-align:center;color:${ok ? "#7ee2a8" : "#ff8a8a"}`;
  document.body.appendChild(p);
}
