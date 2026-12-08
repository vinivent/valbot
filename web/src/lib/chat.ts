import { useSyncExternalStore } from "react";

export type ChatTarget = { puuid: string; name: string; tag: string };

let current: ChatTarget | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function openChat(target: ChatTarget): void {
  current = target;
  emit();
}

export function closeChat(): void {
  current = null;
  emit();
}

export function useChatTarget(): ChatTarget | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
  );
}
