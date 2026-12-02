export interface Participant {
  /** Identifier supplied through the study link, if any. */
  participantId: string | null;
  /** Code generated per session; shown at the end as proof of participation. */
  participationCode: string;
}

export const PARTICIPANT_PARAM_KEYS = ["pid"] as const;

/** Unambiguous alphabet: no 0/O, 1/I/L. */
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export function generateParticipationCode(random: (n: number) => Uint8Array = randomBytes): string {
  const bytes = random(8);
  const chars = Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]);
  return `${chars.slice(0, 4).join("")}-${chars.slice(4).join("")}`;
}

function randomBytes(n: number): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(n));
}

/** Resolves the optional identifier from the study link parameters. */
export function resolveParticipant(params: Record<string, unknown>): Participant {
  const pid = params.pid;
  return {
    participantId: typeof pid === "string" && pid.trim() ? pid.trim().slice(0, 64) : null,
    participationCode: generateParticipationCode(),
  };
}
