/** One dot per question of a part: filled when finished, ringed while in progress. */
export function ProgressDots({ done, total }: { done: number; total: number }) {
  return (
    <div
      role="progressbar"
      aria-label={`Question ${Math.min(done + 1, total)} of ${total}`}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={done}
      className="flex items-center gap-1.5"
    >
      {Array.from({ length: total }, (_, i) => (
        <span
          key={i}
          className={`h-2.5 w-2.5 rounded-full ${
            i < done
              ? "bg-blue-600"
              : i === done
                ? "border-2 border-blue-600 bg-white"
                : "border border-slate-300 bg-white"
          }`}
        />
      ))}
    </div>
  );
}
