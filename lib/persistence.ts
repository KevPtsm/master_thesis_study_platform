"use client";

import type { AttentionCheckRecord, BlockRatingRecord, StudyEndStatus, TrialRecord } from "./types";
import { PermanentError, retry } from "./retry";

export interface SessionInput {
  participantId: string | null;
  participationCode: string;
  sequence: number;
  assignmentBalanced: boolean;
  conditionOrder: string;
  itemSetOrder: string;
  trialsPerBlock: number;
  correctAdvicePerBlock: number;
}

export interface PersistenceSession {
  sessionId: string | null;
  stored: boolean;
}

export interface StudyEndPayload extends Record<string, unknown> {
  status: StudyEndStatus;
}

let activePromise: Promise<PersistenceSession> | null = null;
let writeQueue: Promise<void> = Promise.resolve();
let writeFailure: unknown = null;
let storageUnavailable = false;

/** Covers a sleeping laptop or a network change; records carry client IDs, so the server ignores repeats. */
const SAVE_RETRY_DELAYS_MS = [1000, 2000, 4000, 8000, 15000];

async function postToLoggingApi(body: unknown): Promise<{ stored: boolean; sessionId?: string | null }> {
  return retry(async () => {
    const response = await fetch("/api/log", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (response.status >= 400 && response.status < 500) {
      throw new PermanentError(`Logging API returned HTTP ${response.status}.`);
    }
    if (!response.ok) throw new Error(`Logging API returned HTTP ${response.status}.`);
    const result = (await response.json()) as { ok?: boolean; stored?: boolean; sessionId?: string | null };
    if (result.ok === false) throw new Error("The database did not store the record.");
    // Without a configured database, records are reported as not stored; the flow then blocks real participants.
    return { stored: Boolean(result.stored), sessionId: result.sessionId ?? null };
  }, SAVE_RETRY_DELAYS_MS);
}

export function recordSession(input: SessionInput): Promise<PersistenceSession> {
  activePromise ??= (async () => {
    const result = await postToLoggingApi({ type: "session", sessionId: crypto.randomUUID(), ...input });
    storageUnavailable = !result.stored;
    return { sessionId: result.sessionId ?? null, stored: result.stored };
  })();
  return activePromise;
}

/** Records are written strictly in order so that partial sessions stay consistent. */
function enqueue(type: "trial" | "attention-check" | "block-rating", record: object): Promise<boolean> {
  const operation = writeQueue.then(async () => {
    if (!activePromise) throw new Error("Persistence session has not been created.");
    const active = await activePromise;
    const persistedRecord = { ...record, sessionId: active.sessionId, recordId: crypto.randomUUID() };
    const result = await postToLoggingApi({ type, ...persistedRecord });
    storageUnavailable ||= !result.stored;
    return result.stored;
  });

  writeQueue = operation.then(
    () => undefined,
    (error) => {
      writeFailure = error;
    },
  );
  return operation;
}

export function saveTrialRecord(record: TrialRecord): Promise<boolean> {
  return enqueue("trial", record);
}

export function saveAttentionCheck(record: AttentionCheckRecord): Promise<boolean> {
  return enqueue("attention-check", record);
}

export function saveBlockRating(record: BlockRatingRecord): Promise<boolean> {
  return enqueue("block-rating", record);
}

export async function finishPersistence(payload: StudyEndPayload): Promise<boolean> {
  await writeQueue;
  if (writeFailure) throw writeFailure;
  if (!activePromise) throw new Error("Persistence session has not been created.");
  const active = await activePromise;
  const result = await postToLoggingApi({ type: "study-end", sessionId: active.sessionId, ...payload });
  return result.stored && !storageUnavailable;
}
