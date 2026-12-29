// As in the backend: a match with extra time and penalties is over well within this time
const MATCH_WINDOW = 4 * 60 * 60 * 1000;

/** Started, but without a result. True also when the live score is missing. */
export function isBeingPlayed(match, now = Date.now()) {
  const since = now - new Date(match.match_date);
  return since >= 0 && since < MATCH_WINDOW && match.score_home == null && match.score_away == null;
}

export const byKickoff = (a, b) => new Date(a.match_date) - new Date(b.match_date);
