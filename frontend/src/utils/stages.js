import { compareAsc, parseISO } from "date-fns";

export const STAGE_ORDER = [1, 2, 3, "main", "knockout", "bonus"];

/**
 * Stage by match id: 1, 2 or 3 for the rounds of the group stage, "main" for
 * the main round and "knockout" after that. The API has no stages, so they are
 * found from how many matches the teams have played: 3 in the groups and then
 * 3 in the main round. Needs all matches of the competition.
 */
export function getStages(matches) {
  const played = {};
  const stages = {};
  [...matches]
    .sort((a, b) => compareAsc(parseISO(a.match_date), parseISO(b.match_date)))
    .forEach((match) => {
      const teams = [match.team_home.name, match.team_away.name];
      const round = Math.max(...teams.map((team) => played[team] ?? 0)) + 1;
      teams.forEach((team) => {
        played[team] = round;
      });
      stages[match.id] = round <= 3 ? round : round <= 6 ? "main" : "knockout";
    });
  return stages;
}

export const stageLabel = (t, stage) =>
  typeof stage === "number" ? t("stages.round", { round: stage }) : t(`stages.${stage}`);

/** "Riðill A", "Milliriðill I", or the group as it is in the knockout stage. */
export function groupLabel(t, match, stage) {
  if (!match.group || stage === "knockout") return match.group;
  return t(stage === "main" ? "stages.mainGroup" : "matches.group", { group: match.group });
}
