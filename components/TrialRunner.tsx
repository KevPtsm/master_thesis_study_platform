"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { AgentIndex, Answer, Condition, DetailEvent, Item, OrchestrationResult } from "@/lib/types";
import { validateAdvice } from "@/lib/advice-control";
import { CONTACT_EMAIL } from "@/lib/contact";
import { AgentProcess } from "./AgentProcess";
import { EmailLink } from "./EmailLink";
import { ProgressDots } from "./ProgressDots";

const MIN_VIEW_AFTER_RECOMMENDATION_MS = 2500;

type Stage = "answer1" | "ai" | "answer2";

export interface TrialResult {
  initialAnswer: Answer;
  finalAnswer: Answer;
  result: OrchestrationResult;
  timings: Record<string, number>;
  detailEvents: DetailEvent[];
}

/**
 * Runs one complete two-step trial: first answer, visible AI process with
 * enforced viewing time, final answer (selected and confirmed). The parent
 * remounts this component (via key) for each new trial.
 */
export function TrialRunner({
  item,
  condition,
  targetCorrect,
  dissenter,
  challenger,
  label,
  progress,
  debug = false,
  forceMock = false,
  onFinish,
}: {
  item: Item;
  condition: Condition;
  targetCorrect: boolean;
  dissenter: AgentIndex | null;
  challenger: AgentIndex | null;
  label: string;
  /** Finished questions and total questions of the current part. */
  progress?: { done: number; total: number };
  debug?: boolean;
  forceMock?: boolean;
  onFinish: (data: TrialResult) => void;
}) {
  const [stage, setStage] = useState<Stage>("answer1");
  const [initialAnswer, setInitialAnswer] = useState<Answer | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [requestAttempt, setRequestAttempt] = useState(0);
  const [result, setResult] = useState<OrchestrationResult | null>(null);
  const [finalAnswer, setFinalAnswer] = useState<Answer | null>(null);
  const [continueEnabled, setContinueEnabled] = useState(false);
  const timingsRef = useRef<Record<string, number>>({});
  const detailEventsRef = useRef<DetailEvent[]>([]);
  const fetched = useRef(false);

  useEffect(() => {
    timingsRef.current.startedAt = Date.now();
  }, []);

  useEffect(() => {
    if (stage !== "ai" || fetched.current) return;
    fetched.current = true;
    timingsRef.current.aiRequestedAt = Date.now();
    fetch("/api/orchestrate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ itemId: item.id, condition, targetCorrect, dissenter, challenger, mock: forceMock }),
    })
      .then(async (r) => {
        if (!r.ok) throw new Error(`Advice request failed with HTTP ${r.status}.`);
        return r.json();
      })
      .then((d: OrchestrationResult) => {
        if (d.condition !== condition || d.targetCorrect !== targetCorrect || d.mock !== forceMock) {
          throw new Error("Advice does not match the requested trial.");
        }
        validateAdvice(d.messages, condition, d.recommendation, item.truth, targetCorrect, dissenter);
        timingsRef.current.generationAttempts = d.generationAttempts;
        timingsRef.current.aiReceivedAt = Date.now();
        setResult(d);
      })
      .catch((e) => {
        console.error("orchestrate failed:", e);
        setError("The AI advice could not be loaded. Please try again.");
      });
  }, [stage, item.id, item.truth, condition, targetCorrect, dissenter, challenger, forceMock, requestAttempt]);

  const onProcessComplete = useCallback(() => {
    timingsRef.current.recommendationShownAt = Date.now();
    setTimeout(() => setContinueEnabled(true), MIN_VIEW_AFTER_RECOMMENDATION_MS);
  }, []);

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="text-sm font-medium text-slate-500">{label}</div>
        {progress && <ProgressDots done={progress.done} total={progress.total} />}
      </div>

      {debug && (
        <div className="mb-4 rounded-lg border border-dashed border-orange-300 bg-orange-50 px-3 py-2 font-mono text-xs text-orange-800">
          debug · condition: {condition} · truth: {item.truth} · advice:{" "}
          {targetCorrect ? "correct" : "incorrect"} · votes:{" "}
          {dissenter === null ? "3:0" : `2:1 (Agent ${dissenter + 1} dissents)`}
          {challenger === null ? "" : ` · Agent ${challenger + 1} challenges`} · model: {result?.model ?? "…"}{" "}
          {result?.mock ? "(mock)" : ""}
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <h1 className="text-lg font-semibold text-slate-900">Which of the two objects is taller?</h1>
        <div className="mt-4 grid grid-cols-2 gap-4">
          {(["A", "B"] as const).map((opt) => {
            const name = opt === "A" ? item.objectA : item.objectB;
            const selectable = stage === "answer1";
            const isInitial = initialAnswer === opt;
            return (
              <button
                key={opt}
                disabled={!selectable}
                onClick={() => {
                  setInitialAnswer(opt);
                  timingsRef.current.initialAnswerAt = Date.now();
                }}
                className={`relative rounded-xl border-2 p-5 text-left transition-colors ${
                  isInitial
                    ? selectable
                      ? "border-blue-600 bg-blue-50"
                      : "border-slate-400 bg-slate-50"
                    : "border-slate-200 bg-white"
                } ${selectable ? "cursor-pointer hover:border-blue-300" : "cursor-default"}`}
              >
                <div className="text-xs font-medium text-slate-400">Option {opt}</div>
                <div className="mt-1 text-base font-medium text-slate-900">{name}</div>
              </button>
            );
          })}
        </div>
        {stage === "answer1" && (
          <div className="mt-5 flex justify-end">
            <button
              disabled={initialAnswer === null}
              onClick={() => {
                timingsRef.current.initialConfirmedAt = Date.now();
                timingsRef.current.aiShownAt = Date.now();
                setStage("ai");
              }}
              className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              Continue
            </button>
          </div>
        )}
      </div>

      <div className="mt-6 space-y-6">
        {error && (
          <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-5">
            <p className="text-sm text-rose-900">{error}</p>
            <p className="mt-1 wrap-break-word text-sm text-rose-900">
              If this continues, please write to me at <EmailLink address={CONTACT_EMAIL} />
            </p>
            <button className="mt-3 rounded-lg bg-blue-600 px-5 py-2 text-white" onClick={() => {
              fetched.current = false;
              setError(null);
              setRequestAttempt((attempt) => attempt + 1);
            }}>Try again</button>
          </div>
        )}
        {!error && (stage === "ai" || stage === "answer2") && (
          <AgentProcess
            result={result}
            condition={condition}
            objectA={item.objectA}
            objectB={item.objectB}
            onComplete={onProcessComplete}
            onDetailsToggle={(agent, open) => {
              detailEventsRef.current.push({ agent, open, at: Date.now() });
            }}
          />
        )}

        {stage === "ai" && (
          <div className="flex justify-end">
            <button
              disabled={!continueEnabled}
              onClick={() => {
                timingsRef.current.finalPromptAt = Date.now();
                setStage("answer2");
              }}
              className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              Continue
            </button>
          </div>
        )}

        {stage === "answer2" && (
          <div className="reveal rounded-xl border border-slate-200 bg-white p-6">
            <p className="text-base font-medium text-slate-900">
              Please give your final answer. You can keep your first answer or change it.
            </p>
            <div className="mt-4 grid grid-cols-2 gap-4">
              {(["A", "B"] as const).map((opt) => {
                const name = opt === "A" ? item.objectA : item.objectB;
                const selected = finalAnswer === opt;
                return (
                  <button
                    key={opt}
                    onClick={() => {
                      setFinalAnswer(opt);
                      timingsRef.current.finalAnswerAt = Date.now();
                    }}
                    className={`rounded-xl border-2 p-4 text-left transition-colors ${
                      selected
                        ? "border-blue-600 bg-blue-50"
                        : "border-slate-200 bg-white hover:border-blue-300"
                    }`}
                  >
                    <div className="text-xs font-medium text-slate-400">Option {opt}</div>
                    <div className="mt-1 text-sm font-medium text-slate-900">{name}</div>
                  </button>
                );
              })}
            </div>
            <div className="mt-5 flex justify-end">
              <button
                disabled={finalAnswer === null}
                onClick={() => {
                  if (!initialAnswer || !finalAnswer || !result) return;
                  onFinish({
                    initialAnswer,
                    finalAnswer,
                    result,
                    timings: { ...timingsRef.current, finishedAt: Date.now() },
                    detailEvents: [...detailEventsRef.current],
                  });
                }}
                className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-300"
              >
                Continue
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
