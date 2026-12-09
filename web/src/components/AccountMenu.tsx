import { Check, ChevronDown, CircleUserRound, LogOut, Plus, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { type CSSProperties, useEffect, useId, useRef, useState } from "react";
import { toast } from "sonner";
import { type AccountInfo, type Me, removeAccount, request, switchAccount, useApi } from "../lib/api";
import { navigate } from "../lib/router";

function accessNote(account: AccountInfo, active: boolean): { text: string | null; expired: boolean } {
  if (account.expiresAt === null) return { text: active ? "Vendo agora" : null, expired: false };
  const minutes = Math.round((account.expiresAt - Date.now()) / 60_000);
  if (minutes <= 0) return { text: "Acesso de 1 hora acabou", expired: true };
  return { text: `Acesso de 1 hora · acaba em ${minutes} min`, expired: false };
}

async function logout() {
  await request("/api/session", { method: "DELETE" }).catch(() => {});
  navigate("/entrar");
}

export function AccountMenu() {
  const { data } = useApi<Me>("/api/me", 60_000);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    const escape = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  async function choose(account: AccountInfo) {
    const note = accessNote(account, false);
    if (note.expired) {
      setOpen(false);
      return navigate("/entrar?renovar=1");
    }
    if (account.puuid === data?.active) return setOpen(false);
    setBusy(account.puuid);
    try {
      await switchAccount(account.puuid);
      setOpen(false);
      toast.success(`Agora você está vendo ${account.name}#${account.tag}`);
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function remove(account: AccountInfo) {
    setBusy(account.puuid);
    try {
      const me = await removeAccount(account.puuid);
      if (!me.loggedOut) toast(`${account.name}#${account.tag} saiu do seu VALBOT`, { description: "Pra voltar com ela, é só adicionar de novo." });
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const accounts = data?.accounts ?? [];
  const current = accounts.find((a) => a.puuid === data?.active);

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={panelId}
        className={`inline-flex h-9 items-center gap-1 rounded-sm px-2 transition-colors hover:bg-bone/6 hover:text-bone ${open ? "bg-bone/6 text-bone" : "text-bone-dim"}`}
        title="Contas"
      >
        <CircleUserRound className="size-[18px]" aria-hidden />
        <ChevronDown className={`size-3.5 transition-transform duration-200 ${open ? "rotate-180" : ""}`} aria-hidden />
        <span className="sr-only">Contas{current ? `, vendo ${current.name}#${current.tag}` : ""}</span>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            id={panelId}
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6, transition: { duration: 0.12 } }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="chamfer absolute top-full right-0 z-40 mt-2 w-[320px] max-w-[calc(100vw-32px)] bg-night-850 py-2 shadow-[0_30px_80px_-20px_rgb(7_12_17/0.8)] ring-1 ring-bone/10 ring-inset"
            style={{ "--cut": "14px" } as CSSProperties}
          >
            <p className="px-4 pt-2 pb-2 text-[13px] font-600 tracking-[0.1em] text-bone-dim uppercase">Contas</p>
            <ul aria-label="Suas contas da Riot">
              {accounts.map((a) => {
                const active = a.puuid === data?.active;
                const note = accessNote(a, active);
                return (
                  <li key={a.puuid} className="group flex items-stretch">
                    <button
                      type="button"
                      onClick={() => choose(a)}
                      aria-current={active || undefined}
                      disabled={busy !== null}
                      className={`flex min-w-0 flex-1 items-center gap-3 py-2.5 pr-2 pl-4 text-left transition-colors disabled:opacity-60 ${active ? "" : "hover:bg-bone/5"}`}
                    >
                      <span className={`h-8 w-[3px] shrink-0 ${active ? "bg-red" : "bg-transparent"}`} aria-hidden />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[15px] text-bone">
                          {a.name}
                          <span className="text-bone-dim">#{a.tag}</span>
                        </span>
                        {note.text && (
                          <span className={`block truncate text-[13px] ${note.expired ? "text-bone-soft underline decoration-bone/30 underline-offset-4" : "text-bone-dim"}`}>
                            {note.expired ? "Acabou o acesso · entrar de novo" : note.text}
                          </span>
                        )}
                      </span>
                      {active && <Check className="size-4 shrink-0 text-red" aria-hidden />}
                    </button>
                    {accounts.length > 1 && (
                      <button
                        type="button"
                        onClick={() => remove(a)}
                        disabled={busy !== null}
                        aria-label={`Tirar ${a.name}#${a.tag} do VALBOT`}
                        title="Tirar do VALBOT"
                        className="mr-2 grid w-9 shrink-0 place-items-center text-bone-dim opacity-60 transition-[opacity,color,background-color] group-hover:opacity-100 hover:bg-bone/6 hover:text-bone focus-visible:opacity-100 disabled:opacity-30"
                      >
                        <X className="size-4" aria-hidden />
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
            <div className="mt-2 border-t border-bone/8 pt-2">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  navigate("/entrar?adicionar=1");
                }}
                className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-[15px] text-bone transition-colors hover:bg-bone/5"
              >
                <Plus className="size-[18px] text-bone-soft" aria-hidden />
                Adicionar outra conta
              </button>
              <button type="button" onClick={logout} className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-[15px] text-bone-soft transition-colors hover:bg-bone/5 hover:text-bone">
                <LogOut className="size-[18px]" aria-hidden />
                Sair do VALBOT
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
