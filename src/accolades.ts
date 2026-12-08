import type { Accolades } from "./riot/api.ts";

export type AccoladeView = { id: string; label: string; count: number; record: string | null };

type Definition = { label: string; record: (best: number) => string | null };

const none = () => null;
const perMatch = (best: number) => (best > 0 ? `${Math.round(best)} numa partida` : null);

const DEFINITIONS: [string, Definition][] = [
  ["745b27f0-4bc2-13a4-4ee7-77be323155c2", { label: "MVP da partida", record: none }],
  ["4815a8a2-4649-9bfe-afd2-38ae9cc22898", { label: "Magistral", record: none }],
  ["1c926cba-48cb-8aeb-c68d-a1ba2d012784", { label: "Top frag", record: (b) => (b > 0 ? `${Math.round(b)} abates` : null) }],
  ["244cf4ab-4c27-cc59-3323-c985858d6ddb", { label: "Aces", record: (b) => (b > 1 ? `${Math.round(b)} numa partida` : null) }],
  ["0497d585-42ad-61a7-42bc-189571f40e2c", { label: "Clutches", record: perMatch }],
  ["1b13755f-4d5a-2c9e-6a39-bea7e6c53e7f", { label: "Abates", record: perMatch }],
  ["6dc31cfd-41da-895f-9246-a8b63558cdb8", { label: "Dano", record: (b) => (b > 0 ? `${Math.round(b)} ADR` : null) }],
  ["2c8b6129-4384-230d-c7e5-cda12019533c", { label: "Headshots", record: (b) => (b > 0 ? `${Math.round(b * 100)}% HS` : null) }],
  ["bfe96c47-44d0-e473-585d-749146d2d05e", { label: "First bloods", record: perMatch }],
  ["3bc0563a-4fe9-a15c-0078-23a3408d64b5", { label: "Trocas", record: perMatch }],
  ["e43f9acb-448c-4aa1-1591-6db72c0b8dae", { label: "Assistências", record: perMatch }],
  ["352a3ac8-4b2c-db6a-1f36-c0a67b428e65", { label: "Plantes", record: perMatch }],
];

const LIFETIME = "00000000-0000-0000-0000-000000000000";

export function lifetimeAccolades(raw: Accolades): AccoladeView[] {
  const earned = raw.tempS?.[LIFETIME]?.tempA ?? {};
  return DEFINITIONS.flatMap(([id, def]) => {
    const entry = earned[id];
    return entry?.tempC ? [{ id, label: def.label, count: entry.tempC, record: def.record(entry.tempB) }] : [];
  });
}

export function accoladesByMatch(raw: Accolades, puuid: string): Map<string, string[]> {
  const byMatch = new Map<string, string[]>();
  for (const match of raw.tempM ?? []) {
    const ids = Object.keys(match.tempP?.[puuid]?.tempA ?? {});
    const labels = DEFINITIONS.filter(([id]) => ids.includes(id)).map(([, def]) => def.label);
    if (labels.length) byMatch.set(match.id, labels);
  }
  return byMatch;
}
