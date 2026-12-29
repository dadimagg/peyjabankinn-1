/** Teams by name, to show flags next to bonus choices that are teams. */
export function getTeamsByName(matches) {
  const teams = {};
  matches.forEach(({ team_home, team_away }) => {
    teams[team_home.name] = team_home;
    teams[team_away.name] = team_away;
  });
  return teams;
}
