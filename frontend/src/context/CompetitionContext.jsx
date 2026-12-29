import { createContext, useContext, useEffect, useState } from "react";
import api from "../api/client";
import { useAuth } from "../context/AuthContext.jsx";

const CompetitionContext = createContext();

export const CompetitionProvider = ({ children }) => {
  const { token, loading } = useAuth(); // <-- get token
  const [competitions, setCompetitions] = useState([]);

  const [selectedCompetition, setSelectedCompetitionState] = useState(() => {
    const saved = localStorage.getItem("selectedCompetition");
    return saved ? Number(saved) : null;
  });

  useEffect(() => {
    if (selectedCompetition !== null) {
      localStorage.setItem("selectedCompetition", selectedCompetition);
    }
  }, [selectedCompetition]);

  const setSelectedCompetition = (id) => {
    setSelectedCompetitionState(id);
  };

  useEffect(() => {
    if (!token || loading) return; // <-- guard fetch

    api.get("competitions/")
      .then(res => {
        setCompetitions(res.data);
        if (!res.data.length) return;

        // Newest first. Switch to a new competition once, then respect the user's choice.
        const newest = res.data[0].id;
        const seen = Number(localStorage.getItem("newestCompetition"));
        const exists = res.data.some((c) => c.id === selectedCompetition);
        if (!exists || newest !== seen) {
          setSelectedCompetition(newest);
        }
        localStorage.setItem("newestCompetition", newest);
      })
      .catch(err => console.error(err));
  }, [token, loading]);

  return (
    <CompetitionContext.Provider
      value={{ competitions, selectedCompetition, setSelectedCompetition }}
    >
      {children}
    </CompetitionContext.Provider>
  );
};

export const useCompetition = () => useContext(CompetitionContext);
