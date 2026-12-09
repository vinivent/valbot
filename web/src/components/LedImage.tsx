import { type CSSProperties, useEffect, useRef, useState } from "react";

export type Eye = { x: number; y: number; rx: number; ry: number };

type Props = {
  src: string;
  focus?: [number, number];
  eyes?: Eye[];
  cell?: number;
  className?: string;
  style?: CSSProperties;
};

const VERTEX = `attribute vec2 aPos; void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`;

const FRAGMENT = `precision highp float;
uniform sampler2D uGrid;
uniform vec2 uRes;
uniform vec2 uCells;
uniform float uCell;
uniform float uTime;
uniform vec3 uPower;
uniform vec3 uPointer;
uniform vec4 uEyes[2];
uniform float uBlink;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

void main() {
  vec2 frag = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 cell = floor(frag / uCell);
  vec2 local = frag / uCell - cell;
  vec2 center = (cell + 0.5) * uCell;
  vec2 uv = (cell + 0.5) / uCells;
  float h = hash(cell);

  float open = max(uPower.y, 2.0 / uCells.y);
  float spread = abs(uv.y - 0.5) * 2.0;
  float across = step(abs(uv.x - 0.5) * 2.0, uPower.x) * step(0.0001, uPower.x);
  float inside = across * step(spread, open);
  float rows = (open - spread) * uCells.y * 0.5;
  float moving = smoothstep(0.0, 0.05, uPower.y) * (1.0 - smoothstep(0.7, 1.0, uPower.y));
  float front = across * exp(-abs(rows) * 0.22) * (0.35 * uPower.z + moving);
  vec3 color = texture2D(uGrid, vec2(uv.x, 0.5 + (uv.y - 0.5) / open)).rgb;

  for (int i = 0; i < 2; i++) {
    vec4 eye = uEyes[i];
    if (eye.z <= 0.0) continue;
    vec2 d = (center - eye.xy) / eye.zw;
    float lid = -1.0 + 2.0 * uBlink;
    if (dot(d, d) < 1.0 && d.y < lid) color = mix(color, vec3(0.05, 0.04, 0.05), 0.92);
  }

  float shimmer = 0.95 + 0.05 * sin(uTime * 2.1 + h * 6.2832);
  float band = (cell.x * 0.35 + cell.y) / (uCells.x * 0.35 + uCells.y);
  float wave = exp(-pow((fract(band - uTime * 0.07) - 0.5) * 9.0, 2.0));
  float near = uPointer.z * (1.0 - smoothstep(0.0, 22.0 * uCell, distance(center, uPointer.xy)));

  float gap = mix(0.085, 0.0, near);
  vec2 q = abs(local - 0.5);
  float edge = max(q.x, q.y);
  float body = 1.0 - smoothstep(0.5 - gap - 1.2 / uCell, 0.5 - gap, edge);
  float glow = 1.0 - 0.28 * length(local - 0.5);

  vec3 lit = pow(color, vec3(0.86)) * 1.1 * shimmer * (1.0 + 0.16 * wave + 0.35 * near) * glow;
  lit = mix(lit * (1.0 + 0.8 * uPower.z), vec3(1.0, 0.95, 0.93) * glow, uPower.z * uPower.z);
  vec3 led = mix(vec3(0.045, 0.06, 0.075), lit, inside) + vec3(1.0, 0.36, 0.42) * front * glow;
  vec3 panel = vec3(0.027, 0.047, 0.067) + color * 0.07 * inside;
  gl_FragColor = vec4(mix(panel, led, body), 1.0);
}`;

function compile(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type)!;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  return shader;
}

export function LedImage({ src, focus = [0.5, 0.5], eyes = [], cell = 5, className = "", style }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [mode, setMode] = useState<"loading" | "led" | "image">("loading");

  useEffect(() => {
    const canvas = canvasRef.current!;
    const host = box.current!;
    const gl = canvas.getContext("webgl", { alpha: false, antialias: false, depth: false, stencil: false, premultipliedAlpha: false });
    if (!gl) return setMode("image");

    const program = gl.createProgram()!;
    gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAGMENT));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return setMode("image");
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const aPos = gl.getAttribLocation(program, "aPos");
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
    const u = (name: string) => gl.getUniformLocation(program, name);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const image = new Image();
    const grid = document.createElement("canvas");
    const pointer = { x: 0, y: 0, target: 0, value: 0 };
    let width = 1;
    let start = 0;
    let frame = 0;
    let ready = false;
    let disposed = false;

    function layout() {
      if (!ready) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.round(host.clientWidth * dpr));
      const h = Math.max(1, Math.round(host.clientHeight * dpr));
      const px = Math.max(3, Math.round(cell * dpr));
      width = w;
      canvas.width = w;
      canvas.height = h;
      gl!.viewport(0, 0, w, h);
      const cols = Math.ceil(w / px);
      const rows = Math.ceil(h / px);
      const scale = Math.max((cols * px) / image.naturalWidth, (rows * px) / image.naturalHeight);
      const dw = image.naturalWidth * scale;
      const dh = image.naturalHeight * scale;
      const ox = (cols * px - dw) * focus[0];
      const oy = (rows * px - dh) * focus[1];
      grid.width = cols;
      grid.height = rows;
      const ctx = grid.getContext("2d")!;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(image, ox / px, oy / px, dw / px, dh / px);
      gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGB, gl!.RGB, gl!.UNSIGNED_BYTE, grid);
      gl!.uniform2f(u("uRes"), w, h);
      gl!.uniform2f(u("uCells"), cols, rows);
      gl!.uniform1f(u("uCell"), px);
      const packed = new Float32Array(8);
      eyes.slice(0, 2).forEach((eye, i) => packed.set([ox + eye.x * dw, oy + eye.y * dh, eye.rx * dw, eye.ry * dh], i * 4));
      gl!.uniform4fv(u("uEyes"), packed);
      if (still) draw(performance.now());
    }

    function power(t: number) {
      const ease = (x: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 4);
      const heat = t < 0.45 ? 1 : Math.pow(1 - Math.min(1, (t - 0.45) / 0.65), 2);
      return [ease((t - 0.15) / 0.2), ease((t - 0.45) / 0.55), heat] as const;
    }

    function blinkAt(t: number) {
      const cycle = t % 5.2;
      const one = 1 - Math.min(1, Math.abs(cycle - 0.12) / 0.09);
      const two = t % 15.6 > 10.4 ? 1 - Math.min(1, Math.abs(cycle - 0.42) / 0.09) : 0;
      return Math.max(0, one, two);
    }

    function draw(now: number) {
      const t = (now - start) / 1000;
      pointer.value += (pointer.target - pointer.value) * 0.12;
      gl!.uniform1f(u("uTime"), still ? 0 : t);
      gl!.uniform3f(u("uPower"), ...(still ? ([1, 1, 0] as const) : power(t)));
      gl!.uniform3f(u("uPointer"), pointer.x, pointer.y, still ? 0 : pointer.value);
      gl!.uniform1f(u("uBlink"), still || t < 1.1 ? 0 : blinkAt(t - 1.1));
      gl!.drawArrays(gl!.TRIANGLE_STRIP, 0, 4);
    }

    function loop(now: number) {
      if (disposed) return;
      draw(now);
      frame = requestAnimationFrame(loop);
    }

    const move = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const ratio = width / Math.max(1, rect.width);
      pointer.x = (e.clientX - rect.left) * ratio;
      pointer.y = (e.clientY - rect.top) * ratio;
      pointer.target = 1;
    };
    const leave = () => {
      pointer.target = 0;
    };

    const observer = new ResizeObserver(layout);
    image.onload = () => {
      if (disposed) return;
      ready = true;
      layout();
      setMode("led");
      start = performance.now();
      if (!still) frame = requestAnimationFrame(loop);
    };
    image.onerror = () => setMode("image");
    image.src = src;
    observer.observe(host);
    host.addEventListener("pointermove", move);
    host.addEventListener("pointerleave", leave);

    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      host.removeEventListener("pointermove", move);
      host.removeEventListener("pointerleave", leave);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    };
  }, [src, cell, focus[0], focus[1], eyes]);

  return (
    <div ref={box} className={`relative overflow-hidden bg-night-950 ${className}`} style={style}>
      {mode === "image" ? (
        <img src={src} alt="" className="absolute inset-0 size-full object-cover" style={{ objectPosition: `${focus[0] * 100}% ${focus[1] * 100}%` }} />
      ) : (
        <canvas ref={canvasRef} aria-hidden className={`absolute inset-0 size-full ${mode === "led" ? "opacity-100" : "opacity-0"}`} />
      )}
    </div>
  );
}
