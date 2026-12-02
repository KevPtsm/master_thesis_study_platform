"use client";

import type { ConfidenceRating } from "@/lib/types";
import { LikertScale } from "./LikertScale";
import { PrimaryButton } from "./ui";

export function BlockConfidenceScreen({
  blockNumber,
  trialCount,
  value,
  onChange,
  onSubmit,
}: {
  blockNumber: number;
  trialCount: number;
  value: ConfidenceRating | null;
  onChange: (rating: ConfidenceRating) => void;
  onSubmit: () => void;
}) {
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-2xl font-bold text-slate-900">Part {blockNumber} complete</h1>
      <fieldset className="mt-6 rounded-xl border border-slate-200 bg-white p-6">
        <legend className="px-1 text-base font-medium text-slate-900">
          Thinking about the {trialCount} questions in this part, how confident were you in your final
          decisions?
        </legend>
        <div className="mt-5">
          <LikertScale
            name={`block-confidence-${blockNumber}`}
            value={value}
            onChange={(rating) => onChange(rating as ConfidenceRating)}
            minLabel="Not at all confident"
            maxLabel="Very confident"
          />
        </div>
      </fieldset>
      <div className="mt-6 flex justify-end">
        <PrimaryButton disabled={value === null} onClick={onSubmit}>
          Continue
        </PrimaryButton>
      </div>
    </div>
  );
}
