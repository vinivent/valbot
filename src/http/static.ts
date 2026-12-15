import { existsSync, readFileSync, statSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { extname, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";

const DIST = fileURLToPath(new URL("../../web/dist/", import.meta.url));
const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json",
  ".txt": "text/plain; charset=utf-8",
  ".zip": "application/zip",
};

const CSP = [
  "default-src 'self'",
  "img-src 'self' data: blob: https://media.valorant-api.com",
  "media-src https://valorant.dyn.riotcdn.net https://media.valorant-api.com",
  "style-src 'self' 'unsafe-inline'",
  "script-src 'self'",
  "font-src 'self'",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "form-action 'self'",
].join("; ");

const PAGES = /^\/(?:|loja|favoritas|colecao|partidas?|perfil(?:\/partida\/[\w-]+)?|amigos|jogador\/[\w-]+(?:\/partida\/[\w-]+)?|skin\/[\w-]+|entrar)\/?$/;

export function serveWeb(req: IncomingMessage, res: ServerResponse, pathname: string): boolean {
  if (req.method !== "GET" && req.method !== "HEAD") return false;
  let file: string | null = null;
  if (PAGES.test(pathname)) file = `${DIST}index.html`;
  else if (pathname.startsWith("/assets/") || /^\/[\w.-]+\.(?:svg|png|ico|webmanifest|txt|zip)$/.test(pathname)) {
    const resolved = normalize(`${DIST}${decodeURIComponent(pathname.slice(1))}`);
    if (resolved.startsWith(DIST) && !resolved.slice(DIST.length).split(sep).includes("..")) file = resolved;
  }
  if (!file || !existsSync(file) || !statSync(file).isFile()) {
    if (file && PAGES.test(pathname)) {
      res.writeHead(503, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("O site ainda não foi gerado (npm run web:build).");
      return true;
    }
    return false;
  }
  const isHtml = file.endsWith(".html");
  res.writeHead(200, {
    "Content-Type": TYPES[extname(file)] ?? "application/octet-stream",
    "Cache-Control": file.includes(`${sep}assets${sep}`) ? "public, max-age=31536000, immutable" : "no-cache",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    ...(isHtml ? { "Content-Security-Policy": CSP, "X-Frame-Options": "DENY" } : {}),
  });
  res.end(req.method === "HEAD" ? undefined : readFileSync(file));
  return true;
}
