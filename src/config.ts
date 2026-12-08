function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Faltou a variável de ambiente ${name}`);
  return value;
}

export const config = {
  port: Number(process.env.PORT ?? 8787),
  /** Bearer token exigido em todas as rotas, menos /health. */
  apiToken: required("VALBOT_TOKEN"),
  dbPath: process.env.DB_PATH ?? "./data/valbot.db",
  /** Conta BR: região br, shard na. */
  region: process.env.RIOT_REGION ?? "br",
  shard: process.env.RIOT_SHARD ?? "na",
  /** Idioma de elos e mapas. Skins ficam sempre em inglês. */
  language: process.env.VALBOT_LANGUAGE ?? "pt-BR",
  /** Endereço público do site, pros links do /painel. Sem ele, vem do Host do pedido. */
  publicUrl: process.env.PUBLIC_URL,
  /** Rotina webhook do OpenBot que recebe a análise da partida. Opcional. */
  openbotWebhookUrl: process.env.OPENBOT_WEBHOOK_URL,
  openbotWebhookSecret: process.env.OPENBOT_WEBHOOK_SECRET,
};

export type Config = typeof config;
