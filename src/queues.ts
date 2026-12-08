const QUEUES: Record<string, string> = {
  competitive: "Competitivo",
  unrated: "Sem classificação",
  swiftplay: "Frenético",
  premier: "Premier",
  spikerush: "Disputa da Spike",
  deathmatch: "Mata-mata",
  hurm: "Mata-mata em equipe",
  ggteam: "Escalada",
  newmap: "Mapa novo",
  onefa: "Replicação",
  snowball: "Guerra de bolas de neve",
  "": "Personalizada",
};

const ROUND_BASED = new Set(["competitive", "unrated", "swiftplay", "premier", "spikerush", "newmap"]);

export const queueLabel = (id: string | null | undefined): string => (id === null || id === undefined ? "Fila desconhecida" : (QUEUES[id] ?? id));

export const isRoundBased = (id: string): boolean => ROUND_BASED.has(id);
