import { ArrowLeft, Download, ExternalLink, KeyRound, Link2, PlugZap, Puzzle } from "lucide-react";
import { motion } from "motion/react";
import { type FormEvent, type ReactNode, useState } from "react";
import mascot from "../assets/login-mascote.jpg";
import { GrainField } from "../components/GrainField";
import { type Eye, LedImage } from "../components/LedImage";
import { Mark } from "../components/Shell";
import { Button } from "../components/ui";
import { extensionVersion, invalidate, request, startRiotLogin } from "../lib/api";
import { Link, navigate, useSearch } from "../lib/router";

const COPY = {
  entrar: {
    label: "Entrar",
    title: "Sua loja, suas favoritas, suas partidas.",
    lead: "Entre com a sua conta da Riot. A senha você digita na página da própria Riot: o VALBOT nunca vê.",
  },
  adicionar: {
    label: "Nova conta",
    title: "Adicionar outra conta",
    lead: "A Riot vai pedir login: entre com a outra conta. Depois é só trocar pelo menu de contas, lá em cima.",
  },
  renovar: {
    label: "Sessão expirada",
    title: "Entrar de novo",
    lead: "A sessão da Riot dessa conta acabou. Entre de novo pela página da Riot. Se ela ainda lembrar de você, nem pede senha.",
  },
};

const label = "text-[13px] font-600 tracking-[0.1em] text-bone-dim uppercase";

const MIN_EXTENSION = [2, 1, 0];
const RELEASES = "https://github.com/vinivent/valbot/releases/latest";
const REPO = "https://github.com/vinivent/valbot";

const MASCOT_EYES: Eye[] = [
  { x: 446 / 1024, y: 820 / 1536, rx: 40 / 1024, ry: 34 / 1536 },
  { x: 620 / 1024, y: 849 / 1536, rx: 38 / 1024, ry: 28 / 1536 },
];

const measure = "mx-auto w-full max-w-[520px]";

const chip =
  "chamfer-sm inline-flex h-9 items-center gap-2 bg-night-800 px-3 text-[13px] font-600 text-bone-soft ring-1 ring-bone/12 transition-colors ring-inset hover:bg-night-700 hover:text-bone";

function GitHubMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden className={className}>
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
    </svg>
  );
}

function outdated(version: string) {
  const parts = version.split(".").map(Number);
  const i = MIN_EXTENSION.findIndex((n, k) => (parts[k] || 0) !== n);
  return i !== -1 && (parts[i] || 0) < (MIN_EXTENSION[i] ?? 0);
}

function Field({ id, icon, error, className = "", children }: { id: string; icon: ReactNode; error: boolean; className?: string; children: ReactNode }) {
  return (
    <div id={`${id}-campo`} className={`chamfer-sm flex h-12 min-w-0 items-center ${className} bg-night-800 ring-inset focus-within:ring-2 focus-within:ring-red ${error ? "ring-2 ring-red" : "ring-1 ring-bone/12"}`}>
      <span className="ml-3.5 shrink-0 text-bone-dim">{icon}</span>
      {children}
    </div>
  );
}

function Step({ n, title, last, children }: { n: number; title: string; last?: boolean; children: ReactNode }) {
  return (
    <li className="relative grid grid-cols-[28px_minmax(0,1fr)] gap-x-4">
      <span className="num grid size-7 place-items-center bg-night-700 font-display text-[16px] font-700 text-bone" aria-hidden>
        {n}
      </span>
      {!last && <span aria-hidden className="absolute top-9 bottom-[-28px] left-[13.5px] w-px bg-bone/10" />}
      <div className="min-w-0">
        <p className="pt-0.5 text-[15px] font-600 text-bone">{title}</p>
        <div className="mt-4">{children}</div>
      </div>
    </li>
  );
}

function ExtensionHelp({ old }: { old: string | null }) {
  return (
    <details className="group border-t border-bone/8 pt-6" open={!!old}>
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-[15px] text-bone [&::-webkit-details-marker]:hidden">
        <span className="flex items-center gap-2.5">
          <PlugZap className="size-[18px] text-bone-soft" aria-hidden />
          {old ? "Atualize a extensão do VALBOT" : "Melhor com a extensão do VALBOT"}
        </span>
        <span className="shrink-0 text-[13px] whitespace-nowrap text-bone-soft underline decoration-bone/30 underline-offset-4 group-open:hidden">Ver como</span>
      </summary>
      <div className="mt-4 text-[14px] leading-relaxed text-bone-soft">
        <p>
          {old
            ? `A versão instalada (${old}) não entra mais. Remova ela em chrome://extensions e instale a nova; enquanto isso, entre pelos passos acima.`
            : "No Chrome, Edge ou Brave do computador, a extensão leva a sessão da Riot sozinha: entrar vira um clique e o acesso dura semanas, não 1 hora."}
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
          <a
            href={`${RELEASES}/download/valbot-extensao.zip`}
            className="chamfer-sm inline-flex h-10 items-center gap-2 bg-night-700/70 px-4 font-display text-[15px] font-600 tracking-[0.06em] text-bone uppercase ring-1 ring-bone/12 transition-[background-color,transform] duration-150 ring-inset hover:bg-night-600 active:scale-[0.97]"
          >
            <Download className="size-4" aria-hidden />
            Baixar a extensão
          </a>
          <a
            href={RELEASES}
            target="_blank"
            rel="noopener"
            className="inline-flex items-center gap-1.5 text-[13px] text-bone-soft underline decoration-bone/30 underline-offset-4 transition-colors hover:text-bone hover:decoration-bone"
          >
            Novidades e passo a passo
            <ExternalLink className="size-3.5" aria-hidden />
          </a>
        </div>
        <ol className="mt-4 list-decimal space-y-1.5 pl-5 marker:text-bone-dim">
          <li>Descompacte o arquivo baixado.</li>
          <li>
            Abra <span className="text-bone">chrome://extensions</span> (no Edge, <span className="text-bone">edge://extensions</span>) e ligue o modo do desenvolvedor.
          </li>
          <li>
            Clique em <span className="text-bone">Carregar sem compactação</span> e escolha a pasta <span className="text-bone">valbot-extensao</span>.
          </li>
          <li>Volte aqui e recarregue a página.</li>
        </ol>
      </div>
    </details>
  );
}

function TokenLogin() {
  const [open, setOpen] = useState(false);
  const [token, setToken] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!token.trim()) return setError("Cole o token do VALBOT.");
    setBusy(true);
    setError(null);
    try {
      await request("/api/session", { method: "POST", json: { token: token.trim() } });
      invalidate("/api/");
      navigate("/", true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!open)
    return (
      <p className="text-[14px] text-bone-dim">
        É o dono do bot? Peça <span className="text-bone-soft">/painel</span> no chat ou{" "}
        <button type="button" onClick={() => setOpen(true)} className="text-bone-soft underline decoration-bone/30 underline-offset-4 transition-colors hover:text-bone hover:decoration-bone">
          entre com o token
        </button>
        .
      </p>
    );

  return (
    <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
      <label htmlFor="token" className={label}>
        Token do VALBOT
      </label>
      <div className="flex flex-col gap-3 @[30rem]:flex-row">
        <Field id="token" icon={<KeyRound className="size-[18px]" aria-hidden />} error={!!error} className="@[30rem]:flex-1">
          <input
            id="token"
            type="password"
            autoComplete="current-password"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            aria-invalid={!!error}
            aria-describedby={error ? "token-erro" : undefined}
            className="h-full min-w-0 flex-1 bg-transparent px-3 text-[16px] text-bone outline-none placeholder:text-bone-dim"
            placeholder="VALBOT_TOKEN"
          />
        </Field>
        <Button type="submit" variant="ghost" loading={busy} className="h-12 shrink-0 @[30rem]:px-6">
          Entrar com o token
        </Button>
      </div>
      {error && (
        <p id="token-erro" role="alert" className="text-[14px] text-red">
          {error}
        </p>
      )}
    </form>
  );
}

export function LoginPage() {
  const search = useSearch();
  const mode = search.has("adicionar") ? "adicionar" : search.has("renovar") ? "renovar" : "entrar";
  const installed = extensionVersion();
  const old = installed && outdated(installed) ? installed : null;
  const extension = old ? null : installed;
  const [opened, setOpened] = useState(false);
  const [address, setAddress] = useState("");
  const [busy, setBusy] = useState<"riot" | "colar" | null>(null);
  const [error, setError] = useState<string | null>(
    search.get("erro") ?? (search.has("falhou") ? "O login não terminou. Comece de novo por aqui." : search.has("expirado") ? "Esse link já foi usado ou passou dos 10 minutos. Peça /painel de novo no chat." : null),
  );

  async function riot() {
    setBusy("riot");
    setError(null);
    try {
      const url = await startRiotLogin(mode === "adicionar");
      if (extension) return window.location.assign(url);
      window.open(url, "_blank", "noopener");
      setOpened(true);
      setBusy(null);
    } catch (err) {
      setError((err as Error).message);
      setBusy(null);
    }
  }

  async function paste(e: FormEvent) {
    e.preventDefault();
    if (!address.trim()) return setError("Cole o endereço da página em que a Riot parou.");
    setBusy("colar");
    setError(null);
    try {
      await request("/api/login/token", { method: "POST", json: { url: address.trim() } });
      invalidate("/api/");
      navigate("/", true);
    } catch (err) {
      setError((err as Error).message);
      setBusy(null);
    }
  }

  const errorBox = error && (
    <p role="alert" className="mt-5 border border-red/40 bg-red/8 px-3 py-2 text-[14px] leading-snug text-bone">
      {error}
    </p>
  );

  return (
    <div className="relative isolate grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)]">
      <GrainField />
      <div className="flex min-w-0 flex-col bg-night-900/90 px-5 pt-5 pb-6 sm:px-10 sm:pt-8 lg:px-14 xl:px-20">
        <header className={`${measure} flex items-center justify-between gap-4`}>
          <div className="flex items-center gap-2.5">
            <Mark className="size-9" />
            <span className="font-display text-[24px] leading-none font-700 tracking-[0.08em] uppercase">VALBOT</span>
          </div>
          <div className="flex items-center gap-2">
            {mode !== "entrar" && (
              <Link href="/" className="mr-2 inline-flex items-center gap-1.5 text-[14px] text-bone-soft transition-colors hover:text-bone">
                <ArrowLeft className="size-4" aria-hidden />
                Voltar
              </Link>
            )}
            <a href={REPO} target="_blank" rel="noopener" aria-label="Código do VALBOT no GitHub" className={`${chip} w-9 justify-center px-0`}>
              <GitHubMark className="size-4" />
            </a>
            {mode === "entrar" && (
              <a href={RELEASES} target="_blank" rel="noopener" className={`${chip} hidden sm:inline-flex`}>
                <Puzzle className="size-4" aria-hidden />
                Extensão
              </a>
            )}
          </div>
        </header>

        <div className="-mx-5 mt-5 border-y border-bone/8 sm:-mx-10 sm:mt-8 lg:hidden">
          <LedImage src={mascot} eyes={MASCOT_EYES} focus={[0.5, 0.6]} className="h-[240px] sm:h-[320px]" />
        </div>

        <motion.main
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
          className={`${measure} @container flex flex-1 flex-col justify-center py-10 lg:py-12`}
        >
          <div>
            <p className={label}>{COPY[mode].label}</p>
            <h1 className="mt-5 font-display text-[40px] leading-[0.92] font-700 uppercase sm:text-[48px]">{COPY[mode].title}</h1>
            <p className="mt-5 text-[16px] leading-relaxed text-bone-soft">{COPY[mode].lead}</p>
            {errorBox}

            {extension ? (
              <div className="mt-10">
                <Button onClick={riot} loading={busy === "riot"} className="h-12 w-full text-[17px]" icon={<ExternalLink className="size-[18px]" aria-hidden />}>
                  Entrar com a Riot
                </Button>
                <p className="mt-3 text-[13px] text-bone-dim">Extensão do VALBOT ativa: a Riot te devolve pra cá sozinha.</p>
              </div>
            ) : (
              <ol className="mt-10 flex flex-col gap-9">
                <Step n={1} title="Entre na página da Riot">
                  <Button
                    onClick={riot}
                    variant={opened ? "ghost" : "primary"}
                    loading={busy === "riot"}
                    className="h-12 w-full"
                    icon={<ExternalLink className="size-[18px]" aria-hidden />}
                  >
                    {opened ? "Abrir de novo" : "Abrir o login da Riot"}
                  </Button>
                  <p className="mt-3 text-[13px] leading-snug text-bone-dim">Abre numa aba nova. Quando terminar, a Riot para numa página do VALORANT com erro 404. É essa mesma.</p>
                </Step>
                <Step n={2} title="Cole aqui o endereço dessa página" last>
                  <form onSubmit={paste} className="flex flex-col gap-3 @[30rem]:flex-row" noValidate>
                    <label htmlFor="endereco" className="sr-only">
                      Endereço da página em que a Riot parou
                    </label>
                    <Field id="endereco" icon={<Link2 className="size-[18px]" aria-hidden />} error={false} className="@[30rem]:flex-1">
                      <input
                        id="endereco"
                        type="url"
                        inputMode="url"
                        autoComplete="off"
                        spellCheck={false}
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        className="h-full min-w-0 flex-1 bg-transparent px-3 text-[16px] text-bone outline-none placeholder:text-bone-dim"
                        placeholder="https://playvalorant.com/opt_in#..."
                      />
                    </Field>
                    <Button type="submit" variant={opened ? "primary" : "ghost"} loading={busy === "colar"} className="h-12 shrink-0 @[30rem]:px-7">
                      Entrar
                    </Button>
                  </form>
                  <p className="mt-3 text-[13px] leading-snug text-bone-dim">Copie o endereço inteiro da barra do navegador. Esse jeito vale 1 hora.</p>
                </Step>
              </ol>
            )}

            {(!extension || mode === "entrar") && (
              <div className="mt-12 flex flex-col gap-6">
                {!extension && <ExtensionHelp old={old} />}
                {mode === "entrar" && (
                  <div className="border-t border-bone/8 pt-6">
                    <TokenLogin />
                  </div>
                )}
              </div>
            )}
          </div>
        </motion.main>

        <footer className={`${measure} text-[12px] leading-snug text-bone-dim`}>O VALBOT não é afiliado à Riot Games. Sua senha fica só na página da Riot.</footer>
      </div>

      <aside className="sticky top-0 hidden h-dvh min-h-[560px] self-start border-l border-bone/8 lg:block">
        <LedImage src={mascot} eyes={MASCOT_EYES} focus={[0.5, 0.62]} className="size-full" />
      </aside>
    </div>
  );
}
