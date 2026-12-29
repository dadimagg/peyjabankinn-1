import Flag from "./Flag";
import ScoreInput from "./ScoreInput";

/**
 * One match with two score inputs. On phones each team gets its own line with
 * the input at the thumb, on wider screens the teams face each other.
 */
export default function MatchCard({
  match,
  home,
  away,
  onChangeHome,
  onChangeAway,
  disabled = false,
  inputState = "idle",
  info,
  status,
  footer,
  className = "bg-white",
}) {
  const name = "min-w-0 break-words text-lg font-semibold leading-tight text-gray-900";

  return (
    <div className={`rounded-xl border border-gray-200 p-4 shadow-sm transition-colors ${className}`}>
      <div className="mb-3 flex min-h-6 items-center justify-between gap-3 text-sm text-gray-600">
        <div className="min-w-0">{info}</div>
        <div className="flex shrink-0 items-center gap-2">{status}</div>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 md:grid-cols-[minmax(0,1fr)_auto_auto_minmax(0,1fr)]">
        <div className="flex min-w-0 items-center gap-3 md:flex-row-reverse md:text-right">
          <Flag team={match.team_home} />
          <span className={name}>{match.team_home.name}</span>
        </div>
        <ScoreInput
          value={home}
          onChange={onChangeHome}
          disabled={disabled}
          state={inputState}
          label={match.team_home.name}
        />
        <div className="flex min-w-0 items-center gap-3 md:order-last">
          <Flag team={match.team_away} />
          <span className={name}>{match.team_away.name}</span>
        </div>
        <ScoreInput
          value={away}
          onChange={onChangeAway}
          disabled={disabled}
          state={inputState}
          label={match.team_away.name}
        />
      </div>

      {footer}
    </div>
  );
}
