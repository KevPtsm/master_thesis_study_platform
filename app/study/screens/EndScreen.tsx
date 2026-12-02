import type { ReactNode } from "react";
import { CONTACT_EMAIL } from "@/lib/contact";
import { EmailLink } from "@/components/EmailLink";

function CodeTicket({ code }: { code: string }) {
  return (
    <div className="rounded-lg border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-center font-mono text-2xl font-semibold tracking-wider whitespace-nowrap text-slate-900">
      {code}
    </div>
  );
}

function Step({ marker, children }: { marker: string; children: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span
        aria-hidden
        className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-sm font-semibold text-slate-900"
      >
        {marker}
      </span>
      <div className="min-w-0 flex-1">{children}</div>
    </li>
  );
}

/** Final screen: thank-you, save status, participation code, and debriefing. */
export function EndScreen({
  participationCode,
  saved,
  children,
}: {
  participationCode: string;
  /** null while saving, then whether all records were stored. */
  saved: boolean | null;
  children?: ReactNode;
}) {
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-2xl font-bold text-slate-900">Thank you!</h1>
      <p className="mt-5 text-base leading-relaxed text-slate-700">
        You have completed the study. Thank you very much for your time.{" "}
        {saved === null ? (
          "Your answers are being saved. Please keep this window open."
        ) : saved ? (
          "Your answers have been saved. You can close this window now."
        ) : (
          <span className="font-semibold text-rose-700">
            Your answers could not be saved completely. Please keep this window open and send me an
            email with your participation code. You can find my address below.
          </span>
        )}
      </p>

      <div className="mt-6 rounded-xl border border-amber-300 bg-amber-50 p-5 text-base leading-relaxed text-amber-900">
        <p className="font-semibold">Data collection ended on 25 October 2026.</p>
        <p className="mt-1">
          For this reason, your answers are not part of the analysis, and you will not receive a
          participant hour (VP-Stunde).
        </p>
      </div>

      <section className="mt-6 rounded-xl border border-slate-200 bg-white p-5 text-base leading-relaxed text-slate-700">
        <h2 className="font-bold text-slate-900">Your participation code</h2>
        <div className="mt-4">
          <CodeTicket code={participationCode} />
        </div>
        <p className="mt-3">Please mention this code if you write to me.</p>
        <ul className="mt-6 border-t border-slate-200 pt-5">
          <Step marker="?">
            <p className="wrap-break-word">
              If you have any questions about the study, please write to me at{" "}
              <EmailLink address={CONTACT_EMAIL} />
            </p>
          </Step>
        </ul>
      </section>

      <section className="mt-6 rounded-xl border border-slate-200 bg-white p-5 text-base leading-relaxed text-slate-700">
        <h2 className="font-bold text-slate-900">About this study</h2>
        <div className="mt-2 space-y-3">
          <p>
            This study was not about correct answers. Its goal was to find out how people use the
            advice of AI agents, and whether this changes when each agent works alone or when the
            agents discuss with each other.
          </p>
          <p>
            In particular, I looked at whether people rely on the AI appropriately, too much, or
            too little. For this reason, the AI advice was intentionally wrong in about one third
            of the questions. Please do not take the AI answers in this study as facts.
          </p>
        </div>
      </section>

      {children}
    </div>
  );
}
