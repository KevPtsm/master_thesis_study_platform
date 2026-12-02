import { classify, participantRelianceScores, relianceSummary } from "@/lib/reliance";
import type { Plan } from "@/lib/study-plan";
import type { AttentionCheckRecord, BlockRatingRecord, TrialRecord } from "@/lib/types";

function percent(value: number | null): string {
  return value === null ? "–" : `${Math.round(value * 100)}%`;
}

function fixed(value: number | null): string {
  return value === null ? "–" : value.toFixed(3);
}

/** Development-only summary of the session: reliance scores, ratings, and every trial. */
export function DebugSummary({
  plan,
  records,
  checks,
  blockRatings,
  status,
}: {
  plan: Plan;
  records: TrialRecord[];
  checks: AttentionCheckRecord[];
  blockRatings: BlockRatingRecord[];
  status: string;
}) {
  const scores = participantRelianceScores(records);
  return (
    <div className="mt-10">
      <p className="mb-3 font-mono text-xs text-orange-800">
        debug · sequence {plan.sequence} · {plan.conditionOrder} · sets {plan.itemSetOrder} · correct
        advice/block {plan.correctAdvicePerBlock}/{plan.blocks[0].trials.length} · {status}
      </p>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {[
          { title: "Overall", s: relianceSummary(records) },
          { title: "Subagents", s: relianceSummary(records, "subagents") },
          { title: "Agent team", s: relianceSummary(records, "team") },
        ].map(({ title, s }) => (
          <div key={title} className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-sm font-semibold text-slate-900">{title}</div>
            <div className="mt-2 space-y-1 text-sm text-slate-700">
              <div>
                RAIR: <span className="font-semibold">{percent(s.rair)}</span>{" "}
                <span className="text-slate-400">({s.rairN} {s.rairN === 1 ? "trial" : "trials"})</span>
              </div>
              <div>
                RSR: <span className="font-semibold">{percent(s.rsr)}</span>{" "}
                <span className="text-slate-400">({s.rsrN} {s.rsrN === 1 ? "trial" : "trials"})</span>
              </div>
            </div>
          </div>
        ))}
      </div>
      <div className="mt-4 rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-700">
        <div className="font-semibold text-slate-900">Planned participant contrasts</div>
        <div className="mt-2 grid gap-2 sm:grid-cols-3">
          <div>dRSR: {fixed(scores.dRsr)}</div>
          <div>dRAIR: {fixed(scores.dRair)}</div>
          <div>D: {fixed(scores.differenceInDifferences)}</div>
        </div>
      </div>
      <div className="mt-4 rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-700">
        <div className="font-semibold text-slate-900">Block confidence</div>
        <div className="mt-2 flex gap-6">
          {blockRatings.map((rating) => (
            <div key={rating.block}>
              Part {rating.block} ({rating.condition}): {rating.finalDecisionConfidence}/7
            </div>
          ))}
        </div>
      </div>
      <div className="mt-4 rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-700">
        <div className="font-semibold text-slate-900">Attention checks</div>
        <div className="mt-2 flex gap-6">
          {checks.map((check) => (
            <div key={check.block}>
              Part {check.block} ({check.itemId}): initial {check.initialAnswer}, advice {check.recommendation}, final{" "}
              {check.finalAnswer} · {check.initialAnswer === check.groundTruth ? "passed" : "failed"}
            </div>
          ))}
        </div>
      </div>
      <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500">
            <tr>
              <th className="px-3 py-2">#</th>
              <th className="px-3 py-2">Condition</th>
              <th className="px-3 py-2">Item</th>
              <th className="px-3 py-2">Initial</th>
              <th className="px-3 py-2">Advice</th>
              <th className="px-3 py-2">Final</th>
              <th className="px-3 py-2">Outcome</th>
            </tr>
          </thead>
          <tbody>
            {records.map((r) => {
              const cl = classify(r);
              const mark = (answer: string) => `${answer}${answer === r.groundTruth ? " ✓" : " ✗"}`;
              return (
                <tr key={r.position} className="border-b border-slate-100 last:border-0">
                  <td className="px-3 py-2 text-slate-500">{r.position}</td>
                  <td className="px-3 py-2">{r.condition === "subagents" ? "Subagents" : "Agent team"}</td>
                  <td className="px-3 py-2 text-slate-600">{r.itemId}</td>
                  <td className="px-3 py-2">{mark(r.initialAnswer)}</td>
                  <td className="px-3 py-2">{mark(r.recommendation)}</td>
                  <td className="px-3 py-2">{mark(r.finalAnswer)}</td>
                  <td
                    className={`px-3 py-2 ${
                      cl.tone === "good" ? "text-emerald-700" : cl.tone === "bad" ? "text-rose-700" : "text-slate-500"
                    }`}
                  >
                    {cl.label}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
