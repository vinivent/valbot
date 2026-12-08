import type { CSSProperties } from "react";

type Blob = { x: string; y: string; w: string; ar: number; r: string; o: number; t: number; d: number; dx: string; dy: string };

// Posições das manchas de cor, no estilo "flow": campos grandes que se cruzam numa curva.
const LAYOUT: Blob[] = [
  { x: "84%", y: "16%", w: "120%", ar: 1.25, r: "0deg", o: 0.95, t: 26, d: 0, dx: "-7%", dy: "6%" }, // campo principal
  { x: "40%", y: "74%", w: "170%", ar: 3.4, r: "-16deg", o: 0.8, t: 31, d: -9, dx: "8%", dy: "-6%" }, // faixa que cruza
  { x: "66%", y: "50%", w: "60%", ar: 2.2, r: "28deg", o: 0.5, t: 37, d: -17, dx: "-6%", dy: "7%" }, // brilho
  { x: "2%", y: "14%", w: "90%", ar: 1, r: "0deg", o: 0.85, t: 29, d: -5, dx: "5%", dy: "-6%" }, // sombra atrás do texto
];

/** Malha de gradiente animada. `colors` vai do campo principal pro detalhe. */
export function Mesh({
  colors,
  base,
  animated = true,
  grain = true,
  className = "",
  style,
}: {
  colors: string[];
  base?: string;
  animated?: boolean;
  grain?: boolean;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <div aria-hidden className={`mesh ${animated ? "" : "mesh-paused"} ${className}`} style={{ ...(base ? ({ "--mesh-base": base } as CSSProperties) : {}), ...style }}>
      {colors.slice(0, LAYOUT.length).map((c, i) => {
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
      })}
      {grain && <span className="mesh-grain" />}
    </div>
  );
}

// Paletas por raridade, no espírito dos presets "flow": tons vizinhos da mesma cor, nunca o oposto
// (misturar com o complementar vira marrom).
const RARITY_PALETTES: Record<string, { colors: string[]; base: string }> = {
  "#5a9fe2": { base: "#0c1626", colors: ["#4f8fe0", "#233f82", "#9cc8ff", "#0f1923"] }, // Select
  "#009587": { base: "#071a1d", colors: ["#00a896", "#0b4f5c", "#6fe3cc", "#0f1923"] }, // Deluxe
  "#d1548d": { base: "#180d1a", colors: ["#d1548d", "#6b2d5c", "#ff9ac6", "#140f1f"] }, // Premium
  "#f5955b": { base: "#1c0f0e", colors: ["#f08a4b", "#b8303c", "#ffc79a", "#1a0f14"] }, // Exclusive
  "#fad663": { base: "#1a1409", colors: ["#f2c64e", "#c7712a", "#fff0b3", "#17120a"] }, // Ultra
};

/** Cores da malha de uma skin, a partir da cor da raridade. */
export function rarityMesh(color: string | undefined): { colors: string[]; base: string } {
  const preset = color && RARITY_PALETTES[color.toLowerCase()];
  if (preset) return preset;
  const c = color ?? "#5a6b7a";
  return {
    base: "#0f1923",
    colors: [c, `color-mix(in oklab, ${c} 60%, #0b131a)`, `color-mix(in oklab, ${c} 50%, white)`, "#0f1923"],
  };
}

/** A malha da casa: vermelho, ameixa e brasa sobre a noite. A mancha escura fica atrás do texto. */
export const HOUSE_MESH = {
  base: "#0f1923",
  colors: ["#ff4655", "#6b2d5c", "#ff8a4c", "#0b131a"],
};

/** Cor da raridade clareada pra texto pequeno (contraste ≥ 4.5 sobre a noite). A cor pura fica pra malha. */
export const rarityText = (color: string | undefined) => (color ? `color-mix(in oklab, ${color} 72%, #ece8e1)` : undefined);
