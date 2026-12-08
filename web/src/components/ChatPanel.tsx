import { LoaderCircle, SendHorizontal, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { type FormEvent, type KeyboardEvent, useEffect, useLayoutEffect, useRef, useState } from "react";
import { type ChatMessage, type Conversation, type Disconnected, request, setCached, useApi, usePolling } from "../lib/api";
import { type ChatTarget, closeChat, useChatTarget } from "../lib/chat";
import { toast } from "../lib/toast";

const MAX_LENGTH = 500;
const POLL_MS = 4_000;

const time = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" });
const day = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long" });

function dayLabel(at: number): string {
  const date = new Date(at);
  const today = new Date();
  const yesterday = new Date(today.getTime() - 86_400_000);
  if (date.toDateString() === today.toDateString()) return "Hoje";
  if (date.toDateString() === yesterday.toDateString()) return "Ontem";
  return day.format(date);
}

function Messages({ messages }: { messages: ChatMessage[] }) {
  if (!messages.length) return <p className="m-auto max-w-[32ch] text-center text-[14px] text-bone-dim">Nenhuma mensagem recente com essa pessoa.</p>;
  return (
    <ol className="flex flex-col gap-1.5">
      {messages.map((m, i) => {
        const previous = messages[i - 1];
        const newDay = !previous || new Date(previous.at).toDateString() !== new Date(m.at).toDateString();
        const grouped = previous && !newDay && previous.mine === m.mine && m.at - previous.at < 5 * 60_000;
        return (
          <li key={m.id} className={`flex flex-col ${m.mine ? "items-end" : "items-start"} ${grouped ? "" : "mt-2"}`}>
            {newDay && <p className="my-3 self-center text-[12px] font-600 tracking-[0.1em] text-bone-dim uppercase">{dayLabel(m.at)}</p>}
            <p
              className={`max-w-[85%] px-3 py-2 text-[15px] leading-snug break-words whitespace-pre-wrap ${m.mine ? "bg-bone text-night-950" : "bg-night-700 text-bone"}`}
              title={time.format(m.at)}
            >
              {m.body}
            </p>
            {!grouped && <span className="num mt-1 text-[12px] text-bone-dim">{time.format(m.at)}</span>}
          </li>
        );
      })}
    </ol>
  );
}

function Composer({ path, target }: { path: string; target: ChatTarget }) {
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);

  useEffect(() => input.current?.focus(), [target.puuid]);

  async function send(e?: FormEvent) {
    e?.preventDefault();
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    try {
      const message = await request<ChatMessage>(path, { method: "POST", json: { text: body } });
      setCached<Conversation | Disconnected>(path, (old) => (old?.connected ? { ...old, messages: [...old.messages, message] } : old));
      setText("");
    } catch (error) {
      toast((error as Error).message, { tone: "error" });
    } finally {
      setSending(false);
      input.current?.focus();
    }
  }

  function onKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void send();
    }
  }

  const left = MAX_LENGTH - [...text].length;
  return (
    <form onSubmit={send} className="border-t border-bone/8 p-3 sm:p-4">
      <label htmlFor="chat-input" className="sr-only">
        Mensagem para {target.name}
      </label>
      <div className="chamfer-sm relative flex items-end gap-2 bg-night-800 p-1.5 pl-3 ring-1 ring-bone/12 ring-inset focus-within:ring-2 focus-within:ring-red">
        <textarea
          id="chat-input"
          ref={input}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKey}
          rows={1}
          maxLength={MAX_LENGTH * 2}
          placeholder={`Mensagem para ${target.name}`}
          className="max-h-32 min-h-9 flex-1 resize-none bg-transparent py-2 text-[15px] leading-snug text-bone outline-none [field-sizing:content] placeholder:text-bone-dim"
        />
        <button
          type="submit"
          disabled={!text.trim() || left < 0 || sending}
          className="chamfer-sm grid size-9 shrink-0 place-items-center bg-red text-night-950 transition-[background-color,transform] duration-150 hover:bg-[#ff5c69] active:scale-[0.94] disabled:bg-night-700 disabled:text-bone-dim"
          aria-label="Enviar mensagem"
        >
          {sending ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <SendHorizontal className="size-4" aria-hidden />}
        </button>
      </div>
      <p className={`num mt-1.5 text-right text-[12px] ${left < 0 ? "text-red" : "text-bone-dim"} ${left < 60 ? "" : "hidden md:block"}`} aria-live="polite">
        {left < 60 ? `${left} caracteres restantes` : "Enter envia · Shift+Enter quebra a linha"}
      </p>
    </form>
  );
}

function Thread({ target }: { target: ChatTarget }) {
  const path = `/api/friends/${target.puuid}/messages`;
  const { data, error, loading, reload } = useApi<Conversation | Disconnected>(path, POLL_MS);
  usePolling(reload, POLL_MS);
  const list = useRef<HTMLDivElement>(null);
  const count = data?.connected ? data.messages.length : 0;

  useLayoutEffect(() => {
    const el = list.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [count, target.puuid]);

  return (
    <>
      <div ref={list} className="flex flex-1 flex-col overflow-y-auto overscroll-contain px-4 py-4">
        {loading ? (
          <LoaderCircle className="m-auto size-5 animate-spin text-bone-dim" aria-label="Carregando conversa" />
        ) : error ? (
          <p className="m-auto max-w-[32ch] text-center text-[14px] text-bone-soft">{error.message}</p>
        ) : data && !data.connected ? (
          <p className="m-auto max-w-[32ch] text-center text-[14px] text-bone-soft">Conecte a conta da Riot pra ver as mensagens.</p>
        ) : (
          <Messages messages={data?.messages ?? []} />
        )}
      </div>
      <Composer path={path} target={target} />
    </>
  );
}

export function ChatPanel() {
  const target = useChatTarget();

  useEffect(() => {
    if (!target) return;
    const onKey = (e: globalThis.KeyboardEvent) => e.key === "Escape" && closeChat();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [target]);

  return (
    <AnimatePresence>
      {target && (
        <motion.aside
          key="chat"
          role="dialog"
          aria-label={`Conversa com ${target.name}#${target.tag}`}
          initial={{ x: "100%", opacity: 0.6 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: "100%", opacity: 0, transition: { duration: 0.22 } }}
          transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          className="fixed inset-0 z-50 flex flex-col bg-night-850 md:inset-y-0 md:right-0 md:left-auto md:w-[420px] md:border-l md:border-bone/10"
        >
          <header className="flex h-16 shrink-0 items-center gap-3 border-b border-bone/8 px-4">
            <div className="min-w-0 flex-1">
              <p className="text-[12px] font-600 tracking-[0.1em] text-bone-dim uppercase">Conversa</p>
              <p className="truncate font-display text-[22px] leading-tight font-700 uppercase">
                {target.name}
                <span className="text-bone-dim">#{target.tag}</span>
              </p>
            </div>
            <button
              type="button"
              onClick={closeChat}
              className="grid size-10 place-items-center rounded-sm text-bone-dim transition-colors hover:bg-bone/6 hover:text-bone"
              aria-label="Fechar conversa"
            >
              <X className="size-5" aria-hidden />
            </button>
          </header>
          <Thread key={target.puuid} target={target} />
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
