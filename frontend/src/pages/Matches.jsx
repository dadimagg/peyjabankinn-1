import { useEffect, useState, useRef } from "react";
import api from "../api/client";
import debounce from "lodash.debounce";
import { useCompetition } from "../context/CompetitionContext";
import { useTranslation } from "react-i18next";
import { parseISO, format, compareAsc } from "date-fns";
import { is, enGB } from "date-fns/locale";
import LiveNow from "../components/LiveNow";
import LiveScore from "../components/LiveScore";
import MatchCard from "../components/MatchCard";
import DiceIcon from "../components/DiceIcon";
import FootprintsIcon from "../components/FootprintsIcon";
import { getStages, groupLabel } from "../utils/stages";
import { matchPoints, pointsBadgeClass, pointsCardClass } from "../utils/points";
import { Link } from "react-router-dom";

export default function Matches() {
  const { t, i18n } = useTranslation();
  const { selectedCompetition } = useCompetition();

  const [matches, setMatches] = useState([]);
  const [saving, setSaving] = useState({});
  const [errors, setErrors] = useState({});
  const [saved, setSaved] = useState({});
  const debouncedRefs = useRef({});
  const guessesByMatchId = useRef({});
  const saveQueue = useRef({});
  const randomScore = () => Math.floor(Math.random() * (35 - 25 + 1)) + 25;

  const isAfterKickoff = (match) => new Date(match.match_date) <= new Date();
  const isMatchFinished = (match) =>
    match.score_home != null && match.score_away != null;

  const getPoints = (match) => matchPoints(match, match.guess_home, match.guess_away);

  const getInputState = (match) => {
    if (errors[match.id]) return "error";
    if (saved[match.id] === "saved") return "justSaved";
    return isAfterKickoff(match) ? "disabled" : "idle";
  };

  const fetchMatchesAndGuesses = async (competitionId) => {
    try {
      const [matchesRes, guessesRes] = await Promise.all([
        api.get(`matches/?competition=${competitionId}`),
        api.get(`guesses/?competition=${competitionId}`),
      ]);

      guessesByMatchId.current = {};
      guessesRes.data.forEach((guess) => {
        const matchId =
          typeof guess.match === "object" ? guess.match.id : guess.match;
        guessesByMatchId.current[matchId] = guess;
      });

      const merged = matchesRes.data.map((match) => {
        const guess = guessesByMatchId.current[match.id];
        return {
          ...match,
          user_guess: guess || null,
          guess_home: guess?.guess_home ?? "",
          guess_away: guess?.guess_away ?? "",
        };
      });

      merged.sort((a, b) =>
        compareAsc(parseISO(a.match_date), parseISO(b.match_date))
      );

      setMatches(merged);
    } catch (err) {
      console.error(err.response?.data || err.message);
    }
  };

  useEffect(() => {
    if (!selectedCompetition) return;
    fetchMatchesAndGuesses(selectedCompetition);

    const interval = setInterval(async () => {
      try {
        const res = await api.get(
          `matches/?competition=${selectedCompetition}`
        );
        // Keep what the user has typed, update scores and times and add new matches
        setMatches((prev) =>
          res.data
            .map((updated) => {
              const match = prev.find((m) => m.id === updated.id);
              return {
                user_guess: null,
                guess_home: "",
                guess_away: "",
                ...match,
                ...updated,
              };
            })
            .sort((a, b) =>
              compareAsc(parseISO(a.match_date), parseISO(b.match_date))
            )
        );
      } catch (err) {
        console.error(err.response?.data || err.message);
      }
    }, 15000);

    return () => clearInterval(interval);
  }, [selectedCompetition]);

  useEffect(() => {
    const timers = Object.entries(errors).map(([matchId]) =>
      setTimeout(() => {
        setErrors((prev) => {
          const copy = { ...prev };
          delete copy[matchId];
          return copy;
        });
      }, 4000)
    );

    return () => timers.forEach(clearTimeout);
  }, [errors]);

  const handleInputChange = (matchId, field, value) => {
    setMatches((prev) =>
      prev.map((m) => (m.id === matchId ? { ...m, [field]: value } : m))
    );

    const match = matches.find((m) => m.id === matchId);
    const updatedMatch = { ...match, [field]: value };

    if (!debouncedRefs.current[matchId]) {
      debouncedRefs.current[matchId] = debounce(saveGuess, 500);
    }

    debouncedRefs.current[matchId](updatedMatch);
  };

  const flash = (matchId, message) => {
    setSaved((prev) => ({ ...prev, [matchId]: message }));

    setTimeout(() => {
      setSaved((prev) => {
        const next = { ...prev };
        delete next[matchId];
        return next;
      });
    }, 1200);
  };

  const fillRandomGuesses = () => {
    if (!window.confirm(t("matches.confirmFillRandom"))) return;
    matches.forEach((match) => {
      if (isAfterKickoff(match)) return;

      const homeEmpty = match.guess_home === "" || match.guess_home === null;
      const awayEmpty = match.guess_away === "" || match.guess_away === null;

      if (!homeEmpty && !awayEmpty) return;

      const updated = {
        ...match,
        guess_home: homeEmpty ? randomScore() : match.guess_home,
        guess_away: awayEmpty ? randomScore() : match.guess_away,
      };

      setMatches((prev) =>
        prev.map((m) => (m.id === match.id ? updated : m))
      );

      if (!debouncedRefs.current[match.id]) {
        debouncedRefs.current[match.id] = debounce(saveGuess, 500);
      }

      debouncedRefs.current[match.id](updated);
    });
  };

  // One save at a time per match, so that a new guess never overtakes the removal of the old one
  const saveGuess = (match) => {
    if (!match) return;
    const previous = saveQueue.current[match.id] ?? Promise.resolve();
    saveQueue.current[match.id] = previous.then(() => sendGuess(match));
  };

  const sendGuess = async (match) => {
    const matchId = match.id;
    const isEmpty = (value) => value === "" || value == null;
    const complete = !isEmpty(match.guess_home) && !isEmpty(match.guess_away);
    const existingGuess = guessesByMatchId.current[matchId];

    if (!existingGuess && !complete) return;

    setSaving((prev) => ({ ...prev, [matchId]: true }));

    try {
      if (!complete) {
        // Half a guess is no guess: the old one must not count any more
        await api.delete(`guesses/${existingGuess.id}/`);
        delete guessesByMatchId.current[matchId];
        flash(matchId, "removed");
        return;
      }

      const payload = {
        guess_home: Number(match.guess_home),
        guess_away: Number(match.guess_away),
      };
      const res = existingGuess
        ? await api.patch(`guesses/${existingGuess.id}/`, payload)
        : await api.post("guesses/", { match: matchId, ...payload });

      guessesByMatchId.current[matchId] = res.data;
      flash(matchId, "saved");
    } catch (err) {
      const isLocked = err.response?.status === 403;
      setErrors((prev) => ({
        ...prev,
        [matchId]: t(isLocked ? "tip.lockedMatch" : "matches.errorSave"),
      }));
      if (isLocked) {
        // Show the guess that counts, not the one that was refused
        const guess = guessesByMatchId.current[matchId];
        setMatches((prev) =>
          prev.map((m) =>
            m.id === matchId
              ? { ...m, guess_home: guess?.guess_home ?? "", guess_away: guess?.guess_away ?? "" }
              : m
          )
        );
      }
      console.error(err.response?.data || err.message);
    } finally {
      setSaving((prev) => ({ ...prev, [matchId]: false }));
    }
  };

  if (!selectedCompetition) {
    return <div className="text-center mt-10">{t("matches.selectCompetition")}</div>;
  }

  const locale = i18n.language?.startsWith("en") ? enGB : is;
  const allStarted = matches.every(isAfterKickoff);

  const stages = getStages(matches);

  const matchesByDay = matches.reduce((days, match) => {
    const day = format(parseISO(match.match_date), "yyyy-MM-dd");
    (days[day] ??= []).push(match);
    return days;
  }, {});

  return (
    <div className="max-w-3xl mx-auto px-3 sm:px-4 py-5">
      <h1 className="text-2xl font-bold mb-3">{t("matches.title")}</h1>

      <LiveNow matches={matches} className="mb-4" />

      {!allStarted && (
        <div className="flex flex-wrap gap-2 mb-3 text-sm sm:text-base">
          <Link
            to="/tip"
            className="flex min-h-12 flex-auto items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-blue-600 px-2 sm:flex-none sm:gap-2 sm:px-4 font-semibold text-white transition hover:bg-blue-700"
          >
            <FootprintsIcon className="h-6 w-6 shrink-0" />
            {t("tip.start")}
          </Link>
          <button
            onClick={fillRandomGuesses}
            className="flex min-h-12 flex-auto items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border-2 border-blue-600 bg-white px-2 sm:flex-none sm:gap-2 sm:px-4 font-semibold text-blue-600 transition hover:bg-blue-50"
          >
            <DiceIcon className="h-6 w-6 shrink-0 text-red-600" />
            {t("matches.fillRandom")}
          </button>
        </div>
      )}

      {Object.entries(matchesByDay).map(([day, dayMatches]) => (
        <section key={day} className="mb-6">
          <h2 className="sticky top-0 z-10 bg-gray-100 py-2 font-semibold text-gray-700 first-letter:uppercase">
            {format(parseISO(day), "EEEE d. MMMM", { locale })}
          </h2>

          <div className="space-y-3">
            {dayMatches.map((match) => {
              const points = getPoints(match);
              return (
                <MatchCard
                  key={match.id}
                  match={match}
                  home={match.guess_home}
                  away={match.guess_away}
                  onChangeHome={(value) => handleInputChange(match.id, "guess_home", value)}
                  onChangeAway={(value) => handleInputChange(match.id, "guess_away", value)}
                  disabled={isAfterKickoff(match)}
                  inputState={getInputState(match)}
                  className={pointsCardClass(points)}
                  info={
                    <>
                      <span className="font-semibold text-gray-900">
                        {format(parseISO(match.match_date), "HH:mm")}
                      </span>
                      {match.group && <span> · {groupLabel(t, match, stages[match.id])}</span>}
                    </>
                  }
                  status={
                    <>
                      {saving[match.id] && <span>{t("matches.saving")}</span>}
                      {!saving[match.id] && saved[match.id] && (
                        <span
                          className={`rounded-full px-2.5 py-0.5 font-semibold ${
                            saved[match.id] === "saved" ? "bg-blue-600 text-white" : "bg-gray-200 text-gray-700"
                          }`}
                        >
                          {t(`matches.${saved[match.id]}`)}
                        </span>
                      )}
                      <LiveScore match={match} />
                      {isMatchFinished(match) && (
                        <span className="tabular-nums">
                          {t("matches.result")}{" "}
                          <strong className="text-gray-900">
                            {match.score_home}–{match.score_away}
                          </strong>
                        </span>
                      )}
                      {points !== null && (
                        <span className={`rounded-full px-2.5 py-0.5 font-semibold ${pointsBadgeClass(points)}`}>
                          {t("matches.points", { points })}
                        </span>
                      )}
                    </>
                  }
                  footer={
                    errors[match.id] && (
                      <div role="alert" className="mt-3 text-sm text-red-700">
                        {errors[match.id]}
                      </div>
                    )
                  }
                />
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
