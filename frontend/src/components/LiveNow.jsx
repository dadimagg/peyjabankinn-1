import { useTranslation } from "react-i18next";
import { byKickoff, isBeingPlayed } from "../utils/live";
import Flag from "./Flag";

const isEmpty = (value) => value == null || value === "";
const scoreline = (home, away) => (isEmpty(home) || isEmpty(away) ? "–" : `${home} – ${away}`);

/** Matches being played, with the score next to the user's guess. Nothing is shown between matches. */
export default function LiveNow({ matches, className = "" }) {
  const { t } = useTranslation();
  const live = matches.filter((match) => isBeingPlayed(match)).sort(byKickoff);
  if (live.length === 0) return null;

  return (
    <section className={`rounded-xl border-2 border-red-600 bg-white px-3 py-2 shadow-sm sm:px-4 ${className}`}>
      <h2 className="mb-1.5 flex items-center gap-2 font-bold text-gray-900">
        <span className="h-2.5 w-2.5 rounded-full bg-red-600 motion-safe:animate-pulse" aria-hidden="true" />
        {t("live.now")}
      </h2>
      <ul className="divide-y border-t">
        {live.map((match) => (
          <li key={match.id} className="flex flex-col items-center gap-x-4 gap-y-1 py-2 sm:flex-row sm:justify-between">
            <p className="flex min-w-0 flex-wrap items-center justify-center gap-x-1.5 text-[13px] font-semibold text-gray-900 min-[360px]:text-sm sm:justify-start sm:text-base">
              <span className="flex items-center gap-1.5">
                <Flag team={match.team_home} size="sm" />
                {match.team_home.name}
              </span>
              –
              <span className="flex items-center gap-1.5">
                {match.team_away.name}
                <Flag team={match.team_away} size="sm" />
              </span>
            </p>
            <dl className="grid w-64 shrink-0 grid-cols-2 text-center">
              <Numbers label={t(`live.${match.live_status || "started"}`)} className="text-red-700">
                {scoreline(match.live_home, match.live_away)}
              </Numbers>
              <Numbers label={t("live.yourGuess")} className="text-gray-900">
                {scoreline(match.guess_home, match.guess_away)}
              </Numbers>
            </dl>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Numbers({ label, className, children }) {
  return (
    <div className={className}>
      <dt className="whitespace-nowrap text-xs">{label}</dt>
      <dd className="text-lg font-bold leading-6 tabular-nums">{children}</dd>
    </div>
  );
}
