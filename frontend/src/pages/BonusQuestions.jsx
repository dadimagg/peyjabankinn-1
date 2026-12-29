import { useEffect, useState } from "react";
import api from "../api/client";
import { useCompetition } from "../context/CompetitionContext";
import { useTranslation } from "react-i18next";
import { parseISO } from "date-fns";
import Chevron from "../components/Chevron";
import ChoiceGrid from "../components/ChoiceGrid";
import Flag from "../components/Flag";
import { getTeamsByName } from "../utils/teams";

export default function BonusQuestions() {
  const { t } = useTranslation();
  const { selectedCompetition } = useCompetition();

  const [questions, setQuestions] = useState([]);
  const [answers, setAnswers] = useState({});
  const [teams, setTeams] = useState({});
  const [openId, setOpenId] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [competitionStartDate, setCompetitionStartDate] = useState(null);

  // Load competition start date
  const loadCompetitionInfo = async () => {
    if (!selectedCompetition) return;
    try {
      const res = await api.get(`competitions/${selectedCompetition}/`);
      setCompetitionStartDate(parseISO(res.data.start_date));
    } catch (err) {
      console.error(err);
    }
  };

  const loadQuestions = async () => {
    if (!selectedCompetition) return;
    setLoading(true);
    setError(null);

    try {
      const [questionsRes, answersRes, matchesRes] = await Promise.all([
        api.get(`bonus-questions/?competition=${selectedCompetition}`),
        api.get(`bonus-answers/?competition=${selectedCompetition}`),
        api.get(`matches/?competition=${selectedCompetition}`)
      ]);

      const answerMap = {};
      answersRes.data.forEach(ans => {
        answerMap[ans.question] = { answerId: ans.id, choiceId: ans.answer };
      });

      setQuestions(questionsRes.data);
      setAnswers(answerMap);
      setTeams(getTeamsByName(matchesRes.data));
      setOpenId(questionsRes.data.find(q => !answerMap[q.id])?.id ?? null);
    } catch (err) {
      setError(t("bonus.submitError"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setQuestions([]);
    setAnswers({});
    setError(null);
    loadCompetitionInfo();
    loadQuestions();
  }, [selectedCompetition]);

  useEffect(() => {
    if (!error) return;
    const timer = setTimeout(() => setError(null), 4000);
    return () => clearTimeout(timer);
  }, [error]);

  // Check if competition has started
  const hasCompetitionStarted = () => {
    if (!competitionStartDate) return false;
    return new Date() >= competitionStartDate;
  };

  const submitAnswer = async (questionId, choiceId) => {
    if (hasCompetitionStarted()) {
      setError(t("bonus.forbidden")); // Optional: show message
      return;
    }

    setError(null);

    try {
      const existing = answers[questionId];
      let res;
      if (existing) {
        res = await api.patch(`bonus-answers/${existing.answerId}/`, {
          answer: choiceId
        });
      } else {
        res = await api.post("bonus-answers/", {
          question: questionId,
          answer: choiceId
        });
      }

      setAnswers(prev => ({
        ...prev,
        [questionId]: { answerId: res.data.id, choiceId }
      }));
      setOpenId(null);
    } catch (err) {
      if (err.response?.status === 403) {
        setError(err.response?.data?.detail || t("bonus.forbidden"));
      } else {
        setError(t("bonus.submitError"));
      }
    }
  };

  const clearAnswer = async (questionId) => {
    setError(null);
    try {
      await api.delete(`bonus-answers/${answers[questionId].answerId}/`);
      setAnswers(({ [questionId]: _, ...rest }) => rest);
    } catch (err) {
      setError(t(err.response?.status === 403 ? "bonus.forbidden" : "bonus.submitError"));
    }
  };

  if (!selectedCompetition) {
    return (
      <div className="text-center mt-10 text-gray-500">
        {t("bonus.selectCompetition")}
      </div>
    );
  }

  if (loading) {
    return (
      <div className="text-center mt-10 text-gray-500">{t("bonus.loading")}</div>
    );
  }

  const locked = hasCompetitionStarted();
  const answeredCount = questions.filter(q => answers[q.id]).length;

  return (
    <div className="max-w-5xl mx-auto px-3 sm:px-4 py-5">
      <h1 className="text-2xl font-bold mb-3">{t("bonus.title")}</h1>

      <div className="mb-4 rounded-xl bg-blue-600 p-4 text-white">
        <div className="mb-2 flex items-baseline justify-between gap-3">
          <span className="font-semibold">{t("bonus.progress")}</span>
          <span className="text-2xl font-bold tabular-nums">{answeredCount}/{questions.length}</span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-blue-800">
          <div
            className="h-full rounded-full bg-white transition-all duration-300"
            style={{ width: `${questions.length ? (answeredCount / questions.length) * 100 : 0}%` }}
          />
        </div>
        {locked && <p className="mt-3 text-sm">{t("bonus.locked")}</p>}
      </div>

      {error && (
        <div role="alert" className="mb-4 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-red-700">
          {error}
        </div>
      )}

      <div className="space-y-3">
        {questions.map((q, i) => {
          const selected = answers[q.id]?.choiceId;
          const answer = q.choices.find(c => c.id === selected)?.choice.choice;
          const correct = q.correct_answer;
          const isCorrect = correct && correct.id === selected;
          const isOpen = !locked && openId === q.id;

          return (
            <section key={q.id} className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
              <button
                type="button"
                disabled={locked}
                aria-expanded={locked ? undefined : isOpen}
                onClick={() => setOpenId(isOpen ? null : q.id)}
                className="flex w-full items-center gap-3 p-4 text-left"
              >
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                    answer ? "bg-blue-600 text-white" : "bg-gray-200 text-gray-700"
                  }`}
                >
                  {i + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold leading-snug text-gray-900">{q.question}</span>
                  <span className={`mt-1 flex items-center gap-2 ${answer ? "text-blue-600 font-semibold" : "text-gray-600"}`}>
                    {teams[answer] && <Flag team={teams[answer]} size="sm" />}
                    <span className="min-w-0 break-words">
                      {answer ?? t(locked ? "bonus.noAnswer" : "bonus.choose")}
                    </span>
                  </span>
                  {correct && !isCorrect && (
                    <span className="mt-1 block text-sm text-gray-600">
                      {t("bonus.correctAnswer", { answer: correct.choice.choice })}
                    </span>
                  )}
                </span>
                {correct ? (
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-sm font-semibold ${
                      isCorrect ? "bg-green-700 text-white" : "bg-gray-200 text-gray-700"
                    }`}
                  >
                    {isCorrect ? `✓ ${t("matches.points", { points: 6 })}` : t("matches.points", { points: 0 })}
                  </span>
                ) : (
                  !locked && (
                    <span className="flex shrink-0 items-center gap-2 text-sm font-semibold text-blue-600">
                      {isOpen ? t("bonus.close") : answer && t("bonus.change")}
                      <Chevron open={isOpen} />
                    </span>
                  )
                )}
              </button>

              {isOpen && (
                <div className="border-t bg-gray-50 p-2 sm:p-4">
                  <ChoiceGrid
                    question={q}
                    selected={selected}
                    onSelect={choiceId => submitAnswer(q.id, choiceId)}
                    onClear={() => clearAnswer(q.id)}
                    teams={teams}
                  />
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
