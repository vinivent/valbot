import { CircleCheck, Info, LoaderCircle, OctagonX, Plug, RefreshCw, TriangleAlert } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { type ButtonHTMLAttributes, type CSSProperties, type ReactNode, useEffect, useState } from "react";
import { Toaster as Sonner, type ToasterProps } from "sonner";
import { type Disconnected, invalidate, type LoginState, request } from "../lib/api";
import { formatClock, formatNumber } from "../lib/format";
import { HOUSE_MESH, Mesh } from "./Mesh";

export function Button({
  variant = "primary",
  loading,
  icon,
  children,
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "quiet"; loading?: boolean; icon?: ReactNode }) {
  const styles = {
    primary: "chamfer-sm bg-red text-night-950 hover:bg-[#ff5c69] active:bg-red-deep disabled:bg-night-700 disabled:text-bone-dim",
    ghost: "chamfer-sm bg-night-700/70 text-bone ring-1 ring-inset ring-bone/12 hover:bg-night-600 active:bg-night-700 disabled:text-bone-dim",
    quiet: "text-bone-soft hover:text-bone hover:bg-bone/6 active:bg-bone/10 rounded-sm",
  }[variant];
  return (
    <button
      type="button"
      className={`inline-flex h-10 items-center justify-center gap-2 px-4 font-display text-[15px] font-600 tracking-[0.06em] uppercase transition-[color,background-color,transform] duration-150 ease-out-expo select-none active:scale-[0.97] disabled:cursor-not-allowed disabled:active:scale-100 ${styles} ${className}`}
      disabled={loading || props.disabled}
      {...props}
    >
      {loading ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : icon}
      {children}
    </button>
  );
}

export function Price({ amount, icon, className = "", strike }: { amount: number | null; icon: string; className?: string; strike?: boolean }) {
  if (amount === null) return <span className={`text-bone-dim ${className}`}>Preço indisponível</span>;
  return (
    <span className={`num inline-flex items-center gap-1.5 ${strike ? "text-bone-dim line-through decoration-bone-dim/70" : ""} ${className}`}>
      {!strike && <img src={icon} alt="" className="size-[1em] opacity-90" />}
      {amount === 0 ? "Grátis" : formatNumber(amount)}
      <span className="sr-only">VP</span>
    </span>
  );
}

export function SectionHeader({ title, aside, id }: { title: string; aside?: ReactNode; id?: string }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
      <h2 id={id} className="font-display text-[28px] leading-none font-700 tracking-[0.02em] text-bone uppercase sm:text-[32px]">
        {title}
      </h2>
      {aside}
    </div>
  );
}

export function PageTitle({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="chamfer relative mb-8 overflow-hidden sm:mb-10" style={{ "--cut": "24px" } as CSSProperties}>
      <Mesh colors={HOUSE_MESH.colors} base={HOUSE_MESH.base} />
      <div className="absolute inset-0 bg-linear-to-t from-night-900/85 via-night-900/35 to-transparent" />
      <div className="relative flex min-h-[140px] flex-wrap items-end justify-between gap-x-8 gap-y-3 px-5 py-6 sm:px-8 sm:py-7">
        <h1 className="font-display text-[44px] leading-[0.9] font-700 tracking-[0.01em] uppercase sm:text-[60px]">{title}</h1>
        {children}
      </div>
    </header>
  );
}

export function Countdown({ seconds, total, label }: { seconds: number | null; total: number; label: string }) {
  if (seconds === null) return null;
  const left = Math.min(1, seconds / total);
  return (
    <div className="flex w-full flex-col items-start gap-2 sm:w-auto sm:min-w-[220px] sm:items-end">
      <div className="flex items-baseline gap-2.5">
        <span className="text-[13px] font-500 tracking-[0.08em] text-bone-dim uppercase">{label}</span>
        <span className="num font-display text-[26px] leading-none font-600 tracking-[0.04em]" aria-live="off">
          <RollingText text={formatClock(seconds)} />
        </span>
      </div>
      <div className="relative h-[3px] w-full overflow-hidden bg-bone/10" role="presentation">
        <motion.div
          className="absolute inset-y-0 left-0 bg-red"
          initial={false}
          animate={{ width: `${left * 100}%` }}
          transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
        />
      </div>
    </div>
  );
}

export function RollingText({ text }: { text: string }) {
  return (
    <span className="inline-flex" aria-label={text}>
      {[...text].map((ch, i) =>
        /\d/.test(ch) ? (
          <span key={i} className="relative inline-flex overflow-hidden" aria-hidden>
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span
                key={ch}
                initial={{ y: "-70%", opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: "70%", opacity: 0 }}
                transition={{ duration: 0.38, ease: [0.16, 1, 0.3, 1] }}
                className="inline-block"
              >
                {ch}
              </motion.span>
            </AnimatePresence>
          </span>
        ) : (
          <span key={i} aria-hidden className="whitespace-pre">
            {ch}
          </span>
        ),
      )}
    </span>
  );
}

export function StarBurst({ play }: { play: number }) {
  if (!play) return null;
  return (
    <span key={play} className="pointer-events-none absolute top-1/2 left-1/2 size-0" aria-hidden>
      {Array.from({ length: 8 }, (_, i) => (
        <span key={i} className="absolute top-0 left-0" style={{ rotate: `${i * 45 + 22.5}deg` }}>
          <motion.span
            className="absolute -top-px left-0 block h-[2px] w-[7px] origin-left bg-red"
            initial={{ x: 6, scaleX: 0.3, opacity: 1 }}
            animate={{ x: 17, scaleX: 1, opacity: 0 }}
            transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
          />
        </span>
      ))}
    </span>
  );
}

export function Toaster(props: ToasterProps) {
  return (
    <Sonner
      theme="dark"
      position="bottom-right"
      className="toaster group [--toast-bottom:calc(5rem+env(safe-area-inset-bottom))] md:[--toast-bottom:1.5rem]"
      offset={{ bottom: "var(--toast-bottom)" }}
      mobileOffset={{ bottom: "var(--toast-bottom)" }}
      icons={{
        success: <CircleCheck className="size-4 text-ok" />,
        info: <Info className="size-4" />,
        warning: <TriangleAlert className="size-4 text-warn" />,
        error: <OctagonX className="size-4 text-red" />,
        loading: <LoaderCircle className="size-4 animate-spin" />,
      }}
      toastOptions={{ classNames: { description: "text-bone-soft!" } }}
      style={
        {
          "--normal-bg": "var(--color-night-800)",
          "--normal-text": "var(--color-bone)",
          "--normal-border": "color-mix(in oklab, var(--color-bone) 10%, transparent)",
          "--border-radius": "0px",
          fontFamily: "var(--font-sans)",
        } as CSSProperties
      }
      {...props}
    />
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div aria-hidden className={`animate-pulse bg-night-800 ${className}`} />;
}

export function ErrorPanel({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex flex-col items-start gap-4 border border-red/30 bg-red/6 p-6">
      <p className="max-w-[60ch] text-[15px] text-bone">{message}</p>
      {onRetry && (
        <Button variant="ghost" icon={<RefreshCw className="size-4" aria-hidden />} onClick={onRetry}>
          Tentar de novo
        </Button>
      )}
    </div>
  );
}

export function RiotDisconnected({ state }: { state: Disconnected }) {
  const [login, setLogin] = useState<LoginState>(state.login);
  const [busy, setBusy] = useState(false);
  const waiting = login.status === "pending";

  useEffect(() => {
    if (!waiting) return;
    const started = Date.now();
    const id = setInterval(async () => {
      const next = await request<LoginState>("/api/riot/status").catch(() => null);
      if (next) setLogin(next);
      if (next?.account) {
        clearInterval(id);
        invalidate("/api/");
      }
      if (Date.now() - started > 5 * 60_000) clearInterval(id);
    }, 3000);
    return () => clearInterval(id);
  }, [waiting]);

  async function connect() {
    setBusy(true);
    try {
      const { link } = await request<{ link: string }>("/api/riot/login", { method: "POST" });
      window.open(link, "_blank", "noopener");
      setLogin({ status: "pending", since: Date.now() });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative overflow-hidden border border-bone/10 bg-night-850 p-6 sm:p-8">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex max-w-[56ch] gap-4">
          <Plug className="mt-1 size-6 shrink-0 text-red" aria-hidden />
          <div>
            <h2 className="font-display text-[24px] leading-tight font-700 uppercase">Conta da Riot desconectada</h2>
            <p className="mt-2 text-[15px] leading-relaxed text-bone-soft">
              {waiting
                ? "Faça o login na aba que abriu. Com a extensão do valbot instalada nesse navegador, esta página atualiza sozinha quando conectar."
                : "O cookie da Riot expirou. Reconecte pelo login da própria Riot: a senha nunca passa pelo valbot."}
            </p>
            {login.error && <p className="mt-2 text-[14px] text-red">Última tentativa: {login.error}</p>}
          </div>
        </div>
        <Button onClick={connect} loading={busy || waiting} className="shrink-0">
          {waiting ? "Esperando o login" : "Reconectar"}
        </Button>
      </div>
    </div>
  );
}
