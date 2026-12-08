// Paleta de uma skin: as cores que mais aparecem na imagem dela, com nome em português.
import type { Db } from "./db.ts";
import { decodePng, type Image } from "./png.ts";

export type Swatch = { name: ColorName; hex: string; share: number };

export const COLORS = {
  Preto: "#1b1d21",
  Cinza: "#8a8f96",
  Branco: "#ece8e1",
  Vermelho: "#e0303e",
  Laranja: "#f07a28",
  Marrom: "#8a5a34",
  Dourado: "#d4a640",
  Amarelo: "#f2d43a",
  Verde: "#3fb860",
  Ciano: "#2ec8d0",
  Azul: "#3a6ee8",
  Roxo: "#8a4ad8",
  Rosa: "#e85aa8",
} as const;
export type ColorName = keyof typeof COLORS;

/** Dá nome a um pixel. Neutros por luz e saturação; o resto pelo matiz. */
export function colorName(r: number, g: number, b: number): ColorName {
  const max = Math.max(r, g, b) / 255;
  const min = Math.min(r, g, b) / 255;
  const chroma = max - min;
  const sat = max === 0 ? 0 : chroma / max;
  if (max < 0.2) return "Preto";
  if (chroma < 0.1 || sat < 0.16) return max > 0.8 ? "Branco" : max < 0.36 ? "Preto" : "Cinza";

  let hue: number;
  if (max * 255 === r) hue = (((g - b) / 255 / chroma) % 6) * 60;
  else if (max * 255 === g) hue = ((b - r) / 255 / chroma + 2) * 60;
  else hue = ((r - g) / 255 / chroma + 4) * 60;
  if (hue < 0) hue += 360;

  if (hue < 12 || hue >= 342) return "Vermelho";
  if (hue < 30) return max >= 0.55 && sat >= 0.45 ? "Laranja" : "Marrom";
  if (hue < 50) return max >= 0.4 && sat >= 0.3 ? "Dourado" : "Marrom";
  if (hue < 66) return sat > 0.5 && max > 0.62 ? "Amarelo" : max < 0.38 ? "Marrom" : "Dourado";
  if (hue < 160) return "Verde";
  if (hue < 198) return "Ciano";
  if (hue < 245) return "Azul";
  if (hue < 290) return "Roxo";
  return "Rosa";
}

export const NEUTRAL = new Set<ColorName>(["Preto", "Cinza", "Branco"]);
const hex = (n: number) => Math.round(n).toString(16).padStart(2, "0");

/**
 * As cores com pelo menos 7% da imagem, da maior pra menor, no máximo quatro.
 * Pixel saturado pesa mais: o detalhe colorido é o que o olho guarda, não o metal escuro da arma.
 */
export function paletteOf(image: Image): Swatch[] {
  const { width, height, data } = image;
  const step = Math.max(1, Math.floor(Math.sqrt((width * height) / 40_000)));
  const buckets = new Map<ColorName, { n: number; r: number; g: number; b: number }>();
  let total = 0;
  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      const i = (y * width + x) * 4;
      if (data[i + 3]! < 128) continue;
      const r = data[i]!, g = data[i + 1]!, b = data[i + 2]!;
      const name = colorName(r, g, b);
      const max = Math.max(r, g, b);
      const weight = NEUTRAL.has(name) ? 1 : 1 + (2 * (max - Math.min(r, g, b))) / Math.max(1, max);
      const bucket = buckets.get(name) ?? { n: 0, r: 0, g: 0, b: 0 };
      bucket.n += weight;
      bucket.r += r * weight;
      bucket.g += g * weight;
      bucket.b += b * weight;
      buckets.set(name, bucket);
      total += weight;
    }
  }
  if (!total) return [];
  return [...buckets]
    .map(([name, s]) => ({ name, hex: `#${hex(s.r / s.n)}${hex(s.g / s.n)}${hex(s.b / s.n)}`, share: Math.round((s.n / total) * 100) / 100 }))
    .filter((s) => s.share >= 0.07)
    .sort((a, b) => b.share - a.share)
    .slice(0, 4);
}

/** Paletas guardadas no SQLite: a imagem de uma skin não muda, então calcula uma vez só. */
export function createPaletteStore(db: Db) {
  const rows = db.prepare("SELECT skin_uuid, icon, palette FROM palettes").all() as { skin_uuid: string; icon: string; palette: string }[];
  const memory = new Map(rows.map((r) => [r.skin_uuid, { icon: r.icon, palette: JSON.parse(r.palette) as Swatch[] }]));
  const save = db.prepare(
    "INSERT INTO palettes (skin_uuid, icon, palette) VALUES (?, ?, ?) ON CONFLICT(skin_uuid) DO UPDATE SET icon = excluded.icon, palette = excluded.palette",
  );
  let running: Promise<void> | null = null;

  async function compute(uuid: string, icon: string): Promise<void> {
    const res = await fetch(icon, { signal: AbortSignal.timeout(20_000) });
    if (!res.ok) throw new Error(`${res.status} em ${icon}`);
    const palette = paletteOf(decodePng(new Uint8Array(await res.arrayBuffer())));
    memory.set(uuid, { icon, palette });
    save.run(uuid, icon, JSON.stringify(palette));
  }

  return {
    get(uuid: string, icon: string | null): Swatch[] | null {
      const hit = memory.get(uuid);
      return hit && hit.icon === icon ? hit.palette : null;
    },
    /** Calcula, em segundo plano e três por vez, as paletas que faltam. */
    warm(skins: { uuid: string; icon: string | null }[]): Promise<void> {
      running ??= (async () => {
        const queue = skins.filter((s): s is { uuid: string; icon: string } => !!s.icon && memory.get(s.uuid)?.icon !== s.icon);
        let failed = 0;
        const worker = async () => {
          for (let s = queue.shift(); s; s = queue.shift()) await compute(s.uuid, s.icon).catch(() => failed++);
        };
        await Promise.all([worker(), worker(), worker()]);
        if (failed) console.error(`[palette] ${failed} imagens não puderam ser lidas`);
      })().finally(() => (running = null));
      return running;
    },
  };
}
