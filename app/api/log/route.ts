import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase";
import { CORRECT_ADVICE_PER_BLOCK, TRIALS_PER_BLOCK } from "@/lib/study-plan";
import type { AttentionCheckRecord, BlockRatingRecord, TrialRecord } from "@/lib/types";

interface SessionPayload {
  type: "session";
  sessionId?: string;
  participantId?: string | null;
  participationCode?: string;
  sequence?: number;
  assignmentBalanced?: boolean;
  conditionOrder?: string;
  itemSetOrder?: string;
  trialsPerBlock?: number;
  correctAdvicePerBlock?: number;
}

interface TrialPayload extends TrialRecord {
  type: "trial";
  recordId?: string;
}

interface AttentionCheckPayload extends AttentionCheckRecord {
  type: "attention-check";
  recordId?: string;
}

interface BlockRatingPayload extends BlockRatingRecord {
  type: "block-rating";
  recordId?: string;
}

interface StudyEndPayload {
  type: "study-end";
  sessionId: string | null;
  status?: string;
}

type Payload = SessionPayload | TrialPayload | AttentionCheckPayload | BlockRatingPayload | StudyEndPayload;

const isCondition = (value: unknown) => value === "subagents" || value === "team";
const isBlock = (value: unknown) => value === 1 || value === 2;
const isAnswer = (value: unknown) => value === "A" || value === "B";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** The client sends the same ID on every retry, so a repeated write is ignored instead of duplicated. */
const recordId = (value: unknown) => (typeof value === "string" && UUID.test(value) ? value : crypto.randomUUID());
const IGNORE_REPEATS = { onConflict: "id", ignoreDuplicates: true };

export async function POST(req: Request) {
  let body: Payload;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const supabase = getSupabase();
  if (!supabase) {
    console.log("[log] Supabase not configured, skipping persistence:", body.type);
    return NextResponse.json({ ok: true, stored: false, sessionId: null });
  }

  if (body.type === "session") {
    if (
      (body.correctAdvicePerBlock !== undefined && body.correctAdvicePerBlock !== CORRECT_ADVICE_PER_BLOCK) ||
      (body.trialsPerBlock !== undefined && body.trialsPerBlock !== TRIALS_PER_BLOCK) ||
      (body.sequence !== undefined && ![1, 2, 3, 4].includes(body.sequence))
    ) {
      return NextResponse.json({ error: "Session does not match the study design." }, { status: 400 });
    }

    const id = recordId(body.sessionId);
    const { error } = await supabase.from("sessions").upsert(
      {
        id,
        participant_id: body.participantId ?? null,
        participation_code: body.participationCode ?? null,
        sequence: body.sequence ?? null,
        assignment_balanced: body.assignmentBalanced ?? null,
        condition_order: body.conditionOrder ?? null,
        item_set_order: body.itemSetOrder ?? null,
        trials_per_block: body.trialsPerBlock ?? null,
        correct_advice_per_block: body.correctAdvicePerBlock ?? null,
        user_agent: req.headers.get("user-agent"),
      },
      IGNORE_REPEATS,
    );
    if (error) {
      console.error("[log] session insert failed:", error.message);
      return NextResponse.json({ ok: false, stored: false, sessionId: null });
    }
    return NextResponse.json({ ok: true, stored: true, sessionId: id });
  }

  if (body.type === "block-rating") {
    if (
      !isBlock(body.block) ||
      !isCondition(body.condition) ||
      !Number.isInteger(body.finalDecisionConfidence) ||
      body.finalDecisionConfidence < 1 ||
      body.finalDecisionConfidence > 7
    ) {
      return NextResponse.json({ error: "Invalid block rating." }, { status: 400 });
    }

    const { error } = await supabase.from("block_ratings").upsert({
      id: recordId(body.recordId),
      session_id: body.sessionId,
      block: body.block,
      condition: body.condition,
      final_decision_confidence: body.finalDecisionConfidence,
    }, IGNORE_REPEATS);
    if (error) {
      console.error("[log] block rating insert failed:", error.message);
      return NextResponse.json({ ok: false, stored: false });
    }
    return NextResponse.json({ ok: true, stored: true });
  }

  if (body.type === "attention-check") {
    if (
      !isBlock(body.block) ||
      !isCondition(body.condition) ||
      ![body.groundTruth, body.recommendation, body.initialAnswer, body.finalAnswer].every(isAnswer)
    ) {
      return NextResponse.json({ error: "Invalid attention check." }, { status: 400 });
    }

    const { error } = await supabase.from("attention_checks").upsert({
      id: recordId(body.recordId),
      session_id: body.sessionId,
      block: body.block,
      condition: body.condition,
      after_trial: body.afterTrial,
      item_id: body.itemId,
      object_a: body.objectA,
      object_b: body.objectB,
      ground_truth: body.groundTruth,
      recommendation: body.recommendation,
      initial_answer: body.initialAnswer,
      final_answer: body.finalAnswer,
      transcript: body.transcript,
      model: body.model,
      mock: body.mock,
      timings: body.timings,
      detail_events: body.detailEvents ?? [],
    }, IGNORE_REPEATS);
    if (error) {
      console.error("[log] attention check insert failed:", error.message);
      return NextResponse.json({ ok: false, stored: false });
    }
    return NextResponse.json({ ok: true, stored: true });
  }

  if (body.type === "study-end") {
    if (!body.sessionId || (body.status !== "completed" && body.status !== "screened-out")) {
      return NextResponse.json({ error: "Invalid study end." }, { status: 400 });
    }
    const { error } = await supabase
      .from("sessions")
      .update({ status: body.status, completed_at: new Date().toISOString() })
      .eq("id", body.sessionId);
    if (error) {
      console.error("[log] session update failed:", error.message);
      return NextResponse.json({ ok: false, stored: false });
    }
    return NextResponse.json({ ok: true, stored: true });
  }

  if (body.type !== "trial" || !isBlock(body.block) || !isCondition(body.condition)) {
    return NextResponse.json({ error: "Invalid trial record." }, { status: 400 });
  }
  const { error } = await supabase.from("trials").upsert({
    id: recordId(body.recordId),
    session_id: body.sessionId,
    position: body.position,
    block: body.block,
    condition: body.condition,
    item_id: body.itemId,
    object_a: body.objectA,
    object_b: body.objectB,
    ground_truth: body.groundTruth,
    target_correct: body.targetCorrect,
    dissenter: body.dissenter ?? null,
    challenger: body.challenger ?? null,
    recommendation: body.recommendation,
    initial_answer: body.initialAnswer,
    final_answer: body.finalAnswer,
    transcript: body.transcript,
    model: body.model,
    mock: body.mock,
    timings: body.timings,
    detail_events: body.detailEvents ?? [],
  }, IGNORE_REPEATS);
  if (error) {
    console.error("[log] trial insert failed:", error.message);
    return NextResponse.json({ ok: false, stored: false });
  }
  return NextResponse.json({ ok: true, stored: true });
}
