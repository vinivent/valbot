import type { IncomingMessage, ServerResponse } from "node:http";
import { toErrorResponse } from "./errors.ts";
import { sendJson } from "./io.ts";
import type { Router } from "./router.ts";

type Fallback = (req: IncomingMessage, res: ServerResponse, url: URL) => boolean;

export function createHandler(routers: Router[], fallback: Fallback) {
  async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const url = new URL(req.url ?? "/", "http://localhost");
    for (const router of routers) {
      const route = router.find(req.method ?? "GET", url.pathname);
      if (!route) continue;
      const body = await route({ req, res, url });
      if (!res.writableEnded) sendJson(res, 200, body);
      return;
    }
    if (fallback(req, res, url)) return;
    sendJson(res, 404, { error: "rota não existe" });
  }

  return (req: IncomingMessage, res: ServerResponse) => {
    handle(req, res).catch((error: unknown) => {
      const { status, message } = toErrorResponse(error);
      if (status >= 500) console.error(`[${req.method} ${req.url}]`, error);
      if (!res.headersSent) sendJson(res, status, { error: message });
      else res.end();
    });
  };
}
