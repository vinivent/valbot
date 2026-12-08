function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Faltou a variável de ambiente ${name}`);
  return value;
}

export const config = {
  port: Number(process.env.PORT ?? 8787),
  apiToken: required("VALBOT_TOKEN"),
  dbPath: process.env.DB_PATH ?? "./data/valbot.db",
  region: process.env.RIOT_REGION ?? "br",
  shard: process.env.RIOT_SHARD ?? "na",
  language: process.env.VALBOT_LANGUAGE ?? "pt-BR",
  publicUrl: process.env.PUBLIC_URL,
  openbotWebhookUrl: process.env.OPENBOT_WEBHOOK_URL,
  openbotWebhookSecret: process.env.OPENBOT_WEBHOOK_SECRET,
};

export type Config = typeof config;
