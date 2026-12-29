import { useTranslation } from "react-i18next";
import { byKickoff, isBeingPlayed } from "../utils/live";
import Flag from "./Flag";

const isEmpty = (value) => value == null || value === "";
const scoreline = (home, away) => (isEmpty(home) || isEmpty(away) ? "–" : `${home} – ${away}`);

/** Matches being played, with the score and the user's guess. Nothing is shown between matches. */
export default function LiveNow({ matches, className = "" }) {
  const { t } = useTranslation();
  const live = matches.filter((match) => isBeingPlayed(match)).sort(byKickoff);
  if (live.length === 0) return null;

  return (
    <section className={`rounded-xl border-2 border-red-600 bg-white px-3 py-3 shadow-sm sm:px-4 ${className}`}>
      <h2 className="mb-3 flex items-center gap-2 text-lg font-bold text-gray-900">
        <span className="h-3 w-3 rounded-full bg-red-600 motion-safe:animate-pulse" aria-hidden="true" />
        {t("live.now")}
      </h2>
      <ul className="divide-y border-t">
        {live.map((match) => (
          <li key={match.id} className="py-3 text-center last:pb-1">
            <p className="text-sm font-semibold text-red-700">{t(`live.${match.live_status || "started"}`)}</p>
            <div className="my-1 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-x-1 sm:gap-x-4">
              <Team team={match.team_home} className="sm:flex-row-reverse sm:text-right" />
              <strong className="min-w-16 whitespace-nowrap text-xl tabular-nums text-gray-900 min-[360px]:min-w-20 min-[360px]:text-2xl sm:min-w-28 sm:text-3xl">
                {scoreline(match.live_home, match.live_away)}
              </strong>
              <Team team={match.team_away} className="sm:flex-row sm:text-left" />
            </div>
            <p className="text-sm text-gray-600">
              {isEmpty(match.guess_home) || isEmpty(match.guess_away) ? (
                t("live.noGuess")
              ) : (
                <>
                  {t("live.yourGuess")}{" "}
                  <strong className="whitespace-nowrap tabular-nums text-gray-900">
                    {scoreline(match.guess_home, match.guess_away)}
                  </strong>
                </>
              )}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Team({ team, className }) {
  return (
    <span className={`flex min-w-0 flex-col items-center gap-1 sm:gap-3 ${className}`}>
      <Flag team={team} size="sm" />
      <span className="max-w-full break-words text-[11px] font-semibold leading-tight text-gray-900 min-[360px]:text-sm sm:text-base">
        {team.name}
      </span>
    </span>
  );
}
