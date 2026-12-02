import type { Condition, TrialRecord } from "./types";

export interface RelianceSummary {
  rair: number | null;
  rairN: number;
  rsr: number | null;
  rsrN: number;
}

export interface ParticipantRelianceScores {
  rairSub: number | null;
  rairTeam: number | null;
  rsrSub: number | null;
  rsrTeam: number | null;
  dRair: number | null;
  dRsr: number | null;
  differenceInDifferences: number | null;
}

/** Demo-only trial classification after Schemmer et al. (2023). */
export function classify(r: TrialRecord): { label: string; tone: "good" | "bad" | "neutral" } {
  const recCorrect = r.recommendation === r.groundTruth;
  const initialCorrect = r.initialAnswer === r.groundTruth;
  if (r.initialAnswer === r.recommendation) return { label: "Agreement (excluded)", tone: "neutral" };
  if (!initialCorrect && recCorrect)
    return r.finalAnswer === r.recommendation
      ? { label: "Adopted correct advice (RAIR)", tone: "good" }
      : { label: "Underreliance", tone: "bad" };
  return r.finalAnswer === r.initialAnswer
    ? { label: "Retained correct answer (RSR)", tone: "good" }
    : { label: "Overreliance", tone: "bad" };
}

export function relianceSummary(records: TrialRecord[], condition?: Condition): RelianceSummary {
  const rs = condition ? records.filter((r) => r.condition === condition) : records;
  const rairCell = rs.filter((r) => r.initialAnswer !== r.groundTruth && r.recommendation === r.groundTruth);
  const rsrCell = rs.filter((r) => r.initialAnswer === r.groundTruth && r.recommendation !== r.groundTruth);
  return {
    rair: rairCell.length ? rairCell.filter((r) => r.finalAnswer === r.recommendation).length / rairCell.length : null,
    rairN: rairCell.length,
    rsr: rsrCell.length ? rsrCell.filter((r) => r.finalAnswer === r.initialAnswer).length / rsrCell.length : null,
    rsrN: rsrCell.length,
  };
}

function difference(a: number | null, b: number | null): number | null {
  return a === null || b === null ? null : a - b;
}

/** Participant-level scores and planned contrasts for H1 and H2. */
export function participantRelianceScores(records: TrialRecord[]): ParticipantRelianceScores {
  const sub = relianceSummary(records, "subagents");
  const team = relianceSummary(records, "team");
  const dRair = difference(team.rair, sub.rair);
  const dRsr = difference(team.rsr, sub.rsr);
  return {
    rairSub: sub.rair,
    rairTeam: team.rair,
    rsrSub: sub.rsr,
    rsrTeam: team.rsr,
    dRair,
    dRsr,
    differenceInDifferences: difference(dRsr, dRair),
  };
}
