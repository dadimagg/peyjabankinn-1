import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { stageLabel } from "../utils/stages";

/** The stages of the competition and the bonus questions as steps, each with its own progress. */
export default function TipProgress({ sections, current, onSelect, disabled }) {
  const { t } = useTranslation();
  const currentRef = useRef(null);
  const currentStage = current?.stage;

  // With many stages the list scrolls sideways on a phone
  useEffect(() => {
    currentRef.current?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [currentStage]);

  return (
    <ol className="mb-4 flex gap-1 overflow-x-auto sm:gap-2">
      {sections.map((section) => {
        const isCurrent = section === current;
        const isComplete = section.done === section.total;
        const label = stageLabel(t, section.stage);
        return (
          <li key={section.stage} ref={isCurrent ? currentRef : null} className="min-w-[4.5rem] flex-1 shrink-0">
            <button
              type="button"
              disabled={disabled}
              aria-current={isCurrent ? "step" : undefined}
              aria-label={`${label}, ${section.done}/${section.total}`}
              onClick={() => onSelect(section)}
              className={`w-full rounded-lg border-2 px-1 py-2 text-center whitespace-nowrap transition ${
                isCurrent ? "border-blue-600 bg-white" : "border-transparent hover:bg-white"
              }`}
            >
              <span
                className={`block text-xs sm:text-sm ${
                  isCurrent ? "font-bold text-blue-600" : "font-semibold text-gray-600"
                }`}
              >
                {label}
              </span>
              <span className="mx-1 my-1.5 block h-2 overflow-hidden rounded-full bg-gray-300">
                <span
                  className="block h-full rounded-full bg-blue-600 transition-all duration-300"
                  style={{ width: `${(section.done / section.total) * 100}%` }}
                />
              </span>
              <span className={`block text-xs tabular-nums ${isComplete ? "font-bold text-blue-600" : "text-gray-600"}`}>
                {isComplete ? "✓ " : ""}
                {section.done}/{section.total}
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
