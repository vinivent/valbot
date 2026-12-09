import { type CSSProperties, useEffect, useState } from "react";

const GLOWS = [
  { c: "var(--color-plum)", x: "10%", y: "24%", w: "80vw", h: "75vh", o: 0.3, t: 24, d: 0, ax: "34vw", ay: "18vh", bx: "12vw", by: "40vh" },
  { c: "var(--color-red)", x: "92%", y: "6%", w: "58vw", h: "55vh", o: 0.13, t: 21, d: -7, ax: "-30vw", ay: "26vh", bx: "-8vw", by: "48vh" },
  { c: "#21405c", x: "26%", y: "100%", w: "78vw", h: "60vh", o: 0.4, t: 27, d: -16, ax: "38vw", ay: "-22vh", bx: "8vw", by: "-44vh" },
  { c: "var(--color-ember)", x: "84%", y: "90%", w: "50vw", h: "46vh", o: 0.08, t: 19, d: -11, ax: "-36vw", ay: "-14vh", bx: "-14vw", by: "-38vh" },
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
          style={{ "--c": g.c, "--x": g.x, "--y": g.y, "--w": g.w, "--h": g.h, "--o": g.o, "--t": `${g.t}s`, "--d": `${g.d}s`, "--ax": g.ax, "--ay": g.ay, "--bx": g.bx, "--by": g.by } as CSSProperties}
        />
      ))}
    </div>
  );
}
