import { type CSSProperties, useEffect, useState } from "react";

const GLOWS = [
  { c: "var(--color-plum)", x: "8%", y: "22%", w: "85vw", h: "80vh", o: 0.55, t: 58, d: 0, dx: "9vw", dy: "7vh" },
  { c: "var(--color-red)", x: "96%", y: "4%", w: "62vw", h: "58vh", o: 0.26, t: 47, d: -14, dx: "-8vw", dy: "9vh" },
  { c: "#21405c", x: "24%", y: "104%", w: "80vw", h: "62vh", o: 0.7, t: 63, d: -30, dx: "10vw", dy: "-6vh" },
  { c: "var(--color-ember)", x: "86%", y: "92%", w: "52vw", h: "48vh", o: 0.16, t: 52, d: -22, dx: "-9vw", dy: "-8vh" },
];

const TILE = 200;

function useNoise(): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    const size = Math.round(TILE * Math.min(window.devicePixelRatio || 1, 2));
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const image = ctx.createImageData(size, size);
    const data = image.data;
    for (let i = 0; i < data.length; i += 4) {
      data[i] = data[i + 1] = data[i + 2] = Math.random() * 256;
      data[i + 3] = 255;
    }
    ctx.putImageData(image, 0, 0);
    let made: string | null = null;
    canvas.toBlob((blob) => blob && setUrl((made = URL.createObjectURL(blob))));
    return () => void (made && URL.revokeObjectURL(made));
  }, []);
  return url;
}

export function GrainField() {
  const noise = useNoise();
  return (
    <div aria-hidden className="grain-field" style={noise ? ({ "--grain": `url(${noise})`, "--grain-size": `${TILE}px` } as CSSProperties) : undefined}>
      {GLOWS.map((g, i) => (
        <span
          key={i}
          className="grain-glow"
          style={{ "--c": g.c, "--x": g.x, "--y": g.y, "--w": g.w, "--h": g.h, "--o": g.o, "--t": `${g.t}s`, "--d": `${g.d}s`, "--dx": g.dx, "--dy": g.dy } as CSSProperties}
        />
      ))}
    </div>
  );
}
