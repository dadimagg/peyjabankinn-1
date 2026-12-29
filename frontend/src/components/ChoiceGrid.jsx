import { useTranslation } from "react-i18next";
import Flag from "./Flag";

/** The choices of a bonus question, with a flag on those that are teams. */
export default function ChoiceGrid({ question, selected, onSelect, onClear, disabled, teams = {} }) {
  const { t } = useTranslation();
  const count = question.choices.length;
  // Long lists, such as all the teams, use the width on larger screens
  const columns = count > 8 ? "min-[360px]:grid-cols-2 md:grid-cols-3 lg:grid-cols-4" : count > 4 ? "min-[360px]:grid-cols-2" : "";

  return (
    <>
      <div className={`grid gap-2 ${columns}`}>
        {question.choices.map((choice) => {
          const name = choice.choice.choice;
          const isSelected = selected === choice.id;
          return (
            <button
              key={choice.id}
              type="button"
              disabled={disabled}
              aria-pressed={isSelected}
              onClick={() => onSelect(choice.id)}
              className={`flex min-h-12 min-w-0 items-center gap-1.5 rounded-lg border-2 px-1.5 py-1.5 text-left text-[13px] leading-tight transition min-[400px]:text-sm sm:gap-2 sm:px-2.5 sm:text-base ${
                isSelected
                  ? "border-blue-600 bg-blue-600 font-semibold text-white"
                  : "border-gray-200 bg-white text-gray-900 hover:border-blue-300 hover:bg-blue-50"
              }`}
            >
              {teams[name] && <Flag team={teams[name]} size="sm" />}
              <span className="min-w-0 break-words">{name}</span>
            </button>
          );
        })}
      </div>
      {onClear && selected != null && (
        <button
          type="button"
          disabled={disabled}
          onClick={onClear}
          className="mx-auto mt-2 block min-h-11 px-4 font-semibold text-gray-700 underline underline-offset-2 disabled:opacity-40"
        >
          {t("bonus.clear")}
        </button>
      )}
    </>
  );
}
