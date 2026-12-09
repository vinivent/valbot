const VERTEX = "attribute vec2 a;void main(){gl_Position=vec4(a,0.0,1.0);}";

const FRAGMENT = `precision highp float;
uniform vec2 uRes;
uniform float uTime;
uniform float uSeed;
uniform float uZoom;
uniform float uLines;
uniform float uDim;
uniform vec3 uBase;
uniform vec3 uC0;
uniform vec3 uC1;
uniform vec3 uC2;
uniform vec3 uC3;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = m * p;
    a *= 0.5;
  }
  return v;
}
vec3 ramp(float s, vec3 dark) {
  float x = fract(s) * 6.0;
  float k = smoothstep(0.15, 0.85, fract(x));
  vec3 a = dark;
  vec3 b = uC1;
  if (x >= 1.0 && x < 2.0) { a = uC1; b = uC0; }
  else if (x >= 2.0 && x < 3.0) { a = uC0; b = uC2; k = k * k * k; }
  else if (x >= 3.0 && x < 4.0) { a = uC2; b = uC0; k = 1.0 - (1.0 - k) * (1.0 - k) * (1.0 - k); }
  else if (x >= 4.0 && x < 5.0) { a = uC0; b = uC1; }
  else if (x >= 5.0) { a = uC1; b = dark; }
  return mix(a, b, k);
}

void main() {
  vec2 px = gl_FragCoord.xy;
  vec2 p = px / max(uRes.x, uRes.y) * uZoom + vec2(uSeed * 7.13, uSeed * 3.71);
  float t = uTime * 0.035;
  vec2 q = vec2(fbm(p + vec2(0.0, t)), fbm(p + vec2(5.2, 1.3) - t));
  vec2 r = vec2(fbm(p + 1.9 * q + vec2(1.7, 9.2) + 0.6 * t), fbm(p + 1.9 * q + vec2(8.3, 2.8) - 0.5 * t));
  float f = fbm(p + 2.1 * r);

  vec3 dark = mix(uC3, uC1, 0.35);
  vec3 col = ramp(f * 2.2 + length(q) * 0.9 + t * 0.6, dark);
  col = mix(uBase, col, smoothstep(0.0, 0.32, f) * 0.8 + 0.2);

  float d = abs(fract((f + 0.35 * length(r)) * 10.0) - 0.5);
  float line = smoothstep(0.44, 0.5, d) * uLines;
  vec3 bone = vec3(1.0, 0.95, 0.92);
  if (uDim > 0.0) {
    float glow = smoothstep(0.42, 0.82, f) * smoothstep(0.2, 0.9, length(q));
    col = mix(uBase, col, glow * (1.0 - uDim));
    col = mix(col, bone, line * 0.045);
  } else {
    col = mix(uBase, col, 0.88);
    col = mix(col, mix(col, bone, 0.55), line * 0.22);
  }

  vec2 uv = px / uRes;
  col *= mix(0.78, 1.0, smoothstep(1.3, 0.3, length((uv - 0.5) * vec2(1.0, 1.3))));
  gl_FragColor = vec4(col, 1.0);
}`;

export type MeltOptions = { colors: string[]; base: string; seed: number; animated: boolean; lines: number; dim: number };

type Surface = {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  options: MeltOptions;
  visible: boolean;
  hovered: boolean;
  drawn: boolean;
  time: number;
  width: number;
  height: number;
};

type Engine = {
  gl: WebGLRenderingContext;
  canvas: HTMLCanvasElement;
  uniforms: Record<string, WebGLUniformLocation | null>;
};

const FPS = 30;
const QUALITY = 0.5;
const MAX_PIXELS = 520_000;
const UNIFORMS = ["uRes", "uTime", "uSeed", "uZoom", "uLines", "uDim", "uBase", "uC0", "uC1", "uC2", "uC3"];

let engine: Engine | null | undefined;
const surfaces = new Set<Surface>();
const colorCache = new Map<string, [number, number, number]>();
let frame = 0;
let last = 0;

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function compile(gl: WebGLRenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type)!;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? "shader");
  return shader;
}

function start(): Engine | null {
  if (engine !== undefined) return engine;
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 1024;
    canvas.height = 1024;
    const gl = canvas.getContext("webgl", { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: "low-power" });
    if (!gl) return (engine = null);
    const program = gl.createProgram()!;
    gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAGMENT));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return (engine = null);
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const uniforms = Object.fromEntries(UNIFORMS.map((name) => [name, gl.getUniformLocation(program, name)]));
    canvas.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      engine = null;
      for (const s of surfaces) s.canvas.dataset.lost = "";
    });
    engine = { gl, canvas, uniforms };
  } catch {
    engine = null;
  }
  return engine;
}

export const meltSupported = () => start() !== null;

function rgb(color: string): [number, number, number] {
  const cached = colorCache.get(color);
  if (cached) return cached;
  const probe = document.createElement("canvas").getContext("2d")!;
  probe.canvas.width = probe.canvas.height = 1;
  probe.fillStyle = "#000";
  probe.fillStyle = color;
  probe.fillRect(0, 0, 1, 1);
  const [r, g, b] = probe.getImageData(0, 0, 1, 1).data;
  const value: [number, number, number] = [r! / 255, g! / 255, b! / 255];
  colorCache.set(color, value);
  return value;
}

function draw(s: Surface): void {
  const e = engine;
  if (!e || !s.width || !s.height) return;
  const { gl, canvas, uniforms: u } = e;
  const ratio = Math.min(window.devicePixelRatio || 1, 2) * QUALITY;
  let w = Math.max(1, Math.round(s.width * ratio));
  let h = Math.max(1, Math.round(s.height * ratio));
  const over = Math.sqrt((w * h) / MAX_PIXELS);
  if (over > 1) {
    w = Math.round(w / over);
    h = Math.round(h / over);
  }
  if (canvas.width < w || canvas.height < h) {
    canvas.width = Math.max(canvas.width, w);
    canvas.height = Math.max(canvas.height, h);
  }
  if (s.canvas.width !== w || s.canvas.height !== h) {
    s.canvas.width = w;
    s.canvas.height = h;
  }
  const { colors, base, seed, lines, dim } = s.options;
  const span = Math.max(s.width, s.height);
  gl.viewport(0, 0, w, h);
  gl.uniform2f(u.uRes!, w, h);
  gl.uniform1f(u.uTime!, s.time + seed * 400);
  gl.uniform1f(u.uSeed!, seed);
  gl.uniform1f(u.uZoom!, 1.25 * Math.min(1, Math.max(0.55, span / 1100)));
  gl.uniform1f(u.uLines!, lines);
  gl.uniform1f(u.uDim!, dim);
  gl.uniform3fv(u.uBase!, rgb(base));
  ["uC0", "uC1", "uC2", "uC3"].forEach((name, i) => gl.uniform3fv(u[name]!, rgb(colors[i] ?? colors[0] ?? base)));
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  s.ctx.drawImage(canvas, 0, canvas.height - h, w, h, 0, 0, w, h);
  if (!s.drawn) {
    s.drawn = true;
    s.canvas.dataset.ready = "";
  }
}

const moving = (s: Surface) => !reducedMotion() && (s.options.animated || s.hovered);

function tick(now: number): void {
  frame = 0;
  if (document.visibilityState !== "visible" || !engine) return;
  const due = now - last >= 1000 / FPS - 2;
  const dt = due ? Math.min(now - last, 100) / 1000 : 0;
  if (due) last = now;
  let active = false;
  for (const s of surfaces) {
    if (!s.visible) continue;
    const animate = moving(s);
    if (animate) active = true;
    if (animate) s.time += dt;
    if (!s.drawn || (animate && due)) draw(s);
  }
  if (active) frame = requestAnimationFrame(tick);
}

function wake(): void {
  if (frame || !engine) return;
  last = performance.now();
  frame = requestAnimationFrame(tick);
}

let visibility: IntersectionObserver | null = null;
let sizes: ResizeObserver | null = null;
const byCanvas = new Map<Element, Surface>();

function observers() {
  visibility ??= new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const s = byCanvas.get(entry.target);
        if (s) s.visible = entry.isIntersecting;
      }
      wake();
    },
    { rootMargin: "120px" },
  );
  sizes ??= new ResizeObserver((entries) => {
    for (const entry of entries) {
      const s = byCanvas.get(entry.target);
      if (!s) continue;
      const { width, height } = entry.contentRect;
      if (Math.abs(width - s.width) < 1 && Math.abs(height - s.height) < 1) continue;
      s.width = width;
      s.height = height;
      s.drawn = false;
    }
    wake();
  });
  return { visibility, sizes };
}

document.addEventListener("visibilitychange", wake);

export function attachMelt(canvas: HTMLCanvasElement, options: MeltOptions) {
  const ctx = canvas.getContext("2d");
  if (!start() || !ctx) return null;
  const surface: Surface = { canvas, ctx, options, visible: false, hovered: false, drawn: false, time: 0, width: 0, height: 0 };
  surfaces.add(surface);
  byCanvas.set(canvas, surface);
  const { visibility, sizes } = observers();
  visibility.observe(canvas);
  sizes.observe(canvas);
  const host = canvas.closest(".group") ?? canvas.parentElement;
  const enter = () => {
    surface.hovered = true;
    wake();
  };
  const leave = () => (surface.hovered = false);
  host?.addEventListener("pointerenter", enter);
  host?.addEventListener("pointerleave", leave);
  return {
    update(next: MeltOptions) {
      surface.options = next;
      surface.drawn = false;
      wake();
    },
    dispose() {
      surfaces.delete(surface);
      byCanvas.delete(canvas);
      visibility.unobserve(canvas);
      sizes.unobserve(canvas);
      host?.removeEventListener("pointerenter", enter);
      host?.removeEventListener("pointerleave", leave);
    },
  };
}

export function seedOf(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return ((h >>> 0) % 10_000) / 10_000;
}
