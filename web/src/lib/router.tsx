import { type ComponentProps, type MouseEvent, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";

// O roteador guarda a própria cópia do endereço: assim a troca de página pode esperar
// a transição de vista tirar a foto da tela antiga antes de o React desenhar a nova.
let current = { path: window.location.pathname, search: window.location.search };
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

// A rolagem de cada página do histórico fica guardada no próprio histórico.
window.history.scrollRestoration = "manual";
const saveScroll = () => window.history.replaceState({ ...window.history.state, y: window.scrollY }, "");

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

/** Marca o elemento que vai se transformar no palco da próxima página (card → skin, skin → card). */
let morphFrom: HTMLElement | null = null;
let morphBack: string | null = null;
export function morphOnNextNavigation(el: HTMLElement | null, uuid: string | null): void {
  morphFrom = el;
  morphBack = uuid;
}

function render(y: number) {
  const apply = () => {
    current = { path: window.location.pathname, search: window.location.search };
    listeners.forEach((l) => l());
  };
  const finish = () => window.scrollTo({ top: y, behavior: "instant" });
  const from = morphFrom;
  const back = morphBack;
  morphFrom = null;
  morphBack = null;
  if (!document.startViewTransition || reducedMotion.matches) {
    apply();
    finish();
    return;
  }
  if (from) from.style.viewTransitionName = "skin-stage";
  const transition = document.startViewTransition(() => {
    flushSync(apply);
    finish();
    // Voltando da página da skin: o card dela na lista recebe o palco de volta.
    if (back && !window.location.pathname.startsWith("/skin/")) {
      const target = document.querySelector<HTMLElement>(`[data-morph="${CSS.escape(back)}"]`);
      if (target) target.style.viewTransitionName = "skin-stage";
    }
  });
  void transition.finished.finally(() => {
    if (from) from.style.viewTransitionName = "";
    document.querySelectorAll<HTMLElement>("[data-morph]").forEach((el) => (el.style.viewTransitionName = ""));
  });
}

window.addEventListener("popstate", (e) => render((e.state as { y?: number } | null)?.y ?? 0));

export function navigate(to: string, replace = false): void {
  if (to === window.location.pathname + window.location.search) return;
  saveScroll();
  window.history[replace ? "replaceState" : "pushState"]({ y: 0 }, "", to);
  render(replace ? window.scrollY : 0);
}

export function usePath(): string {
  return useSyncExternalStore(subscribe, () => current.path);
}

export function useSearch(): URLSearchParams {
  const search = useSyncExternalStore(subscribe, () => current.search);
  return new URLSearchParams(search);
}

export function Link({ href, onClick, ...props }: ComponentProps<"a"> & { href: string }) {
  const handle = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    navigate(href);
  };
  return <a href={href} onClick={handle} {...props} />;
}
