// Decodificador mínimo de PNG (8 bits, sem entrelaçamento): o suficiente pra ler as imagens da valorant-api.
import { inflateSync } from "node:zlib";

export type Image = { width: number; height: number; data: Uint8Array /* RGBA */ };

const SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];
const CHANNELS: Record<number, number> = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };

export function decodePng(buf: Uint8Array): Image {
  if (SIGNATURE.some((b, i) => buf[i] !== b)) throw new Error("não é PNG");
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let width = 0, height = 0, depth = 0, type = 0, interlace = 0;
  let palette: Uint8Array | null = null;
  let alpha: Uint8Array | null = null;
  const idat: Uint8Array[] = [];
  for (let pos = 8; pos + 8 <= buf.length; ) {
    const length = view.getUint32(pos);
    const name = String.fromCharCode(buf[pos + 4]!, buf[pos + 5]!, buf[pos + 6]!, buf[pos + 7]!);
    const body = buf.subarray(pos + 8, pos + 8 + length);
    if (name === "IHDR") {
      width = view.getUint32(pos + 8);
      height = view.getUint32(pos + 12);
      depth = body[8]!;
      type = body[9]!;
      interlace = body[12]!;
    } else if (name === "PLTE") palette = body;
    else if (name === "tRNS") alpha = body;
    else if (name === "IDAT") idat.push(body);
    else if (name === "IEND") break;
    pos += 12 + length;
  }
  const channels = CHANNELS[type];
  if (!channels || depth !== 8 || interlace !== 0) throw new Error(`PNG não suportado (tipo ${type}, ${depth} bits, entrelaçado ${interlace})`);

  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * channels;
  const pixels = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)]!;
    const src = y * (stride + 1) + 1;
    const out = y * stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= channels ? pixels[out + x - channels]! : 0;
      const b = y > 0 ? pixels[out - stride + x]! : 0;
      const c = x >= channels && y > 0 ? pixels[out - stride + x - channels]! : 0;
      let value = raw[src + x]!;
      if (filter === 1) value += a;
      else if (filter === 2) value += b;
      else if (filter === 3) value += (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        value += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      pixels[out + x] = value & 0xff;
    }
  }

  const data = new Uint8Array(width * height * 4);
  for (let i = 0, j = 0; i < width * height; i++, j += 4) {
    const p = i * channels;
    if (type === 6) data.set(pixels.subarray(p, p + 4), j);
    else if (type === 2) {
      data[j] = pixels[p]!;
      data[j + 1] = pixels[p + 1]!;
      data[j + 2] = pixels[p + 2]!;
      data[j + 3] = 255;
    } else if (type === 3) {
      const k = pixels[p]!;
      data[j] = palette?.[k * 3] ?? 0;
      data[j + 1] = palette?.[k * 3 + 1] ?? 0;
      data[j + 2] = palette?.[k * 3 + 2] ?? 0;
      data[j + 3] = alpha?.[k] ?? 255;
    } else {
      data[j] = data[j + 1] = data[j + 2] = pixels[p]!;
      data[j + 3] = type === 4 ? pixels[p + 1]! : 255;
    }
  }
  return { width, height, data };
}
