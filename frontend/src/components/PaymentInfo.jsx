import { useState } from "react";
import { useTranslation } from "react-i18next";

const AMOUNT = "3.000 kr.";
const ACCOUNT = "0582-26-000763";
const SSN = "120777-4759";

function CopyRow({ label, value }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="flex min-h-14 items-center justify-between gap-3 py-1.5">
      <div className="min-w-0">
        <dt className="text-sm text-gray-600">{label}</dt>
        <dd className="break-words text-base font-bold min-[360px]:text-lg leading-tight tabular-nums text-gray-900">{value}</dd>
      </div>
      {/* The clipboard only works on https and localhost */}
      {navigator.clipboard && (
        <button
          type="button"
          onClick={copy}
          aria-label={`${t("frontpage.payment.copy")}: ${label}`}
          className={`min-h-11 min-w-20 shrink-0 rounded-lg px-3 text-sm font-semibold transition ${
            copied ? "bg-blue-600 text-white" : "bg-blue-50 text-blue-600 hover:bg-blue-100"
          }`}
        >
          {t(copied ? "frontpage.payment.copied" : "frontpage.payment.copy")}
        </button>
      )}
    </div>
  );
}

export default function PaymentInfo({ username }) {
  const { t } = useTranslation();

  return (
    <section className="w-full max-w-4xl overflow-hidden rounded-xl border bg-white shadow-sm md:grid md:grid-cols-2">
      {/* The fee, in the corner of the Icelandic flag */}
      <div className="relative bg-blue-600 pb-14 pl-20 pr-4 pt-5 text-white">
        <div className="absolute inset-y-0 left-6 w-8 bg-white" aria-hidden="true" />
        <div className="absolute inset-x-0 bottom-4 h-8 bg-white" aria-hidden="true" />
        <div className="absolute inset-y-0 left-8 w-4 bg-red-600" aria-hidden="true" />
        <div className="absolute inset-x-0 bottom-6 h-4 bg-red-600" aria-hidden="true" />
        <h2 className="text-lg font-bold">{t("frontpage.payment.title")}</h2>
        <p className="my-1 text-4xl font-bold">{AMOUNT}</p>
        <p className="mt-4 text-sm">{t("frontpage.payment.deadlineLabel")}</p>
        <p className="text-xl font-bold leading-snug">{t("frontpage.payment.deadline")}</p>
        <p className="mt-2 text-sm">{t("frontpage.payment.late")}</p>
      </div>
      <div className="p-5">
        <h3 className="mb-1 font-bold text-gray-900">{t("frontpage.payment.how")}</h3>
        <dl className="divide-y">
          <CopyRow label={t("frontpage.info.account")} value={ACCOUNT} />
          <CopyRow label={t("frontpage.info.ssn")} value={SSN} />
          {username && <CopyRow label={t("frontpage.payment.reference")} value={username} />}
        </dl>
      </div>
    </section>
  );
}
