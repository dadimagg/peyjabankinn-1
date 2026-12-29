import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import api from "../api/client";
import Chevron from "../components/Chevron";
import ChoiceGrid from "../components/ChoiceGrid";
import Flag from "../components/Flag";
import { useCompetition } from "../context/CompetitionContext";
import { getTeamsByName } from "../utils/teams";

/** A text field with a button next to it. onSubmit returns true when saved. */
function AddForm({ label, button, onSubmit }) {
  const [value, setValue] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!value.trim() || saving) return;
    setSaving(true);
    if (await onSubmit(value.trim())) setValue("");
    setSaving(false);
  };

  return (
    <form onSubmit={handleSubmit} className="flex gap-2">
      <input
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={label}
        aria-label={label}
        className="min-h-12 min-w-0 flex-1 rounded-lg border-2 border-gray-300 bg-white px-3 outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-100"
      />
      <button
        type="submit"
        disabled={saving || !value.trim()}
        className="min-h-12 shrink-0 rounded-lg bg-blue-600 px-4 font-semibold text-white transition hover:bg-blue-700 disabled:bg-gray-200 disabled:text-gray-600"
      >
        {button}
      </button>
    </form>
  );
}

export default function AdminBonus() {
  const { t } = useTranslation();
  const { selectedCompetition } = useCompetition();

  const [questions, setQuestions] = useState(null);
  const [teams, setTeams] = useState({});
  const [openId, setOpenId] = useState(null);
  const [error, setError] = useState(null);

  const loadQuestions = async () => {
    const res = await api.get(`bonus-questions/?competition=${selectedCompetition}`);
    setQuestions(res.data);
  };

  useEffect(() => {
    if (!selectedCompetition) return;
    let cancelled = false;
    setQuestions(null);
    setOpenId(null);
    setError(null);

    Promise.all([
      api.get(`bonus-questions/?competition=${selectedCompetition}`),
      api.get(`matches/?competition=${selectedCompetition}`),
    ])
      .then(([questionsRes, matchesRes]) => {
        if (cancelled) return;
        setQuestions(questionsRes.data);
        setTeams(getTeamsByName(matchesRes.data));
      })
      .catch((err) => {
        console.error(err.response?.data || err.message);
        if (!cancelled) setError(t("adminBonus.errorLoad"));
      });

    return () => {
      cancelled = true;
    };
  }, [selectedCompetition]);

  // Runs a change and loads the questions again. Returns true if it worked.
  const save = async (change) => {
    setError(null);
    try {
      await change();
      await loadQuestions();
      return true;
    } catch (err) {
      console.error(err.response?.data || err.message);
      setError(t("tip.errorSave"));
      return false;
    }
  };

  const createQuestion = (question) =>
    save(async () => {
      const res = await api.post("bonus-questions/", { question, competition: selectedCompetition });
      setOpenId(res.data.id);
    });

  const addChoice = (question, text) =>
    save(async () => {
      const choice = await api.post("bonus-choices/", { choice: text });
      await api.post("bonus-question-choices/", { question: question.id, choice: choice.data.id });
    });

  const setCorrect = (question, choiceId) => {
    if (question.correct_answer?.id === choiceId) return;
    const answer = question.choices.find((c) => c.id === choiceId).choice.choice;
    if (!window.confirm(t("adminBonus.confirm", { answer, question: question.question }))) return;
    save(() => api.post(`bonus-questions/${question.id}/set_correct/`, { choice_id: choiceId }));
  };

  if (!selectedCompetition)
    return <div className="text-center mt-10 text-gray-600">{t("matches.selectCompetition")}</div>;

  const alert = error && (
    <div role="alert" className="mb-4 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-red-700">
      {error}
    </div>
  );

  return (
    <div className="max-w-5xl mx-auto px-3 sm:px-4 py-5">
      <h1 className="text-2xl font-bold">{t("adminBonus.title")}</h1>
      <p className="mb-4 text-gray-600">{t("adminBonus.help")}</p>
      {alert}
      {!questions && !error && <p className="mt-10 text-center text-gray-600">{t("common.loading")}</p>}

      {questions && (
        <>
          <div className="space-y-3">
            {questions.map((q) => {
              const isOpen = openId === q.id;
              const answer = q.correct_answer?.choice.choice;
              return (
                <section key={q.id} className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenId(isOpen ? null : q.id)}
                    className="flex w-full items-center gap-3 p-4 text-left"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block break-words font-semibold leading-snug text-gray-900">{q.question}</span>
                      <span
                        className={`mt-1 flex items-center gap-2 ${
                          answer ? "font-semibold text-green-700" : "text-gray-600"
                        }`}
                      >
                        {answer && <span aria-hidden="true">✓</span>}
                        {teams[answer] && <Flag team={teams[answer]} size="sm" />}
                        <span className="min-w-0 break-words">{answer ?? t("adminBonus.noAnswer")}</span>
                      </span>
                    </span>
                    <Chevron open={isOpen} />
                  </button>

                  {isOpen && (
                    <div className="space-y-3 border-t bg-gray-50 p-2 sm:p-4">
                      {q.choices.length === 0 ? (
                        <p className="p-2 text-gray-600">{t("adminBonus.noChoices")}</p>
                      ) : (
                        <ChoiceGrid
                          question={q}
                          selected={q.correct_answer?.id}
                          onSelect={(choiceId) => setCorrect(q, choiceId)}
                          teams={teams}
                        />
                      )}
                      <AddForm
                        label={t("adminBonus.newChoice")}
                        button={t("adminBonus.add")}
                        onSubmit={(text) => addChoice(q, text)}
                      />
                    </div>
                  )}
                </section>
              );
            })}
          </div>

          <section className="mt-6 rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
            <h2 className="mb-3 text-lg font-bold">{t("adminBonus.newQuestion")}</h2>
            <AddForm
              label={t("adminBonus.questionText")}
              button={t("adminBonus.add")}
              onSubmit={createQuestion}
            />
          </section>
        </>
      )}
    </div>
  );
}
