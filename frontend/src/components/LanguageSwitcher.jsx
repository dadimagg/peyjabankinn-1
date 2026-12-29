import React from "react";
import { useTranslation } from "react-i18next";

const NAMES = { is: "Íslenska", en: "English" };

/** One button, named after the language it switches to. */
export default function LanguageSwitcher({ className = "" }) {
  const { i18n } = useTranslation();

  const current = i18n.language?.split("-")[0] || "is";
  const other = current === "is" ? "en" : "is";

  const changeLanguage = () => {
    i18n.changeLanguage(other);
    localStorage.setItem("language", other); // persist choice
  };

  return (
    <button
      type="button"
      lang={other}
      onClick={changeLanguage}
      className={`flex items-center gap-2 hover:underline ${className}`}
    >
      <svg
        viewBox="0 0 24 24"
        className="h-5 w-5 shrink-0"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="9" />
        <path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3Z" />
      </svg>
      {NAMES[other]}
    </button>
  );
}
