import { useState } from "react";

// Sharp SVG flags from the flag-icons package. Falls back to the API's image
// if the package has no flag for the country code.
const svgUrl = (code) =>
  new URL(`../../node_modules/flag-icons/flags/4x3/${code}.svg`, import.meta.url).href;

const SIZES = {
  sm: "w-7 h-[21px]",
  md: "w-14 h-[42px]",
  lg: "w-24 h-[72px]",
};

export default function Flag({ team, size = "md" }) {
  const [failedCode, setFailedCode] = useState(null);

  const code = team.country_code?.toLowerCase();
  const src = code && failedCode !== code ? svgUrl(code) : team.flag_url;
  const box = `relative block ${SIZES[size]} shrink-0 overflow-hidden rounded`;

  if (!src) return <span className={`${box} bg-gray-200`} aria-hidden="true" />;

  return (
    <span className={box}>
      <img
        src={src}
        alt=""
        loading="lazy"
        onError={() => {
          if (failedCode !== code) setFailedCode(code);
        }}
        className="h-full w-full object-cover"
      />
      {/* Drawn on top of the flag, so white flags keep an edge without a frame */}
      <span className="absolute inset-0 rounded ring-1 ring-inset ring-black/10" />
    </span>
  );
}
