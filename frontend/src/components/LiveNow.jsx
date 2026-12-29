import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import api from "../api/client";
import { useCompetition } from "../context/CompetitionContext";
import { byKickoff, isBeingPlayed } from "../utils/live";
import Flag from "./Flag";

const isEmpty = (value) => value == null || value === "";

/** Matches being played, with the score next to the user's guess. Nothing is shown between matches. */
export default function LiveNow({ matches, className = "" }) {
  const { t } = useTranslation();
  const live = matches.filter((match) => isBeingPlayed(match)).sort(byKickoff);
  if (live.length === 0) return null;

  return (
    <section className={`rounded-xl border-2 border-red-600 bg-white p-3 shadow-sm sm:p-4 ${className}`}>
      <h2 className="mb-3 flex items-center gap-2 text-lg font-bold text-gray-900">
        <span className="h-3 w-3 rounded-full bg-red-600 motion-safe:animate-pulse" aria-hidden="true" />
        {t("live.now")}
      </h2>
      <div className={`grid gap-x-10 gap-y-4 ${live.length > 1 ? "md:grid-cols-2" : ""}`}>
        {live.map((match) => (
          <table key={match.id} className="w-full table-fixed border-t">
            <thead>
              <tr className="text-xs text-gray-600">
                <th scope="col" className="py-2 text-left text-sm font-semibold text-red-700">
                  {t(`live.${match.live_status || "started"}`)}
                </th>
                <th scope="col" className="w-12 py-2 font-normal">{t("live.score")}</th>
                <th scope="col" className="w-14 py-2 font-normal">{t("live.yourGuess")}</th>
              </tr>
            </thead>
            <tbody>
              {[
                [match.team_home, match.live_home, match.guess_home],
                [match.team_away, match.live_away, match.guess_away],
              ].map(([team, score, guess], i) => (
                <tr key={i}>
                  <th scope="row" className="py-1 text-left text-[15px] font-semibold sm:text-base text-gray-900">
                    <span className="flex items-center gap-2">
                      <Flag team={team} size="sm" />
                      <span className="min-w-0 break-words leading-tight">{team.name}</span>
                    </span>
                  </th>
                  <td className="text-center text-2xl font-bold tabular-nums text-gray-900">{isEmpty(score) ? "–" : score}</td>
                  <td className="text-center text-lg tabular-nums text-gray-600">{isEmpty(guess) ? "–" : guess}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ))}
      </div>
    </section>
  );
}

/** The same box for pages that do not have the matches themselves. */
export function LiveNowLoader({ className }) {
  const { selectedCompetition } = useCompetition();
  const [matches, setMatches] = useState([]);

  useEffect(() => {
    if (!selectedCompetition) return;
    let current = true;

    const load = async () => {
      try {
        const [{ data: all }, { data: guesses }] = await Promise.all([
          api.get(`matches/?competition=${selectedCompetition}`),
          api.get(`guesses/?competition=${selectedCompetition}`),
        ]);
        if (!current) return;
        const byMatch = Object.fromEntries(guesses.map((g) => [g.match?.id ?? g.match, g]));
        setMatches(
          all.map((m) => ({ ...m, guess_home: byMatch[m.id]?.guess_home, guess_away: byMatch[m.id]?.guess_away }))
        );
      } catch (err) {
        console.error(err.response?.data || err.message);
      }
    };

    setMatches([]);
    load();
    const interval = setInterval(load, 15000);
    return () => {
      current = false;
      clearInterval(interval);
    };
  }, [selectedCompetition]);

  return <LiveNow matches={matches} className={className} />;
}
