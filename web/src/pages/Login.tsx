import { KeyRound } from "lucide-react";
import { motion } from "motion/react";
import { type CSSProperties, type FormEvent, useState } from "react";
import { HOUSE_MESH, Mesh } from "../components/Mesh";
import { Mark } from "../components/Shell";
import { Button } from "../components/ui";
import { request } from "../lib/api";
import { navigate, useSearch } from "../lib/router";

export function LoginPage() {
  const expired = useSearch().has("expirado");
  const [token, setToken] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!token.trim()) return setError("Cole o token do valbot.");
    setBusy(true);
    setError(null);
    try {
      await request("/api/session", { method: "POST", json: { token: token.trim() } });
      navigate("/", true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative grid min-h-dvh place-items-center overflow-hidden px-4 py-10">
      <Mesh colors={HOUSE_MESH.colors} base={HOUSE_MESH.base} className="opacity-90" />
      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
        className="chamfer relative w-full max-w-[440px] bg-night-900/92 p-7 shadow-[0_30px_80px_-20px_rgb(7_12_17/0.8)] ring-1 ring-bone/10 ring-inset sm:p-9"
        style={{ "--cut": "24px" } as CSSProperties}
      >
        <div className="flex items-center gap-3">
          <Mark className="size-11" />
          <span className="font-display text-[30px] leading-none font-700 tracking-[0.08em] uppercase">valbot</span>
        </div>
        <h1 className="mt-8 font-display text-[34px] leading-[0.95] font-700 uppercase">Sua loja, suas favoritas, suas partidas.</h1>
        <p className="mt-3 text-[15px] leading-relaxed text-bone-soft">
          Peça <span className="font-600 text-bone">/painel</span> no chat do OpenBot e abra o link, ou entre com o token do valbot.
        </p>
        {expired && !error && (
          <p role="status" className="mt-5 border border-red/40 bg-red/8 px-3 py-2 text-[14px] leading-snug text-bone">
            Esse link já foi usado ou passou dos 10 minutos. Peça /painel de novo no chat.
          </p>
        )}
        <form onSubmit={submit} className="mt-7 flex flex-col gap-3" noValidate>
          <label htmlFor="token" className="text-[13px] font-600 tracking-[0.1em] text-bone-dim uppercase">
            Token do valbot
          </label>
          <div className={`chamfer-sm flex h-12 items-center bg-night-800 ring-inset focus-within:ring-2 focus-within:ring-red ${error ? "ring-2 ring-red" : "ring-1 ring-bone/12"}`}>
            <KeyRound className="ml-3.5 size-[18px] shrink-0 text-bone-dim" aria-hidden />
            <input
              id="token"
              type="password"
              autoComplete="current-password"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              aria-invalid={!!error}
              aria-describedby={error ? "token-erro" : undefined}
              className="h-full flex-1 bg-transparent px-3 text-[16px] text-bone outline-none placeholder:text-bone-dim"
              placeholder="VALBOT_TOKEN"
            />
          </div>
          {error && (
            <p id="token-erro" role="alert" className="text-[14px] text-red">
              {error}
            </p>
          )}
          <Button type="submit" loading={busy} className="mt-2 h-12 text-[17px]">
            Entrar
          </Button>
        </form>
      </motion.div>
    </div>
  );
}
