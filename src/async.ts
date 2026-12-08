import { AuthExpiredError } from "./riot/auth.ts";

export async function settle<T>(promise: Promise<T>, tag = "valbot"): Promise<T | null> {
  try {
    return await promise;
  } catch (error) {
    if (error instanceof AuthExpiredError) throw error;
    console.error(`[${tag}]`, (error as Error).message);
    return null;
  }
}

export async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]!);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}
