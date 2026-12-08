export type ValorantPresence = {
  state: string | null;
  idle: boolean;
  queueId: string | null;
  mapUrl: string | null;
  provisioning: string | null;
  partyId: string | null;
  partySize: number | null;
  partyMax: number | null;
  partyOwner: boolean;
  partyState: string | null;
  queueEnteredAt: number | null;
  score: { ally: number; enemy: number } | null;
  tier: number | null;
  accountLevel: number | null;
  cardId: string | null;
  titleId: string | null;
};

type Raw = Record<string, unknown>;

const asObject = (value: unknown): Raw => (value && typeof value === "object" && !Array.isArray(value) ? (value as Raw) : {});
const asText = (value: unknown): string | null => (typeof value === "string" && value ? value : null);
const asNumber = (value: unknown): number | null => (typeof value === "number" && Number.isFinite(value) ? value : null);
const first = (...values: unknown[]): unknown => values.find((v) => v !== undefined && v !== null && v !== "");

export function parseRiotTime(value: unknown): number | null {
  if (typeof value !== "string" || !value || value.startsWith("0001")) return null;
  const dotted = value.match(/^(\d{4})\.(\d{2})\.(\d{2})-(\d{2})\.(\d{2})\.(\d{2})$/);
  const ms = dotted ? Date.UTC(+dotted[1]!, +dotted[2]! - 1, +dotted[3]!, +dotted[4]!, +dotted[5]!, +dotted[6]!) : Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

export function decodePresencePayload(base64: string | null | undefined): Raw | null {
  if (!base64) return null;
  try {
    const parsed: unknown = JSON.parse(Buffer.from(base64, "base64").toString("utf8"));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Raw) : null;
  } catch {
    return null;
  }
}

export function decodeValorantPresence(base64: string | null | undefined): ValorantPresence | null {
  const raw = decodePresencePayload(base64);
  if (!raw) return null;
  const match = asObject(raw.matchPresenceData);
  const party = asObject(raw.partyPresenceData);
  const player = asObject(raw.playerPresenceData);
  const ally = asNumber(first(raw.partyOwnerMatchScoreAllyTeam, party.partyOwnerMatchScoreAllyTeam));
  const enemy = asNumber(first(raw.partyOwnerMatchScoreEnemyTeam, party.partyOwnerMatchScoreEnemyTeam));
  return {
    state: asText(first(raw.sessionLoopState, match.sessionLoopState, party.partyOwnerSessionLoopState)),
    idle: raw.isIdle === true,
    queueId: asText(first(raw.queueId, match.queueId)),
    mapUrl: asText(first(raw.matchMap, match.matchMap, party.partyOwnerMatchMap)),
    provisioning: asText(first(raw.provisioningFlow, match.provisioningFlow, party.partyOwnerProvisioningFlow)),
    partyId: asText(first(raw.partyId, party.partyId)),
    partySize: asNumber(first(raw.partySize, party.partySize)),
    partyMax: asNumber(first(raw.maxPartySize, party.maxPartySize)),
    partyOwner: first(raw.isPartyOwner, party.isPartyOwner) === true,
    partyState: asText(first(raw.partyState, party.partyState)),
    queueEnteredAt: parseRiotTime(first(raw.queueEntryTime, party.queueEntryTime)),
    score: ally !== null && enemy !== null ? { ally, enemy } : null,
    tier: asNumber(first(raw.competitiveTier, player.competitiveTier)),
    accountLevel: asNumber(first(raw.accountLevel, player.accountLevel)),
    cardId: asText(first(raw.playerCardId, player.playerCardId)),
    titleId: asText(first(raw.playerTitleId, player.playerTitleId)),
  };
}
