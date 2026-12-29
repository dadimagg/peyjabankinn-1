import { useTranslation } from "react-i18next";

export default function Logo({ className = "h-16 w-16" }) {
  const { t } = useTranslation();
  return <img src="/logo.svg" alt={t("common.brandName")} className={className} />;
}
