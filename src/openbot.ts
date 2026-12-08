import { createHmac, randomUUID } from "node:crypto";

/** Assinatura do webhook do OpenBot: HMAC-SHA256 de "<timestamp>.<deliveryId>.<body>" com o segredo da rotina. */
export function signWebhook(secret: string, timestamp: string, deliveryId: string, body: string): string {
  return `sha256=${createHmac("sha256", secret).update(`${timestamp}.${deliveryId}.${body}`).digest("hex")}`;
}

/** Dispara a rotina webhook do OpenBot. Só repete em 429 e 503, como a doc pede. */
export async function sendOpenBotEvent(url: string, secret: string, type: string, data: unknown): Promise<void> {
  const body = JSON.stringify({ type, occurredAt: new Date().toISOString(), data });
  const deliveryId = `valbot-${randomUUID()}`;
  for (let attempt = 1; ; attempt++) {
    const timestamp = String(Math.floor(Date.now() / 1000));
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-OpenBot-Timestamp": timestamp,
        "X-OpenBot-Delivery-Id": deliveryId,
        "X-OpenBot-Signature": signWebhook(secret, timestamp, deliveryId, body),
      },
      body,
      signal: AbortSignal.timeout(15_000),
    });
    if (res.status === 200 || res.status === 202) return;
    if ((res.status === 429 || res.status === 503) && attempt < 3) {
      await new Promise((r) => setTimeout(r, 2_000 * attempt));
      continue;
    }
    throw new Error(`OpenBot recusou o evento: HTTP ${res.status}`);
  }
}
