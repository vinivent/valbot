// Quando o login da Riot termina, ela manda a aba pra playvalorant.com/<idioma>/opt_in (página que dá 404).
// Nessa hora a gente lê os cookies que o navegador mandaria pra auth.riotgames.com e entrega pra VPS.
import { VALBOT_TOKEN, VALBOT_URL } from "./config.js";

const RIOT_AUTH = "https://auth.riotgames.com/";
const handled = new Set();

chrome.webNavigation.onCompleted.addListener(
  async ({ tabId, frameId, url }) => {
    if (frameId !== 0 || !url.includes("opt_in")) return;
    const key = `${tabId}:${url}`;
    if (handled.has(key)) return;
    handled.add(key);

    let message;
    let ok = false;
    try {
      const cookies = await chrome.cookies.getAll({ url: RIOT_AUTH });
      if (!cookies.some((c) => c.name === "ssid")) throw new Error("a Riot não mandou o cookie da sessão (ssid). Abra o link de login de novo.");
      const cookie = cookies.map((c) => `${c.name}=${c.value}`).join("; ");
      const res = await fetch(`${VALBOT_URL.replace(/\/$/, "")}/cookie`, {
        method: "POST",
        headers: { Authorization: `Bearer ${VALBOT_TOKEN}`, "Content-Type": "application/json" },
        body: JSON.stringify({ cookie }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? `a VPS respondeu HTTP ${res.status}`);
      message = `Conectado como ${body.account}. Pode fechar esta aba.`;
      ok = true;
    } catch (error) {
      message = `Não deu certo: ${error.message}`;
    }
    await chrome.scripting.executeScript({ target: { tabId }, func: showResult, args: [message, ok] }).catch(() => {});
  },
  { url: [{ hostSuffix: "playvalorant.com" }] },
);

// Roda dentro da aba: troca o 404 da Riot pelo resultado.
function showResult(message, ok) {
  document.title = "valbot";
  document.body.replaceChildren();
  document.body.style.cssText = "margin:0;background:#0f1923;min-height:100vh;display:grid;place-items:center";
  const p = document.createElement("p");
  p.textContent = `${ok ? "✅" : "❌"} ${message}`;
  p.style.cssText = `font:600 20px system-ui,sans-serif;max-width:560px;padding:0 16px;text-align:center;color:${ok ? "#7ee2a8" : "#ff8a8a"}`;
  document.body.appendChild(p);
}
