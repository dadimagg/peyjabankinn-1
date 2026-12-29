/** A betting chip in the colours of the Icelandic flag. */
export default function ChipIcon({ className = "h-6 w-6" }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="11" fill="#fff" />
      {/* Six red marks around the edge: pathLength 12 makes each mark and gap 1 long */}
      <circle
        cx="12"
        cy="12"
        r="9"
        stroke="#dc1e35"
        strokeWidth="4"
        pathLength="12"
        strokeDasharray="1 1"
        strokeDashoffset="0.5"
      />
      <circle cx="12" cy="12" r="5.5" fill="#02529c" />
      <path d="m12 8.7 1 2.1 2.3.3-1.7 1.6.4 2.3-2-1.1-2 1.1.4-2.3-1.7-1.6 2.3-.3Z" fill="#fff" />
    </svg>
  );
}
