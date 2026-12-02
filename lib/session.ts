"use client";

import { ATTENTION_CHECK_ITEMS, ITEMS } from "./items";
import { buildPlan, TRIALS_PER_BLOCK, type Plan } from "./study-plan";
import { resolveParticipant, type Participant } from "./participant";
import { chooseSequence, SEQUENCE_COUNT } from "./assignment";
import { recordSession, type PersistenceSession } from "./persistence";

export interface StartedSession {
  plan: Plan;
  participant: Participant;
  session: PersistenceSession;
  assignmentBalanced: boolean;
}

interface Assignment {
  sequence: number;
  balanced: boolean;
}

/** Server-side balanced assignment; falls back to a random sequence if unreachable. */
async function assignSequence(): Promise<Assignment> {
  try {
    const response = await fetch("/api/assign", { method: "POST" });
    if (!response.ok) throw new Error(`Sequence assignment returned HTTP ${response.status}.`);
    const result = (await response.json()) as { sequence?: unknown; balanced?: unknown };
    if (typeof result.sequence !== "number" || result.sequence < 1 || result.sequence > SEQUENCE_COUNT) {
      throw new Error("Sequence assignment returned an invalid sequence.");
    }
    return { sequence: result.sequence, balanced: result.balanced === true };
  } catch (error) {
    console.error("Sequence assignment failed, using a random sequence:", error);
    return { sequence: chooseSequence(new Array(SEQUENCE_COUNT).fill(0)), balanced: false };
  }
}

/**
 * Identifies the participant from the study link, assigns a
 * counterbalancing sequence, builds the plan, and records the session.
 */
export async function startSession(pageParams: URLSearchParams, forcedSequence?: number): Promise<StartedSession> {
  const participant = resolveParticipant(Object.fromEntries(pageParams.entries()));
  const assignment = forcedSequence
    ? { sequence: forcedSequence, balanced: false }
    : await assignSequence();
  const plan = buildPlan(ITEMS, ATTENTION_CHECK_ITEMS, assignment.sequence);
  const session = await recordSession({
    participantId: participant.participantId,
    participationCode: participant.participationCode,
    sequence: plan.sequence,
    assignmentBalanced: assignment.balanced,
    conditionOrder: plan.conditionOrder,
    itemSetOrder: plan.itemSetOrder,
    trialsPerBlock: TRIALS_PER_BLOCK,
    correctAdvicePerBlock: plan.correctAdvicePerBlock,
  });
  return { plan, participant, session, assignmentBalanced: assignment.balanced };
}
