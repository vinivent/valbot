export function createLimiter(perKey: number, total: number, windowMs: number) {
  const hits = new Map<string, number[]>();
  const all: number[] = [];
  const trim = (list: number[], since: number) => {
    while (list.length && list[0]! < since) list.shift();
  };
  return {
    full(key: string): boolean {
      const since = Date.now() - windowMs;
      trim(all, since);
      const mine = hits.get(key) ?? [];
      trim(mine, since);
      if (!mine.length) hits.delete(key);
      return mine.length >= perKey || all.length >= total;
    },
    hit(key: string): void {
      const list = hits.get(key) ?? [];
      list.push(Date.now());
      hits.set(key, list);
      all.push(Date.now());
      if (hits.size > 5000) for (const [k, v] of hits) if (!v.length || v.at(-1)! < Date.now() - windowMs) hits.delete(k);
    },
  };
}
