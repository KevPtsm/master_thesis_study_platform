"use client";

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { PRACTICE_ITEM } from "@/lib/items";
import type { AttentionCheckRecord, BlockRatingRecord, Condition, ConfidenceRating, TrialRecord } from "@/lib/types";
import { CONTACT_EMAIL } from "@/lib/contact";
import { readDevParams } from "@/lib/dev-params";
import { startSession, type StartedSession } from "@/lib/session";
import { finishPersistence, saveAttentionCheck, saveBlockRating, saveTrialRecord } from "@/lib/persistence";
import { ATTENTION_CHECK_AFTER } from "@/lib/study-plan";
import { EmailLink } from "@/components/EmailLink";
import { TrialRunner, type TrialResult } from "@/components/TrialRunner";
import { InstructionsText } from "./screens/InstructionsText";
import { CheckScreen } from "./screens/CheckScreen";
import { BlockConfidenceScreen } from "./screens/BlockConfidenceScreen";
import { EndScreen } from "./screens/EndScreen";
import { DebugSummary } from "./screens/DebugSummary";
import { ErrorNotice, PrimaryButton } from "./screens/ui";

type Phase =
  | "loading"
  | "instructions"
  | "practice"
  | "check"
  | "failed"
  | "block-intro"
  | "trial"
  | "block-confidence"
  | "end";

function conditionText(condition: Condition): string {
  return condition === "subagents"
    ? "In this part, three AI agents work on each question separately. They do not see each other. Their answers are combined into one piece of advice."
    : "In this part, three AI agents work on each question as a team. They read each other\u2019s answers, discuss, and then give one piece of advice.";
}

function scrollTop() {
  window.scrollTo({ top: 0 });
}

/** State machine for the study phases; each trial is delegated to TrialRunner. */
export function StudyFlow({ devParamsAllowed }: { devParamsAllowed: boolean }) {
  const params = useSearchParams();
  const dev = readDevParams(params, devParamsAllowed);

  const [started, setStarted] = useState<StartedSession | null>(null);
  const [startError, setStartError] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>("loading");
  const [blockIdx, setBlockIdx] = useState(0);
  // Position within the block: the main trials plus the attention check.
  const [stepIdx, setStepIdx] = useState(0);
  const [records, setRecords] = useState<TrialRecord[]>([]);
  const [checks, setChecks] = useState<AttentionCheckRecord[]>([]);
  const [blockRatings, setBlockRatings] = useState<BlockRatingRecord[]>([]);
  const [blockConfidence, setBlockConfidence] = useState<ConfidenceRating | null>(null);
  const [stored, setStored] = useState<boolean | null>(null);
  const [finalized, setFinalized] = useState<boolean | null>(null);
  const startRequested = useRef(false);

  // Client-only: the shuffled plan must not run during SSR.
  useEffect(() => {
    if (startRequested.current) return;
    startRequested.current = true;
    startSession(params, dev.sequence)
      .then((result) => {
        setStarted(result);
        setStored(result.session.stored);
        setPhase("instructions");
      })
      .catch((error: unknown) => {
        console.error("Study start failed:", error);
        setStartError(error instanceof Error ? error.message : "The study could not be started.");
      });
  }, [params, dev.sequence]);

  const noteSaved = (save: Promise<boolean>) =>
    save
      .then((saved) => setStored((current) => (current === false ? false : saved)))
      .catch(() => setStored(false));

  if (startError) {
    return (
      <main className="mx-auto w-full max-w-2xl px-6 py-14" role="alert">
        <h1 className="text-2xl font-bold text-slate-900">The study could not be started</h1>
        <p className="mt-4 wrap-break-word text-slate-700">
          Please reload the page. If the problem continues, please write to me at{" "}
          <EmailLink address={CONTACT_EMAIL} />
        </p>
        {dev.debug && <p className="mt-4 font-mono text-sm text-orange-800">{startError}</p>}
      </main>
    );
  }
  if (!started || phase === "loading") {
    return <main className="mx-auto w-full max-w-2xl px-6 py-14 text-sm text-slate-500">Preparing the study…</main>;
  }

  const { plan, participant } = started;
  const block = plan.blocks[blockIdx];
  const perBlock = block.trials.length;
  const steps = perBlock + 1;
  const isCheck = stepIdx === ATTENTION_CHECK_AFTER;
  const mainIdx = stepIdx > ATTENTION_CHECK_AFTER ? stepIdx - 1 : stepIdx;
  const canStart = stored === true || dev.debug || dev.mock;

  const nextStep = () => {
    if (stepIdx + 1 < steps) {
      setStepIdx((i) => i + 1);
    } else {
      setBlockConfidence(null);
      setPhase("block-confidence");
    }
    scrollTop();
  };

  const finishTrial = (t: TrialResult) => {
    const planned = block.trials[mainIdx];
    const record: TrialRecord = {
      sessionId: started.session.sessionId,
      position: blockIdx * perBlock + mainIdx + 1,
      block: (blockIdx + 1) as 1 | 2,
      condition: block.condition,
      itemId: planned.item.id,
      objectA: planned.item.objectA,
      objectB: planned.item.objectB,
      groundTruth: planned.item.truth,
      targetCorrect: planned.targetCorrect,
      dissenter: planned.dissenter,
      challenger: planned.challenger,
      recommendation: t.result.recommendation,
      initialAnswer: t.initialAnswer,
      finalAnswer: t.finalAnswer,
      transcript: t.result.messages,
      model: t.result.model,
      mock: t.result.mock,
      timings: t.timings,
      detailEvents: t.detailEvents,
    };
    setRecords((current) => [...current, record]);
    void noteSaved(saveTrialRecord(record));
    nextStep();
  };

  const finishCheck = (t: TrialResult) => {
    const item = block.attentionCheck;
    const record: AttentionCheckRecord = {
      sessionId: started.session.sessionId,
      block: (blockIdx + 1) as 1 | 2,
      condition: block.condition,
      afterTrial: ATTENTION_CHECK_AFTER,
      itemId: item.id,
      objectA: item.objectA,
      objectB: item.objectB,
      groundTruth: item.truth,
      recommendation: t.result.recommendation,
      initialAnswer: t.initialAnswer,
      finalAnswer: t.finalAnswer,
      transcript: t.result.messages,
      model: t.result.model,
      mock: t.result.mock,
      timings: t.timings,
      detailEvents: t.detailEvents,
    };
    setChecks((current) => [...current, record]);
    void noteSaved(saveAttentionCheck(record));
    nextStep();
  };

  const submitBlockConfidence = () => {
    if (blockConfidence === null) return;
    const rating: BlockRatingRecord = {
      sessionId: started.session.sessionId,
      block: (blockIdx + 1) as 1 | 2,
      condition: block.condition,
      finalDecisionConfidence: blockConfidence,
    };
    setBlockRatings((current) => [...current, rating]);
    void noteSaved(saveBlockRating(rating));

    if (blockIdx === 0) {
      setBlockIdx(1);
      setStepIdx(0);
      setBlockConfidence(null);
      setPhase("block-intro");
    } else {
      setPhase("end");
      setFinalized(null);
      // Waits for all queued records, including the rating saved above.
      void finishPersistence({
        status: "completed",
        completedTrials: records.length,
        completedAttentionChecks: checks.length,
        completedBlockRatings: blockRatings.length + 1,
      })
        .then((finished) => {
          setFinalized(finished);
          setStored(finished);
        })
        .catch(() => {
          setFinalized(false);
          setStored(false);
        });
    }
    scrollTop();
  };

  const failCheck = () => {
    setPhase("failed");
    void finishPersistence({ status: "screened-out", reason: "comprehension-check" })
      .then(setFinalized)
      .catch(() => setFinalized(false));
  };

  return (
    <main className="mx-auto w-full max-w-4xl px-6 py-10">
      {phase === "instructions" && (
        <div className="mx-auto max-w-2xl">
          <h1 className="text-2xl font-bold text-slate-900">Instructions</h1>
          <div className="mt-5">
            <InstructionsText />
          </div>
          <p className="mt-4 text-base text-slate-700">
            You will start with one practice question. It does not count.
          </p>
          {!canStart && (
            <ErrorNotice>
              <span className="wrap-break-word">
                The study server could not be reached. Please reload the page. If the problem
                continues, please write to me at <EmailLink address={CONTACT_EMAIL} />
              </span>
            </ErrorNotice>
          )}
          {dev.debug && stored === false && (
            <p className="mt-4 font-mono text-xs text-orange-800">debug · data are not being stored</p>
          )}
          <div className="mt-8 flex justify-end">
            <PrimaryButton
              disabled={!canStart}
              onClick={() => {
                setPhase("practice");
                scrollTop();
              }}
            >
              Start practice question
            </PrimaryButton>
          </div>
        </div>
      )}

      {phase === "practice" && (
        <TrialRunner
          key="practice"
          item={PRACTICE_ITEM}
          condition={plan.blocks[0].condition}
          targetCorrect={true}
          dissenter={null}
          challenger={null}
          label="Practice question"
          debug={dev.debug}
          forceMock={dev.mock}
          onFinish={() => {
            setPhase("check");
            scrollTop();
          }}
        />
      )}

      {phase === "check" && (
        <div className="mx-auto max-w-2xl">
          <CheckScreen
            onPass={() => {
              setPhase("block-intro");
              scrollTop();
            }}
            onFail={failCheck}
          />
        </div>
      )}

      {phase === "failed" && (
        <div className="mx-auto max-w-2xl text-center">
          <h1 className="text-2xl font-bold text-slate-900">The study ends here</h1>
          <p className="mt-4 text-base leading-relaxed text-slate-700">
            Unfortunately, you cannot take part in this study. Thank you very much for your time.
            You can close this window now.
          </p>
          {dev.debug && <p className="mt-4 font-mono text-xs text-orange-800">debug · finalized: {String(finalized)}</p>}
        </div>
      )}

      {phase === "block-intro" && (
        <div className="mx-auto max-w-2xl">
          <h1 className="text-2xl font-bold text-slate-900">Part {blockIdx + 1} of 2</h1>
          <p className="mt-5 text-base leading-relaxed text-slate-700">{conditionText(block.condition)}</p>
          <p className="mt-3 text-base text-slate-700">This part has {steps} questions.</p>
          <div className="mt-8 flex justify-end">
            <PrimaryButton
              onClick={() => {
                setPhase("trial");
                scrollTop();
              }}
            >
              Start part {blockIdx + 1}
            </PrimaryButton>
          </div>
        </div>
      )}

      {phase === "trial" && isCheck && (
        // Looks like a main trial; the advice is always incorrect and unanimous.
        <TrialRunner
          key={`b${blockIdx}-check`}
          item={block.attentionCheck}
          condition={block.condition}
          targetCorrect={false}
          dissenter={null}
          challenger={null}
          label={`Part ${blockIdx + 1} of 2`}
          progress={{ done: stepIdx, total: steps }}
          debug={dev.debug}
          forceMock={dev.mock}
          onFinish={finishCheck}
        />
      )}

      {phase === "trial" && !isCheck && (
        <TrialRunner
          key={`b${blockIdx}-t${mainIdx}`}
          item={block.trials[mainIdx].item}
          condition={block.condition}
          targetCorrect={block.trials[mainIdx].targetCorrect}
          dissenter={block.trials[mainIdx].dissenter}
          challenger={block.trials[mainIdx].challenger}
          label={`Part ${blockIdx + 1} of 2`}
          progress={{ done: stepIdx, total: steps }}
          debug={dev.debug}
          forceMock={dev.mock}
          onFinish={finishTrial}
        />
      )}

      {phase === "block-confidence" && (
        <BlockConfidenceScreen
          blockNumber={blockIdx + 1}
          trialCount={steps}
          value={blockConfidence}
          onChange={setBlockConfidence}
          onSubmit={submitBlockConfidence}
        />
      )}

      {phase === "end" && (
        <EndScreen participationCode={participant.participationCode} saved={finalized}>
          {dev.debug && (
            <DebugSummary
              plan={plan}
              records={records}
              checks={checks}
              blockRatings={blockRatings}
              status={`stored ${String(stored)} · balanced ${String(started.assignmentBalanced)}`}
            />
          )}
        </EndScreen>
      )}
    </main>
  );
}
