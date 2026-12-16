import Image from "next/image";
import type { ReactNode } from "react";
import { formatCurrencyAmount } from "../../../lib/currency";
import { formatDate } from "../../../lib/format";
import type { InvoiceRecord, InvoiceStatus } from "../../../lib/invoices";
import {
  defaultAccentColor,
  isHexColor,
  type InvoiceTemplate,
} from "../../../lib/userAccount";
import { cn } from "../ui/primitives";

export type InvoiceDocumentData = Pick<
  InvoiceRecord,
  | "invoiceNumber"
  | "fromName"
  | "fromAddress"
  | "fromEmail"
  | "fromPhone"
  | "logoDataUrl"
  | "client"
  | "clientEmail"
  | "clientAddress"
  | "issuedOn"
  | "dueOn"
  | "items"
  | "subtotal"
  | "tax"
  | "taxRate"
  | "discount"
  | "discountRate"
  | "amount"
  | "currency"
  | "bank"
  | "account"
  | "accountName"
  | "paymentTerms"
  | "notes"
  | "title"
  | "accentColor"
  | "template"
> & { status?: InvoiceStatus };

/** Picks white or ink text for legibility on the accent colour. */
export function textOn(hex: string) {
  const value = Number.parseInt(hex.slice(1), 16);
  const channel = (shift: number) => {
    const c = ((value >> shift) & 255) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const luminance =
    0.2126 * channel(16) + 0.7152 * channel(8) + 0.0722 * channel(0);
  return luminance > 0.45 ? "#0b1533" : "#ffffff";
}

const statusStamp: Record<InvoiceStatus, { label: string; className: string }> =
  {
    paid: { label: "Paid", className: "border-emerald-600 text-emerald-700" },
    unpaid: { label: "Due", className: "border-slate-300 text-slate-500" },
    overdue: { label: "Overdue", className: "border-rose-600 text-rose-700" },
  };

function Label({ children }: { children: ReactNode }) {
  return (
    <p className="text-10 font-semibold uppercase tracking-[0.08em] text-slate-400">
      {children}
    </p>
  );
}

const rate = (value?: number) =>
  value !== undefined && value > 0
    ? ` (${Number(value.toFixed(2))}%)`
    : "";

export default function InvoiceDocument({
  invoice,
  className,
  placeholders = false,
}: {
  invoice: InvoiceDocumentData;
  className?: string;
  /** Show hints for empty fields (used while editing). */
  placeholders?: boolean;
}) {
  const accent = isHexColor(invoice.accentColor)
    ? invoice.accentColor
    : defaultAccentColor;
  const template: InvoiceTemplate = invoice.template ?? "classic";
  const onAccent = textOn(accent);
  const money = (value: number) =>
    formatCurrencyAmount(value, invoice.currency || "NGN");
  const hint = (value: string | undefined, fallback: string) =>
    value?.trim() ? value : placeholders ? fallback : "";
  const discount = invoice.discount ?? 0;
  const hasPayment = Boolean(
    invoice.bank || invoice.account || invoice.accountName || invoice.paymentTerms,
  );

  const stamp = invoice.status ? (
    <span
      className={cn(
        "mt-3 inline-flex rounded-md border-[1.5px] bg-white px-2 py-0.5 text-10 font-bold uppercase tracking-[0.16em]",
        statusStamp[invoice.status].className,
      )}
    >
      {statusStamp[invoice.status].label}
    </span>
  ) : null;

  const logo = invoice.logoDataUrl ? (
    <Image
      src={invoice.logoDataUrl}
      alt={`${invoice.fromName || "Business"} logo`}
      width={160}
      height={64}
      unoptimized
      className="h-12 w-auto max-w-40 object-contain object-left"
    />
  ) : null;

  const businessBlock = (
    <div className="space-y-0.5 text-xs leading-5">
      <p className="text-sm font-semibold">{hint(invoice.fromName, "Your business")}</p>
      <p className="whitespace-pre-line opacity-75">
        {hint(invoice.fromAddress, "Business address")}
      </p>
      {invoice.fromEmail && <p className="opacity-75">{invoice.fromEmail}</p>}
      {invoice.fromPhone && <p className="opacity-75">{invoice.fromPhone}</p>}
    </div>
  );

  return (
    <article
      className={cn(
        "invoice-print relative overflow-hidden rounded-xl border border-slate-200 bg-white text-ink",
        className,
      )}
    >
      {template === "modern" ? (
        <header
          className="px-6 py-7 sm:px-10"
          style={{ backgroundColor: accent, color: onAccent }}
        >
          <div className="flex flex-wrap items-start justify-between gap-6">
            <div className="space-y-4">
              {logo && (
                <div className="inline-flex rounded-lg bg-white px-3 py-2">{logo}</div>
              )}
              {businessBlock}
            </div>
            <div className="text-right">
              <p className="text-11 font-semibold uppercase tracking-[0.16em] opacity-80">
                Invoice
              </p>
              <p className="mt-1 text-lg font-semibold tabular-nums">
                {invoice.invoiceNumber}
              </p>
              <p className="mt-4 text-11 uppercase tracking-[0.08em] opacity-80">
                Amount due
              </p>
              <p className="text-2xl font-semibold tabular-nums tracking-tight">
                {money(invoice.amount)}
              </p>
              {stamp}
            </div>
          </div>
        </header>
      ) : (
        <>
          <div className="h-1.5" style={{ backgroundColor: accent }} />
          <header className="flex flex-wrap items-start justify-between gap-6 px-6 pt-8 sm:px-10">
            <div className="space-y-4">
              {logo}
              {businessBlock}
            </div>
            <div className="text-right">
              <p
                className="text-26 font-semibold uppercase leading-none tracking-[0.14em]"
                style={{ color: accent }}
              >
                Invoice
              </p>
              <p className="mt-2 text-sm font-medium tabular-nums text-slate-600">
                {invoice.invoiceNumber}
              </p>
              {stamp}
            </div>
          </header>
        </>
      )}

      <div className="px-6 pb-8 pt-7 sm:px-10">
        {(invoice.title || placeholders) && (
          <p className="mb-6 text-base font-semibold text-ink">
            {hint(invoice.title, "")}
          </p>
        )}

        <section className="grid gap-6 border-b border-slate-100 pb-6 sm:grid-cols-[1.4fr_1fr]">
          <div>
            <Label>Bill to</Label>
            <p className="mt-2 text-sm font-semibold">{hint(invoice.client, "Client name")}</p>
            <p className="mt-0.5 whitespace-pre-line text-xs leading-5 text-slate-500">
              {hint(invoice.clientAddress, "Client address")}
            </p>
            {invoice.clientEmail && (
              <p className="text-xs leading-5 text-slate-500">{invoice.clientEmail}</p>
            )}
          </div>
          <dl className="grid grid-cols-2 gap-4 text-xs sm:grid-cols-1 sm:gap-3">
            <div className="sm:flex sm:justify-between sm:gap-4">
              <dt className="text-slate-400">Issue date</dt>
              <dd className="mt-1 font-medium sm:mt-0">
                {invoice.issuedOn ? formatDate(invoice.issuedOn, "long") : hint("", "—")}
              </dd>
            </div>
            <div className="sm:flex sm:justify-between sm:gap-4">
              <dt className="text-slate-400">Due date</dt>
              <dd
                className={cn(
                  "mt-1 font-medium sm:mt-0",
                  invoice.status === "overdue" && "text-rose-700",
                )}
              >
                {invoice.dueOn ? formatDate(invoice.dueOn, "long") : hint("", "Choose a date")}
              </dd>
            </div>
            <div className="sm:flex sm:justify-between sm:gap-4">
              <dt className="text-slate-400">Currency</dt>
              <dd className="mt-1 font-medium sm:mt-0">{invoice.currency}</dd>
            </div>
          </dl>
        </section>

        <table className="mt-6 w-full table-fixed text-left text-sm">
          <thead>
            <tr
              className="text-10 font-semibold uppercase tracking-[0.08em]"
              style={{ color: accent }}
            >
              <th className="w-[52%] border-b-2 pb-2.5" style={{ borderColor: accent }}>
                Description
              </th>
              <th className="w-[12%] border-b-2 pb-2.5 text-center" style={{ borderColor: accent }}>
                Qty
              </th>
              <th className="w-[18%] border-b-2 pb-2.5 text-right" style={{ borderColor: accent }}>
                Price
              </th>
              <th className="w-[18%] border-b-2 pb-2.5 text-right" style={{ borderColor: accent }}>
                Amount
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {invoice.items.map((item, index) => (
              <tr key={index} className="align-top">
                <td className="wrap-break-word py-3 pr-3 text-13 text-ink">
                  {hint(item.description, "Item description")}
                </td>
                <td className="py-3 text-center text-13 tabular-nums text-slate-600">
                  {item.quantity || ""}
                </td>
                <td className="py-3 text-right text-13 tabular-nums text-slate-600">
                  {item.price || item.quantity ? money(item.price) : ""}
                </td>
                <td className="py-3 text-right text-13 font-medium tabular-nums">
                  {item.price && item.quantity ? money(item.quantity * item.price) : ""}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="mt-4 flex justify-end">
          <dl className="w-full max-w-64 space-y-2 text-13">
            <div className="flex justify-between gap-4 text-slate-500">
              <dt>Subtotal</dt>
              <dd className="tabular-nums">{money(invoice.subtotal)}</dd>
            </div>
            {(invoice.tax > 0 || placeholders) && (
              <div className="flex justify-between gap-4 text-slate-500">
                <dt>Tax{rate(invoice.taxRate)}</dt>
                <dd className="tabular-nums">{money(invoice.tax)}</dd>
              </div>
            )}
            {discount > 0 && (
              <div className="flex justify-between gap-4 text-slate-500">
                <dt>Discount{rate(invoice.discountRate)}</dt>
                <dd className="tabular-nums">−{money(discount)}</dd>
              </div>
            )}
            <div
              className="flex items-baseline justify-between gap-4 border-t-2 pt-3"
              style={{ borderColor: accent }}
            >
              <dt className="text-sm font-semibold">Total due</dt>
              <dd className="text-xl font-semibold tabular-nums tracking-tight">
                {money(invoice.amount)}
              </dd>
            </div>
          </dl>
        </div>

        {(hasPayment || invoice.notes) && (
          <section className="mt-8 grid gap-6 border-t border-slate-100 pt-6 sm:grid-cols-2">
            {hasPayment && (
              <div>
                <Label>Payment details</Label>
                <dl className="mt-2 space-y-1 text-xs leading-5">
                  {invoice.bank && (
                    <div className="flex gap-2">
                      <dt className="w-20 shrink-0 text-slate-400">Bank</dt>
                      <dd className="font-medium">{invoice.bank}</dd>
                    </div>
                  )}
                  {invoice.accountName && (
                    <div className="flex gap-2">
                      <dt className="w-20 shrink-0 text-slate-400">Name</dt>
                      <dd className="font-medium">{invoice.accountName}</dd>
                    </div>
                  )}
                  {invoice.account && (
                    <div className="flex gap-2">
                      <dt className="w-20 shrink-0 text-slate-400">Account</dt>
                      <dd className="font-medium tabular-nums">{invoice.account}</dd>
                    </div>
                  )}
                  {invoice.paymentTerms && (
                    <div className="flex gap-2">
                      <dt className="w-20 shrink-0 text-slate-400">Terms</dt>
                      <dd className="font-medium">{invoice.paymentTerms}</dd>
                    </div>
                  )}
                </dl>
              </div>
            )}
            {invoice.notes && (
              <div>
                <Label>Notes</Label>
                <p className="mt-2 whitespace-pre-line text-xs leading-5 text-slate-600">
                  {invoice.notes}
                </p>
              </div>
            )}
          </section>
        )}

        <footer className="mt-10 flex items-center justify-between gap-4 border-t border-slate-100 pt-4">
          <p className="text-11 text-slate-400">
            Thank you for your business.
          </p>
          <p className="inline-flex items-center gap-1.5 text-11 text-slate-400">
            Sent with
            <Image
              src="/logo.png"
              alt="Invora"
              width={88}
              height={30}
              className="h-4 w-auto opacity-80"
            />
          </p>
        </footer>
      </div>
    </article>
  );
}
