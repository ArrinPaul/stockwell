import type { InputHTMLAttributes } from "react";
import { useTranslation } from "react-i18next";
import { useOrganization } from "../../contexts/OrganizationContext";

/** A box for an amount, with the workspace's currency sign in front. */
export function MoneyInput({ className = "", ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  const { i18n } = useTranslation();
  const { selectedOrganization } = useOrganization();
  const sign = new Intl.NumberFormat(i18n.language, { style: "currency", currency: selectedOrganization?.currency ?? "USD", currencyDisplay: "narrowSymbol" })
    .formatToParts(0)
    .find((p) => p.type === "currency")?.value ?? "";
  return (
    <div className="input-affix">
      <span>{sign}</span>
      <input type="number" min={0} step="any" placeholder="0.00" className={`input ${className}`} style={{ paddingLeft: sign.length > 2 ? "4.25rem" : "3.25rem" }} {...rest} />
    </div>
  );
}
