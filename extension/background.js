const VALBOT_URL = "https://valbot.vinivent.dev";
const RIOT_AUTH = "https://auth.riotgames.com/";
const RIOT_HOSTS = new Set(["playvalorant.com", "www.playvalorant.com"]);

async function startedHere(state) {
  const login = await chrome.cookies.get({ url: VALBOT_URL, name: "vb_login" });
  return login?.value === state;
}

async function deliver(state) {
  if (!(await startedHere(state))) throw new Error("Esse login não começou no VALBOT deste navegador. Volte no VALBOT e clique em entrar.");
  const cookies = await chrome.cookies.getAll({ url: RIOT_AUTH });
  if (!cookies.some((c) => c.name === "ssid")) throw new Error("A Riot não mandou a sessão. Tente entrar de novo.");
  const res = await fetch(`${VALBOT_URL}/api/login/riot`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ state, cookie: cookies.map((c) => `${c.name}=${c.value}`).join("; ") }),
  }).catch(() => {
    throw new Error("Não deu pra falar com o VALBOT. Confira a internet e tente de novo.");
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.next) throw new Error(body.error ?? `O VALBOT respondeu com erro (HTTP ${res.status}). Tente de novo.`);
  return { account: body.account, next: body.next };
}

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (message?.type !== "login" || sender.id !== chrome.runtime.id || !sender.url || !RIOT_HOSTS.has(new URL(sender.url).hostname)) return;
  deliver(String(message.state)).then(reply, (error) => reply({ error: error.message }));
  return true;
});

chrome.action.onClicked.addListener(() => chrome.tabs.create({ url: `${VALBOT_URL}/` }));
