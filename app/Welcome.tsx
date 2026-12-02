"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { DEV_PARAM_KEYS } from "@/lib/dev-params";
import { PARTICIPANT_PARAM_KEYS } from "@/lib/participant";

const FORWARDED_KEYS = PARTICIPANT_PARAM_KEYS;

export function Welcome({ devParamsAllowed }: { devParamsAllowed: boolean }) {
  const router = useRouter();
  const params = useSearchParams();
  const [eligible, setEligible] = useState(false);
  const [device, setDevice] = useState(false);
  const [consent, setConsent] = useState(false);

  const start = () => {
    // Forward study-link parameters to the study flow; dev parameters only where allowed.
    const q = new URLSearchParams();
    const keys: readonly string[] = devParamsAllowed ? [...FORWARDED_KEYS, ...DEV_PARAM_KEYS] : FORWARDED_KEYS;
    for (const key of keys) {
      const v = params.get(key);
      if (v) q.set(key, v);
    }
    const qs = q.toString();
    router.push(`/study${qs ? `?${qs}` : ""}`);
  };

  return (
    <main className="mx-auto w-full max-w-2xl px-6 py-14">
      <h1 className="text-3xl font-bold leading-tight tracking-tight text-slate-900">
        Study on AI-Assisted Decision-Making
      </h1>

      <div className="mt-6 rounded-xl border border-amber-300 bg-amber-50 p-5 text-base leading-relaxed text-amber-900">
        <p className="font-semibold">Data collection ended on 25 October 2026.</p>
        <p className="mt-1">
          You can still take part. However, new answers are not part of the analysis, and you will
          not receive a participant hour (VP-Stunde).
        </p>
      </div>

      <div className="mt-6 space-y-4 text-base leading-relaxed text-slate-700">
        <p>Welcome, and thank you for taking part in this study.</p>
        <p>
          In this study, you compare the size of objects. An advanced AI system will support you.
          The study takes about 45 minutes. Please complete it in one sitting.
        </p>
        <p>
          We store your answers, your decisions, and the time you need. The data are used only for
          research on AI-assisted decision-making.
        </p>
        <p>
          You can stop at any time without giving a reason. To stop, simply close this window.
        </p>
      </div>

      <div className="mt-8 space-y-3 rounded-xl border border-slate-200 bg-white p-5">
        <label className="flex cursor-pointer items-start gap-3 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={eligible}
            onChange={(e) => setEligible(e.target.checked)}
            className="mt-0.5 h-4 w-4"
          />
          I am 18 years or older, and my English is at level B2 or higher.
        </label>
        <label className="flex cursor-pointer items-start gap-3 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={device}
            onChange={(e) => setDevice(e.target.checked)}
            className="mt-0.5 h-4 w-4"
          />
          I am using a computer or a laptop, not a phone.
        </label>
        <label className="flex cursor-pointer items-start gap-3 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
            className="mt-0.5 h-4 w-4"
          />
          I have read this information, and I agree to take part and to the processing of my data.
        </label>
      </div>

      <button
        disabled={!eligible || !device || !consent}
        onClick={start}
        className="mt-6 w-full rounded-xl bg-blue-600 px-6 py-3 text-base font-semibold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-300"
      >
        Start
      </button>
    </main>
  );
}
