"use client";

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  CircleCheck,
  Copy,
  Download,
  FileX2,
  Link2,
  Mail,
  PartyPopper,
  Pencil,
  Trash2,
  X,
} from "lucide-react";
import { Suspense, useEffect, useRef, useState } from "react";
import { nameKey } from "../../../../lib/clients";
import { describeDue, formatDate, formatMoney } from "../../../../lib/format";
import InvoiceDocument from "../../../components/invoice/InvoiceDocument";
import {
  Avatar,
  Button,
  ButtonLink,
  Card,
  EmptyState,
  StatusBadge,
  cn,
} from "../../../components/ui/primitives";
import { PageSkeleton } from "../../components/shared";
import { useWorkspace } from "../../workspace";
import { useInvoiceActions } from "../components/useInvoiceActions";

type TimelineEntry = { label: string; detail: string; done: boolean; tone?: "good" | "bad" };

function InvoiceDetails() {
  const { invoiceId } = useParams<{ invoiceId: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { loading, user, allInvoices, clients } = useWorkspace();
  const actions = useInvoiceActions({ onDeleted: () => router.push("/dashboard/invoices") });
  const [createdBanner, setCreatedBanner] = useState(searchParams.get("created") === "1");
  const printed = useRef(false);
  const invoice = allInvoices.find((record) => record.id === invoiceId);

  useEffect(() => {
    if (!invoice || printed.current || searchParams.get("print") !== "1") return;
    printed.current = true;
    const timer = window.setTimeout(() => window.print(), 400);
    return () => window.clearTimeout(timer);
  }, [invoice, searchParams]);

  if (loading || !user) return <PageSkeleton variant="detail" />;

  if (!invoice) {
    return (
      <Card>
        <EmptyState
          icon={FileX2}
          title="Invoice not found"
          description="This invoice may have been deleted, or it belongs to another account."
          action={<ButtonLink href="/dashboard/invoices">Back to invoices</ButtonLink>}
        />
      </Card>
    );
  }

  const savedClient = clients.find(
    (client) => client.id === invoice.clientId,
  );
  const clientHref = `/dashboard/clients/${encodeURIComponent(savedClient?.id ?? nameKey(invoice.client))}`;
  const busy = actions.busyId === invoice.id;

  const timeline: TimelineEntry[] = [
    {
      label: "Created",
      detail: invoice.createdAt ? formatDate(invoice.createdAt.toDate(), "long") : "Just now",
      done: true,
    },
    {
      label: "Sent",
      detail: invoice.sentAt ? formatDate(invoice.sentAt.toDate(), "long") : "Not sent from Invora yet",
      done: Boolean(invoice.sentAt),
    },
    invoice.status === "paid"
      ? {
          label: "Paid",
          detail: invoice.paidAt ? formatDate(invoice.paidAt.toDate(), "long") : "Payment recorded",
          done: true,
          tone: "good",
        }
      : {
          label: invoice.status === "overdue" ? "Overdue" : "Awaiting payment",
          detail: `${describeDue(invoice.dueOn)} · ${formatDate(invoice.dueOn, "long")}`,
          done: invoice.status === "overdue",
          tone: invoice.status === "overdue" ? "bad" : undefined,
        },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href="/dashboard/invoices"
            aria-label="Back to invoices"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition-colors hover:bg-slate-50 hover:text-ink"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-semibold tabular-nums tracking-tight text-ink sm:text-2xl">
                {invoice.invoiceNumber}
              </h1>
              <StatusBadge status={invoice.status} />
            </div>
            <p className="truncate text-13 text-slate-500">
              {invoice.title || `For ${invoice.client}`}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {invoice.status !== "paid" && (
            <ButtonLink href={`/dashboard/invoices/${invoice.id}/edit`} icon={Pencil}>
              Edit
            </ButtonLink>
          )}
          <Button icon={Download} onClick={() => window.print()}>
            Download PDF
          </Button>
          <Button variant="primary" icon={Mail} loading={busy} onClick={() => void actions.send(invoice)}>
            Send invoice
          </Button>
        </div>
      </div>

      {createdBanner && (
        <div className="flex animate-pop-in items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50/60 px-4 py-3 print:hidden">
          <PartyPopper className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          <p className="flex-1 text-sm text-emerald-900">
            <span className="font-semibold">Invoice created.</span> Send it by email or copy
            the share link for {invoice.client}.
          </p>
          <button
            type="button"
            aria-label="Dismiss"
            onClick={() => setCreatedBanner(false)}
            className="text-emerald-700/70 hover:text-emerald-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 rounded-xl bg-slate-100/70 p-3 sm:p-6 print:bg-white print:p-0">
          <InvoiceDocument invoice={invoice} className="mx-auto max-w-3xl" />
        </div>

        <aside className="space-y-4 print:hidden">
          <Card className="p-5">
            <p className="text-13 text-slate-500">
              {invoice.status === "paid" ? "Amount paid" : "Amount due"}
            </p>
            <p className="mt-1 text-28 font-semibold leading-tight tracking-tight tabular-nums text-ink">
              {formatMoney(invoice.amount, invoice.currency)}
            </p>
            <p
              className={cn(
                "mt-1 text-13",
                invoice.status === "overdue" ? "text-rose-600" : "text-slate-500",
              )}
            >
              {invoice.status === "paid"
                ? `Paid${invoice.paidAt ? ` on ${formatDate(invoice.paidAt.toDate())}` : ""}`
                : describeDue(invoice.dueOn)}
            </p>
            {invoice.status !== "paid" && (
              <Button
                variant="dark"
                className="mt-4 w-full"
                icon={CircleCheck}
                loading={busy}
                onClick={() => void actions.markPaid([invoice])}
              >
                Mark as paid
              </Button>
            )}
          </Card>

          <Card className="p-5">
            <h2 className="text-sm font-semibold text-ink">Timeline</h2>
            <ol className="mt-4 space-y-4">
              {timeline.map((entry, index) => (
                <li key={entry.label} className="relative flex gap-3">
                  {index < timeline.length - 1 && (
                    <span className="absolute left-1.75 top-5 h-[calc(100%-4px)] w-px bg-slate-200" aria-hidden="true" />
                  )}
                  <span
                    className={cn(
                      "relative mt-0.5 h-3.75 w-3.75 shrink-0 rounded-full border-2",
                      !entry.done && "border-slate-300 bg-white",
                      entry.done && !entry.tone && "border-brand-600 bg-brand-600",
                      entry.tone === "good" && "border-emerald-600 bg-emerald-600",
                      entry.tone === "bad" && "border-rose-600 bg-rose-600",
                    )}
                  />
                  <div className="min-w-0">
                    <p className="text-13 font-medium text-ink">{entry.label}</p>
                    <p className="text-xs text-slate-500">{entry.detail}</p>
                  </div>
                </li>
              ))}
            </ol>
          </Card>

          <Card className="p-5">
            <h2 className="text-sm font-semibold text-ink">Client</h2>
            <Link href={clientHref} className="group mt-3 flex items-center gap-3">
              <Avatar name={invoice.client} />
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium text-ink group-hover:text-brand-600">
                  {invoice.client}
                </span>
                <span className="block truncate text-xs text-slate-500">
                  {invoice.clientEmail || "No email on file"}
                </span>
              </span>
            </Link>
          </Card>

          <Card className="p-2">
            {[
              { label: "Copy share link", icon: Link2, onClick: () => void actions.copyLink(invoice) },
              {
                label: "Duplicate invoice",
                icon: Copy,
                onClick: () => router.push(`/dashboard/invoices/new?from=${invoice.id}`),
              },
              {
                label: "Delete invoice",
                icon: Trash2,
                danger: true,
                onClick: () => actions.requestDelete([invoice]),
              },
            ].map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={item.onClick}
                className={cn(
                  "flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-13 font-medium transition-colors",
                  item.danger
                    ? "text-rose-700 hover:bg-rose-50"
                    : "text-slate-700 hover:bg-slate-50 hover:text-ink",
                )}
              >
                <item.icon className="h-4 w-4 opacity-70" />
                {item.label}
              </button>
            ))}
          </Card>
        </aside>
      </div>
      {actions.dialogs}
    </div>
  );
}

export default function InvoiceDetailsPage() {
  return (
    <Suspense fallback={<PageSkeleton variant="detail" />}>
      <InvoiceDetails />
    </Suspense>
  );
}
