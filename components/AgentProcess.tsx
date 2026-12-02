"use client";

import { useEffect, useRef, useState } from "react";
import type { AgentIndex, AgentMessage, Condition, OrchestrationResult } from "@/lib/types";
import { RecommendationBox } from "./RecommendationBox";

const AGENT_STYLE = [
  { name: "Agent 1", dot: "bg-sky-500", bubble: "border-sky-200 bg-sky-50", label: "text-sky-800" },
  { name: "Agent 2", dot: "bg-amber-500", bubble: "border-amber-200 bg-amber-50", label: "text-amber-800" },
  { name: "Agent 3", dot: "bg-violet-500", bubble: "border-violet-200 bg-violet-50", label: "text-violet-800" },
];

const AGENTS: AgentIndex[] = [0, 1, 2];
const ANSWERS_AT_MS = 900;
const ADVICE_AT_MS = 2600;

function AgentTag({ agent }: { agent: number }) {
  const s = AGENT_STYLE[agent];
  return (
    <div className="flex items-center gap-2">
      <span className={`inline-block h-2.5 w-2.5 rounded-full ${s.dot}`} />
      <span className={`text-sm font-semibold ${s.label}`}>{s.name}</span>
    </div>
  );
}

/** Pulsing agent-colored skeleton: signals that the result is generated live. */
function PendingBubble({ agent }: { agent: number }) {
  const s = AGENT_STYLE[agent];
  return (
    <div className={`animate-pulse rounded-lg border px-3 py-3 ${s.bubble}`}>
      <div className="h-2.5 w-3/4 rounded bg-slate-400/40" />
      <div className="mt-2 h-2.5 w-1/2 rounded bg-slate-400/40" />
    </div>
  );
}

/** The agent's vote; always visible, also while the details are closed. */
function Vote({ msg, objectA, objectB }: { msg: AgentMessage; objectA: string; objectB: string }) {
  const s = AGENT_STYLE[msg.agent] ?? AGENT_STYLE[0];
  return (
    <div className={`reveal rounded-lg border px-3 py-2 text-xs font-semibold ${s.bubble} ${s.label}`}>
      Option {msg.answer} · {msg.answer === "A" ? objectA : objectB}
    </div>
  );
}

/** The explanation; in the agent team, the one-sentence reply follows at its end. */
function Explanation({ msg, reply }: { msg: AgentMessage; reply?: AgentMessage }) {
  const s = AGENT_STYLE[msg.agent] ?? AGENT_STYLE[0];
  return (
    <div className={`reveal rounded-lg border px-3 py-3 ${s.bubble}`}>
      <p className="text-sm leading-relaxed text-slate-800">{msg.text}</p>
      {reply && (
        <p className="mt-2 border-t border-slate-300/60 pt-2 text-sm leading-relaxed text-slate-800">
          <span className="font-medium text-slate-500">To the team: </span>
          {reply.text}
        </p>
      )}
    </div>
  );
}

/**
 * Both conditions show the three agents' votes side by side. Each agent has
 * its own details area, closed by default, with the explanation of its
 * answer. In the agent team, the explanation ends with the agent's
 * one-sentence reply to the team. Both conditions end in the same advice box.
 */
export function AgentProcess({
  result,
  condition,
  objectA,
  objectB,
  onComplete,
  onDetailsToggle,
}: {
  result: OrchestrationResult | null;
  condition: Condition;
  objectA: string;
  objectB: string;
  onComplete: () => void;
  onDetailsToggle?: (agent: AgentIndex, open: boolean) => void;
}) {
  const [step, setStep] = useState(0);
  const [openDetails, setOpenDetails] = useState([false, false, false]);
  const doneRef = useRef(false);

  // Step 1 shows the votes, step 2 the advice.
  const lastStep = 2;

  useEffect(() => {
    if (!result) return;
    const timers = [ANSWERS_AT_MS, ADVICE_AT_MS].map((ms, index) =>
      setTimeout(() => {
        setStep(index + 1);
        if (index + 1 === lastStep && !doneRef.current) {
          doneRef.current = true;
          onComplete();
        }
      }, ms),
    );
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result, condition]);

  const toggleDetails = (agent: AgentIndex) => {
    const open = !openDetails[agent];
    setOpenDetails((current) => current.map((value, index) => (index === agent ? open : value)));
    onDetailsToggle?.(agent, open);
  };

  const messages = result?.messages ?? [];
  const showAdvice = result !== null && step >= lastStep;
  const synthesis = messages.find((m) => m.agent === 3 && m.phase === 3);

  return (
    <div className="reveal space-y-4">
      <div>
        <h2 className="text-base font-semibold text-slate-900">AI agent responses</h2>
        <p className="mt-1 text-sm text-slate-500">
          {condition === "subagents"
            ? "Each agent answers on its own. The agents do not see each other."
            : "Each agent answers on its own first. Then the agents read each other’s answers and reply."}{" "}
          You can open the details of each agent.
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {AGENTS.map((agent) => {
            const own = messages.find((m) => m.agent === agent && m.phase === 1);
            const reply = messages.find((m) => m.agent === agent && m.phase === 2);
            const open = openDetails[agent];
            return (
              <div key={agent} className="space-y-2">
                <AgentTag agent={agent} />
                {step >= 1 && own ? (
                  <>
                    <Vote msg={own} objectA={objectA} objectB={objectB} />
                    <button
                      type="button"
                      aria-expanded={open}
                      onClick={() => toggleDetails(agent)}
                      className="flex w-full items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 transition-colors hover:border-slate-400"
                    >
                      <span>{open ? "Hide details" : "Show details"}</span>
                      <span aria-hidden="true" className="text-base leading-none text-slate-400">
                        {open ? "−" : "+"}
                      </span>
                    </button>
                    {open && <Explanation msg={own} reply={reply} />}
                  </>
                ) : (
                  <PendingBubble agent={agent} />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {showAdvice && result && (
        <RecommendationBox
          recommendation={result.recommendation}
          objectA={objectA}
          objectB={objectB}
          synthesis={synthesis?.text}
        />
      )}
    </div>
  );
}
