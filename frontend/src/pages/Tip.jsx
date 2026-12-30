import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { compareAsc, format, parseISO } from "date-fns";
import { is, enGB } from "date-fns/locale";
import api from "../api/client";
import ChoiceGrid from "../components/ChoiceGrid";
import Flag from "../components/Flag";
import ScoreInput from "../components/ScoreInput";
import TipProgress from "../components/TipProgress";
import { useCompetition } from "../context/CompetitionContext";
import { STAGE_ORDER, getStages, groupLabel, stageLabel } from "../utils/stages";
import { getTeamsByName } from "../utils/teams";

// How long the "saved" blink shows before the next step
const ADVANCE_DELAY = 500;
const EMPTY = { home: "", away: "" };

const primaryButton =
  "flex min-h-12 items-center justify-center rounded-lg bg-blue-600 font-semibold text-white transition hover:bg-blue-700 disabled:opacity-60";
const secondaryButton =
  "flex min-h-12 items-center justify-center rounded-lg border-2 border-gray-300 bg-white font-semibold text-gray-700 transition hover:bg-gray-50 disabled:opacity-40";
const navButton = "whitespace-nowrap px-2 text-sm min-[360px]:text-base";

/** Open matches one at a time, stage by stage, then the bonus questions. */
export default function Tip() {
  const { t, i18n } = useTranslation();
  const { competitions, selectedCompetition } = useCompetition();

  const [steps, setSteps] = useState(null);
  const [laterStages, setLaterStages] = useState([]); // no matches yet, since the teams are not known
  const [teams, setTeams] = useState({});
  const [index, setIndex] = useState(0);
  const [guesses, setGuesses] = useState({}); // by match id: { home, away }
  const [answers, setAnswers] = useState({}); // by question id: { id, choice }
  const [draft, setDraft] = useState(EMPTY);
  const [status, setStatus] = useState("idle"); // idle, saving, saved, removed, error, locked, loadError

  const [now, setNow] = useState(() => new Date());

  const homeRef = useRef(null);
  const awayRef = useRef(null);
  const timer = useRef(null);
  const failedChoice = useRef(null);
  const guessIds = useRef({}); // guesses on the server, by match id
  const removal = useRef(Promise.resolve());

  const step = steps?.[index];
  const match = step?.match;
  const question = step?.question;
  const matchRef = useRef(null);
  matchRef.current = match;

  // Matches lock when they start and bonus questions when the competition starts
  const isLocked = (s, time = now) => s.locksAt <= time;
  const isDone = (s) => Boolean(s.match ? guesses[s.match.id] : answers[s.question.id]);

  const goTo = useCallback((newIndex, allSteps, allGuesses) => {
    clearTimeout(timer.current);
    setIndex(newIndex);
    setDraft(allGuesses[allSteps[newIndex]?.match?.id] ?? EMPTY);
    setStatus("idle");
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    if (!selectedCompetition) return;
    let cancelled = false;
    setSteps(null);
    setStatus("idle");

    const load = async () => {
      const query = `?competition=${selectedCompetition}`;
      try {
        const [matchesRes, guessesRes, competitionRes, questionsRes, answersRes] = await Promise.all([
          api.get(`matches/${query}`),
          api.get(`guesses/${query}`),
          api.get(`competitions/${selectedCompetition}/`),
          api.get(`bonus-questions/${query}`),
          api.get(`bonus-answers/${query}`),
        ]);
        if (cancelled) return;

        const now = new Date();
        const newGuesses = {};
        guessIds.current = {};
        guessesRes.data.forEach((g) => {
          guessIds.current[g.match?.id ?? g.match] = g.id;
          if (g.guess_home == null || g.guess_away == null) return;
          newGuesses[g.match?.id ?? g.match] = {
            home: String(g.guess_home),
            away: String(g.guess_away),
          };
        });
        const newAnswers = {};
        answersRes.data.forEach((a) => {
          newAnswers[a.question] = { id: a.id, choice: a.answer };
        });

        const stages = getStages(matchesRes.data);
        const known = new Set(Object.values(stages));
        setLaterStages(["main", "knockout"].filter((stage) => !known.has(stage)));
        const matchSteps = matchesRes.data
          .filter((m) => parseISO(m.match_date) > now)
          .map((m) => ({ match: m, stage: stages[m.id], locksAt: parseISO(m.match_date) }))
          .sort(
            (a, b) =>
              STAGE_ORDER.indexOf(a.stage) - STAGE_ORDER.indexOf(b.stage) ||
              compareAsc(a.locksAt, b.locksAt)
          );
        const bonusLocksAt = parseISO(competitionRes.data.start_date);
        const bonusSteps =
          bonusLocksAt > now
            ? questionsRes.data.map((q) => ({ question: q, stage: "bonus", locksAt: bonusLocksAt }))
            : [];
        const newSteps = [...matchSteps, ...bonusSteps];

        // Continue where the user left off
        const firstOpen = newSteps.findIndex((s) =>
          s.match ? !newGuesses[s.match.id] : !newAnswers[s.question.id]
        );
        setTeams(getTeamsByName(matchesRes.data));
        setGuesses(newGuesses);
        setAnswers(newAnswers);
        setSteps(newSteps);
        goTo(firstOpen === -1 ? newSteps.length : firstOpen, newSteps, newGuesses);
      } catch (err) {
        console.error(err.response?.data || err.message);
        if (!cancelled) setStatus("loadError");
      }
    };
    load();

    return () => {
      cancelled = true;
      clearTimeout(timer.current);
    };
  }, [selectedCompetition, goTo]);

  // Lock a match that starts while the page is open
  useEffect(() => {
    const interval = setInterval(() => setNow(new Date()), 5000);
    return () => clearInterval(interval);
  }, []);

  // The inputs stay mounted between matches, so the phone keyboard stays open
  useEffect(() => {
    if (match) homeRef.current?.focus({ preventScroll: true });
  }, [match]);

  // Half a guess is no guess: the old one must not come back or count any more
  const removeGuess = () => {
    const matchId = match.id;
    const old = guesses[matchId];
    setGuesses(({ [matchId]: _, ...rest }) => rest);
    setStatus("removed");
    removal.current = api.delete(`guesses/${guessIds.current[matchId]}/`).then(
      () => {
        delete guessIds.current[matchId];
      },
      (err) => {
        console.error(err.response?.data || err.message);
        setGuesses((prev) => ({ [matchId]: old, ...prev }));
        if (matchId === matchRef.current?.id) {
          setStatus(err.response?.status === 403 ? "locked" : "error");
        }
      }
    );
  };

  const saveMatch = async (values, nextIndex = index + 1) => {
    const saved = guesses[match.id];
    const home = String(Number(values.home));
    const away = String(Number(values.away));
    if (saved?.home === home && saved?.away === away) {
      goTo(nextIndex, steps, guesses);
      return;
    }

    if (isLocked(step, new Date())) {
      setStatus("locked");
      return;
    }

    setStatus("saving");
    try {
      const payload = { guess_home: Number(home), guess_away: Number(away) };
      await removal.current;
      const guessId = guessIds.current[match.id];
      const res = guessId
        ? await api.patch(`guesses/${guessId}/`, payload)
        : await api.post("guesses/", { match: match.id, ...payload });
      guessIds.current[match.id] = res.data.id;
      const newGuesses = { ...guesses, [match.id]: { home, away } };
      setGuesses(newGuesses);
      setStatus("saved");
      timer.current = setTimeout(() => goTo(nextIndex, steps, newGuesses), ADVANCE_DELAY);
    } catch (err) {
      console.error(err.response?.data || err.message);
      setStatus(err.response?.status === 403 ? "locked" : "error");
    }
  };

  const saveAnswer = async (choice) => {
    failedChoice.current = null;
    setStatus("saving");
    try {
      const saved = answers[question.id];
      const res = saved
        ? await api.patch(`bonus-answers/${saved.id}/`, { answer: choice })
        : await api.post("bonus-answers/", { question: question.id, answer: choice });
      setAnswers((prev) => ({ ...prev, [question.id]: { id: res.data.id, choice } }));
      setStatus("saved");
      timer.current = setTimeout(() => goTo(index + 1, steps, guesses), ADVANCE_DELAY);
    } catch (err) {
      console.error(err.response?.data || err.message);
      failedChoice.current = choice;
      setStatus(err.response?.status === 403 ? "locked" : "error");
    }
  };

  const removeAnswer = async () => {
    failedChoice.current = null;
    setStatus("saving");
    try {
      await api.delete(`bonus-answers/${answers[question.id].id}/`);
      setAnswers(({ [question.id]: _, ...rest }) => rest);
      setStatus("removed");
    } catch (err) {
      console.error(err.response?.data || err.message);
      setStatus(err.response?.status === 403 ? "locked" : "error");
    }
  };

  const clear = () => {
    if (question) return removeAnswer();
    setDraft(EMPTY);
    setStatus("idle");
    if (guesses[match.id]) removeGuess();
    homeRef.current?.focus({ preventScroll: true });
  };

  const retry = () => {
    if (match) return complete ? saveMatch(draft) : removeGuess();
    return failedChoice.current === null ? removeAnswer() : saveAnswer(failedChoice.current);
  };

  const busy = status === "saving" || status === "saved";
  const locked = step && (status === "locked" || (!busy && isLocked(step)));
  const complete = draft.home !== "" && draft.away !== "";

  const handleInput = (side, value) => {
    if (busy) return;
    const values = { ...draft, [side]: value.replace(/\D/g, "").slice(0, 2) };
    setDraft(values);
    setStatus("idle");
    if (values[side] === "" && guesses[match.id]) removeGuess();
    // Handball scores have two digits, so move on by itself after the second one
    if (values[side].length < 2) return;
    if (side === "home") awayRef.current?.focus();
    else if (values.home !== "") saveMatch(values);
  };

  // Save a typed guess before leaving the match, so it is not lost
  const leaveTo = (newIndex) => {
    if (busy) return;
    if (match && complete && !locked && status !== "error") saveMatch(draft, newIndex);
    else goTo(newIndex, steps, guesses);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    leaveTo(index + 1);
  };

  if (!selectedCompetition)
    return <div className="text-center mt-10 text-gray-600">{t("matches.selectCompetition")}</div>;
  if (status === "loadError")
    return <div role="alert" className="text-center mt-10 text-red-700">{t("tip.errorLoad")}</div>;
  if (!steps) return <div className="text-center mt-10 text-gray-600">{t("common.loading")}</div>;

  const page = `${question ? "max-w-5xl" : "max-w-xl"} mx-auto px-3 sm:px-4 pt-5`;
  const card = "rounded-xl border border-gray-200 bg-white p-4 sm:p-5 shadow-sm";

  const sections = [];
  steps.forEach((s, i) => {
    let section = sections.find((x) => x.stage === s.stage);
    if (!section) {
      section = { stage: s.stage, start: i, total: 0, done: 0, firstMissing: null };
      sections.push(section);
    }
    section.total += 1;
    if (isDone(s)) section.done += 1;
    // A match with a typed guess is saved on the way out, so it is not missing
    else if (!isLocked(s) && !(i === index && complete)) section.firstMissing ??= i;
  });
  // Old competitions may not have these stages at all
  if (selectedCompetition === competitions[0]?.id) {
    laterStages.forEach((stage) => sections.push({ stage, total: 0, done: 0 }));
    sections.sort((a, b) => STAGE_ORDER.indexOf(a.stage) - STAGE_ORDER.indexOf(b.stage));
  }
  const waiting = sections.some((s) => s.total === 0);
  const progress = (current) =>
    sections.length > 0 && (
      <TipProgress
        sections={sections}
        current={current}
        disabled={busy}
        onSelect={(section) => leaveTo(section.firstMissing ?? section.start)}
      />
    );

  if (!step) {
    const missing = steps.filter((s) => !isDone(s) && !isLocked(s));
    const missingMatches = missing.filter((s) => s.match).length;
    const missingBonus = missing.length - missingMatches;
    const kind = !steps.length ? "closed" : missing.length ? "missing" : "done";

    return (
      <div className={page}>
        {progress(null)}
        <div className={`${card} py-8 text-center`}>
          <h1 className="mb-2 text-2xl font-bold">{t(`tip.${kind}Title`)}</h1>
          <div className="mb-6 text-gray-600">
            {kind !== "missing" && !(kind === "closed" && waiting) && <p>{t(`tip.${kind}Text`)}</p>}
            {kind !== "missing" && waiting && <p>{t("tip.moreLater")}</p>}
            {missingMatches > 0 && <p>{t("tip.missingMatches", { total: missingMatches })}</p>}
            {missingBonus > 0 && <p>{t("tip.missingBonus", { total: missingBonus })}</p>}
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
            {missing.length > 0 && (
              <button className={`${primaryButton} px-6`} onClick={() => goTo(steps.indexOf(missing[0]), steps, guesses)}>
                {t("tip.finish")}
              </button>
            )}
            <Link to="/matches" className={`${secondaryButton} px-6`}>
              {t("tip.review")}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const section = sections.find((x) => x.stage === step.stage);
  const position = { number: index - section.start + 1, total: section.total };
  const inputState = locked ? "disabled" : { saved: "justSaved", error: "error" }[status] ?? "idle";
  const canClear = !locked && (isDone(step) || (match && (draft.home !== "" || draft.away !== "")));
  const next = steps[index + 1];
  const nextLabel = !next ? "end" : next.match ? "nextMatch" : match ? "toBonus" : "nextQuestion";
  const prevLabel = (steps[index - 1] ?? step).match ? "prevMatch" : "prevQuestion";
  const canContinue = locked || (status !== "error" && (match ? complete : isDone(step)));

  return (
    <form onSubmit={handleSubmit} className={page}>
      {progress(section)}

      <div className="mb-2 flex min-h-11 items-center justify-between gap-2 text-sm font-semibold text-gray-700">
        <span>
          {match
            ? t("tip.match", { stage: stageLabel(t, step.stage), ...position })
            : t("tip.bonus", position)}
        </span>
        <span role="status">
          {(status === "saved" || status === "removed") && (
            <span
              className={`rounded-full px-2.5 py-0.5 ${
                status === "removed" ? "bg-gray-200 text-gray-700" : "bg-blue-600 text-white"
              }`}
            >
              {status === "saved" ? t("matches.saved") : t(match ? "matches.removed" : "bonus.removed")}
            </span>
          )}
        </span>
        {canClear && status !== "saved" && status !== "removed" && (
          <button
            type="button"
            disabled={busy}
            onClick={clear}
            className="flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-lg border-2 border-gray-300 bg-white px-3 transition hover:bg-gray-50 disabled:opacity-40"
          >
            <span aria-hidden="true">✕</span>
            {t("tip.clear")}
          </button>
        )}
      </div>

      <div className={card}>
        {match ? (
          <>
            <p className="mb-5 text-center text-gray-600 first-letter:uppercase">
              {format(parseISO(match.match_date), "EEEE d. MMMM, HH:mm", {
                locale: i18n.language?.startsWith("en") ? enGB : is,
              })}
              {match.group && ` · ${groupLabel(t, match, step.stage)}`}
            </p>
            <div className="grid grid-cols-2 gap-3">
              {[
                ["home", match.team_home, homeRef],
                ["away", match.team_away, awayRef],
              ].map(([side, team, ref]) => (
                <div key={side} className="flex min-w-0 flex-col items-center gap-3 text-center">
                  <Flag team={team} size="lg" />
                  <span className="flex min-h-12 max-w-full items-center break-words text-base font-semibold leading-tight min-[360px]:text-lg sm:text-xl">
                    {team.name}
                  </span>
                  <ScoreInput
                    ref={ref}
                    size="lg"
                    value={draft[side]}
                    onChange={(value) => handleInput(side, value)}
                    state={inputState}
                    disabled={locked}
                    label={team.name}
                  />
                </div>
              ))}
            </div>
          </>
        ) : (
          <>
            <h1 className="mb-4 text-xl font-bold leading-snug">{question.question}</h1>
            <ChoiceGrid
              question={question}
              selected={answers[question.id]?.choice}
              onSelect={saveAnswer}
              disabled={busy || locked}
              teams={teams}
            />
          </>
        )}

        {locked && (
          <p role="alert" className="mt-4 text-center font-semibold text-red-700">
            {t(match ? "tip.lockedMatch" : "tip.lockedBonus")}
          </p>
        )}
        {status === "error" && !locked && (
          <div role="alert" className="mt-4 flex items-center justify-center gap-3 text-red-700">
            {t("tip.errorSave")}
            <button
              type="button"
              className="min-h-11 font-semibold underline"
              onClick={retry}
            >
              {t("tip.retry")}
            </button>
          </div>
        )}
      </div>

      <div className="sticky bottom-0 grid grid-cols-2 gap-3 bg-gray-100 py-4">
        <button
          type="button"
          className={`${secondaryButton} ${navButton}`}
          disabled={index === 0 || busy}
          onClick={() => leaveTo(index - 1)}
        >
          {t(`tip.${prevLabel}`)}
        </button>
        <button
          type="submit"
          className={`${canContinue ? primaryButton : secondaryButton} ${navButton}`}
          disabled={busy}
        >
          {t(`tip.${nextLabel}`)}
        </button>
      </div>
    </form>
  );
}
