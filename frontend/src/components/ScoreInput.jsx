import { forwardRef } from "react";

const INPUT_STATES = {
  idle: "border-gray-300 bg-white text-gray-900 focus:border-blue-600 focus:ring-4 focus:ring-blue-100",
  // A short blink in blue, which none of the points use
  justSaved: "border-blue-600 bg-blue-100 text-gray-900 ring-4 ring-blue-300",
  error: "border-red-600 bg-red-50 text-gray-900 focus:ring-4 focus:ring-red-200",
  disabled: "border-gray-200 bg-gray-100 text-gray-500 cursor-not-allowed",
};

const SIZES = {
  md: "w-20 h-14 text-2xl",
  lg: "w-28 h-20 text-4xl",
};

const ScoreInput = forwardRef(function ScoreInput(
  { value, onChange, disabled, state = "idle", label, size = "md" },
  ref
) {
  return (
    <input
      ref={ref}
      type="number"
      inputMode="numeric"
      min="0"
      value={value ?? ""}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
      onFocus={(e) => e.target.select()}
      aria-label={label}
      placeholder="–"
      className={`no-arrows ${SIZES[size]} rounded-lg border-2 text-center font-bold tabular-nums outline-none transition duration-300
        placeholder:font-normal placeholder:text-gray-300 ${INPUT_STATES[state]}`}
    />
  );
});

export default ScoreInput;
