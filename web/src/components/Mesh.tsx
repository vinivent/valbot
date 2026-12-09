import { type CSSProperties, useEffect, useId, useRef, useState } from "react";
import { attachMelt, type MeltOptions, meltSupported, seedOf } from "../lib/melt";

type Blob = { x: string; y: string; w: string; ar: number; r: string; o: number; t: number; d: number; dx: string; dy: string };

const LAYOUT: Blob[] = [
  { x: "84%", y: "16%", w: "120%", ar: 1.25, r: "0deg", o: 0.95, t: 26, d: 0, dx: "-7%", dy: "6%" },
  { x: "40%", y: "74%", w: "170%", ar: 3.4, r: "-16deg", o: 0.8, t: 31, d: -9, dx: "8%", dy: "-6%" },
  { x: "66%", y: "50%", w: "60%", ar: 2.2, r: "28deg", o: 0.5, t: 37, d: -17, dx: "-6%", dy: "7%" },
  { x: "2%", y: "14%", w: "90%", ar: 1, r: "0deg", o: 0.85, t: 29, d: -5, dx: "5%", dy: "-6%" },
];

function Blobs({ colors }: { colors: string[] }) {
  return colors.slice(0, LAYOUT.length).map((c, i) => {
    const b = LAYOUT[i]!;
    return (
      <span
        key={i}
        className="mesh-blob"
        style={
          {
            "--c": c,
            "--x": b.x,
            "--y": b.y,
            "--w": b.w,
            "--ar": b.ar,
            "--r": b.r,
            "--o": b.o,
            "--t": `${b.t}s`,
            "--d": `${b.d}s`,
            "--dx": b.dx,
            "--dy": b.dy,
          } as CSSProperties
        }
      />
    );
  });
}

function Melt({ options }: { options: MeltOptions }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const handle = useRef<ReturnType<typeof attachMelt>>(null);
  const key = JSON.stringify(options);
  useEffect(() => {
    handle.current = canvas.current && attachMelt(canvas.current, options);
    return () => handle.current?.dispose();
  }, []);
  useEffect(() => handle.current?.update(options), [key]);
  return <canvas ref={canvas} className="mesh-canvas" />;
}

export function Mesh({
  colors,
  base = "#0f1923",
  animated = true,
  grain = true,
  seed,
  lines = 1,
  ambient = 0,
  className = "",
  style,
}: {
  colors: string[];
  base?: string;
  animated?: boolean;
  grain?: boolean;
  seed?: string;
  lines?: number;
  ambient?: number;
  className?: string;
  style?: CSSProperties;
}) {
  const id = useId();
  const [webgl] = useState(meltSupported);
  return (
    <div aria-hidden className={`mesh ${animated ? "" : "mesh-paused"} ${className}`} style={{ "--mesh-base": base, ...style } as CSSProperties}>
      {webgl ? <Melt options={{ colors, base, seed: seedOf(seed ?? id), animated, lines, dim: ambient }} /> : <Blobs colors={colors} />}
      {grain && <span className="mesh-grain" />}
    </div>
  );
}

const RARITY_PALETTES: Record<string, { colors: string[]; base: string }> = {
  "#5a9fe2": { base: "#0c1626", colors: ["#4f8fe0", "#233f82", "#9cc8ff", "#0f1923"] },
  "#009587": { base: "#071a1d", colors: ["#00a896", "#0b4f5c", "#6fe3cc", "#0f1923"] },
  "#d1548d": { base: "#180d1a", colors: ["#d1548d", "#6b2d5c", "#ff9ac6", "#140f1f"] },
  "#f5955b": { base: "#1c0f0e", colors: ["#f08a4b", "#b8303c", "#ffc79a", "#1a0f14"] },
  "#fad663": { base: "#1a1409", colors: ["#f2c64e", "#c7712a", "#fff0b3", "#17120a"] },
};

export function rarityMesh(color: string | undefined): { colors: string[]; base: string } {
  const preset = color && RARITY_PALETTES[color.toLowerCase()];
  if (preset) return preset;
  const c = /^#[0-9a-f]{6}$/i.test(color ?? "") ? color! : "#5a6b7a";
  return { base: "#0f1923", colors: [c, mixHex(c, "#0b131a", 0.4), mixHex(c, "#ffffff", 0.5), "#0f1923"] };
}

function mixHex(a: string, b: string, t: number): string {
  const channel = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  return `#${[0, 1, 2].map((i) => Math.round(channel(a, i) * (1 - t) + channel(b, i) * t).toString(16).padStart(2, "0")).join("")}`;
}

export const HOUSE_MESH = {
  base: "#0f1923",
  colors: ["#ff4655", "#6b2d5c", "#ff8a4c", "#0b131a"],
};

export const rarityText = (color: string | undefined) => (color ? `color-mix(in oklab, ${color} 72%, #ece8e1)` : undefined);
