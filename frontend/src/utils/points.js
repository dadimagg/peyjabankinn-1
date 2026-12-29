export const pointsBadgeClass = (points) => {
  if (points === 5) return "bg-red-600 text-white";
  if (points === 3) return "bg-yellow-300 text-yellow-950";
  if (points === 1) return "bg-green-700 text-white";
  return "bg-gray-200 text-gray-700";
};

export const pointsCardClass = (points) => {
  if (points === 5) return "bg-red-100";
  if (points === 3) return "bg-yellow-100";
  if (points === 1) return "bg-green-100";
  return "bg-white";
};

const isEmpty = (value) => value == null || value === "";

/** Points for a guess, or null when the result or the guess is missing. */
export function matchPoints({ score_home, score_away }, guessHome, guessAway) {
  if ([score_home, score_away, guessHome, guessAway].some(isEmpty)) return null;

  const exactHome = Number(guessHome) === Number(score_home);
  const exactAway = Number(guessAway) === Number(score_away);
  const sameResult = Math.sign(guessHome - guessAway) === Math.sign(score_home - score_away);

  if (exactHome && exactAway) return 5;
  if (sameResult) return exactHome || exactAway ? 3 : 1;
  return 0;
}
