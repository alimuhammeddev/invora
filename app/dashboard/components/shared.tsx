"use client";

import { MoreHorizontal } from "lucide-react";
import { useState } from "react";
import { currenciesByUse } from "../../../lib/analytics";
import type { InvoiceRecord } from "../../../lib/invoices";
import { Menu, type MenuItem } from "../../components/ui/overlays";
import { Segmented, Skeleton, cn } from "../../components/ui/primitives";
import { useWorkspace } from "../workspace";

/** "This business / All businesses" — only shown when there is more than one. */
export function ScopeToggle() {
  const { hasMultipleBusinesses, showAllBusinesses, setShowAllBusinesses } =
    useWorkspace();
  if (!hasMultipleBusinesses) return null;
  return (
    <Segmented
      label="Which businesses to include"
      size="sm"
      value={showAllBusinesses ? "all" : "active"}
      onChange={(value) => setShowAllBusinesses(value === "all")}
      options={[
        { value: "active", label: "This business" },
        { value: "all", label: "All businesses" },
      ]}
    />
  );
}

/**
 * Figures are never summed across currencies. This picks the currency to
 * report in: the user's choice, else the business default if used, else the
 * most used one.
 */
export function useReportingCurrency(invoices: InvoiceRecord[]) {
  const { activeBusiness } = useWorkspace();
  const [chosen, setChosen] = useState<string | null>(null);
  const currencies = currenciesByUse(invoices);
  const fallback =
    activeBusiness && currencies.includes(activeBusiness.defaultCurrency)
      ? activeBusiness.defaultCurrency
      : (currencies[0] ?? activeBusiness?.defaultCurrency ?? "NGN");
  const currency = chosen && currencies.includes(chosen) ? chosen : fallback;
  return { currency, currencies, setCurrency: setChosen };
}

export function CurrencyPicker({
  currency,
  currencies,
  onChange,
}: {
  currency: string;
  currencies: string[];
  onChange: (currency: string) => void;
}) {
  if (currencies.length < 2) return null;
  if (currencies.length <= 4) {
    return (
      <Segmented
        label="Reporting currency"
        size="sm"
        value={currency}
        onChange={onChange}
        options={currencies.map((code) => ({ value: code, label: code }))}
      />
    );
  }
  return (
    <label className="inline-flex items-center gap-2 text-xs text-slate-500">
      Currency
      <select
        value={currency}
        onChange={(event) => onChange(event.target.value)}
        className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs font-medium text-ink"
      >
        {currencies.map((code) => (
          <option key={code}>{code}</option>
        ))}
      </select>
    </label>
  );
}

export function RowMenu({ items, label }: { items: MenuItem[]; label: string }) {
  return (
    <Menu
      label={label}
      items={items}
      trigger={({ toggle, open, ...aria }) => (
        <button
          type="button"
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            toggle();
          }}
          {...aria}
          className={cn(
            "flex h-8 w-8 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500",
            open && "bg-slate-100 text-ink",
          )}
        >
          <MoreHorizontal className="h-4 w-4" />
        </button>
      )}
    />
  );
}

export function PageSkeleton({ variant = "dashboard" }: { variant?: "dashboard" | "list" | "detail" }) {
  return (
    <div aria-busy="true" aria-label="Loading" className="space-y-8">
      <div className="space-y-3">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-8 w-64 max-w-full" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      {variant === "dashboard" && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((item) => (
            <div key={item} className="space-y-4 rounded-xl border border-slate-200/80 p-5">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-7 w-36" />
              <Skeleton className="h-8 w-full" />
            </div>
          ))}
        </div>
      )}
      {variant === "detail" ? (
        <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
          <Skeleton className="h-[640px] rounded-xl" />
          <Skeleton className="h-72 rounded-xl" />
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200/80">
          {[0, 1, 2, 3, 4, 5].map((item) => (
            <div key={item} className="flex items-center gap-4 border-b border-slate-100 px-5 py-4 last:border-0">
              <Skeleton className="h-9 w-9 rounded-full" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-3.5 w-40" />
                <Skeleton className="h-3 w-24" />
              </div>
              <Skeleton className="h-4 w-20" />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
