const nf = new Intl.NumberFormat("pt-BR");
export const formatNumber = (n: number) => nf.format(n);

const pad = (n: number) => String(n).padStart(2, "0");

/** 05:12:09 até virar o dia; "3d 4h" quando passa de um dia. */
export function formatClock(seconds: number): string {
  const d = Math.floor(seconds / 86_400);
  const h = Math.floor((seconds % 86_400) / 3_600);
  const m = Math.floor((seconds % 3_600) / 60);
  const s = seconds % 60;
  if (d) return `${d}d ${h}h`;
  return `${pad(h)}:${pad(m)}:${pad(s)}`;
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
