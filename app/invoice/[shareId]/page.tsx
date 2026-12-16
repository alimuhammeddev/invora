"use client";

import Image from "next/image";
import { Download, FileX2 } from "lucide-react";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { formatCurrencyAmount } from "../../../lib/currency";
import { describeDue } from "../../../lib/format";
import {
  getPublicInvoiceShare,
  type PublicInvoiceRecord,
} from "../../../lib/invoices";
import InvoiceDocument from "../../components/invoice/InvoiceDocument";
import { Button, Skeleton, StatusBadge } from "../../components/ui/primitives";

export default function SharedInvoicePage() {
  const { shareId } = useParams<{ shareId: string }>();
  const [invoice, setInvoice] = useState<PublicInvoiceRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    getPublicInvoiceShare(shareId)
      .then((sharedInvoice) => {
        if (!active) return;
        setInvoice(sharedInvoice);
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setError("Could not load this invoice. Check the link and try again.");
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [shareId]);

  return (
    <main className="min-h-screen bg-slate-100/70 px-4 py-6 sm:px-6 sm:py-10">
      <div className="mx-auto max-w-3xl space-y-4">
        {loading ? (
          <div className="space-y-4" aria-busy="true" aria-label="Loading invoice">
            <Skeleton className="h-16 rounded-xl" />
            <Skeleton className="h-180 rounded-xl" />
          </div>
        ) : error || !invoice ? (
          <div className="flex flex-col items-center rounded-xl border border-slate-200 bg-white px-6 py-16 text-center">
            <FileX2 className="h-6 w-6 text-slate-400" />
            <h1 className="mt-4 text-lg font-semibold text-ink">
              {error ? "Invoice unavailable" : "Invoice not found"}
            </h1>
            <p className="mt-1 max-w-sm text-sm text-slate-500">
              {error ?? "This link may be incorrect, or the invoice was removed by its sender."}
            </p>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-5 py-4 print:hidden">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="truncate text-sm font-semibold text-ink">
                    {invoice.fromName} · {invoice.invoiceNumber}
                  </p>
                  <StatusBadge status={invoice.status} />
                </div>
                <p className="mt-0.5 text-13 text-slate-500">
                  {formatCurrencyAmount(invoice.amount, invoice.currency)}
                  {invoice.status === "paid" ? " · Paid, thank you" : ` · ${describeDue(invoice.dueOn)}`}
                </p>
              </div>
              <Button variant="dark" icon={Download} onClick={() => window.print()}>
                Download PDF
              </Button>
            </div>
            <InvoiceDocument invoice={invoice} />
            <p className="flex items-center justify-center gap-1.5 pt-2 text-xs text-slate-400 print:hidden">
              Invoicing by
              <Image src="/logo.png" alt="Invora" width={72} height={24} className="h-4 w-auto" />
            </p>
          </>
        )}
      </div>
    </main>
  );
}
