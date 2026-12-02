"use client";

const LIKERT_VALUES = [1, 2, 3, 4, 5, 6, 7] as const;

export function LikertScale({
  name,
  value,
  onChange,
  minLabel,
  maxLabel,
}: {
  name: string;
  value: number | null;
  onChange: (value: number) => void;
  minLabel: string;
  maxLabel: string;
}) {
  return (
    <div>
      <div className="grid grid-cols-7 gap-2">
        {LIKERT_VALUES.map((rating) => (
          <label
            key={rating}
            className={`cursor-pointer rounded-lg border py-3 text-center text-sm font-semibold transition-colors ${
              value === rating
                ? "border-blue-600 bg-blue-50 text-blue-800"
                : "border-slate-200 bg-white text-slate-700 hover:border-blue-300"
            }`}
          >
            <input
              className="sr-only"
              type="radio"
              name={name}
              value={rating}
              checked={value === rating}
              onChange={() => onChange(rating)}
            />
            {rating}
          </label>
        ))}
      </div>
      <div className="mt-2 flex justify-between text-xs text-slate-500">
        <span>1 · {minLabel}</span>
        <span>7 · {maxLabel}</span>
      </div>
    </div>
  );
}
