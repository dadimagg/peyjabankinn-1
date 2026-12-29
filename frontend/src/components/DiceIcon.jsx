export default function DiceIcon({ className = "h-6 w-6" }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <rect x="2" y="2" width="20" height="20" rx="5" fill="currentColor" />
      <g fill="#fff">
        <circle cx="7.5" cy="7.5" r="1.9" />
        <circle cx="16.5" cy="7.5" r="1.9" />
        <circle cx="12" cy="12" r="1.9" />
        <circle cx="7.5" cy="16.5" r="1.9" />
        <circle cx="16.5" cy="16.5" r="1.9" />
      </g>
    </svg>
  );
}
