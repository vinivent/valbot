const nf = new Intl.NumberFormat("pt-BR");
export const formatNumber = (n: number) => nf.format(n);

const pad = (n: number) => String(n).padStart(2, "0");

export function formatClock(seconds: number): string {
  const d = Math.floor(seconds / 86_400);
  const h = Math.floor((seconds % 86_400) / 3_600);
  const m = Math.floor((seconds % 3_600) / 60);
  const s = seconds % 60;
  if (d) return `${d}d ${h}h`;
  return `${pad(h)}:${pad(m)}:${pad(s)}`;
}

export function formatElapsed(seconds: number): string {
  const h = Math.floor(seconds / 3_600);
  const m = Math.floor((seconds % 3_600) / 60);
  return h ? `${h}:${pad(m)}:${pad(seconds % 60)}` : `${m}:${pad(seconds % 60)}`;
}

const pf = new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: 0 });
export const formatPercent = (ratio: number) => pf.format(ratio);

const df = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const formatRatio = (n: number) => df.format(n);

export const plural = (n: number, one: string, many: string) => `${formatNumber(n)} ${n === 1 ? one : many}`;

const dtf = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
export const formatDateTime = (ms: number) => dtf.format(ms);

export function formatDuration(ms: number): string {
  const minutes = Math.round(ms / 60_000);
  return minutes >= 60 ? `${Math.floor(minutes / 60)}h${pad(minutes % 60)}` : `${minutes} min`;
}

const rtf = new Intl.RelativeTimeFormat("pt-BR", { numeric: "auto" });
export function timeAgo(ms: number): string {
  const diff = (ms - Date.now()) / 1000;
  const steps: [Intl.RelativeTimeFormatUnit, number][] = [
    ["day", 86_400],
    ["hour", 3_600],
    ["minute", 60],
  ];
  for (const [unit, size] of steps) if (Math.abs(diff) >= size) return rtf.format(Math.round(diff / size), unit);
  return "agora";
}

export const RARITY_PT: Record<string, string> = { Select: "Select", Deluxe: "Deluxe", Premium: "Premium", Exclusive: "Exclusive", Ultra: "Ultra" };

export const CATEGORY_PT: Record<string, string> = {
  Sidearm: "Pistolas",
  SMG: "Submetralhadoras",
  Shotgun: "Escopetas",
  Rifle: "Rifles",
  Sniper: "Snipers",
  Heavy: "Pesadas",
  Melee: "Corpo a corpo",
  Other: "Outras",
};

export const LEVEL_KIND_PT: Record<string, string> = {
  VFX: "Efeitos visuais",
  Animation: "Animação",
  Finisher: "Finalização",
  KillCounter: "Contador de abates",
  KillBanner: "Banner de abate",
  KillEffect: "Efeito de abate",
  SoundEffects: "Efeitos sonoros",
  InspectAndKill: "Inspeção e abate",
  AttackerDefenderSwap: "Troca atacante/defensor",
  TopFrag: "Top frag",
  Randomizer: "Aleatório",
};
