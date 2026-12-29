import Logo from "./Logo";

const POST = "bg-[repeating-linear-gradient(var(--angle),#dc1e35_0_24px,#fff_24px_48px)]";

function Ball({ className }) {
  return (
    <svg viewBox="172 112 208 208" className={className}>
      <circle cx="276" cy="216" r="104" fill="#fff" />
      <path fill="#02529c" d="M276.0 174.4L315.6 203.1L300.5 249.7L251.5 249.7L236.4 203.1Z" />
      <path
        fill="none"
        stroke="#02529c"
        strokeWidth="11.4"
        strokeLinecap="round"
        d="M276.0 174.4L276.0 143.2M276.0 143.2L235.0 123.8M276.0 143.2L317.0 123.8M315.6 203.1L345.2 193.5M345.2 193.5L351.0 148.5M345.2 193.5L376.3 226.5M300.5 249.7L318.8 274.9M318.8 274.9L363.4 266.4M318.8 274.9L297.0 314.7M251.5 249.7L233.2 274.9M233.2 274.9L255.0 314.7M233.2 274.9L188.6 266.4M236.4 203.1L206.8 193.5M206.8 193.5L175.7 226.5M206.8 193.5L201.0 148.5"
      />
    </svg>
  );
}

/** Icelandic mountains, and a handball goal around the form. */
export default function AuthLayout({ children }) {
  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-blue-600">
      <div className="relative flex flex-1 flex-col justify-end px-3 pt-24">
        <svg
          viewBox="0 0 1200 400"
          preserveAspectRatio="xMidYMax slice"
          className="absolute inset-x-0 bottom-0 h-[88%] w-full"
          aria-hidden="true"
        >
          <path fill="#1b72b8" d="M0 400V210L130 120 230 190 330 110 440 200 600 40 760 190 880 100 980 200 1080 120 1200 220V400Z" />
          <path
            fill="#fff"
            d="M600 40 642 80 622 74 607 94 590 74 574 90 560 80ZM130 120 180 155 150 148 128 164 108 146 79 155ZM330 110 379 150 350 142 328 162 308 140 280 150ZM880 100 920 140 896 132 874 154 856 132 827 140ZM1080 120 1122 155 1096 146 1076 164 1060 146 1036 155Z"
          />
          <path fill="#024482" d="M0 400V300L180 230 340 310 540 220 760 320 940 250 1200 330V400Z" />
        </svg>

        <div className="relative mx-auto w-full max-w-2xl" aria-hidden="true">
          <span className="absolute bottom-4 right-[4.5rem] h-1 w-16 -rotate-[24deg] rounded-full bg-white/70 sm:right-24" />
          <span className="absolute bottom-1 right-[4.75rem] h-1 w-10 -rotate-[24deg] rounded-full bg-white/70 sm:right-24" />
          <Ball className="absolute bottom-3 right-2 h-14 w-14 sm:right-4 sm:h-20 sm:w-20" />
        </div>

        {/* The goal: crossbar, posts and net */}
        <div className="relative mx-auto w-full max-w-2xl px-3 pt-3 sm:px-4 sm:pt-4">
          <div
            className="absolute inset-0 bg-blue-900/40 bg-[repeating-linear-gradient(45deg,rgba(255,255,255,.35)_0_1.5px,transparent_1.5px_18px),repeating-linear-gradient(-45deg,rgba(255,255,255,.35)_0_1.5px,transparent_1.5px_18px)]"
            aria-hidden="true"
          />
          <div className={`absolute inset-y-0 left-0 w-3 sm:w-4 [--angle:180deg] ${POST}`} aria-hidden="true" />
          <div className={`absolute inset-y-0 right-0 w-3 sm:w-4 [--angle:180deg] ${POST}`} aria-hidden="true" />
          <div className={`absolute inset-x-0 top-0 h-3 sm:h-4 [--angle:90deg] ${POST}`} aria-hidden="true" />

          <div className="relative px-2 py-4 sm:py-8">
            <div className="mx-auto w-full max-w-sm rounded-2xl bg-white p-6 shadow-lg">
              <div className="mb-4 flex justify-center">
                <Logo className="h-20 w-20" />
              </div>
              {children}
            </div>
          </div>
        </div>
      </div>

      {/* The court, with the goal line in the colours of the flag */}
      <div className="relative h-24 shrink-0 overflow-hidden bg-blue-800 sm:h-32" aria-hidden="true">
        <div className="h-3 border-y-4 border-white bg-red-600 box-content" />
        <div className="absolute left-1/2 top-3 h-40 w-[110%] max-w-4xl -translate-x-1/2 -translate-y-1/2 rounded-[50%] border-4 border-white/80 [clip-path:inset(50%_0_0_0)]" />
      </div>
    </div>
  );
}
