/** Two shoe prints, one step ahead of the other. */
export default function FootprintsIcon({ className = "h-6 w-6" }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
      <g transform="rotate(-8 7 14)">
        <path d="M7 6.5c2.2 0 3.4 2 3.4 4.4 0 1.7-.6 2.7-.8 4.1H4.6c-.2-1.4-1-2.4-1-4.1C3.6 8.5 4.8 6.5 7 6.5Z" />
        <path d="M4.8 16.6h4.7v1.9a2.35 2.35 0 0 1-4.7 0Z" />
      </g>
      <g transform="rotate(8 17 9)">
        <path d="M17 1.5c2.2 0 3.4 2 3.4 4.4 0 1.7-.8 2.7-1 4.1h-5c-.2-1.4-.8-2.4-.8-4.1 0-2.4 1.2-4.4 3.4-4.4Z" />
        <path d="M14.5 11.6h4.7v1.9a2.35 2.35 0 0 1-4.7 0Z" />
      </g>
    </svg>
  );
}
