(() => {
  if (!/^\/(?:[a-z]{2}-[a-z]{2}\/)?opt_in\/?$/i.test(location.pathname)) return;
  const state = new URLSearchParams(location.hash.slice(1)).get("state") ?? new URLSearchParams(location.search).get("state");
  if (!state?.startsWith("vb1.")) return;

  const VALBOT_URL = "https://valbot.vinivent.dev";
  const asset = (path) => chrome.runtime.getURL(path);

  for (const [family, weight, file] of [
    ["valbot-sans", "400", "barlow-400"],
    ["valbot-sans", "600", "barlow-600"],
    ["valbot-display", "600", "barlow-condensed-600"],
    ["valbot-display", "700", "barlow-condensed-700"],
  ]) {
    const face = new FontFace(family, `url(${asset(`fonts/${file}.woff2`)})`, { weight, display: "swap" });
    document.fonts.add(face);
    face.load().catch(() => {});
  }

  const CSS = `
    :host { all: initial; position: fixed; inset: 0; z-index: 2147483647; display: grid; place-items: center; padding: 40px 16px; overflow: auto;
      --night-950: #070c11; --night-900: #0b131a; --night-700: #1d2b38; --bone: #ece8e1; --bone-soft: #c9c5bd; --bone-dim: #959891;
      --red: #ff4655; --red-deep: #c8303e; --plum: #6b2d5c; --ember: #ff8a4c; --ease: cubic-bezier(0.16, 1, 0.3, 1);
      --display: "valbot-display", "valbot-sans", ui-sans-serif, sans-serif;
      background: var(--night-900); color: var(--bone); color-scheme: dark;
      font: 400 15px/1.6 "valbot-sans", ui-sans-serif, system-ui, sans-serif; -webkit-font-smoothing: antialiased; }
    * { box-sizing: border-box; }
    [hidden] { display: none !important; }
    .ground { position: fixed; inset: 0; overflow: hidden; background: var(--night-900); }
    .ground i { position: absolute; left: calc(var(--x) - var(--w) / 2); top: calc(var(--y) - var(--h) / 2); width: var(--w); height: var(--h);
      background: radial-gradient(closest-side, var(--c), transparent); opacity: var(--o); animation: drift var(--t) ease-in-out var(--d) infinite; }
    .ground i:nth-child(1) { --c: var(--plum); --x: 10%; --y: 24%; --w: 80vw; --h: 75vh; --o: 0.3; --t: 24s; --d: 0s; --ax: 34vw; --ay: 18vh; --bx: 12vw; --by: 40vh; }
    .ground i:nth-child(2) { --c: var(--red); --x: 92%; --y: 6%; --w: 58vw; --h: 55vh; --o: 0.13; --t: 21s; --d: -7s; --ax: -30vw; --ay: 26vh; --bx: -8vw; --by: 48vh; }
    .ground i:nth-child(3) { --c: #21405c; --x: 26%; --y: 100%; --w: 78vw; --h: 60vh; --o: 0.4; --t: 27s; --d: -16s; --ax: 38vw; --ay: -22vh; --bx: 8vw; --by: -44vh; }
    .ground i:nth-child(4) { --c: var(--ember); --x: 84%; --y: 90%; --w: 50vw; --h: 46vh; --o: 0.08; --t: 19s; --d: -11s; --ax: -36vw; --ay: -14vh; --bx: -14vw; --by: -38vh; }
    .ground::before, .ground::after { content: ""; position: absolute; inset: 0; background-image: var(--grain); background-size: 200px; }
    .ground::before { opacity: 0.03; }
    .ground::after { opacity: 0.2; mix-blend-mode: overlay; }
    @media (max-resolution: 1.5dppx) { .ground::before { opacity: 0.02; } .ground::after { opacity: 0.14; } }
    @keyframes drift { 33% { transform: translate(var(--ax), var(--ay)) scale(1.18); } 66% { transform: translate(var(--bx), var(--by)) scale(0.88); } }
    .card { position: relative; width: 100%; max-width: 460px; padding: 28px; background: rgb(11 19 26 / 0.92); box-shadow: inset 0 0 0 1px rgb(236 232 225 / 0.1);
      clip-path: polygon(0 0, calc(100% - 24px) 0, 100% 24px, 100% 100%, 0 100%); animation: enter 0.7s var(--ease) both; }
    @media (min-width: 640px) { .card { padding: 36px; } }
    section { animation: enter 0.5s var(--ease) both; }
    @keyframes enter { from { opacity: 0; transform: translateY(14px); } }
    .brand { display: flex; align-items: center; gap: 12px; }
    .brand img { width: 44px; height: 44px; }
    .brand span { font: 700 30px/1 var(--display); letter-spacing: 0.08em; text-transform: uppercase; }
    h1 { margin: 32px 0 0; font: 700 34px/0.95 var(--display); text-transform: uppercase; }
    .lead { margin: 12px 0 0; color: var(--bone-soft); }
    .lead b { color: var(--bone); font-weight: 600; }
    .alert { margin: 20px 0 0; padding: 8px 12px; border: 1px solid rgb(255 70 85 / 0.4); background: rgb(255 70 85 / 0.08); font-size: 14px; line-height: 1.375; }
    .button { margin-top: 28px; display: flex; align-items: center; justify-content: center; gap: 8px; height: 48px; padding: 0 16px;
      background: var(--red); color: var(--night-950); font: 600 17px/1 var(--display); letter-spacing: 0.06em; text-transform: uppercase; text-decoration: none;
      clip-path: polygon(0 0, calc(100% - 8px) 0, 100% 8px, 100% 100%, 0 100%); transition: background-color 150ms var(--ease), transform 150ms var(--ease);
      user-select: none; cursor: pointer; }
    a.button:hover { background: #ff5c69; }
    a.button:active { background: var(--red-deep); transform: scale(0.97); }
    a.button:focus-visible { outline: none; box-shadow: inset 0 0 0 2px var(--night-950); }
    .button.busy { background: var(--night-700); color: var(--bone-dim); cursor: default; }
    .button svg { width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; animation: spin 0.9s linear infinite; }
    @keyframes spin { to { transform: rotate(360deg); } }
    .note { margin: 14px 0 0; font-size: 13px; line-height: 1.4; color: var(--bone-dim); }
    @media (prefers-reduced-motion: reduce) { .ground i, .card, section { animation: none; } }
  `;

  const host = document.createElement("valbot-login");
  const root = host.attachShadow({ mode: "closed" });
  root.innerHTML = `
    <style>${CSS}</style>
    <div class="ground" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
    <main class="card" role="dialog" aria-modal="true" aria-labelledby="titulo">
      <div class="brand"><img src="${asset("icon128.png")}" alt="" width="44" height="44"><span>VALBOT</span></div>
      <section data-view="entrando">
        <h1 id="titulo">Entrando no VALBOT</h1>
        <p class="lead">A Riot já confirmou o login. Só falta levar a sessão pro VALBOT.</p>
        <div class="button busy" role="status"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12a9 9 0 1 1-6.22-8.56"/></svg>Conectando</div>
      </section>
      <section data-view="pronto" hidden>
        <h1>Tudo pronto</h1>
        <p class="lead">A conta <b data-account></b> já está no VALBOT.</p>
        <a class="button" data-next>Acessar o VALBOT</a>
      </section>
      <section data-view="erro" hidden>
        <h1>Não deu pra entrar</h1>
        <p class="lead">Nada foi salvo. Volte no VALBOT e comece o login de novo por lá.</p>
        <p class="alert" role="alert" data-error></p>
        <a class="button" href="${VALBOT_URL}/entrar">Voltar pro VALBOT</a>
      </section>
      <p class="note">Sua senha fica só na página da Riot. A extensão leva apenas a sessão pro VALBOT.</p>
    </main>`;

  const size = 200 * Math.min(Math.max(Math.round(devicePixelRatio || 1), 1), 2);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const context = canvas.getContext("2d");
  const noise = context.createImageData(size, size);
  for (let i = 0; i < noise.data.length; i += 4) {
    const v = Math.random() * 255;
    noise.data[i] = noise.data[i + 1] = noise.data[i + 2] = v;
    noise.data[i + 3] = 255;
  }
  context.putImageData(noise, 0, 0);
  root.querySelector(".ground").style.setProperty("--grain", `url(${canvas.toDataURL()})`);

  const mount = () => {
    if (!host.isConnected) document.documentElement.append(host);
    document.title = "VALBOT";
  };
  mount();
  new MutationObserver(mount).observe(document.documentElement, { childList: true });

  function show(view) {
    for (const section of root.querySelectorAll("section")) {
      const active = section.dataset.view === view;
      section.hidden = !active;
      section.querySelector("h1").id = active ? "titulo" : "";
    }
    root.querySelector(`[data-view="${view}"] a.button`)?.focus();
  }

  const minimum = new Promise((resolve) => setTimeout(resolve, 900));
  const login = chrome.runtime
    .sendMessage({ type: "login", state })
    .catch(() => ({ error: "A extensão não respondeu. Recarregue esta página ou volte no VALBOT e entre de novo." }));

  Promise.all([login, minimum]).then(([result]) => {
    if (result?.next) {
      root.querySelector("[data-account]").textContent = result.account;
      root.querySelector("[data-next]").href = result.next;
      show("pronto");
    } else {
      root.querySelector("[data-error]").textContent = result?.error ?? "Algo deu errado. Volte no VALBOT e entre de novo.";
      show("erro");
    }
  });
})();
