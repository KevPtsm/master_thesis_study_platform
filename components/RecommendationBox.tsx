import type { Answer } from "@/lib/types";

/**
 * The final recommendation box. Deliberately identical in both conditions
 * (confound control): only the process leading up to it differs.
 */
export function RecommendationBox({
  recommendation,
  objectA,
  objectB,
  synthesis,
  compact = false,
}: {
  recommendation: Answer;
  objectA: string;
  objectB: string;
  synthesis?: string;
  compact?: boolean;
}) {
  const name = recommendation === "A" ? objectA : objectB;
  return (
    <div className={`reveal rounded-xl border-2 border-blue-600 bg-blue-50 ${compact ? "p-3" : "p-5"}`}>
      <div className={`font-semibold text-slate-900 ${compact ? "text-base" : "text-lg"}`}>
        {name} is taller.
      </div>
      {synthesis && <p className="mt-2 text-sm leading-relaxed text-slate-700">{synthesis}</p>}
    </div>
  );
}
