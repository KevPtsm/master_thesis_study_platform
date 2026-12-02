"use client";

import { useState } from "react";
import { shuffle } from "@/lib/study-plan";
import { InstructionsText } from "./InstructionsText";
import { PrimaryButton } from "./ui";

const CHECK_QUESTIONS = [
  {
    q: "When do you give your first answer?",
    options: ["Before I see the AI advice.", "After I see the AI advice.", "I answer only one time."],
    correct: 0,
    hint: "Remember: you answer alone first. The AI advice comes after your first answer.",
  },
  {
    q: "After the AI advice, can you change your answer?",
    options: [
      "Yes. I can keep my answer or change it.",
      "No. My first answer is final.",
      "The AI gives the final answer for me.",
    ],
    correct: 0,
    hint: "Remember: after the advice, you can keep your answer or change it.",
  },
  {
    q: "Can you write messages to the AI agents?",
    options: ["No. I can only watch them.", "Yes. I can chat with them.", "Only in the second part of the study."],
    correct: 0,
    hint: "Remember: you cannot write to the AI agents. You can only watch.",
  },
];

/** Comprehension check: one hint after a wrong first attempt, a second failure ends the session. */
export function CheckScreen({ onPass, onFail }: { onPass: () => void; onFail: () => void }) {
  const [order] = useState(() => CHECK_QUESTIONS.map((q) => shuffle(q.options.map((_, i) => i))));
  const [answers, setAnswers] = useState<Array<number | null>>(CHECK_QUESTIONS.map(() => null));
  const [attempt, setAttempt] = useState(1);
  const [wrong, setWrong] = useState<number[]>([]);

  const submit = () => {
    const w = CHECK_QUESTIONS.map((q, i) => (answers[i] === q.correct ? -1 : i)).filter((i) => i >= 0);
    if (w.length === 0) return onPass();
    if (attempt >= 2) return onFail();
    setWrong(w);
    setAttempt(2);
    window.scrollTo({ top: 0 });
  };

  return (
    <div>
      <h1 className="text-2xl font-bold text-slate-900">Three short questions</h1>
      <p className="mt-2 text-base text-slate-600">
        Please show that the task is clear. Choose one answer for each question.
      </p>
      {attempt === 2 && (
        <div className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          Some answers were not correct. Please read the notes below and try one more time.
        </div>
      )}
      <div className="mt-6 space-y-6">
        {CHECK_QUESTIONS.map((q, qi) => (
          <div key={qi} className="rounded-xl border border-slate-200 bg-white p-5">
            <p className="text-base font-medium text-slate-900">{q.q}</p>
            {wrong.includes(qi) && <p className="mt-2 text-sm text-amber-700">{q.hint}</p>}
            <div className="mt-3 space-y-2">
              {order[qi].map((oi) => (
                <label
                  key={oi}
                  className={`flex cursor-pointer items-center gap-3 rounded-lg border p-3 text-sm transition-colors ${
                    answers[qi] === oi
                      ? "border-blue-600 bg-blue-50 text-slate-900"
                      : "border-slate-200 text-slate-700 hover:border-blue-300"
                  }`}
                >
                  <input
                    type="radio"
                    name={`q${qi}`}
                    checked={answers[qi] === oi}
                    onChange={() => setAnswers((a) => a.map((v, i) => (i === qi ? oi : v)))}
                    className="h-4 w-4"
                  />
                  {q.options[oi]}
                </label>
              ))}
            </div>
          </div>
        ))}
      </div>
      <details className="mt-6 rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-600">
        <summary className="cursor-pointer font-medium text-slate-800">Show the instructions again</summary>
        <div className="mt-4">
          <InstructionsText />
        </div>
      </details>
      <div className="mt-6 flex justify-end">
        <PrimaryButton disabled={answers.some((a) => a === null)} onClick={submit}>
          Check my answers
        </PrimaryButton>
      </div>
    </div>
  );
}
