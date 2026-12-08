import { useSyncExternalStore } from "react";

// Avisos curtos no rodapé da tela (favoritou, tirou, deu erro). Um por vez.
export type Toast = { id: number; text: string; tone?: "ok" | "error"; action?: { label: string; run: () => void } };

let current: Toast | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function toast(text: string, options: Omit<Toast, "id" | "text"> = {}): void {
  current = { id: Date.now(), text, ...options };
  clearTimeout(timer);
  timer = setTimeout(dismiss, options.action ? 6000 : 3200);
  emit();
}

export function dismiss(): void {
  current = null;
  emit();
}

export function useToast(): Toast | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
  );
}
