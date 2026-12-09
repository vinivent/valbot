const VALBOT_URL = "https://valbot.vinivent.dev";
const RIOT_AUTH = "https://auth.riotgames.com/";
const seen = new Set();

function stateOf(url) {
  const parsed = new URL(url);
  if (!/^\/(?:[a-z]{2}-[a-z]{2}\/)?opt_in\/?$/i.test(parsed.pathname)) return null;
  return new URLSearchParams(parsed.hash.slice(1)).get("state") ?? parsed.searchParams.get("state");
}

async function startedHere(state) {
  const login = await chrome.cookies.get({ url: VALBOT_URL, name: "vb_login" });
  return login?.value === state;
}

function show(tabId, error) {
  const query = error ? `?erro=${encodeURIComponent(error)}` : "";
  return chrome.tabs.update(tabId, { url: chrome.runtime.getURL(`page.html${query}`) });
}

async function deliver(state) {
  if (!(await startedHere(state))) throw new Error("Esse login não começou no valbot deste navegador. Volte no valbot e clique em entrar.");
  const cookies = await chrome.cookies.getAll({ url: RIOT_AUTH });
  if (!cookies.some((c) => c.name === "ssid")) throw new Error("A Riot não mandou a sessão. Tente entrar de novo.");
  const res = await fetch(`${VALBOT_URL}/api/login/riot`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ state, cookie: cookies.map((c) => `${c.name}=${c.value}`).join("; ") }),
  }).catch(() => {
    throw new Error("Não deu pra falar com o valbot. Confira a internet e tente de novo.");
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.next) throw new Error(body.error ?? `O valbot respondeu com erro (HTTP ${res.status}). Tente de novo.`);
  return body.next;
}

function track(tabId, url) {
  const state = stateOf(url);
  if (!state?.startsWith("vb1.") || seen.has(state)) return;
  seen.add(state);
  show(tabId).catch(() => {});
  deliver(state).then(
    (next) => chrome.tabs.update(tabId, { url: next }),
    (error) => show(tabId, error.message),
  ).catch(() => {});
}

const RIOT_PAGES = { url: [{ hostEquals: "playvalorant.com" }, { hostEquals: "www.playvalorant.com" }] };

chrome.webNavigation.onCommitted.addListener(({ tabId, frameId, url }) => frameId === 0 && track(tabId, url), RIOT_PAGES);
chrome.webNavigation.onCompleted.addListener(({ tabId, frameId, url }) => frameId === 0 && track(tabId, url), RIOT_PAGES);
