import type { IncomingMessage, ServerResponse } from "node:http";

export type Context = { req: IncomingMessage; res: ServerResponse; url: URL; params: Record<string, string> };
export type Handler = (ctx: Context) => unknown;
export type Guard = (ctx: Context) => void;
export type Route = (ctx: Omit<Context, "params">) => Promise<unknown>;

type Entry = { method: string; pattern: RegExp; keys: string[]; handler: Handler };

function compile(path: string): { pattern: RegExp; keys: string[] } {
  const keys: string[] = [];
  const source = path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/:(\w+)/g, (_, key: string) => {
    keys.push(key);
    return "([\\w-]+)";
  });
  return { pattern: new RegExp(`^${source}$`), keys };
}

export class Router {
  #entries: Entry[] = [];
  #guard: Guard | null;

  constructor(guard: Guard | null = null) {
    this.#guard = guard;
  }

  get(path: string, handler: Handler): this {
    return this.#add("GET", path, handler);
  }

  post(path: string, handler: Handler): this {
    return this.#add("POST", path, handler);
  }

  put(path: string, handler: Handler): this {
    return this.#add("PUT", path, handler);
  }

  delete(path: string, handler: Handler): this {
    return this.#add("DELETE", path, handler);
  }

  find(method: string, pathname: string): Route | null {
    for (const entry of this.#entries) {
      if (entry.method !== method) continue;
      const match = entry.pattern.exec(pathname);
      if (!match) continue;
      const params = Object.fromEntries(entry.keys.map((key, i) => [key, match[i + 1]!]));
      return async (ctx) => {
        const full = { ...ctx, params };
        this.#guard?.(full);
        return entry.handler(full);
      };
    }
    return null;
  }

  #add(method: string, path: string, handler: Handler): this {
    this.#entries.push({ method, ...compile(path), handler });
    return this;
  }
}
