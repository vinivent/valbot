import { readFileSync } from "node:fs";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type ProxyOptions } from "vite";

function devProxy(): Record<string, ProxyOptions> | undefined {
  if (!process.env.VALBOT_DEV_PROXY) return undefined;
  const { url, token } = JSON.parse(readFileSync(new URL("../valbot-agent.json", import.meta.url), "utf8")) as { url: string; token: string };
  return { "/api": { target: url, changeOrigin: true, headers: { Authorization: `Bearer ${token}` } } };
}

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { proxy: devProxy() },
  preview: { proxy: devProxy() },
  build: { assetsInlineLimit: 0 },
  define: { __BUILD_ID__: JSON.stringify(Date.now().toString(36)) },
});
