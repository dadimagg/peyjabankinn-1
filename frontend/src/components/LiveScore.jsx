import { useTranslation } from "react-i18next";

/** The score while a match is played. It gives no points until the result is in. */
export default function LiveScore({ match }) {
  const { t } = useTranslation();
  if (!match.live_status || match.score_home != null) return null;

  return (
    <span className="flex items-center gap-1.5 whitespace-nowrap rounded-full border border-red-600 bg-white px-2.5 py-0.5 text-red-700">
      <span className="h-2 w-2 rounded-full bg-red-600 motion-safe:animate-pulse" aria-hidden="true" />
      <strong className="tabular-nums">
        {match.live_home}–{match.live_away}
      </strong>
      <span className="text-xs">{t(`live.${match.live_status}`)}</span>
    </span>
  );
}
